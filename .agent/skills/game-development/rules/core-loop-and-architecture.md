---
title: Fixed-Timestep Game Loop and Deterministic Architecture
summary: Decouple gameplay simulation from display refresh using a clamped fixed-timestep accumulator, render interpolation alpha, input buffering, and coyote time.
kind: code
impact: high
tags: [game-loop, fixed-timestep, architecture, ecs, input-feel]
applies_to: [desktop, console, mobile, web, XR]
last_reviewed: "2026-12-30"
sources:
  - title: MDN Web Docs — Anatomy of a Video Game
    url: https://developer.mozilla.org/en-US/docs/Games/Anatomy
  - title: Godot Engine Docs — Idle and Physics Processing
    url: https://docs.godotengine.org/en/stable/tutorials/scripting/idle_and_physics_processing.html
  - title: Unity Manual — Time and Framerate Management
    url: https://docs.unity3d.com/Manual/TimeFrameManagement.html
---

# Fixed-Timestep Game Loop and Deterministic Architecture

## Incorrect

Stepping physics directly with raw variable `dt` ties jump trajectories and collision stability to monitor refresh rate (60Hz vs. 144Hz). Leaving `dt` unclamped causes catastrophic wall tunneling after tab switches or GC stalls, and reading raw keydown events inside render frames drops early or late-edge jumps.

```ts
let lastTime = performance.now();

function frame(now: number): void {
  // BUG 1: Unclamped dt after background tab switch can be 10+ seconds -> tunnels through walls.
  // BUG 2: Variable-dt physics diverges between 30Hz, 60Hz, and 144Hz displays.
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  player.vy += GRAVITY * dt;
  player.y += player.vy * dt;
  render(player);
  requestAnimationFrame(frame);
}
```

## Correct

Run simulation at a constant `FIXED_DT` inside a clamped accumulator (`MAX_FRAME_DT` caps catch-up work to prevent the spiral of death), interpolate between `previous` and `current` transforms using `alpha = accumulator / FIXED_DT`, and evaluate input buffers and coyote time inside fixed ticks.

```ts
const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.1; // Cap at 100ms (~6 ticks) to prevent spiral of death.
const COYOTE_WINDOW = 0.08;
const JUMP_BUFFER_WINDOW = 0.1;

interface SimState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
}

export class GameLoop {
  private accumulator = 0;
  private lastTime = 0;
  private rafId = 0;
  private prev: SimState;
  private curr: SimState;
  private jumpQueued = false;

  constructor(initial: SimState) {
    this.prev = { ...initial };
    this.curr = { ...initial };
  }

  queueJump(): void {
    this.jumpQueued = true;
  }

  pause(): void {
    cancelAnimationFrame(this.rafId);
    this.accumulator = 0;
  }

  start(renderInterpolated: (prev: SimState, curr: SimState, alpha: number) => void): void {
    this.lastTime = performance.now();
    const tick = (now: number): void => {
      const frameDt = Math.min((now - this.lastTime) / 1000, MAX_FRAME_DT);
      this.lastTime = now;
      this.accumulator += frameDt;

      while (this.accumulator >= FIXED_DT) {
        Object.assign(this.prev, this.curr); // Reuse preallocated snapshot; zero heap alloc.
        this.stepSimulation(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }

      const alpha = this.accumulator / FIXED_DT;
      renderInterpolated(this.prev, this.curr, alpha);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stepSimulation(dt: number): void {
    if (this.jumpQueued) {
      this.curr.jumpBufferTimer = JUMP_BUFFER_WINDOW;
      this.jumpQueued = false;
    } else {
      this.curr.jumpBufferTimer = Math.max(0, this.curr.jumpBufferTimer - dt);
    }

    this.curr.coyoteTimer = this.curr.grounded
      ? COYOTE_WINDOW
      : Math.max(0, this.curr.coyoteTimer - dt);

    if (this.curr.jumpBufferTimer > 0 && this.curr.coyoteTimer > 0) {
      this.curr.vy = -420;
      this.curr.grounded = false;
      this.curr.jumpBufferTimer = 0;
      this.curr.coyoteTimer = 0;
    }

    this.curr.vy += 980 * dt;
    this.curr.x += this.curr.vx * dt;
    this.curr.y += this.curr.vy * dt;
  }
}
```

### Architecture Separation & ECS vs. Scene Graph

- **Pure Simulation Boundary**: Keep gameplay rules, seeded RNG, and state mutations decoupled from DOM, Canvas, audio, and rendering handles so state is unit-testable headless, serializable for saves/replays, and replayable for multiplayer reconciliation.
- **ECS (Entity-Component-System)** vs. **Scene Graph**:
  - Choose **ECS / SoA typed arrays** when simulating hundreds to tens of thousands of homogeneous dynamic entities (projectiles, AI agents, particles, physics bodies) where cache locality and zero-GC batch iteration dominate.
  - Choose a **Scene Graph / node hierarchy** for UI trees, skeletal/parent-child transform rigs, and editor-authored levels with moderate entity counts. Combine both when needed (ECS for simulation, scene graph for presentation).
- **Visibility Lifecycle**: Hook `visibilitychange` (web) or OS suspend callbacks to call `pause()` and reset `lastTime` on resume.

## Verification

- Run headless fixed-tick tests asserting identical final position and jump apex after 120 ticks regardless of simulated frame intervals (30 FPS, 60 FPS, 144 FPS).
- Inject a synthetic 5-second frame stall (`now += 5000`) and verify the loop caps catch-up work to `MAX_FRAME_DT` with zero collision tunneling.
- Test jump input queued 80ms before landing (input buffer) and 60ms after walking off a ledge (coyote time), confirming consistent activation.
