# Workflow Execution Core (Tier 1)

Core invariants for all PikaKit workflows. Heavy workflows also load [execution-orchestration.md](execution-orchestration.md); full index: [execution-protocol.md](execution-protocol.md).

## Fast-Path Bypass

Plain Q&A or `<=1`-file non-critical edits (no auth/schema/config/API): act directly with 1 targeted check; skip ceremony and Receipt.

## Portable 3-Tier Resolution

1. Match a positive trigger; observe real manifests, never fabricate context.
2. Use first available tier:
   - **Tier 1:** `.agent/runtime/*.mjs` or `npm run workflow:resolve -- <wf> --auto-context` (`--effort`, `--scope`, `--changed-from`, `--max-full-skills`, `--with-knowledge --task`, `--context k=v`).
   - **Tier 2:** External kit CLI (`--project . --auto-context`).
   - **Tier 3:** Declarative YAML + `.agent/catalog.json` + `SKILL.md` + manifests (`resolver_mode: declarative_fallback`).
3. **Fail-Closed Exit `2`:** Stop on unsupported `--effort`, invalid flags, or missing required skill/capability/entrypoint; report skips explicitly (`condition_not_met` / `effort_below_minimum`).

## Effort Proportionality & JIT Loading

- **`load_mode: full`:** Read `SKILL.md` before first active phase; load `rules/*.md` on demand.
- **`load_mode: on_failure`:** Run `recommended_commands` (`runtime_argv`/`argv`) directly; read `SKILL.md` only on fail/warn.
- **`--max-full-skills <N>`:** Defaults to `3` on `quick`, demoting overflow read-only conditional skills to `on_failure` (`budget_demoted_to_on_failure`), never dropping required skills.
- Run inner-loop checks during edits and outer-loop gates before completion.

## Approval Gates, Safe Execution & Bounded Self-Healing

- Honor `## Approval Gates (Hard Stop)` before irreversible or high-authority actions.
- Run declared local entrypoints only (`shell: false`, `windowsHide: true`, bounded timeouts, owned cleanup); never use `npx`.
- Cap retries at `max_iterations: 3` with a new hypothesis each attempt; trip the **circuit breaker** if the same error recurs twice or regresses out of scope.

## Fail-Closed 5-State Taxonomy & Honest Rollback

Track checks as `passed | failed | skipped | error | timeout`: exit `0` pass (skips explicit), `1` defect, `2` config/missing checker/timeout/zero-check error. Reject zero-test green runs.

Preserve unrelated edits; never run repo-wide Git reset/clean/restore or broad kills. Byte-exact rollback applies only to transactional tools (`problem-checker --fix`, `knowledge-store.ts`), owned PIDs, and verified deployment IDs.

## Evidence-Bound Execution Receipt

Close completed `mutation`, `verification`, `service`, `deployment`, or multi-step runs (omit on Fast-Path Bypass, Q&A, `--format json`):

```text
[⚡PikaKit] /<workflow> (<effort>) · resolver: <resolver_mode>
├─ Skills: <actually-read full skills> (+<N> lazy verifiers; <M> skipped)
└─ Checks: <P> passed, <F> failed, <S> skipped (<reason>) · <K> files changed [· verifier: <VERIFIED|REJECTED|single_agent_cold_diff>]
```

Optional knowledge line when a verified reusable lesson emerged:
- Default: `📝 Candidate Lesson: <concise verified claim> — run /knowledge capture to persist`
- Persisted (ONLY after `capture --apply`, `compile`, `knowledge-linter` exit `0`): `📚 Learned: [<SIG-ID>] — .agent/knowledge/signals/<SIG-ID>.md (secret-scan clean, lint passed)`

**Anti-Theater:** Emit only after completion (no `INIT -> RUNNING` or `L0-L3`), list only read skills/executed checks, never collapse `skipped`/`error`/`timeout` into `passed`.
