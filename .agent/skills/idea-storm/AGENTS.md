# Idea Storm Agent Rules

> Generated from 3 source rules for idea-storm v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Idea Storming and Requirements Discovery Gate](rules/engineering-spec.md) | Triage ambiguities into blocking one-way forks vs reversible defaults, ask at most 1-3 option-backed questions, evaluate viable alternatives with explicit non-goals, and hand off consensus decisions. |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | process | [Architecture Debate Process](rules/architecture-debate.md) | Compare at least two viable architectural options against YAGNI, KISS, and shared operational criteria using a structured trade-off matrix, explicit non-goals, and recorded concessions. |
| standard | reference | [Dynamic Question Generation and Socratic Inquiry](rules/dynamic-questioning.md) | Limit discovery to 1-3 consequence-backed multiple-choice questions that prune irreversible architectural forks while defaulting reversible choices and omitting repo-observable facts. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
