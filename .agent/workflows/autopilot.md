---
id: autopilot
schema_version: 2.0.0
version: 5.1.0
description: Orchestrate approved multi-workstream implementations across frontend, backend, data, and verification with disjoint ownership, worktree merge-trains, and independent verification.
tier: core
kind: pipeline
execution_mode: mutation
effort_profiles: [ deep ]
risk_tier: critical
triggers:
  - run a multi-agent implementation
  - coordinate several workstreams
  - execute a complex plan autonomously
  - parallelize a multi-module refactor across agents
  - orchestrate end-to-end feature waves
negative_triggers:
  - make one small isolated edit
  - provide analysis without code changes
  - deploy an already verified build to production
platforms: [ windows, linux, macos ]
network_policy: deny_by_default
timeout_minutes: 120
side_effects: [ read, write, process ]
skills:
  required:
    - id: project-planner
      phases: [ plan ]
      capabilities: [ dependency mapping ]
    - id: lifecycle-orchestrator
      phases: [ plan, execute, integrate ]
      capabilities: [ phase orchestration ]
    - id: code-constitution
      phases: [ plan ]
      capabilities: [ change risk classification ]
    - id: context-engineering
      phases: [ plan, integrate ]
      capabilities: [ handoff specification ]
    - id: execution-reporter
      phases: [ execute, complete ]
      capabilities: [ progress reporting ]
    - id: code-craft
      phases: [ execute ]
      capabilities: [ scope implementation changes ]
    - id: security-scanner
      phases: [ verify ]
      capabilities: [ risk-triage ]
      entrypoint: security-audit
      load_mode: on_failure
    - id: test-architect
      phases: [ verify ]
      capabilities: [ map risks to test layers ]
  conditional:
    - id: smart-router
      phases: [ route ]
      capabilities: [ skill selection ]
      when: [ resolver_mode=declarative_fallback, ambiguous=true ]
    - id: studio
      phases: [ design ]
      capabilities: [ design recommendation ]
      when: [ new_design=true, design_tokens_missing=true ]
      entrypoint: search
    - id: design-system
      phases: [ design, verify ]
      capabilities: [ define accessible tokens ]
      when: [ has_ui=true ]
      entrypoint: ux-audit
    - id: react-pro
      phases: [ execute ]
      capabilities: [ design component boundaries ]
      when: [ framework=react ]
    - id: nextjs-pro
      phases: [ execute, verify ]
      capabilities: [ select rendering and caching boundaries ]
      when: [ framework=nextjs ]
      entrypoint: nextjs-audit
    - id: tailwind-kit
      phases: [ execute ]
      capabilities: [ compose maintainable utilities, configure Tailwind v4 ]
      when: [ styling=tailwind ]
    - id: api-architect
      phases: [ execute, verify ]
      capabilities: [ contract design ]
      when: [ has_api=true ]
      entrypoint: api-audit
    - id: data-modeler
      phases: [ execute, verify ]
      capabilities: [ data-modeling ]
      when: [ has_database=true, has_schema=true ]
      entrypoint: schema-validate
    - id: cloudflare-workers
      phases: [ execute, verify ]
      capabilities: [ workerd-runtime ]
      when: [ provider=cloudflare ]
      entrypoint: wrangler-audit
    - id: nodejs-pro
      phases: [ execute ]
      capabilities: [ service-architecture ]
      when: [ runtime=node, runtime=bun, runtime=deno ]
    - id: python-pro
      phases: [ execute ]
      capabilities: [ service-architecture ]
      when: [ runtime=python ]
    - id: ai-engineering
      phases: [ execute ]
      capabilities: [ llm-sdk-integration ]
      when: [ has_ai=true ]
    - id: mcp-management
      phases: [ execute ]
      capabilities: [ tool routing ]
      when: [ has_mcp=true ]
    - id: agent-browser
      phases: [ verify ]
      capabilities: [ interaction verification ]
      when: [ has_ui=true ]
    - id: typescript-expert
      phases: [ execute, verify ]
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
gates: [ scope, preflight, security, verification, completion ]
approval_gates:
  - before_phase: execute
    requires: Explicit user approval of the decomposed plan, disjoint `owned_paths`/worktrees, shared-manifest serialization, and blast-radius boundaries.
last_reviewed: 2026-12-30
review_interval_days: 90
---

# /autopilot - Multi-Workstream Orchestration

Coordinate parallel or wave-based workstreams under strict ownership/worktree isolation, serialized shared manifests, checkpoint ledgers, and Independent Read-Only Verification.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- autopilot --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `project-planner`, `lifecycle-orchestrator`, `code-constitution`, `context-engineering`, `execution-reporter`, `code-craft`, `security-scanner` [`security-audit`, lazy], `test-architect`
- **Conditional:** `smart-router`, `studio` [`search`], `design-system` [`ux-audit`], `react-pro`, `nextjs-pro` [`nextjs-audit`], `tailwind-kit`, `api-architect` [`api-audit`], `data-modeler` [`schema-validate`], `cloudflare-workers` [`wrangler-audit`], `nodejs-pro`, `python-pro`, `ai-engineering`, `mcp-management`, `agent-browser`, `typescript-expert` [`ts-hygiene`], `problem-checker` [`check`, lazy]

## Phases

1. **route**: Detect stack manifests (`--auto-context`, `--scope`) and resolve required + conditional domain skills.
2. **plan**: Freeze interfaces, assign disjoint `owned_paths` or worktrees, classify risk, and initialize the checkpoint ledger. *(JIT load: `lifecycle-orchestrator`, `project-planner`, `code-constitution`, `context-engineering`)*
3. **design**: Define accessible UI tokens and design direction when `has_ui=true`.
4. **execute**: Execute approved workstreams with inner-loop checks and bounded retries. *(JIT load: `lifecycle-orchestrator`, `code-craft`, `execution-reporter`)*
5. **integrate**: Merge waves in dependency order, reconcile shared manifests, and update the checkpoint ledger. *(JIT load: `lifecycle-orchestrator`, `context-engineering`)*
6. **verify**: Run outer-loop tests, `security-audit`, domain audits, and an Independent Read-Only Verifier diff review (validate verdict via `--validate-handoff verdict`). *(JIT load: `security-scanner`, `test-architect`)*
7. **complete**: Report workstream ownership, verifier verdict, evidence, skips, Candidate Lessons, and residual risk. *(JIT load: `execution-reporter`)*

## Approval Gates (Hard Stop)

- Before **execute**: Explicit user approval of the decomposed plan, disjoint `owned_paths`/worktrees, shared-manifest serialization, and blast-radius boundaries.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) + [execution-orchestration.md](references/execution-orchestration.md) (index: [execution-protocol.md](references/execution-protocol.md)).
- Mutation contract: Never run repository-wide reset, clean, or restore; use inner-loop targeted checks during iteration and outer-loop gates before completion, preserving unrelated edits.

## Completion Gate

- Every workstream has explicit ownership, zero overlapping conflicts, and direct verification evidence.
- Integrated outer-loop tests, typechecks, applicable audits, and Independent Read-Only Verifier pass.
- No unresolved required route, circuit breaker, or unapproved destructive boundary remains.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
