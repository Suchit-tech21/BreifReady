import pytest

from ai_engine import (
    analyze_client_text,
    compute_readiness_score,
    mask_sensitive_data,
    verify_source_quotes,
)
from app import create_app
from models import db


@pytest.fixture()
def client():
    app = create_app(
        {
            "TESTING": True,
            "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
            "GEMINI_API_KEY": "",
        }
    )
    with app.app_context():
        db.create_all()
        with app.test_client() as test_client:
            yield test_client


def test_privacy_masking_strips_phone_and_email():
    text = "Call me on 9876543210 or email raj@spice.in please!"
    masked, items = mask_sensitive_data(text)
    assert "9876543210" not in masked
    assert "raj@spice.in" not in masked
    assert "[PHONE_REDACTED]" in masked
    assert "[EMAIL_REDACTED]" in masked
    assert len(items) == 2


def test_quote_verification_demotes_hallucinated_items():
    raw = "I want a website for dishes and orders."
    confirmed = [
        {"id": "c1", "title": "Orders", "source_quote": "orders"},
        {"id": "c2", "title": "Live Drone Delivery", "source_quote": "drone delivery"},
    ]
    verified, unclear = verify_source_quotes(raw, confirmed, [])
    assert len(verified) == 1
    assert verified[0]["title"] == "Orders"
    assert len(unclear) == 1
    assert unclear[0]["needs_review"] is True
    assert "Drone" in unclear[0]["title"]


def test_smart_questions_fewer_for_detailed_request():
    vague = "I need a modern website for my restaurant to manage payment, dishes and orders urgently."
    detailed = (
        "We need a mobile-friendly website for SmileCare Dental Clinic with doctor profiles, "
        "treatments list, online appointment booking slots, clinic address and timings, patient FAQs, "
        "and WhatsApp reminders. We already have doctor photos ready, patients will call to reschedule, "
        "only name and phone are collected, and launch deadline is 25 January 2027."
    )
    vague_res, _, _ = analyze_client_text(vague, domain="restaurant")
    det_res, _, _ = analyze_client_text(detailed, domain="clinic")

    assert len(vague_res["questions"]) > len(det_res["questions"])
    assert vague_res["urgency_alert"] is not None
    assert det_res["urgency_alert"] is None
    assert det_res["readiness_score"] > vague_res["readiness_score"]


def test_exact_pricing_rule_only_optional_has_extra_amount_by_default():
    res, _, _ = analyze_client_text(
        "Need a restaurant website for dishes, orders and payment.", domain="restaurant"
    )
    for bucket in ("confirmed", "unclear", "missing"):
        for item in res[bucket]:
            assert item["has_extra_amount"] is False
            assert item["extra_amount"] == 0
    assert len(res["optional"]) >= 3
    for item in res["optional"]:
        assert item["has_extra_amount"] is True
        assert item["extra_amount"] > 0


def test_register_login_analyze_refine_client_submit_flow(client):
    # 1. Register a brand new user
    reg = client.post(
        "/api/auth/register",
        json={"name": "Shivangi", "email": "shivangi@test.com", "password": "password123"},
    )
    assert reg.status_code == 201
    token = reg.get_json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Analyze client text
    ana = client.post(
        "/api/briefs/analyze",
        headers=headers,
        json={
            "raw_text": "Need a modern restaurant site for dishes, orders and payment urgently. Call 9876543210.",
            "client_name": "Cafe Aroma",
        },
    )
    assert ana.status_code == 201
    brief = ana.get_json()["brief"]
    brief_id = brief["id"]
    assert len(brief["masked_items"]) == 1
    assert len(brief["suggested_references"]) == 6
    assert len(brief["selected_reference_ids"]) <= 3

    # 3. Prompt refine: add optional feature with price
    ref = client.post(
        f"/api/briefs/{brief_id}/refine",
        headers=headers,
        json={"instruction": "Add gift voucher cards for ₹3500"},
    )
    assert ref.status_code == 200
    refined = ref.get_json()["brief"]
    assert any("gift voucher" in o["title"].lower() for o in refined["optional"])
    assert refined["can_undo"] is True

    # 4. Zero-login Client Form view & submit
    share_token = refined["share_token"]
    pub = client.get(f"/api/client/{share_token}")
    assert pub.status_code == 200
    pub_brief = pub.get_json()["brief"]
    assert len(pub_brief["selected_references"]) <= 3

    first_opt_id = pub_brief["optional"][0]["id"]
    answers = {q["id"]: (q["options"][0] if q["options"] else "Yes") for q in pub_brief["questions"]}
    missing_choices = {m["id"]: "include" for m in pub_brief["missing"]}

    sub = client.post(
        f"/api/client/{share_token}/submit",
        json={
            "client_name": "Cafe Aroma Owner",
            "answers": answers,
            "missing_choices": missing_choices,
            "optional_choices": {first_opt_id: "yes"},
            "approved_scope": True,
        },
    )
    assert sub.status_code == 200
    updated_pub = sub.get_json()["brief"]
    assert updated_pub["status"] == "Approved"
    assert updated_pub["readiness_score"] >= 85
    assert updated_pub["totals"]["selected_optional_total"] > 0

    # 5. Change-request guard
    cr = client.post(
        f"/api/briefs/{brief_id}/changes",
        headers=headers,
        json={"title": "Add catering quote calculator", "extra_amount": 8000, "extra_days": 4},
    )
    assert cr.status_code == 201
    assert len(cr.get_json()["brief"]["change_requests"]) == 1

    # 6. Undo works
    undo = client.post(f"/api/briefs/{brief_id}/undo", headers=headers)
    assert undo.status_code == 200

    # 7. Delete project revokes client share link
    dele = client.delete(f"/api/briefs/{brief_id}", headers=headers)
    assert dele.status_code == 200
    assert client.get(f"/api/client/{share_token}").status_code == 404


def test_readiness_score_bounds():
    assert 10 <= compute_readiness_score({}) <= 100


def test_thin_message_gets_discovery_questions_and_manual_domain_wins():
    res, _, _ = analyze_client_text("make a advanced website quickly")
    assert res["questions"][0]["options"][:2] == ["Within 7 days", "Within 15 days"]
    assert res["questions"][1]["question"].startswith("What does your business")
    assert 4 <= len(res["questions"]) <= 7
    gym, _, _ = analyze_client_text("make a website", domain="fitness")
    assert gym["domain"] == "fitness"
    assert not gym["questions"][0]["question"].startswith("What does your business")


def test_named_payment_mode_is_confirmed_not_treated_as_vague():
    res, _, _ = analyze_client_text("Gym website with online fee payment by UPI")
    assert any("Payment:" in i["title"] for i in res["confirmed"])
    assert not any(i["title"] == "Project basics not described yet" for i in res["unclear"])


def test_gemini_questions_are_kept_for_short_messages(monkeypatch):
    import ai_engine
    monkeypatch.setattr(ai_engine.Config, "GEMINI_API_KEY", "x")
    monkeypatch.setattr(ai_engine, "_call_gemini_json", lambda *a, **k: {
        "domain": "salon",
        "missing": [{"title": "Booking method", "importance": 80, "reason": "Salon visits"}],
        "questions": [{"question": "How should customers book?", "related_title": "Booking method"}],
    })
    res, _, _ = ai_engine.analyze_client_text("website for my salon")
    assert [q["question"] for q in res["questions"]] == ["How should customers book?"]


def test_client_image_upload_validation():
    import base64
    import pytest
    from uploads import clean_images

    png = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\n123").decode()
    assert clean_images([{"name": "logo.png", "data": png}])[0]["name"] == "logo.png"
    assert clean_images(None) == []
    fake = "data:image/png;base64," + base64.b64encode(b"<svg/>").decode()
    with pytest.raises(ValueError):
        clean_images([{"data": fake}])
    with pytest.raises(ValueError):
        clean_images([{"data": png}] * 4)


def test_refused_feature_is_not_confirmed():
    res, _, _ = analyze_client_text("I don't need online booking for my salon, just show prices")
    assert not any("Booking" in i["title"] for i in res["confirmed"])
    assert not any("Booking" in o["title"] for o in res["optional"])


def test_paid_addon_does_not_repeat_confirmed_payment_and_shop_is_confirmed():
    gym, _, _ = analyze_client_text("Gym website with online fee payment by UPI")
    assert not any("Payment" in o["title"] for o in gym["optional"])
    shop, _, _ = analyze_client_text("online shop for clothes")
    assert any(i["title"] == "Online Shop" for i in shop["confirmed"])


def test_refused_feature_is_absent_from_every_section():
    res, _, _ = analyze_client_text("I don't need online booking for my salon, just show prices")
    text = " ".join(
        [i["title"] for k in ("confirmed", "missing", "unclear", "optional") for i in res[k]]
        + [q["question"] + " ".join(q["options"]) for q in res["questions"]]
    ).lower()
    assert "book" not in text
