import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash

from app.config import settings
from app.database import SessionDep
from app.errors import ApiError
from app.models import User

ALGORITHM = "HS256"

password_hasher = PasswordHash.recommended()
# Verified when the email is unknown, so both cases take the same time
DUMMY_HASH = password_hasher.hash("not-a-real-password")

bearer = HTTPBearer(auto_error=False)


def create_access_token(user_id: int) -> str:
  expires_at = datetime.now(UTC) + timedelta(minutes=settings.access_token_minutes)
  return jwt.encode(
    {"sub": str(user_id), "exp": expires_at}, settings.jwt_secret, algorithm=ALGORITHM
  )


def new_refresh_token() -> str:
  return secrets.token_urlsafe(32)


# Read aloud or copied by hand, so without the characters people mix up: 0 o 1 l i
TEMPORARY_PASSWORD_LETTERS = "abcdefghjkmnpqrstuvwxyz23456789"


def new_temporary_password() -> str:
  groups = ("".join(secrets.choice(TEMPORARY_PASSWORD_LETTERS) for _ in range(4)) for _ in range(3))
  return "-".join(groups)


def hash_refresh_token(token: str) -> str:
  # The token is already random, so a fast hash is enough
  return hashlib.sha256(token.encode()).hexdigest()


def get_current_user(
  session: SessionDep, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]
) -> User:
  unauthorized = ApiError(401, "not_authenticated", "Sign in first.")
  if credentials is None:
    raise unauthorized
  try:
    claims = jwt.decode(
      credentials.credentials,
      settings.jwt_secret,
      algorithms=[ALGORITHM],
      options={"require": ["sub", "exp"]},
    )
    user = session.get(User, int(claims["sub"]))
  except (jwt.InvalidTokenError, ValueError):
    raise unauthorized from None
  if user is None:
    raise unauthorized
  return user


CurrentUser = Annotated[User, Depends(get_current_user)]
