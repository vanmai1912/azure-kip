from datetime import date, datetime, time
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Query
from sqlalchemy import and_, or_, select

from app.access import OwnedCompany
from app.clock import NowDep
from app.database import SessionDep
from app.errors import ApiError
from app.models import AttendanceDay, Branch, Employment, JobTitle
from app.schemas import BoardOut, BoardRowOut
from app.work_days import describe_day, saved_plan
from app.work_plans import load_plans

router = APIRouter(prefix="/companies/{company_id}/attendance", tags=["attendance"])

BoardDate = Annotated[date | None, Query(ge=date(2000, 1, 1), le=date(2100, 1, 1))]


@router.get("/board")
def read_board(
  company: OwnedCompany,
  session: SessionDep,
  now: NowDep,
  branch_id: int,
  work_date: Annotated[BoardDate, Query(alias="date")] = None,
) -> BoardOut:
  branch = session.scalar(
    select(Branch).where(Branch.id == branch_id, Branch.company_id == company.id)
  )
  if branch is None:
    raise ApiError(404, "not_found", "This branch does not exist.")

  tz = ZoneInfo(company.timezone)
  on = work_date or now.astimezone(tz).date()
  # A saved day keeps the branch it happened in, even after the person moved to another one
  people = session.execute(
    select(Employment, JobTitle.name, AttendanceDay)
    .outerjoin(JobTitle, JobTitle.id == Employment.job_title_id)
    .outerjoin(
      AttendanceDay,
      and_(AttendanceDay.employment_id == Employment.id, AttendanceDay.work_date == on),
    )
    .where(
      Employment.company_id == company.id,
      or_(
        AttendanceDay.branch_id == branch_id,
        and_(
          AttendanceDay.id.is_(None),
          Employment.branch_id == branch_id,
          Employment.started_on <= on,
          or_(Employment.ended_on.is_(None), Employment.ended_on >= on),
        ),
      ),
    )
    .order_by(Employment.full_name, Employment.id)
  ).all()
  plans = load_plans(session, [employment.id for employment, _, _ in people], on, on, tz)

  rows = [
    BoardRowOut(
      employment_id=employment.id,
      full_name=employment.full_name,
      job_title=job_title,
      phone=employment.phone,
      day=describe_day(saved_plan(row) if row else plans.get((employment.id, on)), row, now),
    )
    for employment, job_title, row in people
  ]
  return BoardOut(
    now=now,
    timezone=company.timezone,
    work_date=on,
    day_start_at=datetime.combine(on, time.min, tz),
    rows=rows,
  )
