# Code Craft Agent Rules

> Generated from 1 source rules for code-craft v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Verification Scripts Reference](rules/verification-scripts.md) | Execute declared repo-local validation scripts without implicit package downloads, classify results under the 5-state taxonomy, honor v5 approval and rollback boundaries, and require fresh passing gat |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
