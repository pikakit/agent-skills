# Python Pro Agent Rules

> Generated from 8 source rules for python-pro v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | reference | [Python Async and Cancellation Patterns](rules/async-patterns.md) | Use asyncio.TaskGroup, asyncio.timeout(), async-native drivers, and ProcessPoolExecutor via get_running_loop() for CPU work while preventing blocking calls inside async def handlers. |
| high | reference | [Django Service Patterns](rules/django-patterns.md) | Keep Django domain queries in custom managers, eliminate N+1 queries with select_related/prefetch_related, split environment settings cleanly, and deploy async views under ASGI. |
| high | decision | [Python Service Architecture Decision](rules/engineering-spec.md) | Choose Django for integrated data-backed apps or FastAPI for typed ASGI APIs, standardize on uv, ruff, and ty/pyright, isolate blocking work, and validate every external boundary. |
| high | reference | [FastAPI Service Patterns and SQLAlchemy 2.0 Async](rules/fastapi-patterns.md) | Use Annotated dependency aliases, clean async-with DB session generators without redundant close(), lifespan context managers, and SQLAlchemy 2.0 Mapped/mapped_column models in FastAPI. |
| high | reference | [Python Framework Selection](rules/framework-selection.md) | Choose FastAPI for typed ASGI APIs, Django for integrated data-backed web apps with admin/ORM/auth, and Flask or stdlib scripts for minimal tools based on product constraints. |
| high | reference | [Python Testing Patterns with pytest and ASGI](rules/testing-patterns.md) | Test Python services with pytest, isolated fixtures, httpx ASGITransport for FastAPI, dependency_overrides cleanup, and boundary-only mocking under uv run pytest. |
| high | reference | [Python Type Contracts, PEP 695 Generics, and Pydantic v2](rules/type-hints.md) | Use Python 3.12+ PEP 695 type parameters, built-in generics, strict ty or pyright checking, and Pydantic v2 boundary models with ConfigDict and field_validator instead of legacy typing or v1 APIs. |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | reference | [Python Project Structure with uv, pyproject.toml, and Ruff](rules/project-structure.md) | Standardize Python repositories on uv, pyproject.toml, uv.lock, PEP 735 dependency groups, src/ package layout, and ruff lint/format configuration instead of raw pip and requirements.txt. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
