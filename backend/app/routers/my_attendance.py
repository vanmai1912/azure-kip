from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.access import OwnEmployment
from app.clock import NowDep
from app.database import SessionDep
from app.errors import ApiError
from app.models import AttendanceDay, AttendanceEvent, Company, Employment
from app.schemas import DayOut, MyTodayOut, TotalsOut
from app.work_days import (
  describe_day,
  early_minutes,
  find_work_date,
  late_minutes,
  saved_plan,
  worked_minutes,
)
from app.work_plans import dates_between, load_plans

router = APIRouter(prefix="/companies/{company_id}/me", tags=["my attendance"])


def company_timezone(session: Session, employment: Employment) -> ZoneInfo:
  return ZoneInfo(session.get_one(Company, employment.company_id).timezone)


def add_up(days: dict[date, DayOut], first: date, last: date) -> TotalsOut:
  inside = [days[on] for on in dates_between(first, last)]
  return TotalsOut(
    worked_minutes=sum(day.worked_minutes for day in inside),
    required_minutes=sum(day.required_minutes for day in inside),
  )


def my_today(session: Session, employment: Employment, now: datetime, tz: ZoneInfo) -> MyTodayOut:
  on, plan, row = find_work_date(session, employment, now, tz)
  monday = on - timedelta(days=on.weekday())
  sunday = monday + timedelta(days=6)
  month_start = on.replace(day=1)
  month_end = (month_start + timedelta(days=31)).replace(day=1) - timedelta(days=1)
  first, last = min(monday, month_start), max(sunday, month_end)

  plans = load_plans(session, [employment.id], first, last, tz)
  saved = session.scalars(
    select(AttendanceDay).where(
      AttendanceDay.employment_id == employment.id, AttendanceDay.work_date.between(first, last)
    )
  )
  rows = {day.work_date: day for day in saved}
  days = {
    each: describe_day(
      saved_plan(rows[each]) if each in rows else plans.get((employment.id, each)),
      rows.get(each),
      now,
    )
    for each in dates_between(first, last)
  }
  return MyTodayOut(
    now=now,
    timezone=tz.key,
    work_date=on,
    day_start_at=datetime.combine(on, time.min, tz),
    day=describe_day(plan, row, now),
    week=add_up(days, monday, sunday),
    month=add_up(days, month_start, month_end),
  )


@router.get("/today")
def read_my_today(employment: OwnEmployment, session: SessionDep, now: NowDep) -> MyTodayOut:
  return my_today(session, employment, now, company_timezone(session, employment))


@router.post("/check-in")
def check_in(employment: OwnEmployment, session: SessionDep, now: NowDep) -> MyTodayOut:
  # Two presses at once wait for each other here, so only the first one counts
  session.refresh(employment, with_for_update=True)
  tz = company_timezone(session, employment)
  on, plan, row = find_work_date(session, employment, now, tz)
  if row:
    raise ApiError(409, "already_checked_in", "This working day already has a check-in.")

  session.add(
    AttendanceDay(
      employment_id=employment.id,
      branch_id=employment.branch_id,
      work_date=on,
      planned_start_at=plan.start_at if plan else None,
      planned_end_at=plan.end_at if plan else None,
      break_start_at=plan.break_start_at if plan else None,
      break_end_at=plan.break_end_at if plan else None,
      required_minutes=plan.required_minutes if plan else 0,
      check_in_at=now,
      late_minutes=late_minutes(plan, now) if plan else 0,
    )
  )
  session.add(AttendanceEvent(employment_id=employment.id, kind="check_in", occurred_at=now))
  session.commit()
  return my_today(session, employment, now, tz)


@router.post("/check-out")
def check_out(employment: OwnEmployment, session: SessionDep, now: NowDep) -> MyTodayOut:
  session.refresh(employment, with_for_update=True)
  tz = company_timezone(session, employment)
  _, plan, row = find_work_date(session, employment, now, tz)
  if row is None or row.check_in_at is None:
    raise ApiError(409, "not_checked_in", "Check in first.")
  if row.check_out_at:
    raise ApiError(409, "already_checked_out", "This working day already has a check-out.")

  row.check_out_at = now
  if plan:
    row.worked_minutes = worked_minutes(plan, row.check_in_at, now)
    row.early_minutes = early_minutes(plan, now)
  session.add(AttendanceEvent(employment_id=employment.id, kind="check_out", occurred_at=now))
  session.commit()
  return my_today(session, employment, now, tz)
