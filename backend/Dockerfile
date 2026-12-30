# Production image
FROM ghcr.io/astral-sh/uv:python3.13-trixie-slim AS build
WORKDIR /code
ENV UV_PROJECT_ENVIRONMENT=/opt/venv UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev

FROM python:3.13-slim-trixie
WORKDIR /code
ENV PATH="/opt/venv/bin:$PATH" PYTHONUNBUFFERED=1
RUN useradd --create-home app
COPY --from=build /opt/venv /opt/venv
COPY . .
USER app
EXPOSE 8000
CMD ["fastapi", "run", "main.py", "--port", "8000"]
