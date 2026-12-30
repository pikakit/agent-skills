---
title: Model-Specific Image Generation Syntax
kind: reference
impact: standard
tags: [image-generation, gpt-image, midjourney-v7, flux, imagen-4, gemini, stable-diffusion]
applies_to: [cross-platform]
last_reviewed: "2026-12-30"
sources:
  - title: OpenAI Image Generation Guide
    url: https://platform.openai.com/docs/guides/image-generation
  - title: Google Gemini API Imagen Guide
    url: https://ai.google.dev/gemini-api/docs/imagen
  - title: Google Gemini Native Image Generation Guide
    url: https://ai.google.dev/gemini-api/docs/image-generation
  - title: Black Forest Labs FLUX API Documentation
    url: https://docs.bfl.ai/quick_start/introduction
---

# Model-Specific Syntax (2026 Flagships)

## Scope

Apply to translating a visual brief into engine-native prompts and API parameters for GPT Image 1/1.5, Midjourney v7, Flux 1.1 Pro / Flux.2 / Flux Kontext, Imagen 4, Gemini native image generation, and Stable Diffusion / SDXL.

## Guidance

### 1. OpenAI GPT Image 1 / 1.5

- Use structured natural-language prose (replaces deprecated DALL-E 3). Do **not** append CLI flags or `(weight:1.3)` tokens.
- Pass `size` (`1024x1024`, `1536x1024`, `1024x1536`), `quality`, and `background: "transparent"` via API parameters.
- Put exact in-image typography in quotation marks and specify font mood and placement.

```text
Studio product photograph of matte-black wireless earbuds resting on honed Carrara marble,
angled three-quarter macro shot, soft overhead diffused softbox lighting with subtle edge reflection,
clean off-white seamless backdrop with generous upper-left negative space for headline copy.
```

### 2. Midjourney v7

| Parameter | Purpose | Example |
|-----------|---------|---------|
| `--v 7` | Version 7 engine | `--v 7` |
| `--ar` | Aspect ratio | `--ar 16:9` |
| `--raw` | Reduced house stylization (replaces `--style raw`) | `--raw` |
| `--oref` / `--ow` | Omni-reference subject/object consistency + weight | `--oref https://... --ow 100` |
| `--sref` | Style reference image URL | `--sref https://...` |
| `--chaos` | Variation (`0–100`) | `--chaos 25` |
| `--tile` | Seamless repeating pattern | `--tile` |
| `--no` | Exclude unwanted elements | `--no text, watermark` |

```text
Rain-slicked Tokyo alley at twilight, glowing amber lantern reflections on wet asphalt,
35mm editorial street photography, shallow depth of field --ar 16:9 --raw --v 7 --no watermark
```

### 3. Flux 1.1 Pro / Flux.2 / Flux Kontext (Black Forest Labs)

- Write concrete spatial natural-language prose (foreground, midground, background, lighting, camera).
- **`guidance` is an API/UI parameter** (typical range `2.5–3.5` on Flux Dev / Flux.2) — **never** write a fake `--guidance 7.5` flag inside the prompt text!
- **No negative prompt block** on Flux Dev/Pro: state desired framing and clean backgrounds positively instead.
- **Flux Kontext**: pass a reference image plus an explicit edit instruction (`"Replace the ceramic mug with a brushed stainless tumbler while preserving warm window light and shadows"`).

```text
Editorial portrait of a materials scientist inspecting a silicon wafer in a cleanroom,
medium close-up on an 85mm lens at f/2, directional cool rim light against softly blurred lab glass,
natural skin texture, documentary color grading.
```

### 4. Google Imagen 4 & Gemini Native Image Generation

- **Imagen 4**: pure natural language with explicit lighting, camera geometry, and quoted text strings; configure `aspectRatio` (`"16:9"`, `"4:3"`, `"1:1"`, `"9:16"`) in the API request body.
- **Gemini Native Image Generation**: conversational multimodal creation and multi-turn editing — reference prior turns cleanly (`"Keep the product angle identical, switch the tabletop from oak to slate, and widen the right margin"`).

### 5. Stable Diffusion / SDXL (Open-Weights Local Pipelines)

| Syntax | Purpose | Safe Range |
|--------|---------|------------|
| `(token:1.2)` | Emphasize concept | `1.0–1.5` (`>1.5` distorts) |
| `(token:0.7)` | De-emphasize concept | `0.5–0.9` |
| `Negative:` | Exclusion prompt | Supported in SD/SDXL |

Tune **CFG Scale `7–12`** and **Steps `20–50`** in sampler parameters (avoid buzzwords like `8k` or `masterpiece`; specify lens, lighting, and surface materials instead):

```text
(editorial portrait:1.2) of an architect in a sunlit concrete studio, 50mm lens,
soft directional window light, crisp fabric and paper textures, balanced natural contrast

Negative: blurry, deformed hands, extra fingers, watermark, text overlay, cropped head
```

### Related

| File | When to Read |
|------|-------------|
| [image-prompts.md](image-prompts.md) | Prompt clause order, lighting/composition recipes, and safe-zone layout |
| [../SKILL.md](../SKILL.md) | Visual workflow and LLM red flags |

## Verification

Verify that every parameter matches the selected engine's current API or flag schema, zero cross-engine syntax leaks exist, and no generic hype tokens (`8k`, `masterpiece`, `artstation`) remain in the prompt.
