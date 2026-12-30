---
name: ai-artist
description: "Image-generation prompt and asset workflow guidance for product, marketing, and technical visuals. Use when creating or iterating generated image assets. Do not use for UI architecture or copyrighted-style imitation."
metadata:
  id: ai-artist
  schema_version: "2.0.0"
  type: knowledge
  category: design
  risk_tier: standard
  version: "4.0.0"
  author: pikakit
  triggers: ["generate image","image prompt","marketing visual","product illustration"]
  negative_triggers: ["UI component architecture","copy an artist style","edit source code only"]
  coordinates_with: [design-system, copywriting, studio]
  capabilities: ["structure image prompts","plan asset variants","review generated asset fitness"]
  platforms: [cross-platform]
  last_reviewed: "2026-12-30"
  review_interval_days: 365
---

# AI Artist

Craft precise, model-native visual prompts and reusable asset variants anchored in composition, lighting, materials, and brand constraints — without buzzword bloat or copyrighted artist mimicry.

## Structured Visual Prompt Anatomy

Maintain fixed clause order (earlier tokens carry higher model weight):

```text
[Subject] -> [Composition & Camera] -> [Lighting & Mood] -> [Palette & Material] -> [Style / Medium] -> [Engine-Native Parameters]
```

- **Subject budget**: Limit to 1–2 focal subjects; 3+ subjects degrade coherence.
- **Aspect & safe zones**: Declare target ratio (`16:9` hero, `1:1` avatar, `4:3` product, `9:16` vertical) and explicit negative space whenever UI copy overlays the asset.
- **Physical craft over hype**: Specify concrete lighting (rim light, softbox studio, golden hour), lens/framing (35mm editorial, shallow DOF, macro), and materials rather than quality clichés.

## Model-Specific Parameter Discipline (2026 Flagships)

Match syntax strictly to the target engine — never cross-pollinate flags or API parameters:

| Engine | Prompt Style | Parameters & Negatives |
|---|---|---|
| **GPT Image 1 / 1.5** | Structured natural-language prose | API params (`size`, `quality`, `background: "transparent"`); strong inline typography; no CLI flags or `(weight)` syntax |
| **Midjourney v7** | Concise visual phrases | Trailing flags: `--v 7 --ar 16:9 --raw --oref <url> --sref <url> --chaos 0-100 --tile --no text, watermark` |
| **Flux 1.1 Pro / Flux.2 / Kontext** | Spatial natural-language prose | API/UI `guidance` parameter (`2.5–3.5`, NOT an inline `--guidance` flag); no negative prompt block on Flux Dev/Pro; Kontext edits via natural-language instructions |
| **Imagen 4** | Detailed natural language | API `aspectRatio` param; strong photorealism & text rendering; no CLI flags |
| **Gemini Native Image Gen** | Conversational multimodal prose | Supports multi-turn iterative edits and reference consistency in natural language |
| **Stable Diffusion / SDXL** | Descriptors + weights | `(token:1.2)` within `0.5–1.5`; explicit `Negative:` prompt; CFG 7–12, 20–50 steps |

## Iterative Refinement Workflow

1. Capture brief: placement (hero, product, editorial, icon), brand palette tokens, aspect ratios, and text-safe margins.
2. Draft the base prompt in the target model's native syntax (see [image-core.txt](templates/image-core.txt)).
3. Refine one axis at a time — diagnose the concrete defect (framing, lighting, material, clutter) and replace conflicting cues instead of appending adjectives.
4. Inspect outputs for anatomy, perspective, text legibility, palette harmony, and crop safety before approving variants.

## LLM Red Flags

- Emitting a fabricated inline `--guidance 7.5` CLI flag in Flux prompts (guidance is an API/UI parameter, typically `2.5–3.5`, and Flux Dev/Pro ignore negative prompt blocks).
- Putting Midjourney `--ar`/`--raw`/`--v 7` flags into GPT Image, Imagen 4, Gemini, or Flux, or SD `(keyword:1.4)` weights into non-SD engines.
- Recommending deprecated DALL-E 3 or Midjourney v6.1 syntax when 2026 engines (GPT Image 1/1.5, MJ v7, Flux.2, Imagen 4, Gemini native) are available.
- Piling generic hype (`8k`, `hyperrealistic`, `masterpiece`, `award-winning`, `artstation`) that dilutes subject fidelity.
- Cramming 4+ subjects into one frame, omitting negative space for hero overlays, or imitating a living artist's copyrighted style.

## Resource Map (2 Rules + 1 Template)

Load only the rule matching the target engine; compact index in [AGENTS.md](AGENTS.md).

| Area | Resources |
|---|---|
| **Visual Prompting** | [image-prompts](rules/image-prompts.md) (clause order, recipes, composition, SD weights), [model-syntax](rules/model-syntax.md) (GPT Image 1/1.5, MJ v7, Flux.2/Kontext, Imagen 4, Gemini, SD) |
| **Template** | [image-core.txt](templates/image-core.txt) |

## Boundaries

- Route UI layouts and design tokens to `design-system`; route conversion copy to `copywriting`; route design-system datasets to `studio`.
