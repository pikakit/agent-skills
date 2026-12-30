---
title: Production Server Change Gate
summary: Require read-only host baselines, verified PID/port ownership, graceful SIGTERM draining, non-root PID 1 container hygiene, cgroup/ulimit bounds, and managed rollback before mutating running services.
kind: process
impact: high
tags: [server, operations, lifecycle, containers, change-management]
applies_to: [server-ops]
last_reviewed: "2026-12-30"
sources:
  - title: Kubernetes Managing Deployments
    url: https://kubernetes.io/docs/concepts/cluster-administration/manage-deployment/
  - title: Kubernetes Pod Lifecycle and Termination
    url: https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/
  - title: Docker Run Reference and Init Process
    url: https://docs.docker.com/engine/containers/run/
  - title: Docker Container Best Practices
    url: https://docs.docker.com/build/building/best-practices/
---

# Production Server Change Gate

## Preconditions

- Confirm exact environment, host/cluster, OS platform, workload owner, impact window, and explicit operational authorization.
- Capture read-only baselines for readiness/liveness probes, CPU, cgroup memory headroom, `ulimit` file descriptors, disk space, listening ports, and recent changes.
- Verify a tested rollback path and define explicit abort thresholds before mutating running services.

## Procedure

1. Diagnose with read-only inspection first and state one falsifiable hypothesis with its confirming and refuting signals.
2. Verify exact process identity (PID, command, cwd, port, start time) before stopping or signaling any process; use `.agent/scripts/auto_preview.ts` for local previews and never run indiscriminate process kills.
3. Enforce graceful shutdown (`SIGTERM` + readiness drain + bounded timeout before `SIGKILL`), non-root container users, exec-form entrypoints with `init: true`/`tini` for `PID 1` zombie reaping, and runtime heap limits aligned below cgroup memory ceilings.
4. Handle Windows vs. POSIX process-tree semantics explicitly so child processes never leak as orphans.
5. Snapshot mutable configuration and apply one bounded, reviewable change through the managed control plane without exposing secrets in process argv or logs.
6. Observe availability, error rates, latency, saturation, logs, and dependency health through the stabilization window and record operator evidence.

## Rollback

Halt rollout immediately on probe failure, OOMKill loops, or SLO regression; restore the prior immutable image, configuration, traffic route, and compatible state through the control plane. Escalate instead of improvising when rollback prerequisites are missing.

## Exit Gate

Pass only when readiness and user-facing health checks meet baseline through the observation window, graceful termination and resource limits are verified, zero unowned processes were disturbed, configuration is persisted, and rollback remains ready.
