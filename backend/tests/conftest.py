import os

import psycopg
import pytest
from sqlalchemy.engine import make_url

# Tests use their own database next to the development one
SERVER_URL = make_url(
  os.environ.get("DATABASE_URL", "postgresql+psycopg://kip:kip@localhost:5432/kip")
)
TEST_URL = SERVER_URL.set(database="kip_test")

os.environ["DATABASE_URL"] = TEST_URL.render_as_string(hide_password=False)
os.environ["JWT_SECRET"] = "test-secret-that-is-long-enough-for-hs256"
os.environ["COOKIE_SECURE"] = "false"

from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from alembic import command  # noqa: E402
from app.clock import get_now  # noqa: E402
from app.database import engine  # noqa: E402
from main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def database():
  admin_url = SERVER_URL.set(drivername="postgresql").render_as_string(hide_password=False)
  with psycopg.connect(admin_url, autocommit=True) as connection:
    connection.execute("DROP DATABASE IF EXISTS kip_test WITH (FORCE)")
    connection.execute("CREATE DATABASE kip_test")
  command.upgrade(Config("alembic.ini"), "head")


@pytest.fixture(autouse=True)
def clean_tables(database):
  yield
  with engine.begin() as connection:
    connection.execute(text("TRUNCATE users, login_failures RESTART IDENTITY CASCADE"))


@pytest.fixture
def client():
  return TestClient(app)


@pytest.fixture
def clock():
  """Set `clock.now` to choose the server time."""

  class Clock:
    now = None

  app.dependency_overrides[get_now] = lambda: Clock.now
  yield Clock
  app.dependency_overrides.pop(get_now)
