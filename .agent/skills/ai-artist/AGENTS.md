# Ai Artist Agent Rules

> Generated from 2 source rules for ai-artist v4.0.0. Do not edit directly.

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | reference | [Image Generation Prompt Craft](rules/image-prompts.md) | Earlier clauses carry stronger spatial weight. Never append buzzword filler (`8k`, `ultra detailed`, `artstation`, `masterpiece`, `award-winning`, `hyperrealistic`) — describe concrete physical optics |
| standard | reference | [Model-Specific Image Generation Syntax](rules/model-syntax.md) | Use structured natural-language prose (replaces deprecated DALL-E 3). Do not append CLI flags or `(weight:1.3)` tokens. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
