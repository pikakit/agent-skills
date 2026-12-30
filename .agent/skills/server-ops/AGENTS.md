# Server Ops Agent Rules

> Generated from 1 source rules for server-ops v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Production Server Change Gate](rules/engineering-spec.md) | Require read-only host baselines, verified PID/port ownership, graceful SIGTERM draining, non-root PID 1 container hygiene, cgroup/ulimit bounds, and managed rollback before mutating running services. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
