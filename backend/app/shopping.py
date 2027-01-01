"""Shopping list of a week: pure computation, no database."""

import math
from dataclasses import dataclass
from decimal import Decimal
from fractions import Fraction

# Unit -> what it can be added to, and its size in that base unit.
UNITS = {
    "g": ("g", 1),
    "kg": ("g", 1000),
    "ml": ("ml", 1),
    "cl": ("ml", 10),
    "l": ("ml", 1000),
    "piece": ("piece", 1),
}


@dataclass(frozen=True)
class Item:
    """An ingredient, as written in a recipe."""

    name: str
    quantity: Decimal
    unit: str
    aisle: str | None = None


@dataclass(frozen=True)
class Serving:
    """A dish of the week: its recipe, and how many people eat it."""

    recipe: str
    servings: int  # number of people the recipe's quantities are for
    eaters: int
    items: tuple[Item, ...]


@dataclass(frozen=True)
class Line:
    key: str  # same ingredient and kind of unit: same key, whatever the quantity
    name: str
    aisle: str | None
    quantity: float
    unit: str
    amount: int  # the quantity in g, ml or pieces
    sources: dict[str, float]  # recipe -> its part, in the line's unit


def _display_unit(base: str, amount: Fraction) -> str:
    if base == "g":
        return "kg" if amount >= 1000 else "g"
    if base == "ml":
        return "l" if amount >= 1000 else "cl" if amount >= 10 else "ml"
    return base


def name_key(name: str) -> str:
    """Two names with the same key are the same ingredient."""
    return " ".join(name.split()).casefold()


def shopping_list(dishes: list[Serving]) -> list[Line]:
    """One line per ingredient and kind of unit, summed over the week.

    Names match regardless of case and spaces only: "pâte" and "pâtes" are different things.
    """
    # Fractions: 1/3 + 2/3 of an egg must be 1 egg, not 1.0000001 rounded up to 2.
    groups: dict[tuple[str, str], dict[str, Fraction]] = {}
    first: dict[tuple[str, str], Item] = {}
    aisles: dict[tuple[str, str], str] = {}
    for dish in dishes:
        if not dish.eaters:
            continue
        for item in dish.items:
            base, size = UNITS[item.unit]
            key = (name_key(item.name), base)
            first.setdefault(key, item)
            if item.aisle:
                aisles.setdefault(key, item.aisle)
            parts = groups.setdefault(key, {})
            parts[dish.recipe] = parts.get(dish.recipe, Fraction(0)) + (
                Fraction(item.quantity) * size * dish.eaters / dish.servings
            )

    lines = []
    for key, parts in groups.items():
        base = key[1]
        total = sum(parts.values())
        # Pieces are rounded up, once, on the week's total; the rest to the gram or millilitre.
        amount = Fraction(math.ceil(total) if base == "piece" else max(1, round(total)))
        unit = _display_unit(base, amount)
        size = UNITS[unit][1]
        lines.append(
            Line(
                key=f"{key[0]}|{base}",
                name=" ".join(first[key].name.split()),
                aisle=aisles.get(key),
                quantity=float(amount / size),
                unit=unit,
                amount=int(amount),
                sources={recipe: round(float(part / size), 2) for recipe, part in parts.items()},
            )
        )
    return lines
