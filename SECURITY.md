# Security Policy

## Supported Versions

Security fixes are applied to the latest commit on `main` and the current release line.

| Version | Supported |
| --- | --- |
| `main` / latest `3.9.x` | Yes |
| Older snapshots | No |

## Reporting a Vulnerability

Please **do not** disclose security vulnerabilities, live credentials, tokens, or unredacted exploit payloads in public GitHub issues or pull requests.

Instead, report vulnerabilities privately through one of the following channels:

1. **GitHub Security Advisories (preferred):** https://github.com/pikakit/agent-skills/security/advisories/new
2. **Email:** pikakit@gmail.com with subject `[SECURITY] agent-skill-kit: <short summary>`

Include a clear description of the issue, affected file paths, reproduction steps, and potential impact. We aim to acknowledge reports within 72 hours and coordinate a fix before public disclosure.

## Scope

In-scope components in this repository include:

- **Execution & validation tooling** under `.agent/scripts/` (command spawning, path resolution, timeout and process cleanup boundaries).
- **Secret screening & redaction** in `.agent/skills/knowledge-compiler/scripts/secret-scanner.ts` and evidence capture prefilters.
- **Knowledge compiler & transactional writes** under `.agent/skills/knowledge-compiler/scripts/` (atomic write/rollback guarantees, path traversal protection, and dry-run enforcement).
- **Schema & workflow routing contracts** under `.agent/standards/` and `.agent/workflows/` (fail-closed validation and approval gate enforcement).
- **CI and automation workflows** under `.github/workflows/`.
