# Smart Router Agent Rules

> Generated from 1 source rules for smart-router v3.9.224. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Portable Skill Routing and JIT Loading Gate](rules/engineering-spec.md) | Verify that the selected workflow or direct skill matches positive triggers and that no negative trigger describes the request better. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
