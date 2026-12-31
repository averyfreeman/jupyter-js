---
title: Getting Started
description: Install jupyter-js, launch the local Vite dev server, and explore the 4 built-in presets.
---

## Requirements

- **Node.js** 22+ and **pnpm** (the project uses `pnpm` exclusively)
- Chrome / Chromium (or any modern browser supporting ES-module Web Workers and WebAssembly)
- Optional: `codex` CLI (`codex app-server`) for natural-language chart generation

## Quick Start

```bash
git clone https://github.com/averyfreeman/jupyter-js.git
cd jupyter-js
pnpm install
pnpm dev
```

Open `http://localhost:5173` in your browser.

## Workspace Layout

The workspace uses collapsible vertical sections so you can focus on what matters:

1. **Visualization (open by default):** Persistent Apache ECharts 6 canvas, synced **▶ Play / ⏸ Pause** timeline controls, and reactive **Interactive Controls** bound to `// @param` declarations.
2. **Export Snapshot (collapsed):** Client-side download/copy for single-frame and animated time-series exports.
3. **Local Datasets (collapsed):** Auto-discovered `data/` files and browser CSV/TSV/JSON uploader.
4. **Notebook Code Cell (collapsed):** Resizable CodeMirror 6 TypeScript editor with `Shift+Enter` execution, timing badge, and sandbox console logs.
5. **Agent Prompt (open by default):** Natural-language Codex composer, dynamic Model/Reasoning selectors, Context & Cache toggle, and a compact nested **Codex App-Server Connection** drawer.

## Built-In Offline Presets

Use the top-bar **Presets** dropdown to try all four starter notebooks immediately offline:

1. **Parametric Signal & Pie** — 60fps sliders driving a damped sine wave and linked pie chart (`echarts.connect()`).
2. **Geospatial Time Series** — Offline `world-regions` & `usa` GeoJSON maps with ECharts native `timeline` scrubbing.
3. **Infinite Loop Safety** — Flip **Trigger Infinite Loop** on to watch the 1500 ms QuickJS interrupt handler and 2500 ms Web Worker watchdog recover cleanly without freezing the browser.
4. **Blank Canvas** — Empty notebook state before any data is calculated.

## Common Scripts

```bash
pnpm test                  # Run Vitest unit (Node) + dom (jsdom + @solidjs/testing-library) projects
pnpm typecheck             # Strict TypeScript check (tsc --noEmit)
pnpm build                 # Production bundle with Rolldown chunk splitting + QuickJS .wasm worker assets
pnpm codex:bindings        # Optional: generate local Codex TS bindings into git-ignored vendor/
pnpm codex:bindings:schema # Optional: generate local Codex JSON-Schema bindings into git-ignored vendor/
pnpm docs:check            # Strict TypeDoc validation across all public TypeScript exports
pnpm build:pages           # Build Starlight docs site + static /app/ live demo into site/dist/
```
