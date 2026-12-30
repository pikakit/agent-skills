# Studio Agent Rules

> Generated from 1 source rules for studio v3.9.224. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Studio data and recommendation release gate](rules/engineering-spec.md) | Parse every CSV in strict mode and reject duplicate/empty headers, wrong column widths, missing configured columns, or row-count drift. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
