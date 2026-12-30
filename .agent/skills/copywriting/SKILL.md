---
name: copywriting
description: This skill should be used when the user asks to write conversion copy, revise a landing-page message, create an email campaign, or evaluate a call to action.
metadata:
  id: copywriting
  schema_version: "2.0.0"
  type: knowledge
  category: content
  risk_tier: standard
  version: "4.0.0"
  author: pikakit
  triggers: ["write conversion copy", "revise a landing-page message", "create an email campaign", "evaluate a call to action"]
  negative_triggers: ["write technical documentation", "perform keyword research", "draft legal or medical claims"]
  coordinates_with: [seo-optimizer, studio, ai-artist]
  capabilities: ["message hierarchy", "conversion copy drafting", "claim review", "call-to-action design"]
  platforms: [web, email, advertising]
  last_reviewed: "2026-12-30"
  review_interval_days: 365
---

# Copywriting

Write specific, evidence-backed conversion copy that clarifies who the product is for, what concrete problem it solves, why the claim is believable, and what single action comes next.

## Core Conversion Invariants

1. **Specificity over adjectives**: Replace vague modifiers ("fast", "powerful", "best-in-class") with verifiable mechanisms, timeframes, constraints, or user outcomes in the buyer's exact vocabulary.
2. **Single primary CTA per viewport**: Give each hero, email, or landing section one unambiguous primary action stating what happens on click ("Start 14-day trial — no card required" instead of "Get Started" + "Learn More" + "Explore" competing side by side).
3. **Claim-to-evidence parity**: Every number, benchmark, customer quote, comparison, or guarantee must map directly to user-supplied evidence. Mark unverified proof slots as `[NEEDS PROOF: ...]` instead of inventing stats.
4. **Anti-AI-slop hygiene**: Ban hollow filler clichés (*delve, unleash, revolutionize, game-changer, elevate, seamless, empower, unlock the power of, next-generation, supercharge, cutting-edge*). Prefer concrete verbs and short declarative sentences.
5. **Accessible clarity**: Write descriptive headings and self-explanatory links ("Read API pricing", never "Click here"), keep reading level matched to the audience, and pair every form field with explicit microcopy for privacy or billing expectations.

## Workflow

1. Lock brief inputs: audience, job-to-be-done, awareness stage, offer, supplied proof, channel constraints, brand voice, and single conversion action.
2. Structure message hierarchy: **Outcome headline → Mechanism/differentiator → Verifiable proof → Top objections & risk reversal → Single CTA**.
3. Apply frameworks (PAS, AIDA, BAB) only when they fit awareness level—never force hype hooks onto high-intent product pages.
4. Audit every claim against supplied facts, regulated-claim limits (medical, financial, legal), and anti-dark-pattern standards.
5. Define testable A/B hypotheses with one primary conversion metric and one quality/retention guardrail.

## LLM Red Flags

- Packing headlines with AI buzzwords ("Unleash seamless next-generation workflows") while hiding what the product actually does.
- Fabricating testimonials, customer counts ("Trusted by 50,000+ teams"), countdown urgency, or percentage lifts not provided in the brief.
- Stacking 3+ competing CTAs in one hero or writing vague button labels ("Submit", "Continue", "Learn More").
- Burying pricing, eligibility limits, or opt-in consent conditions in dark-pattern fine print.
- Writing generic persona-blind copy that could describe any competitor unchanged.

## Boundaries & Resources

Route search discoverability and structured metadata to `seo-optimizer`, layout/visual hierarchy to `studio`, and imagery prompts to `ai-artist`.
- [rules/engineering-spec.md](rules/engineering-spec.md) — Claim-evidence parity, anti-slop review, accessibility, and release gate.
- [AGENTS.md](AGENTS.md) — Compiled rule manifest.
