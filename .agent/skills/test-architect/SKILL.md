---
name: "test-architect"
description: "Risk-based test architecture across unit, integration, contract, system, and end-to-end layers. Use to design test strategy or close coverage gaps. Do not use for debugging a single failure without broader test-design work."
metadata:
  id: "test-architect"
  schema_version: "2.0.0"
  type: "knowledge"
  category: "quality"
  risk_tier: "high"
  version: "4.0.0"
  author: "pikakit"
  triggers: ["test strategy","test architecture","coverage gap","integration test","contract test"]
  negative_triggers: ["single bug diagnosis","manual visual review","implementation without test scope"]
  coordinates_with: ["e2e-automation","debug-pro","code-review"]
  capabilities: ["map risks to test layers","define deterministic fixtures","set test exit gates"]
  platforms: ["cross-platform"]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Test Architect

Design risk-driven, deterministic test suites that catch real defects at the lowest reliable layer. Optimize for confidence per CI second—not vanity coverage or mock-heavy tests coupled to internals.

## Risk-to-Test-Layer Mapping

| Layer | Proves / Owns | Characteristics | Avoid Using For |
|---|---|---|---|
| **Unit** | Pure domain logic, parsers, state machines, edge-case math, validation | Milliseconds; zero network/DB/FS | SQL queries, HTTP middleware, browser layout |
| **Integration** | Module boundaries, DB queries/migrations, auth middleware, FS/IPC | Fast; real or ephemeral local deps | Exhaustive pure-logic permutations |
| **Contract** | API schemas, event payloads, webhooks, error envelopes | Independent producer/consumer checks | Multi-page browser journeys |
| **E2E** | Critical revenue/auth/data flows across full stack (`e2e-automation`) | Slowest; highest maintenance cost | Input matrices testable below |

Match portfolio shape to architecture: **Pyramid** (unit-heavy for libraries/domain cores), **Trophy** (integration-heavy for web apps/SPAs), **Honeycomb** (integration + contract-heavy for distributed services).

## Deterministic Test Design (FIRST + AAA)

- **Inject non-determinism**: inject clocks, RNG seeds, IDs, env config, and I/O clients—never rely on wall-clock time, unseeded randomness, or live third-party networks.
- **Isolate state**: allocate unique fixtures, temp dirs, or transactions per test and clean up deterministically; suites must pass in parallel and in any order.
- **Test observable behavior**: assert public outputs, persisted state, events, and error contracts—not private helper calls or internal structure.
- **Concise AAA**: minimal typed factories in **Arrange**, one behavioral trigger in **Act**, specific contract assertions in **Assert**.

## Test Double Selection

Prefer real collaborators or lightweight **fakes** over strict mocks whenever fast and deterministic:

| Double | Purpose | Best Fit |
|---|---|---|
| **Fake** | Working in-memory implementation | Stateful deps (in-memory store, fake clock, HTTP mock server) |
| **Stub** | Canned returns / injected faults | Forcing timeouts, HTTP 5xx, corrupt payloads, disk errors |
| **Spy** | Wraps real code, records calls | Verifying side-effect hooks (telemetry, callbacks) |
| **Mock** | Pre-set call expectations | Strictly checking outbound protocol calls when no fake fits |

Never mock the system under test, pure functions, or plain data—over-mocking tests your mocks, not the software.

## Coverage Meaning vs. Vanity Metrics

- Line/statement % alone is a vanity metric: 100% line coverage can still miss boundary inputs, auth denials, races, and rollback failures.
- Prioritize **risk coverage**: critical paths, negative/boundary inputs, error handling, and a **Red → Green** regression test per fixed bug.
- Exit gates require deterministic passes, justified skips only, and running installed project checks without downloading missing tools.

## Boundaries & Resources

Route Playwright browser suites to `e2e-automation`, single-defect diagnosis to `debug-pro`, and diff review to `code-review`.
- [rules/engineering-spec.md](rules/engineering-spec.md) — Risk-to-layer mapping, fakes-over-mocks discipline, deterministic isolation, and zero-test-green rejection gate.
- [AGENTS.md](AGENTS.md) — Compiled mandatory rule index.
