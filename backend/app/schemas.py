from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, EmailStr, Field, StringConstraints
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


class RegisterIn(BaseModel):
  company_name: Name
  branch_name: Name
  company_type: Literal["food", "retail", "office", "other"]
  size_range: Literal["under_10", "10_to_50", "over_50"]
  address: Name | None = None
  representative_name: Name
  phone: Phone | None = None
  email: EmailStr
  password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
  email: EmailStr
  password: str = Field(min_length=1, max_length=128)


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
