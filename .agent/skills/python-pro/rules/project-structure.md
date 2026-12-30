---
title: Python Project Structure with uv, pyproject.toml, and Ruff
summary: Standardize Python repositories on uv, pyproject.toml, uv.lock, PEP 735 dependency groups, src/ package layout, and ruff lint/format configuration instead of raw pip and requirements.txt.
kind: reference
impact: standard
tags: [python, packaging, uv, ruff, pyproject]
applies_to: [python]
last_reviewed: "2026-12-30"
sources:
  - title: Python Packaging Guide for pyproject.toml
    url: https://packaging.python.org/en/latest/guides/writing-pyproject-toml/
  - title: Astral uv Documentation
    url: https://docs.astral.sh/uv/
  - title: Astral Ruff Documentation
    url: https://docs.astral.sh/ruff/
---

# Python Project Structure with uv, pyproject.toml, and Ruff

## Guidance

### 1. Canonical Tooling (`uv` + `pyproject.toml` + `uv.lock` + `ruff`)

Replace ad-hoc `venv` + `pip` + `requirements.txt` + `flake8`/`black`/`isort` setups with a single `pyproject.toml`, deterministic `uv.lock`, and `ruff`:

```toml
[project]
name = "myapp"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = [
    "fastapi>=0.115",
    "uvicorn[standard]>=0.34",
    "pydantic>=2.10",
    "pydantic-settings>=2.7",
    "sqlalchemy[asyncio]>=2.0",
]

[dependency-groups]
dev = [
    "pytest>=8.3",
    "pytest-asyncio>=0.25",
    "httpx>=0.28",
    "ruff>=0.9",
    "ty>=0.0.1a1",
]

[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[tool.ruff]
line-length = 100
target-version = "py312"

[tool.ruff.lint]
select = ["E", "F", "I", "UP", "B", "SIM", "ASYNC"]
```

Core workflow commands:
- `uv sync --locked` (CI/Docker reproducible install from `uv.lock`)
- `uv run ruff check .` and `uv run ruff format --check .`
- `uv run ty check` (or `uv run pyright`)
- `uv run pytest`

### 2. Recommended `src/` Package Layout

Use a `src/` layout so tests always import the installed distribution rather than accidentally shadowing modules from the repository root:

```text
myapp/
├── src/
│   └── myapp/
│       ├── __init__.py
│       ├── main.py           # App entry point + lifespan
│       ├── config.py         # Pydantic Settings
│       ├── dependencies.py   # Annotated DI aliases
│       ├── users/            # Feature vertical slice (or models/schemas/routes/services)
│       │   ├── models.py
│       │   ├── schemas.py
│       │   ├── routes.py
│       │   └── service.py
│       └── core/
│           ├── database.py
│           ├── security.py
│           └── exceptions.py
├── tests/
│   ├── conftest.py
│   └── users/
├── alembic/                  # Database migrations
├── pyproject.toml
├── uv.lock                   # Committed lockfile
└── .env.example
```

### 3. Background Task Queue Selection

| Solution | Best For | Async Native | Persistent Broker |
|---|---|:---:|:---:|
| **FastAPI `BackgroundTasks`** | Lightweight post-response side effects (non-critical) | Yes | No |
| **Taskiq / ARQ** | Asyncio-native jobs on Redis/NATS/RabbitMQ | Yes | Yes |
| **Celery / Dramatiq** | Mature distributed workflows and retries | Worker threads/gevent | Yes |

### 4. Anti-Patterns

| Don't | Do |
|---|---|
| Unpinned `requirements.txt` + manual `pip install` | `pyproject.toml` + committed `uv.lock` + `uv sync --locked` |
| Separate `black` + `isort` + `flake8` configs | Unified `ruff check` + `ruff format` in `pyproject.toml` |
| Flat root dump importing implicitly from CWD | `src/<package>/` layout with explicit `__init__.py` |
| Hardcoded secrets in `config.py` / `settings.py` | `pydantic-settings` reading environment / Secret Manager |
