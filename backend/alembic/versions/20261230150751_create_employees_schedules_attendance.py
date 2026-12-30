"""create employees schedules attendance

Revision ID: 20261230150751
Revises: 20261230142838
Create Date: 2026-12-30 08:07:52.511790

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "20261230150751"
down_revision: str | Sequence[str] | None = "20261230142838"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
  """Upgrade schema."""
  # Lets a constraint reject overlapping dates. On Azure, allow it in azure.extensions first.
  op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")
  op.create_table(
    "job_titles",
    sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column("company_id", sa.BigInteger(), nullable=False),
    sa.Column("name", sa.Text(), nullable=False),
    sa.ForeignKeyConstraint(["company_id"], ["companies.id"], ondelete="CASCADE"),
    sa.PrimaryKeyConstraint("id"),
    sa.UniqueConstraint("company_id", "name"),
  )
  op.create_table(
    "shifts",
    sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column("company_id", sa.BigInteger(), nullable=False),
    sa.Column("name", sa.Text(), nullable=False),
    sa.Column("start_time", sa.Time(), nullable=False),
    sa.Column("end_time", sa.Time(), nullable=False),
    sa.Column("break_minutes", sa.SmallInteger(), server_default="0", nullable=False),
    sa.CheckConstraint("break_minutes >= 0", name="break_minutes_check"),
    sa.ForeignKeyConstraint(["company_id"], ["companies.id"], ondelete="CASCADE"),
    sa.PrimaryKeyConstraint("id"),
    sa.UniqueConstraint("company_id", "name"),
  )
  op.create_table(
    "work_schedules",
    sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column("company_id", sa.BigInteger(), nullable=False),
    sa.Column("name", sa.Text(), nullable=False),
    sa.Column("is_default", sa.Boolean(), server_default="false", nullable=False),
    sa.ForeignKeyConstraint(["company_id"], ["companies.id"], ondelete="CASCADE"),
    sa.PrimaryKeyConstraint("id"),
    sa.UniqueConstraint("company_id", "name"),
  )
  op.create_index(
    "work_schedules_one_default",
    "work_schedules",
    ["company_id"],
    unique=True,
    postgresql_where=sa.text("is_default"),
  )
  op.create_table(
    "employments",
    sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column("company_id", sa.BigInteger(), nullable=False),
    sa.Column("user_id", sa.BigInteger(), nullable=False),
    sa.Column("branch_id", sa.BigInteger(), nullable=False),
    sa.Column("job_title_id", sa.BigInteger(), nullable=True),
    sa.Column("full_name", sa.Text(), nullable=False),
    sa.Column("date_of_birth", sa.Date(), nullable=True),
    sa.Column("gender", sa.Text(), nullable=True),
    sa.Column("id_number", sa.Text(), nullable=True),
    sa.Column("phone", sa.Text(), nullable=True),
    sa.Column("address", sa.Text(), nullable=True),
    sa.Column("employment_type", sa.Text(), nullable=False),
    sa.Column("started_on", sa.Date(), nullable=False),
    sa.Column("probation_ends_on", sa.Date(), nullable=True),
    sa.Column("contract_ends_on", sa.Date(), nullable=True),
    sa.Column("salary", sa.Numeric(precision=14, scale=2), nullable=True),
    sa.Column("status", sa.Text(), server_default="active", nullable=False),
    sa.Column("ended_on", sa.Date(), nullable=True),
    sa.Column(
      "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    ),
    sa.Column(
      "updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    ),
    sa.CheckConstraint("(status = 'active') = (ended_on IS NULL)", name="ended_on_check"),
    sa.CheckConstraint(
      "employment_type IN ('full_time', 'part_time')", name="employment_type_check"
    ),
    sa.CheckConstraint("gender IN ('male', 'female', 'other')", name="gender_check"),
    sa.CheckConstraint("status IN ('active', 'resigned', 'fired')", name="status_check"),
    sa.CheckConstraint(
      "contract_ends_on IS NULL OR contract_ends_on >= started_on", name="contract_check"
    ),
    sa.CheckConstraint(
      "probation_ends_on IS NULL OR probation_ends_on >= started_on", name="probation_check"
    ),
    sa.CheckConstraint("salary >= 0", name="salary_check"),
    sa.ForeignKeyConstraint(
      ["branch_id"],
      ["branches.id"],
    ),
    sa.ForeignKeyConstraint(["company_id"], ["companies.id"], ondelete="CASCADE"),
    sa.ForeignKeyConstraint(
      ["job_title_id"],
      ["job_titles.id"],
    ),
    sa.ForeignKeyConstraint(
      ["user_id"],
      ["users.id"],
    ),
    sa.PrimaryKeyConstraint("id"),
  )
  op.create_index(
    "employments_one_active",
    "employments",
    ["company_id", "user_id"],
    unique=True,
    postgresql_where=sa.text("status = 'active'"),
  )
  op.create_index(
    op.f("ix_employments_branch_id"), "employments", ["branch_id", "status"], unique=False
  )
  op.create_index(op.f("ix_employments_user_id"), "employments", ["user_id"], unique=False)
  op.create_table(
    "work_schedule_days",
    sa.Column("schedule_id", sa.BigInteger(), nullable=False),
    sa.Column("weekday", sa.SmallInteger(), nullable=False),
    sa.Column("start_time", sa.Time(), nullable=False),
    sa.Column("end_time", sa.Time(), nullable=False),
    sa.Column("break_start", sa.Time(), nullable=True),
    sa.Column("break_end", sa.Time(), nullable=True),
    sa.CheckConstraint("(break_start IS NULL) = (break_end IS NULL)", name="break_pair_check"),
    sa.CheckConstraint(
      "break_start IS NULL OR (break_start >= start_time AND break_end > break_start AND break_end <= end_time)",
      name="break_check",
    ),
    sa.CheckConstraint("end_time > start_time", name="time_check"),
    sa.CheckConstraint("weekday BETWEEN 1 AND 7", name="weekday_check"),
    sa.ForeignKeyConstraint(["schedule_id"], ["work_schedules.id"], ondelete="CASCADE"),
    sa.PrimaryKeyConstraint("schedule_id", "weekday"),
  )
  op.create_table(
    "attendance_days",
    sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column("employment_id", sa.BigInteger(), nullable=False),
    sa.Column("branch_id", sa.BigInteger(), nullable=False),
    sa.Column("work_date", sa.Date(), nullable=False),
    sa.Column("planned_start_at", sa.DateTime(timezone=True), nullable=True),
    sa.Column("planned_end_at", sa.DateTime(timezone=True), nullable=True),
    sa.Column("break_start_at", sa.DateTime(timezone=True), nullable=True),
    sa.Column("break_end_at", sa.DateTime(timezone=True), nullable=True),
    sa.Column("required_minutes", sa.Integer(), server_default="0", nullable=False),
    sa.Column("check_in_at", sa.DateTime(timezone=True), nullable=True),
    sa.Column("check_out_at", sa.DateTime(timezone=True), nullable=True),
    sa.Column("worked_minutes", sa.Integer(), server_default="0", nullable=False),
    sa.Column("late_minutes", sa.Integer(), server_default="0", nullable=False),
    sa.Column("early_minutes", sa.Integer(), server_default="0", nullable=False),
    sa.Column(
      "updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    ),
    sa.CheckConstraint(
      "(break_start_at IS NULL) = (break_end_at IS NULL)", name="break_pair_check"
    ),
    sa.CheckConstraint(
      "check_out_at IS NULL OR (check_in_at IS NOT NULL AND check_out_at > check_in_at)",
      name="check_out_check",
    ),
    sa.CheckConstraint("early_minutes >= 0", name="early_minutes_check"),
    sa.CheckConstraint("late_minutes >= 0", name="late_minutes_check"),
    sa.CheckConstraint("required_minutes >= 0", name="required_minutes_check"),
    sa.CheckConstraint("worked_minutes >= 0", name="worked_minutes_check"),
    sa.ForeignKeyConstraint(
      ["branch_id"],
      ["branches.id"],
    ),
    sa.ForeignKeyConstraint(["employment_id"], ["employments.id"], ondelete="CASCADE"),
    sa.PrimaryKeyConstraint("id"),
    sa.UniqueConstraint("employment_id", "work_date"),
  )
  op.create_index(
    op.f("ix_attendance_days_branch_id"),
    "attendance_days",
    ["branch_id", "work_date"],
    unique=False,
  )
  op.create_table(
    "attendance_events",
    sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column("employment_id", sa.BigInteger(), nullable=False),
    sa.Column("kind", sa.Text(), nullable=False),
    sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
    sa.CheckConstraint("kind IN ('check_in', 'check_out')", name="kind_check"),
    sa.ForeignKeyConstraint(["employment_id"], ["employments.id"], ondelete="CASCADE"),
    sa.PrimaryKeyConstraint("id"),
  )
  op.create_index(
    op.f("ix_attendance_events_employment_id"),
    "attendance_events",
    ["employment_id", "occurred_at"],
    unique=False,
  )
  op.create_table(
    "employment_schedules",
    sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column("employment_id", sa.BigInteger(), nullable=False),
    sa.Column("schedule_id", sa.BigInteger(), nullable=False),
    sa.Column("effective_from", sa.Date(), nullable=False),
    sa.Column("effective_to", sa.Date(), nullable=True),
    postgresql.ExcludeConstraint(
      (sa.column("employment_id"), "="),
      (sa.text("daterange(effective_from, effective_to, '[]')"), "&&"),
      using="gist",
      name="employment_schedules_no_overlap",
    ),
    sa.CheckConstraint(
      "effective_to IS NULL OR effective_to >= effective_from", name="effective_check"
    ),
    sa.ForeignKeyConstraint(["employment_id"], ["employments.id"], ondelete="CASCADE"),
    sa.ForeignKeyConstraint(
      ["schedule_id"],
      ["work_schedules.id"],
    ),
    sa.PrimaryKeyConstraint("id"),
  )
  op.create_table(
    "employment_shifts",
    sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column("employment_id", sa.BigInteger(), nullable=False),
    sa.Column("shift_id", sa.BigInteger(), nullable=False),
    sa.Column("weekday", sa.SmallInteger(), nullable=False),
    sa.Column("effective_from", sa.Date(), nullable=False),
    sa.Column("effective_to", sa.Date(), nullable=True),
    postgresql.ExcludeConstraint(
      (sa.column("employment_id"), "="),
      (sa.column("weekday"), "="),
      (sa.text("daterange(effective_from, effective_to, '[]')"), "&&"),
      using="gist",
      name="employment_shifts_one_per_day",
    ),
    sa.CheckConstraint(
      "effective_to IS NULL OR effective_to >= effective_from", name="effective_check"
    ),
    sa.CheckConstraint("weekday BETWEEN 1 AND 7", name="weekday_check"),
    sa.ForeignKeyConstraint(["employment_id"], ["employments.id"], ondelete="CASCADE"),
    sa.ForeignKeyConstraint(
      ["shift_id"],
      ["shifts.id"],
    ),
    sa.PrimaryKeyConstraint("id"),
  )


def downgrade() -> None:
  """Downgrade schema."""
  op.drop_table("employment_shifts")
  op.drop_table("employment_schedules")
  op.drop_index(op.f("ix_attendance_events_employment_id"), table_name="attendance_events")
  op.drop_table("attendance_events")
  op.drop_index(op.f("ix_attendance_days_branch_id"), table_name="attendance_days")
  op.drop_table("attendance_days")
  op.drop_table("work_schedule_days")
  op.drop_index(op.f("ix_employments_user_id"), table_name="employments")
  op.drop_index(op.f("ix_employments_branch_id"), table_name="employments")
  op.drop_index(
    "employments_one_active",
    table_name="employments",
    postgresql_where=sa.text("status = 'active'"),
  )
  op.drop_table("employments")
  op.drop_index(
    "work_schedules_one_default",
    table_name="work_schedules",
    postgresql_where=sa.text("is_default"),
  )
  op.drop_table("work_schedules")
  op.drop_table("shifts")
  op.drop_table("job_titles")
