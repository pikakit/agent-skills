---
name: security-scanner
description: Review source security, audit dependencies, threat-model apps, check OWASP risks, and prioritize vulnerabilities. Not for pentests or login flows.
metadata:
  id: security-scanner
  schema_version: 2.0.0
  type: hybrid
  category: security
  risk_tier: critical
  version: 4.0.0
  author: pikakit
  triggers: [review source security,audit dependencies,threat-model an application,check OWASP risks,prioritize vulnerabilities]
  negative_triggers: [conduct a penetration test,implement login,general code review]
  coordinates_with: [offensive-sec,auth-patterns,cicd-pipeline,code-review,knowledge-compiler]
  capabilities: [source-review,dependency-audit,threat-modeling,risk-triage,secret-detection]
  entrypoints:
    security-audit: {script: .agent/skills/security-scanner/scripts/security_audit.ts,network: false,read_only: true,args_template: [--root,"{project}",--format,json]}
  platforms: [repository,web,api,cloud]
  last_reviewed: 2026-12-30
  review_interval_days: 90
---

# Security Scanner

Find defensible security issues, preserve redacted evidence, and fail closed whenever coverage or tooling is incomplete.

## Workflow

1. Inventory assets, entry points, trust boundaries, data classes, outbound sinks, AI/MCP surfaces, and deployment environment.
2. Select controls from OWASP ASVS, OWASP LLM/Agentic Top 10, NIST SP 800-63B-4, and SLSA supply-chain baselines.
3. Run repository-local tools only (no implicit network package downloads); record command, version, exit code, and redacted output.
4. Trace untrusted input to sensitive sinks (SQL, shell, SSRF, HTML, LLM tools) and confirm exploit preconditions before reporting.
5. Rank findings by likelihood, exposure, privilege, blast radius, and business impact.
6. Propose the smallest root-cause remediation paired with a regression test.
7. Re-scan after remediation and report coverage gaps explicitly as unresolved risk.

## Result States (4-State Fail-Closed Verdict)

- `PASS`: all applicable checks executed cleanly and zero findings remain.
- `FINDINGS`: one or more evidenced findings remain.
- `INCOMPLETE`: a required tool, target, permission, or runtime evidence source was unavailable.
- `ERROR`: the scanner or parser failed. Never translate `INCOMPLETE` or `ERROR` into `PASS`.

## LLM Red Flags

- Setting `X-XSS-Protection: 1; mode=block` (deprecated XSS-auditor side-channel hazard) instead of `X-XSS-Protection: 0` plus strict nonce/`strict-dynamic` CSP.
- Enforcing legacy 8-character password-only rules or forced rotation instead of NIST SP 800-63B-4 (`>=15` chars password-only or `>=8` with MFA + breached-password blocklist).
- Fetching user-controlled URLs without DNS-rebinding defense, private/link-local/metadata IP blocking (`169.254.169.254`), and egress allowlists.
- Feeding untrusted web, RAG, or MCP tool output directly into privileged tools, shell/SQL sinks, or unsanitized HTML (indirect prompt injection / excessive agency).
- Unpinned GitHub Actions tags, missing lockfiles/SBOMs, or invoking implicit `npx` network downloads during an audit.
- Reporting raw grep hits without verifying reachability and exploit preconditions, or leaking live secrets into reports.

## Routing

- Read [auth-patterns.md](rules/auth-patterns.md) for defensive identity-code review.
- Read [checklists.md](rules/checklists.md) for OWASP, SSRF, LLM/MCP, NIST 800-63B-4, headers, and SBOM/SLSA release gates.
- Read [engineering-spec.md](rules/engineering-spec.md) for fail-closed triage and reporting contracts.
- Use `.agent/skills/knowledge-compiler/scripts/secret-scanner.ts` for zero-download repository secret detection.

## CLI

```bash
# Offline zero-dependency static security audit (eval/exec, XSS/CORS, client secrets, SQL/JWT/cookie hygiene)
node --import tsx .agent/skills/security-scanner/scripts/security_audit.ts [targetDir] [--root <dir>] [--format text|json] [--json]
```

Exit codes: `0` passed or `SKIPPED (not_configured)` (prints `WARN [security]` in text mode), `1` security errors found, `2` invalid flags or runtime error.

## Output Contract

For each finding, return location, redacted evidence, violated control, exploit preconditions, impact, confidence, minimal remediation, regression test, and primary source. Never leak credentials or tokens.
