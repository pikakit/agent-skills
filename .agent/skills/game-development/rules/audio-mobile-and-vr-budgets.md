---
title: Audio Budgets, Mobile Thermal Limits, and VR/XR Comfort
summary: Enforce audio bus polyphony and browser autoplay unlock, preserve mobile thermal and battery headroom with adaptive scaling, and uphold 90Hz+ VR/XR comfort invariants.
kind: reference
impact: standard
tags: [audio, mobile, thermal, vr, xr, performance-budget]
applies_to: [mobile, web, XR, desktop]
last_reviewed: "2026-12-30"
sources:
  - title: MDN Web Docs — Web Audio API Best Practices
    url: https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices
  - title: Chrome for Developers — Autoplay Policy in Chrome
    url: https://developer.chrome.com/blog/autoplay
  - title: Godot Engine Docs — Audio Buses
    url: https://docs.godotengine.org/en/stable/tutorials/audio/audio_buses.html
  - title: Android Developers — Adaptive Performance (ADPF)
    url: https://developer.android.com/games/optimize/adpf
  - title: W3C WebXR Device API Specification
    url: https://www.w3.org/TR/webxr/
---

# Audio Budgets, Mobile Thermal Limits, and VR/XR Comfort

## Guidance

Respect platform-enforced audio policies, mobile thermal envelopes, and XR physiological comfort limits from day one—these constraints cannot be bolted on at ship time.

### 1. Audio Bus Architecture, Polyphony, and Browser Autoplay Unlock

- **Bus Hierarchy & Mix Safety**: Route all sounds through structured gain buses (`Master` ← `Music`, `SFX`, `UI`, `Voice`) with a limiter on `Master` so simultaneous explosions or impacts never hard-clip. Expose per-bus volume controls in settings and duck `Music` during `Voice` playback.
- **Voice Polyphony & Asset Encoding**: Cap simultaneous voices per category (typically 16–32 active SFX voices with priority/distance voice stealing) and avoid spawning identical sounds within a 30–50ms debounce window. Stream long music tracks (Ogg/Opus/WebM) while keeping short, frequent SFX pre-decoded in memory.
- **Browser Autoplay & Tab Visibility**: Browsers block unmuted audio until a user gesture occurs. Lazily create or `resume()` `AudioContext` inside `pointerdown`/`keydown`, and suspend audio cleanly when `document.hidden` becomes true.

```ts
export class WebAudioGate {
  private ctx: AudioContext | null = null;

  unlockOnGesture(): AudioContext {
    this.ctx ??= new AudioContext();
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  bindVisibilityLifecycle(): () => void {
    const onVisibility = (): void => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }
}
```

### 2. Mobile Frame, Thermal, and Touch Budgets

- **Thermal Headroom**: Running mobile SoCs at 95–100% GPU/CPU triggers OS thermal throttling within 3–10 minutes, collapsing performance mid-session. Target 30 or 60 FPS intentionally (reserve 120Hz for light workloads or opt-in settings) while maintaining 20–30% idle frame headroom.
- **Adaptive Quality Scaling**: Subscribe to platform thermal/performance APIs (Android ADPF `ThermalManager`/Hint Sessions, iOS `ProcessInfo.thermalState`) and step down internal render resolution, shadow quality, or particle density smoothly before frame pacing degrades.
- **Touch & Battery Ergonomics**: Size primary touch controls >= 44–48dp, respect device safe-area insets (notches, home indicators), support drag-forgiving virtual sticks, and pause rendering/network heartbeats promptly when backgrounded.

### 3. VR/XR 90Hz+ Frame-Rate and Motion-Sickness Invariants

- **Locked Native Refresh**: Dropped frames or erratic reprojection cause immediate simulator sickness. Target locked native headset refresh (72/90/120Hz — <= 11.1ms total frame time at 90Hz) using single-pass stereo instancing, fixed/eye-tracked foveated rendering where supported, and strict draw-call ceilings.
- **Camera Authority & Comfort Defaults**: Never hijack head orientation, apply involuntary camera roll/bob, or trigger full-screen camera shake in XR. Default to snap turning (30°/45°), teleport locomotion, and optional peripheral comfort vignettes during smooth locomotion; keep world-space UI diegetic at comfortable focal distance (1.5–3m).

## Verification

- Test web builds in a fresh browser session with strict autoplay enabled: confirm zero uncaught `NotAllowedError` rejections, immediate audio activation on first click/tap, and instant silence when switching tabs.
- Execute a 15-minute sustained mobile soak test on a mid-tier device recording P95/P99 frame times, battery drain, and thermal throttling events.
- Profile XR builds with headset performance HUDs confirming locked target refresh rate, zero involuntary camera transforms, and functional snap-turn/teleport comfort settings.
