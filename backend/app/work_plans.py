"""Turns weekly schedules and shifts into the planned times of real dates."""

from collections.abc import Collection
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import ColumnElement, or_, select
from sqlalchemy.orm import Session

from app.models import EmploymentSchedule, EmploymentShift, Shift, WorkScheduleDay

ONE_DAY = timedelta(days=1)


@dataclass(frozen=True)
class Plan:
  start_at: datetime
  end_at: datetime
  break_start_at: datetime | None = None
  break_end_at: datetime | None = None

  @property
  def required_minutes(self) -> int:
    length = self.end_at - self.start_at
    if self.break_start_at and self.break_end_at:
      length -= self.break_end_at - self.break_start_at
    return length // timedelta(minutes=1)


Plans = dict[tuple[int, date], Plan]


def dates_between(first: date, last: date) -> list[date]:
  return [first + timedelta(days=offset) for offset in range((last - first).days + 1)]


def schedule_plan(day: WorkScheduleDay, on: date, tz: ZoneInfo) -> Plan:
  def at(value: time) -> datetime:
    return datetime.combine(on, value, tz)

  return Plan(
    at(day.start_time),
    at(day.end_time),
    at(day.break_start) if day.break_start else None,
    at(day.break_end) if day.break_end else None,
  )


def shift_plan(shift: Shift, on: date, tz: ZoneInfo) -> Plan:
  start_at = datetime.combine(on, shift.start_time, tz)
  ends_on = on if shift.end_time > shift.start_time else on + ONE_DAY
  end_at = datetime.combine(ends_on, shift.end_time, tz)
  break_length = timedelta(minutes=shift.break_minutes)
  if not break_length or break_length >= end_at - start_at:
    return Plan(start_at, end_at)
  # A shift only says how long the break is. Placing it in the middle means someone
  # who leaves early does not lose minutes for a break they never took.
  break_start_at = start_at + (end_at - start_at - break_length) / 2
  return Plan(start_at, end_at, break_start_at, break_start_at + break_length)


def load_plans(
  session: Session, employment_ids: Collection[int], first: date, last: date, tz: ZoneInfo
) -> Plans:
  """Planned times per (employment, date). A missing key is a day off."""

  def overlaps(table: type[EmploymentSchedule] | type[EmploymentShift]) -> ColumnElement[bool]:
    return (
      table.employment_id.in_(employment_ids)
      & (table.effective_from <= last)
      & or_(table.effective_to.is_(None), table.effective_to >= first)
    )

  def is_active(assignment: EmploymentSchedule | EmploymentShift, on: date) -> bool:
    ends = assignment.effective_to
    return assignment.effective_from <= on and (ends is None or on <= ends)

  dates = dates_between(first, last)
  plans: Plans = {}
  schedules = session.execute(
    select(EmploymentSchedule, WorkScheduleDay)
    .join(WorkScheduleDay, WorkScheduleDay.schedule_id == EmploymentSchedule.schedule_id)
    .where(overlaps(EmploymentSchedule))
  )
  for assignment, day in schedules:
    for on in dates:
      if on.isoweekday() == day.weekday and is_active(assignment, on):
        plans[assignment.employment_id, on] = schedule_plan(day, on, tz)

  shifts = session.execute(
    select(EmploymentShift, Shift)
    .join(Shift, Shift.id == EmploymentShift.shift_id)
    .where(overlaps(EmploymentShift))
  )
  for assignment, shift in shifts:
    for on in dates:
      if on.isoweekday() == assignment.weekday and is_active(assignment, on):
        plans[assignment.employment_id, on] = shift_plan(shift, on, tz)
  return plans
