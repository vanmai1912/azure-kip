"""Who may use the APIs below /companies/{company_id}."""

from typing import Annotated

from fastapi import Depends
from sqlalchemy import select

from app.database import SessionDep
from app.errors import ApiError
from app.models import Company, Employment
from app.security import CurrentUser


def forbidden() -> ApiError:
  # The same answer for a missing company, so ids cannot be probed
  return ApiError(403, "forbidden", "You cannot use this company.")


def get_owned_company(company_id: int, user: CurrentUser, session: SessionDep) -> Company:
  company = session.scalar(
    select(Company).where(Company.id == company_id, Company.owner_user_id == user.id)
  )
  if company is None:
    raise forbidden()
  return company


def get_own_employment(company_id: int, user: CurrentUser, session: SessionDep) -> Employment:
  employment = session.scalar(
    select(Employment).where(
      Employment.company_id == company_id,
      Employment.user_id == user.id,
      Employment.status == "active",
    )
  )
  if employment is None:
    raise forbidden()
  return employment


OwnedCompany = Annotated[Company, Depends(get_owned_company)]
OwnEmployment = Annotated[Employment, Depends(get_own_employment)]
