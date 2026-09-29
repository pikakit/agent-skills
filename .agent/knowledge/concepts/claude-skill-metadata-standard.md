---
id: CON-003
schema_version: 1.0.0
kind: concept
title: Skill metadata is governed by the tracked schema
status: verified
scope:
  workspace: agent-skill-kit
  components: [skills, validation]
claim: Skill metadata must be parsed as YAML and validated against the tracked skill schema rather than inferred from historical editor conventions.
evidence:
  - type: repo_file
    ref: .agent/standards/skill.schema.json
    result: supports
    verified_at: 2026-09-29T00:00:00Z
  - type: repo_file
    ref: .agent/scripts/skill-audit.ts
    result: supports
    verified_at: 2026-09-29T00:00:00Z
provenance:
  type: repository_verification
  refs: [.agent/standards/skill.schema.json, .agent/scripts/skill-audit.ts]
confidence: high
valid_when:
  - field: workspace
    operator: equals
    value: agent-skill-kit
last_verified: 2026-09-29
review_interval_days: 180
supersedes: []
---

# Skill Metadata Is Governed by the Tracked Schema

## Summary

`SKILL.md` frontmatter is a public interface. The repository's version-controlled schema defines the accepted fields, enums, routing metadata, and review policy. Historical claims about another tool's allowable top-level keys are not authority for this repository.

## Application

- Parse frontmatter with a YAML parser.
- Validate every descriptor against `.agent/standards/skill.schema.json`.
- Preserve public skill identity during mechanical migrations.
- Use the existing audit and migration map to detect drift or knowledge loss.
- Do not invent metadata fields merely because an IDE happens to ignore them.

Automation is appropriate for corpus-wide migrations, but it must produce deterministic output and be followed by schema validation and routing evaluation.

## Evidence

The structured evidence references repository-root paths `.agent/standards/skill.schema.json` and `.agent/scripts/skill-audit.ts`; they are resolved by the knowledge verifier rather than as knowledge-internal Markdown links.
