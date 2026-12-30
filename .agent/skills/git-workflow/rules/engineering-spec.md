---
title: Reviewable Git Change Process
summary: Protect dirty user trees with worktree isolation, stage cohesive secret-free commits, enforce reflog/backup safety and --force-with-lease --force-if-includes on authorized rewrites, and never bypass hooks.
kind: process
impact: high
tags: [git, commit, pull-request, recovery, worktree]
applies_to: [git, github, gitlab]
last_reviewed: "2026-12-30"
sources:
  - title: Git Worktree Reference
    url: https://git-scm.com/docs/git-worktree
  - title: Git Push and Force-With-Lease Reference
    url: https://git-scm.com/docs/git-push
  - title: Git Reflog Recovery Reference
    url: https://git-scm.com/docs/git-reflog
  - title: GitHub Managing Protected Branches
    url: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches
---

# Reviewable Git Change Process

## Preconditions

Inspect repository instructions, current branch, worktree status, staged/unstaged diffs, remotes, hooks, and branch protections. Separate task modifications from unrelated user edits. Require explicit user authorization before push, merge, rebase, reset, clean, force-push, or branch deletion.

## Procedure

1. Use `git worktree add` when parallel branch work or clean builds are needed rather than disrupting a dirty working tree.
2. Partition intended changes into atomic, cohesive commits without sweeping unrelated files (`git add <paths>` or `git add -p`, never blind `git add -A` on shared trees).
3. Inspect staged diffs for secrets, credentials, generated artifacts, and accidental binary blobs; keep raw secret values out of logs.
4. Run applicable tests, typechecks, and repository hooks without `--no-verify`; report unavailable checks honestly.
5. Commit with a clear, imperative, scoped message explaining intent and outcome, then verify the commit against its base branch.
6. Integrate according to repository policy (squash for noisy PRs, rebase only on unshared branches, merge commit when branch provenance is required).
7. Prepare pull requests with behavior summary, risk, verification evidence, and rollback notes; execute remote pushes only when authorized.

## Rollback

Before any authorized history rewrite, resolve exact commit SHAs and create a local backup ref (`git branch backup/<topic> HEAD`). Recover local commits via `git reflog` or the backup ref. On shared or protected branches, reverse bad changes with `git revert` rather than rewriting published history. When an authorized remote rewrite is unavoidable, use `git push --force-with-lease --force-if-includes`—never unconditional `--force`. Never run `git reset --hard` or `git clean -fd` against unverified user modifications.

## Exit Gate

Exit only when included paths are intentional, validation and hooks passed without bypass, zero secrets are staged, the diff is reviewable, and remote actions match explicit authorization. Report any unpushed commits, backup refs, worktrees, or unresolved conflicts explicitly.
