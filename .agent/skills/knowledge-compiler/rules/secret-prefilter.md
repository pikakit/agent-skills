---
title: Secret Prefilter Gate
kind: process
impact: critical
tags: [security, secrets, knowledge]
applies_to: [knowledge-compiler]
last_reviewed: "2026-12-30"
sources:
  - title: OWASP Secrets Management Cheat Sheet
    url: https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html
---

# Secret Prefilter Gate

Run the repository secret scanner before writing raw signals, compiled concepts, patterns, indexes, or ADRs. Keep detection logic in the tested scanner rather than duplicating regex tables in documentation.

## Preconditions

- Identify every candidate file and the project root.
- Keep the original content in memory until scanning succeeds.
- Confirm the local TypeScript runner and scanner path without network installation.

## Procedure

1. Normalize content using the scanner's supported Unicode handling.
2. Scan the complete candidate content and path, including hidden project knowledge directories.
3. Collect every match, redact the sensitive value, and preserve only type and location in diagnostics.
4. Treat read, stat, parse, and scanner execution failures as errors.
5. Block the write on any match and request genuinely redacted source content.
6. Write only after a clean result, then scan the resulting project knowledge path again.

Do not add broad allowlists. Exempt only unmistakable placeholders already covered by scanner tests. Never print a discovered value, even in debug or JSON output.

## Rollback

If a post-write scan fails, restore the exact previous bytes or remove the newly created file, then rotate any credential that may have reached durable storage or logs.

## Exit Gate

Pass only when both candidate and persisted content scan cleanly and the scanner completed without I/O errors. Findings return validation failure; scanner or filesystem errors return an operational error.

Invoke through the repository's local command contract (or direct `node --import tsx` in consumer repos; `--all` scans `process.cwd()` and `--root <projectRoot>` targets an explicit repository root):

```bash
npm run secret:scan -- <path> --format json
npm run validate:secrets
node --import tsx <kit>/.agent/skills/knowledge-compiler/scripts/secret-scanner.ts --root <projectRoot> --format json
```
