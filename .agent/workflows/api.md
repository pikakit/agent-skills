---
id: api
schema_version: 2.0.0
version: 5.1.0
description: Design, implement, secure, and verify HTTP REST, GraphQL, tRPC, or MCP backend APIs with explicit schema, authorization, and contract gates.
tier: domain
kind: pipeline
execution_mode: mutation
effort_profiles: [ quick, standard, deep ]
risk_tier: high
triggers:
  - build an API
  - design a REST service
  - implement a GraphQL backend
  - create backend endpoints with schema validation
  - expose an HTTP or tRPC contract
negative_triggers:
  - review an existing codebase without edits
  - deploy an existing release to production
  - build a frontend UI component only
  - upgrade a framework major version or run expand-contract cutover
platforms: [ windows, linux, macos ]
network_policy: deny_by_default
timeout_minutes: 30
side_effects: [ read, write, process ]
skills:
  required:
    - id: api-architect
      phases: [ design, verify ]
      capabilities: [ contract design ]
      entrypoint: api-audit
    - id: data-modeler
      phases: [ design, verify ]
      capabilities: [ data-modeling ]
      entrypoint: schema-validate
    - id: security-scanner
      phases: [ secure ]
      capabilities: [ risk-triage ]
      entrypoint: security-audit
    - id: test-architect
      phases: [ verify ]
      capabilities: [ map risks to test layers ]
  conditional:
    - id: cloudflare-workers
      phases: [ implement, verify ]
      capabilities: [ workerd-runtime ]
      when: [ provider=cloudflare ]
      entrypoint: wrangler-audit
    - id: nodejs-pro
      phases: [ implement ]
      capabilities: [ service-architecture ]
      when: [ runtime=node, runtime=bun, runtime=deno ]
    - id: python-pro
      phases: [ implement ]
      capabilities: [ service-architecture ]
      when: [ runtime=python ]
    - id: ai-engineering
      phases: [ implement ]
      capabilities: [ llm-sdk-integration ]
      when: [ has_ai=true ]
    - id: google-adk-python
      phases: [ implement ]
      capabilities: [ ADK agent selection, typed tool design ]
      when: [ framework=google-adk ]
    - id: mcp-builder
      phases: [ design, implement ]
      capabilities: [ MCP capability design ]
      when: [ has_mcp=true ]
    - id: auth-patterns
      phases: [ secure ]
      capabilities: [ authentication-design ]
      when: [ auth=true ]
    - id: typescript-expert
      phases: [ implement, verify ]
      capabilities: [ design sound public types ]
      when: [ language=typescript ]
      entrypoint: ts-hygiene
      min_effort: deep
    - id: problem-checker
      phases: [ verify ]
      capabilities: [ diagnostic classification ]
      when: [ language=typescript ]
      entrypoint: check
      load_mode: on_failure
gates: [ scope, security, verification, completion ]
approval_gates:
  - before_phase: implement
    requires: Explicit user confirmation before destructive DDL migrations (DROP/ALTER), non-local DB writes, or breaking public contract changes.
last_reviewed: 2026-12-30
review_interval_days: 180
---

# /api - API Development

Produce an evidence-backed API contract, data model, authorization boundary, and tested backend implementation without framework assumptions.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- api --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `api-architect` [`api-audit`], `data-modeler` [`schema-validate`], `security-scanner` [`security-audit`], `test-architect`
- **Conditional:** `cloudflare-workers` [`wrangler-audit`], `nodejs-pro`, `python-pro`, `ai-engineering`, `google-adk-python`, `mcp-builder`, `auth-patterns`, `typescript-expert` [`ts-hygiene`], `problem-checker` [`check`, lazy]

## Phases

1. **scope**: Confirm consumers, compatibility, data ownership, and acceptance tests.
2. **design**: Define the API contract and database schema before writing handlers. *(JIT load: `api-architect`, `data-modeler`)*
3. **implement**: Implement handlers using only the detected runtime skills.
4. **secure**: Verify authn/authz (401/403/IDOR), input validation, rate limits, and secret hygiene. *(JIT load: `security-scanner`)*
5. **verify**: Run `api-audit`, `schema-validate`, contract/negative authz tests, and typechecks. *(JIT load: `api-architect`, `data-modeler`, `test-architect`)*
6. **complete**: Report endpoints, schema diff, negative test evidence, and Candidate Lessons.

## Approval Gates (Hard Stop)

- Before **implement**: Explicit user confirmation before destructive DDL migrations (DROP/ALTER), non-local DB writes, or breaking public contract changes.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) + [execution-orchestration.md](references/execution-orchestration.md) (index: [execution-protocol.md](references/execution-protocol.md)).
- Mutation contract: Never run repository-wide reset, clean, or restore; use inner-loop targeted checks during iteration and outer-loop gates before completion, preserving unrelated edits.

## Completion Gate

- API contract (`api-audit`), schema validation (`schema-validate`), and runtime implementation agree.
- Positive and negative authorization/validation tests pass with zero live third-party mutations.
- Skipped optional checkers are reported explicitly as `skipped/not_configured`.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
