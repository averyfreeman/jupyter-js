---
title: Static & Animated Exports
description: Export single frames, animated HTML5 timelines, WebM videos, and framework components 100% client-side.
---

Expand **Export Snapshot** below the visualization to download or copy the active experiment. Every export runs **100% client-side** — no inference server required, no external parameter sliders, and all referenced GeoJSON maps are bundled automatically.

## Animated / Multi-Period Exports

When the active chart defines `baseOption.timeline` + `options[]`, **Export Snapshot** automatically defaults to animated exports:

| Format | Output | Notes |
| :--- | :--- | :--- |
| **Animated HTML5** | `.html` | Preserves all timeline periods with `autoPlay: true` and XSS-safe script serialization |
| **Animated WebM Video** | `.webm` | Steps through every timeline period via `captureTimelineFrames()` and encodes client-side using `MediaRecorder` |
| **Multi-Period JSON** | `.json` | Preserves full `baseOption`, all `options[]` frames, bundled `maps`, `params`, and `code` (re-importable via **Import `.json`**) |

## Standalone & Framework Exports (Single Frame)

For single-frame captures, `freezeSnapshot()` collapses `baseOption` + `options[activeIndex]` cleanly and bakes the active Ocean Sunset theme defaults:

- **Standalone Display:** `PNG Image (2x)`, `WebP Image`, `SVG Vector` (ECharts headless SSR), `Standalone HTML5 (.html)`
- **Code / Framework Import:** `JSON Snapshot (.json)`, `SolidJS Component (.tsx)`, `React / Preact Component (.tsx)`, `Astro Component (.astro)`, `Next.js Client Component (.tsx)` (`'use client'` + SSR-safe dynamic ECharts import)
