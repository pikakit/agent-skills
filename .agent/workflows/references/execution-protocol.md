# Workflow Execution Protocol

Apply this protocol to every PikaKit workflow. Workflow-specific routing remains in each workflow descriptor.

## 1. Resolve Scope and Skills

1. Confirm the requested workflow matches a positive trigger and no negative trigger is a better match.
2. Collect only observed context such as runtime, framework, platform, provider, or requested test layer.
3. Resolve required and conditional routes with `npm run workflow:resolve -- <workflow> --context key=value`.
4. Stop with configuration error when a required descriptor, capability, or entrypoint cannot be resolved.
5. Read each selected `SKILL.md` completely before its first phase. Follow referenced rules only when that concern applies.

## 2. Execute Safely

- Treat knowledge skills as instructions, never as commands.
- Execute only scripts declared by executable or hybrid skill entrypoints.
- Use local dependencies and `shell:false`; do not use package runners that may download missing tools.
- Bound every child process with a timeout and terminate only its owned process tree.
- Require explicit target and user intent before network, release, account, or production operations.
- Keep a journal of files created or changed by the workflow.

## 3. Validate Fail-Closed

Use `passed`, `failed`, `skipped`, `error`, and `timeout` for checks.

- Exit `0`: every executed required check passed; optional skips may remain visible.
- Exit `1`: validation executed and found a defect.
- Exit `2`: configuration error, missing required checker, spawn error, timeout, or no applicable check executed.

Never convert missing tooling, operational failure, or empty evidence into a pass. Optional tooling that is absent is `skipped/not_configured`.

## 4. Roll Back by Ownership

Do not use repository-wide reset, clean, restore, or broad process termination. Preserve user changes.

- Restore a file only from a snapshot created by the executable that owns that write.
- Roll back a transaction when its recheck introduces new failures or the checker errors.
- Stop only a process whose PID, cwd, command, port, and start time were recorded by the workflow.
- Roll back a deployment only through a verified provider adapter and recorded deployment ID.

## 5. Capture Knowledge and Complete

Capture knowledge only for a verified reusable lesson. Before writing under `.agent/knowledge/`, load `knowledge-compiler`, run its `secret-scan` entrypoint, preserve evidence, and write to the canonical path.

Report selected skills, skipped routes, commands, changed files, validation evidence, failures, rollback actions, and residual risk. Do not claim readiness without direct evidence.
