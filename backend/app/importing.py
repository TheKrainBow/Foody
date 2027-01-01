"""Reads a recipe in a web page: structured data first, else the caption of a TikTok or Instagram post.

Pure functions, no network. What is not understood is left out: the user checks and completes before saving.
Pages are not trusted: texts are cut before the regular expressions, which are slow on huge ones.
"""

import html
import json
import re
from collections import deque
from collections.abc import Iterator
from dataclasses import dataclass, field
from html.parser import HTMLParser


@dataclass
class Found:
    name: str | None = None
    servings: int | None = None
    duration_min: int | None = None
    photo: str | None = None  # address
    ingredients: list[tuple[str, float, str]] = field(default_factory=list)  # name, quantity, unit


# --- one ingredient, as people write it ---

_FRACTIONS = {"½": "1/2", "¼": "1/4", "¾": "3/4", "⅓": "1/3", "⅔": "2/3", "⅛": "1/8"}
_NUMBER = r"(?:\d+\s+\d+/\d+|\d+/\d+|\d+(?:[.,]\d+)?)"
_WORDS = {"un": "1", "une": "1", "deux": "2", "trois": "3", "quatre": "4", "cinq": "5", "six": "6", "demi": "1/2"}
_SPOON = r"(?:cuill?[eè]res?|cuill?\.?|c\.?)"
# Pattern -> (unit, how many of it). Spoons and cups are volumes.
_UNITS = [
    (rf"{_SPOON}\s*(?:à|a)\.?\s*(?:soupe|s\b\.?)|càs|cas|cs|tbsps?|tablespoons?", ("ml", 15)),
    (rf"{_SPOON}\s*(?:à|a)\.?\s*(?:caf[ée]|th[ée]|c\b\.?)|càc|cac|cc|tsps?|teaspoons?", ("ml", 5)),
    (r"kilogrammes?|kilos?|kg", ("kg", 1)),
    (r"grammes?|grams?|grs?|g", ("g", 1)),
    (r"millilitres?|ml", ("ml", 1)),
    (r"centilitres?|cl", ("cl", 1)),
    (r"d[ée]cilitres?|dl", ("cl", 10)),
    (r"litres?|l", ("l", 1)),
    (r"tasses?|cups?", ("ml", 250)),
    (r"ounces?|oz", ("g", 28)),
    (r"pounds?|lbs?", ("g", 454)),
]
_UNIT = "|".join(f"(?P<u{index}>{pattern})" for index, (pattern, _) in enumerate(_UNITS))
_AMOUNT = rf"(?P<low>{_NUMBER})(?:\s*(?:à|-|–|ou|to)\s*(?P<high>{_NUMBER}))?"
_QUANTITY_FIRST = re.compile(rf"{_AMOUNT}\s*(?:(?:{_UNIT})(?![^\W\d_])\.?)?\s*(?P<name>[^\d\s.):/%°].*)", re.I)
_QUANTITY_LAST = re.compile(rf"(?P<name>[^\W\d].*?)\s*[:\-–]?\s*{_AMOUNT}\s*(?:{_UNIT})\.?", re.I)
# "1 pincée de sel", "30 min de cuisson", "4 personnes": a number, but nothing to buy.
_NOT_BOUGHT = re.compile(
    r"(?:pinc[ée]es?|min(?:utes?)?|h(?:eures?|ours?)?|sec(?:ondes?)?|jours?|pers(?:onnes?)?|portions?|parts?|servings?|"
    r"people|kcal|cal(?:ories?)?|[ée]tapes?|degr[ée]s?|fois|recettes?|ingr[ée]dients?|likes?|comments?)\b",
    re.I,
)


def _number(text: str) -> float:
    total = 0.0
    for part in text.replace(",", ".").split():
        top, _, bottom = part.partition("/")
        total += float(top) / (float(bottom) if bottom and float(bottom) else 1)
    return total


def parse_ingredient(text: str) -> tuple[str, float, str] | None:
    """"200 g de farine" -> ("Farine", 200, "g"). None without a quantity (salt, pepper)."""
    if len(text) > 300:
        return None
    for sign, fraction in _FRACTIONS.items():
        text = text.replace(sign, f" {fraction}")
    text = re.sub(r"\([^)]*\)", " ", html.unescape(text)).replace("’", "'")
    text = re.sub(r"^[^\w]+", "", " ".join(text.split()))  # bullet, emoji
    first, _, rest = text.partition(" ")
    if first.lower() in _WORDS and rest:
        text = f"{_WORDS[first.lower()]} {rest}"
    match = _QUANTITY_FIRST.fullmatch(text) or _QUANTITY_LAST.fullmatch(text)
    if match is None or _NOT_BOUGHT.match(match["name"]):
        return None
    unit, size = next((unit for index, (_, unit) in enumerate(_UNITS) if match[f"u{index}"]), ("piece", 1))
    quantity = round(_number(match["high"] or match["low"]) * size, 3)
    name = re.split(r"[,;]|\s-\s", match["name"])[0]  # "échalote, émincée"
    name = re.sub(r"^(?:(?:de la|de l'|de|du|des|of)\b\s*|d')", "", name.strip(), flags=re.I).strip(" .:*")
    if not name or len(name) > 80 or not 0 < quantity < 100_000:
        return None
    return name[0].upper() + name[1:], quantity, unit


# --- the page ---


class _Page(HTMLParser):
    """The scripts holding data, and the <meta> tags."""

    def __init__(self, source: str) -> None:
        super().__init__()
        self.meta: dict[str, str] = {}
        self.structured: list[str] = []
        self.tiktok = ""
        self._into: str | None = None
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "meta" and attributes.get("content"):
            self.meta.setdefault(attributes.get("property") or attributes.get("name") or "", attributes["content"])
        elif tag == "script":
            if "ld+json" in (attributes.get("type") or "").lower():
                self._into = "structured"
                self.structured.append("")
            elif attributes.get("id") == "__UNIVERSAL_DATA_FOR_REHYDRATION__":
                self._into = "tiktok"

    def handle_endtag(self, tag):
        if tag == "script":
            self._into = None

    def handle_data(self, data):
        if self._into == "structured":
            self.structured[-1] += data
        elif self._into == "tiktok":
            self.tiktok += data


def _json(text: str):
    try:
        return json.loads(text, strict=False)
    except (ValueError, RecursionError):
        return None


def _dicts(value) -> Iterator[dict]:
    """Every object inside, whatever the depth."""
    waiting = deque([value])
    while waiting:
        item = waiting.popleft()
        if isinstance(item, dict):
            yield item
            waiting.extend(item.values())
        elif isinstance(item, list):
            waiting.extend(item)


def _first(value):
    while isinstance(value, list):
        value = value[0] if value else None
    return value


def _clean(value) -> str | None:
    value = _first(value)
    if not isinstance(value, str):
        return None
    return " ".join(re.sub(r"<[^>]*>", " ", html.unescape(value[:1000])).replace("\0", "").split())[:120].strip() or None


_PEOPLE = r"(?:personnes?|pers\b|convives?|portions?|parts?|servings?|people)"


def _servings(value) -> int | None:
    """ "4 personnes", "4", 4, but not "32 bouchées"."""
    for text in value if isinstance(value, list) else [value]:
        if match := re.match(rf"\D*?(\d{{1,2}})(?:\s*(?:à|-)\s*\d+)?\s*(?:{_PEOPLE}|$)", str(text)[:100].strip(), re.I):
            if 1 <= int(match[1]) <= 50:
                return int(match[1])
    return None


def _minutes(value) -> int:
    """ISO 8601: "PT1H05M"."""
    match = re.fullmatch(r"P(?:(\d{1,3})D)?(?:T(?:(\d{1,4})H)?(?:(\d{1,5})M)?(?:[\d.]+S)?)?", str(_first(value))[:50].strip())
    days, hours, minutes = (int(part or 0) for part in match.groups()) if match else (0, 0, 0)
    return days * 1440 + hours * 60 + minutes


def _photo(value) -> str | None:
    value = _first(value)
    if isinstance(value, dict):
        value = _first(value.get("url") or value.get("contentUrl"))
    return value if isinstance(value, str) else None


def _ingredients(lines: list) -> list[tuple[str, float, str]]:
    return [found for line in lines[:200] if isinstance(line, str) and (found := parse_ingredient(line))][:60]


def _from_recipe(recipe: dict) -> Found:
    minutes = _minutes(recipe.get("totalTime")) or _minutes(recipe.get("prepTime")) + _minutes(recipe.get("cookTime"))
    lines = recipe.get("recipeIngredient") or recipe.get("ingredients") or []
    return Found(
        name=_clean(recipe.get("name")),
        servings=_servings(recipe.get("recipeYield")),
        duration_min=minutes if 1 <= minutes <= 2880 else None,
        photo=_photo(recipe.get("image")),
        ingredients=_ingredients(lines if isinstance(lines, list) else str(lines).split("\n")),
    )


def _from_caption(caption: str, photo: str | None) -> Found:
    caption = re.sub(r"#\w+", " ", html.unescape(caption[:10_000]))
    lines = [line.strip() for line in re.split(r"[\n•·▪●✅➡]|\s[-–]\s|,(?!\d)", caption) if line.strip()]
    servings = re.search(rf"(\d{{1,2}})\s*{_PEOPLE}", caption, re.I)
    return Found(
        name=_clean(caption.strip().split("\n")[0]),
        servings=_servings(servings[0]) if servings else None,
        photo=photo,
        # Longer is a sentence, not an ingredient.
        ingredients=_ingredients([line for line in lines if len(line) <= 60]),
    )


def read_page(source: str) -> Found:
    page = _Page(source)
    recipes = [
        item
        for text in page.structured
        for item in _dicts(_json(text))
        if "Recipe" in (item["@type"] if isinstance(item.get("@type"), list) else [item.get("@type")])
    ]
    if recipes:
        found = max(map(_from_recipe, recipes[:20]), key=lambda recipe: len(recipe.ingredients))
        found.photo = found.photo or page.meta.get("og:image")
        return found
    for item in _dicts(_json(page.tiktok)):
        video = item.get("itemStruct")
        if isinstance(video, dict) and isinstance(video.get("desc"), str):
            details = video.get("video")
            return _from_caption(video["desc"], _photo(details.get("cover")) if isinstance(details, dict) else None)
    title, photo = page.meta.get("og:title", ""), page.meta.get("og:image")
    if page.meta.get("og:site_name") == "Instagram":
        # 'Someone on Instagram: "the caption"'
        caption = re.search(r'"(.*)"', title, re.S)
        return _from_caption(caption[1] if caption else "", photo)
    return Found(name=_clean(title), photo=photo)
