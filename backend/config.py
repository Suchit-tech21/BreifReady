import os
from datetime import timedelta
from dotenv import load_dotenv

load_dotenv()


def _normalize_db_url(raw_url: str | None) -> str:
    if not raw_url or not raw_url.strip():
        return "sqlite:///briefready.db"
    url = raw_url.strip()
    # Neon/Heroku/Render sometimes emit postgres:// which SQLAlchemy 2.x rejects
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql://", 1)
    return url


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-key-change-in-production")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "dev-jwt-secret-change-in-production")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(days=7)

    SQLALCHEMY_DATABASE_URI = _normalize_db_url(os.getenv("DATABASE_URL"))
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = (
        {"pool_pre_ping": True}
        if SQLALCHEMY_DATABASE_URI.startswith("postgresql")
        else {}
    )

    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip()
    # Lets "Feature Video" find and play one video (YouTube Data API v3)
    YOUTUBE_API_KEY = os.getenv("YOUTUBE_API_KEY", "").strip()
    # "Ask about this feature" questions allowed per brief (the client link has no login)
    CLIENT_QUESTION_LIMIT = int(os.getenv("CLIENT_QUESTION_LIMIT", "10"))

    CORS_ORIGINS = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
        ).split(",")
        if origin.strip()
    ]
