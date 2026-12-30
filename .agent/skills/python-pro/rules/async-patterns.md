---
title: Python Async and Cancellation Patterns
summary: Use asyncio.TaskGroup, asyncio.timeout(), async-native drivers, and ProcessPoolExecutor via get_running_loop() for CPU work while preventing blocking calls inside async def handlers.
kind: reference
impact: high
tags: [python, asyncio, cancellation, concurrency]
applies_to: [python, backend]
last_reviewed: "2026-12-30"
sources:
  - title: Python asyncio Documentation
    url: https://docs.python.org/3/library/asyncio.html
---

# Python Async and Cancellation Patterns

## Guidance

### 1. Workload Routing

| Workload | Decision | Example |
|---|---|---|
| I/O-bound (async driver available) | `async def` + `await` | `httpx`, `asyncpg`, `psycopg` async, SQLAlchemy 2.0 async |
| Sync blocking I/O in FastAPI | Plain `def` (FastAPI threadpool) or `asyncio.to_thread` | Legacy sync SDKs, local file reads |
| CPU-bound computation | `ProcessPoolExecutor` via `loop.run_in_executor` | Hashing, image/PDF rendering, heavy parsing |

### 2. Structured Concurrency (`TaskGroup` + `asyncio.timeout`)

Reuse a single `httpx.AsyncClient` across concurrent calls, bound every network wait with `asyncio.timeout()`, and prefer `asyncio.TaskGroup` (Python 3.11+) so sibling tasks cancel automatically on failure:

```python
import asyncio
import httpx

async def fetch_users(user_ids: list[int], client: httpx.AsyncClient) -> list[dict[str, object]]:
    async def fetch_one(uid: int) -> dict[str, object]:
        resp = await client.get(f"https://api.example.com/users/{uid}")
        resp.raise_for_status()
        return resp.json()

    async with asyncio.timeout(10.0), asyncio.TaskGroup() as tg:
        tasks = [tg.create_task(fetch_one(uid)) for uid in user_ids]
    return [t.result() for t in tasks]
```

Use `asyncio.Semaphore(limit)` when fanning out across large collections so you never exhaust upstream connection pools or file descriptors.

### 3. Offloading Blocking and CPU-Bound Work Safely

```python
import asyncio
import hashlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

def compute_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

async def hash_file(path: Path, pool: ProcessPoolExecutor) -> str:
    data = await asyncio.to_thread(path.read_bytes)
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(pool, compute_sha256, data)
```

Create `ProcessPoolExecutor` once in application `lifespan` (never per request) and shut it down cleanly on exit.

### 4. Async Library Matrix

| Need | Sync | Async Native |
|---|---|---|
| HTTP client | `requests` | `httpx.AsyncClient` / `aiohttp` |
| PostgreSQL | `psycopg` (sync) | `asyncpg` / `psycopg` (async) |
| Redis | `redis.Redis` | `redis.asyncio.Redis` |
| ORM | SQLAlchemy sync | SQLAlchemy 2.0 `AsyncSession` |

### 5. Anti-Patterns

| Don't | Do |
|---|---|
| `requests.get()` or `time.sleep()` in `async def` | `httpx.AsyncClient` and `await asyncio.sleep()` |
| Sync DB driver inside `async def` | Async DB driver or plain `def` route |
| `asyncio.get_event_loop()` inside coroutines | `asyncio.get_running_loop()` |
| Unclosed `open(path).read()` inside `to_thread` | `Path(path).read_bytes` / context-managed helper |
| Swallowing `asyncio.CancelledError` | Clean up in `finally` and let cancellation propagate |
