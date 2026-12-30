# Shell Script Agent Rules

> Generated from 1 source rules for shell-script v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Shell Script Safety Gate](rules/engineering-spec.md) | Enforce explicit interpreter targets, strict-mode pitfall guards, full quoting and Bash arrays, mktemp plus EXIT traps, BSD/GNU portability checks, shellcheck linting, and validated destructive roots. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
