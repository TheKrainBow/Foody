import io

from PIL import Image
from sqlalchemy import text

from app.db import engine

RECIPES = "/api/v1/recipes"
QUICHE = {
    "name": " Quiche ",
    "servings": 4,
    "durationMin": 50,
    "sourceUrl": "https://example.com/quiche",
    "ingredients": [
        {"name": "Farine", "quantity": 200, "unit": "g"},
        {"name": "Crème  fraîche", "quantity": 0.2, "unit": "l"},
    ],
}


def photo(size=(3000, 2000), format="JPEG", **options):
    output = io.BytesIO()
    Image.new("RGB", size, "red").save(output, format, **options)
    return output.getvalue()


def create(person, **changes):
    response = person.post(RECIPES, json={**QUICHE, **changes})
    assert response.status_code == 201, response.text
    return response.json()


def test_create_list_update_delete(people):
    camille, *_ = people
    assert camille.get(RECIPES).status_code == 404  # no household yet
    camille.post("/api/v1/household")
    recipe = create(camille)
    assert recipe["name"] == "Quiche"
    assert recipe["ingredients"][1] == {"name": "Crème fraîche", "quantity": 0.2, "unit": "l"}
    create(camille, name="crêpes")
    assert [r["name"] for r in camille.get(RECIPES).json()] == ["crêpes", "Quiche"]

    path = f"{RECIPES}/{recipe['id']}"
    changed = {**QUICHE, "servings": 6, "sourceUrl": None, "ingredients": QUICHE["ingredients"][::-1]}
    assert camille.put(path, json=changed).status_code == 200
    saved = camille.get(path).json()
    assert (saved["servings"], saved["sourceUrl"], saved["ingredients"][0]["name"]) == (6, None, "Crème fraîche")
    assert camille.delete(path).status_code == 204
    assert camille.get(path).status_code == 404


def test_invalid_recipes_are_refused(people):
    camille, *_ = people
    camille.post("/api/v1/household")
    for changes in (
        {"name": "  "},
        {"servings": 0},
        {"sourceUrl": "javascript:alert(1)"},
        {"ingredients": [{"name": "Sel", "quantity": 0, "unit": "g"}]},
        {"ingredients": [{"name": "Sel", "quantity": 1, "unit": "pincée"}]},
    ):
        assert camille.post(RECIPES, json={**QUICHE, **changes}).status_code == 422, changes


def test_other_households_have_no_access(people):
    camille, _, zoe = people
    camille.post("/api/v1/household")
    zoe.post("/api/v1/household")
    path = f"{RECIPES}/{create(camille)['id']}"
    photo_url = camille.put(f"{path}/photo", content=photo()).json()["photoUrl"]
    assert zoe.get(RECIPES).json() == []
    assert zoe.get(path).status_code == 404
    assert zoe.put(path, json=QUICHE).status_code == 404
    assert zoe.put(f"{path}/photo", content=photo()).status_code == 404
    assert zoe.delete(path).status_code == 404
    assert zoe.get(photo_url).status_code == 404
    assert camille.get(photo_url).status_code == 200


def test_photo_is_resized_turned_and_stripped(people):
    camille, *_ = people
    camille.post("/api/v1/household")
    path = f"{RECIPES}/{create(camille)['id']}/photo"
    exif = Image.Exif()
    exif[0x0112] = 6  # turned by 90 degrees
    exif[0x010F] = "Phone"
    first = camille.put(path, content=photo(exif=exif)).json()["photoUrl"]
    image = Image.open(io.BytesIO(camille.get(first).content))
    assert image.format == "JPEG" and image.size == (800, 1200) and not image.getexif()

    second = camille.put(path, content=photo((400, 300), "HEIF")).json()["photoUrl"]
    assert second != first and camille.get(first).status_code == 404
    assert camille.get(RECIPES).json()[0]["photoUrl"] == second

    refused = camille.put(path, content=b"<svg onload=alert(1)>")
    assert refused.status_code == 422 and refused.json()["error"]["code"] == "invalid_photo"
    assert camille.get(second).status_code == 200


def test_a_planned_recipe_cannot_be_deleted(people):
    camille, *_ = people
    camille.post("/api/v1/household")
    recipe = create(camille)
    with engine.begin() as connection:
        connection.execute(
            text(
                """
                INSERT INTO weeks (id, household_id, start, validated) SELECT 'w', id, '2027-01-04', false FROM households;
                INSERT INTO dishes (id, week_id, day, slot, recipe_id) SELECT 'd', 'w', '2027-01-06', 'midi', id FROM recipes;
                """
            )
        )
    response = camille.delete(f"{RECIPES}/{recipe['id']}")
    assert response.status_code == 409 and response.json()["error"]["code"] == "recipe_in_use"
    with engine.begin() as connection:
        connection.execute(text("UPDATE dishes SET day = '2027-01-05'"))  # yesterday
    assert camille.delete(f"{RECIPES}/{recipe['id']}").status_code == 204
