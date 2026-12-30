"""Rules for one working day: which day a button press belongs to, and what it counts for."""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AttendanceDay, Employment
from app.schemas import DayOut
from app.work_plans import ONE_DAY, Plan, load_plans

# An open day still accepts a check-out this long after the shift ends. Later than that,
# the person forgot to check out and the next press starts a new day.
CHECK_OUT_GRACE = timedelta(hours=6)
# Assumed length when someone checks in without a shift
UNPLANNED_LENGTH = timedelta(hours=8)
# "Around" a shift: early enough to check in for it, or just after leaving it
NEARBY = timedelta(hours=2)


def to_minute(moment: datetime) -> datetime:
  # Count with the same HH:MM people see on screen
  return moment.replace(second=0, microsecond=0)


def minutes_between(start: datetime, end: datetime) -> int:
  return max(end - start, timedelta(0)) // timedelta(minutes=1)


def late_minutes(plan: Plan, check_in_at: datetime) -> int:
  return minutes_between(plan.start_at, min(to_minute(check_in_at), plan.end_at))


def early_minutes(plan: Plan, check_out_at: datetime) -> int:
  return minutes_between(max(to_minute(check_out_at), plan.start_at), plan.end_at)


def worked_minutes(plan: Plan, check_in_at: datetime, until: datetime) -> int:
  """Only time inside the plan counts, without the break. The rest needs approved overtime."""
  start = max(to_minute(check_in_at), plan.start_at)
  end = min(to_minute(until), plan.end_at)
  worked = minutes_between(start, end)
  if plan.break_start_at and plan.break_end_at:
    worked -= minutes_between(max(start, plan.break_start_at), min(end, plan.break_end_at))
  return worked


def saved_plan(row: AttendanceDay) -> Plan | None:
  if row.planned_start_at is None or row.planned_end_at is None:
    return None
  return Plan(row.planned_start_at, row.planned_end_at, row.break_start_at, row.break_end_at)


def is_working(row: AttendanceDay, now: datetime) -> bool:
  if row.check_in_at is None or row.check_out_at is not None:
    return False
  expected_end = row.planned_end_at or row.check_in_at + UNPLANNED_LENGTH
  return now < max(expected_end, row.check_in_at) + CHECK_OUT_GRACE


def find_work_date(
  session: Session, employment: Employment, now: datetime, tz: ZoneInfo
) -> tuple[date, Plan | None, AttendanceDay | None]:
  """The working day the person is in right now. It is not always today's date:
  night shifts end the next morning, and people arrive before a shift that starts at midnight."""
  today = now.astimezone(tz).date()
  yesterday, tomorrow = today - ONE_DAY, today + ONE_DAY
  plans = load_plans(session, [employment.id], yesterday, tomorrow, tz)
  saved = session.scalars(
    select(AttendanceDay).where(
      AttendanceDay.employment_id == employment.id,
      AttendanceDay.work_date.between(yesterday, tomorrow),
    )
  )
  rows = {row.work_date: row for row in saved}

  def chosen(on: date) -> tuple[date, Plan | None, AttendanceDay | None]:
    row = rows.get(on)
    return on, saved_plan(row) if row else plans.get((employment.id, on)), row

  def is_unfinished(on: date) -> bool:
    if row := rows.get(on):
      return is_working(row, now)
    plan = plans.get((employment.id, on))
    return plan is not None and now < plan.end_at

  if tomorrow in rows:
    return chosen(tomorrow)
  if is_unfinished(yesterday):
    return chosen(yesterday)
  # Right after a night shift, show its result instead of offering the next check-in
  previous = rows.get(yesterday)
  if previous and previous.check_out_at and today not in rows:
    left_today = previous.check_out_at.astimezone(tz).date() == today
    if left_today and now - previous.check_out_at < NEARBY:
      return chosen(yesterday)
  next_plan = plans.get((employment.id, tomorrow))
  if next_plan and next_plan.start_at - now <= NEARBY and not is_unfinished(today):
    return chosen(tomorrow)
  return chosen(today)


def describe_day(plan: Plan | None, row: AttendanceDay | None, now: datetime) -> DayOut:
  working = row is not None and is_working(row, now)
  worked = row.worked_minutes if row else 0
  if row and row.check_in_at and working and plan:
    worked = worked_minutes(plan, row.check_in_at, now)
  return DayOut(
    planned_start_at=plan.start_at if plan else None,
    planned_end_at=plan.end_at if plan else None,
    required_minutes=plan.required_minutes if plan else 0,
    check_in_at=row.check_in_at if row else None,
    check_out_at=row.check_out_at if row else None,
    is_working=working,
    worked_minutes=worked,
    late_minutes=row.late_minutes if row else 0,
    early_minutes=row.early_minutes if row else 0,
  )
