"""The shopping list of a week: computed from its meals, plus what the household ticks and adds."""

from collections import Counter
from typing import Annotated, Literal

from fastapi import APIRouter
from pydantic import AfterValidator, BaseModel, Field, StringConstraints
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, selectinload

from app.aisles import AISLES, guess_aisle
from app.db import AisleChoice, Db, Dish, Eater, Extra, Recipe, Taken, Week
from app.household import HouseholdId, UserId, lock_household
from app.shopping import Item, Serving, name_key, shopping_list
from app.weeks import Monday, find_week, week_to_change

router = APIRouter(prefix="/api/v1/weeks/{start}/shopping")


class Source(BaseModel):
    name: str  # recipe
    quantity: float  # in the line's unit


class LineOut(BaseModel):
    key: str
    name: str
    aisle: str
    quantity: float
    unit: str
    amount: int  # the quantity in g, ml or pieces
    taken: int | None  # same unit as amount. Ticked when it covers it: the meals may have changed since.
    sources: list[Source]


class ExtraOut(BaseModel):
    id: str
    name: str
    aisle: str
    ticked: bool


class ShoppingOut(BaseModel):
    aisles: list[str]  # all of them, in the order of the shop
    lines: list[LineOut]
    extras: list[ExtraOut]


def _no_nul(value: str) -> str:
    if "\0" in value:  # refused by PostgreSQL
        raise ValueError("NUL character")
    return value


def _text(max_length: int):
    return StringConstraints(strip_whitespace=True, min_length=1, max_length=max_length)


ExtraId = Annotated[str, StringConstraints(pattern=r"^[0-9a-f-]{36}$")]


class TakeChange(BaseModel):
    kind: Literal["take"]
    key: Annotated[str, _text(300), AfterValidator(_no_nul)]
    # What the phone showed when it was ticked. None: put back.
    taken: Annotated[int, Field(ge=1, le=10**15)] | None


class ExtraChange(BaseModel):
    kind: Literal["extra"]
    id: ExtraId
    name: Annotated[str, _text(80), AfterValidator(_no_nul)]
    ticked: bool


class RemoveChange(BaseModel):
    kind: Literal["remove"]
    id: ExtraId


class AisleChange(BaseModel):
    kind: Literal["aisle"]
    name: Annotated[str, _text(80), AfterValidator(_no_nul)]
    aisle: Literal[AISLES]


Change = Annotated[TakeChange | ExtraChange | RemoveChange | AisleChange, Field(discriminator="kind")]


def _out(db: Session, household_id: str, week: Week | None) -> ShoppingOut:
    if week is None:
        return ShoppingOut(aisles=AISLES, lines=[], extras=[])
    eaters: Counter[str] = Counter()  # recipe -> portions over the week
    for recipe_id, count in db.execute(
        select(Dish.recipe_id, func.count())
        .join(Eater, Eater.dish_id == Dish.id)
        .where(Dish.week_id == week.id)
        .group_by(Dish.recipe_id)
    ):
        eaters[recipe_id] = count
    recipes = db.scalars(
        select(Recipe).where(Recipe.id.in_(eaters)).order_by(Recipe.name).options(selectinload(Recipe.ingredients))
    ).all()
    names = {recipe.id: recipe.name for recipe in recipes}
    chosen = dict(
        db.execute(select(AisleChoice.name_key, AisleChoice.aisle).where(AisleChoice.household_id == household_id)).all()
    )
    taken = dict(db.execute(select(Taken.key, Taken.amount).where(Taken.week_id == week.id)).all())

    def aisle(name: str) -> str:
        return chosen.get(name_key(name)) or guess_aisle(name)

    lines = shopping_list(
        [
            Serving(
                recipe=recipe.id,
                servings=recipe.servings,
                eaters=eaters[recipe.id],
                items=tuple(Item(i.name, i.quantity, i.unit) for i in recipe.ingredients),
            )
            for recipe in recipes
        ]
    )
    return ShoppingOut(
        aisles=AISLES,
        lines=[
            LineOut(
                key=line.key,
                name=line.name,
                aisle=aisle(line.name),
                quantity=line.quantity,
                unit=line.unit,
                amount=line.amount,
                taken=taken.get(line.key),
                sources=[Source(name=names[id], quantity=quantity) for id, quantity in line.sources.items()],
            )
            for line in sorted(lines, key=lambda line: line.key)
        ],
        extras=[
            ExtraOut(id=extra.id, name=extra.name, aisle=aisle(extra.name), ticked=extra.ticked)
            for extra in db.scalars(select(Extra).where(Extra.week_id == week.id).order_by(Extra.name, Extra.id))
        ],
    )


@router.get("")
def get_shopping(start: Monday, household_id: HouseholdId, db: Db) -> ShoppingOut:
    return _out(db, household_id, find_week(db, household_id, start))


@router.post("")
def change(
    start: Monday,
    payload: Annotated[list[Change], Field(max_length=500)],
    user_id: UserId,
    household_id: HouseholdId,
    db: Db,
) -> ShoppingOut:
    """Changes made on a phone, maybe offline a while ago. Sending them twice does no harm.

    Each one only touches its own item; for the same item, the last one received wins.
    """
    lock_household(db, household_id, user_id)
    week = week_to_change(db, household_id, start)
    for item in payload:
        match item:
            case TakeChange(taken=None):
                db.execute(delete(Taken).where(Taken.week_id == week.id, Taken.key == item.key))
            case TakeChange():
                db.merge(Taken(week_id=week.id, key=item.key, amount=item.taken))
            case ExtraChange():
                extra = db.get(Extra, item.id)
                if extra is None or extra.week_id == week.id:
                    db.merge(Extra(id=item.id, week_id=week.id, name=item.name, ticked=item.ticked))
            case RemoveChange():
                db.execute(delete(Extra).where(Extra.week_id == week.id, Extra.id == item.id))
            case AisleChange():
                db.merge(AisleChoice(household_id=household_id, name_key=name_key(item.name), aisle=item.aisle))
        db.flush()
    db.commit()
    return _out(db, household_id, week)
