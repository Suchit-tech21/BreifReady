from datetime import datetime, timedelta, timezone

import pytest

import feature_help
from feature_help import fixed_answer, is_safe_reply, safe_https_url, video_for
from models import FeatureAbout, FeatureQuestion, db
from test_core import client  # noqa: F401


@pytest.fixture()
def shared(client):
    r = client.post("/api/auth/register", json={"name": "f", "email": "f@h.io", "password": "secret123"}).get_json()
    auth = {"Authorization": f"Bearer {r['token']}"}
    brief = client.post(
        "/api/briefs/analyze", json={"raw_text": "Restaurant website for dishes and orders", "domain": "restaurant"}, headers=auth
    ).get_json()["brief"]
    feature = brief["optional"][0]
    ask = lambda q, fid=feature["id"]: client.post(
        f"/api/client/{brief['share_token']}/ask", json={"feature_id": fid, "question": q}
    )
    return client, auth, brief, feature, ask


def test_client_sees_explanation_and_search_link(shared):
    client, _, brief, _, _ = shared
    form = client.get(f"/api/client/{brief['share_token']}").get_json()["brief"]
    assert form["feature_questions_left"] == 10
    item = form["optional"][0]
    assert item["explanation"]["what"] and item["video"]["kind"] == "search"
    assert item["video"]["url"].startswith("https://www.youtube.com/results?search_query=")


def test_ask_without_ai_uses_fixed_answers_and_freelancer_sees_them(shared):
    client, auth, brief, feature, ask = shared
    later = ask("Can I add it later?").get_json()
    assert "change request" in later["answer"] and later["questions_left"] == 9
    assert ask("Does it work with my old printer?").get_json()["answer"] == feature_help.CONFIRM
    seen = client.get(f"/api/briefs/{brief['id']}", headers=auth).get_json()["brief"]["feature_questions"]
    assert [q["question"] for q in seen] == ["Can I add it later?", "Does it work with my old printer?"]


def test_limit_validation_and_disabled_link(shared):
    client, auth, brief, _, ask = shared
    assert ask("").status_code == 400
    assert ask("x" * 201).status_code == 400
    assert ask("Why do I need this?", "nope").status_code == 404
    assert [ask("Why do I need this?").status_code for _ in range(11)] == [200] * 10 + [429]
    client.post(f"/api/briefs/{brief['id']}/toggle-share", json={"share_active": False}, headers=auth)
    assert ask("Why do I need this?").status_code == 404


def test_gemini_good_bad_and_busy(shared, monkeypatch):
    client, _, _, feature, ask = shared
    client.application.config["GEMINI_API_KEY"] = "test-key"
    sent = []

    def reply(text):
        def fake(system, prompt, timeout):
            sent.append(prompt)
            return {"answer": text}
        monkeypatch.setattr(feature_help, "_call_gemini_json", fake)

    reply("Guests can order from their table.")
    assert ask("Why? call me on 9876543210").get_json()["answer"] == "Guests can order from their table."
    assert "9876543210" not in sent[-1]

    reply("It costs ₹999 and will boost your sales.")
    assert "999" not in ask("Why do I need this?").get_json()["answer"]

    def busy(*args, **kwargs):
        raise RuntimeError("503")

    monkeypatch.setattr(feature_help, "_call_gemini_json", busy)
    assert ask("Why do I need this?").get_json()["answer"].startswith(feature["benefit"])


@pytest.mark.parametrize(
    "reply,ok",
    [
        ("It is listed at ₹6,500.", True),
        ("It is listed at Rs. 6500.", True),
        ("Guests can order without waiting.", True),
        ("It is only ₹2,000.", False),
        ("About 3k rupees.", False),
        ("It costs 9000.", False),
        ("This will increase your sales.", False),
        ("Guaranteed to work.", False),
        ("Ready in 3 days.", False),
        ("Watch https://youtu.be/abcdefghijk", False),
        ("Hurry, add it today.", False),
    ],
)
def test_reply_safety_check(reply, ok):
    assert is_safe_reply(reply, 6500) is ok


def test_fixed_price_answer_uses_indian_grouping():
    assert fixed_answer({"title": "X", "extra_amount": 150000}, "What is the price?") == "The brief lists this at ₹1,50,000."


def test_video_links():
    for url in ("https://youtu.be/abcdefghijk", "https://www.youtube.com/watch?v=abcdefghijk",
                "https://youtube.com/shorts/abcdefghijk"):
        assert video_for({"title": "X", "video_url": url})["embed_url"].endswith("/embed/abcdefghijk")
    assert video_for({"title": "X", "video_url": "https://vimeo.com/1"})["kind"] == "link"
    for bad in ("http://youtu.be/abcdefghijk", "javascript:alert(1)", "https://a@evil.com", "https://", "https://[x"):
        assert safe_https_url(bad) == ""
        assert video_for({"title": "X", "video_url": bad})["kind"] == "search"
    assert video_for({"title": ""}) is None


def test_saved_default_video(monkeypatch):
    monkeypatch.setattr(feature_help, "DEFAULT_VIDEOS", [(r"whatsapp.*order", "https://youtu.be/abcdefghijk")])
    assert video_for({"title": "WhatsApp Order Alerts"})["kind"] == "youtube"
    assert video_for({"title": "WhatsApp Visit Reminders"})["kind"] == "search"


def test_save_rejects_http_and_ai_edit_cannot_change_links(shared, monkeypatch):
    client, auth, brief, _, _ = shared
    url = f"/api/briefs/{brief['id']}"
    items = brief["optional"]
    items[0]["video_url"] = "http://example.com/v"
    assert client.put(url, json={"optional": items}, headers=auth).status_code == 400
    items[0]["video_url"] = "https://youtu.be/abcdefghijk"
    assert client.put(url, json={"optional": items}, headers=auth).status_code == 200

    def made_up(current, instruction):
        edited = [dict(i, video_url="https://made-up.example/x") for i in current["optional"]]
        return {**current, "optional": edited}, ["changed"], "gemini-live"

    monkeypatch.setattr("app.refine_brief_with_prompt", made_up)
    after = client.post(f"{url}/refine", json={"instruction": "add videos"}, headers=auth).get_json()["brief"]["optional"]
    assert after[0]["video_url"] == "https://youtu.be/abcdefghijk"
    assert all("video_url" not in i for i in after[1:])


def test_delete_brief_removes_questions(shared):
    client, auth, brief, _, ask = shared
    ask("Why do I need this?")
    assert client.delete(f"/api/briefs/{brief['id']}", headers=auth).status_code == 200
    assert db.session.query(FeatureQuestion).count() == 0


def test_every_built_in_feature_has_a_fixed_explanation():
    from ai_engine import DOMAIN_BLUEPRINTS

    titles = [title for bp in DOMAIN_BLUEPRINTS.values() for title, _, _ in bp["optional_rules"]]
    assert [t for t in titles if not feature_help._note(t)[0]] == []


def test_freelancer_gets_about_and_video_without_typing_anything(shared):
    _, _, brief, feature, _ = shared
    info = brief["feature_info"][feature["id"]]
    assert info["explanation"]["what"] and info["video"]["url"].startswith("https://www.youtube.com/results")


def test_about_text_from_ai_is_used_only_when_honest():
    item = {"title": "Online Table Reservation Feature", "benefit": "Fills seats.", "extra_amount": 4500}
    assert "time slot" in feature_help.explain(item)["what"]
    assert feature_help.explain({**item, "about": "Diners pick a table and time."})["what"] == "Diners pick a table and time."
    assert "guarantee" not in feature_help.explain({**item, "about": "Guaranteed to fill tables."})["what"]
    assert "Feature" not in video_for(item)["url"]


def test_about_comes_from_gemini_once_and_is_shared(shared, monkeypatch):
    client, auth, brief, feature, _ = shared
    client.application.config["GEMINI_API_KEY"] = "test-key"
    calls = []

    def fake(system, prompt, timeout):
        calls.append(prompt)
        return {"what": "Guests order from their table.", "help": "Staff take fewer orders by hand."}

    monkeypatch.setattr(feature_help, "_call_gemini_json", fake)
    public = lambda: client.post(f"/api/client/{brief['share_token']}/about", json={"feature_id": feature["id"]}).get_json()
    assert public() == {"what": "Guests order from their table.", "help": "Staff take fewer orders by hand.", "source": "gemini"}
    assert public()["source"] == "gemini"
    own = client.post(f"/api/briefs/{brief['id']}/about", headers=auth, json={
        "feature_id": feature["id"], "title": feature["title"], "benefit": feature["benefit"]}).get_json()
    assert own["source"] == "gemini" and len(calls) == 1
    # rewording the feature asks again
    client.post(f"/api/briefs/{brief['id']}/about", headers=auth, json={"feature_id": feature["id"], "title": "Gift Cards"})
    assert len(calls) == 2 and "Gift Cards" in calls[-1]
    assert client.delete(f"/api/briefs/{brief['id']}", headers=auth).status_code == 200
    assert db.session.query(FeatureAbout).count() == 0


def test_about_falls_back_waits_and_retries(shared, monkeypatch):
    client, auth, brief, feature, _ = shared
    url = f"/api/briefs/{brief['id']}/about"
    body = {"feature_id": feature["id"], "title": feature["title"], "benefit": feature["benefit"]}
    ask = lambda: client.post(url, headers=auth, json=body).get_json()
    assert "GEMINI_API_KEY" in ask()["note"]

    client.application.config["GEMINI_API_KEY"] = "test-key"
    calls = []

    def busy(*args, **kwargs):
        calls.append(1)
        raise RuntimeError("503")

    monkeypatch.setattr(feature_help, "_call_gemini_json", busy)
    assert ask()["source"] == "fixed" and ask()["source"] == "fixed"
    assert len(calls) == 1  # no second call within a minute

    row = db.session.query(FeatureAbout).one()
    row.tried_at = datetime.now(timezone.utc) - timedelta(minutes=2)
    db.session.commit()
    monkeypatch.setattr(feature_help, "_call_gemini_json", lambda *a, **k: {"what": "Guaranteed more sales.", "help": ""})
    assert "honesty" in ask()["note"]


def test_about_needs_a_live_link_and_the_right_owner(shared):
    client, auth, brief, feature, _ = shared
    other = client.post("/api/auth/register", json={"name": "o", "email": "o@h.io", "password": "secret123"}).get_json()
    assert client.post(f"/api/briefs/{brief['id']}/about", json={"title": "X"},
                       headers={"Authorization": f"Bearer {other['token']}"}).status_code == 404
    public = f"/api/client/{brief['share_token']}/about"
    assert client.post(public, json={"feature_id": "nope"}).status_code == 404
    client.post(f"/api/briefs/{brief['id']}/toggle-share", json={"share_active": False}, headers=auth)
    assert client.post(public, json={"feature_id": feature["id"]}).status_code == 404
