# ADR 0003: Client-Side Static Single-Frame Snapshot Exports

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

Users need to export a single experiment frame from `jupyter-js` for standalone sharing (READMEs, slides, browsers) or importing into downstream web apps (SolidJS, React/Preact, Astro, Next.js) without shipping external parameter sliders, QuickJS WASM, or requiring a live `codex app-server` connection.

## Decision

Implement all 8 supported Export Targets (`json`, `png`, `webp`, `html`, `svg`, `solid`, `react`, `astro`, `nextjs`) 100% client-side in the browser:

1. **Deterministic Frame Freezing (`src/lib/snapshotFreeze.ts`):**
   - Apply the active Ocean Sunset theme defaults (`applyChartThemeDefaults`) to the current `ChartPayload`.
   - When the active chart uses ECharts `timeline` (`baseOption` + `options[]`), read the currently displayed timeline index from `EChartCanvas`, merge `baseOption` with `options[activeIndex]`, and strip `timeline` so the snapshot represents strictly one static frame.
   - Include only the GeoJSON maps actually referenced by the frozen option (`world-regions`, `usa`, or dynamic `payload.maps`).
2. **Code & Data Exporters (`src/lib/snapshotExporters.ts`):**
   - Emit clean, dependency-minimal templates that bake the frozen `EChartsOption` JSON + referenced `maps` directly into the output and embed commented provenance (`params`, `themeMode`, original `render()` source) so exported code files remain auditable and manually editable later.
   - Next.js exports explicitly include `'use client';` and SSR-safe dynamic `await import('echarts')` inside `useEffect`.
3. **Visual Exporters (`src/lib/visualExporter.ts`):**
   - PNG (2x) and WebP capture directly from live ECharts canvases and composite linked multi-charts side-by-side onto an offscreen canvas with the active surface background.
   - SVG mounts a temporary offscreen ECharts SVG renderer (`renderer: 'svg'`) and exports crisp vector markup via `renderToSVGString()`.

## Alternatives Considered

- **Server-side / headless-browser rendering:** Requires running a backend or `codex app-server` for exports, breaking offline-first browser-native operation.
- **Inlining ECharts via `esbuild-wasm` into every JS export:** Adds ~10 MB to the app and ~500 KB–1 MB per exported component compared to standard peer-dependency `import * as echarts from 'echarts'`.

## Consequences

- **Positive:** Zero inference server required, instant offline downloads/copy-to-clipboard, zero new runtime dependencies, and 9–10/10 data reproducibility on JSON/HTML5/framework exports.
- **Negative:** Framework component exports expect the host project to have `echarts` installed; standalone HTML5 uses a single ECharts CDN `<script>` tag by default.
