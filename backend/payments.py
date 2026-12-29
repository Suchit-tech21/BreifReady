"""Payment stages, rush charge and UPI payment tracking. No money passes through BriefReady.

Plans have their own table, so existing databases keep working without a migration.
"""
from __future__ import annotations

import re
from datetime import date

from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from deadlines import Deadline
from models import Brief, db

bp = Blueprint("payments", __name__, url_prefix="/api")

NORMAL = [("Advance, before work starts", 40), ("First working version", 30), ("Before handover", 30)]
LARGE = [("Advance, before work starts", 50), ("First working version", 25), ("Before handover", 25)]
TERMS = ("The advance is non-refundable once work has started. You have 5 days to review the work. "
         "Final files and access are handed over after the last payment. Later changes are quoted separately.")


class PaymentPlan(db.Model):
    brief_id = db.Column(db.Integer, primary_key=True)
    data = db.Column(db.JSON, nullable=False)


def rush_percent(available: int, normal: int) -> int:
    if not available or not normal or available >= normal:
        return 0
    ratio = available / normal
    return 15 if ratio >= 0.75 else 30 if ratio >= 0.5 else 50


def quote(total: float, plan: dict) -> dict:
    percent = rush_percent(plan["available_days"], plan["normal_days"])
    rush = round(total * percent / 100)
    final = round(total) + rush
    stages = [{**s, "amount": round(final * s["percent"] / 100)} for s in plan["stages"]]
    stages[-1]["amount"] = final - sum(s["amount"] for s in stages[:-1])
    return {"subtotal": round(total), "rush_percent": percent, "rush": rush, "total": final, "stages": stages}


def _total(brief: Brief) -> float:
    return brief.compute_totals()["estimated_total_current"]


def suggest(brief: Brief) -> dict:
    chosen = (brief.client_response or {}).get("optional_choices", {})
    features = len(brief.confirmed or []) + sum(chosen.get(i.get("id")) == "yes" for i in brief.optional or [])
    normal = 7 + 3 * features
    due = db.session.get(Deadline, brief.id)
    available = max(1, (date.fromisoformat(due.due) - date.today()).days) if due else normal
    big = _total(brief) >= 100000 or rush_percent(available, normal)
    return {"available_days": available, "normal_days": normal, "upi_id": "", "terms": TERMS,
            "stages": [{"name": n, "percent": p} for n, p in (LARGE if big else NORMAL)]}


def view(brief: Brief, plan: dict) -> dict:
    locked = plan.get("locked")
    return {**(locked or quote(_total(brief), plan)), "locked": bool(locked), "payments": plan.get("payments", {})}


def _shown(row) -> bool:
    """The freelancer can take a saved plan off the client form; records are kept."""
    return bool(row and row.data.get("enabled", True))


def approval_lock(brief: Brief) -> None:
    """Freeze price and stages when the client approves. Call after the choices are stored."""
    row = db.session.get(PaymentPlan, brief.id)
    if _shown(row) and not row.data.get("locked"):
        row.data = {**row.data, "locked": quote(_total(brief), row.data)}


def is_locked(brief: Brief) -> bool:
    row = db.session.get(PaymentPlan, brief.id)
    return bool(_shown(row) and row.data.get("locked"))


def _clean(data: dict) -> dict:
    """Validated plan settings, or ValueError with a message for the freelancer."""
    try:
        days = [int(data.get(k) or 0) for k in ("available_days", "normal_days")]
        stages = [{"name": str(s["name"]).strip()[:80], "percent": int(s["percent"])} for s in data["stages"]]
    except (TypeError, ValueError, KeyError):
        raise ValueError("Days and percentages must be whole numbers.")
    if not all(1 <= d <= 3650 for d in days):
        raise ValueError("Enter both the time available and the normal time in days.")
    if not 1 <= len(stages) <= 6 or any(not s["name"] or s["percent"] < 1 for s in stages):
        raise ValueError("Use 1 to 6 stages, each with a name and at least 1%.")
    if sum(s["percent"] for s in stages) != 100:
        raise ValueError("The stage percentages must add up to 100%.")
    upi = str(data.get("upi_id") or "").strip()
    if not re.fullmatch(r"[\w.\-]{2,}@[A-Za-z][\w.\-]+", upi):
        raise ValueError("Enter a valid UPI ID, such as name@bank.")
    return {"available_days": days[0], "normal_days": days[1], "stages": stages, "upi_id": upi,
            "terms": str(data.get("terms") or "").strip()[:1000]}


def _owned(brief_id: int):
    return Brief.query.filter_by(id=brief_id, user_id=int(get_jwt_identity())).first()


def _owner_reply(brief: Brief):
    row = db.session.get(PaymentPlan, brief.id)
    return jsonify({"saved": bool(row), "settings": row.data if row else suggest(brief),
                    "quote": view(brief, row.data) if row else None})


@bp.route("/briefs/<int:brief_id>/payment", methods=["GET", "PUT", "DELETE"])
@jwt_required()
def owner_plan(brief_id: int):
    brief = _owned(brief_id)
    if not brief:
        return jsonify(error="Brief not found."), 404
    row = db.session.get(PaymentPlan, brief.id)
    if request.method == "DELETE":  # unlock, only while nothing has been received
        if row and any(p.get("received") for p in row.data.get("payments", {}).values()):
            return jsonify(error="A payment is already marked received, so the plan stays locked."), 409
        if row:
            row.data = {k: v for k, v in row.data.items() if k not in ("locked", "payments")}
    elif request.method == "PUT":
        if row and row.data.get("locked"):
            return jsonify(error="The client has approved this plan. Unlock it to make changes."), 409
        try:
            data = _clean(request.get_json(silent=True) or {})
        except ValueError as exc:
            return jsonify(error=str(exc)), 400
        row = row or PaymentPlan(brief_id=brief.id)
        row.data = data
        db.session.add(row)
        if brief.status == "Approved":
            db.session.flush()
            approval_lock(brief)
    db.session.commit()
    return _owner_reply(brief)


@bp.post("/briefs/<int:brief_id>/payment/visible")
@jwt_required()
def set_visible(brief_id: int):
    brief = _owned(brief_id)
    if not brief:
        return jsonify(error="Brief not found."), 404
    row = db.session.get(PaymentPlan, brief.id)
    if not row:
        return jsonify(error="Save a payment plan first."), 400
    row.data = {**row.data, "enabled": bool((request.get_json(silent=True) or {}).get("enabled"))}
    if brief.status == "Approved":
        db.session.flush()
        approval_lock(brief)
    db.session.commit()
    return _owner_reply(brief)


def _set_payment(row: PaymentPlan, stage, **changes) -> bool:
    locked = row.data.get("locked") if row else None
    if not locked or not isinstance(stage, int) or not 0 <= stage < len(locked["stages"]):
        return False
    payments = dict(row.data.get("payments", {}))
    payments[str(stage)] = {**payments.get(str(stage), {}), **changes}
    row.data = {**row.data, "payments": payments}
    db.session.commit()
    return True


@bp.post("/briefs/<int:brief_id>/payment/received")
@jwt_required()
def mark_received(brief_id: int):
    brief = _owned(brief_id)
    if not brief:
        return jsonify(error="Brief not found."), 404
    data = request.get_json(silent=True) or {}
    if not _set_payment(db.session.get(PaymentPlan, brief.id), data.get("stage"), received=bool(data.get("received"))):
        return jsonify(error="That payment stage is not available yet."), 400
    return _owner_reply(brief)


@bp.route("/client/<string:share_token>/payment", methods=["GET", "POST"])
def client_plan(share_token: str):
    brief = Brief.query.filter_by(share_token=share_token).first()
    if not brief or not brief.share_active:
        return jsonify(error="This shared brief link is no longer active."), 404
    row = db.session.get(PaymentPlan, brief.id)
    if not _shown(row):
        return jsonify(plan=None)
    if request.method == "POST":
        data = request.get_json(silent=True) or {}
        stage, reference = data.get("stage"), str(data.get("reference") or "").strip()[:40]
        if len(reference) < 6 or row.data.get("payments", {}).get(str(stage), {}).get("received") \
                or not _set_payment(row, stage, reference=reference):
            return jsonify(error="Enter the UPI transaction reference for an unpaid stage."), 400
    plan = view(brief, row.data)
    chosen = (brief.client_response or {}).get("optional_choices", {})
    picked = sum(float(i.get("extra_amount") or 0) for i in brief.optional or []
                 if i.get("has_extra_amount", True) and chosen.get(i.get("id")) == "yes")
    plan.update(terms=row.data["terms"], without_optional=_total(brief) - picked,
                upi_id=row.data["upi_id"] if plan["locked"] else "", payee=brief.owner.name)
    return jsonify(plan=plan)
