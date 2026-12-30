---
title: Python Testing Patterns with pytest and ASGI
summary: Test Python services with pytest, isolated fixtures, httpx ASGITransport for FastAPI, dependency_overrides cleanup, and boundary-only mocking under uv run pytest.
kind: reference
impact: high
tags: [python, testing, pytest, reliability]
applies_to: [python, backend]
last_reviewed: "2026-12-30"
sources:
  - title: Python unittest.mock Documentation
    url: https://docs.python.org/3/library/unittest.html
  - title: pytest Documentation
    url: https://docs.pytest.org/en/stable/
---

# Python Testing Patterns with pytest and ASGI

## Guidance

### 1. Testing Layers

| Layer | Focus | Tools |
|---|---|---|
| **Unit** | Pure domain rules, parsers, state transitions | `pytest` |
| **Integration** | ASGI routes, validation, DI, real test DB transactions | `pytest` + `httpx.AsyncClient(transport=ASGITransport(app=app))` |
| **Contract / E2E** | Migrations, auth, external HTTP fakes (`respx`), shutdown | `pytest` + isolated DB container |

### 2. FastAPI ASGI Integration Pattern (Clean Override Teardown)

Always clear `app.dependency_overrides` inside fixture teardown so overrides never bleed across test modules:

```python
from collections.abc import AsyncGenerator
import pytest
from httpx import ASGITransport, AsyncClient
from myapp.dependencies import get_db
from myapp.main import app

@pytest.fixture
async def client(test_session) -> AsyncGenerator[AsyncClient, None]:
    async def override_db():
        yield test_session

    app.dependency_overrides[get_db] = override_db
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as ac:
            yield ac
    finally:
        app.dependency_overrides.clear()

async def test_create_user_and_not_found(client: AsyncClient) -> None:
    created = await client.post("/api/v1/users/", json={"email": "a@example.com", "name": "Ada"})
    assert created.status_code == 201
    assert created.json()["email"] == "a@example.com"

    missing = await client.get("/api/v1/users/99999")
    assert missing.status_code == 404
```

### 3. Boundary-Only Mocking and `pyproject.toml` Config

Mock only external I/O boundaries (third-party payment/email APIs, clocks) with `AsyncMock` or `respx`, never internal service methods under test.

```toml
[tool.pytest.ini_options]
asyncio_mode = "auto"
testpaths = ["tests"]
addopts = "-v --tb=short --strict-markers"
markers = [
    "slow: long-running tests",
    "integration: tests requiring database or external fixtures",
]
```

Run deterministically via `uv run pytest`, `uv run pytest -x`, or `uv run pytest -m "not slow"`.

### 4. Anti-Patterns

| Don't | Do |
|---|---|
| Mutate `app.dependency_overrides` globally without cleanup | Scope overrides in a `try/finally` fixture |
| Call FastAPI route functions directly (bypasses Pydantic/DI) | Exercise routes through `ASGITransport` |
| Mock every internal class | Mock only external network/clock boundaries |
| Share mutable database rows across tests | Roll back per-test transaction or isolate fixtures |
