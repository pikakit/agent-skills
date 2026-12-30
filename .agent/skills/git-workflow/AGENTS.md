# Git Workflow Agent Rules

> Generated from 1 source rules for git-workflow v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Reviewable Git Change Process](rules/engineering-spec.md) | Protect dirty user trees with worktree isolation, stage cohesive secret-free commits, enforce reflog/backup safety and --force-with-lease --force-if-includes on authorized rewrites, and never bypass h |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
