from datetime import date, datetime, time
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import (
  AfterValidator,
  BaseModel,
  EmailStr,
  Field,
  PastDate,
  StringConstraints,
  ValidationInfo,
  field_validator,
)
from pydantic_core import PydanticCustomError


def reject_nul(value: str) -> str:
  # PostgreSQL text cannot store this character
  if "\x00" in value:
    raise PydanticCustomError("invalid_text", "Contains a character that is not allowed")
  return value


Name = Annotated[
  str,
  StringConstraints(strip_whitespace=True, min_length=1, max_length=200),
  AfterValidator(reject_nul),
]
Phone = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^\+?[0-9 .()-]{8,20}$")]
Password = Annotated[str, Field(min_length=8, max_length=128)]


class RegisterIn(BaseModel):
  company_name: Name
  branch_name: Name
  company_type: Literal["food", "retail", "office", "other"]
  size_range: Literal["under_10", "10_to_50", "over_50"]
  address: Name | None = None
  representative_name: Name
  phone: Phone | None = None
  email: EmailStr
  password: Password


class LoginIn(BaseModel):
  email: EmailStr
  password: str = Field(min_length=1, max_length=128)


class FirstPasswordIn(BaseModel):
  password: Password


class AccessTokenOut(BaseModel):
  access_token: str


class WorkplaceOut(BaseModel):
  company_id: int
  company_name: str
  branch_id: int
  branch_name: str
  role: Literal["owner", "employee"]


class MeOut(BaseModel):
  email: str
  display_name: str
  must_change_password: bool
  workplaces: list[WorkplaceOut]


class DayOut(BaseModel):
  """One employee's working day. `worked_minutes` keeps growing while `is_working` is true."""

  planned_start_at: datetime | None
  planned_end_at: datetime | None
  required_minutes: int
  check_in_at: datetime | None
  check_out_at: datetime | None
  is_working: bool
  worked_minutes: int
  late_minutes: int
  early_minutes: int


class BoardRowOut(BaseModel):
  employment_id: int
  full_name: str
  job_title: str | None
  phone: str | None
  day: DayOut


class DayFrame(BaseModel):
  """What the browser needs to draw a day in the company's timezone, not its own."""

  now: datetime
  timezone: str
  work_date: date
  day_start_at: datetime


class BoardOut(DayFrame):
  rows: list[BoardRowOut]


class TotalsOut(BaseModel):
  worked_minutes: int
  required_minutes: int


class MyTodayOut(DayFrame):
  day: DayOut
  week: TotalsOut
  month: TotalsOut


def reject_timezone(value: time) -> time:
  if value.tzinfo is not None:
    raise PydanticCustomError("invalid_time", "Send a plain time, without a timezone")
  return value.replace(second=0, microsecond=0)


LocalTime = Annotated[time, AfterValidator(reject_timezone)]
Day = Annotated[date, Field(ge=date(2000, 1, 1), le=date(2100, 1, 1))]
Weekday = Annotated[int, Field(ge=1, le=7)]
EmploymentType = Literal["full_time", "part_time"]


def reject_repeated_weekdays[T: (WorkScheduleDayIn, ShiftChoiceIn)](items: list[T]) -> list[T]:
  if len({item.weekday for item in items}) < len(items):
    raise PydanticCustomError("repeated_weekday", "Each weekday can be used once")
  return items


class JobTitleIn(BaseModel):
  name: Name


class JobTitleOut(BaseModel):
  id: int
  name: str


class WorkScheduleDayIn(BaseModel):
  """1 = Monday .. 7 = Sunday."""

  weekday: Weekday
  start_time: LocalTime
  end_time: LocalTime
  break_start: LocalTime | None = None
  break_end: LocalTime | None = Field(default=None, validate_default=True)

  @field_validator("end_time")
  @classmethod
  def ends_after_start(cls, value: time, info: ValidationInfo) -> time:
    start = info.data.get("start_time")
    if start and value <= start:
      raise PydanticCustomError("invalid_range", "Must be later than the start")
    return value

  @field_validator("break_end")
  @classmethod
  def break_inside_the_day(cls, value: time | None, info: ValidationInfo) -> time | None:
    if not {"start_time", "end_time", "break_start"} <= info.data.keys():
      return value
    pause = info.data["break_start"]
    if (pause is None) != (value is None):
      raise PydanticCustomError("invalid_break", "A break needs both a start and an end")
    if pause and value and not info.data["start_time"] <= pause < value <= info.data["end_time"]:
      raise PydanticCustomError("invalid_break", "The break must be inside the working hours")
    return value


class WorkScheduleIn(BaseModel):
  name: Name
  days: Annotated[
    list[WorkScheduleDayIn], Field(min_length=1), AfterValidator(reject_repeated_weekdays)
  ]


class WorkScheduleDayOut(BaseModel):
  weekday: int
  start_time: time
  end_time: time


class WorkScheduleOut(BaseModel):
  id: int
  name: str
  days: list[WorkScheduleDayOut]


class ShiftIn(BaseModel):
  """Ends the next day when `end_time` is not later than `start_time`."""

  name: Name
  start_time: LocalTime
  end_time: LocalTime
  break_minutes: int = Field(default=0, ge=0)

  @field_validator("end_time")
  @classmethod
  def is_not_empty(cls, value: time, info: ValidationInfo) -> time:
    if value == info.data.get("start_time"):
      raise PydanticCustomError("invalid_range", "Must differ from the start")
    return value

  @field_validator("break_minutes")
  @classmethod
  def break_shorter_than_shift(cls, value: int, info: ValidationInfo) -> int:
    start, end = info.data.get("start_time"), info.data.get("end_time")
    if start and end:
      length = (end.hour - start.hour) * 60 + end.minute - start.minute
      if value >= length % (24 * 60):
        raise PydanticCustomError("invalid_break", "The break must be shorter than the shift")
    return value


class ShiftOut(BaseModel):
  id: int
  name: str
  start_time: time
  end_time: time
  break_minutes: int


class ShiftChoiceIn(BaseModel):
  weekday: Weekday
  shift_id: int


class AssignmentIn(BaseModel):
  """Full-time follows one weekly schedule, part-time has a shift per weekday.

  Both may stay empty: the person is hired first and gets their hours later.
  """

  employment_type: EmploymentType
  schedule_id: int | None = None
  shifts: Annotated[list[ShiftChoiceIn], AfterValidator(reject_repeated_weekdays)] = []

  @field_validator("schedule_id")
  @classmethod
  def only_full_time(cls, value: int | None, info: ValidationInfo) -> int | None:
    if value is not None and info.data.get("employment_type") == "part_time":
      raise PydanticCustomError("wrong_type", "Part-time employees work in shifts")
    return value

  @field_validator("shifts")
  @classmethod
  def only_part_time(cls, value: list[ShiftChoiceIn], info: ValidationInfo) -> list[ShiftChoiceIn]:
    if value and info.data.get("employment_type") == "full_time":
      raise PydanticCustomError("wrong_type", "Full-time employees follow a weekly schedule")
    return value


class AssignmentChangeIn(AssignmentIn):
  effective_from: Day


class EmployeeIn(BaseModel):
  full_name: Name
  phone: Phone | None = None
  date_of_birth: Annotated[PastDate, Field(ge=date(1900, 1, 1))] | None = None
  gender: Literal["male", "female", "other"] | None = None
  id_number: Name | None = None
  address: Name | None = None
  branch_id: int
  job_title_id: int | None = None
  started_on: Day
  probation_ends_on: Day | None = None
  contract_ends_on: Day | None = None
  salary: Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=2)] | None = None

  @field_validator("probation_ends_on", "contract_ends_on")
  @classmethod
  def ends_after_start(cls, value: date | None, info: ValidationInfo) -> date | None:
    started_on = info.data.get("started_on")
    if value and started_on and value < started_on:
      raise PydanticCustomError("invalid_range", "Must not be before the first working day")
    return value


class NewEmployeeIn(EmployeeIn):
  email: EmailStr
  assignment: AssignmentIn


class NewEmployeeOut(BaseModel):
  """`temporary_password` is shown once. It is missing when the email already had an account."""

  id: int
  email: str
  temporary_password: str | None


class TemporaryPasswordOut(BaseModel):
  temporary_password: str


class AssignedDayOut(BaseModel):
  weekday: int
  shift_id: int | None
  name: str
  start_time: time
  end_time: time


class AssignmentOut(BaseModel):
  effective_from: date
  effective_to: date | None
  schedule_id: int | None
  days: list[AssignedDayOut]


class EmployeeRowOut(BaseModel):
  id: int
  full_name: str
  job_title: str | None
  phone: str | None
  employment_type: EmploymentType
  started_on: date
  is_on_probation: bool
  plan_names: list[str]


class EmployeeListOut(BaseModel):
  items: list[EmployeeRowOut]


class EmployeeOut(BaseModel):
  id: int
  email: str
  full_name: str
  phone: str | None
  date_of_birth: date | None
  gender: str | None
  id_number: str | None
  address: str | None
  branch_id: int
  job_title_id: int | None
  job_title: str | None
  employment_type: EmploymentType
  started_on: date
  probation_ends_on: date | None
  contract_ends_on: date | None
  salary: Decimal | None
  is_on_probation: bool
  # The one in use today, then the ones already planned
  assignments: list[AssignmentOut]
  today: date
  can_reset_password: bool
