import video_search
from models import FeatureVideo, db
from test_core import client  # noqa: F401


def clip(vid, title, duration="PT2M", views=1000):
    return {"id": vid, "snippet": {"title": title}, "contentDetails": {"duration": duration},
            "statistics": {"viewCount": str(views)}, "status": {"embeddable": True}}


def test_picks_an_overview_not_a_tutorial():
    videos = [
        clip("a", "Table Reservation tutorial in PHP", views=10**7),
        clip("b", "Table reservation full walkthrough", "PT40M"),
        clip("c", "Cute cats", views=10**7),
        clip("d", "What is a table reservation system? Explained"),
    ]
    assert video_search.pick_video("table reservation", videos) == "d"
    assert video_search.pick_video("table reservation", videos[:3]) == ""


def test_search_runs_once_per_topic(client, monkeypatch):
    calls = []
    monkeypatch.setattr(video_search, "_search", lambda topic, key: calls.append(topic) or "abcdefghijk")
    with client.application.app_context():
        assert video_search.find_video("Loyalty Feature", "k") == ("abcdefghijk", "")
        assert video_search.find_video("loyalty", "k") == ("abcdefghijk", "")
        assert "YOUTUBE_API_KEY" in video_search.find_video("loyalty", "")[1]
        assert calls == ["loyalty"] and db.session.query(FeatureVideo).count() == 1


def test_falls_back_to_a_labelled_reference(monkeypatch):
    results = [clip("abcdefghijk", "Table booking in React tutorial", "PT15M")]
    monkeypatch.setattr(video_search, "_candidates", lambda query, key: results)
    assert video_search._search("table reservation", "k") == "~abcdefghijk"
    results[0] = clip("abcdefghijk", "Virtual Table Booking live project demo", "PT11M")
    assert video_search._search("table reservation system", "k") == "~abcdefghijk"
    results.clear()
    assert video_search._search("table reservation", "k") == ""
