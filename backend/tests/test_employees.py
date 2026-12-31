from datetime import datetime
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from main import app

TODAY = "2026-12-30"  # A Wednesday


@pytest.fixture(autouse=True)
def noon(clock):
  clock.now = datetime(2026, 12, 30, 12, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))
  return clock


class Owner:
  """A signed-in owner, using only the public API."""

  def __init__(self, email="owner@example.com"):
    self.client = TestClient(app)
    account = {
      "company_name": "Sương Mai",
      "branch_name": "Lê Lợi",
      "company_type": "food",
      "size_range": "under_10",
      "representative_name": "Chủ quán",
      "email": email,
      "password": "long-enough",
    }
    self.sign_in(self.client.post("/api/v1/auth/register", json=account))
    workplace = self.client.get("/api/v1/me").json()["workplaces"][0]
    self.branch_id = workplace["branch_id"]
    self.url = f"/api/v1/companies/{workplace['company_id']}"

  def sign_in(self, response):
    self.client.headers["Authorization"] = f"Bearer {response.json()['access_token']}"

  def post(self, path, body=None):
    return self.client.post(self.url + path, json=body)

  def put(self, path, body):
    return self.client.put(self.url + path, json=body)

  def get(self, path):
    return self.client.get(self.url + path)

  def add_shift(self, name="Ca sáng", start="06:00", end="12:00"):
    body = {"name": name, "start_time": start, "end_time": end}
    return self.post("/shifts", body).json()["id"]

  def add_schedule(self, name="Giờ hành chính", weekdays=range(1, 7)):
    hours = {"start_time": "08:00", "end_time": "17:00"}
    body = {"name": name, "days": [{"weekday": day, **hours} for day in weekdays]}
    return self.post("/work-schedules", body).json()["id"]

  def person(self, **changes):
    assignment = {"employment_type": "part_time"}
    values = {
      "email": "ha@example.com",
      "full_name": "Nguyễn Thu Hà",
      "branch_id": self.branch_id,
      "started_on": TODAY,
      "assignment": assignment,
    }
    return values | changes

  def hire(self, **changes):
    response = self.post("/employees", self.person(**changes))
    assert response.status_code == 201, response.json()
    return response.json()

  def board(self, date=TODAY):
    rows = self.get(f"/attendance/board?branch_id={self.branch_id}&date={date}").json()["rows"]
    return {row["full_name"]: row["day"]["planned_start_at"] for row in rows}


@pytest.fixture
def owner():
  return Owner()


def fields(response):
  assert response.status_code == 422, response.json()
  return response.json()["fields"]


def test_new_employee_signs_in_with_the_temporary_password_and_replaces_it(owner):
  hired = owner.hire()
  assert hired["email"] == "ha@example.com"

  device, other = TestClient(app), TestClient(app)
  login = {"email": "ha@example.com", "password": hired["temporary_password"]}
  other.post("/api/v1/auth/login", json=login)
  token = device.post("/api/v1/auth/login", json=login).json()["access_token"]
  device.headers["Authorization"] = f"Bearer {token}"
  me = device.get("/api/v1/me").json()
  assert me["must_change_password"] is True
  assert [place["role"] for place in me["workplaces"]] == ["employee"]

  same = device.put("/api/v1/auth/first-password", json={"password": login["password"]})
  assert fields(same) == {"password": "same_password"}
  new = {"password": "my-own-password"}
  assert device.put("/api/v1/auth/first-password", json=new).status_code == 204
  assert device.get("/api/v1/me").json()["must_change_password"] is False
  # It works once, keeps this device signed in, and signs out everyone else
  assert device.put("/api/v1/auth/first-password", json=new).status_code == 409
  assert device.post("/api/v1/auth/refresh").status_code == 200
  assert other.post("/api/v1/auth/refresh").status_code == 401
  assert other.post("/api/v1/auth/login", json=login).status_code == 401
  assert other.post("/api/v1/auth/login", json=login | new).status_code == 200


def test_existing_account_keeps_its_password(owner):
  Owner("ha@example.com")
  assert owner.hire(email="HA@example.com")["temporary_password"] is None
  login = {"email": "ha@example.com", "password": "long-enough"}
  assert TestClient(app).post("/api/v1/auth/login", json=login).status_code == 200


def test_the_same_person_cannot_be_added_twice(owner):
  owner.hire()
  again = owner.post("/employees", owner.person())
  assert again.status_code == 409
  assert again.json()["fields"] == {"email": "already_employed"}
  assert len(owner.get(f"/employees?branch_id={owner.branch_id}").json()["items"]) == 1


def test_temporary_password_can_be_made_again_until_the_person_picks_one(owner):
  hired = owner.hire()
  path = f"/employees/{hired['id']}"
  assert owner.get(path).json()["can_reset_password"] is True
  password = owner.post(f"{path}/temporary-password").json()["temporary_password"]
  assert password != hired["temporary_password"]

  person = TestClient(app)
  login = {"email": "ha@example.com", "password": password}
  token = person.post("/api/v1/auth/login", json=login).json()["access_token"]
  headers = {"Authorization": f"Bearer {token}"}
  new = {"password": "my-own-password"}
  person.put("/api/v1/auth/first-password", json=new, headers=headers)
  assert owner.get(path).json()["can_reset_password"] is False
  assert owner.post(f"{path}/temporary-password").status_code == 409


def test_a_company_cannot_reset_a_login_used_in_another_one(owner):
  first = owner.hire()
  other = Owner("other@example.com")
  second = other.hire()
  assert second["temporary_password"] is None
  for company, hired in ((owner, first), (other, second)):
    response = company.post(f"/employees/{hired['id']}/temporary-password")
    assert response.status_code == 409


def test_full_time_follows_the_weekly_schedule(owner):
  schedule_id = owner.add_schedule()
  owner.hire(assignment={"employment_type": "full_time", "schedule_id": schedule_id})
  assert owner.board()["Nguyễn Thu Hà"].startswith("2026-12-30T08:00")
  # Sunday is off, and days before today are not marked as absent
  assert owner.board("2027-01-03")["Nguyễn Thu Hà"] is None

  [row] = owner.get(f"/employees?branch_id={owner.branch_id}").json()["items"]
  assert (row["employment_type"], row["plan_names"]) == ("full_time", ["Giờ hành chính"])


def test_starting_in_the_past_does_not_create_absences(owner):
  schedule_id = owner.add_schedule()
  assignment = {"employment_type": "full_time", "schedule_id": schedule_id}
  owner.hire(started_on="2025-01-01", assignment=assignment)
  assert owner.board("2026-12-29")["Nguyễn Thu Hà"] is None
  assert owner.board()["Nguyễn Thu Hà"] is not None


def test_changing_hours_later_keeps_the_days_before(owner):
  morning = owner.add_shift()
  evening = owner.add_shift("Ca tối", "17:00", "22:00")

  def shifts(shift_id):
    return [{"weekday": day, "shift_id": shift_id} for day in (3, 4)]

  hired = owner.hire(assignment={"employment_type": "part_time", "shifts": shifts(morning)})
  path = f"/employees/{hired['id']}"
  change = {"employment_type": "part_time", "shifts": shifts(evening)}
  changed = owner.put(f"{path}/assignment", change | {"effective_from": "2027-01-06"}).json()

  current, planned = changed["assignments"]
  assert (current["effective_from"], current["effective_to"]) == (TODAY, "2027-01-05")
  assert (planned["effective_from"], planned["effective_to"]) == ("2027-01-06", None)
  assert [day["name"] for day in planned["days"]] == ["Ca tối", "Ca tối"]
  assert owner.board("2026-12-31")["Nguyễn Thu Hà"].startswith("2026-12-31T06:00")
  assert owner.board("2027-01-06")["Nguyễn Thu Hà"].startswith("2027-01-06T17:00")

  # A newer change from today replaces both
  full_time = {"employment_type": "full_time", "schedule_id": owner.add_schedule()}
  changed = owner.put(f"{path}/assignment", full_time | {"effective_from": TODAY}).json()
  assert changed["employment_type"] == "full_time"
  assert [item["effective_from"] for item in changed["assignments"]] == [TODAY]
  assert owner.board("2027-01-06")["Nguyễn Thu Hà"].startswith("2027-01-06T08:00")

  empty = {"employment_type": "part_time", "effective_from": TODAY}
  assert owner.put(f"{path}/assignment", empty).json()["assignments"] == []


def test_the_type_changes_on_the_day_the_new_hours_start(owner):
  part_time = {"employment_type": "part_time"}
  part_time["shifts"] = [{"weekday": 4, "shift_id": owner.add_shift()}]
  path = f"/employees/{owner.hire(assignment=part_time)['id']}"
  full_time = {"employment_type": "full_time", "schedule_id": owner.add_schedule()}
  later = full_time | {"effective_from": "2027-01-06"}

  assert owner.put(f"{path}/assignment", later).json()["employment_type"] == "part_time"
  assert (
    owner.get(f"/employees?branch_id={owner.branch_id}").json()["items"][0]["employment_type"]
    == "part_time"
  )


def test_hours_of_past_days_cannot_be_changed(owner):
  path = f"/employees/{owner.hire()['id']}/assignment"
  body = {"employment_type": "part_time", "effective_from": "2026-12-29"}
  assert fields(owner.put(path, body)) == {"effective_from": "in_the_past"}


def test_details_can_be_changed_and_probation_ends_by_itself(owner, noon):
  title = owner.post("/job-titles", {"name": "Thu ngân"}).json()
  hired = owner.hire(probation_ends_on="2027-01-31", salary="8000000")
  path = f"/employees/{hired['id']}"
  before = owner.get(path).json()
  assert (before["is_on_probation"], before["salary"]) == (True, "8000000.00")
  assert "salary" not in owner.get(f"/employees?branch_id={owner.branch_id}").json()["items"][0]

  body = owner.person(
    full_name="Nguyễn Hà",
    job_title_id=title["id"],
    phone="0901 234 567",
    probation_ends_on="2027-01-31",
  )
  after = owner.put(path, body).json()
  assert (after["full_name"], after["job_title"], after["salary"]) == (
    "Nguyễn Hà",
    "Thu ngân",
    None,
  )
  noon.now = datetime(2027, 2, 1, 9, tzinfo=ZoneInfo("Asia/Ho_Chi_Minh"))
  owner.client.post("/api/v1/auth/refresh")
  assert owner.get(path).json()["is_on_probation"] is False


@pytest.mark.parametrize(
  ("changes", "field"),
  [
    ({"full_name": " "}, "full_name"),
    ({"email": "not-an-email"}, "email"),
    ({"phone": "abc"}, "phone"),
    ({"date_of_birth": "2999-01-01"}, "date_of_birth"),
    ({"probation_ends_on": "2026-12-01"}, "probation_ends_on"),
    ({"contract_ends_on": "2026-12-01"}, "contract_ends_on"),
    ({"salary": "-1"}, "salary"),
    ({"assignment": {"employment_type": "part_time", "schedule_id": 1}}, "schedule_id"),
  ],
)
def test_wrong_details_name_the_field(owner, changes, field):
  assert field in fields(owner.post("/employees", owner.person(**changes)))


def test_one_shift_per_weekday(owner):
  choice = {"weekday": 1, "shift_id": owner.add_shift()}
  assignment = {"employment_type": "part_time", "shifts": [choice, choice]}
  response = owner.post("/employees", owner.person(assignment=assignment))
  assert fields(response) == {"shifts": "repeated_weekday"}


def test_other_companies_stay_out_of_reach(owner):
  other = Owner("other@example.com")
  title = other.post("/job-titles", {"name": "Bếp"}).json()["id"]
  shifts = [{"weekday": 1, "shift_id": other.add_shift()}]
  schedule = {"employment_type": "full_time", "schedule_id": other.add_schedule()}
  attempts = {
    "branch_id": {"branch_id": other.branch_id},
    "job_title_id": {"job_title_id": title},
    "shifts": {"assignment": {"employment_type": "part_time", "shifts": shifts}},
    "schedule_id": {"assignment": schedule},
  }
  for field, changes in attempts.items():
    response = owner.post("/employees", owner.person(**changes))
    assert fields(response) == {field: "not_found"}
  assert owner.get(f"/employees?branch_id={owner.branch_id}").json()["items"] == []

  hired = other.hire()
  path = f"/employees/{hired['id']}"
  assert owner.get(path).status_code == 404
  assert owner.put(path, owner.person()).status_code == 404
  assert owner.post(f"{path}/temporary-password").status_code == 404
  assert owner.get(f"/employees?branch_id={other.branch_id}").json()["items"] == []
  for name in ("employees?branch_id=1", "job-titles", "work-schedules", "shifts"):
    assert owner.client.get(f"{other.url}/{name}").status_code == 403


def test_employees_cannot_use_the_manager_side(owner):
  hired = owner.hire()
  login = {"email": "ha@example.com", "password": hired["temporary_password"]}
  person = TestClient(app)
  token = person.post("/api/v1/auth/login", json=login).json()["access_token"]
  headers = {"Authorization": f"Bearer {token}"}
  for path in (f"/employees/{hired['id']}", "/shifts", "/job-titles"):
    assert person.get(owner.url + path, headers=headers).status_code == 403


def test_names_are_unique_inside_a_company(owner):
  owner.post("/job-titles", {"name": "Bếp"})
  again = owner.post("/job-titles", {"name": " Bếp "})
  assert (again.status_code, again.json()["fields"]) == (409, {"name": "name_taken"})
  assert [title["name"] for title in owner.get("/job-titles").json()] == ["Bếp"]
  assert Owner("other@example.com").post("/job-titles", {"name": "Bếp"}).status_code == 201


@pytest.mark.parametrize(
  ("hours", "field"),
  [
    ({"start_time": "17:00", "end_time": "08:00"}, "end_time"),
    ({"break_start": "12:00"}, "break_end"),
    ({"break_start": "07:00", "break_end": "09:00"}, "break_end"),
    ({"start_time": "08:00+07:00"}, "start_time"),
    ({"weekday": 8}, "weekday"),
  ],
)
def test_impossible_schedules_are_rejected(owner, hours, field):
  day = {"weekday": 1, "start_time": "08:00", "end_time": "17:00"} | hours
  assert field in fields(owner.post("/work-schedules", {"name": "Lịch", "days": [day]}))


def test_shift_rules(owner):
  def add(**changes):
    body = {"name": "Ca", "start_time": "22:00", "end_time": "06:00"} | changes
    return owner.post("/shifts", body)

  assert fields(add(end_time="22:00")) == {"end_time": "invalid_range"}
  assert fields(add(break_minutes=480)) == {"break_minutes": "invalid_break"}
  # A night shift ends the next morning
  assert add(break_minutes=60).status_code == 201
