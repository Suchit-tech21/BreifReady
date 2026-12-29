"""Find one short overview video for a feature with the official YouTube Data API.

Results are saved and shared by all briefs, because search has a small daily quota.
"""
from __future__ import annotations

import logging
import math
import re
from datetime import datetime, timedelta, timezone

import requests
from sqlalchemy.exc import IntegrityError


API = "https://www.googleapis.com/youtube/v3/"
KEEP_FOUND = timedelta(days=30)   # YouTube's policy limit for stored API data
RETRY_AFTER = timedelta(minutes=1)
_failed: dict = {}
MIN_SECONDS, MAX_SECONDS = 40, 8 * 60
MAX_REFERENCE_SECONDS = 20 * 60
REFERENCE = "~"  # saved in front of the id when the video is not an exact match

_TECHNICAL = re.compile(
    r"tutorial|how to (build|create|make|add|set ?up|integrate|develop|code|install)|\bcod(e|ing)\b|programming"
    r"|developer|source code|full course|\bproject\b|\b(php|react|python|javascript|java|html|css|node ?js|django"
    r"|laravel|flutter|wordpress|shopify|wix|elementor|plugin|sql|api|sdk)\b",
    re.I,
)
_OVERVIEW = re.compile(r"what is|what are|explained|overview|introduction|demo|how (it|they) works?|benefits", re.I)
_SKIP = {"website", "online", "feature", "module", "system", "with", "from", "your", "the", "and", "for"}


def _topic(title: str) -> str:
    return re.sub(r"\s+(feature|module)$", "", title.strip(), flags=re.I).lower()[:180]


def _words(text: str) -> set[str]:
    text = re.sub(r"reserv\w*|appointments?", "booking", text.lower())
    return {w.rstrip("s") for w in re.findall(r"[a-z]{3,}", text.lower()) if w not in _SKIP}


def _seconds(duration: str) -> int:
    m = re.fullmatch(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", duration or "")
    return sum(int(v or 0) * f for v, f in zip(m.groups(), (3600, 60, 1))) if m else 0


def pick_video(topic: str, videos: list, reference: bool = False) -> str:
    """Id of the most suitable video, or "" if none is good enough.

    A reference pick allows technical and longer videos that only partly match the title.
    """
    wanted = _words(topic)
    best, best_score = "", 0.0
    for position, v in enumerate(videos):
        title = v.get("snippet", {}).get("title", "")
        seconds = _seconds(v.get("contentDetails", {}).get("duration", ""))
        match = len(wanted & _words(title)) / len(wanted) if wanted else 0
        limit = MAX_REFERENCE_SECONDS if reference else MAX_SECONDS
        if not MIN_SECONDS <= seconds <= limit:
            continue
        if (match == 0) if reference else (match < 0.5 or _TECHNICAL.search(title)):
            continue
        if not v.get("status", {}).get("embeddable", False):
            continue
        views = int(v.get("statistics", {}).get("viewCount", 0))
        score = 10 * match + (3 if _OVERVIEW.search(title) else 0) + math.log10(views + 1) - 0.2 * position
        if score > best_score:
            best, best_score = v.get("id", ""), score
    return best


def _get(path: str, key: str, params: dict) -> dict:
    # The key goes in a header so that it never appears in logged URLs
    response = requests.get(API + path, params=params, headers={"X-Goog-Api-Key": key}, timeout=10)
    response.raise_for_status()
    return response.json()


def _candidates(query: str, key: str) -> list:
    found = _get("search", key, {
        "part": "snippet", "q": query, "type": "video",
        "videoEmbeddable": "true", "videoSyndicated": "true", "safeSearch": "strict",
        "relevanceLanguage": "en", "maxResults": 25,
    })
    ids = [i["id"]["videoId"] for i in found.get("items", []) if i.get("id", {}).get("videoId")]
    if not ids:
        return []
    details = _get("videos", key, {"part": "snippet,contentDetails,statistics,status", "id": ",".join(ids)})
    by_id = {v["id"]: v for v in details.get("items", [])}
    return [by_id[i] for i in ids if i in by_id]


def _search(topic: str, key: str) -> str:
    """An exact overview if there is one, else a related video marked as a reference."""
    overview = _candidates(f"what is {topic} explained for business", key)
    video_id = pick_video(topic, overview)
    if video_id:
        return video_id
    related = _candidates(f"how {topic} works demo", key)
    # Last resort: YouTube's own top result that can be embedded
    video_id = pick_video(topic, related + overview, reference=True) or next(
        (v["id"] for v in related + overview if v.get("status", {}).get("embeddable")), ""
    )
    return REFERENCE + video_id if video_id else ""


def _problem(exc: Exception) -> str:
    response = getattr(exc, "response", None)
    if response is None:
        return f"YouTube could not be reached ({type(exc).__name__})."
    try:
        detail = str(response.json()["error"]["message"])[:200]
    except Exception:
        detail = ""
    return f"YouTube returned HTTP {response.status_code}. {detail}".strip()


def find_video(title: str, key: str) -> tuple[str, str]:
    """(video id, "") or ("", reason). The id starts with REFERENCE if it is not exact."""
    from models import FeatureVideo, db  # here, because models imports feature_help

    topic = _topic(title)
    if not key:
        return "", "YOUTUBE_API_KEY is not set on the server."
    if not topic:
        return "", "Give the feature a name first."
    now = datetime.now(timezone.utc)
    row = db.session.get(FeatureVideo, topic)
    if row and row.video_id and row.expires_at.replace(tzinfo=timezone.utc) > now:
        return row.video_id, ""
    # Failures are only remembered briefly, and never in the database
    until, reason = _failed.get((topic, key), (now, ""))
    if until > now:
        return "", reason
    try:
        video_id, reason = _search(topic, key), "YouTube returned no video that can be embedded."
    except Exception as exc:
        logging.exception("YouTube search failed")
        video_id, reason = "", _problem(exc)
    if not video_id:
        _failed[(topic, key)] = (now + RETRY_AFTER, reason)
        return "", reason
    row = row or FeatureVideo(topic=topic)
    row.video_id, row.expires_at = video_id, now + KEEP_FOUND
    db.session.add(row)
    try:
        db.session.commit()
    except IntegrityError:  # another request saved the same topic first
        db.session.rollback()
    return video_id, ""
