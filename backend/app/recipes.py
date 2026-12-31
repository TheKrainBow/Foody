"""The household's recipes. No preparation steps: they are read on the recipe's own page (source_url)."""

import io
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request, Response
from PIL import Image, ImageOps
from pillow_heif import register_heif_opener
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, selectinload

from app import planning
from app.db import Db, Dish, Ingredient, Photo, Recipe
from app.errors import api_error
from app.household import HouseholdId

register_heif_opener()  # iPhone photos
PHOTO_FORMATS = ("JPEG", "PNG", "WEBP", "HEIF")
PHOTO_MAX_PIXELS = 100_000_000
PHOTO_SIDE = 1200

router = APIRouter(prefix="/api/v1/recipes")


def _text(max_length: int):
    return StringConstraints(strip_whitespace=True, min_length=1, max_length=max_length)


class IngredientIO(BaseModel):
    name: Annotated[str, _text(80)]
    quantity: Annotated[Decimal, Field(gt=0, max_digits=8, decimal_places=3)]
    unit: Literal["g", "kg", "ml", "cl", "l", "piece"]


class RecipeIn(BaseModel):
    name: Annotated[str, _text(120)]
    servings: int = Field(ge=1, le=50)
    durationMin: int | None = Field(default=None, ge=1, le=2880)
    sourceUrl: Annotated[str, _text(2000), Field(pattern=r"^https?://\S+$")] | None = None
    ingredients: list[IngredientIO] = Field(max_length=60)


class IngredientOut(IngredientIO):
    quantity: float


class RecipeOut(BaseModel):
    id: str
    name: str
    servings: int
    durationMin: int | None
    sourceUrl: str | None
    photoUrl: str | None
    ingredients: list[IngredientOut]


def photo_url(photo_id: str | None) -> str | None:
    return f"/api/v1/recipes/photos/{photo_id}" if photo_id else None


def _out(recipe: Recipe, photo_id: str | None) -> RecipeOut:
    return RecipeOut(
        id=recipe.id,
        name=recipe.name,
        servings=recipe.servings,
        durationMin=recipe.duration_min,
        sourceUrl=recipe.source_url,
        photoUrl=photo_url(photo_id),
        ingredients=[IngredientOut(name=i.name, quantity=float(i.quantity), unit=i.unit) for i in recipe.ingredients],
    )


def _photo_id(db: Session, recipe_id: str) -> str | None:
    return db.scalar(select(Photo.id).where(Photo.recipe_id == recipe_id))


def household_recipe(recipe_id: str, household_id: HouseholdId, db: Db) -> Recipe:
    recipe = db.get(Recipe, recipe_id)
    if recipe is None or recipe.household_id != household_id:
        raise api_error(404, "recipe_not_found", "Recipe not found")
    return recipe


HouseholdRecipe = Annotated[Recipe, Depends(household_recipe)]


def _fill(db: Session, recipe: Recipe, payload: RecipeIn) -> RecipeOut:
    recipe.name = payload.name
    recipe.servings = payload.servings
    recipe.duration_min = payload.durationMin
    recipe.source_url = payload.sourceUrl
    # Old rows go first: the new ones reuse their positions.
    recipe.ingredients.clear()
    db.flush()
    recipe.ingredients = [
        Ingredient(position=position, name=" ".join(item.name.split()), quantity=item.quantity, unit=item.unit)
        for position, item in enumerate(payload.ingredients)
    ]
    db.commit()
    return _out(recipe, _photo_id(db, recipe.id))


@router.get("")
def list_recipes(household_id: HouseholdId, db: Db) -> list[RecipeOut]:
    rows = db.execute(
        select(Recipe, Photo.id)
        .outerjoin(Photo, Photo.recipe_id == Recipe.id)
        .where(Recipe.household_id == household_id)
        .order_by(func.lower(Recipe.name))
        .options(selectinload(Recipe.ingredients))
    )
    return [_out(recipe, photo_id) for recipe, photo_id in rows]


@router.post("", status_code=201)
def create(payload: RecipeIn, household_id: HouseholdId, db: Db) -> RecipeOut:
    recipe = Recipe(household_id=household_id, name=payload.name, servings=payload.servings)
    db.add(recipe)
    return _fill(db, recipe, payload)


@router.get("/photos/{photo_id}")
def get_photo(photo_id: str, household_id: HouseholdId, db: Db) -> Response:
    jpeg = db.scalar(
        select(Photo.jpeg)
        .join(Recipe, Recipe.id == Photo.recipe_id)
        .where(Photo.id == photo_id, Recipe.household_id == household_id)
    )
    if jpeg is None:
        raise api_error(404, "photo_not_found", "Photo not found")
    return Response(jpeg, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=31536000, immutable"})


@router.get("/{recipe_id}")
def get(recipe: HouseholdRecipe, db: Db) -> RecipeOut:
    return _out(recipe, _photo_id(db, recipe.id))


@router.put("/{recipe_id}")
def update(payload: RecipeIn, recipe: HouseholdRecipe, db: Db) -> RecipeOut:
    return _fill(db, recipe, payload)


@router.delete("/{recipe_id}", status_code=204)
def remove(recipe: HouseholdRecipe, db: Db) -> None:
    if db.scalar(select(Dish.id).where(Dish.recipe_id == recipe.id, Dish.day >= planning.today()).limit(1)):
        raise api_error(409, "recipe_in_use", "This recipe is planned for a coming meal")
    db.execute(delete(Dish).where(Dish.recipe_id == recipe.id))  # past meals
    db.delete(recipe)
    db.commit()


async def _body(request: Request) -> bytes:
    return await request.body()  # size limited by nginx


@router.put("/{recipe_id}/photo")
def set_photo(recipe: HouseholdRecipe, db: Db, body: Annotated[bytes, Depends(_body)]) -> RecipeOut:
    jpeg = _resized(body)
    db.execute(delete(Photo).where(Photo.recipe_id == recipe.id))
    photo = Photo(recipe_id=recipe.id, jpeg=jpeg)
    db.add(photo)
    db.commit()
    return _out(recipe, photo.id)


def _resized(body: bytes) -> bytes:
    """Always encoded again: smaller, and without the place where the photo was taken."""
    try:
        with Image.open(io.BytesIO(body), formats=PHOTO_FORMATS) as image:
            if image.width * image.height > PHOTO_MAX_PIXELS:
                raise ValueError("too many pixels")
            image.draft("RGB", (PHOTO_SIDE, PHOTO_SIDE))
            image = ImageOps.exif_transpose(image)
            image.thumbnail((PHOTO_SIDE, PHOTO_SIDE))
            output = io.BytesIO()
            image.convert("RGB").save(output, "JPEG", quality=82, optimize=True)
            return output.getvalue()
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        raise api_error(422, "invalid_photo", "Unreadable photo")
