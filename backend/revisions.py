"""Free revision limit for Change Guard. Its own table, so no migration is needed."""
from datetime import date, timedelta

from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from models import Brief, ChangeRequest, db

bp = Blueprint("revisions", __name__, url_prefix="/api")
ROUND = "Revision round"


class RevisionPolicy(db.Model):
    brief_id = db.Column(db.Integer, primary_key=True)
    data = db.Column(db.JSON, nullable=False)


def _used(brief) -> int:
    return sum(c.impact_note.startswith(ROUND) and c.status != "Declined" for c in brief.change_requests)


def _info(brief):
    row = db.session.get(RevisionPolicy, brief.id)
    if not row:
        return None
    data = row.data
    until = (date.fromisoformat(data["handover"]) + timedelta(days=data["days"])).isoformat() if data.get("handover") else ""
    return {**data, "used": _used(brief), "free_until": until}


def lock_policy(brief) -> None:
    """The client has seen and accepted the limit."""
    row = db.session.get(RevisionPolicy, brief.id)
    if row:
        row.data = {**row.data, "locked": True}


def classify(brief, kind: str, amount: float) -> dict:
    """Note, price and status for a new change. Empty if this brief has no limit."""
    info = _info(brief)
    if not info or kind not in ("bug", "revision", "feature"):
        return {}
    if kind == "bug":
        return {"impact_note": "Bug or mistake fix: free.", "extra_amount": 0, "status": "Approved"}
    if kind == "feature":
        return {"impact_note": "New feature: paid.", "extra_amount": amount, "status": "Pending Approval"}
    number = info["used"] + 1
    late = info["free_until"] and date.today().isoformat() > info["free_until"]
    free = number <= info["free_rounds"] and not late
    why = "free" if free else "paid, free period ended" if late else "paid, free limit used"
    return {"impact_note": f"{ROUND} {number} ({info['free_rounds']} free): {why}.",
            "extra_amount": 0 if free else info["price"], "status": "Approved" if free else "Pending Approval"}


def _owned(brief_id):
    return Brief.query.filter_by(id=brief_id, user_id=int(get_jwt_identity())).first()


@bp.route("/briefs/<int:brief_id>/revisions", methods=["GET", "PUT", "DELETE"])
@jwt_required()
def owner_policy(brief_id):
    brief = _owned(brief_id)
    if not brief:
        return jsonify(error="Brief not found."), 404
    row = db.session.get(RevisionPolicy, brief.id)
    if request.method == "DELETE" and row:
        db.session.delete(row)
    elif request.method == "PUT":
        body = request.get_json(silent=True) or {}
        try:
            data = {"free_rounds": int(body["free_rounds"]), "price": round(float(body["price"])),
                    "days": int(body["days"])}
            handover = str(body.get("handover") or "")
            data["handover"] = date.fromisoformat(handover).isoformat() if handover else ""
        except (KeyError, TypeError, ValueError, OverflowError):
            return jsonify(error="Enter whole numbers and a valid date."), 400
        if not (0 <= data["free_rounds"] <= 20 and 0 <= data["price"] <= 10**7 and 1 <= data["days"] <= 365):
            return jsonify(error="Use 0 to 20 rounds, a price of 0 or more and 1 to 365 days."), 400
        if row and row.data.get("locked"):  # only the handover date may still change
            data = {**row.data, "handover": data["handover"]}
        row = row or RevisionPolicy(brief_id=brief.id)
        row.data = data
        db.session.add(row)
    db.session.commit()
    return jsonify(policy=_info(brief))


@bp.route("/client/<string:token>/revisions", methods=["GET", "POST"])
def client_policy(token):
    brief = Brief.query.filter_by(share_token=token).first()
    if not brief or not brief.share_active:
        return jsonify(error="This shared brief link is no longer active."), 404
    info = _info(brief)
    if not info:
        return jsonify(policy=None, changes=[])
    if request.method == "POST":  # the client accepts or declines a paid change
        body = request.get_json(silent=True) or {}
        change = ChangeRequest.query.filter_by(id=body.get("id"), brief_id=brief.id, status="Pending Approval").first()
        if not change:
            return jsonify(error="That change is no longer waiting for approval."), 400
        change.status = "Approved" if body.get("accept") else "Declined"
        db.session.commit()
        info = _info(brief)
    changes = [c.to_dict() for c in brief.change_requests]
    return jsonify(policy=info, changes=changes)
