from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
  """Read from environment variables; the app refuses to start if one is missing."""

  # Keep the database password out of startup error logs
  model_config = SettingsConfigDict(hide_input_in_errors=True)

  database_url: str
  jwt_secret: str = Field(min_length=32)
  access_token_minutes: int = 15
  refresh_token_days: int = 30
  # Must stay true in production. Local http needs false, or Safari drops the cookie.
  cookie_secure: bool = True


settings = Settings()
