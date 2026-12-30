---
title: FastAPI Service Patterns and SQLAlchemy 2.0 Async
summary: Use Annotated dependency aliases, clean async-with DB session generators without redundant close(), lifespan context managers, and SQLAlchemy 2.0 Mapped/mapped_column models in FastAPI.
kind: reference
impact: high
tags: [python, fastapi, sqlalchemy, dependency-injection]
applies_to: [fastapi, backend]
last_reviewed: "2026-12-30"
sources:
  - title: FastAPI Dependencies Documentation
    url: https://fastapi.tiangolo.com/tutorial/dependencies/
  - title: FastAPI Lifespan Events
    url: https://fastapi.tiangolo.com/advanced/events/
  - title: SQLAlchemy 2.0 Asyncio Extension
    url: https://docs.sqlalchemy.org/en/20/orm/extensions/asyncio.html
---

# FastAPI Service Patterns and SQLAlchemy 2.0 Async

## Guidance

### 1. Reusable `Annotated` Dependencies and Clean Session Scope

Import `AsyncGenerator` from `collections.abc`, let `async with` own session closure (never add a redundant `finally: await session.close()`), and define reusable `Annotated[T, Depends(...)]` aliases:

```python
from collections.abc import AsyncGenerator
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_maker() as session:
        yield session

DbSession = Annotated[AsyncSession, Depends(get_db)]

async def get_current_user(
    token: Annotated[str, Depends(oauth2_scheme)],
    db: DbSession,
) -> User:
    user = await user_service.get_by_token(db, token)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    return user

CurrentUser = Annotated[User, Depends(get_current_user)]

router = APIRouter(prefix="/api/v1/users", tags=["users"])

@router.get("/me")
async def get_me(user: CurrentUser) -> UserResponse:
    return UserResponse.model_validate(user)

@router.post("/", status_code=status.HTTP_201_CREATED)
async def create_user(payload: UserCreate, db: DbSession) -> UserResponse:
    user = await UserService(db).create(payload)
    return UserResponse.model_validate(user)
```

### 2. SQLAlchemy 2.0 Typed ORM Models (`Mapped` / `mapped_column`)

```python
from datetime import datetime
from sqlalchemy import DateTime, String, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

class Base(DeclarativeBase):
    pass

class UserModel(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
```

Use `expire_on_commit=False` on `async_sessionmaker` so accessing attributes after `await session.commit()` never triggers implicit synchronous lazy-loading (which raises `MissingGreenlet`).

### 3. `lifespan` Startup/Shutdown and Domain Error Handlers

```python
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

class AppError(Exception):
    def __init__(self, message: str, code: str, status_code: int = 400) -> None:
        self.message = message
        self.code = code
        self.status_code = status_code

@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    app.state.engine = create_async_engine(settings.database_url, pool_pre_ping=True)
    yield
    await app.state.engine.dispose()

app = FastAPI(lifespan=lifespan)

@app.exception_handler(AppError)
async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.code, "message": exc.message},
    )
```

### 4. Anti-Patterns

| Don't | Do |
|---|---|
| `db: AsyncSession = Depends(get_db)` repeated everywhere | `DbSession = Annotated[AsyncSession, Depends(get_db)]` |
| Redundant `await session.close()` inside `async with` | Let `async with async_session_maker() as session:` close cleanly |
| Deprecated `@app.on_event("startup")` | `@asynccontextmanager async def lifespan(app: FastAPI)` |
| SQLAlchemy 1.x `Column(...)` untyped fields | SQLAlchemy 2.0 `Mapped[T] = mapped_column(...)` |
| Return raw dicts or ORM instances directly | Return explicit Pydantic v2 `UserResponse` models |
