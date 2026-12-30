---
title: "Apply UX Laws and Minimize Extraneous Cognitive Load"
summary: "Reduce decision friction using Hick's Law, Fitts's Law, chunking, Von Restorff CTA isolation, Serial Position ordering, and Jakob's Law while removing extraneous visual noise."
kind: reference
impact: standard
tags:
  - design-system
  - ux-psychology
  - cognitive-load
  - information-hierarchy
applies_to:
  - web
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "web.dev: Learn Design"
    url: "https://web.dev/learn/design"
  - title: "web.dev: Learn Design — Micro Layouts"
    url: "https://web.dev/learn/design/micro-layouts"
---

# Apply UX Laws and Minimize Extraneous Cognitive Load

## Guidance

Great visual systems reduce thinking overhead rather than adding decorative complexity. Apply empirically validated interaction laws when structuring screens and component groups:

### Core Interaction Laws

- **Hick's Law (Choice Complexity)**: Decision time rises logarithmically with option count. Limit top-level navigation to **3–5** primary items, recommend one default plan in pricing tables, and move advanced controls behind progressive disclosure (expandable sections, secondary menus).
- **Fitts's Law (Target Acquisition)**: Make primary actions generously sized and positioned close to the user's current pointer/thumb focus (e.g., inline row actions, form Submit aligned with the final input rather than floating across the viewport).
- **Chunking (Working Memory Limits)**: Group related inputs, settings, and card metadata into scannable clusters of **3–5** items with clear subheadings; never dump 18 ungrouped inputs onto a single flat form.
- **Von Restorff Effect (Isolation)**: Reserve the highest-contrast primary accent fill for **one primary CTA per viewport or dialog**. When three neighboring buttons all scream in primary fill, none stands out.
- **Serial Position Effect**: Users remember the first and last items in a navigation bar or feature list best — place core destinations at the start (Home/Dashboard) and high-intent account/action items at the end.
- **Jakob's Law**: Follow established mental models for search bars, shopping carts, pagination, close icons, and keyboard shortcuts so users spend effort on their goal instead of re-learning basic chrome.

### Cognitive Load Discipline

- **Eliminate extraneous load**: Strip redundant borders, competing badges, decorative spinners, and repetitive labels inside cards; use clear visual hierarchy (size, weight, spacing) before adding boxes around boxes.
- **Show immediate feedback**: Acknowledge clicks, saves, and filters within `100ms` so the interface feels responsive and predictable.
