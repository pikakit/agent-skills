# Media Processing Agent Rules

> Generated from 1 source rules for media-processing v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | process | [Media Transformation Gate](rules/engineering-spec.md) | Probe codecs, pixel formats, HDR transfer, and EXIF orientation first; enforce yuv420p, +faststart, HDR tone-mapping, ImageMagick v7 magick -auto-orient before -strip, non-destructive outputs, and out |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
