---
name: game-development
description: "Architect games across 2D, 3D, WebGPU, mobile, desktop, XR, and multiplayer with deterministic loops and frame budgets. Do not use for non-game web apps or standalone backend services."
metadata:
  id: game-development
  schema_version: "2.0.0"
  type: knowledge
  category: game
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["architect a game", "choose a game platform workflow", "coordinate game subsystems", "route game-development work"]
  negative_triggers: ["build a non-game web application", "create only a static illustration", "profile a general backend service"]
  coordinates_with: [perf-optimizer, mobile-developer, test-architect, ai-artist]
  capabilities: ["game architecture routing", "fixed-timestep simulation", "2D/3D and WebGPU rendering", "authoritative multiplayer", "audio mobile and XR budgets", "release verification"]
  platforms: [desktop, console, mobile, web, XR]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Game Development

Build deterministic, budget-disciplined games across 2D, 3D, browser (WebGPU/WebGL2), mobile, desktop, XR, and networked multiplayer without coupling gameplay logic to display refresh rates or platform quirks.

## Core Principles

1. **Fixed-Timestep Simulation, Interpolated Rendering**: Step physics and gameplay at a constant `FIXED_DT` inside a clamped accumulator; render at display refresh using `alpha = accumulator / FIXED_DT` so 30Hz, 60Hz, and 144Hz play identically.
2. **Zero-Allocation Hot Paths & Explicit GPU Lifetimes**: Preallocate object pools for projectiles, particles, and scratch vectors; explicitly `.destroy()` / `.dispose()` textures, buffers, and pipelines across scene transitions.
3. **Server-Authoritative Multiplayer**: Clients transmit timestamped inputs and predict locally; the server owns canonical simulation, validates bounds/cooldowns, reconciles divergence, and sends delta-compressed snapshots.
4. **Measured Platform Budgets**: Treat frame time, VRAM, draw calls, audio voices, mobile thermal headroom, and XR 90Hz+ comfort as hard release budgets verified on target hardware—not optimistic desktop averages.
5. **Input Responsiveness & Lifecycle Safety**: Buffer early inputs, apply coyote time on ledge jumps, pause simulation on `visibilitychange`/backgrounding, and unlock Web Audio only inside a user gesture.

## Workflow

1. Lock target platforms, refresh-rate budget (30/60/90/120Hz), memory/VRAM ceiling, input devices, and single-player vs. networked authority model.
2. Build the smallest playable vertical slice with pure simulation state separated from rendering, audio, and persistence (`core-loop-and-architecture.md`).
3. Configure rendering pipelines, texture atlasing or PBR/LOD batching, compressed asset formats, and GPU disposal (`2d-3d-rendering-and-webgpu.md`).
4. Add server-authoritative sync, prediction/reconciliation, and lag-compensated hit validation if networked (`multiplayer-and-networking.md`).
5. Enforce audio bus polyphony, mobile thermal/touch limits, and VR/XR comfort invariants (`audio-mobile-and-vr-budgets.md`), then verify against [engineering-spec.md](rules/engineering-spec.md).

## LLM Red Flags

- Multiplying velocity or physics integration directly by raw variable `dt` inside `requestAnimationFrame` without a fixed-timestep accumulator.
- Leaving frame `dt` unclamped across tab switches or OS stalls (causes wall tunneling and spiral-of-death freezes).
- Trusting client-submitted coordinates, damage, cooldowns, or scores in multiplayer instead of validating inputs server-side.
- Creating `new AudioContext()` and calling `.play()` on page load before a user gesture, causing silent browser autoplay failures.
- Leaving GPU buffers, textures, or render targets un-disposed on scene reload, or compiling shaders lazily mid-gameplay (pipeline stutter).
- Pegging mobile GPU/CPU at 100% until thermal throttling halves frame rate, or applying involuntary camera shake/roll in VR/XR.

## Resource Map (5 Rules)

Load only the rules matching the active subsystem; compiled index in [AGENTS.md](AGENTS.md).

| Area | Impact | Rule | Focus |
|---|---|---|---|
| **Core Loop & ECS** | `high` | [core-loop-and-architecture.md](rules/core-loop-and-architecture.md) | Fixed-timestep accumulator, `dt` clamp, interpolation, ECS vs. scene graph, input feel |
| **Multiplayer** | `high` | [multiplayer-and-networking.md](rules/multiplayer-and-networking.md) | Server authority, prediction/reconciliation, entity interpolation, lag comp, delta snapshots |
| **2D / 3D / WebGPU** | `standard` | [2d-3d-rendering-and-webgpu.md](rules/2d-3d-rendering-and-webgpu.md) | Sprite atlases, integer pixel scaling, PBR/LOD batching, WebGPU fallback, GPU disposal |
| **Audio / Mobile / XR** | `standard` | [audio-mobile-and-vr-budgets.md](rules/audio-mobile-and-vr-budgets.md) | Audio buses & autoplay unlock, mobile thermal/battery scaling, 90Hz+ VR/XR comfort |
| **Release Gate** | `high` | [engineering-spec.md](rules/engineering-spec.md) | Pre-release frame budget, pooling, save integrity, and determinism gate |

## Boundaries

- Route non-game web application UI and state management to `react-pro` or `nextjs-pro`.
- Route standalone AI concept art generation prompts to `ai-artist`.
- Route general web/backend performance profiling outside game runtimes to `perf-optimizer`.
- Route native non-game mobile app architecture to `mobile-developer`.
