import re
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import bcrypt
import jwt

from app.core.config import get_settings

SENSITIVE_INPUT_PATTERNS = [
    re.compile(r"\bcvv\b", re.IGNORECASE),
    re.compile(r"\bpin\s*(code|number)?\b", re.IGNORECASE),
    re.compile(r"\botp\b", re.IGNORECASE),
    re.compile(r"\bbank(ing)?\s+password\b", re.IGNORECASE),
    re.compile(r"\bcard\s+number\b", re.IGNORECASE),
    re.compile(r"\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b"),
]


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: str, email: str, role: str = "user") -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "email": email,
        "role": role,
        "iat": now,
        "exp": now + timedelta(minutes=settings.jwt_expires_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> Optional[dict[str, Any]]:
    settings = get_settings()
    try:
        return jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
        )
    except jwt.PyJWTError:
        return None


def contains_sensitive_financial_credentials(text: str) -> bool:
    """Detect banking passwords, PINs, CVVs, OTPs, or raw card numbers that must never be stored."""
    if not text:
        return False
    return any(pattern.search(text) for pattern in SENSITIVE_INPUT_PATTERNS)


def redact_sensitive_text(text: str) -> str:
    """Redact potential API keys, bearer tokens, and raw secret strings before logging."""
    if not text:
        return text
    redacted = re.sub(r"Bearer\s+[A-Za-z0-9\-._~+/]+=*", "Bearer [REDACTED]", text)
    redacted = re.sub(r"gsk_[A-Za-z0-9]{10,}", "[REDACTED_GROQ_KEY]", redacted)
    return redacted

