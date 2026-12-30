# Specification 003: Static Single-Frame Snapshot Exports

## Overview

Provide a 100% client-side **Export Snapshot** workflow inside `jupyter-js` that freezes the currently rendered visualization frame (single chart, linked multi-chart, or active `timeline` frame) and exports it to standalone display or framework import formats with zero inference server dependency and no external parameter controls.

## Supported Export Targets

### Animated / Multi-Period Time Series (`v0.3.0`, auto-selected when `timeline` is active)
- **Animated HTML5 (`.animated.html`):** Preserves full `baseOption.timeline` + all `options[]` periods with `autoPlay: true` and bundled GeoJSON maps.
- **Animated WebM Video (`.webm`):** Steps through every `timeline` period and encodes a client-side WebM video via `canvas.captureStream()` + `MediaRecorder`.
- **Multi-Period JSON (`.timeseries.json`):** Preserves all `options[]` periods alongside `code`, `params`, and `maps`.

### Standalone Display (Single Frame)
1. **PNG (2x) (`.png`):** High-DPI raster capture from live ECharts canvas(es); composites linked multi-charts side-by-side on the active Ocean Sunset background.
2. **WebP (`.webp`):** Compact raster export composited via offscreen canvas `toBlob('image/webp', 0.92)`.
3. **Standalone HTML5 (`.html`):** Single self-contained HTML file with Ocean Sunset surface styling, baked frozen `EChartsOption` JSON, referenced GeoJSON `maps`, commented `code` + `params` provenance, and ECharts CDN `<script>`.
4. **SVG (`.svg`):** Crisp vector output generated via temporary offscreen `echarts.init(..., { renderer: 'svg' })` and `renderToSVGString()`.

### Code & Data Import
5. **JSON Snapshot (`.json`):** Full `{ schemaVersion, exportedAt, title, themeMode, params, code, maps, payload }` archive.
6. **SolidJS Component (`.tsx`):** Self-contained SolidJS component (`onMount`/`onCleanup`/`ResizeObserver`, `echarts.registerMap`, baked `FROZEN_OPTION`).
7. **React / Preact Component (`.tsx`):** Self-contained `useRef`/`useEffect`/`ResizeObserver` component compatible with React 18/19 and Preact.
8. **Astro Component (`.astro`):** Static container + client `<script>` island mounting ECharts with zero React/Solid runtime overhead.
9. **Next.js Client Component (`.tsx`):** `'use client';` component using SSR-safe dynamic `await import('echarts')` inside `useEffect`.

## Functional Requirements

- **FR-1 (Single-Frame Freezing):** Exporting a `timeline` chart MUST collapse `baseOption` + `options[activeTimelineIndex]` into a single static frame and omit the `timeline` control.
- **FR-2 (GeoJSON Map Bundling):** Any referenced `geo.map` (`world-regions`, `usa`, or dynamic `payload.maps`) MUST be embedded and registered automatically in HTML5, SVG, JSON, SolidJS, React/Preact, Astro, and Next.js exports.
- **FR-3 (UI Placement):** Provide a compact **Export Snapshot** bar directly underneath `ParamControls` inside the **Visualization** accordion with a grouped format selector dropdown, **Download** button, **Copy** button (for text/code/SVG/JSON formats), and inline confirmation status. Disable cleanly when on **Blank Canvas**.
- **FR-4 (Offline Operation):** All exports MUST succeed with zero network calls to `codex app-server`.

## Acceptance Criteria

- Unit tests in `src/lib/snapshotExporters.test.ts` and `src/lib/visualExporter.test.ts` verify timeline collapsing, GeoJSON bundling, and all 9 format generators.
- `pnpm test`, `pnpm typecheck`, and `pnpm build` exit 0 with zero warnings.
