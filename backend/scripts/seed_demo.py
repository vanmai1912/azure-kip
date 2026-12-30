"""Fill the local database with a demo company, so the screens have something to show.

Run it again at any time to start over; it only replaces the demo company:

  docker compose exec api python -m scripts.seed_demo

Sign in as DEMO_OWNER or DEMO_EMPLOYEE with DEMO_PASSWORD.
"""

import sys
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import engine
from app.models import (
  AttendanceDay,
  AttendanceEvent,
  Branch,
  Company,
  Employment,
  EmploymentSchedule,
  EmploymentShift,
  JobTitle,
  Shift,
  User,
  WorkSchedule,
  WorkScheduleDay,
)
from app.security import password_hasher
from app.work_days import early_minutes, late_minutes, worked_minutes
from app.work_plans import ONE_DAY, load_plans

DEMO_OWNER = "demo-chu@example.com"
DEMO_EMPLOYEE = "demo-nhanvien@example.com"
DEMO_PASSWORD = "kip-demo-local"

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
HISTORY = timedelta(days=30)
OFFICE = "Giờ hành chính"

# Name, job title, schedule or shift, minutes between the plan and the real check-in / check-out.
# None = did not come today.
PEOPLE = [
  ("Trần Quốc Bảo", "Pha chế", OFFICE, (24, 2)),
  ("Võ Ngọc Lan", "Quản lý cửa hàng", OFFICE, (-3, 5)),
  ("Đặng Văn Khôi", "Bếp", OFFICE, None),
  ("Lê Minh Châu", "Phục vụ", "Ca sáng", (-5, 3)),
  ("Phạm Gia Huy", "Phục vụ", "Ca sáng", (0, -45)),
  ("Bùi Thanh Tâm", "Phục vụ", "Ca chiều", (-6, 2)),
  ("Hoàng Anh Thư", "Phục vụ", "Ca chiều", None),
  ("Ngô Khánh Vy", "Thu ngân", "Ca tối", (-2, 1)),
  ("Đỗ Nhật Nam", "Giao hàng", None, None),
]


def next_half_hour(now: datetime) -> time:
  minutes = 30 - now.minute % 30
  return (now + timedelta(minutes=minutes)).time().replace(second=0, microsecond=0)


def remove_demo(session: Session) -> None:
  owner_id = session.scalar(select(User.id).where(User.email == DEMO_OWNER))
  if owner_id is None:
    return
  company_ids = select(Company.id).where(Company.owner_user_id == owner_id)
  staff_ids = session.scalars(
    select(Employment.user_id).where(Employment.company_id.in_(company_ids))
  ).all()
  # Employees first: their working days still point at the branches
  session.execute(delete(Employment).where(Employment.company_id.in_(company_ids)))
  session.execute(delete(Company).where(Company.owner_user_id == owner_id))
  session.execute(delete(User).where(User.id.in_([owner_id, *staff_ids])))


def add_user(session: Session, email: str, name: str, password_hash: str) -> int:
  user = User(email=email, password_hash=password_hash, display_name=name)
  session.add(user)
  session.flush()
  return user.id


def add_work(
  session: Session,
  employment: Employment,
  offsets: tuple[int, int],
  first: date,
  last: date,
  now: datetime,
) -> None:
  plans = load_plans(session, [employment.id], first, last, TZ)
  for (_, on), plan in plans.items():
    check_in_at = plan.start_at + timedelta(minutes=offsets[0])
    check_out_at = plan.end_at + timedelta(minutes=offsets[1])
    if check_in_at > now:
      continue
    has_left = check_out_at <= now
    session.add(
      AttendanceDay(
        employment_id=employment.id,
        branch_id=employment.branch_id,
        work_date=on,
        planned_start_at=plan.start_at,
        planned_end_at=plan.end_at,
        break_start_at=plan.break_start_at,
        break_end_at=plan.break_end_at,
        required_minutes=plan.required_minutes,
        check_in_at=check_in_at,
        check_out_at=check_out_at if has_left else None,
        late_minutes=late_minutes(plan, check_in_at),
        worked_minutes=worked_minutes(plan, check_in_at, check_out_at) if has_left else 0,
        early_minutes=early_minutes(plan, check_out_at) if has_left else 0,
      )
    )
    presses = [("check_in", check_in_at), ("check_out", check_out_at)]
    for kind, occurred_at in presses[: 2 if has_left else 1]:
      session.add(AttendanceEvent(employment_id=employment.id, kind=kind, occurred_at=occurred_at))


def seed(session: Session, now: datetime) -> None:
  today = now.date()
  start = today - HISTORY
  password_hash = password_hasher.hash(DEMO_PASSWORD)
  company = Company(
    owner_user_id=add_user(session, DEMO_OWNER, "Trịnh Hải Yến", password_hash),
    name="Cà phê Sương Mai",
    company_type="food",
    size_range="10_to_50",
    representative_name="Trịnh Hải Yến",
    representative_email=DEMO_OWNER,
  )
  session.add(company)
  session.flush()

  branch = Branch(company_id=company.id, name="Lê Lợi")
  # Left without employees on purpose, to see the empty screen
  session.add_all([branch, Branch(company_id=company.id, name="Hai Bà Trưng")])
  titles = {
    name: JobTitle(company_id=company.id, name=name)
    for name in sorted({job for _, job, _, _ in PEOPLE})
  }
  office = WorkSchedule(company_id=company.id, name=OFFICE, is_default=True)
  my_start = next_half_hour(now)
  my_end = (datetime.combine(today, my_start) + timedelta(hours=8)).time()
  shifts = {
    name: Shift(
      company_id=company.id, name=name, start_time=begin, end_time=end, break_minutes=pause
    )
    for name, begin, end, pause in [
      ("Ca sáng", time(6), time(12), 0),
      ("Ca chiều", time(14), time(22), 30),
      ("Ca tối", time(17), time(22), 0),
      # Starts soon after seeding, so there is always a shift to check in for
      ("Ca thử", my_start, my_end, 30),
    ]
  }
  session.add_all([*titles.values(), office, *shifts.values()])
  session.flush()
  for weekday in range(1, 8):
    session.add(
      WorkScheduleDay(
        schedule_id=office.id,
        weekday=weekday,
        start_time=time(8),
        end_time=time(17),
        break_start=time(12),
        break_end=time(13),
      )
    )

  everyone = [("Nguyễn Thu Hà", "Thu ngân", "Ca thử", (-4, 3)), *PEOPLE]
  for number, (name, job, plan_name, offsets) in enumerate(everyone):
    is_me = number == 0
    email = DEMO_EMPLOYEE if is_me else f"demo-nv{number}@example.com"
    employment = Employment(
      company_id=company.id,
      user_id=add_user(session, email, name, password_hash),
      branch_id=branch.id,
      job_title_id=titles[job].id,
      full_name=name,
      employment_type="full_time" if plan_name == OFFICE else "part_time",
      started_on=start,
    )
    session.add(employment)
    session.flush()
    if plan_name == OFFICE:
      session.add(
        EmploymentSchedule(employment_id=employment.id, schedule_id=office.id, effective_from=start)
      )
    elif plan_name:
      for weekday in range(1, 8):
        session.add(
          EmploymentShift(
            employment_id=employment.id,
            shift_id=shifts[plan_name].id,
            weekday=weekday,
            effective_from=start,
          )
        )
    session.flush()
    # The person you sign in as has not pressed anything today
    last = today if offsets and not is_me else today - ONE_DAY
    add_work(session, employment, offsets or (0, 0), start, last, now)


def main() -> None:
  if settings.cookie_secure:
    sys.exit("COOKIE_SECURE is on, so this looks like production. Nothing was changed.")
  with Session(engine) as session:
    remove_demo(session)
    seed(session, datetime.now(UTC).astimezone(TZ))
    session.commit()
  print(f"Done. Sign in as {DEMO_OWNER} (owner) or {DEMO_EMPLOYEE} (employee).")
  print("The password is DEMO_PASSWORD in scripts/seed_demo.py.")


if __name__ == "__main__":
  main()
