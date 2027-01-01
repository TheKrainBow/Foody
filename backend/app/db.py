import os
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Annotated, Iterator

from fastapi import Depends
from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Numeric, String, UniqueConstraint, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship, sessionmaker

engine = create_engine(os.environ["DATABASE_URL"], pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return uuid.uuid4().hex


class Base(DeclarativeBase):
    pass


class User(Base):
    """Local copy of a Planit account, with the same id."""

    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    # Unknown for someone invited who has not signed in to Foody yet.
    email: Mapped[str | None] = mapped_column(String)
    username: Mapped[str] = mapped_column(String)
    display_name: Mapped[str] = mapped_column(String)
    avatar_url: Mapped[str | None] = mapped_column(String)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class UserSession(Base):
    __tablename__ = "sessions"

    # SHA-256 of the cookie: a leaked database gives no usable session.
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


def household_fk() -> Mapped[str]:
    return mapped_column(ForeignKey("households.id", ondelete="CASCADE"), index=True)


class Household(Base):
    __tablename__ = "households"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=new_id)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Member(Base):
    """A user belongs to one household at most, hence the primary key."""

    __tablename__ = "members"

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    household_id: Mapped[str] = household_fk()
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Invitation(Base):
    """Pending only: deleted once accepted, declined or cancelled."""

    __tablename__ = "invitations"
    __table_args__ = (UniqueConstraint("household_id", "user_id"),)

    id: Mapped[str] = mapped_column(String, primary_key=True, default=new_id)
    household_id: Mapped[str] = household_fk()
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    invited_by_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))


class Away(Base):
    """A meal the member usually takes elsewhere, every week."""

    __tablename__ = "away"
    __table_args__ = (
        CheckConstraint("weekday BETWEEN 1 AND 7", name="away_weekday"),
        CheckConstraint("slot IN ('midi', 'soir')", name="away_slot"),
    )

    user_id: Mapped[str] = mapped_column(ForeignKey("members.user_id", ondelete="CASCADE"), primary_key=True)
    weekday: Mapped[int] = mapped_column(primary_key=True)  # 1 = Monday
    slot: Mapped[str] = mapped_column(String, primary_key=True)


class Recipe(Base):
    __tablename__ = "recipes"
    __table_args__ = (CheckConstraint("servings > 0", name="recipes_servings"),)

    id: Mapped[str] = mapped_column(String, primary_key=True, default=new_id)
    household_id: Mapped[str] = household_fk()
    name: Mapped[str] = mapped_column(String)
    source_url: Mapped[str | None] = mapped_column(String)
    duration_min: Mapped[int | None]
    servings: Mapped[int]

    ingredients: Mapped[list["Ingredient"]] = relationship(
        order_by="Ingredient.position", cascade="all, delete-orphan", passive_deletes=True
    )


class Photo(Base):
    """A recipe's photo, resized. A new photo gets a new id, so browsers can cache it for good.

    shortcut: kept in the database so that backups and deletions include it; move to files past a few GB.
    """

    __tablename__ = "photos"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=new_id)
    recipe_id: Mapped[str] = mapped_column(ForeignKey("recipes.id", ondelete="CASCADE"), unique=True)
    jpeg: Mapped[bytes]


class Ingredient(Base):
    __tablename__ = "ingredients"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="ingredients_quantity"),
        CheckConstraint("unit IN ('g', 'kg', 'ml', 'cl', 'l', 'piece')", name="ingredients_unit"),
    )

    recipe_id: Mapped[str] = mapped_column(ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True)
    position: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String)
    quantity: Mapped[Decimal] = mapped_column(Numeric(10, 3))
    unit: Mapped[str] = mapped_column(String)


class Week(Base):
    __tablename__ = "weeks"
    __table_args__ = (
        UniqueConstraint("household_id", "start"),
        CheckConstraint("extract(isodow FROM start) = 1", name="weeks_monday"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True, default=new_id)
    household_id: Mapped[str] = household_fk()
    start: Mapped[date]
    validated: Mapped[bool] = mapped_column(default=False)


class WeekRecipe(Base):
    """A recipe ticked for the week."""

    __tablename__ = "week_recipes"

    week_id: Mapped[str] = mapped_column(ForeignKey("weeks.id", ondelete="CASCADE"), primary_key=True)
    recipe_id: Mapped[str] = mapped_column(ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True)


class Dish(Base):
    """A recipe served at one meal. A meal can have several, each with its own eaters."""

    __tablename__ = "dishes"
    __table_args__ = (
        UniqueConstraint("week_id", "day", "slot", "recipe_id"),
        CheckConstraint("slot IN ('midi', 'soir')", name="dishes_slot"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True, default=new_id)
    week_id: Mapped[str] = mapped_column(ForeignKey("weeks.id", ondelete="CASCADE"))
    day: Mapped[date]
    slot: Mapped[str] = mapped_column(String)
    # No cascade: a recipe in use in a week cannot disappear silently.
    recipe_id: Mapped[str] = mapped_column(ForeignKey("recipes.id"), index=True)


class Eater(Base):
    __tablename__ = "eaters"

    dish_id: Mapped[str] = mapped_column(ForeignKey("dishes.id", ondelete="CASCADE"), primary_key=True)
    # Leaving the household removes the member from its meals.
    user_id: Mapped[str] = mapped_column(ForeignKey("members.user_id", ondelete="CASCADE"), primary_key=True, index=True)


class Taken(Base):
    """An ingredient of the shopping list already in the basket, and how much of it (g, ml or pieces).

    The list itself is never stored: it is computed from the week's meals.
    """

    __tablename__ = "taken"

    week_id: Mapped[str] = mapped_column(ForeignKey("weeks.id", ondelete="CASCADE"), primary_key=True)
    key: Mapped[str] = mapped_column(String, primary_key=True)  # shopping.Line.key
    amount: Mapped[int] = mapped_column(BigInteger)


class Extra(Base):
    """An item added to the shopping list by hand. Its id is chosen by the phone, which may be offline."""

    __tablename__ = "extras"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    week_id: Mapped[str] = mapped_column(ForeignKey("weeks.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String)
    ticked: Mapped[bool]


class AisleChoice(Base):
    """Aisle corrected by the household. Without one, it is guessed from the name."""

    __tablename__ = "aisle_choices"

    household_id: Mapped[str] = mapped_column(ForeignKey("households.id", ondelete="CASCADE"), primary_key=True)
    name_key: Mapped[str] = mapped_column(String, primary_key=True)
    aisle: Mapped[str] = mapped_column(String)


def get_db() -> Iterator[Session]:
    with SessionLocal() as db:
        yield db


Db = Annotated[Session, Depends(get_db)]
