# Game Development Agent Rules

> Generated from 5 source rules for game-development v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | code | [Fixed-Timestep Game Loop and Deterministic Architecture](rules/core-loop-and-architecture.md) | Decouple gameplay simulation from display refresh using a clamped fixed-timestep accumulator, render interpolation alpha, input buffering, and coyote time. |
| high | process | [Game Architecture and Performance Release Gate](rules/engineering-spec.md) | Verify fixed-timestep determinism, zero-allocation hot paths, GPU cleanup, server-authoritative multiplayer security, and measured platform frame budgets before shipping. |
| high | reference | [Server-Authoritative Multiplayer and Network Synchronization](rules/multiplayer-and-networking.md) | Enforce server-authoritative simulation, client-side prediction with deterministic reconciliation, remote entity interpolation, clamped lag compensation, and delta snapshots. |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | reference | [2D/3D Rendering Pipelines, Batching, and WebGPU Lifecycle](rules/2d-3d-rendering-and-webgpu.md) | Minimize draw calls via sprite atlases and 3D PBR/LOD batching, initialize WebGPU with WebGL2 fallback and async pipeline warmup, and explicitly dispose GPU resources. |
| standard | reference | [Audio Budgets, Mobile Thermal Limits, and VR/XR Comfort](rules/audio-mobile-and-vr-budgets.md) | Enforce audio bus polyphony and browser autoplay unlock, preserve mobile thermal and battery headroom with adaptive scaling, and uphold 90Hz+ VR/XR comfort invariants. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
