---
trigger: always_on
id: dynamic-skill-detection
schema_version: 2.0.0
version: 4.0.0
type: governance
risk_tier: high
activation: always_on
canonical_topics: [skill-resolution, workflow-routing, capability-enforcement]
applies_to: [workflow-execution, skill-invocation]
coordinates_with:
  skills: [smart-router]
  workflows: []
  knowledge: []
last_reviewed: 2026-09-29
review_interval_days: 180
sources:
  - internal_ref: .agent/standards/workflow.schema.json
  - internal_ref: .agent/standards/PRODUCTION_RUBRIC.md
---

# Workflow and Skill Resolution

Use schema-validated descriptors as the routing source. Do not inject a skill from keyword similarity, a stale inventory, or remembered instructions.

## Workflow Route

1. Select a workflow only when its positive triggers match the request and its negative triggers do not describe the request better.
2. Collect observed repository and request context such as runtime, framework, platform, provider, language, or requested test layer. Do not invent context to force a route.
3. Run `npm run workflow:resolve -- <workflow> --context key=value` using only those observations.
4. Treat required routes as mandatory and unmatched conditional routes as `skipped/condition_not_met`.
5. Read every selected skill's `SKILL.md` completely before its first declared phase, then load referenced rules progressively.
6. Use only capabilities declared by the descriptor. Invoke executable or hybrid skills only through the entrypoint returned by the resolver.

The canonical descriptor contract is [workflow.schema.json](../standards/workflow.schema.json), and common execution semantics are defined by [the workflow execution protocol](../workflows/references/execution-protocol.md).

## Direct Skill Requests

Honor an explicitly requested installed skill when its descriptor applies to the task and no higher authority conflicts. Read its `SKILL.md` before use. If the requested skill is missing, inapplicable, or conflicts with the selected workflow, explain the mismatch instead of silently substituting it.

When no workflow applies, evaluate skill descriptor triggers, negative triggers, capabilities, and platform support. Use `smart-router` to resolve genuine overlap. Coordination metadata permits collaboration; it does not automatically invoke every related skill.

## Failure Contract

Stop with configuration error when a required skill, capability, descriptor, or entrypoint is missing or invalid. Never install dependencies implicitly, execute a knowledge-only skill as a command, apply a skill from memory, or report a skipped route as selected or executed.

Generated workflow artifacts must remain synchronized through the repository's workflow audit and check commands. Do not edit generated routing details in global rules.
