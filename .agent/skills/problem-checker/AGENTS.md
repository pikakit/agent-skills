# Problem Checker Agent Rules

> Generated from 1 source rules for problem-checker v3.9.224. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| critical | process | [Transactional diagnostic gate](rules/engineering-spec.md) | Execute the compiler through `process.execPath` with an argument array (`--noEmit --pretty false -p <config>`) and `shell: false`. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
