---
title: Server-Authoritative Multiplayer and Network Synchronization
summary: Enforce server-authoritative simulation, client-side prediction with deterministic reconciliation, remote entity interpolation, clamped lag compensation, and delta snapshots.
kind: reference
impact: high
tags: [multiplayer, networking, server-authority, prediction, anti-cheat]
applies_to: [desktop, console, mobile, web, XR]
last_reviewed: "2026-12-30"
sources:
  - title: Godot Engine Docs — High-Level Multiplayer
    url: https://docs.godotengine.org/en/stable/tutorials/networking/high_level_multiplayer.html
  - title: MDN Web Docs — The WebSocket API
    url: https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API
  - title: MDN Web Docs — WebRTC API
    url: https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API
  - title: OWASP Authorization Cheat Sheet
    url: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
---

# Server-Authoritative Multiplayer and Network Synchronization

## Guidance

Treat the network client as an untrusted input terminal and display interpolator; keep gameplay truth, collision validation, and progression exclusively server-authoritative.

### 1. Anti-Cheat Trust Boundary (Server Authority)

- **Clients send intent, never outcomes**: Transmit sequenced input commands (`{ seq, moveX, moveY, aimYaw, actions }`), never raw world coordinates, damage totals, inventory grants, currency updates, or cooldown overrides.
- **Server-side validation**: Validate movement delta caps, stamina/cooldown timers, fire rates, line-of-sight, and resource ownership inside the server's fixed-timestep simulation. Rate-limit inbound packets and drop malformed or out-of-range inputs before processing.
- **Information hiding (interest management)**: Never broadcast hidden state (fog-of-war enemies, concealed cards, unrevealed loot) to clients; filter entity replication by player visibility/relevance radius so wallhacks cannot read suppressed data from memory.

### 2. Client-Side Prediction and Server Reconciliation

- Run the exact same deterministic movement step function on client and server.
- Locally apply player input immediately for zero-latency responsiveness while storing `{ seq, input }` in an unacknowledged ring buffer.
- When an authoritative snapshot arrives containing `lastProcessedSeq` and canonical state, snap to the server state and replay only unacknowledged inputs (`seq > lastProcessedSeq`).

```ts
interface InputCmd { seq: number; moveX: number; moveY: number; dt: number }
interface PlayerState { x: number; y: number; vx: number; vy: number }

export function reconcilePlayer(
  serverState: PlayerState,
  lastProcessedSeq: number,
  pendingInputs: InputCmd[],
  applyInput: (state: PlayerState, cmd: InputCmd) => PlayerState,
): { state: PlayerState; remaining: InputCmd[] } {
  const remaining = pendingInputs.filter(cmd => cmd.seq > lastProcessedSeq);
  let state = { ...serverState };
  for (const cmd of remaining) {
    state = applyInput(state, cmd);
  }
  return { state, remaining };
}
```

### 3. Remote Entity Interpolation and Lag Compensation

- **Entity Interpolation**: Render remote players and projectiles slightly behind real time (typically `2 * snapshotInterval`, e.g., 100ms at 20Hz server snapshots) by interpolating smoothly between two confirmed snapshots. Prefer interpolation over blind extrapolation, which causes visual snapping when targets reverse direction.
- **Clamped Lag Compensation**: For hitscan or fast projectile combat, store a short rolling history of server entity hitboxes and rewind targets to the shooter's render timestamp when validating shots. Clamp maximum rewind (e.g., 150–250ms) so high-latency or lag-switching clients cannot shoot players deep behind cover.

### 4. Transport Selection and Snapshot Delta Compression

- **Unreliable vs. Reliable Channels**: Use unreliable, unordered channels (UDP, WebRTC DataChannel with `{ ordered: false, maxRetransmits: 0 }`, or WebTransport datagrams) for high-frequency position/state snapshots so one dropped packet never triggers TCP head-of-line stalling. Use reliable ordered channels (WebSockets or reliable streams) for match lifecycle, chat, and inventory transactions.
- **Bandwidth Control**: Quantize floats to fixed-point integers, bit-pack boolean action flags, send only entities inside each client's relevance radius, and delta-compress snapshots against the client's last acknowledged baseline tick (falling back to a full keyframe if baseline history expires).

## Verification

- Test under simulated impairment (100ms RTT, 30ms jitter, 5% packet loss) and verify responsive local movement, smooth remote interpolation, and convergence without runaway rubber-banding.
- Fuzz the server with spoofed packets (teleport coordinates, rapid-fire inputs, negative quantities, out-of-order sequences) and verify deterministic rejection with zero state corruption.
- Inspect outbound client packets to confirm out-of-visibility entities and hidden secrets are omitted from replicated snapshots.
