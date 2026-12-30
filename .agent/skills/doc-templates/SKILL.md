---
name: doc-templates
description: This skill should be used when the user asks to draft a README, document an API, record an architecture decision, create a changelog, or structure a Mermaid diagram.
metadata:
  id: doc-templates
  schema_version: "2.0.0"
  type: knowledge
  category: content
  risk_tier: standard
  version: "3.9.224"
  author: pikakit
  triggers: ["draft a README", "document an API", "record an architecture decision", "create a changelog", "structure a Mermaid diagram"]
  negative_triggers: ["write marketing copy", "design an API contract", "implement a documentation website"]
  coordinates_with: [project-planner, api-architect, system-design]
  capabilities: ["README structure", "API documentation", "ADR authoring", "changelog structure", "diagram documentation"]
  platforms: [markdown, OpenAPI, Mermaid]
  last_reviewed: "2026-12-30"
  review_interval_days: 365
---

# Doc Templates

Create maintainable technical documentation from verified project facts, explicit audience goals, and clean Diátaxis separation.

## Workflow

1. Identify the audience, Diátaxis quadrant (Tutorial, How-To, Reference, or Explanation), source of truth, owner, and format.
2. Inspect actual commands, scripts, API schemas, environment variables, and behavior before writing.
3. Choose the smallest applicable template from [rules/doc.md](rules/doc.md); omit irrelevant sections rather than leaving placeholder stubs.
4. Use stable headings, relative links, quoted Mermaid node labels, and copy-pasteable examples with prerequisites.
5. Exclude secrets and redact private operational identifiers.
6. Verify commands, relative links, code fences, Mermaid syntax, and parity with implementation.

## LLM Red Flags

- Mixing Diátaxis modes on one page (interleaving beginner tutorials, step-by-step runbooks, exhaustive API reference, and architecture essays).
- Mutating an `Accepted` ADR in place instead of authoring a new ADR that marks the prior record `Superseded by ADR-NNN`.
- Dumping raw `git log` commit titles into `CHANGELOG.md` instead of Keep a Changelog categories (`Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, `Security`).
- Authoring an `llms.txt` containing unverified commands, outdated stacks, or missing project invariants.
- Leaving unquoted special characters in Mermaid labels (`id[Auth (v2)]` breaks parsers — quote as `id["Auth (v2)"]`) or nesting triple-backtick code blocks inside triple-backtick outer fences instead of four-backtick fences.

## Boundaries

Use `api-architect` to design contracts and `system-design` to decide architecture. This skill documents accepted decisions; it does not manufacture them. Do not advertise preview, editor, or rendering capabilities unless the repository contains and validates the corresponding executable.

Read [rules/doc.md](rules/doc.md) for focused templates and [rules/engineering-spec.md](rules/engineering-spec.md) for the publication gate.
