"""BriefReady Flask API — Round 2 Working Prototype.

Endpoints:
  GET  /api/health
  POST /api/auth/register
  POST /api/auth/login
  POST /api/auth/demo           (One-click instant judge demo login with seeded briefs)
  GET  /api/auth/me

  GET  /api/references          (Curated 5-6 real reference sites per domain)
  GET  /api/briefs              (List user's briefs)
  POST /api/briefs/analyze      (Paste raw text -> privacy mask -> AI/fallback -> quote check -> save)
  GET  /api/briefs/<id>
  PUT  /api/briefs/<id>         (Manual edits: items, extra amounts, questions, selected 2-3 refs, base quote)
  DELETE /api/briefs/<id>       (DPDP user control: delete brief & cancel share link)
  POST /api/briefs/<id>/refine  (Edit by AI prompt + changelog + undo snapshot)
  POST /api/briefs/<id>/undo    (Undo last AI prompt edit)
  POST /api/briefs/<id>/toggle-share

  GET  /api/briefs/<id>/changes
  POST /api/briefs/<id>/changes (Log post-approval Change Request)
  PUT  /api/briefs/<id>/changes/<cr_id>
  DELETE /api/briefs/<id>/changes/<cr_id>

  GET  /api/client/<share_token>          (Zero-login client interactive form)
  POST /api/client/<share_token>/submit   (Save client ticks/answers & recalculate Readiness Score)
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta, timezone

from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_jwt_extended import (
    JWTManager,
    create_access_token,
    get_jwt_identity,
    jwt_required,
)

from ai_engine import (
    analyze_client_text,
    compute_readiness_score,
    refine_brief_with_prompt,
)
from config import Config
from uploads import clean_images
from feature_help import (
    MAX_QUESTION_CHARS,
    ai_about,
    playable_video,
    answer_question,
    explain,
    keep_freelancer_links,
    safe_https_url,
)
from revisions import RevisionPolicy, classify, lock_policy, bp as revisions_bp
from payments import PaymentPlan, approval_lock, is_locked, bp as payments_bp
from deadlines import Deadline, bp as deadlines_bp
from models import Brief, ChangeRequest, FeatureAbout, FeatureQuestion, User, db, make_share_token
from references import CURATED_REFERENCES, DOMAIN_LABELS

DEMO_EMAIL = "demo@briefready.app"
DEMO_PASSWORD = "demo-judge-login-2026"

SAMPLE_VAGUE_RESTAURANT = (
    "Hi, I need a modern website for Spice & Basil restaurant to manage payment, "
    "dishes and orders. Need it urgently! Please call me at 9876543210 or email "
    "owner@spicebasil.in."
)

SAMPLE_DETAILED_CLINIC = (
    "Hello, we need a mobile-friendly website for SmileCare Dental Clinic with "
    "doctor profiles, services and treatments list, online appointment booking slots, "
    "clinic address and timings, patient FAQs, and WhatsApp reminders. "
    "Patients only enter their name and phone number, we already have all doctor photos ready, "
    "patients will call the clinic to reschedule, and no online payment is needed on the website. "
    "Target launch date: 25 January 2027."
)


def create_app(test_config: dict | None = None) -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    CORS(
        app,
        resources={r"/api/*": {"origins": app.config.get("CORS_ORIGINS", ["*"])}},
        supports_credentials=False,
    )
    db.init_app(app)
    JWTManager(app)
    app.register_blueprint(deadlines_bp)
    app.register_blueprint(payments_bp)
    app.register_blueprint(revisions_bp)

    with app.app_context():
        db.create_all()
        if not app.config.get("TESTING"):
            seed_demo_account()

    @app.get("/api/health")
    def health():
        return jsonify(
            {
                "status": "ok",
                "service": "BriefReady API",
                "version": "2.0-round2",
                "ai_mode": "gemini-live" if app.config.get("GEMINI_API_KEY") else "fallback-rules",
                "db_type": "postgresql"
                if str(app.config.get("SQLALCHEMY_DATABASE_URI", "")).startswith("postgresql")
                else "sqlite",
            }
        )

    # ------------------------------------------------------------------
    # Authentication (Register + Login + One-click Demo)
    # ------------------------------------------------------------------
    @app.post("/api/auth/register")
    def register():
        data = request.get_json(silent=True) or {}
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip().lower()
        password = data.get("password") or ""
        role = (data.get("role") or "Freelancer").strip()[:40]

        if not name or not email or not password:
            return jsonify({"error": "Name, email, and password are required."}), 400
        if "@" not in email:
            return jsonify({"error": "Please enter a valid email address."}), 400
        if len(password) < 6:
            return jsonify({"error": "Password must be at least 6 characters long."}), 400
        if User.query.filter_by(email=email).first():
            return jsonify({"error": "An account with this email already exists."}), 409

        user = User(name=name, email=email, role=role)
        user.set_password(password)
        db.session.add(user)
        db.session.commit()

        token = create_access_token(identity=str(user.id))
        return jsonify({"token": token, "user": user.to_dict()}), 201

    @app.post("/api/auth/login")
    def login():
        data = request.get_json(silent=True) or {}
        email = (data.get("email") or "").strip().lower()
        password = data.get("password") or ""

        if not email or not password:
            return jsonify({"error": "Email and password are required."}), 400

        user = User.query.filter_by(email=email).first()
        if not user or not user.check_password(password):
            return jsonify({"error": "Invalid email or password."}), 401

        token = create_access_token(identity=str(user.id))
        return jsonify({"token": token, "user": user.to_dict()})

    @app.post("/api/auth/demo")
    def demo_login():
        user = seed_demo_account()
        token = create_access_token(identity=str(user.id))
        return jsonify({"token": token, "user": user.to_dict()})

    @app.get("/api/auth/me")
    @jwt_required()
    def me():
        user_id = int(get_jwt_identity())
        user = db.session.get(User, user_id)
        if not user:
            return jsonify({"error": "User not found."}), 404
        return jsonify({"user": user.to_dict()})

    # ------------------------------------------------------------------
    # Curated References Catalog
    # ------------------------------------------------------------------
    @app.get("/api/references")
    def list_references():
        return jsonify({"domains": DOMAIN_LABELS, "references": CURATED_REFERENCES})

    # ------------------------------------------------------------------
    # Briefs CRUD & AI Analysis
    # ------------------------------------------------------------------
    @app.get("/api/briefs")
    @jwt_required()
    def list_briefs():
        user_id = int(get_jwt_identity())
        briefs = Brief.query.filter_by(user_id=user_id).order_by(Brief.updated_at.desc()).all()
        return jsonify({"briefs": [b.to_dict() for b in briefs]})

    @app.post("/api/briefs/analyze")
    @jwt_required()
    def analyze_brief():
        user_id = int(get_jwt_identity())
        data = request.get_json(silent=True) or {}
        raw_text = (data.get("raw_text") or "").strip()
        domain = (data.get("domain") or "auto").strip().lower()
        client_name = (data.get("client_name") or "").strip()[:120]

        if len(raw_text) < 10:
            return jsonify({"error": "Please paste a slightly longer client message (at least 10 characters)."}), 400

        analyzed, masked_text, masked_items = analyze_client_text(
            raw_text=raw_text, domain=domain, client_name=client_name
        )

        brief = Brief(
            user_id=user_id,
            title=analyzed["title"],
            client_name=client_name,
            domain=analyzed["domain"],
            status="Draft",
            raw_text=raw_text,
            masked_text=masked_text,
            masked_items=masked_items,
            analysis_engine=analyzed["analysis_engine"],
            summary=analyzed["summary"],
            urgency_alert=analyzed.get("urgency_alert"),
            conflict_alert=analyzed.get("conflict_alert"),
            confirmed=analyzed["confirmed"],
            unclear=analyzed["unclear"],
            missing=analyzed["missing"],
            optional=analyzed["optional"],
            questions=analyzed["questions"],
            glossary=analyzed["glossary"],
            suggested_references=analyzed["suggested_references"],
            selected_reference_ids=analyzed["selected_reference_ids"],
            base_amount=analyzed["base_amount"],
            currency="INR",
            readiness_score=analyzed["readiness_score"],
            share_token=make_share_token(),
        )
        db.session.add(brief)
        db.session.commit()
        reason = analyzed.get("fallback_reason")
        warning = f"AI analysis did not run: {reason}. These results come from basic keyword matching." if reason else None
        return jsonify({"brief": brief.to_dict(), "warning": warning}), 201

    def _get_owned_brief(brief_id: int) -> Brief | None:
        user_id = int(get_jwt_identity())
        return Brief.query.filter_by(id=brief_id, user_id=user_id).first()

    @app.get("/api/briefs/<int:brief_id>")
    @jwt_required()
    def get_brief(brief_id: int):
        brief = _get_owned_brief(brief_id)
        if not brief:
            return jsonify({"error": "Brief not found."}), 404
        return jsonify({"brief": brief.to_dict()})

    @app.put("/api/briefs/<int:brief_id>")
    @jwt_required()
    def update_brief(brief_id: int):
        brief = _get_owned_brief(brief_id)
        if not brief:
            return jsonify({"error": "Brief not found."}), 404

        data = request.get_json(silent=True) or {}

        if isinstance(data.get("optional"), list):
            for item in data["optional"]:
                link = str(item.get("video_url") or "").strip()
                if link and not safe_https_url(link):
                    return jsonify({"error": f"Video link for “{item.get('title')}” must be a full https:// address."}), 400

        for field in ("title", "client_name", "summary", "client_note", "status", "currency"):
            if field in data:
                setattr(brief, field, str(data[field] or "").strip())

        if "domain" in data and data["domain"] in CURATED_REFERENCES:
            new_domain = data["domain"]
            if new_domain != brief.domain:
                brief.domain = new_domain
                if "suggested_references" not in data:
                    refs = CURATED_REFERENCES[new_domain]
                    brief.suggested_references = [dict(r) for r in refs]
                    brief.selected_reference_ids = [r["id"] for r in refs[:2]]

        for list_field in ("confirmed", "unclear", "missing", "optional", "questions", "glossary", "suggested_references"):
            if list_field in data and isinstance(data[list_field], list):
                setattr(brief, list_field, data[list_field])

        if "selected_reference_ids" in data and isinstance(data["selected_reference_ids"], list):
            # Enforce max 3 reference websites shown to client
            valid_ids = {r.get("id") for r in (brief.suggested_references or [])}
            picked = [rid for rid in data["selected_reference_ids"] if rid in valid_ids][:3]
            brief.selected_reference_ids = picked

        if "base_amount" in data:
            try:
                brief.base_amount = max(0.0, float(data["base_amount"] or 0))
            except (TypeError, ValueError):
                return jsonify({"error": "Invalid base amount."}), 400

        if "share_active" in data:
            brief.share_active = bool(data["share_active"])

        brief.readiness_score = compute_readiness_score(brief.to_dict())
        db.session.commit()
        return jsonify({"brief": brief.to_dict()})

    @app.delete("/api/briefs/<int:brief_id>")
    @jwt_required()
    def delete_brief(brief_id: int):
        brief = _get_owned_brief(brief_id)
        if not brief:
            return jsonify({"error": "Brief not found."}), 404
        Deadline.query.filter_by(brief_id=brief.id).delete()
        PaymentPlan.query.filter_by(brief_id=brief.id).delete()
        RevisionPolicy.query.filter_by(brief_id=brief.id).delete()
        db.session.delete(brief)
        db.session.commit()
        return jsonify({"deleted": True, "id": brief_id})

    @app.post("/api/briefs/<int:brief_id>/toggle-share")
    @jwt_required()
    def toggle_share(brief_id: int):
        brief = _get_owned_brief(brief_id)
        if not brief:
            return jsonify({"error": "Brief not found."}), 404
        data = request.get_json(silent=True) or {}
        if data.get("regenerate"):
            brief.share_token = make_share_token()
            brief.share_active = True
        else:
            brief.share_active = bool(data.get("share_active", not brief.share_active))
        if brief.share_active and brief.status == "Draft":
            brief.status = "Shared"
        db.session.commit()
        return jsonify({"brief": brief.to_dict()})

    # ------------------------------------------------------------------
    # Edit by AI Prompt + Undo
    # ------------------------------------------------------------------
    @app.post("/api/briefs/<int:brief_id>/refine")
    @jwt_required()
    def refine_brief(brief_id: int):
        brief = _get_owned_brief(brief_id)
        if not brief:
            return jsonify({"error": "Brief not found."}), 404

        data = request.get_json(silent=True) or {}
        instruction = (data.get("instruction") or "").strip()
        if len(instruction) < 3:
            return jsonify({"error": "Please enter a clear instruction (e.g., 'Add WhatsApp ordering for ₹3,500')."}), 400

        # Save snapshot for instant Undo
        snapshot = {
            "title": brief.title,
            "summary": brief.summary,
            "confirmed": brief.confirmed,
            "unclear": brief.unclear,
            "missing": brief.missing,
            "optional": brief.optional,
            "questions": brief.questions,
            "base_amount": brief.base_amount,
            "client_note": brief.client_note,
            "readiness_score": brief.readiness_score,
        }
        history = list(brief.history or [])
        history.append(snapshot)
        brief.history = history[-10:]

        updated, changes, engine = refine_brief_with_prompt(brief.to_dict(), instruction)
        brief.title = updated.get("title", brief.title)
        brief.summary = updated.get("summary", brief.summary)
        brief.confirmed = updated.get("confirmed", brief.confirmed)
        brief.unclear = updated.get("unclear", brief.unclear)
        brief.missing = updated.get("missing", brief.missing)
        brief.optional = keep_freelancer_links(updated.get("optional", brief.optional), snapshot["optional"])
        brief.questions = updated.get("questions", brief.questions)
        brief.base_amount = max(0.0, float(updated.get("base_amount", brief.base_amount) or 0))
        brief.client_note = updated.get("client_note", brief.client_note)
        brief.readiness_score = compute_readiness_score(brief.to_dict())

        db.session.commit()
        return jsonify({"brief": brief.to_dict(), "changes": changes, "engine": engine})

    @app.post("/api/briefs/<int:brief_id>/undo")
    @jwt_required()
    def undo_refine(brief_id: int):
        brief = _get_owned_brief(brief_id)
        if not brief:
            return jsonify({"error": "Brief not found."}), 404
        history = list(brief.history or [])
        if not history:
            return jsonify({"error": "Nothing to undo."}), 400
        prev = history.pop()
        brief.title = prev.get("title", brief.title)
        brief.summary = prev.get("summary", brief.summary)
        brief.confirmed = prev.get("confirmed", brief.confirmed)
        brief.unclear = prev.get("unclear", brief.unclear)
        brief.missing = prev.get("missing", brief.missing)
        brief.optional = prev.get("optional", brief.optional)
        brief.questions = prev.get("questions", brief.questions)
        brief.base_amount = float(prev.get("base_amount", brief.base_amount) or 0)
        brief.client_note = prev.get("client_note", brief.client_note)
        brief.readiness_score = compute_readiness_score(brief.to_dict())
        brief.history = history
        db.session.commit()
        return jsonify({"brief": brief.to_dict()})

    # ------------------------------------------------------------------
    # Change-Request Guard (protects agreed scope after approval!)
    # ------------------------------------------------------------------
    @app.get("/api/briefs/<int:brief_id>/changes")
    @jwt_required()
    def list_changes(brief_id: int):
        brief = _get_owned_brief(brief_id)
        if not brief:
            return jsonify({"error": "Brief not found."}), 404
        return jsonify({"change_requests": [c.to_dict() for c in brief.change_requests]})

    @app.post("/api/briefs/<int:brief_id>/changes")
    @jwt_required()
    def create_change(brief_id: int):
        brief = _get_owned_brief(brief_id)
        if not brief:
            return jsonify({"error": "Brief not found."}), 404
        data = request.get_json(silent=True) or {}
        title = (data.get("title") or "").strip()
        if not title:
            return jsonify({"error": "Change request title is required."}), 400

        kind = classify(brief, data.get("kind"), max(0.0, float(data.get("extra_amount") or 0)))
        data = {**data, **kind}
        cr = ChangeRequest(
            brief_id=brief.id,
            title=title[:200],
            description=(data.get("description") or "").strip(),
            requested_by=(data.get("requested_by") or "Client").strip()[:120],
            impact_note=(data.get("impact_note") or "Out of original agreed scope — quote before building.").strip()[:250],
            extra_amount=max(0.0, float(data.get("extra_amount") or 0)),
            extra_days=max(0, int(data.get("extra_days") or 0)),
            status=(data.get("status") or "Pending Approval").strip(),
        )
        db.session.add(cr)
        db.session.commit()
        return jsonify({"change_request": cr.to_dict(), "brief": brief.to_dict()}), 201

    @app.put("/api/briefs/<int:brief_id>/changes/<int:cr_id>")
    @jwt_required()
    def update_change(brief_id: int, cr_id: int):
        brief = _get_owned_brief(brief_id)
        if not brief:
            return jsonify({"error": "Brief not found."}), 404
        cr = ChangeRequest.query.filter_by(id=cr_id, brief_id=brief.id).first()
        if not cr:
            return jsonify({"error": "Change request not found."}), 404
        data = request.get_json(silent=True) or {}
        if "title" in data:
            cr.title = str(data["title"]).strip()[:200]
        if "description" in data:
            cr.description = str(data["description"]).strip()
        if "extra_amount" in data:
            cr.extra_amount = max(0.0, float(data["extra_amount"] or 0))
        if "extra_days" in data:
            cr.extra_days = max(0, int(data["extra_days"] or 0))
        if "status" in data and data["status"] in ("Pending Approval", "Approved", "Declined"):
            cr.status = data["status"]
        db.session.commit()
        return jsonify({"change_request": cr.to_dict(), "brief": brief.to_dict()})

    @app.delete("/api/briefs/<int:brief_id>/changes/<int:cr_id>")
    @jwt_required()
    def delete_change(brief_id: int, cr_id: int):
        brief = _get_owned_brief(brief_id)
        if not brief:
            return jsonify({"error": "Brief not found."}), 404
        cr = ChangeRequest.query.filter_by(id=cr_id, brief_id=brief.id).first()
        if not cr:
            return jsonify({"error": "Change request not found."}), 404
        db.session.delete(cr)
        db.session.commit()
        return jsonify({"deleted": True, "brief": brief.to_dict()})

    # ------------------------------------------------------------------
    # Public Zero-Login Interactive Client Form (Format 2!)
    # ------------------------------------------------------------------
    @app.get("/api/client/<string:share_token>")
    def get_client_form(share_token: str):
        brief = Brief.query.filter_by(share_token=share_token).first()
        if not brief or not brief.share_active:
            return jsonify({"error": "This shared brief link is invalid or has been turned off by the freelancer."}), 404
        return jsonify({"brief": brief.to_client_dict()})

    # ------------------------------------------------------------------
    # About Feature (written by Gemini, saved per feature)
    # ------------------------------------------------------------------
    def _about(brief: Brief, feature_id: str, feature: dict) -> dict:
        def fixed(note: str) -> dict:
            return {**explain(feature), "source": "fixed", "note": note}

        wording = f"{feature.get('title')}|{feature.get('benefit')}"
        key = {
            "brief_id": brief.id,
            "feature_id": feature_id[:80],
            "fingerprint": hashlib.sha256(wording.encode()).hexdigest()[:16],
        }
        row = FeatureAbout.query.filter_by(**key).first()
        if row and row.what:
            return {"what": row.what, "help": row.help, "source": "gemini", "note": ""}

        # Already written by Gemini during analysis: no need to call again
        written = str(feature.get("about") or "").strip()
        if written and explain(feature)["what"] == written:
            return {**explain(feature), "source": "gemini", "note": ""}

        if not app.config.get("GEMINI_API_KEY"):
            return fixed("GEMINI_API_KEY is not set on the server")
        now = datetime.now(timezone.utc)
        if row and now - row.tried_at.replace(tzinfo=row.tried_at.tzinfo or timezone.utc) < timedelta(minutes=1):
            return fixed("Gemini did not answer just now. Try again in a minute.")
        if not row:
            row = FeatureAbout(**key)
            db.session.add(row)
        row.tried_at = now  # saved before the call, so repeat clicks cannot drain the quota
        db.session.commit()

        text, reason = ai_about(brief, feature)
        if not text:
            return fixed(reason)
        row.what, row.help = text["what"], text["help"]
        db.session.commit()
        return {**text, "source": "gemini", "note": ""}

    @app.post("/api/briefs/<int:brief_id>/about")
    @jwt_required()
    def own_feature_about(brief_id: int):
        brief = _get_owned_brief(brief_id)
        if not brief:
            return jsonify({"error": "Brief not found."}), 404
        data = request.get_json(silent=True) or {}
        title = str(data.get("title") or "").strip()[:200]
        if not title:
            return jsonify({"error": "Give the feature a name first."}), 400
        feature_id = str(data.get("feature_id") or "")
        stored = next((o for o in brief.optional or [] if o.get("id") == feature_id), {})
        try:
            amount = max(0.0, float(data.get("extra_amount") or 0))
        except (TypeError, ValueError):
            amount = 0.0
        # Use what is on screen, so it also works before Save
        feature = {**stored, "title": title, "benefit": str(data.get("benefit") or "").strip()[:500], "extra_amount": amount}
        if stored.get("title") != title:
            feature.pop("about", None)
        return jsonify(_about(brief, feature_id, feature))

    @app.post("/api/client/<string:share_token>/about")
    def client_feature_about(share_token: str):
        brief = Brief.query.filter_by(share_token=share_token).first()
        if not brief or not brief.share_active:
            return jsonify({"error": "This shared brief link is no longer active."}), 404
        data = request.get_json(silent=True) or {}
        feature = next((o for o in brief.optional or [] if o.get("id") == data.get("feature_id")), None)
        if not feature:
            return jsonify({"error": "That feature is no longer in this brief. Please refresh the page."}), 404
        result = _about(brief, str(feature.get("id")), feature)
        result.pop("note")  # server details are for the freelancer only
        return jsonify(result)

    @app.post("/api/briefs/<int:brief_id>/video")
    @jwt_required()
    def own_feature_video(brief_id: int):
        if not _get_owned_brief(brief_id):
            return jsonify({"error": "Brief not found."}), 404
        data = request.get_json(silent=True) or {}
        item = {"title": str(data.get("title") or "")[:200], "video_url": data.get("video_url")}
        return jsonify({"video": playable_video(item, app.config.get("YOUTUBE_API_KEY", ""))})

    @app.post("/api/client/<string:share_token>/video")
    def client_feature_video(share_token: str):
        brief = Brief.query.filter_by(share_token=share_token).first()
        if not brief or not brief.share_active:
            return jsonify({"error": "This client brief link is invalid or disabled."}), 404
        feature_id = str((request.get_json(silent=True) or {}).get("feature_id") or "")
        feature = next((i for i in brief.optional or [] if str(i.get("id")) == feature_id), None)
        if not feature:
            return jsonify({"error": "Feature not found."}), 404
        video = playable_video(feature, app.config.get("YOUTUBE_API_KEY", ""))
        if video:
            video.pop("note", None)  # setup problems are for the freelancer only
        return jsonify({"video": video})

    @app.post("/api/client/<string:share_token>/ask")
    def ask_about_feature(share_token: str):
        brief = Brief.query.filter_by(share_token=share_token).first()
        if not brief or not brief.share_active:
            return jsonify({"error": "This shared brief link is no longer active."}), 404

        data = request.get_json(silent=True) or {}
        question = " ".join(str(data.get("question") or "").split())
        if not 3 <= len(question) <= MAX_QUESTION_CHARS:
            return jsonify({"error": f"Please ask a question of 3 to {MAX_QUESTION_CHARS} characters."}), 400
        feature = next((o for o in brief.optional or [] if o.get("id") == data.get("feature_id")), None)
        if not feature:
            return jsonify({"error": "That feature is no longer in this brief. Please refresh the page."}), 404

        limit = app.config.get("CLIENT_QUESTION_LIMIT", 10)
        row = FeatureQuestion(
            brief_id=brief.id,
            feature_id=str(feature.get("id"))[:80],
            feature_title=str(feature.get("title") or "")[:200],
            question=question,
        )
        # Save first, then count, so parallel requests cannot slip past the limit
        db.session.add(row)
        db.session.commit()
        used = FeatureQuestion.query.filter(FeatureQuestion.brief_id == brief.id, FeatureQuestion.id <= row.id).count()
        if used > limit:
            db.session.delete(row)
            db.session.commit()
            return jsonify({"error": f"You have used all {limit} questions. Your developer can answer anything else."}), 429

        row.answer, row.source = answer_question(brief, feature, question, bool(app.config.get("GEMINI_API_KEY")))
        db.session.commit()
        return jsonify({"answer": row.answer, "questions_left": max(0, limit - used)})

    @app.post("/api/client/<string:share_token>/submit")
    def submit_client_form(share_token: str):
        brief = Brief.query.filter_by(share_token=share_token).first()
        if not brief or not brief.share_active:
            return jsonify({"error": "This shared brief link is no longer active."}), 404

        if is_locked(brief):
            return jsonify({"error": "This brief is already approved. Ask your developer to make changes."}), 409

        if brief.client_response and not brief.client_response.get("reopened"):
            return jsonify({"error": "You have already sent your choices. Ask your developer to reopen the form."}), 409

        data = request.get_json(silent=True) or {}
        client_name = (data.get("client_name") or brief.client_name or "Client").strip()[:120]
        answers = data.get("answers") or {}
        missing_choices = data.get("missing_choices") or {}
        optional_choices = data.get("optional_choices") or {}
        liked_reference_ids = data.get("liked_reference_ids") or []
        comments = (data.get("comments") or "").strip()[:2000]
        approved_scope = bool(data.get("approved_scope", False))

        try:
            files = clean_images(data.get("files"))
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400

        brief.client_name = client_name
        brief.client_response = {
            "files": files,
            "client_name": client_name,
            "answers": answers,
            "missing_choices": missing_choices,
            "optional_choices": optional_choices,
            "liked_reference_ids": liked_reference_ids,
            "comments": comments,
            "approved_scope": approved_scope,
            "submitted_at": Brief.updated_at.default.arg(None).isoformat()
            if False
            else __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(),
        }
        brief.status = "Approved" if approved_scope else "Client Responded"
        if approved_scope:
            approval_lock(brief)
            lock_policy(brief)
        brief.readiness_score = compute_readiness_score(brief.to_dict())
        db.session.commit()

        return jsonify({"brief": brief.to_client_dict(), "message": "Thank you! Your choices have been saved."})

    @app.post("/api/briefs/<int:brief_id>/reopen")
    @jwt_required()
    def reopen_client_form(brief_id: int):
        brief = _get_owned_brief(brief_id)
        if not brief or not brief.client_response:
            return jsonify({"error": "There is no client reply to reopen."}), 404
        if is_locked(brief):
            return jsonify({"error": "This brief is approved and its price is locked, so it cannot be reopened."}), 409
        brief.client_response = {**brief.client_response, "reopened": True}
        db.session.commit()
        return jsonify({"brief": brief.to_dict()})

    return app


def seed_demo_account() -> User:
    """Create a demo judge account with two contrasting sample briefs (Vague vs Detailed)."""
    user = User.query.filter_by(email=DEMO_EMAIL).first()
    if user:
        return user

    user = User(
        name="Team Ukdiche Modak (Demo)",
        email=DEMO_EMAIL,
        role="Freelancer",
        is_demo=True,
    )
    user.set_password(DEMO_PASSWORD)
    db.session.add(user)
    db.session.commit()

    # Sample 2: Detailed Clinic Request (shows Smart Questions skipping redundant prompts!)
    a2, m2, mi2 = analyze_client_text(SAMPLE_DETAILED_CLINIC, domain="clinic", client_name="SmileCare Dental")
    b2 = Brief(
        user_id=user.id,
        title="SmileCare Dental — Clear Detailed Brief",
        client_name="SmileCare Dental",
        domain=a2["domain"],
        status="Draft",
        raw_text=SAMPLE_DETAILED_CLINIC,
        masked_text=m2,
        masked_items=mi2,
        analysis_engine=a2["analysis_engine"],
        summary=a2["summary"],
        urgency_alert=a2.get("urgency_alert"),
        conflict_alert=a2.get("conflict_alert"),
        confirmed=a2["confirmed"],
        unclear=a2["unclear"],
        missing=a2["missing"],
        optional=a2["optional"],
        questions=a2["questions"],
        glossary=a2["glossary"],
        suggested_references=a2["suggested_references"],
        selected_reference_ids=a2["selected_reference_ids"],
        base_amount=a2["base_amount"],
        readiness_score=a2["readiness_score"],
        share_token="demo-smilecare",
    )
    db.session.add(b2)
    db.session.commit()

    # Sample 1: Vague Restaurant Request (added second so it opens FIRST in demo workspace!)
    a1, m1, mi1 = analyze_client_text(SAMPLE_VAGUE_RESTAURANT, domain="restaurant", client_name="Spice & Basil")
    b1 = Brief(
        user_id=user.id,
        title="Spice & Basil — Restaurant Website",
        client_name="Spice & Basil",
        domain=a1["domain"],
        status="Shared",
        raw_text=SAMPLE_VAGUE_RESTAURANT,
        masked_text=m1,
        masked_items=mi1,
        analysis_engine=a1["analysis_engine"],
        summary=a1["summary"],
        urgency_alert=a1.get("urgency_alert"),
        conflict_alert=a1.get("conflict_alert"),
        confirmed=a1["confirmed"],
        unclear=a1["unclear"],
        missing=a1["missing"],
        optional=a1["optional"],
        questions=a1["questions"],
        glossary=a1["glossary"],
        suggested_references=a1["suggested_references"],
        selected_reference_ids=a1["selected_reference_ids"],
        base_amount=a1["base_amount"],
        readiness_score=a1["readiness_score"],
        share_token="demo-spice-basil",
    )
    db.session.add(b1)
    db.session.commit()

    # Seed one example Change Request so judges immediately see the Change-Request Guard!
    cr1 = ChangeRequest(
        brief_id=b1.id,
        title="Add live delivery rider tracking",
        description="Client texted after seeing the draft: 'Can we also add live rider GPS tracking?'",
        requested_by="Spice & Basil Owner",
        impact_note="Not in original scope — needs map API + rider app integration.",
        extra_amount=12000,
        extra_days=7,
        status="Pending Approval",
    )
    db.session.add(cr1)
    db.session.commit()
    return user


app = create_app()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)