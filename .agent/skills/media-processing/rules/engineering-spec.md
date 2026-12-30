---
title: Media Transformation Gate
summary: Probe codecs, pixel formats, HDR transfer, and EXIF orientation first; enforce yuv420p, +faststart, HDR tone-mapping, ImageMagick v7 magick -auto-orient before -strip, non-destructive outputs, and output re-probing.
kind: process
impact: high
tags: [media, ffmpeg, imagemagick, transcoding]
applies_to: [media-processing]
last_reviewed: "2026-12-30"
sources:
  - title: FFmpeg CLI Documentation
    url: https://ffmpeg.org/ffmpeg.html
  - title: FFprobe Stream Analyzer Documentation
    url: https://ffmpeg.org/ffprobe.html
  - title: ImageMagick v7 Command-Line Processing
    url: https://imagemagick.org/script/command-line-processing.php
---

# Media Transformation Gate

## Preconditions

- Probe the input (`ffprobe` or `magick identify`) and record container, codecs, pixel format, dimensions, frame rate, HDR/color transfer metadata, EXIF orientation, audio streams, and file size.
- Verify installed local binaries, encoders, and delegates (`ffmpeg -encoders`, `magick -version`) before choosing flags; never assume optional tools or models are installed.
- Validate explicit input and output paths, rights to process the media, and resource limits for untrusted inputs.

## Procedure

1. Write strictly to a new explicit output path in the target directory; never overwrite the sole source copy.
2. For web-targeted MP4/H.264 outputs, enforce `-pix_fmt yuv420p`, even dimensions (`-2`), `-movflags +faststart`, and explicit `-crf` or constrained bitrate policy; apply explicit HDR→SDR tone-mapping when inputs carry BT.2020/PQ/HLG metadata.
3. For raster images with ImageMagick v7, invoke `magick` (not deprecated `convert`), execute `-auto-orient` before `-strip` so orientation is baked in while GPS/EXIF metadata is removed, and bound pixel/memory limits on untrusted files.
4. Pass arguments as an explicit argv vector without shell interpolation; bound threads, duration, dimensions, and temporary storage.
5. Capture exit status, stderr diagnostics, and tool versions with sensitive paths redacted when needed.
6. Re-probe the output file to confirm stream integrity, dimensions, pixel format, duration, and representative visual/audible playback.

## Rollback

Remove incomplete outputs and temporary scratch files while keeping the original source byte-for-byte intact. If an explicitly authorized replacement fails post-probe checks, restore from the verified pre-transform backup.

## Exit Gate

Pass only when the tool exits `0`, the output decodes cleanly across target players, required pixel format (`yuv420p`), faststart atom, orientation, color accuracy, and stream counts match the probe specification, and no unapproved source mutation occurred.
