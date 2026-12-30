---
id: build
schema_version: 2.0.0
version: 5.1.0
description: Plan, design, implement, secure, and verify a full-stack web application or feature by routing only the frontend, backend, data, SEO, and browser skills that match the repository.
tier: core
kind: pipeline
execution_mode: mutation
effort_profiles: [ standard, deep ]
risk_tier: high
triggers:
  - build an application
  - implement this product plan
  - create a full-stack feature
  - scaffold a new SaaS dashboard or web app
  - build frontend and backend together
negative_triggers:
  - review code without changing files
  - deploy an existing build to production
  - make a tiny single-file tweak only
platforms: [ windows, linux, macos ]
network_policy: deny_by_default
timeout_minutes: 90
side_effects: [ read, write, process ]
skills:
  required:
    - id: project-planner
      phases: [ plan ]
      capabilities: [ task decomposition ]
    - id: lifecycle-orchestrator
      phases: [ plan, implement ]
      capabilities: [ phase orchestration ]
    - id: code-craft
      phases: [ implement ]
      capabilities: [ scope implementation changes ]
    - id: test-architect
      phases: [ verify ]
      capabilities: [ map risks to test layers ]
  conditional:
    - id: smart-router
      phases: [ route ]
      capabilities: [ skill selection ]
      when: [ resolver_mode=declarative_fallback, ambiguous=true ]
    - id: context-engineering
      phases: [ plan ]
      capabilities: [ handoff specification ]
      when: [ has_api=true && has_ui=true, is_monorepo=true ]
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
      phases: [ implement ]
      capabilities: [ design component boundaries ]
      when: [ framework=react ]
    - id: nextjs-pro
      phases: [ implement, verify ]
      capabilities: [ select rendering and caching boundaries ]
      when: [ framework=nextjs ]
      entrypoint: nextjs-audit
    - id: tailwind-kit
      phases: [ implement ]
      capabilities: [ compose maintainable utilities, configure Tailwind v4 ]
      when: [ styling=tailwind ]
    - id: mobile-design
      phases: [ verify ]
      capabilities: [ review mobile accessibility ]
      when: [ has_mobile=true ]
      entrypoint: mobile-audit
      load_mode: on_failure
    - id: seo-optimizer
      phases: [ verify ]
      capabilities: [ metadata review ]
      when: [ has_seo=true ]
      entrypoint: seo-check
      load_mode: on_failure
    - id: api-architect
      phases: [ implement, verify ]
      capabilities: [ contract design ]
      when: [ has_api=true ]
      entrypoint: api-audit
    - id: data-modeler
      phases: [ implement, verify ]
      capabilities: [ data-modeling ]
      when: [ has_database=true, has_schema=true ]
      entrypoint: schema-validate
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
      capabilities: [ ADK agent selection ]
      when: [ framework=google-adk ]
    - id: mcp-builder
      phases: [ implement ]
      capabilities: [ MCP capability design ]
      when: [ has_mcp=true ]
    - id: auth-patterns
      phases: [ secure ]
      capabilities: [ authentication-design ]
      when: [ auth=true ]
    - id: security-scanner
      phases: [ secure ]
      capabilities: [ risk-triage ]
      when: [ has_api=true, auth=true, has_database=true ]
      entrypoint: security-audit
      load_mode: on_failure
    - id: agent-browser
      phases: [ verify ]
      capabilities: [ interaction verification ]
      when: [ has_ui=true ]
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
    requires: Explicit user confirmation before destructive schema migrations, auth/security architecture changes, or adding paid external services.
last_reviewed: 2026-12-30
review_interval_days: 180
---

# /build - Application Build

Deliver a full-stack feature or app from observed manifests with proportional planning, security review, and verified checks.

## Skill Routing (JIT)

Resolve via `npm run workflow:resolve -- build --auto-context` (or declarative YAML fallback in consumer repos). Read each selected skill's `SKILL.md` before its first active phase; skip unmatched conditional routes (see YAML `when:` predicates above).

- **Required:** `project-planner`, `lifecycle-orchestrator`, `code-craft`, `test-architect`
- **Conditional:** `smart-router`, `context-engineering`, `studio` [`search`], `design-system` [`ux-audit`], `react-pro`, `nextjs-pro` [`nextjs-audit`], `tailwind-kit`, `mobile-design` [`mobile-audit`, lazy], `seo-optimizer` [`seo-check`, lazy], `api-architect` [`api-audit`], `data-modeler` [`schema-validate`], `cloudflare-workers` [`wrangler-audit`], `nodejs-pro`, `python-pro`, `ai-engineering`, `google-adk-python`, `mcp-builder`, `auth-patterns`, `security-scanner` [`security-audit`, lazy], `agent-browser`, `typescript-expert` [`ts-hygiene`], `problem-checker` [`check`, lazy]

## Phases

1. **route**: Detect manifests (`--auto-context`, `--scope`) and resolve matching skills.
2. **plan**: Define file boundaries, interfaces, dependencies, and acceptance tests. *(JIT load: `lifecycle-orchestrator`, `project-planner`)*
3. **design**: Specify accessible tokens and visual hierarchy when `has_ui=true`.
4. **implement**: Apply minimal edits with selected skills and inner-loop checks. *(JIT load: `lifecycle-orchestrator`, `code-craft`)*
5. **secure**: Audit auth, input boundaries, and data handling when API/auth/DB change.
6. **verify**: Run build, tests, applicable domain audits, and observed UI checks. *(JIT load: `test-architect`)*
7. **complete**: Report evidence, checks, skips, Candidate Lessons, and residual risk.

## Approval Gates (Hard Stop)

- Before **implement**: Explicit user confirmation before destructive schema migrations, auth/security architecture changes, or adding paid external services.

## Execution & Rollback

Follow [execution-core.md](references/execution-core.md) + [execution-orchestration.md](references/execution-orchestration.md) (index: [execution-protocol.md](references/execution-protocol.md)).
- Mutation contract: Never run repository-wide reset, clean, or restore; use inner-loop targeted checks during iteration and outer-loop gates before completion, preserving unrelated edits.

## Completion Gate

- Build, typecheck, and risk-mapped unit/integration tests pass without regressions.
- Applicable domain audits and security checks executed with zero unresolved errors.
- UI or preview readiness is claimed only with observed browser/DOM evidence.

Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).
