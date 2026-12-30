---
name: git-workflow
description: This skill should be used when the user asks to "create a commit", "prepare a pull request", "choose a branch strategy", "rebase a branch", or "recover Git history". Do not use it for deployment pipeline design or code-review findings.
metadata:
  id: git-workflow
  schema_version: "2.0.0"
  type: knowledge
  category: delivery
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["create a commit", "prepare a pull request", "choose a branch strategy", "rebase a branch", "recover Git history"]
  negative_triggers: ["design a deployment pipeline", "review code quality", "configure GitOps reconciliation"]
  coordinates_with: [cicd-pipeline, code-review, security-scanner]
  capabilities: [commit-planning, branch-management, pull-request-preparation, history-recovery]
  platforms: [git, github, gitlab]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Git Workflow

Produce atomic, reviewable Git history while preserving unrelated user edits, enforcing repository branch policy, and keeping every history operation recoverable.

## Workflow

1. **Inspect First**: Run read-only checks (`git status -sb`, `git branch -vv`, `git diff --stat`, `git log -n 5 --oneline`) to map branch tracking, staged state, and unrelated working-tree modifications.
2. **Isolate Parallel Work**: Prefer `git worktree add` for parallel branches or clean verification builds instead of juggling `git stash` stacks across a dirty working tree.
3. **Stage Intentionally**: Partition cohesive changes by path or hunk (`git add -p`); exclude secrets, `.env` files, build artifacts, and unrelated user edits.
4. **Verify Before Commit**: Run task-relevant checks and secret scans; never bypass hooks with `--no-verify` unless explicitly authorized by the user.
5. **Choose Integration Strategy Explicitly**:
   - **Squash merge**: default for noisy feature PRs into `main` to keep linear revertible history.
   - **Rebase + fast-forward**: only for unshared local/PR branches with explicit team policy; never rebase commits already shared with collaborators.
   - **Merge commit**: when preserving multi-commit milestone provenance or release-branch history matters.
6. **Push & PR Safely**: Re-read `git show --stat` / `git diff origin/<base>...HEAD`; push or merge only when explicitly within scope, and use `--force-with-lease --force-if-includes` for any authorized branch rewrite.

## Destructive & Recovery Guardrails

- Resolve exact SHAs and create a backup branch/tag (`git branch backup/<name> HEAD`) before any rebase, filter, or reset.
- Recover lost local commits via `git reflog` before attempting manual reconstruction; use `git revert` (not history rewrite) on protected/shared branches.
- Require explicit user authorization before `push`, `merge`, `rebase`, `reset`, `clean`, or branch deletion.

## LLM Red Flags

- Running `git reset --hard`, `git clean -fd`, or `git checkout -- .` on a dirty working tree and wiping unrelated user edits.
- Using bare `git push --force` instead of `git push --force-with-lease --force-if-includes` after an authorized rebase.
- Switching branches over dirty changes with blind `git stash` chains instead of `git worktree add` isolation.
- Passing `--no-verify` or `git commit -a` to bypass failing hooks or sweep untracked/unrelated modifications into a commit.
- Rebasing a shared branch (`main`, `develop`, or a branch with co-authors) instead of using `git revert` or a merge commit.
- Treating a missing secret scanner or skipped pre-commit hook as a clean commit gate.

## Exit Gate & Resources

Require intentional paths, passing relevant checks, zero detected secrets, and authorized remote effects. Read [rules/engineering-spec.md](rules/engineering-spec.md) for recovery procedures and [AGENTS.md](AGENTS.md) for the compiled rule manifest.
