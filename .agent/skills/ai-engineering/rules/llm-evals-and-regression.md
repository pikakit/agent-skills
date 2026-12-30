---
title: LLM Evals and CI Regression Gates
summary: Gate prompt, model, and retrieval changes on versioned golden datasets using deterministic assertions first, calibrated pairwise position-swapped judges second, and explicit CI thresholds.
kind: process
impact: high
tags: [ai-engineering, evals, testing, ci]
applies_to: [typescript, python, edge, cloud]
last_reviewed: "2026-12-30"
sources:
  - title: OpenAI Evals Guide
    url: https://platform.openai.com/docs/guides/evals
  - title: Anthropic Developing Tests and Evals
    url: https://docs.anthropic.com/en/docs/test-and-evaluate/develop-tests
---

# LLM Evals and CI Regression Gates

## Preconditions

- Pin the exact model snapshot, prompt template version, tool schemas, retrieval index version, and decoding parameters (`temperature`, `max_tokens`) under test.
- Maintain a version-controlled golden dataset covering happy paths, boundary inputs, refusal/abstention cases, tool failures, and adversarial prompt-injection cases—scrubbed of production PII.
- Define explicit pass thresholds per metric (correctness, schema validity, safety/refusal, latency P95, and token cost per request) before running comparisons.

## Procedure

1. **Run deterministic graders first (fast, zero variance)**:
   - Assert strict JSON Schema / Pydantic / Zod validity, forbidden-pattern checks (no leaked secrets/PII), exact/regex field matches, citation `sourceId` membership, and expected tool-call trajectories.
   - Fail immediately on deterministic safety or schema regressions before spending budget on judge models.
2. **Calibrate LLM-as-judge graders only for open-ended rubric criteria**:
   - Use a binary or narrow integer rubric with concrete pass/fail examples; require a brief reasoning field before the score.
   - Validate judge agreement against human-labeled golden examples (target high agreement / Cohen's kappa) before trusting the judge in CI.
   - For A/B candidate comparisons, run **pairwise evaluation twice with swapped `(A, B)` vs `(B, A)` positions** to eliminate position bias; mark inconsistent swaps as ties or flag for human review.
3. **Measure variance across repeats**:
   - Run stochastic paths multiple trials (`k >= 3`) on the smoke/canary subset and report pass@1 alongside mean/min scores rather than cherry-picking a single green run.
4. **Enforce CI tiers**:
   - **PR gate**: fast deterministic + fixture-mocked unit suite + compact golden smoke set (blocked on hard regressions).
   - **Pre-release / nightly gate**: full golden dataset + adversarial suite + cost/latency budget delta vs the current production baseline.
5. **Archive eval artifacts**: store redacted inputs, outputs, scores, model snapshot ID, and commit SHA per release candidate.

## Rollback

Revert the prompt template, schema, retrieval config, or pinned model snapshot to the last baseline that passed the full eval suite. Never lower a safety or accuracy threshold silently to make a failing PR pass.

## Exit Gate

Pass only when 100% of deterministic schema and safety assertions succeed, calibrated rubric scores meet or exceed baseline thresholds without statistically material regression, P95 latency and token cost remain within budget, and the evaluated artifact matches the pinned production config.
