"""Project deadlines. Kept in their own table so existing databases keep working."""
from datetime import date

from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from models import Brief, db

bp = Blueprint("deadlines", __name__, url_prefix="/api")


class Deadline(db.Model):
    brief_id = db.Column(db.Integer, primary_key=True)
    due = db.Column(db.String(10), nullable=False)  # YYYY-MM-DD
    done = db.Column(db.Boolean, nullable=False, default=False)


@bp.get("/deadlines")
@jwt_required()
def list_deadlines():
    rows = db.session.query(Deadline).join(Brief, Brief.id == Deadline.brief_id).filter(
        Brief.user_id == int(get_jwt_identity()))
    return jsonify({str(r.brief_id): {"due": r.due, "done": r.done} for r in rows})


@bp.put("/briefs/<int:brief_id>/deadline")
@jwt_required()
def set_deadline(brief_id):
    if not Brief.query.filter_by(id=brief_id, user_id=int(get_jwt_identity())).first():
        return jsonify(error="Brief not found."), 404
    data = request.get_json(silent=True) or {}
    due = str(data.get("due") or "")
    row = db.session.get(Deadline, brief_id)
    if not due:  # empty date removes the deadline
        if row:
            db.session.delete(row)
    else:
        try:
            due = date.fromisoformat(due).isoformat()
        except ValueError:
            return jsonify(error="Enter a valid date."), 400
        row = row or Deadline(brief_id=brief_id)
        row.due, row.done = due, bool(data.get("done"))
        db.session.add(row)
    db.session.commit()
    return jsonify(ok=True)
