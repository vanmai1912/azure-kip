"""create accounts companies branches

Revision ID: 20261230142838
Revises:
Create Date: 2026-12-30 14:28:48.403404

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "20261230142838"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
  """Upgrade schema."""
  # Case-insensitive text for emails. On Azure, allow it in azure.extensions first.
  op.execute("CREATE EXTENSION IF NOT EXISTS citext")
  op.create_table(
    "login_failures",
    sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column("email", postgresql.CITEXT(), nullable=False),
    sa.Column(
      "occurred_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    ),
    sa.PrimaryKeyConstraint("id"),
  )
  op.create_index(op.f("ix_login_failures_email"), "login_failures", ["email"], unique=False)
  op.create_index(
    op.f("ix_login_failures_occurred_at"), "login_failures", ["occurred_at"], unique=False
  )
  op.create_table(
    "users",
    sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column("email", postgresql.CITEXT(), nullable=False),
    sa.Column("password_hash", sa.Text(), nullable=False),
    sa.Column("display_name", sa.Text(), nullable=False),
    sa.Column("locale", sa.Text(), server_default="vi", nullable=False),
    sa.Column("must_change_password", sa.Boolean(), server_default="false", nullable=False),
    sa.Column("is_platform_admin", sa.Boolean(), server_default="false", nullable=False),
    sa.Column(
      "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    ),
    sa.Column(
      "updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    ),
    sa.PrimaryKeyConstraint("id"),
    sa.UniqueConstraint("email"),
  )
  op.create_table(
    "companies",
    sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column("owner_user_id", sa.BigInteger(), nullable=False),
    sa.Column("name", sa.Text(), nullable=False),
    sa.Column("company_type", sa.Text(), nullable=True),
    sa.Column("size_range", sa.Text(), nullable=True),
    sa.Column("address", sa.Text(), nullable=True),
    sa.Column("representative_name", sa.Text(), nullable=False),
    sa.Column("representative_email", postgresql.CITEXT(), nullable=False),
    sa.Column("representative_phone", sa.Text(), nullable=True),
    sa.Column("timezone", sa.Text(), server_default="Asia/Ho_Chi_Minh", nullable=False),
    sa.Column("check_in_method", sa.Text(), server_default="gps", nullable=False),
    sa.Column("onboarding_step", sa.Text(), server_default="schedule", nullable=False),
    sa.Column(
      "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    ),
    sa.Column(
      "updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    ),
    sa.CheckConstraint(
      "check_in_method IN ('gps_and_network', 'gps', 'network')", name="check_in_method_check"
    ),
    sa.CheckConstraint(
      "onboarding_step IN ('schedule', 'holiday', 'task_category', 'job_title', 'leave', 'check_in_method', 'gps', 'network', 'done')",
      name="onboarding_step_check",
    ),
    sa.ForeignKeyConstraint(
      ["owner_user_id"],
      ["users.id"],
    ),
    sa.PrimaryKeyConstraint("id"),
  )
  op.create_index(op.f("ix_companies_owner_user_id"), "companies", ["owner_user_id"], unique=False)
  op.create_table(
    "refresh_tokens",
    sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column("user_id", sa.BigInteger(), nullable=False),
    sa.Column("token_hash", sa.Text(), nullable=False),
    sa.Column("user_agent", sa.Text(), nullable=True),
    sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
    sa.Column(
      "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    ),
    sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    sa.PrimaryKeyConstraint("id"),
    sa.UniqueConstraint("token_hash"),
  )
  op.create_index(op.f("ix_refresh_tokens_user_id"), "refresh_tokens", ["user_id"], unique=False)
  op.create_table(
    "branches",
    sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
    sa.Column("company_id", sa.BigInteger(), nullable=False),
    sa.Column("name", sa.Text(), nullable=False),
    sa.Column("area_name", sa.Text(), nullable=True),
    sa.Column("phone", sa.Text(), nullable=True),
    sa.Column("address", sa.Text(), nullable=True),
    sa.Column(
      "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    ),
    sa.ForeignKeyConstraint(["company_id"], ["companies.id"], ondelete="CASCADE"),
    sa.PrimaryKeyConstraint("id"),
    sa.UniqueConstraint("company_id", "name"),
  )


def downgrade() -> None:
  """Downgrade schema."""
  op.drop_table("branches")
  op.drop_index(op.f("ix_refresh_tokens_user_id"), table_name="refresh_tokens")
  op.drop_table("refresh_tokens")
  op.drop_index(op.f("ix_companies_owner_user_id"), table_name="companies")
  op.drop_table("companies")
  op.drop_table("users")
  op.drop_index(op.f("ix_login_failures_occurred_at"), table_name="login_failures")
  op.drop_index(op.f("ix_login_failures_email"), table_name="login_failures")
  op.drop_table("login_failures")
