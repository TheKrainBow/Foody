"""Planit is the account provider: sign-in and profiles go through its internal API."""

import logging
import os

import httpx
from sqlalchemy.orm import Session

from app.db import User
from app.errors import api_error

logger = logging.getLogger("uvicorn.error")

client = httpx.Client(
    base_url=os.getenv("PLANIT_API_URL", "http://host.docker.internal:8000").rstrip("/") + "/internal/v1",
    headers={"X-Internal-Key": os.getenv("PLANIT_INTERNAL_API_KEY", "")},
    timeout=10,
)


def planit_call(method: str, path: str, json: dict | None = None) -> dict:
    """Planit's answer. Its errors keep their status and code, except the ones caused by our own setup."""
    unavailable = api_error(503, "accounts_unavailable", "Accounts service unavailable")
    try:
        response = client.request(method, path, json=json)
        body = response.json()
    except (httpx.HTTPError, ValueError) as error:
        logger.warning("Planit internal API unreachable: %s", error)
        raise unavailable
    if response.is_success:
        return body
    error = body.get("error") if isinstance(body, dict) else None
    code = error.get("code") if isinstance(error, dict) else None
    if response.status_code == 422:
        raise api_error(422, "invalid_input", "Invalid input")
    # Bad internal key, or internal API switched off (404 "not_found"): not the user's fault.
    if response.status_code >= 500 or code in (None, "invalid_internal_key", "not_found"):
        logger.error("Planit internal API error: %s %s", response.status_code, code)
        raise unavailable
    raise api_error(response.status_code, code, str(error.get("message") or ""))


def avatar_url(data: dict) -> str | None:
    """The profile photo, hosted by Planit or Google."""
    url = data.get("avatarUrl") or ""
    return url if url.startswith("https://") else None


def save_user(db: Session, data: dict) -> User:
    """Local copy of a Planit user. The e-mail is kept when Planit does not give it (someone else's profile)."""
    user = User(
        id=data["id"], username=data["username"], display_name=data["displayName"], avatar_url=avatar_url(data)
    )
    if data.get("email"):
        user.email = data["email"]
    return db.merge(user)
