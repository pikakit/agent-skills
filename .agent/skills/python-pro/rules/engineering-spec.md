---
title: Python Service Architecture Decision
summary: Choose Django for integrated data-backed apps or FastAPI for typed ASGI APIs, standardize on uv, ruff, and ty/pyright, isolate blocking work, and validate every external boundary.
kind: decision
impact: high
tags: [python, architecture, runtime]
applies_to: [python, containers, serverless]
last_reviewed: "2026-12-30"
sources:
  - title: Python 3 Documentation
    url: https://docs.python.org/3/
  - title: Python asyncio Documentation
    url: https://docs.python.org/3/library/asyncio.html
---

# Python Service Architecture Decision

## Decision

Choose Django for an integrated data-backed product, FastAPI for a typed ASGI API, and a standard-library or CLI entry point for narrow utilities. Manage environments with `uv` + `pyproject.toml` + `uv.lock`, lint/format with `ruff`, type-check with `ty` or `pyright`, validate external payloads with Pydantic v2, isolate blocking/CPU work off the event loop, and bind lifecycle resources in `lifespan`.

## Use When

- Starting or restructuring a Python web service, async worker, or operational tool.
- Selecting a framework, async model, `src/` package layout, or validation boundary.
- Hardening PEP 695 typing, locked dependency management, tests, and lifecycle shutdown.

## Avoid When

- A simple script does not need a web framework.
- CPU-bound parallelism is expected to scale through `asyncio` alone without process pools or native extensions.
- The existing platform mandates a supported framework and migration cost outweighs benefit.

## Trade-offs

- Django supplies cohesive admin/ORM/auth conventions but adds weight for narrow JSON APIs.
- FastAPI aligns cleanly with typed ASGI contracts and Pydantic v2 but requires explicit persistence and job-queue selection.
- Async improves I/O concurrency but stalls completely if blocking libraries run inside `async def`.

## Verification

Run `uv sync --locked`, `uv run ruff check`, `uv run ty check` (or `pyright`), `uv run pytest`, dependency audit, and migration checks. Test invalid input, cancellation, downstream timeout, startup failure, signal shutdown, and rollback with redacted diagnostics.
