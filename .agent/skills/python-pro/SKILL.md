---
name: python-pro
description: This skill should be used when the user asks to "build a Python service", "choose FastAPI or Django", "type a Python project", "design asyncio code", or "test a Python backend". Do not use it for Node.js or general agent orchestration.
metadata:
  id: python-pro
  schema_version: "2.0.0"
  type: knowledge
  category: backend
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["build a Python service", "choose FastAPI or Django", "type a Python project", "design asyncio code", "test a Python backend"]
  negative_triggers: ["build a Node.js service", "orchestrate AI agents", "design a database schema"]
  coordinates_with: [api-architect, test-architect, data-modeler, problem-checker]
  capabilities: [framework-selection, typed-python, async-design, service-architecture, testing]
  platforms: [python, containers, serverless]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Python Backend Engineering

Build typed, observable Python 3.12+ systems with `uv`, `ruff`, `ty`/`pyright`, Pydantic v2, SQLAlchemy 2.0, and explicit ownership of blocking work and lifecycle state.

## Workflow

1. Confirm the supported Python version (`>=3.12`), `uv` + `pyproject.toml` + `uv.lock` packaging, deployment target, and concurrency model.
2. Choose a framework from product requirements rather than popularity.
3. Isolate transport, domain, persistence, and integration boundaries.
4. Validate external data at entry points with Pydantic v2 and type public interfaces using PEP 695 syntax.
5. Keep blocking work outside the event loop; add `asyncio.timeout()` deadlines and cancellation to I/O.
6. Define structured errors, logging, metrics, `lifespan` startup/shutdown, and rollback behavior.
7. Test behavior at unit, integration, and ASGI/contract boundaries with `pytest`.

## LLM Red Flags

- Calling blocking I/O (`requests`, sync SQLAlchemy/psycopg2, `time.sleep()`) inside `async def` handlers (stalls the entire event loop).
- Using mutable default arguments (`def add(items: list[str] = []):`) instead of `None` sentinels or `field(default_factory=list)`.
- Reaching for raw `pip install` / unpinned `requirements.txt` instead of `uv` + `pyproject.toml` + `uv.lock` + `ruff`.
- Emitting Pydantic v1 APIs (`.dict()`, `.parse_obj()`, `@validator`, `class Config`) in Pydantic v2 codebases.
- Calling redundant `await session.close()` inside `async with async_session_maker() as session:` or omitting `Annotated[T, Depends(...)]`.
- Using deprecated `@app.on_event("startup")` or `asyncio.get_event_loop()` instead of `lifespan` and `asyncio.get_running_loop()`.

## Routing

| Concern | Read |
|---|---|
| Framework decision | [framework-selection.md](rules/framework-selection.md) |
| Package boundaries (`uv`, `pyproject.toml`, `ruff`) | [project-structure.md](rules/project-structure.md) |
| Async and cancellation | [async-patterns.md](rules/async-patterns.md) |
| FastAPI (`Annotated`, `lifespan`, SQLAlchemy 2.0) | [fastapi-patterns.md](rules/fastapi-patterns.md) |
| Django | [django-patterns.md](rules/django-patterns.md) |
| Type contracts (PEP 695, `ty`/`pyright`, Pydantic v2) | [type-hints.md](rules/type-hints.md) |
| Tests | [testing-patterns.md](rules/testing-patterns.md) |
| Cross-cutting gate | [engineering-spec.md](rules/engineering-spec.md) |

## Release Gate

Require locked dependencies (`uv.lock`), `ruff` lint/format, strict type checking (`ty` or `pyright`), deterministic `pytest` runs, migration review, timeouts on external I/O, graceful shutdown, and redacted diagnostics.
