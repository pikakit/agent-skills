---
title: Python Framework Selection
summary: Choose FastAPI for typed ASGI APIs, Django for integrated data-backed web apps with admin/ORM/auth, and Flask or stdlib scripts for minimal tools based on product constraints.
kind: reference
impact: high
tags: [python, framework, decision]
applies_to: [python, backend]
last_reviewed: "2026-12-30"
sources:
  - title: FastAPI Documentation
    url: https://fastapi.tiangolo.com/
  - title: Django Documentation
    url: https://docs.djangoproject.com/en/stable/
---

# Python Framework Selection

## Guidance

### 1. Decision Tree

```text
What are you building?
├── Typed API / microservice / AI serving → FastAPI (ASGI + Pydantic v2 + OpenAPI)
├── Full-stack product / CMS / admin / ORM → Django (+ DRF or Django Ninja for APIs)
├── Minimal internal tool or simple sync app → Flask (WSGI) or stdlib
└── CLI / batch script → Click / Typer / stdlib argparse (no web framework)
```

Respect explicit user or organizational framework constraints; record rejected alternatives and migration cost when proposing a switch.

### 2. Capability Comparison

| Factor | FastAPI | Django | Flask |
|---|---|---|---|
| **Best for** | Typed APIs, async microservices, AI endpoints | Integrated web apps, admin, ORM, auth | Lightweight sync apps and prototypes |
| **Server protocol** | ASGI native (`uvicorn`) | WSGI + ASGI (5.x async views/ORM) | WSGI (async via extensions) |
| **Validation & OpenAPI** | Built-in Pydantic v2 + auto OpenAPI | Django Forms / DRF / `drf-spectacular` | Explicit library choice |
| **ORM & Migrations** | Bring your own (SQLAlchemy 2.0 + Alembic) | Built-in ORM + migrations | Bring your own |
| **Admin & Auth** | Explicit composition | Built-in battle-tested admin + auth | Extensions |

### 3. Minimal Vertical Slices

```python
# FastAPI (ASGI): uv run uvicorn myapp.main:app --reload
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()

class Item(BaseModel):
    name: str
    price: float

@app.post("/items", status_code=201)
async def create_item(item: Item) -> Item:
    return item
```

### 4. Anti-Patterns

| Don't | Do |
|---|---|
| Default to Django for a narrow stateless JSON proxy | Use FastAPI with Pydantic v2 |
| Rebuild Django admin, auth, and migrations from scratch in FastAPI | Use Django when integrated back-office capabilities dominate |
| Pick a framework from unsourced synthetic benchmarks | Measure a thin vertical slice with real DB/auth/validation |
