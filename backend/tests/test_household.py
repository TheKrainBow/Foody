import pytest
from conftest import new_client
from sqlalchemy import text

from app.db import engine

HOME = "/api/v1/household"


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


def names(home):
    return [member["displayName"] for member in home.json()["members"]]


def invite(host, user_id):
    return host.post(f"{HOME}/invitations", json={"userId": user_id})


def test_requires_a_session(client):
    assert client.get(HOME).status_code == 401


def test_invite_a_friend_who_accepts(people):
    camille, leo, _ = people
    assert names(camille.get(HOME)) == []
    assert names(camille.post(HOME)) == ["Camille"]
    assert camille.get(f"{HOME}/friends").json() == [{"id": "usr_2", "displayName": "Léo", "status": "available"}]
    assert invite(camille, "usr_2").json()["sent"][0]["person"]["displayName"] == "Léo"
    assert invite(camille, "usr_2").status_code == 201  # twice: still one invitation
    assert camille.get(f"{HOME}/friends").json()[0]["status"] == "invited"

    received = leo.get(HOME).json()["received"]
    assert [invitation["person"]["displayName"] for invitation in received] == ["Camille"]
    assert names(leo.post(f"{HOME}/invitations/{received[0]['id']}/accept")) == ["Camille", "Léo"]
    assert camille.get(HOME).json()["sent"] == []
    assert camille.get(f"{HOME}/friends").json()[0]["status"] == "member"
    assert leo.get("/api/v1/auth/me").json()["email"] == "leo@example.com"


def test_cannot_invite_someone_who_is_not_a_friend(people):
    camille, _, _ = people
    assert invite(camille, "usr_2").status_code == 404  # no household yet
    camille.post(HOME)
    assert invite(camille, "usr_3").status_code == 403


def test_one_household_per_user(people):
    camille, leo, _ = people
    camille.post(HOME)
    assert camille.post(HOME).status_code == 409
    leo.post(HOME)
    assert invite(camille, "usr_2").status_code == 409


def test_an_invitation_is_only_for_its_guest(people):
    camille, leo, zoe = people
    camille.post(HOME)
    path = f"{HOME}/invitations/{invite(camille, 'usr_2').json()['sent'][0]['id']}"
    zoe.post(HOME)
    assert zoe.post(f"{path}/accept").status_code == 404
    assert zoe.delete(path).status_code == 404
    assert camille.post(f"{path}/accept").status_code == 404
    assert leo.delete(path).json()["received"] == []
    assert leo.post(f"{path}/accept").status_code == 404


def test_last_member_leaving_deletes_the_household_only_then(people):
    camille, leo, _ = people
    camille.post(HOME)
    leo.post(f"{HOME}/invitations/{invite(camille, 'usr_2').json()['sent'][0]['id']}/accept")
    with engine.begin() as connection:
        # A week with a dish: everything must go with the household.
        connection.execute(
            text(
                """
                INSERT INTO recipes (id, household_id, name, servings) SELECT 'r', id, 'Quiche', 4 FROM households;
                INSERT INTO weeks (id, household_id, start, validated) SELECT 'w', id, '2027-01-04', false FROM households;
                INSERT INTO dishes (id, week_id, day, slot, recipe_id) VALUES ('d', 'w', '2027-01-04', 'midi', 'r');
                INSERT INTO eaters (dish_id, user_id) VALUES ('d', 'usr_1'), ('d', 'usr_2');
                """
            )
        )

    def count(table):
        with engine.connect() as connection:
            return connection.scalar(text(f"SELECT count(*) FROM {table}"))

    assert names(camille.post(f"{HOME}/leave")) == []
    assert names(leo.get(HOME)) == ["Léo"]
    assert (count("recipes"), count("eaters")) == (1, 1)
    leo.post(f"{HOME}/leave")
    assert [count(t) for t in ("households", "recipes", "weeks", "dishes", "eaters")] == [0] * 5
