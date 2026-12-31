"""What a company sets up once and then picks from: job titles, weekly schedules and shifts."""

from collections import defaultdict

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.access import OwnedCompany
from app.database import SessionDep
from app.errors import ApiError
from app.models import JobTitle, Shift, WorkSchedule, WorkScheduleDay
from app.schemas import (
  JobTitleIn,
  JobTitleOut,
  ShiftIn,
  ShiftOut,
  WorkScheduleDayOut,
  WorkScheduleIn,
  WorkScheduleOut,
)

router = APIRouter(prefix="/companies/{company_id}", tags=["company setup"])


def add_named(session: Session, item: JobTitle | WorkSchedule | Shift) -> None:
  session.add(item)
  try:
    session.flush()
  except IntegrityError:
    # Only the name is unique, and the index decides when two requests arrive at once
    raise ApiError(
      409, "name_taken", "This name is already used.", {"name": "name_taken"}
    ) from None


@router.get("/job-titles")
def list_job_titles(company: OwnedCompany, session: SessionDep) -> list[JobTitleOut]:
  titles = session.scalars(
    select(JobTitle).where(JobTitle.company_id == company.id).order_by(JobTitle.name)
  )
  return [JobTitleOut(id=title.id, name=title.name) for title in titles]


@router.post("/job-titles", status_code=201)
def add_job_title(body: JobTitleIn, company: OwnedCompany, session: SessionDep) -> JobTitleOut:
  title = JobTitle(company_id=company.id, name=body.name)
  add_named(session, title)
  result = JobTitleOut(id=title.id, name=title.name)
  session.commit()
  return result


@router.get("/work-schedules")
def list_work_schedules(company: OwnedCompany, session: SessionDep) -> list[WorkScheduleOut]:
  rows = session.execute(
    select(WorkSchedule, WorkScheduleDay)
    .join(WorkScheduleDay, WorkScheduleDay.schedule_id == WorkSchedule.id)
    .where(WorkSchedule.company_id == company.id)
    .order_by(WorkSchedule.name, WorkScheduleDay.weekday)
  )
  schedules: dict[int, WorkSchedule] = {}
  days: defaultdict[int, list[WorkScheduleDayOut]] = defaultdict(list)
  for schedule, day in rows:
    schedules[schedule.id] = schedule
    days[schedule.id].append(
      WorkScheduleDayOut(weekday=day.weekday, start_time=day.start_time, end_time=day.end_time)
    )
  return [
    WorkScheduleOut(id=schedule.id, name=schedule.name, days=days[schedule.id])
    for schedule in schedules.values()
  ]


@router.post("/work-schedules", status_code=201)
def add_work_schedule(
  body: WorkScheduleIn, company: OwnedCompany, session: SessionDep
) -> WorkScheduleOut:
  schedule = WorkSchedule(company_id=company.id, name=body.name)
  add_named(session, schedule)
  session.add_all(WorkScheduleDay(schedule_id=schedule.id, **day.model_dump()) for day in body.days)
  result = WorkScheduleOut(
    id=schedule.id,
    name=schedule.name,
    days=[
      WorkScheduleDayOut(weekday=day.weekday, start_time=day.start_time, end_time=day.end_time)
      for day in sorted(body.days, key=lambda day: day.weekday)
    ],
  )
  session.commit()
  return result


def describe_shift(shift: Shift) -> ShiftOut:
  return ShiftOut(
    id=shift.id,
    name=shift.name,
    start_time=shift.start_time,
    end_time=shift.end_time,
    break_minutes=shift.break_minutes,
  )


@router.get("/shifts")
def list_shifts(company: OwnedCompany, session: SessionDep) -> list[ShiftOut]:
  shifts = session.scalars(
    select(Shift).where(Shift.company_id == company.id).order_by(Shift.start_time, Shift.name)
  )
  return [describe_shift(shift) for shift in shifts]


@router.post("/shifts", status_code=201)
def add_shift(body: ShiftIn, company: OwnedCompany, session: SessionDep) -> ShiftOut:
  shift = Shift(company_id=company.id, **body.model_dump())
  add_named(session, shift)
  result = describe_shift(shift)
  session.commit()
  return result
