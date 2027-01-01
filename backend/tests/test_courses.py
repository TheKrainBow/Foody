import pytest
from conftest import HOME

from app.aisles import AISLES, guess_aisle

LIST = "/api/v1/weeks/2027-01-11/shopping"
MEAL = "/api/v1/meals/2027-01-12"
BREAD = "0b6d9f0e-3b7e-4a53-9d0c-0a4f3c1d2e5f"


@pytest.mark.parametrize(
    ("name", "aisle"),
    [
        ("Poireaux", "Fruits et légumes"),
        ("Pommes de terre", "Fruits et légumes"),
        ("gousses d'ail", "Fruits et légumes"),
        ("Œufs", "Frais"),
        ("Lait", "Frais"),
        ("Lait de coco", "Épicerie"),
        ("Coulis de tomate", "Épicerie"),
        ("Pâtes", "Épicerie"),
        ("Pâte brisée", "Frais"),
        ("Blanc de poulet", "Viandes et poissons"),
        ("Petits pois surgelés", "Surgelés"),
        ("2 baguettes", "Boulangerie"),
        ("Piles", "Autres"),
    ],
)
def test_aisle_is_guessed(name, aisle):
    assert guess_aisle(name) == aisle


@pytest.fixture
def kitchen(couple):
    """Camille and Léo eat the quiche once, next Tuesday."""
    camille, leo, zoe = couple

    def recipe(name, *ingredients):
        items = [{"name": n, "quantity": q, "unit": u} for n, q, u in ingredients]
        return camille.post("/api/v1/recipes", json={"name": name, "servings": 4, "ingredients": items}).json()["id"]

    quiche = recipe("Quiche", ("Farine", 200, "g"), ("Œufs", 3, "piece"))
    crepes = recipe("Crêpes", ("farine", 100, "g"))
    camille.put(f"{MEAL}/midi", json={"recipeId": quiche})
    return camille, leo, zoe, crepes


def line(response, name):
    assert response.status_code == 200, response.text
    return next(line for line in response.json()["lines"] if line["name"] == name)


def test_list_follows_the_meals(kitchen):
    camille, leo, zoe, crepes = kitchen
    flour = line(camille.get(LIST), "Farine")
    assert (flour["quantity"], flour["unit"], flour["amount"], flour["aisle"]) == (100, "g", 100, "Épicerie")
    assert (flour["taken"], flour["sources"]) == (None, [{"name": "Quiche", "quantity": 100}])
    assert line(camille.get(LIST), "Œufs")["quantity"] == 2  # 1.5 rounded up
    leo.put(f"{MEAL}/soir", json={"recipeId": crepes})
    lines = leo.get(LIST).json()["lines"]
    flour = next(line for line in lines if line["key"] == flour["key"])
    assert flour["amount"] == 150
    assert sorted(source["name"] for source in flour["sources"]) == ["Crêpes", "Quiche"]
    assert zoe.get(LIST).json() == {"aisles": list(AISLES), "lines": [], "extras": []}


def test_ticks_remember_the_quantity_taken(kitchen):
    camille, leo, _, crepes = kitchen
    key = line(camille.get(LIST), "Farine")["key"]
    take = {"kind": "take", "key": key, "taken": 100}
    for _ in range(2):  # a phone may send it again
        camille.post(LIST, json=[take])
    assert line(leo.get(LIST), "Farine")["taken"] == 100
    leo.put(f"{MEAL}/soir", json={"recipeId": crepes})
    flour = next(line for line in leo.get(LIST).json()["lines"] if line["key"] == key)
    assert (flour["amount"], flour["taken"]) == (150, 100)
    leo.post(LIST, json=[{**take, "taken": None}])
    assert {line["taken"] for line in camille.get(LIST).json()["lines"]} == {None}


def test_extras(kitchen):
    camille, leo, zoe, _ = kitchen
    bread = {"kind": "extra", "id": BREAD, "name": " Pain ", "ticked": False}
    extras = camille.post(LIST, json=[bread]).json()["extras"]
    assert extras == [{"id": BREAD, "name": "Pain", "aisle": "Boulangerie", "ticked": False}]
    assert leo.post(LIST, json=[{**bread, "ticked": True}]).json()["extras"][0]["ticked"] is True
    # Another household cannot touch it, even with its id.
    assert zoe.post(LIST, json=[{**bread, "name": "Vu"}]).json()["extras"] == []
    zoe.post(LIST, json=[{"kind": "remove", "id": BREAD}])
    assert camille.get(LIST).json()["extras"][0]["name"] == "Pain"
    assert camille.post(LIST, json=[{"kind": "remove", "id": BREAD}]).json()["extras"] == []


def test_corrected_aisle_is_kept_for_the_household(kitchen):
    camille, leo, _, _ = kitchen
    camille.post(LIST, json=[{"kind": "aisle", "name": "FARINE", "aisle": "Autres"}])
    assert line(leo.get(LIST), "Farine")["aisle"] == "Autres"


def test_invalid_changes_are_refused(kitchen):
    camille, *_ = kitchen
    for change in (
        {"kind": "take", "key": "farine|g", "taken": 0},
        {"kind": "take", "key": "a\0", "taken": 1},
        {"kind": "extra", "id": "1", "name": "Pain", "ticked": False},
        {"kind": "extra", "id": BREAD, "name": " ", "ticked": False},
        {"kind": "aisle", "name": "Pain", "aisle": "Jardin"},
        {"kind": "other"},
    ):
        assert camille.post(LIST, json=[change]).status_code == 422, change
    assert camille.get("/api/v1/weeks/2027-01-12/shopping").status_code == 422


def test_leaving_the_household_deletes_its_list(kitchen):
    camille, leo, _, _ = kitchen
    camille.post(LIST, json=[{"kind": "extra", "id": BREAD, "name": "Pain", "ticked": False}])
    for person in (camille, leo):
        assert person.post(f"{HOME}/leave").status_code == 200
    camille.post(HOME)
    assert camille.get(LIST).json()["extras"] == []
