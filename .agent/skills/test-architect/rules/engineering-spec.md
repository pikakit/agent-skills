---
title: Risk-Based Test Architecture Gate
summary: Map test layers to concrete failure risks, favor lightweight fakes over brittle mocks, isolate clocks/state/networks for deterministic runs, and reject zero-test-green or weakened-assertion passes.
kind: process
impact: high
tags: [testing, test-architecture, determinism, fakes, release-gate]
applies_to: [cross-platform]
last_reviewed: "2026-12-30"
sources:
  - title: Node.js Built-in Test Runner Documentation
    url: https://nodejs.org/api/test.html
  - title: Vitest Getting Started Guide
    url: https://vitest.dev/guide/
---

# Risk-Based Test Architecture Gate

## Preconditions

- Confirm runtime, installed test framework (`node:test`, Vitest, Jest, Pytest, Playwright), fixture strategy, and available local dependencies—never install unapproved packages implicitly.
- Identify changed behaviors, critical invariants, failure paths, and historical regressions to anchor risk coverage.
- Capture a baseline test run and verify existing suites execute cleanly before designing or expanding tests.

## Procedure

1. Map each risk to the lowest layer that genuinely proves it: **Unit** for pure domain logic/parsers/state machines, **Integration** for DB queries/middleware/FS/IPC boundaries, **Contract** for API/event schemas, and **E2E** (`e2e-automation`) strictly for critical cross-layer journeys.
2. Prefer real collaborators or lightweight **fakes** (in-memory repositories, fake clocks, local HTTP test servers) over strict interaction mocks; never mock the system under test or assert private helper internals.
3. Isolate every source of non-determinism: inject clocks, RNG seeds, unique IDs, per-test temp directories or rolled-back transactions, and local stubs for third-party APIs so tests pass in parallel and in arbitrary order.
4. Write concise **Arrange–Act–Assert** tests covering happy paths, boundary/empty/malformed inputs, auth/permission denials, and a **Red → Green** regression test for every defect fix.
5. Reject "zero-test-green" passes (0 executed tests or silently skipped suites), swallowed exceptions, or weakened assertions introduced merely to make CI green.

## Rollback

Revert broken test harnesses or flaky shared fixtures to the last deterministic baseline when suite isolation regresses, preserving the failing reproduction case in a focused test until the root cause is resolved.

## Exit Gate

Pass only when non-zero applicable tests actually executed and passed deterministically (including parallel/repeated runs where race risk exists), every modified risk surface and failure mode is verified at the appropriate layer, any skipped test carries an explicit documented reason, and no mock masks broken integration behavior.
