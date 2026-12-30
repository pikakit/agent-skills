---
title: Project Plan Architecture and Release Gate
summary: Ground plans in verified repository files with frozen cross-workstream interfaces, disjoint owned_paths, serialized shared manifests, hard pre-execute approval gates, and inner/outer-loop verification criteria.
kind: process
impact: high
tags: [planning, architecture, decomposition, milestones, release-gate]
applies_to: [project-planner]
last_reviewed: "2026-12-30"
sources:
  - title: GitHub Project Planning and Issue Management
    url: https://docs.github.com/en/issues
  - title: NIST SP 800-160 Systems Security Engineering
    url: https://csrc.nist.gov/pubs/sp/800/160/v1/r1/final
---

# Project Plan Architecture and Release Gate

## Preconditions

- Ground requirements, constraints, target files, and tooling strictly in observed repository source and configuration; never require absent repository documents.
- Establish risk tier, blast radius, reversibility, and explicit authority boundaries before decomposing work.
- Confirm resolved skill routes and phase bindings before assigning workstream ownership.

## Procedure

1. Validate the problem statement and architectural invariants directly against inspected repository files and existing tests.
2. Freeze cross-workstream interfaces, types, API schemas, and shared contracts before scheduling parallel mutating workstreams.
3. Construct an acyclic dependency graph and a strictly disjoint `owned_paths` matrix so parallel writers never collide on mutable files; serialize all edits to shared manifests and integration files (`package.json`, lockfiles, `tsconfig.json`, generated indexes, database schemas, migrations, and shared barrel exports).
4. Map acceptance tests proportionally to risk across inner-loop checks (narrow file/module checks per workstream) and outer-loop gates (full integrated tests, security scans, and applicable domain audits).
5. Declare explicit blast-radius limits, hard approval gates before `execute` (and before irreversible actions), open decisions, and ownership-scoped recovery paths (never destructive repo-wide Git resets) in a concise structured plan emitted inline or at a user-requested artifact path (`DRAFT — PENDING APPROVAL`).

## Rollback

Pause execution and revise the structured plan when core assumptions fail, dependency cycles or overlapping `owned_paths` conflicts emerge, or scope expands past approved blast-radius boundaries. Do not create unsolicited plan files, invent undeclared state stores, or mutate source files to force an invalidated plan.

## Exit Gate

Pass when the structured plan covers all user requirements with verified repository paths, frozen cross-workstream interfaces, an acyclic dependency order, a disjoint `owned_paths` matrix with serialized shared manifests, explicit hard approval gates before `execute`, risk-mapped inner-loop and outer-loop acceptance gates, and disclosed assumptions and residual risks.
