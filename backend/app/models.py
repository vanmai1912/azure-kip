from datetime import date, datetime, time
from decimal import Decimal

from sqlalchemy import (
  BigInteger,
  CheckConstraint,
  Date,
  DateTime,
  ForeignKey,
  Identity,
  Index,
  Integer,
  Numeric,
  SmallInteger,
  Text,
  Time,
  UniqueConstraint,
  func,
  text,
)
from sqlalchemy.dialects.postgresql import CITEXT, ExcludeConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

CHECK_IN_METHODS = ("gps_and_network", "gps", "network")
ONBOARDING_STEPS = (
  "schedule",
  "holiday",
  "task_category",
  "job_title",
  "leave",
  "check_in_method",
  "gps",
  "network",
  "done",
)


def one_of(column: str, values: tuple[str, ...]) -> CheckConstraint:
  options = ", ".join(f"'{value}'" for value in values)
  return CheckConstraint(f"{column} IN ({options})", name=f"{column}_check")


class Base(DeclarativeBase):
  type_annotation_map = {
    str: Text,
    int: BigInteger,
    date: Date,
    time: Time,
    datetime: DateTime(timezone=True),
  }


class User(Base):
  """One row per person. The same login is used in every company."""

  __tablename__ = "users"

  id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
  email: Mapped[str] = mapped_column(CITEXT, unique=True)
  password_hash: Mapped[str]
  display_name: Mapped[str]
  locale: Mapped[str] = mapped_column(server_default="vi")
  must_change_password: Mapped[bool] = mapped_column(server_default="false")
  is_platform_admin: Mapped[bool] = mapped_column(server_default="false")
  created_at: Mapped[datetime] = mapped_column(server_default=func.now())
  updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())


class RefreshToken(Base):
  """One row per signed-in device. The hash is replaced on every refresh."""

  __tablename__ = "refresh_tokens"

  id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
  user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
  token_hash: Mapped[str] = mapped_column(unique=True)
  user_agent: Mapped[str | None]
  expires_at: Mapped[datetime]
  revoked_at: Mapped[datetime | None]
  created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class LoginFailure(Base):
  """Recent failed logins per email. Kept in the database so every server shares the limit."""

  __tablename__ = "login_failures"

  id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
  email: Mapped[str] = mapped_column(CITEXT, index=True)
  occurred_at: Mapped[datetime] = mapped_column(server_default=func.now(), index=True)


class Company(Base):
  __tablename__ = "companies"
  __table_args__ = (
    one_of("check_in_method", CHECK_IN_METHODS),
    one_of("onboarding_step", ONBOARDING_STEPS),
  )

  id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
  owner_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
  name: Mapped[str]
  company_type: Mapped[str | None]
  size_range: Mapped[str | None]
  address: Mapped[str | None]
  representative_name: Mapped[str]
  representative_email: Mapped[str] = mapped_column(CITEXT)
  representative_phone: Mapped[str | None]
  timezone: Mapped[str] = mapped_column(server_default="Asia/Ho_Chi_Minh")
  check_in_method: Mapped[str] = mapped_column(server_default="gps")
  onboarding_step: Mapped[str] = mapped_column(server_default="schedule")
  created_at: Mapped[datetime] = mapped_column(server_default=func.now())
  updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())


class Branch(Base):
  __tablename__ = "branches"
  __table_args__ = (UniqueConstraint("company_id", "name"),)

  id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
  company_id: Mapped[int] = mapped_column(ForeignKey("companies.id", ondelete="CASCADE"))
  name: Mapped[str]
  area_name: Mapped[str | None]
  phone: Mapped[str | None]
  address: Mapped[str | None]
  created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class JobTitle(Base):
  __tablename__ = "job_titles"
  __table_args__ = (UniqueConstraint("company_id", "name"),)

  id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
  company_id: Mapped[int] = mapped_column(ForeignKey("companies.id", ondelete="CASCADE"))
  name: Mapped[str]


class Employment(Base):
  """One working period of a person in a company. Rehiring creates a new row."""

  __tablename__ = "employments"
  __table_args__ = (
    one_of("gender", ("male", "female", "other")),
    one_of("employment_type", ("full_time", "part_time")),
    one_of("status", ("active", "resigned", "fired")),
    CheckConstraint("salary >= 0", name="salary_check"),
    CheckConstraint("(status = 'active') = (ended_on IS NULL)", name="ended_on_check"),
    CheckConstraint(
      "probation_ends_on IS NULL OR probation_ends_on >= started_on", name="probation_check"
    ),
    CheckConstraint(
      "contract_ends_on IS NULL OR contract_ends_on >= started_on", name="contract_check"
    ),
    # A person has at most one active period per company
    Index(
      "employments_one_active",
      "company_id",
      "user_id",
      unique=True,
      postgresql_where=text("status = 'active'"),
    ),
    Index(None, "branch_id", "status"),
  )

  id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
  company_id: Mapped[int] = mapped_column(ForeignKey("companies.id", ondelete="CASCADE"))
  user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
  branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"))
  job_title_id: Mapped[int | None] = mapped_column(ForeignKey("job_titles.id"))
  full_name: Mapped[str]
  date_of_birth: Mapped[date | None]
  gender: Mapped[str | None]
  id_number: Mapped[str | None]
  phone: Mapped[str | None]
  address: Mapped[str | None]
  employment_type: Mapped[str]
  started_on: Mapped[date]
  probation_ends_on: Mapped[date | None]
  contract_ends_on: Mapped[date | None]
  salary: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
  status: Mapped[str] = mapped_column(server_default="active")
  ended_on: Mapped[date | None]
  created_at: Mapped[datetime] = mapped_column(server_default=func.now())
  updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())


class WorkSchedule(Base):
  """Weekly schedule for full-time employees."""

  __tablename__ = "work_schedules"
  __table_args__ = (
    UniqueConstraint("company_id", "name"),
    Index(
      "work_schedules_one_default",
      "company_id",
      unique=True,
      postgresql_where=text("is_default"),
    ),
  )

  id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
  company_id: Mapped[int] = mapped_column(ForeignKey("companies.id", ondelete="CASCADE"))
  name: Mapped[str]
  is_default: Mapped[bool] = mapped_column(server_default="false")


class WorkScheduleDay(Base):
  """weekday: 1 = Monday .. 7 = Sunday. A missing weekday is a day off."""

  __tablename__ = "work_schedule_days"
  __table_args__ = (
    CheckConstraint("weekday BETWEEN 1 AND 7", name="weekday_check"),
    CheckConstraint("end_time > start_time", name="time_check"),
    CheckConstraint("(break_start IS NULL) = (break_end IS NULL)", name="break_pair_check"),
    CheckConstraint(
      "break_start IS NULL OR "
      "(break_start >= start_time AND break_end > break_start AND break_end <= end_time)",
      name="break_check",
    ),
  )

  schedule_id: Mapped[int] = mapped_column(
    ForeignKey("work_schedules.id", ondelete="CASCADE"), primary_key=True
  )
  weekday: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
  start_time: Mapped[time]
  end_time: Mapped[time]
  break_start: Mapped[time | None]
  break_end: Mapped[time | None]


class Shift(Base):
  """A shift ends the next day when end_time <= start_time."""

  __tablename__ = "shifts"
  __table_args__ = (
    UniqueConstraint("company_id", "name"),
    CheckConstraint("break_minutes >= 0", name="break_minutes_check"),
  )

  id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
  company_id: Mapped[int] = mapped_column(ForeignKey("companies.id", ondelete="CASCADE"))
  name: Mapped[str]
  start_time: Mapped[time]
  end_time: Mapped[time]
  break_minutes: Mapped[int] = mapped_column(SmallInteger, server_default="0")


EFFECTIVE_RANGE = text("daterange(effective_from, effective_to, '[]')")


class EmploymentSchedule(Base):
  """Which weekly schedule a full-time employee follows, and when."""

  __tablename__ = "employment_schedules"
  __table_args__ = (
    CheckConstraint(
      "effective_to IS NULL OR effective_to >= effective_from", name="effective_check"
    ),
    ExcludeConstraint(
      ("employment_id", "="),
      (EFFECTIVE_RANGE, "&&"),
      name="employment_schedules_no_overlap",
      using="gist",
    ),
  )

  id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
  employment_id: Mapped[int] = mapped_column(ForeignKey("employments.id", ondelete="CASCADE"))
  schedule_id: Mapped[int] = mapped_column(ForeignKey("work_schedules.id"))
  effective_from: Mapped[date]
  effective_to: Mapped[date | None]


class EmploymentShift(Base):
  """Which shift a part-time employee works on each weekday: at most one per day."""

  __tablename__ = "employment_shifts"
  __table_args__ = (
    CheckConstraint("weekday BETWEEN 1 AND 7", name="weekday_check"),
    CheckConstraint(
      "effective_to IS NULL OR effective_to >= effective_from", name="effective_check"
    ),
    ExcludeConstraint(
      ("employment_id", "="),
      ("weekday", "="),
      (EFFECTIVE_RANGE, "&&"),
      name="employment_shifts_one_per_day",
      using="gist",
    ),
  )

  id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
  employment_id: Mapped[int] = mapped_column(ForeignKey("employments.id", ondelete="CASCADE"))
  shift_id: Mapped[int] = mapped_column(ForeignKey("shifts.id"))
  weekday: Mapped[int] = mapped_column(SmallInteger)
  effective_from: Mapped[date]
  effective_to: Mapped[date | None]


class AttendanceDay(Base):
  """One row per employee per working day.

  The planned times are a snapshot, so a later schedule change never rewrites past days.
  """

  __tablename__ = "attendance_days"
  __table_args__ = (
    UniqueConstraint("employment_id", "work_date"),
    Index(None, "branch_id", "work_date"),
    CheckConstraint(
      "check_out_at IS NULL OR (check_in_at IS NOT NULL AND check_out_at > check_in_at)",
      name="check_out_check",
    ),
    CheckConstraint("(break_start_at IS NULL) = (break_end_at IS NULL)", name="break_pair_check"),
    *(
      CheckConstraint(f"{column} >= 0", name=f"{column}_check")
      for column in ("required_minutes", "worked_minutes", "late_minutes", "early_minutes")
    ),
  )

  id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
  employment_id: Mapped[int] = mapped_column(ForeignKey("employments.id", ondelete="CASCADE"))
  branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"))
  work_date: Mapped[date]
  planned_start_at: Mapped[datetime | None]
  planned_end_at: Mapped[datetime | None]
  break_start_at: Mapped[datetime | None]
  break_end_at: Mapped[datetime | None]
  required_minutes: Mapped[int] = mapped_column(Integer, server_default="0")
  check_in_at: Mapped[datetime | None]
  check_out_at: Mapped[datetime | None]
  worked_minutes: Mapped[int] = mapped_column(Integer, server_default="0")
  late_minutes: Mapped[int] = mapped_column(Integer, server_default="0")
  early_minutes: Mapped[int] = mapped_column(Integer, server_default="0")
  updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())


class AttendanceEvent(Base):
  """Raw log of every button press. Rows are only added, never changed."""

  __tablename__ = "attendance_events"
  __table_args__ = (
    one_of("kind", ("check_in", "check_out")),
    Index(None, "employment_id", "occurred_at"),
  )

  id: Mapped[int] = mapped_column(Identity(always=True), primary_key=True)
  employment_id: Mapped[int] = mapped_column(ForeignKey("employments.id", ondelete="CASCADE"))
  kind: Mapped[str]
  occurred_at: Mapped[datetime]
