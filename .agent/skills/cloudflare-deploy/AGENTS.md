# Cloudflare Deploy Agent Rules

> Generated from 1 source rules for cloudflare-deploy v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Verified Cloudflare Workers, Pages, and D1 Release Process](rules/engineering-spec.md) | Verify Wrangler authentication and inspect the current live release (`wrangler deployments list` / `wrangler versions list` for Workers, or `wrangler pages deployment list --project-name <name>` for P |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
