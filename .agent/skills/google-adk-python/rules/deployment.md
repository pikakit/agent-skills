---
title: ADK Local Verification, Evaluation, and Cloud Deployment
summary: Verify Google ADK agents locally via InMemoryRunner, adk web, and adk eval before deploying immutable artifacts to Cloud Run or Vertex AI Agent Engine with persistent session services.
kind: process
impact: high
tags: [google-adk, deployment, eval, cloud-run]
applies_to: [google-adk-python]
last_reviewed: "2026-12-30"
sources:
  - title: Google ADK Evaluation Guide
    url: https://google.github.io/adk-docs/evaluate/
  - title: Deploy ADK to Cloud Run
    url: https://google.github.io/adk-docs/deploy/cloud-run/
  - title: Deploy ADK to Vertex AI Agent Engine
    url: https://google.github.io/adk-docs/deploy/agent-engine/
---

# ADK Local Verification, Evaluation, and Cloud Deployment

## Preconditions

- Pin `google-adk`, `google-genai`, Python version, and exact Gemini model snapshots in `pyproject.toml` and lockfile (`uv.lock`).
- Confirm the agent package exposes `root_agent` cleanly (`my_agent/agent.py`) and reads credentials strictly from environment / Secret Manager or Workload Identity—never committed `.env` files.
- Choose a persistent session backend for production (`DatabaseSessionService` on Cloud Run or managed `VertexAiSessionService` on Vertex AI Agent Engine)—never rely on `InMemorySessionService` across multi-replica deployments.

## Procedure

1. **Programmatic fixture testing (`InMemoryRunner`)**:
   ```python
   from google.adk.runners import InMemoryRunner
   from google.genai import types

   runner = InMemoryRunner(agent=root_agent, app_name="support_app")
   session = await runner.session_service.create_session(
       app_name="support_app", user_id="test_user", state={"user:tenant_id": "t_1"}
   )
   events = [
       event async for event in runner.run_async(
           user_id="test_user",
           session_id=session.id,
           new_message=types.Content(role="user", parts=[types.Part(text="Check status")]),
       )
   ]
   ```
2. **Interactive trace inspection**: run `adk web` (local dev UI) or `adk run my_agent` to inspect event streams, `session.state` diffs, and callback short-circuits before writing evals.
3. **Golden-dataset evaluation (`adk eval`)**:
   - Maintain versioned `.evalset.json` trajectories testing expected tool calls (`tool_trajectory_avg_score`) and final responses (`response_match_score`).
   - Run `adk eval my_agent tests/evals/core.evalset.json --config_file_path tests/evals/test_config.json` in CI and block promotion on score regressions.
4. **Deploy to target runtime**:
   - **Cloud Run**: `adk deploy cloud_run --project=$GCP_PROJECT --region=$REGION --service_name=support-agent ./my_agent` (configure least-privilege service account, Secret Manager mounts, max-instances, and request timeouts; do not call models in liveness checks).
   - **Vertex AI Agent Engine**: `adk deploy agent_engine --project=$GCP_PROJECT --region=$REGION --staging_bucket=gs://$BUCKET ./my_agent` for fully managed sessions and tracing.
5. **Canary & telemetry check**: shift traffic gradually while monitoring error rate, P95 latency, token spend, and verifying prompts/PII are redacted in traces.

## Rollback

Route Cloud Run traffic back to the previously recorded immutable revision (`gcloud run services update-traffic ... --to-revisions=<prev>=100`) or restore the prior Agent Engine resource version; preserve backward-compatible `session.state` keys across adjacent releases.

## Exit Gate

Pass only when `InMemoryRunner` unit tests and `adk eval` thresholds pass against pinned dependencies, persistent session storage and least-privilege IAM are configured, PII/secrets are absent from telemetry, and the previous revision rollback target is recorded.
