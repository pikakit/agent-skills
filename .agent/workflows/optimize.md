---
id: optimize
schema_version: 2.0.0
version: 5.1.0
description: Measure, profile, optimize, and remeasure latency, Core Web Vitals, bundle size, SQL queries, or server throughput using strict baseline keep/revert discipline.
tier: domain
kind: pipeline
execution_mode: mutation
effort_profiles: [ standard, deep ]
risk_tier: high
triggers:
  - optimize this application performance
  - investigate slow page load or high latency
  - reduce bundle size or improve Core Web Vitals
  - speed up a slow SQL query or API endpoint
  - profile CPU, memory, or render bottlenecks
negative_triggers:
  - guess micro-optimizations without baseline measurements
  - configure production alerting dashboards only
  - build a brand new feature from scratch
platforms: [ windows, linux, macos ]
network_policy: allow_declared
timeout_minutes: 30
side_effects: [ read, write, process ]
skills:
  required:
    - id: perf-optimizer
      phases: [ baseline, profile, verify ]
      capabilities: [ establish performance baselines ]
    - id: test-architect
      phases: [ verify ]
      capabilities: [ set test exit gates ]
  conditional:
    - id: chrome-devtools
      phases: [ profile ]
      capabilities: [ capture browser evidence ]
      when: [ surface=frontend, { all: [ has_ui=true, { not: surface!=frontend } ] } ]
    - id: seo-optimizer
      phases: [ profile ]
      capabilities: [ crawlability review ]
      when: [ surface=seo, { all: [ has_seo=true, { not: surface!=seo } ] } ]
      entrypoint: seo-check
      load_mode: on_failure
    - id: data-modeler
      phases: [ improve, verify ]
      capabilities: [ query-analysis ]
      when: [ surface=database, { all: [ has_database=true, { not: surface!=database } ] }, { all: [ has_schema=true, { not: surface!=database } ] } ]
      entrypoint: schema-validate
    - id: nextjs-pro
      phases: [ profile, improve, verify ]
      capabilities: [ select rendering and caching boundaries ]
      when: [ framework=nextjs ]
      entrypoint: nextjs-audit
      load_mode: on_failure
    - id: cloudflare-workers
      phases: [ profile, improve, verify ]
      capabilities: [ workerd-runtime ]
      when: [ provider=cloudflare ]
      entrypoint: wrangler-audit
      load_mode: on_failure
    - id: ai-engineering
      phases: [ profile, improve ]
      capabilities: [ llm-sdk-integration ]
      when: [ has_ai=true ]
    - id: observability
      phases: [ profile ]
      capabilities: [ signal verification ]
      when: [ surface=production ]
    - id: server-ops
      phases: [ improve ]
      capabilities: [ capacity planning ]
      when: [ surface=infrastructure ]
    - id: problem-checker
      phases: [ verify ]
      capabilities: [ diagnostic classification ]
      when: [ language=typescript ]
      entrypoint: check
      load_mode: on_failure
gates: [ scope, verification, completion ]
last_reviewed: 2026-12-30
review_interval_days: 180
---

# /optimize - Performance

Accept only measured improvements on identical workloads with passing functional regression tests, reverting any change that regresses guardrails.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- optimize --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `perf-optimizer`, `test-architect`
- **Conditional:** `chrome-devtools`, `seo-optimizer` [`seo-check`, lazy], `data-modeler` [`schema-validate`], `nextjs-pro` [`nextjs-audit`, lazy], `cloudflare-workers` [`wrangler-audit`, lazy], `ai-engineering`, `observability`, `server-ops`, `problem-checker` [`check`, lazy]

## Phases

1. **scope**: Choose one target metric, surface (`frontend|database|seo|production|infrastructure`), reproducible workload, and guardrail.
2. **baseline**: Capture repeatable pre-change distribution measurements before touching code. *(JIT load: `perf-optimizer`)*
3. **profile**: Pinpoint the dominant bottleneck across the targeted surface. *(JIT load: `perf-optimizer`)*
4. **improve**: Apply one bounded optimization per iteration with keep/revert discipline.
5. **verify**: Rerun the exact baseline workload and run functional regression tests. *(JIT load: `perf-optimizer`, `test-architect`)*
6. **complete**: Report raw before/after numbers, kept vs. reverted changes, and Candidate Lessons.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) + [execution-orchestration.md](references/execution-orchestration.md) (index: [execution-protocol.md](references/execution-protocol.md)).
- Mutation contract: Never run repository-wide reset, clean, or restore; use inner-loop targeted checks during iteration and outer-loop gates before completion, preserving unrelated edits.

## Completion Gate

- Before and after measurements use identical workload, warmup, and environment.
- Target metric improves measurably while all functional regression tests pass.
- Unmeasured percentage claims or speculative optimizations are rejected.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
