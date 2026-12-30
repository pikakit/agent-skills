---
title: "Adapt Visual Density and Hierarchy by Product Domain"
summary: "Select density, color temperature, typography scale, and layout structure to fit the product domain (SaaS dashboard, e-commerce, landing page, developer tool, or editorial) rather than applying one generic template."
kind: decision
impact: standard
tags:
  - design-system
  - domain-patterns
  - layout
  - decision
applies_to:
  - web
  - android
  - ios
last_reviewed: "2026-12-30"
sources:
  - title: "web.dev: Learn Design — Macro Layouts"
    url: "https://web.dev/learn/design/macro-layouts"
  - title: "web.dev: Learn Design — Theming"
    url: "https://web.dev/learn/design/theming"
---

# Adapt Visual Density and Hierarchy by Product Domain

## Decision

Match visual density, type scale, and color energy to user intent and session duration:

| Product Domain | Primary User Goal | Density & Type Scale | Layout & Color Strategy |
|---|---|---|---|
| **SaaS & Operational Dashboards** | Fast scanning, multi-hour daily workflows | Compact–medium density, tight ratio (`1.125–1.20`), `tabular-nums` everywhere | Calm low-chroma neutrals + clear status semantics; persistent nav rail + filter bar + scannable data tables/cards |
| **E-Commerce & Marketplaces** | Confident discovery, comparison, fast checkout | Medium density, clear price/rating hierarchy | High-contrast neutral canvas so product photography pops; persistent search/filters, sticky Add-to-Cart summary, upfront shipping/return cues |
| **Marketing & Landing Pages** | Immediate comprehension & conversion | Spacious rhythm, dramatic display ratio (`1.25–1.333`) | Strong above-the-fold value proposition + single clear CTA + real product proof; deliberate pacing between sections |
| **Editorial, Docs & Portfolios** | Deep reading or showcasing craft | Generous whitespace, `60–70ch` measure, `1.6` body line-height | Distinctive display typography paired with effortless body legibility; minimal chrome competing with content |
| **Developer & Technical Tools** | Precision inspection, keyboard speed | High information density, monospace accents, command palette (`Cmd+K`) | High-legibility light & dark parity, crisp `1px` structural borders over soft shadows, explicit status/code semantics |

## Use When

- Starting a greenfield design system or auditing whether an existing visual direction mismatches user workflows (for example, marketing-hero padding inside an operational admin table).

## Avoid When

- Avoid copying viral aesthetic trends (neon glassmorphism, giant hero padding, scroll-jacking) into high-frequency operational SaaS, fintech, or accessibility-critical tools where clarity and speed come first.
- Avoid mixing competing domain idioms on the same view (such as dense spreadsheet tables crammed inside floating editorial overlap cards).

## Trade-offs

- **Information density vs visual breathing room**: Higher density fits more context above the fold for expert users at the cost of intimidation for first-time visitors; consider exposing a density preference (`compact` / `comfortable`) in complex workspaces.
- **Brand expressiveness vs cognitive familiarity**: Expressive display fonts and bold accents build memorability on marketing surfaces, while restrained system conventions minimize fatigue in daily productivity tools.

## Verification

Review target user personas and primary tasks against the chosen domain profile, verify representative desktop (`1440px`) and mobile (`375px`) layouts preserve task scannability, and confirm zero contrast or spacing regressions across light and dark modes.
