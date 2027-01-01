"""The menu of a week: ticked recipes, first distribution, then changes meal by meal."""

from datetime import date, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app import planning
from app.db import Away, Db, Dish, Eater, Member, Photo, Recipe, Week, WeekRecipe
from app.errors import api_error
from app.household import HouseholdId, UserId, household_member, lock_household
from app.recipes import photo_url

router = APIRouter(prefix="/api/v1")
Slot = Literal["midi", "soir"]


class DishOut(BaseModel):
    recipeId: str
    name: str
    photoUrl: str | None
    memberIds: list[str]


class MealOut(BaseModel):
    day: date
    slot: Slot
    dishes: list[DishOut]  # the one with the most eaters first


class WeekOut(BaseModel):
    start: date
    recipeIds: list[str]  # ticked for this week
    meals: list[MealOut]  # always the 14 of them


class PlanRequest(BaseModel):
    recipeIds: list[str] = Field(min_length=1, max_length=500)


class RecipeChoice(BaseModel):
    recipeId: str


class MemberChoice(BaseModel):
    recipeId: str | None  # None: does not eat at home


def _monday(start: date) -> date:
    if start.weekday():
        raise api_error(422, "not_monday", "A week starts on a Monday")
    return start


Monday = Annotated[date, Depends(_monday)]


def find_week(db: Session, household_id: str, start: date) -> Week | None:
    return db.scalar(select(Week).where(Week.household_id == household_id, Week.start == start))


def week_to_change(db: Session, household_id: str, start: date) -> Week:
    week = find_week(db, household_id, start)
    if week is None:
        week = Week(household_id=household_id, start=start)
        db.add(week)
        db.flush()
    return week


def _out(db: Session, household_id: str, start: date) -> WeekOut:
    dishes: dict[planning.Meal, dict[str, DishOut]] = {}
    ticked: list[str] = []
    if week := find_week(db, household_id, start):
        ticked = list(db.scalars(select(WeekRecipe.recipe_id).where(WeekRecipe.week_id == week.id)))
        rows = db.execute(
            select(Dish.day, Dish.slot, Eater.user_id, Recipe.id, Recipe.name, Photo.id)
            .join(Eater, Eater.dish_id == Dish.id)  # a dish nobody eats any more is not shown
            .join(Recipe, Recipe.id == Dish.recipe_id)
            .outerjoin(Photo, Photo.recipe_id == Recipe.id)
            .where(Dish.week_id == week.id)
            .order_by(Recipe.name, Eater.user_id)
        )
        for day, slot, user_id, recipe_id, name, photo_id in rows:
            dish = dishes.setdefault((day, slot), {}).setdefault(
                recipe_id, DishOut(recipeId=recipe_id, name=name, photoUrl=photo_url(photo_id), memberIds=[])
            )
            dish.memberIds.append(user_id)
    return WeekOut(
        start=start,
        recipeIds=ticked,
        meals=[
            MealOut(
                day=day,
                slot=slot,
                dishes=sorted(dishes.get((day, slot), {}).values(), key=lambda dish: -len(dish.memberIds)),
            )
            for day, slot in planning.week_meals(start)
        ],
    )


def _check_recipes(db: Session, household_id: str, recipe_ids: set[str]) -> None:
    found = db.scalars(select(Recipe.id).where(Recipe.household_id == household_id, Recipe.id.in_(recipe_ids)))
    if set(found) != recipe_ids:
        raise api_error(404, "recipe_not_found", "Recipe not found")


def _members(db: Session, household_id: str) -> list[str]:
    return list(db.scalars(select(Member.user_id).where(Member.household_id == household_id)))


def _away(db: Session, member_ids: list[str]) -> set[tuple[str, int, str]]:
    rows = db.scalars(select(Away).where(Away.user_id.in_(member_ids)))
    return {(row.user_id, row.weekday, row.slot) for row in rows}


def _serve(db: Session, week: Week, meal: planning.Meal, recipe_id: str, eaters: list[str]) -> None:
    dish = Dish(week_id=week.id, day=meal[0], slot=meal[1], recipe_id=recipe_id)
    db.add(dish)
    db.flush()
    db.add_all(Eater(dish_id=dish.id, user_id=user_id) for user_id in eaters)


@router.get("/weeks/{start}")
def get_week(start: Monday, household_id: HouseholdId, db: Db) -> WeekOut:
    return _out(db, household_id, start)


@router.put("/weeks/{start}/plan")
def plan(start: Monday, payload: PlanRequest, user_id: UserId, household_id: HouseholdId, db: Db) -> WeekOut:
    """Replaces every meal still to come. The days already gone stay as they were."""
    today = planning.today()
    meals = [meal for meal in planning.week_meals(start) if meal[0] >= today]
    if not meals:
        raise api_error(409, "week_over", "This week is over")
    lock_household(db, household_id, user_id)
    recipe_ids = set(payload.recipeIds)
    _check_recipes(db, household_id, recipe_ids)
    week = week_to_change(db, household_id, start)
    week.validated = False
    db.execute(delete(WeekRecipe).where(WeekRecipe.week_id == week.id))
    db.add_all(WeekRecipe(week_id=week.id, recipe_id=recipe_id) for recipe_id in recipe_ids)
    db.execute(delete(Dish).where(Dish.week_id == week.id, Dish.day >= today))
    members = _members(db, household_id)
    for meal, (recipe_id, eaters) in planning.distribute(
        sorted(recipe_ids), meals, members, _away(db, members)
    ).items():
        _serve(db, week, meal, recipe_id, eaters)
    db.commit()
    return _out(db, household_id, start)


@router.put("/meals/{day}/{slot}")
def set_meal(
    day: date, slot: Slot, payload: RecipeChoice, user_id: UserId, household_id: HouseholdId, db: Db
) -> WeekOut:
    """One recipe for everyone who eats this meal at home."""
    lock_household(db, household_id, user_id)
    _check_recipes(db, household_id, {payload.recipeId})
    start = planning.monday(day)
    week = week_to_change(db, household_id, start)
    at_meal = (Dish.week_id == week.id, Dish.day == day, Dish.slot == slot)
    eaters = list(db.scalars(select(Eater.user_id).join(Dish, Dish.id == Eater.dish_id).where(*at_meal)))
    if not eaters:  # nothing planned yet: the usual week, or everyone if all are usually out
        members = _members(db, household_id)
        away = _away(db, members)
        eaters = [member for member in members if (member, day.isoweekday(), slot) not in away] or members
    db.execute(delete(Dish).where(*at_meal))
    _serve(db, week, (day, slot), payload.recipeId, eaters)
    db.commit()
    return _out(db, household_id, start)


@router.put("/meals/{day}/{slot}/members/{member_id}")
def set_member_dish(
    day: date,
    slot: Slot,
    member_id: str,
    payload: MemberChoice,
    user_id: UserId,
    household_id: HouseholdId,
    db: Db,
) -> WeekOut:
    """What one member eats at this meal, this week only."""
    lock_household(db, household_id, user_id)
    household_member(db, household_id, member_id)
    start = planning.monday(day)
    week = week_to_change(db, household_id, start)
    dishes = list(db.scalars(select(Dish).where(Dish.week_id == week.id, Dish.day == day, Dish.slot == slot)))
    dish_ids = [dish.id for dish in dishes]
    db.execute(delete(Eater).where(Eater.user_id == member_id, Eater.dish_id.in_(dish_ids)))
    if payload.recipeId:
        _check_recipes(db, household_id, {payload.recipeId})
        same = next((dish for dish in dishes if dish.recipe_id == payload.recipeId), None)
        if same:
            db.add(Eater(dish_id=same.id, user_id=member_id))
        else:
            _serve(db, week, (day, slot), payload.recipeId, [member_id])
        db.flush()
    db.execute(delete(Dish).where(Dish.id.in_(dish_ids), ~select(Eater).where(Eater.dish_id == Dish.id).exists()))
    db.commit()
    return _out(db, household_id, start)
