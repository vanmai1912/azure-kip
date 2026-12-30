from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime, time
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import engine
from app.models import (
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
from app.security import create_access_token
from main import app

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
EVERY_DAY = range(1, 8)


def at(day, hour, minute=0, second=0, month=12):
  """December 2026: the 28th is a Monday, the 30th a Wednesday."""
  return datetime(2026, month, day, hour, minute, second, tzinfo=TZ)


class Workplace:
  """One company with an owner and helpers to add employees."""

  def __init__(self, session, email="owner@example.com"):
    self.session = session
    owner = User(email=email, password_hash="-", display_name="Chủ quán")
    session.add(owner)
    session.flush()
    company = Company(
      owner_user_id=owner.id,
      name="Sương Mai",
      representative_name="Chủ quán",
      representative_email=email,
    )
    session.add(company)
    session.flush()
    self.owner_id, self.company_id = owner.id, company.id
    self.branch_id = self.add_branch("Lê Lợi")

  def add_branch(self, name):
    branch = Branch(company_id=self.company_id, name=name)
    self.session.add(branch)
    self.session.commit()
    return branch.id

  def hire(self, name, **changes):
    user = User(email=f"{name}@example.com", password_hash="-", display_name=name)
    self.session.add(user)
    self.session.flush()
    values = {
      "company_id": self.company_id,
      "branch_id": self.branch_id,
      "full_name": name,
      "employment_type": "full_time",
      "started_on": date(2026, 1, 1),
    }
    employment = Employment(user_id=user.id, **(values | changes))
    self.session.add(employment)
    self.session.commit()
    return employment

  def give_office_hours(self, employment, effective_from=date(2026, 1, 1)):
    """Monday to Saturday, 08:00-17:00 with a break from 12:00 to 13:00."""
    schedule = WorkSchedule(company_id=self.company_id, name=f"Lịch {employment.id}")
    self.session.add(schedule)
    self.session.flush()
    for weekday in range(1, 7):
      self.session.add(
        WorkScheduleDay(
          schedule_id=schedule.id,
          weekday=weekday,
          start_time=time(8),
          end_time=time(17),
          break_start=time(12),
          break_end=time(13),
        )
      )
    self.session.add(
      EmploymentSchedule(
        employment_id=employment.id, schedule_id=schedule.id, effective_from=effective_from
      )
    )
    self.session.commit()

  def give_shift(self, employment, start, end, weekdays=EVERY_DAY, break_minutes=0):
    shift = Shift(
      company_id=self.company_id,
      name=f"Ca {employment.id} {start}",
      start_time=start,
      end_time=end,
      break_minutes=break_minutes,
    )
    self.session.add(shift)
    self.session.flush()
    for weekday in weekdays:
      self.session.add(
        EmploymentShift(
          employment_id=employment.id,
          shift_id=shift.id,
          weekday=weekday,
          effective_from=date(2026, 1, 1),
        )
      )
    self.session.commit()


@pytest.fixture
def session():
  with Session(engine, expire_on_commit=False) as session:
    yield session


@pytest.fixture
def place(session):
  return Workplace(session)


def call(client, method, user_id, path, **params):
  headers = {"Authorization": f"Bearer {create_access_token(user_id)}"}
  return client.request(method, f"/api/v1/companies/{path}", headers=headers, params=params)


def press(client, employment, action):
  return call(client, "POST", employment.user_id, f"{employment.company_id}/me/check-{action}")


def my_today(client, employment):
  response = call(client, "GET", employment.user_id, f"{employment.company_id}/me/today")
  assert response.status_code == 200
  return response.json()


def board(client, place, **params):
  params = {"branch_id": place.branch_id} | params
  response = call(client, "GET", place.owner_id, f"{place.company_id}/attendance/board", **params)
  assert response.status_code == 200
  return response.json()


def work(client, clock, employment, check_in_at, check_out_at):
  clock.now = check_in_at
  assert press(client, employment, "in").status_code == 200
  clock.now = check_out_at
  response = press(client, employment, "out")
  assert response.status_code == 200
  return response.json()["day"]


# ---------------------------------------------------------------- counting


@pytest.mark.parametrize(
  ("check_in_at", "check_out_at", "worked", "late", "early"),
  [
    (at(30, 7, 55), at(30, 17, 5), 480, 0, 0),
    (at(30, 8, 15), at(30, 18, 30), 465, 15, 0),  # the example in the design document
    (at(30, 8, 0, 59), at(30, 17, 0, 1), 480, 0, 0),  # seconds never cost a minute
    (at(30, 8), at(30, 16, 15), 435, 0, 45),
    (at(30, 8), at(30, 11), 180, 0, 360),  # left before the break: nothing to subtract
    (at(30, 8), at(30, 12, 30), 240, 0, 270),  # left in the middle of the break
    (at(30, 13), at(30, 17), 240, 300, 0),
    (at(30, 6), at(30, 7), 0, 0, 540),  # left before the shift began
    (at(30, 18), at(30, 19), 0, 540, 0),  # came after it ended
  ],
)
def test_minutes_of_a_day(client, clock, place, check_in_at, check_out_at, worked, late, early):
  ha = place.hire("ha")
  place.give_office_hours(ha)

  day = work(client, clock, ha, check_in_at, check_out_at)

  assert (day["worked_minutes"], day["late_minutes"], day["early_minutes"]) == (worked, late, early)
  assert day["required_minutes"] == 480
  assert day["is_working"] is False


def test_shift_break_counts_only_when_reached(client, clock, place):
  short, full = place.hire("short"), place.hire("full")
  for employment in (short, full):
    place.give_shift(employment, time(14), time(22), break_minutes=30)

  assert work(client, clock, short, at(30, 14), at(30, 17))["worked_minutes"] == 180
  day = work(client, clock, full, at(30, 14), at(30, 22))
  assert (day["worked_minutes"], day["required_minutes"]) == (450, 450)


def test_working_without_a_shift_is_recorded_but_not_counted(client, clock, place):
  ha = place.hire("ha")

  day = work(client, clock, ha, at(30, 8), at(30, 12))

  assert datetime.fromisoformat(day["check_out_at"]) == at(30, 12)
  assert (day["planned_start_at"], day["worked_minutes"], day["required_minutes"]) == (None, 0, 0)


def test_minutes_grow_while_working(client, clock, place):
  ha = place.hire("ha")
  place.give_office_hours(ha)
  clock.now = at(30, 8)
  press(client, ha, "in")

  clock.now = at(30, 14, 20)

  day = my_today(client, ha)["day"]
  assert day["is_working"] is True
  assert day["worked_minutes"] == 320


def test_week_and_month_totals(client, clock, place):
  ha = place.hire("ha")
  place.give_office_hours(ha, effective_from=date(2026, 12, 21))
  work(client, clock, ha, at(26, 8), at(26, 17))
  work(client, clock, ha, at(28, 8), at(28, 17))
  work(client, clock, ha, at(29, 9), at(29, 17))
  clock.now = at(30, 8)
  press(client, ha, "in")
  clock.now = at(30, 10)

  today = my_today(client, ha)

  # The week runs over New Year: 28 December to 3 January, Sunday off
  assert today["week"] == {"worked_minutes": 480 + 420 + 120, "required_minutes": 6 * 480}
  # 21 to 31 December without Sunday the 27th
  assert today["month"] == {"worked_minutes": 480 * 2 + 420 + 120, "required_minutes": 10 * 480}


# ---------------------------------------------------------------- which day it is


def test_night_shift_belongs_to_the_day_it_started(client, clock, place):
  ha = place.hire("ha")
  place.give_shift(ha, time(22), time(6))
  clock.now = at(29, 21, 50)
  assert press(client, ha, "in").json()["work_date"] == "2026-12-29"

  clock.now = at(30, 6, 5)
  today = press(client, ha, "out").json()

  assert today["work_date"] == "2026-12-29"
  assert (today["day"]["worked_minutes"], today["day"]["early_minutes"]) == (480, 0)
  # An extra press right after leaving must not start the next shift
  assert press(client, ha, "in").json()["code"] == "already_checked_in"
  clock.now = at(30, 21, 45)
  assert press(client, ha, "in").json()["work_date"] == "2026-12-30"


def test_late_arrival_after_midnight_joins_the_night_shift(client, clock, place):
  ha = place.hire("ha")
  place.give_shift(ha, time(22), time(6), weekdays=[2])
  clock.now = at(30, 0, 30)

  today = press(client, ha, "in").json()

  assert (today["work_date"], today["day"]["late_minutes"]) == ("2026-12-29", 150)


def test_early_arrival_for_a_shift_that_starts_at_midnight(client, clock, place):
  ha = place.hire("ha")
  place.give_shift(ha, time(0), time(6), weekdays=[4])
  clock.now = at(30, 23, 50)
  assert press(client, ha, "in").json()["work_date"] == "2026-12-31"

  clock.now = at(31, 6)

  assert press(client, ha, "out").json()["day"]["worked_minutes"] == 360


def test_forgotten_check_out_does_not_block_the_next_day(client, clock, place):
  ha = place.hire("ha")
  place.give_office_hours(ha)
  clock.now = at(29, 8)
  press(client, ha, "in")
  clock.now = at(30, 7, 55)

  assert press(client, ha, "out").json()["code"] == "not_checked_in"
  assert press(client, ha, "in").json()["work_date"] == "2026-12-30"

  [row] = board(client, place, date="2026-12-29")["rows"]
  assert row["day"]["check_out_at"] is None
  assert (row["day"]["is_working"], row["day"]["worked_minutes"]) == (False, 0)


def test_dates_follow_the_company_timezone(client, clock, place):
  ha = place.hire("ha")
  place.give_shift(ha, time(6), time(12))
  clock.now = datetime(2026, 12, 29, 23, 0, tzinfo=UTC)  # 06:00 on the 30th in Vietnam

  today = press(client, ha, "in").json()

  assert (today["work_date"], today["day"]["late_minutes"]) == ("2026-12-30", 0)
  assert datetime.fromisoformat(today["day_start_at"]) == at(30, 0)


# ---------------------------------------------------------------- pressing the button


def test_each_button_works_once_a_day(client, clock, place, session):
  ha = place.hire("ha")
  place.give_office_hours(ha)
  clock.now = at(30, 7, 55)

  assert press(client, ha, "out").json()["code"] == "not_checked_in"
  assert press(client, ha, "in").status_code == 200
  assert press(client, ha, "in").json()["code"] == "already_checked_in"
  clock.now = at(30, 17)
  assert press(client, ha, "out").status_code == 200
  assert press(client, ha, "out").json()["code"] == "already_checked_out"
  assert press(client, ha, "in").json()["code"] == "already_checked_in"

  events = session.scalars(select(AttendanceEvent).order_by(AttendanceEvent.id)).all()
  assert [(event.kind, event.occurred_at) for event in events] == [
    ("check_in", at(30, 7, 55)),
    ("check_out", at(30, 17)),
  ]


@pytest.mark.parametrize("action", ["in", "out"])
def test_pressing_five_times_at_once_counts_once(client, clock, place, session, action):
  ha = place.hire("ha")
  place.give_office_hours(ha)
  clock.now = at(30, 8)
  if action == "out":
    press(client, ha, "in")
    clock.now = at(30, 17)

  with ThreadPoolExecutor(5) as pool:
    codes = list(pool.map(lambda _: press(TestClient(app), ha, action).status_code, range(5)))

  assert sorted(codes) == [200, 409, 409, 409, 409]
  events = session.scalars(select(AttendanceEvent)).all()
  assert [event.kind for event in events].count(f"check_{action}") == 1


# ---------------------------------------------------------------- the board


def test_board_lists_everyone_in_the_branch(client, clock, place, session):
  title = JobTitle(company_id=place.company_id, name="Pha chế")
  session.add(title)
  session.flush()
  binh = place.hire("binh", job_title_id=title.id)
  place.hire("an")
  place.give_office_hours(binh)
  place.hire("elsewhere", branch_id=place.add_branch("Hai Bà Trưng"))
  place.hire("not yet", started_on=date(2027, 1, 1))
  place.hire("gone", status="resigned", ended_on=date(2026, 12, 29))
  clock.now = at(30, 8, 24)
  press(client, binh, "in")

  result = board(client, place)

  assert result["work_date"] == "2026-12-30"
  assert [(row["full_name"], row["job_title"]) for row in result["rows"]] == [
    ("an", None),
    ("binh", "Pha chế"),
  ]
  an, binh_day = (row["day"] for row in result["rows"])
  assert (an["planned_start_at"], an["is_working"]) == (None, False)
  assert (binh_day["late_minutes"], binh_day["is_working"]) == (24, True)
  # Someone who left still appears on the days they were employed
  names = [row["full_name"] for row in board(client, place, date="2026-12-29")["rows"]]
  assert names == ["an", "binh", "gone"]


def test_past_days_keep_their_branch_and_plan(client, clock, place, session):
  ha = place.hire("ha")
  place.give_office_hours(ha)
  work(client, clock, ha, at(29, 8), at(29, 17))
  other_branch = place.add_branch("Hai Bà Trưng")

  session.get(Employment, ha.id).branch_id = other_branch
  for day in session.scalars(select(WorkScheduleDay)):
    day.start_time = time(10)
  session.commit()

  clock.now = at(30, 9)
  [row] = board(client, place, date="2026-12-29")["rows"]
  assert datetime.fromisoformat(row["day"]["planned_start_at"]) == at(29, 8)
  assert board(client, place)["rows"] == []
  [row] = board(client, place, branch_id=other_branch)["rows"]
  assert datetime.fromisoformat(row["day"]["planned_start_at"]) == at(30, 10)


@pytest.mark.parametrize("day", ["1999-12-31", "9999-12-31", "2026-13-01", "abc"])
def test_board_rejects_bad_dates(client, clock, place, day):
  clock.now = at(30, 8)
  path = f"{place.company_id}/attendance/board"
  response = call(client, "GET", place.owner_id, path, branch_id=place.branch_id, date=day)
  assert response.status_code == 422


# ---------------------------------------------------------------- who may see what


def test_only_members_get_in(client, clock, place, session):
  clock.now = at(30, 8)
  ha = place.hire("ha")
  gone = place.hire("gone", status="fired", ended_on=date(2026, 12, 29))
  other = Workplace(session, "other@example.com")
  board_path, my_path = f"{place.company_id}/attendance/board", f"{place.company_id}/me/today"
  branch = {"branch_id": place.branch_id}

  assert call(client, "GET", ha.user_id, board_path, **branch).status_code == 403
  assert call(client, "GET", other.owner_id, board_path, **branch).status_code == 403
  assert call(client, "GET", place.owner_id, "999/attendance/board", **branch).status_code == 403
  for user_id in (gone.user_id, other.owner_id, place.owner_id):
    assert call(client, "GET", user_id, my_path).status_code == 403
  assert client.get(f"/api/v1/companies/{my_path}").status_code == 401
  # A branch of another company
  wrong = call(client, "GET", place.owner_id, board_path, branch_id=other.branch_id)
  assert (wrong.status_code, wrong.json()["code"]) == (404, "not_found")


def test_me_lists_the_places_someone_works_at(client, place, session):
  ha = place.hire("ha")
  other = Workplace(session, "other@example.com")
  session.add(
    Employment(
      company_id=other.company_id,
      user_id=ha.user_id,
      branch_id=other.branch_id,
      full_name="ha",
      employment_type="part_time",
      started_on=date(2026, 1, 1),
      status="resigned",
      ended_on=date(2026, 6, 1),
    )
  )
  session.commit()
  headers = {"Authorization": f"Bearer {create_access_token(ha.user_id)}"}

  [workplace] = client.get("/api/v1/me", headers=headers).json()["workplaces"]

  assert (workplace["company_id"], workplace["role"]) == (place.company_id, "employee")


def test_database_refuses_two_shifts_on_one_day(place):
  ha = place.hire("ha")
  place.give_shift(ha, time(8), time(12), weekdays=[1])

  with pytest.raises(IntegrityError):
    place.give_shift(ha, time(14), time(18), weekdays=[1])
  place.session.rollback()
