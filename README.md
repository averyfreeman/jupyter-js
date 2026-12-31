# jupyter-js

![jupyter-js interactive computational notebook hero](assets/hero.png)

Browser-native, real-time interactive computational notebook (`v0.6.0`) built with **Vite 8**, **SolidJS**, **Tailwind CSS v4 + DaisyUI v5** (Ocean Sunset light & dark themes + Earthy Forest controls), **CodeMirror 6**, **Apache ECharts 6**, **QuickJS WebAssembly** (isolated inside a Web Worker), and a **Codex App-Server v2 JSON-RPC 2.0** client.

- **Documentation & API Reference:** [https://averyfreeman.github.io/jupyter-js](https://averyfreeman.github.io/jupyter-js)
- **Live Offline Demo:** [https://averyfreeman.github.io/jupyter-js/app/](https://averyfreeman.github.io/jupyter-js/app/)

## Quick Start

```bash
pnpm install
pnpm dev
```

Open the local Vite URL in Chrome. Use the top-bar **Presets** and **History** dropdowns (with **Save**, **Import `.json`**, **Delete**, and automatic browser draft persistence), toggle **Light / Dark** in the top right, click **▶ Play / ⏸ Pause** on any time-series visualization, and expand/collapse any section (**Visualization**, **Export Snapshot**, **Notebook Code Cell**, **Agent Prompt**, and **Codex App-Server Connection**).

Four starter presets are available immediately offline:
1. **Parametric Signal & Pie** — 60fps sliders updating a damped signal and linked pie chart (`echarts.connect()`).
2. **Geospatial Time Series** — Offline GeoJSON (`world-regions` & `usa` scopes) + ECharts native `timeline` scrubbing.
3. **Infinite Loop Safety** — Loads cleanly, then toggle **Trigger Infinite Loop** on to verify the QuickJS interrupt handler (1500 ms) and main-thread Web Worker watchdog (2500 ms) recovering cleanly without freezing the UI.
4. **Blank Canvas** — Empty notebook state before any data is calculated.

Press **`Shift+Enter`** inside the CodeMirror 6 editor to execute edits immediately. Cells can return any ECharts 6 chart option and can also register custom GeoJSON maps dynamically via `{ option, maps: { 'my-map': geoJson } }`.

## Static & Animated Time-Series Exports

Expand the **Export Snapshot** section to download or copy the current experiment **100% client-side** (no inference server required, no external sliders; referenced GeoJSON maps are bundled automatically):

- **Animated / Multi-Period Time Series** *(default automatically when a `timeline` chart is active)*: `Animated HTML5 (.html)` (`autoPlay: true`), `Animated WebM Video (.webm)` (recorded client-side via `MediaRecorder`), `Multi-Period JSON (.json)` (preserves all `options[]` periods + `code`)
- **Standalone Display (Single Frame):** `PNG Image (2x)`, `WebP Image`, `SVG Vector`, `Standalone HTML5 (.html)`
- **Code / Framework Import (Single Frame):** `JSON Snapshot (.json)`, `SolidJS Component (.tsx)`, `React / Preact Component (.tsx)`, `Astro Component (.astro)`, `Next.js Client Component (.tsx)` (`'use client'` + SSR-safe dynamic ECharts import)

## Local Datasets (`data/` & CSV/JSON Upload)

Expand the **Local Datasets** section to inspect or upload `.csv`, `.tsv`, `.json`, or `.geojson` files. Files placed in the project's `data/` directory (up to 5 MB each) **auto-load automatically on startup** in `pnpm dev` and `pnpm preview` unless explicitly removed (removal preference is saved in `localStorage`). The built-in parser automatically handles BEA/BLS preamble headers, `Legend/Footnotes` footers, and numeric coercion, injecting the full table into QuickJS as `datasets.<key>.rows` while sharing only a compact schema + 3 sample rows with Codex.

## Connecting to `codex app-server`

Expand the compact **Codex App-Server Connection** accordion at the bottom of the **Agent Prompt** panel. Once connected, `jupyter-js` dynamically queries `model/list`, populates the **Model** and per-model **Reasoning** selectors (persisting your last-used choices in `localStorage`), enables **Context & Cache** by default, streams concise **Agent Message** summaries separately from the **Generated Code Stream**, and provides **↺ Reuse Last Prompt** and **Ask Codex to Fix Error** actions.

### Option A: Localhost WebSocket (works in `pnpm dev` & `pnpm preview`)
Start a local Codex app-server listening on WebSocket:
```bash
codex app-server --listen ws://127.0.0.1:4500
```
Leave **Vite Stdio Bridge** unchecked, confirm `ws://127.0.0.1:4500`, and click **Connect**. Localhost URLs automatically route through the loopback-only `/__codex_proxy` endpoint so `codex app-server` does not reject the browser's `Origin` header with `403 Forbidden`.

### Option B: Built-in Vite Dev-Server Stdio Bridge (`pnpm dev` only)
Toggle **Vite Stdio Bridge** on and click **Connect**. The Vite plugin (`vite-plugin-codex-bridge.ts`) exposes `/__codex_bridge`, spawns `codex app-server --stdio`, and bridges JSON-RPC 2.0 frames bidirectionally.

## Scripts

```bash
pnpm test                 # Run Vitest unit (Node) and dom (jsdom + @solidjs/testing-library) projects
pnpm typecheck            # Strict TypeScript check (tsc --noEmit)
pnpm build                # Production build (Rolldown code splitting + QuickJS .wasm worker assets)
pnpm preview              # Preview production bundle locally
pnpm codex:bindings       # Generate local TypeScript Codex protocol bindings into git-ignored vendor/
pnpm codex:bindings:schema # Generate local JSON-Schema Codex bindings into git-ignored vendor/
pnpm docs:check           # Strict TypeDoc validation across all public TypeScript exports
pnpm docs:dev             # Preview Astro Starlight docs site locally
pnpm build:pages          # Build Starlight docs + static /app/ live demo into site/dist/
```

## Architecture & Documentation

- [CONTEXT.md](CONTEXT.md) — Canonical domain glossary
- [AGENTS.md](AGENTS.md) — Project conventions, verification gates, and merge/semver tagging policy
- [docs/blueprints/README.md](docs/blueprints/README.md) — Core-component blueprint, dependency graph, and test seams
- [specs/001-interactive-notebook/spec.md](specs/001-interactive-notebook/spec.md) — Core notebook specification
- [specs/003-static-snapshot-exports/spec.md](specs/003-static-snapshot-exports/spec.md) — Static snapshot exports specification
- [docs/adr/0001-quickjs-wasm-worker-sandbox.md](docs/adr/0001-quickjs-wasm-worker-sandbox.md) — QuickJS WASM Web Worker sandbox
- [docs/adr/0002-codex-app-server-v2-rpc-and-bridge.md](docs/adr/0002-codex-app-server-v2-rpc-and-bridge.md) — Codex App-Server v2 RPC & Vite bridge
- [docs/adr/0003-client-side-static-snapshot-exports.md](docs/adr/0003-client-side-static-snapshot-exports.md) — Client-side static snapshot exports
- [docs/adr/0004-local-datasets-and-mcp-api-boundary.md](docs/adr/0004-local-datasets-and-mcp-api-boundary.md) — Local datasets (`data/`) & MCP external API boundary
- [docs/adr/0005-dev-server-trust-boundary-and-execution-controllers.md](docs/adr/0005-dev-server-trust-boundary-and-execution-controllers.md) — Dev-server Origin/Host trust boundary & headless controllers
