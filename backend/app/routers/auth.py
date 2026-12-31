from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Cookie, Header, Response
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionDep
from app.errors import ApiError
from app.models import Branch, Company, LoginFailure, RefreshToken, User
from app.schemas import AccessTokenOut, FirstPasswordIn, LoginIn, RegisterIn
from app.security import (
  DUMMY_HASH,
  CurrentUser,
  create_access_token,
  hash_refresh_token,
  new_refresh_token,
  password_hasher,
)

router = APIRouter(prefix="/auth", tags=["auth"])

REFRESH_COOKIE = "kip_refresh"
COOKIE_PATH = "/api/v1/auth"
MAX_LOGIN_FAILURES = 10
LOGIN_FAILURE_WINDOW = timedelta(minutes=15)

RefreshCookie = Annotated[str | None, Cookie(alias=REFRESH_COOKIE)]
UserAgent = Annotated[str | None, Header()]


def set_refresh_cookie(response: Response, token: str) -> None:
  response.set_cookie(
    REFRESH_COOKIE,
    token,
    max_age=settings.refresh_token_days * 24 * 3600,
    path=COOKIE_PATH,
    httponly=True,
    secure=settings.cookie_secure,
    samesite="lax",
  )


def refresh_expiry() -> datetime:
  return datetime.now(UTC) + timedelta(days=settings.refresh_token_days)


def add_device(session: Session, user_id: int, user_agent: str | None) -> str:
  token = new_refresh_token()
  session.add(
    RefreshToken(
      user_id=user_id,
      token_hash=hash_refresh_token(token),
      user_agent=user_agent[:500] if user_agent else None,
      expires_at=refresh_expiry(),
    )
  )
  return token


def reserve_login_attempt(session: Session, email: str) -> None:
  """Count the attempt before checking the password, so parallel guesses cannot pass the limit."""
  session.execute(
    delete(LoginFailure).where(LoginFailure.occurred_at < func.now() - LOGIN_FAILURE_WINDOW)
  )
  attempt = LoginFailure(email=email)
  session.add(attempt)
  session.commit()

  count = session.scalar(select(func.count()).where(LoginFailure.email == email))
  if count is not None and count > MAX_LOGIN_FAILURES:
    # A blocked attempt must not make the wait longer
    session.delete(attempt)
    session.commit()
    raise ApiError(429, "too_many_attempts", "Too many failed logins. Try again later.")


@router.post("/register", status_code=201)
def register(
  body: RegisterIn, response: Response, session: SessionDep, user_agent: UserAgent = None
) -> AccessTokenOut:
  user = User(
    email=body.email,
    password_hash=password_hasher.hash(body.password),
    display_name=body.representative_name,
  )
  session.add(user)
  try:
    session.flush()
  except IntegrityError:
    # The unique index decides, so two requests at once cannot both succeed
    raise ApiError(
      409, "email_taken", "This email already has an account.", {"email": "email_taken"}
    ) from None

  company = Company(
    owner_user_id=user.id,
    name=body.company_name,
    company_type=body.company_type,
    size_range=body.size_range,
    address=body.address,
    representative_name=body.representative_name,
    representative_email=body.email,
    representative_phone=body.phone,
  )
  session.add(company)
  session.flush()
  session.add(Branch(company_id=company.id, name=body.branch_name))
  refresh_token = add_device(session, user.id, user_agent)
  user_id = user.id
  session.commit()

  set_refresh_cookie(response, refresh_token)
  return AccessTokenOut(access_token=create_access_token(user_id))


@router.post("/login")
def login(
  body: LoginIn, response: Response, session: SessionDep, user_agent: UserAgent = None
) -> AccessTokenOut:
  reserve_login_attempt(session, body.email)

  user = session.scalar(select(User).where(User.email == body.email))
  is_valid = password_hasher.verify(body.password, user.password_hash if user else DUMMY_HASH)
  if user is None or not is_valid:
    raise ApiError(401, "wrong_credentials", "Wrong email or password.")

  user_id = user.id
  session.execute(delete(LoginFailure).where(LoginFailure.email == body.email))
  refresh_token = add_device(session, user_id, user_agent)
  session.commit()

  set_refresh_cookie(response, refresh_token)
  return AccessTokenOut(access_token=create_access_token(user_id))


@router.post("/refresh")
def refresh(response: Response, session: SessionDep, token: RefreshCookie = None) -> AccessTokenOut:
  new_token = new_refresh_token()
  # One statement swaps the token, so an old token can be used only once
  user_id = session.scalar(
    update(RefreshToken)
    .where(
      RefreshToken.token_hash == hash_refresh_token(token or ""),
      RefreshToken.revoked_at.is_(None),
      RefreshToken.expires_at > func.now(),
    )
    .values(token_hash=hash_refresh_token(new_token), expires_at=refresh_expiry())
    .returning(RefreshToken.user_id)
  )
  if user_id is None:
    raise ApiError(401, "not_authenticated", "Sign in first.")
  session.commit()

  set_refresh_cookie(response, new_token)
  return AccessTokenOut(access_token=create_access_token(user_id))


@router.post("/logout", status_code=204)
def logout(response: Response, session: SessionDep, token: RefreshCookie = None) -> None:
  if token:
    session.execute(
      update(RefreshToken)
      .where(
        RefreshToken.token_hash == hash_refresh_token(token), RefreshToken.revoked_at.is_(None)
      )
      .values(revoked_at=func.now())
    )
    session.commit()
  response.delete_cookie(REFRESH_COOKIE, path=COOKIE_PATH)


@router.put("/first-password", status_code=204)
def set_first_password(
  body: FirstPasswordIn, user: CurrentUser, session: SessionDep, token: RefreshCookie = None
) -> None:
  """Replaces the temporary password someone else chose. It never asks for the old one,
  so it only works until the person has a password of their own."""
  session.refresh(user, with_for_update=True)
  if not user.must_change_password:
    raise ApiError(409, "password_already_set", "This account already has its own password.")
  if password_hasher.verify(body.password, user.password_hash):
    raise ApiError(
      422, "invalid_input", "Choose a different password.", {"password": "same_password"}
    )

  user.password_hash = password_hasher.hash(body.password)
  user.must_change_password = False
  # Whoever handed over the temporary password may still be signed in with it
  session.execute(
    update(RefreshToken)
    .where(
      RefreshToken.user_id == user.id,
      RefreshToken.token_hash != hash_refresh_token(token or ""),
      RefreshToken.revoked_at.is_(None),
    )
    .values(revoked_at=func.now())
  )
  session.commit()
