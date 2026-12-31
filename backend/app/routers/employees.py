from datetime import date, datetime
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.access import OwnedCompany
from app.assignments import assign, check_belongs_to_company, current_type, load_assignments
from app.clock import NowDep
from app.database import SessionDep
from app.errors import ApiError
from app.models import Branch, Company, Employment, JobTitle, User
from app.schemas import (
  AssignmentChangeIn,
  EmployeeIn,
  EmployeeListOut,
  EmployeeOut,
  EmployeeRowOut,
  NewEmployeeIn,
  NewEmployeeOut,
  TemporaryPasswordOut,
)
from app.security import new_temporary_password, password_hasher

router = APIRouter(prefix="/companies/{company_id}/employees", tags=["employees"])


def get_employment(employment_id: int, company: OwnedCompany, session: SessionDep) -> Employment:
  employment = session.scalar(
    select(Employment).where(
      Employment.id == employment_id,
      Employment.company_id == company.id,
      Employment.status == "active",
    )
  )
  if employment is None:
    raise ApiError(404, "not_found", "This employee does not exist.")
  return employment


CompanyEmployment = Annotated[Employment, Depends(get_employment)]


def company_today(company: Company, now: datetime) -> date:
  return now.astimezone(ZoneInfo(company.timezone)).date()


def is_on_probation(employment: Employment, today: date) -> bool:
  return employment.probation_ends_on is not None and employment.probation_ends_on >= today


def check_branch_and_title(session: Session, company_id: int, body: EmployeeIn) -> None:
  """Foreign keys cannot tell companies apart, so another company's ids must stop here."""
  if session.scalar(select(Branch.company_id).where(Branch.id == body.branch_id)) != company_id:
    raise ApiError(422, "invalid_input", "Unknown branch.", {"branch_id": "not_found"})
  if body.job_title_id is not None:
    owner = select(JobTitle.company_id).where(JobTitle.id == body.job_title_id)
    if session.scalar(owner) != company_id:
      raise ApiError(422, "invalid_input", "Unknown job title.", {"job_title_id": "not_found"})


def may_reset_password(session: Session, employment: Employment, user: User) -> bool:
  """Only while the account still has a temporary password and belongs to nobody else.
  Otherwise one company could take over a login the person also uses in another one."""
  if not user.must_change_password:
    return False
  jobs = session.scalar(
    select(func.count()).select_from(Employment).where(Employment.user_id == user.id)
  )
  owned = session.scalar(
    select(func.count()).select_from(Company).where(Company.owner_user_id == user.id)
  )
  return jobs == 1 and owned == 0


def describe(session: Session, employment: Employment, today: date) -> EmployeeOut:
  user = session.get_one(User, employment.user_id)
  title = session.get(JobTitle, employment.job_title_id) if employment.job_title_id else None
  assignments = load_assignments(session, [employment.id], today).get(employment.id, [])
  return EmployeeOut(
    id=employment.id,
    email=user.email,
    full_name=employment.full_name,
    phone=employment.phone,
    date_of_birth=employment.date_of_birth,
    gender=employment.gender,
    id_number=employment.id_number,
    address=employment.address,
    branch_id=employment.branch_id,
    job_title_id=employment.job_title_id,
    job_title=title.name if title else None,
    employment_type=current_type(employment, assignments),
    started_on=employment.started_on,
    probation_ends_on=employment.probation_ends_on,
    contract_ends_on=employment.contract_ends_on,
    salary=employment.salary,
    is_on_probation=is_on_probation(employment, today),
    assignments=assignments,
    today=today,
    can_reset_password=may_reset_password(session, employment, user),
  )


@router.get("")
def list_employees(
  company: OwnedCompany, session: SessionDep, now: NowDep, branch_id: int
) -> EmployeeListOut:
  today = company_today(company, now)
  people = session.execute(
    select(Employment, JobTitle.name)
    .outerjoin(JobTitle, JobTitle.id == Employment.job_title_id)
    .where(
      Employment.company_id == company.id,
      Employment.branch_id == branch_id,
      Employment.status == "active",
    )
    .order_by(Employment.full_name, Employment.id)
  ).all()
  assignments = load_assignments(session, [employment.id for employment, _ in people], today)

  def plan_names(employment: Employment) -> list[str]:
    nearest = assignments.get(employment.id, [])[:1]
    # A dict keeps the order and drops repeats
    return list(dict.fromkeys(day.name for item in nearest for day in item.days))

  return EmployeeListOut(
    items=[
      EmployeeRowOut(
        id=employment.id,
        full_name=employment.full_name,
        job_title=job_title,
        phone=employment.phone,
        employment_type=current_type(employment, assignments.get(employment.id, [])),
        started_on=employment.started_on,
        is_on_probation=is_on_probation(employment, today),
        plan_names=plan_names(employment),
      )
      for employment, job_title in people
    ]
  )


@router.post("", status_code=201)
def add_employee(
  body: NewEmployeeIn, company: OwnedCompany, session: SessionDep, now: NowDep
) -> NewEmployeeOut:
  check_branch_and_title(session, company.id, body)
  check_belongs_to_company(session, company.id, body.assignment)

  user = session.scalar(select(User).where(User.email == body.email))
  temporary_password = None
  if user is None:
    temporary_password = new_temporary_password()
    user = User(
      email=body.email,
      password_hash=password_hasher.hash(temporary_password),
      display_name=body.full_name,
      must_change_password=True,
    )
    session.add(user)
  employment = Employment(
    company_id=company.id,
    employment_type=body.assignment.employment_type,
    **body.model_dump(exclude={"email", "assignment"}),
  )
  try:
    session.flush()
    employment.user_id = user.id
    session.add(employment)
    session.flush()
  except IntegrityError:
    # The same person added twice, or an account created at this very moment
    raise ApiError(
      409, "already_employed", "This person already works here.", {"email": "already_employed"}
    ) from None

  # Starting earlier would mark every past day as absent
  assign(session, employment, body.assignment, max(body.started_on, company_today(company, now)))
  result = NewEmployeeOut(id=employment.id, email=user.email, temporary_password=temporary_password)
  session.commit()
  return result


@router.get("/{employment_id}")
def read_employee(
  employment: CompanyEmployment, company: OwnedCompany, session: SessionDep, now: NowDep
) -> EmployeeOut:
  return describe(session, employment, company_today(company, now))


@router.put("/{employment_id}")
def change_employee(
  body: EmployeeIn,
  employment: CompanyEmployment,
  company: OwnedCompany,
  session: SessionDep,
  now: NowDep,
) -> EmployeeOut:
  check_branch_and_title(session, company.id, body)
  for name, value in body.model_dump().items():
    setattr(employment, name, value)
  session.commit()
  return describe(session, employment, company_today(company, now))


@router.put("/{employment_id}/assignment")
def change_assignment(
  body: AssignmentChangeIn,
  employment: CompanyEmployment,
  company: OwnedCompany,
  session: SessionDep,
  now: NowDep,
) -> EmployeeOut:
  today = company_today(company, now)
  if body.effective_from < today:
    # Past days without a check-in are worked out from the schedule, so they would change
    raise ApiError(
      422, "invalid_input", "Choose today or later.", {"effective_from": "in_the_past"}
    )
  check_belongs_to_company(session, company.id, body)
  # Two changes at once wait for each other here
  session.refresh(employment, with_for_update=True)
  assign(session, employment, body, body.effective_from)
  session.commit()
  return describe(session, employment, today)


@router.post("/{employment_id}/temporary-password")
def reset_temporary_password(
  employment: CompanyEmployment, session: SessionDep
) -> TemporaryPasswordOut:
  user = session.get_one(User, employment.user_id, with_for_update=True)
  if not may_reset_password(session, employment, user):
    raise ApiError(409, "password_already_set", "This person already chose their own password.")
  temporary_password = new_temporary_password()
  user.password_hash = password_hasher.hash(temporary_password)
  session.commit()
  return TemporaryPasswordOut(temporary_password=temporary_password)
