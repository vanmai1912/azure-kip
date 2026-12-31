from fastapi import APIRouter
from sqlalchemy import literal, select, union_all

from app.database import SessionDep
from app.models import Branch, Company, Employment
from app.schemas import MeOut, WorkplaceOut
from app.security import CurrentUser

router = APIRouter(tags=["me"])


@router.get("/me")
def read_me(user: CurrentUser, session: SessionDep) -> MeOut:
  columns = (
    Company.id.label("company_id"),
    Company.name.label("company_name"),
    Branch.id.label("branch_id"),
    Branch.name.label("branch_name"),
  )
  # An owner reaches every branch; an employee only the one they work in
  owned = (
    select(*columns, literal("owner").label("role"))
    .join(Branch, Branch.company_id == Company.id)
    .where(Company.owner_user_id == user.id)
  )
  employed = (
    select(*columns, literal("employee").label("role"))
    .join(Employment, Employment.company_id == Company.id)
    .join(Branch, Branch.id == Employment.branch_id)
    .where(Employment.user_id == user.id, Employment.status == "active")
  )
  rows = session.execute(
    union_all(owned, employed).order_by("company_name", "company_id", "role", "branch_id")
  ).mappings()
  workplaces = [WorkplaceOut.model_validate(dict(row)) for row in rows]
  return MeOut(
    email=user.email,
    display_name=user.display_name,
    must_change_password=user.must_change_password,
    workplaces=workplaces,
  )
