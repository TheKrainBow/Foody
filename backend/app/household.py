"""The household and its members. Every member is a Planit user, invited among the Planit friends of a member."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import CurrentSession
from app.db import Away, Db, Household, Invitation, Member, User, Week
from app.errors import api_error
from app.planit import avatar_url, planit_call, save_user

router = APIRouter(prefix="/api/v1/household")


def current_user_id(session: CurrentSession) -> str:
    return session.user_id


UserId = Annotated[str, Depends(current_user_id)]


def current_household_id(user_id: UserId, db: Db) -> str:
    member = db.get(Member, user_id)
    if member is None:
        raise api_error(404, "no_household", "Create or join a household first")
    return member.household_id


HouseholdId = Annotated[str, Depends(current_household_id)]


class Person(BaseModel):
    id: str
    displayName: str
    avatarUrl: str | None


def _person(user: User) -> Person:
    return Person(id=user.id, displayName=user.display_name, avatarUrl=user.avatar_url)


class AwayMeal(BaseModel):
    """A meal usually taken elsewhere, every week."""

    weekday: int = Field(ge=1, le=7)  # 1 = Monday
    slot: Literal["midi", "soir"]


class MemberOut(Person):
    away: list[AwayMeal]


class InvitationOut(BaseModel):
    id: str
    person: Person  # the guest when sent, the host when received


class HomeOut(BaseModel):
    """members is empty for someone without a household."""

    members: list[MemberOut]
    sent: list[InvitationOut]
    received: list[InvitationOut]


class Friend(Person):
    status: Literal["available", "invited", "member", "taken"]


class InviteRequest(BaseModel):
    userId: str


def _home(db: Session, user_id: str) -> HomeOut:
    member = db.get(Member, user_id)

    def invitations(person, *where) -> list[InvitationOut]:
        rows = db.execute(
            select(Invitation.id, User).join(User, User.id == person).where(*where).order_by(User.display_name)
        )
        return [InvitationOut(id=id, person=_person(user)) for id, user in rows]

    members: list[User] = []
    away: dict[str, list[AwayMeal]] = {}
    if member:
        members = db.scalars(
            select(User)
            .join(Member, Member.user_id == User.id)
            .where(Member.household_id == member.household_id)
            .order_by(Member.joined_at)
        ).all()
        rows = db.scalars(
            select(Away).where(Away.user_id.in_([user.id for user in members])).order_by(Away.weekday, Away.slot)
        )
        for row in rows:
            away.setdefault(row.user_id, []).append(AwayMeal(weekday=row.weekday, slot=row.slot))
    return HomeOut(
        members=[MemberOut(**_person(user).model_dump(), away=away.get(user.id, [])) for user in members],
        sent=invitations(Invitation.user_id, Invitation.household_id == member.household_id) if member else [],
        received=invitations(Invitation.invited_by_id, Invitation.user_id == user_id),
    )


def _join(db: Session, user_id: str, household_id: str) -> None:
    if db.get(Member, user_id):
        raise api_error(409, "already_in_household", "Already in a household")
    db.add(Member(user_id=user_id, household_id=household_id))
    # A user has one household: the other invitations have no use any more.
    db.execute(delete(Invitation).where(Invitation.user_id == user_id))
    try:
        db.commit()
    except IntegrityError:  # joined twice at once, or the household has just been deleted
        db.rollback()
        raise api_error(409, "already_in_household", "Already in a household")


def _friends(user_id: str) -> list[dict]:
    # shortcut: Planit's internal API gives the first 100 friends; page it if someone has more.
    return planit_call("GET", f"/users/{user_id}/friends")["items"]


@router.get("")
def get_home(user_id: UserId, db: Db) -> HomeOut:
    return _home(db, user_id)


@router.post("", status_code=201)
def create(user_id: UserId, db: Db) -> HomeOut:
    household = Household()
    db.add(household)
    db.flush()
    _join(db, user_id, household.id)
    return _home(db, user_id)


@router.post("/leave")
def leave(user_id: UserId, household_id: HouseholdId, db: Db) -> HomeOut:
    """The last member to leave deletes the household and everything in it."""
    household = lock_household(db, household_id, user_id)
    db.delete(household_member(db, household_id, user_id))
    db.flush()
    if not db.scalar(select(func.count()).select_from(Member).where(Member.household_id == household_id)):
        # Weeks first: their dishes hold on to the recipes.
        db.execute(delete(Week).where(Week.household_id == household_id))
        db.delete(household)
    db.commit()
    return _home(db, user_id)


def household_member(db: Session, household_id: str, user_id: str) -> Member:
    member = db.get(Member, user_id, populate_existing=True)
    if member is None or member.household_id != household_id:
        raise api_error(404, "member_not_found", "Not a member of this household")
    return member


def lock_household(db: Session, household_id: str, user_id: str) -> Household:
    """One change of members at a time. The caller may have been removed while waiting."""
    household = db.get(Household, household_id, with_for_update=True)
    if household is None:
        raise api_error(404, "no_household", "Create or join a household first")
    household_member(db, household_id, user_id)
    return household


@router.put("/members/{member_id}/away")
def set_away(member_id: str, payload: list[AwayMeal], user_id: UserId, household_id: HouseholdId, db: Db) -> HomeOut:
    """Usual week of a member, editable by the whole household."""
    lock_household(db, household_id, user_id)
    household_member(db, household_id, member_id)
    db.execute(delete(Away).where(Away.user_id == member_id))
    db.add_all(Away(user_id=member_id, weekday=day, slot=slot) for day, slot in {(m.weekday, m.slot) for m in payload})
    db.commit()
    return _home(db, user_id)


@router.delete("/members/{member_id}")
def remove_member(member_id: str, user_id: UserId, household_id: HouseholdId, db: Db) -> HomeOut:
    """Any member can remove another one. To go oneself: leave."""
    if member_id == user_id:
        raise api_error(400, "use_leave", "Leave the household instead")
    lock_household(db, household_id, user_id)
    db.delete(household_member(db, household_id, member_id))
    db.commit()
    return _home(db, user_id)


@router.get("/friends")
def friends(user_id: UserId, household_id: HouseholdId, db: Db) -> list[Friend]:
    people = _friends(user_id)
    ids = [person["id"] for person in people]
    homes = dict(db.execute(select(Member.user_id, Member.household_id).where(Member.user_id.in_(ids))).all())
    invited = set(db.scalars(select(Invitation.user_id).where(Invitation.household_id == household_id)))

    def status(id: str) -> str:
        if id in homes:
            return "member" if homes[id] == household_id else "taken"
        return "invited" if id in invited else "available"

    return [
        Friend(id=p["id"], displayName=p["displayName"], avatarUrl=avatar_url(p), status=status(p["id"]))
        for p in people
    ]


@router.post("/invitations", status_code=201)
def invite(payload: InviteRequest, user_id: UserId, household_id: HouseholdId, db: Db) -> HomeOut:
    friend = next((person for person in _friends(user_id) if person["id"] == payload.userId), None)
    if friend is None:
        raise api_error(403, "not_friends", "Only Planit friends can be invited")
    if db.get(Member, payload.userId):
        raise api_error(409, "already_in_household", "Already in a household")
    save_user(db, friend)
    db.flush()
    db.add(Invitation(household_id=household_id, user_id=payload.userId, invited_by_id=user_id))
    try:
        db.commit()
    except IntegrityError:  # already invited: nothing more to do
        db.rollback()
    return _home(db, user_id)


@router.post("/invitations/{invitation_id}/accept")
def accept(invitation_id: str, user_id: UserId, db: Db) -> HomeOut:
    invitation = db.get(Invitation, invitation_id)
    if invitation is None or invitation.user_id != user_id:
        raise api_error(404, "invitation_not_found", "Invitation not found")
    _join(db, user_id, invitation.household_id)
    return _home(db, user_id)


@router.delete("/invitations/{invitation_id}")
def remove_invitation(invitation_id: str, user_id: UserId, db: Db) -> HomeOut:
    """Declined by the guest, or cancelled by any member of the household."""
    invitation = db.get(Invitation, invitation_id)
    member = db.get(Member, user_id)
    if invitation is None or not (
        invitation.user_id == user_id or (member and member.household_id == invitation.household_id)
    ):
        raise api_error(404, "invitation_not_found", "Invitation not found")
    db.delete(invitation)
    db.commit()
    return _home(db, user_id)
