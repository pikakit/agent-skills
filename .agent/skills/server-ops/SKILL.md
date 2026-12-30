---
name: server-ops
description: Operate Linux/local services, supervise processes, diagnose host resources, and plan capacity. Not for CI or app debugging.
metadata:
  id: server-ops
  schema_version: 2.0.0
  type: hybrid
  category: operations
  risk_tier: high
  version: 4.0.0
  author: pikakit
  triggers: [operate a Linux service,diagnose server resources,configure process supervision,plan server capacity,manage local preview lifecycle]
  negative_triggers: [build a deployment pipeline,instrument application telemetry,debug application source code]
  coordinates_with: [cicd-pipeline,observability,security-scanner]
  capabilities: [service lifecycle planning,host diagnosis,capacity planning,operational rollback design]
  entrypoints:
    auto-preview: {script: .agent/scripts/auto_preview.ts,network: false,read_only: false,args_template: [status,--root,"{project}",--format,json]}
  platforms: [windows,linux,macos,containers,kubernetes]
  last_reviewed: 2026-12-30
  review_interval_days: 180
---

# Server Ops

Operate local preview servers and production workloads from measured host state, verified process identity, graceful shutdown contracts, and rehearsed rollback paths. Treat every production mutation as potentially destructive.

## Workflow

1. Identify exact environment, OS/orchestrator, workload owner, impact window, and current symptoms before touching anything.
2. Capture read-only baselines: health/readiness probes, CPU/memory/cgroup pressure, file descriptors (`ulimit`), disk/inode headroom, sockets, and recent deploys.
3. For local development previews across Windows, Linux, and macOS, use the `auto-preview` entrypoint (`.agent/scripts/auto_preview.ts`) for atomic PID/port/process-identity tracking, loopback HTTP/TCP readiness verification, and owned process-tree shutdown instead of ad-hoc kills.
4. Form one falsifiable hypothesis, back up mutable configs/state, and apply one bounded change through the managed control plane.
5. Verify availability, error rates, latency, and drain/restart behavior through an observation window; roll back immediately on regression.

## CLI

```bash
# Start, verify, inspect, or stop a local preview (works in kit or consumer repos)
node --import tsx .agent/scripts/auto_preview.ts start [port] [--root <dir>] [--format text|json]
node --import tsx .agent/scripts/auto_preview.ts verify [--root <dir>] [--format text|json]
node --import tsx .agent/scripts/auto_preview.ts status [--root <dir>] [--format text|json]
node --import tsx .agent/scripts/auto_preview.ts stop [--root <dir>] [--format text|json]
```

Exit codes: `0` success/healthy, `1` preview failed/unhealthy/stopped on `verify`, `2` invalid action, flag, or port.

## LLM Red Flags

- Killing a port or PID (`kill -9`, `pkill node`, `Stop-Process -Name node`) without verifying PID + command + cwd + start time + port ownership (risks killing unrelated user services or reused PIDs).
- Sending `SIGKILL` immediately instead of handling `SIGTERM` with readiness-probe removal, connection draining, and a bounded grace timeout (`terminationGracePeriodSeconds`).
- Running containers as `root`, or using shell-form `CMD "node server.js"` as `PID 1` without `init: true`/`tini` (swallows `SIGTERM` and leaks zombie child processes).
- Ignoring cgroup memory limits and `ulimit -n` file-descriptor ceilings (causes silent OOMKill loops when Node/JVM heap defaults ignore container limits).
- Assuming POSIX process-group signals (`kill -TERM -pgid`) work on Windows or leaving orphaned grandchild dev servers behind when terminating parent wrappers.
- Passing secrets via command-line flags or environment dumps exposed in `ps`/process listings.

## Boundaries & Resources

Route CI/CD pipelines to `cicd-pipeline`, telemetry/SLOs to `observability`, and vulnerability audits to `security-scanner`.
- [scripts/auto_preview.ts](../../scripts/auto_preview.ts) — Cross-platform local preview lifecycle (`auto-preview` entrypoint).
- [rules/engineering-spec.md](rules/engineering-spec.md) — Change management, graceful termination, container hygiene, and rollback gate.
- [AGENTS.md](AGENTS.md) — Compiled rule manifest.
