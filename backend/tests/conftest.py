import json
from datetime import date

import httpx
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import planit, planning
from app.db import engine
from app.main import app

# The tests wipe the tables: never run them on another database.
if engine.url.database != "foody_test":
    pytest.exit(f"Refusing to run on database {engine.url.database!r}: use `make test`", returncode=1)


@pytest.fixture(scope="session", autouse=True)
def schema():
    command.upgrade(Config("alembic.ini"), "head")
    command.check(Config("alembic.ini"))  # models and migrations agree


class FakePlanit:
    """Planit's internal API: one account, and `down` / `deleted` switches."""

    user = {"id": "usr_1", "email": "camille@example.com", "username": "camille", "displayName": "Camille"}
    leo = {"id": "usr_2", "email": "leo@example.com", "username": "leo", "displayName": "Léo", "avatarUrl": "https://planit.test/leo.jpg"}
    zoe = {"id": "usr_3", "email": "zoe@example.com", "username": "zoe", "displayName": "Zoé"}
    # Camille and Léo are friends; nobody is Zoé's friend.
    friends = {"usr_1": [leo], "usr_2": [user], "usr_3": []}

    def __init__(self) -> None:
        self.down = self.deleted = self.bad_key = False

    def __call__(self, request: httpx.Request) -> httpx.Response:
        def error(status: int, code: str) -> httpx.Response:
            return httpx.Response(status, json={"error": {"code": code, "message": code}})

        if self.down:
            raise httpx.ConnectError("down")
        if self.bad_key:
            return error(401, "invalid_internal_key")
        body = json.loads(request.content or "{}")
        match request.url.path:
            case "/internal/v1/auth/login" if body["password"] != "right-password":
                return error(401, "invalid_credentials")
            case "/internal/v1/auth/register" if body["username"] == "taken":
                return error(409, "username_taken")
            case "/internal/v1/users/usr_1" if self.deleted:
                return error(404, "user_not_found")
        if request.url.path.endswith("/friends"):
            items = [{k: v for k, v in f.items() if k != "email"} for f in self.friends[request.url.path.split("/")[-2]]]
            return httpx.Response(200, json={"items": items})
        people = {p[key]: p for p in (self.user, self.leo, self.zoe) for key in ("id", "email")}
        asked = body.get("email") or request.url.path.split("/")[-1]
        return httpx.Response(200, json={"user": people.get(asked, self.user)})


@pytest.fixture
def fake_planit(monkeypatch):
    fake = FakePlanit()
    monkeypatch.setattr(
        planit, "client", httpx.Client(base_url="http://planit/internal/v1", transport=httpx.MockTransport(fake))
    )
    return fake


@pytest.fixture
def client(fake_planit):
    with engine.begin() as connection:
        connection.execute(text("TRUNCATE users, households CASCADE"))
    return new_client()


@pytest.fixture
def people(client):
    """Camille, Léo and Zoé, signed in."""
    clients = []
    for name in ("camille", "leo", "zoe"):
        person = new_client()
        login = {"email": f"{name}@example.com", "password": "right-password"}
        assert person.post("/api/v1/auth/login", json=login).status_code == 200
        clients.append(person)
    return clients


@pytest.fixture(autouse=True)
def wednesday(monkeypatch):
    """Today is Wednesday 6 January 2027, in the week of Monday 4."""
    monkeypatch.setattr(planning, "today", lambda: date(2027, 1, 6))


HOME = "/api/v1/household"


@pytest.fixture
def couple(people):
    """Camille and Léo in one household, Zoé alone in hers."""
    camille, leo, zoe = people
    camille.post(HOME)
    invitation = camille.post(f"{HOME}/invitations", json={"userId": "usr_2"}).json()["sent"][0]["id"]
    leo.post(f"{HOME}/invitations/{invitation}/accept")
    zoe.post(HOME)
    return people


def new_client() -> TestClient:
    # https: the session cookie is Secure.
    return TestClient(app, base_url="https://testserver")
