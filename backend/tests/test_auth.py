from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.database import engine
from main import app

COMPANY = {
  "company_name": "Cà phê Sương Mai",
  "branch_name": "Lê Lợi",
  "company_type": "food",
  "size_range": "under_10",
  "address": "12 Lê Lợi, Quận 1",
  "representative_name": "Nguyễn Thu Hà",
  "phone": "0901 234 567",
  "email": "ha@example.com",
  "password": "matkhau-dai-1",
}
LOGIN = {"email": COMPANY["email"], "password": COMPANY["password"]}


def register(client, **changes):
  return client.post("/api/v1/auth/register", json=COMPANY | changes)


def read_me(client, token):
  return client.get("/api/v1/me", headers={"Authorization": f"Bearer {token}"})


def scalar(sql):
  with engine.connect() as connection:
    return connection.scalar(text(sql))


def test_register_creates_account_company_and_branch(client):
  response = register(client)

  assert response.status_code == 201
  me = read_me(client, response.json()["access_token"]).json()
  assert me["email"] == "ha@example.com"
  assert me["display_name"] == "Nguyễn Thu Hà"
  [workplace] = me["workplaces"]
  assert (workplace["company_name"], workplace["branch_name"], workplace["role"]) == (
    "Cà phê Sương Mai",
    "Lê Lợi",
    "owner",
  )
  assert scalar("SELECT password_hash FROM users").startswith("$argon2")


def test_register_allows_empty_optional_fields(client):
  assert register(client, address=None, phone=None).status_code == 201


def test_register_rejects_used_email_in_any_case(client):
  register(client)

  response = register(client, email="HA@Example.com", company_name="Khác")

  assert response.status_code == 409
  assert response.json()["fields"] == {"email": "email_taken"}
  assert scalar("SELECT count(*) FROM companies") == 1


def test_register_twice_at_once_creates_one_account():
  with ThreadPoolExecutor(5) as pool:
    codes = list(pool.map(lambda _: register(TestClient(app)).status_code, range(5)))

  assert sorted(codes) == [201, 409, 409, 409, 409]
  assert scalar("SELECT count(*) FROM companies") == 1


@pytest.mark.parametrize(
  ("field", "value"),
  [
    ("company_name", "   "),
    ("company_name", "a\x00b"),
    ("company_type", "unknown"),
    ("email", "not-an-email"),
    ("phone", "abc"),
    ("password", "short"),
  ],
)
def test_register_reports_the_invalid_field(client, field, value):
  response = register(client, **{field: value})

  assert response.status_code == 422
  assert response.json()["code"] == "invalid_input"
  assert list(response.json()["fields"]) == [field]
  assert scalar("SELECT count(*) FROM users") == 0


def test_validation_error_does_not_echo_the_password(client):
  assert "bimat" not in register(client, password="bimat").text


def test_login_ignores_email_case(client):
  register(client)

  response = client.post("/api/v1/auth/login", json=LOGIN | {"email": "HA@example.com"})

  assert response.status_code == 200
  assert read_me(client, response.json()["access_token"]).status_code == 200


def test_login_answers_the_same_for_unknown_email_and_wrong_password(client):
  register(client)

  wrong = client.post("/api/v1/auth/login", json=LOGIN | {"password": "sai"})
  unknown = client.post("/api/v1/auth/login", json=LOGIN | {"email": "khong-co@example.com"})

  assert wrong.status_code == unknown.status_code == 401
  assert wrong.json() == unknown.json()


def test_login_is_blocked_after_ten_failures_then_opens_again(client):
  register(client)
  for _ in range(10):
    assert client.post("/api/v1/auth/login", json=LOGIN | {"password": "sai"}).status_code == 401

  assert client.post("/api/v1/auth/login", json=LOGIN).status_code == 429

  with engine.begin() as connection:
    connection.execute(
      text("UPDATE login_failures SET occurred_at = now() - interval '16 minutes'")
    )
  assert client.post("/api/v1/auth/login", json=LOGIN).status_code == 200


def test_successful_login_clears_failures(client):
  register(client)
  for _ in range(9):
    client.post("/api/v1/auth/login", json=LOGIN | {"password": "sai"})

  assert client.post("/api/v1/auth/login", json=LOGIN).status_code == 200
  assert scalar("SELECT count(*) FROM login_failures") == 0


def test_refresh_token_works_once(client):
  register(client)
  old_token = client.cookies["kip_refresh"]

  response = client.post("/api/v1/auth/refresh")

  assert response.status_code == 200
  assert client.cookies["kip_refresh"] != old_token
  replay = TestClient(app, cookies={"kip_refresh": old_token}).post("/api/v1/auth/refresh")
  assert replay.status_code == 401


def test_refresh_cookie_is_hidden_from_scripts(client):
  header = register(client).headers["set-cookie"]

  assert "HttpOnly" in header
  assert "SameSite=lax" in header
  assert "Path=/api/v1/auth" in header


def test_logout_ends_only_this_device(client):
  register(client)
  other = TestClient(app)
  other.post("/api/v1/auth/login", json=LOGIN)
  token = client.cookies["kip_refresh"]

  assert client.post("/api/v1/auth/logout").status_code == 204

  replay = TestClient(app, cookies={"kip_refresh": token}).post("/api/v1/auth/refresh")
  assert replay.status_code == 401
  assert other.post("/api/v1/auth/refresh").status_code == 200


def test_expired_refresh_token_is_rejected(client):
  register(client)
  with engine.begin() as connection:
    connection.execute(text("UPDATE refresh_tokens SET expires_at = now() - interval '1 second'"))

  assert client.post("/api/v1/auth/refresh").status_code == 401


def test_me_needs_a_valid_token(client):
  assert client.get("/api/v1/me").status_code == 401
  assert read_me(client, "abc").status_code == 401


def test_me_shows_only_own_companies(client):
  register(client)
  other = register(client, email="nam@example.com", company_name="Tiệm sách Góc Phố")

  workplaces = read_me(client, other.json()["access_token"]).json()["workplaces"]

  assert [item["company_name"] for item in workplaces] == ["Tiệm sách Góc Phố"]
