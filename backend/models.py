import secrets
from datetime import datetime, timezone
from flask import current_app
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import generate_password_hash, check_password_hash

from feature_help import explain, feature_info, video_for

db = SQLAlchemy()


def utcnow():
    return datetime.now(timezone.utc)


def make_share_token():
    return secrets.token_urlsafe(9)


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(180), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(256), nullable=False)
    role = db.Column(db.String(40), default="Freelancer", nullable=False)
    is_demo = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    briefs = db.relationship("Brief", backref="owner", lazy=True, cascade="all, delete-orphan")

    def set_password(self, password: str):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "role": self.role,
            "is_demo": self.is_demo,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Brief(db.Model):
    __tablename__ = "briefs"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    share_token = db.Column(db.String(32), unique=True, nullable=False, index=True, default=make_share_token)
    share_active = db.Column(db.Boolean, default=True, nullable=False)

    title = db.Column(db.String(200), nullable=False, default="Untitled Project Brief")
    client_name = db.Column(db.String(120), default="", nullable=False)
    domain = db.Column(db.String(60), default="restaurant", nullable=False)
    status = db.Column(db.String(40), default="Draft", nullable=False)  # Draft | Shared | Client Responded | Approved

    raw_text = db.Column(db.Text, nullable=False)
    masked_text = db.Column(db.Text, nullable=False, default="")
    masked_items = db.Column(db.JSON, nullable=False, default=list)

    analysis_engine = db.Column(db.String(40), nullable=False, default="fallback")
    summary = db.Column(db.Text, nullable=False, default="")
    urgency_alert = db.Column(db.JSON, nullable=True)  # {level, title, message}
    conflict_alert = db.Column(db.JSON, nullable=True)  # {title, message}

    confirmed = db.Column(db.JSON, nullable=False, default=list)
    unclear = db.Column(db.JSON, nullable=False, default=list)
    missing = db.Column(db.JSON, nullable=False, default=list)
    optional = db.Column(db.JSON, nullable=False, default=list)
    questions = db.Column(db.JSON, nullable=False, default=list)
    glossary = db.Column(db.JSON, nullable=False, default=list)

    # Reference websites: 5-6 suggested, up to 3 selected for client view & PDF
    suggested_references = db.Column(db.JSON, nullable=False, default=list)
    selected_reference_ids = db.Column(db.JSON, nullable=False, default=list)

    base_amount = db.Column(db.Float, nullable=False, default=0.0)
    currency = db.Column(db.String(10), nullable=False, default="INR")
    readiness_score = db.Column(db.Integer, nullable=False, default=0)
    client_note = db.Column(db.Text, nullable=False, default="")
    client_response = db.Column(db.JSON, nullable=True)
    history = db.Column(db.JSON, nullable=False, default=list)  # Undo snapshots for AI prompt edits

    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    change_requests = db.relationship(
        "ChangeRequest",
        backref="brief",
        lazy=True,
        cascade="all, delete-orphan",
        order_by="ChangeRequest.created_at.desc()",
    )

    # Its own table, so existing databases keep working without a migration
    feature_questions = db.relationship(
        "FeatureQuestion", lazy=True, cascade="all, delete-orphan", order_by="FeatureQuestion.id"
    )

    feature_abouts = db.relationship("FeatureAbout", lazy=True, cascade="all, delete-orphan")

    def questions_left(self) -> int:
        limit = current_app.config.get("CLIENT_QUESTION_LIMIT", 10)
        return max(0, limit - len(self.feature_questions))

    def compute_totals(self):
        optional_total = 0.0
        selected_optional_total = 0.0
        optional_choices = (self.client_response or {}).get("optional_choices", {})

        for item in self.optional or []:
            amt = float(item.get("extra_amount") or 0)
            if item.get("has_extra_amount", True):
                optional_total += amt
                if optional_choices.get(item.get("id")) == "yes":
                    selected_optional_total += amt

        custom_extras_total = 0.0
        for bucket in (self.confirmed or [], self.unclear or [], self.missing or []):
            for item in bucket:
                if item.get("has_extra_amount") and item.get("extra_amount"):
                    custom_extras_total += float(item.get("extra_amount") or 0)

        change_approved_total = sum(
            float(cr.extra_amount or 0)
            for cr in self.change_requests
            if cr.status == "Approved"
        )

        base = float(self.base_amount or 0)
        return {
            "base_amount": base,
            "optional_total": optional_total,
            "selected_optional_total": selected_optional_total,
            "custom_extras_total": custom_extras_total,
            "change_approved_total": change_approved_total,
            "estimated_total_with_all_optional": base + optional_total + custom_extras_total + change_approved_total,
            "estimated_total_current": base + custom_extras_total + selected_optional_total + change_approved_total,
        }

    def to_dict(self, include_history: bool = False):
        data = {
            "id": self.id,
            "share_token": self.share_token,
            "share_active": self.share_active,
            "title": self.title,
            "client_name": self.client_name,
            "domain": self.domain,
            "status": self.status,
            "raw_text": self.raw_text,
            "masked_text": self.masked_text,
            "masked_items": self.masked_items or [],
            "analysis_engine": self.analysis_engine,
            "summary": self.summary,
            "urgency_alert": self.urgency_alert,
            "conflict_alert": self.conflict_alert,
            "confirmed": self.confirmed or [],
            "unclear": self.unclear or [],
            "missing": self.missing or [],
            "optional": self.optional or [],
            "questions": self.questions or [],
            "glossary": self.glossary or [],
            "suggested_references": self.suggested_references or [],
            "selected_reference_ids": self.selected_reference_ids or [],
            "base_amount": float(self.base_amount or 0),
            "currency": self.currency,
            "readiness_score": self.readiness_score,
            "client_note": self.client_note,
            "client_response": self.client_response,
            "totals": self.compute_totals(),
            "change_requests": [cr.to_dict() for cr in self.change_requests],
            "can_undo": bool(self.history),
            "feature_questions": [q.to_dict() for q in self.feature_questions],
            "feature_info": feature_info(self.optional),
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_history:
            data["history"] = self.history or []
        return data

    def to_client_dict(self):
        selected_ids = set(self.selected_reference_ids or [])
        selected_refs = [
            ref for ref in (self.suggested_references or []) if ref.get("id") in selected_ids
        ][:3]
        return {
            "share_token": self.share_token,
            "title": self.title,
            "client_name": self.client_name,
            "domain": self.domain,
            "status": self.status,
            "summary": self.summary,
            "freelancer_name": self.owner.name if self.owner else "Your Freelancer",
            "confirmed": [
                {
                    "id": i.get("id"),
                    "title": i.get("title"),
                    "description": i.get("description", ""),
                    "source_quote": i.get("source_quote", ""),
                    "has_extra_amount": bool(i.get("has_extra_amount") and i.get("extra_amount")),
                    "extra_amount": float(i.get("extra_amount") or 0) if i.get("has_extra_amount") else 0,
                }
                for i in (self.confirmed or [])
            ],
            "unclear": [
                {
                    "id": i.get("id"),
                    "title": i.get("title"),
                    "reason": i.get("reason", ""),
                    "has_extra_amount": bool(i.get("has_extra_amount") and i.get("extra_amount")),
                    "extra_amount": float(i.get("extra_amount") or 0) if i.get("has_extra_amount") else 0,
                }
                for i in (self.unclear or [])
            ],
            "missing": [
                {
                    "id": i.get("id"),
                    "title": i.get("title"),
                    "importance": i.get("importance", 75),
                    "reason": i.get("reason", ""),
                    "has_extra_amount": bool(i.get("has_extra_amount") and i.get("extra_amount")),
                    "extra_amount": float(i.get("extra_amount") or 0) if i.get("has_extra_amount") else 0,
                }
                for i in (self.missing or [])
            ],
            "optional": [
                {
                    "id": i.get("id"),
                    "title": i.get("title"),
                    "benefit": i.get("benefit", ""),
                    "extra_amount": float(i.get("extra_amount") or 0),
                    "explanation": explain(i),
                    "video": video_for(i),
                }
                for i in (self.optional or [])
            ],
            "questions": self.questions or [],
            "glossary": self.glossary or [],
            "selected_references": selected_refs,
            "feature_questions_left": self.questions_left(),
            "base_amount": float(self.base_amount or 0),
            "currency": self.currency,
            "readiness_score": self.readiness_score,
            "client_note": self.client_note,
            "client_response": self.client_response,
            "totals": self.compute_totals(),
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ChangeRequest(db.Model):
    __tablename__ = "change_requests"

    id = db.Column(db.Integer, primary_key=True)
    brief_id = db.Column(db.Integer, db.ForeignKey("briefs.id"), nullable=False, index=True)
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, nullable=False, default="")
    requested_by = db.Column(db.String(120), nullable=False, default="Client")
    impact_note = db.Column(db.String(250), nullable=False, default="Added after original agreed scope.")
    extra_amount = db.Column(db.Float, nullable=False, default=0.0)
    extra_days = db.Column(db.Integer, nullable=False, default=1)
    status = db.Column(db.String(40), nullable=False, default="Pending Approval")  # Pending Approval | Approved | Declined
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "brief_id": self.brief_id,
            "title": self.title,
            "description": self.description,
            "requested_by": self.requested_by,
            "impact_note": self.impact_note,
            "extra_amount": float(self.extra_amount or 0),
            "extra_days": int(self.extra_days or 0),
            "status": self.status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class FeatureQuestion(db.Model):
    """A question the client asked about one optional feature."""

    __tablename__ = "feature_questions"

    id = db.Column(db.Integer, primary_key=True)
    brief_id = db.Column(db.Integer, db.ForeignKey("briefs.id"), nullable=False, index=True)
    feature_id = db.Column(db.String(80), nullable=False)
    feature_title = db.Column(db.String(200), nullable=False, default="")
    question = db.Column(db.String(200), nullable=False)
    answer = db.Column(db.Text, nullable=False, default="")
    source = db.Column(db.String(20), nullable=False, default="fixed")  # gemini | fixed
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "feature_id": self.feature_id,
            "feature_title": self.feature_title,
            "question": self.question,
            "answer": self.answer,
            "source": self.source,
            # SQLite drops the timezone; say UTC so browsers show the right local date
            "created_at": self.created_at.replace(tzinfo=self.created_at.tzinfo or timezone.utc).isoformat()
            if self.created_at
            else None,
        }


class FeatureAbout(db.Model):
    """Gemini's About text for a feature, saved so it is asked for only once."""

    __tablename__ = "feature_about"

    id = db.Column(db.Integer, primary_key=True)
    brief_id = db.Column(db.Integer, db.ForeignKey("briefs.id"), nullable=False, index=True)
    feature_id = db.Column(db.String(80), nullable=False)
    fingerprint = db.Column(db.String(16), nullable=False)  # changes when the feature is reworded
    what = db.Column(db.Text, nullable=False, default="")
    help = db.Column(db.Text, nullable=False, default="")
    tried_at = db.Column(db.DateTime(timezone=True), default=utcnow)


class FeatureVideo(db.Model):
    """The YouTube video found for one feature topic (empty id: nothing suitable)."""

    topic = db.Column(db.String(200), primary_key=True)
    video_id = db.Column(db.String(20), nullable=False, default="")
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)
