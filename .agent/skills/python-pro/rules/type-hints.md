---
title: Python Type Contracts, PEP 695 Generics, and Pydantic v2
summary: Use Python 3.12+ PEP 695 type parameters, built-in generics, strict ty or pyright checking, and Pydantic v2 boundary models with ConfigDict and field_validator instead of legacy typing or v1 APIs.
kind: reference
impact: high
tags: [python, typing, pep-695, pydantic, ty]
applies_to: [python]
last_reviewed: "2026-12-30"
sources:
  - title: Python typing Module Documentation
    url: https://docs.python.org/3/library/typing.html
  - title: Python 3.12 PEP 695 Type Parameter Syntax
    url: https://docs.python.org/3/whatsnew/3.12.html#pep-695-type-parameter-syntax
  - title: Pydantic v2 Documentation
    url: https://docs.pydantic.dev/latest/
  - title: Astral ty Type Checker Documentation
    url: https://docs.astral.sh/ty/
---

# Python Type Contracts, PEP 695 Generics, and Pydantic v2

## Guidance

### 1. Python 3.12+ PEP 695 Type Syntax

Use built-in generics (`list`, `dict`, `X | None`) and PEP 695 inline type parameters (`[T]`) instead of manual `TypeVar` / `Generic` boilerplate:

```python
from collections.abc import Callable, Sequence

# PEP 695 type alias statement (lazy evaluation, clean generics)
type JsonMap[V] = dict[str, V]

# PEP 695 generic function — no TypeVar declaration required
def first[T](items: Sequence[T]) -> T | None:
    return items[0] if items else None

# PEP 695 generic class with bound
class Repository[T]:
    def __init__(self, model: type[T]) -> None:
        self.model = model

    async def get(self, entity_id: int) -> T | None: ...
    async def list(self, limit: int = 20) -> list[T]: ...

def apply[A, B](fn: Callable[[A], B], value: A) -> B:
    return fn(value)
```

### 2. Strict Static Type Checking (`ty` / `pyright`)

Run `ty check` (Astral's fast Rust type checker) or `pyright` in strict mode on CI, and annotate all public function parameters, return types, and class attributes. Never leak `Any` across public module boundaries (use `object` or a bounded type parameter `[T: BaseModel]`).

```toml
# pyproject.toml
[tool.pyright]
pythonVersion = "3.12"
typeCheckingMode = "strict"
```

### 3. Pydantic v2 Boundary Models (Not v1)

Type hints are not enforced at runtime—validate all untrusted HTTP, queue, and environment inputs with Pydantic v2:

```python
from datetime import datetime
from typing import Annotated
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

NonBlankStr = Annotated[str, Field(min_length=1, max_length=100)]

class UserCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: NonBlankStr
    email: EmailStr
    age: Annotated[int, Field(ge=0, le=150)]
    role: str = "user"

    @field_validator("name")
    @classmethod
    def strip_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Name cannot be blank")
        return cleaned

class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    created_at: datetime

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    database_url: str
    secret_key: str
    debug: bool = False
```

### 4. Anti-Patterns

| Don't | Do |
|---|---|
| `typing.List`, `typing.Optional`, manual `TypeVar` for simple generics | `list[T]`, `T \| None`, PEP 695 generic functions and classes (`class Repo[T]`) |
| Pydantic v1 `.dict()`, `.parse_obj()`, `@validator`, `class Config` | Pydantic v2 `.model_dump()`, `.model_validate()`, `@field_validator`, `ConfigDict` |
| `Any` in public signatures | Specific types, `object`, `Protocol`, or `[T]` |
| Mutable default args (`def f(x: list[str] = [])`) | `x: list[str] \| None = None` or `Field(default_factory=list)` |
| Assuming annotations validate runtime payloads | Validate at boundaries with Pydantic v2 |
