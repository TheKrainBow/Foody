from collections import Counter
from datetime import date

import pytest
from conftest import HOME

from app.planning import distribute, monday, week_meals

NEXT = "/api/v1/weeks/2027-01-11"
MONDAY = date(2027, 1, 11)


# --- distribution ---


def test_recipes_take_turns():
    plan = distribute(["a", "b", "c"], week_meals(MONDAY), ["m"], set())
    assert len(plan) == 14
    assert sorted(Counter(recipe for recipe, _ in plan.values()).values()) == [4, 5, 5]


def test_never_the_same_recipe_twice_a_day_even_with_empty_meals():
    away = {("m", 1, "soir"), ("m", 3, "midi"), ("m", 6, "midi")}
    for _ in range(50):
        plan = distribute(["a", "b"], week_meals(MONDAY), ["m"], away)
        assert len(plan) == 11
        for day, _slot in week_meals(MONDAY):
            served = [plan[day, slot][0] for slot in ("midi", "soir") if (day, slot) in plan]
            assert len(served) == len(set(served))


def test_single_recipe_and_absent_members():
    away = {("m", 2, "midi"), ("n", 2, "midi"), ("n", 2, "soir")}
    plan = distribute(["a"], week_meals(MONDAY), ["m", "n"], away)
    tuesday = date(2027, 1, 12)
    assert (tuesday, "midi") not in plan
    assert plan[tuesday, "soir"] == ("a", ["m"])
    assert plan[MONDAY, "midi"] == ("a", ["m", "n"])


def test_monday():
    assert monday(date(2027, 1, 17)) == monday(MONDAY) == MONDAY


# --- API ---


def recipe(person, name):
    return person.post("/api/v1/recipes", json={"name": name, "servings": 4, "ingredients": []}).json()["id"]


@pytest.fixture
def kitchen(couple):
    camille, leo, zoe = couple
    return camille, leo, zoe, recipe(camille, "Quiche"), recipe(camille, "Curry")


def meal(week, day, slot):
    """Recipe name -> eaters."""
    found = next(m for m in week.json()["meals"] if (m["day"], m["slot"]) == (day, slot))
    return {dish["name"]: sorted(dish["memberIds"]) for dish in found["dishes"]}


def test_plan_a_week(kitchen):
    camille, leo, _, quiche, curry = kitchen
    leo.put(f"{HOME}/members/usr_2/away", json=[{"weekday": 2, "slot": "midi"}])
    assert [m["dishes"] for m in camille.get(NEXT).json()["meals"]] == [[]] * 14
    assert camille.put(f"{NEXT}/plan", json={"recipeIds": [quiche, curry]}).status_code == 200
    week = leo.get(NEXT)
    assert sorted(week.json()["recipeIds"]) == sorted([quiche, curry])
    assert all(len(m["dishes"]) == 1 for m in week.json()["meals"])
    assert list(meal(week, "2027-01-12", "midi").values()) == [["usr_1"]]
    assert list(meal(week, "2027-01-12", "soir").values()) == [["usr_1", "usr_2"]]


def test_planning_the_current_week_keeps_the_past_days(kitchen):
    camille, _, _, quiche, curry = kitchen
    this_week = "/api/v1/weeks/2027-01-04"
    camille.put("/api/v1/meals/2027-01-05/soir", json={"recipeId": curry})
    week = camille.put(f"{this_week}/plan", json={"recipeIds": [quiche]})
    assert meal(week, "2027-01-05", "soir") == {"Curry": ["usr_1", "usr_2"]}
    assert meal(week, "2027-01-05", "midi") == {}
    assert meal(week, "2027-01-06", "midi") == {"Quiche": ["usr_1", "usr_2"]}
    past = camille.put("/api/v1/weeks/2026-12-28/plan", json={"recipeIds": [quiche]})
    assert past.status_code == 409


def test_change_a_meal_for_one_then_for_all(kitchen):
    camille, leo, _, quiche, curry = kitchen
    camille.put(f"{NEXT}/plan", json={"recipeIds": [quiche]})
    path = "/api/v1/meals/2027-01-12/midi"
    week = camille.put(f"{path}/members/usr_2", json={"recipeId": curry})
    assert meal(week, "2027-01-12", "midi") == {"Quiche": ["usr_1"], "Curry": ["usr_2"]}
    week = leo.put(f"{path}/members/usr_1", json={"recipeId": None})
    assert meal(week, "2027-01-12", "midi") == {"Curry": ["usr_2"]}
    # For all: those who eat at this meal, this week.
    week = camille.put(path, json={"recipeId": quiche})
    assert meal(week, "2027-01-12", "midi") == {"Quiche": ["usr_2"]}
    week = camille.put(f"{path}/members/usr_1", json={"recipeId": quiche})
    assert meal(week, "2027-01-12", "midi") == {"Quiche": ["usr_1", "usr_2"]}
    # The usual week and the other meals did not move.
    assert all(member["away"] == [] for member in camille.get(HOME).json()["members"])
    assert meal(week, "2027-01-12", "soir") == {"Quiche": ["usr_1", "usr_2"]}


def test_add_a_recipe_to_an_empty_week_follows_the_usual_week(kitchen):
    camille, _, _, quiche, _ = kitchen
    camille.put(f"{HOME}/members/usr_2/away", json=[{"weekday": 2, "slot": "midi"}])
    week = camille.put("/api/v1/meals/2027-01-12/midi", json={"recipeId": quiche})
    assert meal(week, "2027-01-12", "midi") == {"Quiche": ["usr_1"]}


def test_invalid_requests_and_other_households(kitchen):
    camille, _, zoe, quiche, _ = kitchen
    assert camille.get("/api/v1/weeks/2027-01-12").status_code == 422
    assert camille.put(f"{NEXT}/plan", json={"recipeIds": []}).status_code == 422
    assert zoe.put(f"{NEXT}/plan", json={"recipeIds": [quiche]}).status_code == 404
    assert zoe.put("/api/v1/meals/2027-01-12/midi", json={"recipeId": quiche}).status_code == 404
    path = "/api/v1/meals/2027-01-12/midi/members"
    assert zoe.put(f"{path}/usr_1", json={"recipeId": None}).status_code == 404
    assert camille.put(f"{path}/usr_3", json={"recipeId": quiche}).status_code == 404
    camille.put(f"{NEXT}/plan", json={"recipeIds": [quiche]})
    assert all(m["dishes"] == [] for m in zoe.get(NEXT).json()["meals"])


def test_a_member_who_leaves_is_no_longer_counted(kitchen):
    camille, leo, _, quiche, _ = kitchen
    camille.put(f"{NEXT}/plan", json={"recipeIds": [quiche]})
    leo.post(f"{HOME}/leave")
    assert meal(camille.get(NEXT), "2027-01-12", "midi") == {"Quiche": ["usr_1"]}
