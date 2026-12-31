"""Sign-in with a Planit account, then a Foody session in an HttpOnly cookie."""

import hashlib
import secrets
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.db import Db, User, UserSession, utcnow
from app.errors import api_error
from app.planit import planit_call

# "__Host-": the browser only accepts it over HTTPS and never shares it with other subdomains.
COOKIE = "__Host-foody_session"
SESSION_TTL = timedelta(days=90)

router = APIRouter(prefix="/api/v1/auth")
SessionCookie = Annotated[str | None, Cookie(alias=COOKIE)]


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    username: str = Field(min_length=3, max_length=32, pattern=r"^[a-zA-Z0-9_.-]+$")
    displayName: str = Field(min_length=1, max_length=80)


class GoogleRequest(BaseModel):
    idToken: str = Field(min_length=20, max_length=8192)


class UserOut(BaseModel):
    id: str
    email: str
    username: str
    displayName: str


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _out(user: User) -> UserOut:
    return UserOut(id=user.id, email=user.email, username=user.username, displayName=user.display_name)


def _save_user(db: Session, data: dict) -> User:
    return db.merge(
        User(id=data["id"], email=data["email"], username=data["username"], display_name=data["displayName"])
    )


def _set_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        COOKIE, token, max_age=int(SESSION_TTL.total_seconds()), path="/", secure=True, httponly=True, samesite="lax"
    )


def _open_session(db: Session, response: Response, data: dict) -> UserOut:
    user = _save_user(db, data)
    db.flush()
    db.execute(delete(UserSession).where(UserSession.expires_at < utcnow()))
    token = secrets.token_urlsafe(32)
    db.add(UserSession(token_hash=_hash(token), user_id=user.id, expires_at=utcnow() + SESSION_TTL))
    db.commit()
    _set_cookie(response, token)
    return _out(user)


def current_session(db: Db, token: SessionCookie = None) -> UserSession:
    session = db.get(UserSession, _hash(token)) if token else None
    if session is None or session.expires_at < utcnow():
        raise api_error(401, "unauthorized", "Not signed in")
    return session


CurrentSession = Annotated[UserSession, Depends(current_session)]


@router.post("/login")
def login(payload: LoginRequest, response: Response, db: Db) -> UserOut:
    return _open_session(db, response, planit_call("POST", "/auth/login", payload.model_dump())["user"])


@router.post("/register", status_code=201)
def register(payload: RegisterRequest, response: Response, db: Db) -> UserOut:
    return _open_session(db, response, planit_call("POST", "/auth/register", payload.model_dump())["user"])


@router.post("/google")
def google(payload: GoogleRequest, response: Response, db: Db) -> UserOut:
    """Google sign-in done by the front in Planit's Firebase project; Planit checks the token."""
    return _open_session(db, response, planit_call("POST", "/auth/firebase", payload.model_dump())["user"])


@router.get("/me")
def me(session: CurrentSession, response: Response, db: Db, token: SessionCookie = None) -> UserOut:
    """Called when the app opens: refreshes the profile from Planit and extends the session."""
    try:
        user = _save_user(db, planit_call("GET", f"/users/{session.user_id}")["user"])
    except HTTPException as error:
        if error.status_code == 404:  # account deleted in Planit
            db.execute(delete(UserSession).where(UserSession.user_id == session.user_id))
            db.commit()
            raise api_error(401, "unauthorized", "Account no longer exists")
        user = db.get(User, session.user_id)  # Planit is down: keep the last known profile
    session.expires_at = utcnow() + SESSION_TTL
    db.commit()
    _set_cookie(response, token)
    return _out(user)


@router.post("/logout", status_code=204)
def logout(response: Response, db: Db, token: SessionCookie = None) -> None:
    if token:
        db.execute(delete(UserSession).where(UserSession.token_hash == _hash(token)))
        db.commit()
    response.delete_cookie(COOKIE, path="/", secure=True, httponly=True, samesite="lax")
