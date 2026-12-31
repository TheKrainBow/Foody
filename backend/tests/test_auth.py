from sqlalchemy import text

from app.auth import COOKIE
from app.db import engine

LOGIN = {"email": "camille@example.com", "password": "right-password"}
ME = "/api/v1/auth/me"


def login(client):
    response = client.post("/api/v1/auth/login", json=LOGIN)
    assert response.status_code == 200
    return response


def code(response):
    return response.json()["error"]["code"]


def test_login_opens_a_session(client):
    cookie = login(client).headers["set-cookie"].lower()
    assert "httponly" in cookie and "secure" in cookie and "samesite=lax" in cookie
    assert client.get(ME).json()["displayName"] == "Camille"


def test_wrong_password(client):
    response = client.post("/api/v1/auth/login", json={**LOGIN, "password": "wrong"})
    assert response.status_code == 401 and code(response) == "invalid_credentials"
    assert client.get(ME).status_code == 401


def test_unknown_cookie_is_refused(client):
    assert client.get(ME, headers={"cookie": f"{COOKIE}=forged"}).status_code == 401


def test_register_and_google(client):
    account = {**LOGIN, "username": "camille", "displayName": "Camille"}
    taken = client.post("/api/v1/auth/register", json={**account, "username": "taken"})
    assert taken.status_code == 409 and code(taken) == "username_taken"
    assert client.post("/api/v1/auth/register", json=account).status_code == 201
    assert client.post("/api/v1/auth/google", json={"idToken": "x" * 30}).status_code == 200


def test_logout_revokes_the_session(client):
    login(client)
    token = client.cookies[COOKIE]
    assert client.post("/api/v1/auth/logout").status_code == 204
    assert client.get(ME, headers={"cookie": f"{COOKIE}={token}"}).status_code == 401


def test_expired_session(client):
    login(client)
    with engine.begin() as connection:
        connection.execute(text("UPDATE sessions SET expires_at = now() - interval '1 second'"))
    assert client.get(ME).status_code == 401


def test_planit_down_keeps_open_sessions(client, fake_planit):
    login(client)
    fake_planit.down = True
    assert client.get(ME).status_code == 200
    assert client.post("/api/v1/auth/login", json=LOGIN).status_code == 503


def test_wrong_internal_key_is_not_reported_as_wrong_password(client, fake_planit):
    fake_planit.bad_key = True
    response = client.post("/api/v1/auth/login", json=LOGIN)
    assert response.status_code == 503 and code(response) == "accounts_unavailable"


def test_account_deleted_in_planit_closes_the_session(client, fake_planit):
    login(client)
    fake_planit.deleted = True
    assert client.get(ME).status_code == 401
    fake_planit.deleted = False
    assert client.get(ME).status_code == 401
