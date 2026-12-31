"""First distribution of a week: pure functions, no database."""

import random
from datetime import date, datetime, timedelta
from itertools import cycle
from zoneinfo import ZoneInfo

SLOTS = ("midi", "soir")

Meal = tuple[date, str]


def today() -> date:
    # shortcut: every household lives in France; store a time zone per household if that changes.
    return datetime.now(ZoneInfo("Europe/Paris")).date()


def monday(day: date) -> date:
    return day - timedelta(days=day.weekday())


def week_meals(start: date) -> list[Meal]:
    return [(start + timedelta(days=n), slot) for n in range(7) for slot in SLOTS]


def distribute(
    recipe_ids: list[str], meals: list[Meal], member_ids: list[str], away: set[tuple[str, int, str]]
) -> dict[Meal, tuple[str, list[str]]]:
    """Meal -> (recipe, eaters). The recipes take turns, in a random order.

    Taking turns is enough never to serve the same one twice in a day, as soon as there are two.
    `away` holds (member, weekday, slot); a meal without anybody at home gets nothing.
    """
    turns = cycle(random.sample(recipe_ids, len(recipe_ids)))
    plan = {}
    for day, slot in meals:
        eaters = [member for member in member_ids if (member, day.isoweekday(), slot) not in away]
        if eaters:
            plan[day, slot] = (next(turns), eaters)
    return plan
