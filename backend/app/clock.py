from datetime import UTC, datetime
from typing import Annotated

from fastapi import Depends


def get_now() -> datetime:
  """The server's clock decides every check-in time. Tests replace this function."""
  return datetime.now(UTC)


NowDep = Annotated[datetime, Depends(get_now)]
