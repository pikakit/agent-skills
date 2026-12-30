---
title: Django Service Patterns
summary: Keep Django domain queries in custom managers, eliminate N+1 queries with select_related/prefetch_related, split environment settings cleanly, and deploy async views under ASGI.
kind: reference
impact: high
tags: [python, django, backend, orm]
applies_to: [django, backend]
last_reviewed: "2026-12-30"
sources:
  - title: Django Documentation
    url: https://docs.djangoproject.com/en/stable/
---

# Django Service Patterns

## Guidance

### 1. Models and Custom QuerySet Managers

Encapsulate reusable query predicates in `QuerySet` / `Manager` classes rather than scattering `.filter(...)` chains across views:

```python
from datetime import timedelta
from django.db import models
from django.utils import timezone

class UserQuerySet(models.QuerySet["User"]):
    def active(self) -> "UserQuerySet":
        return self.filter(is_active=True)

    def recently_joined(self, days: int = 7) -> "UserQuerySet":
        cutoff = timezone.now() - timedelta(days=days)
        return self.active().filter(created_at__gte=cutoff)

class User(models.Model):
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=100)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    objects = UserQuerySet.as_manager()

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["email"])]
```

### 2. Query Optimization (Preventing N+1)

- Use `select_related("profile")` for `ForeignKey` / `OneToOneField` SQL joins.
- Use `prefetch_related("posts")` for `ManyToManyField` and reverse foreign keys.
- Use `.annotate(post_count=Count("posts"))` instead of calling `.count()` inside loops.
- Assert query budgets in tests using `self.assertNumQueries(N)`.

### 3. DRF Serializers, Async Views, and Transactions

- Keep serializers explicit (`fields = [...]`, `read_only_fields = [...]`, never `fields = "__all__"` on user-mutable models).
- Wrap multi-table mutations in `transaction.atomic()` and defer external side effects (emails, webhooks, task enqueues) using `transaction.on_commit(...)`.
- For Django 5.x `async def` views, deploy on ASGI (`uvicorn` / `daphne`) and use Django's async ORM methods (`aget`, `afilter`, `acount`) rather than sync ORM calls inside `async def`.

### 4. Anti-Patterns

| Don't | Do |
|---|---|
| Business logic and raw queries inside views | Managers/QuerySets + explicit service functions |
| Overusing `post_save` signals for core business flows | Explicit service calls + `transaction.on_commit` |
| Unbounded lazy relation access in loops (N+1) | `select_related` / `prefetch_related` + `assertNumQueries` |
| Monolithic `settings.py` with hardcoded secrets | Split base/dev/prod settings + env/Secret Manager |
| Editing applied migration files in shared branches | Create additive expand-contract migrations cleanly |
