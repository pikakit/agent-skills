---
id: monitor
schema_version: 2.0.0
version: 5.1.0
description: Instrument services with bounded OpenTelemetry traces, structured logs, metrics, PII redaction, and SLO-grounded alerting without runaway telemetry cardinality.
tier: domain
kind: pipeline
execution_mode: mutation
effort_profiles: [ standard, deep ]
risk_tier: high
triggers:
  - add observability and OpenTelemetry tracing
  - instrument this service with logs and metrics
  - configure production monitoring and SLO alerts
  - build health dashboards and telemetry pipelines
  - debug missing traces or alert noise
negative_triggers:
  - profile a local CPU or bundle bottleneck only
  - deploy an unrelated application release
  - write static documentation only
platforms: [ windows, linux, macos ]
network_policy: allow_declared
timeout_minutes: 30
side_effects: [ read, write, process, network ]
skills:
  required:
    - id: observability
      phases: [ design, instrument, verify ]
      capabilities: [ telemetry architecture ]
    - id: server-ops
      phases: [ operate ]
      capabilities: [ capacity planning ]
    - id: security-scanner
      phases: [ design, verify ]
      capabilities: [ risk-triage ]
      entrypoint: security-audit
      load_mode: on_failure
  conditional:
    - id: cicd-pipeline
      phases: [ rollout ]
      capabilities: [ pipeline-design ]
      when: [ rollout=true ]
    - id: problem-checker
      phases: [ verify ]
      capabilities: [ diagnostic classification ]
      when: [ language=typescript ]
      entrypoint: check
      load_mode: on_failure
gates: [ scope, security, verification, completion ]
approval_gates:
  - before_phase: operate
    requires: Explicit user confirmation before creating/modifying live production dashboards, alert rules, paging routes, or sampling/cost budgets.
last_reviewed: 2026-12-30
review_interval_days: 180
---

# /monitor - Observability

Anchor telemetry volume, sampling, label cardinality, PII redaction, and alerting to explicit project SLOs and cost caps.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- monitor --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `observability`, `server-ops`, `security-scanner` [`security-audit`, lazy]
- **Conditional:** `cicd-pipeline`, `problem-checker` [`check`, lazy]

## Phases

1. **scope**: Confirm services, SLOs, PII/compliance rules, collector backend, and cardinality/cost ceilings.
2. **design**: Specify structured logs, bounded metric labels, trace sampling, and PII redaction. *(JIT load: `observability`, `security-scanner`)*
3. **instrument**: Add bounded instrumentation and correlation IDs without secret/PII leakage. *(JIT load: `observability`)*
4. **operate**: Define SLO-derived dashboards and alert thresholds after user confirmation. *(JIT load: `server-ops`)*
5. **rollout**: Roll out telemetry config incrementally when pipeline support exists.
6. **verify**: Send an isolated non-paging synthetic signal and verify arrival, PII redaction, and `security-audit`. *(JIT load: `observability`, `security-scanner`)*
7. **complete**: Report observed signals, cardinality/sampling bounds, and unconfigured backends.

## Approval Gates (Hard Stop)

- Before **operate**: Explicit user confirmation before creating/modifying live production dashboards, alert rules, paging routes, or sampling/cost budgets.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) + [execution-orchestration.md](references/execution-orchestration.md) (index: [execution-protocol.md](references/execution-protocol.md)).
- Mutation contract: Never run repository-wide reset, clean, or restore; use inner-loop targeted checks during iteration and outer-loop gates before completion, preserving unrelated edits.

## Completion Gate

- Isolated synthetic test signal reaches the intended telemetry backend without triggering live on-call pages.
- Metric label cardinality and trace sampling caps are documented and bounded.
- Synthetic PII redaction test and `security-audit` confirm sensitive fields are excluded or masked.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
