---
name: media-processing
description: This skill should be used when the user asks to convert, inspect, resize, transcode, or optimize video, audio, or raster image files.
metadata:
  id: media-processing
  schema_version: "2.0.0"
  type: knowledge
  category: operations
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["transcode a video", "convert an audio file", "resize an image", "inspect media metadata"]
  negative_triggers: ["generate a new image from a prompt", "design UI assets", "optimize a web page without source media"]
  coordinates_with: [perf-optimizer, studio, ai-artist]
  capabilities: ["media tool selection", "non-destructive command planning", "quality verification"]
  platforms: [linux, macos, windows]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# Media Processing

Select FFmpeg (`ffmpeg`/`ffprobe`) for video and audio and ImageMagick v7 (`magick`) for raster image transformations. Always probe input streams, pixel formats, color spaces, and EXIF orientation before constructing commands, and never overwrite the sole source file.

## Production Media Invariants

### Video & Audio (FFmpeg)
- **Web H.264 compatibility**: Force `-pix_fmt yuv420p` (and `-profile:v high -level 4.1` when targeting broad decoders)—omitting `-pix_fmt yuv420p` from RGB/4:4:4/10-bit inputs produces black screens in Safari, QuickTime, and iOS/Android hardware players.
- **Progressive web streaming**: Always add `-movflags +faststart` on MP4 outputs so the `moov` atom sits at the file head and playback starts before full download.
- **Rate control**: Prefer `-crf` (`18–24` for `libx264`, `24–30` for `libx265`/`libsvtav1`) for quality-targeted VOD; use constrained VBV (`-maxrate` + `-bufsize`) or two-pass `-b:v` only when strict bandwidth ceilings apply.
- **HDR → SDR tone-mapping**: Detect BT.2020/PQ/HLG transfer via `ffprobe` and tone-map explicitly (`zscale` + `tonemap=hable` → `bt709` + `yuv420p`) instead of letting naive transcodes output washed-out gray frames.
- **Even dimensions**: H.264/YUV420 requires even width/height (`scale='trunc(iw/2)*2:trunc(ih/2)*2'` or `scale=1280:-2`).

### Raster Images (ImageMagick v7)
- **Use `magick`, not `convert`**: ImageMagick v7 deprecated `convert` (which also collides with Windows `C:\Windows\System32\convert.exe`).
- **Orient BEFORE stripping**: Apply `-auto-orient` *before* `-strip` so EXIF rotation is baked into pixels before GPS/camera metadata is removed for privacy.
- **Modern web formats**: Prefer WebP/AVIF for web delivery with explicit `-quality` and pixel dimension caps; bound memory/disk/pixel limits on untrusted uploads.

## Workflow

1. Probe inputs (`ffprobe -v error -show_format -show_streams -of json` or `magick identify -verbose`) for codecs, pixel format, HDR transfer, orientation, and audio channels.
2. Write to an explicit new output path; preserve original bytes untouched.
3. Verify local tool encoders/delegates (`ffmpeg -encoders`, `magick -version`) before recommending flags.
4. Execute with explicit argv (no unescaped shell interpolation), bounded threads/timeouts, and path validation.
5. Re-probe output streams, duration, dimensions, color metadata, and visually/audibly spot-check quality.

## LLM Red Flags

- Encoding MP4 with `libx264` without `-pix_fmt yuv420p` or `-movflags +faststart` (Safari black screen + full-file stall before playback).
- Running `-strip` before `-auto-orient` in ImageMagick, saving portrait phone images permanently sideways.
- Calling deprecated `convert` instead of `magick`, breaking ImageMagick v7 or invoking Windows' filesystem utility.
- Transcoding 10-bit HDR (iPhone Dolby Vision / HLG) straight to 8-bit SDR without tone-mapping (washed-out colors).
- Passing odd pixel heights (`scale=1280:-1`) to `yuv420p` encoders instead of `-2`, causing immediate encoder failure.
- Overwriting the source file in place (`ffmpeg -i a.mp4 a.mp4`) or advertising an unverified background-removal CLI (`rembg`/`rmbg`).

## Boundaries & Resources

Route generative prompts to `ai-artist`, UI asset design to `studio`, and web delivery CWV audits to `perf-optimizer`.
- [rules/engineering-spec.md](rules/engineering-spec.md) — Probe-first preconditions, compatibility flags, rollback, and exit gate.
- [AGENTS.md](AGENTS.md) — Compiled rule manifest.
