---
id: migrate
schema_version: 2.0.0
version: 5.1.0
description: Plan and execute breaking framework upgrades, database expand-contract transitions, ORM swaps, or repository-wide codemods with dual approval gates and cutover parity.
tier: domain
kind: pipeline
execution_mode: mutation
effort_profiles: [ standard, deep ]
risk_tier: critical
triggers:
  - migrate database schema with expand-contract
  - upgrade framework or runtime major version
  - run repository codemod with parity cutover
  - transition legacy data model or ORM safely
  - execute zero-downtime breaking schema cutover
negative_triggers:
  - build a brand new greenfield feature from scratch
  - create new REST, GraphQL, or tRPC backend endpoints
  - fix an isolated single-file runtime bug
  - deploy an already migrated build to production
platforms: [ windows, linux, macos ]
network_policy: deny_by_default
timeout_minutes: 90
side_effects: [ read, write, process ]
skills:
  required:
    - id: code-constitution
      phases: [ inventory, compat-plan ]
      capabilities: [ change risk classification ]
    - id: project-planner
      phases: [ compat-plan ]
      capabilities: [ dependency mapping ]
    - id: code-craft
      phases: [ expand, codemod, cleanup ]
      capabilities: [ scope implementation changes ]
    - id: test-architect
      phases: [ parity-verify ]
      capabilities: [ map risks to test layers ]
  conditional:
    - id: data-modeler
      phases: [ inventory, expand, parity-verify, cleanup ]
      capabilities: [ data-modeling ]
      when: [ has_database=true, has_schema=true ]
      entrypoint: schema-validate
    - id: api-architect
      phases: [ inventory, compat-plan, parity-verify ]
      capabilities: [ contract design ]
      when: [ has_api=true ]
      entrypoint: api-audit
    - id: knowledge-graph
      phases: [ inventory ]
      capabilities: [ impact analysis ]
      when: [ scope=cross-module, is_monorepo=true ]
    - id: security-scanner
      phases: [ parity-verify ]
      capabilities: [ risk-triage ]
      when: [ auth=true, has_api=true, has_database=true ]
      entrypoint: security-audit
      load_mode: on_failure
    - id: nextjs-pro
      phases: [ codemod, parity-verify ]
      capabilities: [ select rendering and caching boundaries ]
      when: [ framework=nextjs ]
      entrypoint: nextjs-audit
    - id: cloudflare-workers
      phases: [ codemod, parity-verify ]
      capabilities: [ workerd-runtime ]
      when: [ provider=cloudflare ]
      entrypoint: wrangler-audit
    - id: react-pro
      phases: [ codemod ]
      capabilities: [ design component boundaries ]
      when: [ framework=react ]
    - id: nodejs-pro
      phases: [ codemod ]
      capabilities: [ service-architecture ]
      when: [ runtime=node, runtime=bun, runtime=deno ]
    - id: python-pro
      phases: [ codemod ]
      capabilities: [ service-architecture ]
      when: [ runtime=python ]
    - id: context-engineering
      phases: [ compat-plan, cutover ]
      capabilities: [ handoff specification ]
      when: [ is_monorepo=true ]
      min_effort: deep
    - id: typescript-expert
      phases: [ codemod, parity-verify ]
      capabilities: [ design sound public types ]
      when: [ language=typescript ]
      entrypoint: ts-hygiene
      min_effort: standard
      load_mode: on_failure
    - id: problem-checker
      phases: [ parity-verify ]
      capabilities: [ diagnostic classification ]
      when: [ language=typescript ]
      entrypoint: check
      load_mode: on_failure
gates: [ scope, preflight, security, verification, completion ]
approval_gates:
  - before_phase: expand
    requires: Explicit user approval of the migration inventory, expand-contract plan, dependency major-version bumps, and pre-migration snapshot/rollback path.
  - before_phase: cutover
    requires: Explicit user confirmation after parity verification passes and before destructive cutover, old-column/endpoint drops, or contract cleanup.
last_reviewed: 2026-12-30
review_interval_days: 90
---

# /migrate - Safe Schema, API & Framework Migration

De-risk breaking upgrades and schema/API migrations using expand-contract isolation, dual hard approval gates, parity proofs, and Independent Read-Only Verification before destructive cutover.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- migrate --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `code-constitution`, `project-planner`, `code-craft`, `test-architect`
- **Conditional:** `data-modeler` [`schema-validate`], `api-architect` [`api-audit`], `knowledge-graph`, `security-scanner` [`security-audit`, lazy], `nextjs-pro` [`nextjs-audit`], `cloudflare-workers` [`wrangler-audit`], `react-pro`, `nodejs-pro`, `python-pro`, `context-engineering`, `typescript-expert` [`ts-hygiene`, lazy], `problem-checker` [`check`, lazy]

## Phases

1. **inventory**: Map all affected callers, schemas, contracts, breaking surfaces, and record pre-migration snapshot/rollback targets. *(JIT load: `code-constitution`)*
2. **compat-plan**: Design expand-contract bridges, dual-read/dual-write adapters, codemod batches, and parity acceptance tests. *(JIT load: `code-constitution`, `project-planner`)*
3. **expand**: Apply additive schema, API, or dependency expansions while keeping legacy readers functional. *(JIT load: `code-craft`)*
4. **codemod**: Migrate call sites, types, and adapters in bounded batches with inner-loop checks. *(JIT load: `code-craft`)*
5. **parity-verify**: Run parity tests, `schema-validate`, `api-audit`, `security-audit`, and an Independent Read-Only Verifier diff review (validate verdict via `--validate-handoff verdict`). *(JIT load: `test-architect`)*
6. **cutover**: Switch active traffic/config/primary readers to the new contract only after explicit cutover approval.
7. **cleanup**: Contract and remove deprecated compatibility shims and legacy columns/endpoints after cutover parity is confirmed. *(JIT load: `code-craft`)*
8. **complete**: Report migration inventory, parity proof, cutover status, rollback snapshot, Candidate Lessons, and residual risk.

## Approval Gates (Hard Stop)

- Before **expand**: Explicit user approval of the migration inventory, expand-contract plan, dependency major-version bumps, and pre-migration snapshot/rollback path.
- Before **cutover**: Explicit user confirmation after parity verification passes and before destructive cutover, old-column/endpoint drops, or contract cleanup.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) + [execution-orchestration.md](references/execution-orchestration.md) (index: [execution-protocol.md](references/execution-protocol.md)).
- Mutation contract: Never run repository-wide reset, clean, or restore; use inner-loop targeted checks during iteration and outer-loop gates before completion, preserving unrelated edits.
- Preserve additive expand state and pre-migration backups until cutover parity passes; never run destructive DROP/contract edits before cutover approval.

## Completion Gate

- Both hard approval gates (`expand` and `cutover`) received explicit user confirmation before mutating.
- Parity tests, applicable verifiers (`schema-validate`, `api-audit`, `ts-hygiene`), and Independent Read-Only Verifier passed.
- Rollback snapshot/fallback path and any deferred contract cleanup items are documented explicitly.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
