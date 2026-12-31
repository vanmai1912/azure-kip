from fastapi import FastAPI
from sqlalchemy import text

from app.database import SessionDep
from app.errors import register_error_handlers
from app.routers import attendance, auth, company_setup, employees, me, my_attendance

app = FastAPI(title="Kip API")
register_error_handlers(app)
for module in (auth, me, attendance, company_setup, employees, my_attendance):
  app.include_router(module.router, prefix="/api/v1")


@app.get("/healthz")
@app.get("/api/healthz")
def healthz() -> dict[str, str]:
  """The process is alive. The second path can be reached through the web app."""
  return {"status": "ok"}


@app.get("/readyz")
def readyz(session: SessionDep) -> dict[str, str]:
  """The database can be reached."""
  session.execute(text("SELECT 1"))
  return {"status": "ok"}
