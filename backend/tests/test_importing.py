import json
import time

import httpx
import pytest
from test_recipes import QUICHE, RECIPES, photo

from app import recipes
from app.fetching import download
from app.importing import parse_ingredient, read_page


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("200 g de lardons", ("Lardons", 200, "g")),
        ("200g de farine", ("Farine", 200, "g")),
        ("3 oeufs", ("Oeufs", 3, "piece")),
        ("20 cl de crème fraîche", ("Crème fraîche", 20, "cl")),
        ("1,5 l de lait", ("Lait", 1.5, "l")),
        ("1 litre d’eau", ("Eau", 1, "l")),
        ("1 c. à café Sucre en poudre", ("Sucre en poudre", 5, "ml")),
        ("2 cuillères à soupe d'huile d'olive", ("Huile d'olive", 30, "ml")),
        ("1 càs de miel", ("Miel", 15, "ml")),
        ("2 Betterave rouge cuite(s)", ("Betterave rouge cuite", 2, "piece")),
        ("250 ml (1 tasse) de petits pois surgelés, décongelés", ("Petits pois surgelés", 250, "ml")),
        ("½ citron", ("Citron", 0.5, "piece")),
        ("1 1/2 oignon", ("Oignon", 1.5, "piece")),
        ("2 à 3 carottes", ("Carottes", 3, "piece")),
        ("Une gousse d'ail", ("Gousse d'ail", 1, "piece")),
        ("- 🧀 100 g de comté", ("Comté", 100, "g")),
        ("Farine : 250 g", ("Farine", 250, "g")),
        ("2 gros oignons", ("Gros oignons", 2, "piece")),
        ("4 langoustines", ("Langoustines", 4, "piece")),
        ("sel", None),
        ("quelques fleurs de lavande", None),
        ("1 pincée de sel", None),
        ("30 min de cuisson", None),
        ("4 personnes", None),
        ("1. Mélanger la farine", None),
        ("180°C", None),
        ("0 g de sucre", None),
        ("", None),
    ],
)
def test_parse_ingredient(text, expected):
    assert parse_ingredient(text) == expected


def page(recipe):
    return f'<html><script type="application/ld+json">{json.dumps(recipe)}</script></html>'


def test_structured_data():
    recipe = {
        "@type": ["Recipe", "Thing"],
        "name": "Quiche &amp; salade",
        "recipeYield": ["4", "4 personnes"],
        "prepTime": "PT10M",
        "cookTime": "PT1H",
        "image": [{"@type": "ImageObject", "url": "https://example.com/q.jpg"}],
        "recipeIngredient": ["200 g de farine", "sel"],
    }
    found = read_page(page({"@graph": [{"@type": "WebSite"}, recipe]}))
    assert (found.name, found.servings, found.duration_min) == ("Quiche & salade", 4, 70)
    assert (found.photo, found.ingredients) == ("https://example.com/q.jpg", [("Farine", 200, "g")])
    assert read_page(page({**recipe, "recipeYield": "32 bouchées"})).servings is None


CAPTION = "Pâtes au pesto 😋 #recette\nPour 2 personnes\n- 200g de pâtes\n- 3 gousses d'ail, 50 g de parmesan\nCuire 10 min"


def check_caption(found):
    assert (found.name, found.servings, found.photo) == ("Pâtes au pesto 😋", 2, "https://cdn/c.jpg")
    assert found.ingredients == [("Pâtes", 200, "g"), ("Gousses d'ail", 3, "piece"), ("Parmesan", 50, "g")]


def test_tiktok_and_instagram_captions():
    video = {"scope": {"detail": {"itemStruct": {"desc": CAPTION, "video": {"cover": "https://cdn/c.jpg"}}}}}
    check_caption(read_page(f'<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">{json.dumps(video)}</script>'))
    check_caption(
        read_page(
            '<meta property="og:site_name" content="Instagram"><meta property="og:image" content="https://cdn/c.jpg">'
            f'<meta property="og:title" content="Léa on Instagram: &quot;{CAPTION}&quot;">'
        )
    )


@pytest.mark.parametrize("source", ["", "<html", page([1, None]), page({"@type": "Recipe", "name": 3, "image": []})])
def test_odd_pages_give_nothing(source):
    assert read_page(source).name is None


def test_huge_texts_are_read_quickly():
    huge = ["1 " + "a " * 500_000, "(" * 500_000, "<" * 500_000]
    began = time.monotonic()
    for text in huge:
        recipe = {"@type": "Recipe", "name": text, "recipeYield": text, "totalTime": text, "recipeIngredient": [text]}
        read_page(page(recipe))
        read_page(f'<meta property="og:site_name" content="Instagram"><meta property="og:title" content=\'"{text}"\'>')
    assert time.monotonic() - began < 5


@pytest.mark.parametrize(
    "url",
    ["http://127.0.0.1/", "http://localhost/", "http://10.0.0.1/", "http://169.254.169.254/", "http://1.1.1.1:5432/", "ftp://1.1.1.1/"],
)
def test_private_addresses_are_refused(url):
    with pytest.raises(httpx.HTTPError) as error:
        download(url, 1000)
    assert any(word in str(error.value) for word in ("public", "refused", "protocol"))


def test_import(people, monkeypatch):
    camille, *_ = people
    camille.post("/api/v1/household")
    eggs = {"name": "Œufs", "quantity": 1, "unit": "piece"}
    camille.post(RECIPES, json={**QUICHE, "ingredients": [eggs]})
    recipe = {"@type": "Recipe", "name": "Omelette", "image": "/o.jpg", "recipeIngredient": ["3 oeufs"]}
    pages = {"https://example.com/o": page(recipe).encode(), "https://example.com/o.jpg": photo()}
    monkeypatch.setattr(recipes, "download", lambda url, _: (pages[url], "utf-8"))
    draft = camille.post(f"{RECIPES}/import", json={"url": "https://example.com/o"}).json()
    assert draft["photo"].startswith("data:image/jpeg;base64,")
    assert draft["name"] == "Omelette"
    assert draft["ingredients"] == [{"name": "Œufs", "quantity": 3, "unit": "piece"}]
    assert len(camille.get(RECIPES).json()) == 1  # nothing saved


def test_failed_import_gives_an_empty_draft(people):
    camille, *_ = people
    camille.post("/api/v1/household")
    response = camille.post(f"{RECIPES}/import", json={"url": "http://localhost/"})
    assert response.status_code == 200
    assert response.json() == {"name": None, "servings": None, "durationMin": None, "photo": None, "ingredients": []}
    assert camille.post(f"{RECIPES}/import", json={"url": "file:///etc/passwd"}).status_code == 422
