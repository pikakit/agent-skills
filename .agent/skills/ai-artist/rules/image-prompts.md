---
title: Image Generation Prompt Craft
kind: reference
impact: standard
tags: [image-prompts, composition, lighting, visual-brief]
applies_to: [cross-platform]
last_reviewed: "2026-12-30"
sources:
  - title: OpenAI Image Generation Guide
    url: https://platform.openai.com/docs/guides/image-generation
  - title: Google Gemini API Imagen Guide
    url: https://ai.google.dev/gemini-api/docs/imagen
---

# Image Generation Prompt Craft

## Scope

Apply to structuring subjects, framing, lighting, materials, brand palettes, and text-safe negative space for product, editorial, and marketing visuals across modern image models.

## Guidance

### Prompt Clause Order

```text
[Subject (1-2 max)] -> [Composition & Camera] -> [Lighting & Mood] -> [Palette & Material] -> [Medium / Style] -> [Engine Parameters]
```

Earlier clauses carry stronger spatial weight. Never append buzzword filler (`8k`, `ultra detailed`, `artstation`, `masterpiece`, `award-winning`, `hyperrealistic`) — describe concrete physical optics, surfaces, and lighting instead.

### Subject & Multi-Subject Budget

| Subject Count | Technique |
|---------------|-----------|
| **1 subject** | Strongest fidelity — describe form, material, texture, and pose |
| **2 subjects** | State spatial relation explicitly ("left foreground ... right midground") |
| **3+ subjects** | Simplify secondary elements into cohesive environment framing |

### Reusable Craft Recipes (Hype-Free)

| Recipe | Physical Cues | Best For |
|--------|---------------|----------|
| **Cinematic Hero** | wide 28mm framing, directional rim light, shallow depth of field, atmospheric haze, dark left negative space | Landing page heroes |
| **Product Clean** | three-quarter macro angle, overhead softbox lighting, subtle contact shadow, matte seamless surface | E-commerce, hardware mockups |
| **Editorial Film** | 35mm documentary lens, natural window light, subtle film grain, candid composition, muted earth tones | Articles, case studies |
| **Technical Diagram / Abstract** | isometric minimalist geometry, brushed anodized metal and frosted glass, cool slate and cyan accents | Developer tools, SaaS |
| **Organic Illustration** | hand-painted gouache and watercolor wash on textured cotton paper, soft edges, warm pastel palette | Brand illustrations |

### Composition & Aspect Ratios

| Ratio | Placement | Safe-Zone Tip |
|-------|-----------|---------------|
| `16:9` | Web hero, presentation cover | Reserve clean negative space on the headline side |
| `4:3` | Product showcase, documentation feature | Center subject with 15% breathing margin |
| `1:1` | Avatars, social square, icon base | Strong silhouette readable at 48px |
| `9:16` | Mobile stories, vertical hero | Keep focal point in middle 60% vertical band |
| `2:3` | Editorial portraits, posters | Leave top/bottom margin for masthead or caption |

### Exclusion & Weight Discipline

- **Positive framing first** (works on GPT Image 1/1.5, Flux.2, Imagen 4, Gemini): state `"clean uncluttered background, no text or logos"` directly in natural language rather than relying on negative prompts.
- **Engine-specific exclusions**: use `--no text, watermark` only in Midjourney v7, and `Negative:` + `(token:1.2)` weights (`0.5–1.5`) only in Stable Diffusion / SDXL.

### Complete Model-Native Examples

**Product Hero (GPT Image 1.5 / Imagen 4 — set `16:9` via API):**
```text
Matte titanium wireless headphones floating at a gentle three-quarter angle over a dark basalt plinth,
soft rim lighting highlighting brushed metal edges, subtle studio falloff, generous clean dark charcoal
negative space across the left third for hero typography, clean studio photography with zero text or logos.
```

**Editorial Portrait (Midjourney v7):**
```text
Editorial portrait of an experienced oceanographer standing on a misty research vessel deck at dawn,
50mm lens, soft overcast natural light, weathered wool coat, subtle 35mm film grain --ar 2:3 --raw --v 7 --no watermark
```

### Related

| File | When to Read |
|------|-------------|
| [model-syntax.md](model-syntax.md) | Engine-specific syntax for GPT Image, MJ v7, Flux.2/Kontext, Imagen 4, Gemini, SD |
| [../SKILL.md](../SKILL.md) | Visual prompt workflow and red flags |

## Verification

Check generated assets for subject count discipline, aspect-ratio crop safety, legible typography (if requested), anatomical/perspective accuracy, brand palette alignment, and zero cross-engine syntax artifacts.
