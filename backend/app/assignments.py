"""Which schedule or shifts each employee follows, and from which date."""

from collections import defaultdict
from collections.abc import Collection
from datetime import date

from sqlalchemy import delete, or_, select, update
from sqlalchemy.orm import Session

from app.errors import ApiError
from app.models import (
  Employment,
  EmploymentSchedule,
  EmploymentShift,
  Shift,
  WorkSchedule,
  WorkScheduleDay,
)
from app.schemas import AssignedDayOut, AssignmentIn, AssignmentOut
from app.work_plans import ONE_DAY


def check_belongs_to_company(session: Session, company_id: int, body: AssignmentIn) -> None:
  """Foreign keys cannot tell companies apart, so another company's ids must stop here."""
  if body.schedule_id is not None:
    owner = select(WorkSchedule.company_id).where(WorkSchedule.id == body.schedule_id)
    if session.scalar(owner) != company_id:
      raise ApiError(422, "invalid_input", "Unknown schedule.", {"schedule_id": "not_found"})
  shift_ids = {choice.shift_id for choice in body.shifts}
  known = session.scalars(
    select(Shift.id).where(Shift.id.in_(shift_ids), Shift.company_id == company_id)
  )
  if shift_ids - set(known):
    raise ApiError(422, "invalid_input", "Unknown shift.", {"shifts": "not_found"})


def assign(session: Session, employment: Employment, body: AssignmentIn, start: date) -> None:
  """Replaces everything from `start` on. Earlier dates keep the hours they had."""
  for table in (EmploymentSchedule, EmploymentShift):
    mine = table.employment_id == employment.id
    session.execute(delete(table).where(mine, table.effective_from >= start))
    session.execute(
      update(table)
      .where(mine, or_(table.effective_to.is_(None), table.effective_to >= start))
      .values(effective_to=start - ONE_DAY)
    )
  employment.employment_type = body.employment_type
  if body.schedule_id is not None:
    session.add(
      EmploymentSchedule(
        employment_id=employment.id, schedule_id=body.schedule_id, effective_from=start
      )
    )
  session.add_all(
    EmploymentShift(
      employment_id=employment.id,
      shift_id=choice.shift_id,
      weekday=choice.weekday,
      effective_from=start,
    )
    for choice in body.shifts
  )


def current_type(employment: Employment, assignments: list[AssignmentOut]) -> str:
  """The type stored on the employee is the newest choice, which may only start later."""
  if not assignments:
    return employment.employment_type
  return "part_time" if assignments[0].schedule_id is None else "full_time"


def load_assignments(
  session: Session, employment_ids: Collection[int], today: date
) -> dict[int, list[AssignmentOut]]:
  """Per employee, oldest first: the assignment in use today and the ones planned after it."""
  found: defaultdict[int, dict[date, AssignmentOut]] = defaultdict(dict)

  def add(
    row: EmploymentSchedule | EmploymentShift, schedule_id: int | None, day: AssignedDayOut
  ) -> None:
    # The shifts of one week are always saved together, so they share the first date
    assignment = found[row.employment_id].setdefault(
      row.effective_from,
      AssignmentOut(
        effective_from=row.effective_from,
        effective_to=row.effective_to,
        schedule_id=schedule_id,
        days=[],
      ),
    )
    assignment.days.append(day)

  schedules = session.execute(
    select(EmploymentSchedule, WorkSchedule.name, WorkScheduleDay)
    .join(WorkSchedule, WorkSchedule.id == EmploymentSchedule.schedule_id)
    .join(WorkScheduleDay, WorkScheduleDay.schedule_id == WorkSchedule.id)
    .where(
      EmploymentSchedule.employment_id.in_(employment_ids),
      or_(EmploymentSchedule.effective_to.is_(None), EmploymentSchedule.effective_to >= today),
    )
    .order_by(WorkScheduleDay.weekday)
  )
  for row, name, day in schedules:
    add(
      row,
      row.schedule_id,
      AssignedDayOut(
        weekday=day.weekday,
        shift_id=None,
        name=name,
        start_time=day.start_time,
        end_time=day.end_time,
      ),
    )

  shifts = session.execute(
    select(EmploymentShift, Shift)
    .join(Shift, Shift.id == EmploymentShift.shift_id)
    .where(
      EmploymentShift.employment_id.in_(employment_ids),
      or_(EmploymentShift.effective_to.is_(None), EmploymentShift.effective_to >= today),
    )
    .order_by(EmploymentShift.weekday)
  )
  for row, shift in shifts:
    add(
      row,
      None,
      AssignedDayOut(
        weekday=row.weekday,
        shift_id=shift.id,
        name=shift.name,
        start_time=shift.start_time,
        end_time=shift.end_time,
      ),
    )
  return {
    employment_id: [by_date[on] for on in sorted(by_date)]
    for employment_id, by_date in found.items()
  }
