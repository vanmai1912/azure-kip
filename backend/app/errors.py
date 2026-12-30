from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class ApiError(Exception):
  """Every error leaves the API as {code, message, fields}. The frontend relies on `code`."""

  def __init__(self, status: int, code: str, message: str, fields: dict[str, str] | None = None):
    self.status = status
    self.code = code
    self.message = message
    self.fields = fields or {}


def error_response(error: ApiError) -> JSONResponse:
  body = {"code": error.code, "message": error.message, "fields": error.fields}
  return JSONResponse(body, status_code=error.status)


def register_error_handlers(app: FastAPI) -> None:
  @app.exception_handler(ApiError)
  def handle_api_error(_: Request, error: ApiError) -> JSONResponse:
    return error_response(error)

  @app.exception_handler(RequestValidationError)
  def handle_validation_error(_: Request, error: RequestValidationError) -> JSONResponse:
    # Send the rule that failed, never the submitted value: it may be a password
    fields = {str(item["loc"][-1]): item["type"] for item in error.errors()}
    return error_response(ApiError(422, "invalid_input", "Some fields are not valid.", fields))
