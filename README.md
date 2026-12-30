# jupyter-js

Browser-native, real-time interactive computational notebook built with **Vite 8**, **SolidJS**, **Tailwind CSS v4 + DaisyUI v5** (Ocean Sunset light & dark themes), **CodeMirror 6**, **Apache ECharts 6**, **QuickJS WebAssembly** (isolated inside a Web Worker), and a **Codex App-Server v2 JSON-RPC 2.0** client.

## Quick Start

```bash
pnpm install
pnpm dev
```

Open the local Vite URL in Chrome. Use the top-right **Light / Dark** toggle to switch between Ocean Sunset themes, and expand/collapse any section (**Visualization**, **Notebook Code Cell**, **Agent Prompt**, and **Codex App-Server Connection**).

Four starter presets are available immediately offline:
1. **Parametric Signal & Pie** — 60fps DaisyUI sliders updating a damped signal and linked pie chart (`echarts.connect()`).
2. **Geospatial Time Series** — Offline GeoJSON (`world-regions` & `usa` scopes) + ECharts native `timeline` scrubbing.
3. **Infinite Loop Safety** — Loads cleanly, then toggle **Trigger Infinite Loop** on to verify the QuickJS interrupt handler (1500 ms) and main-thread Web Worker watchdog (2500 ms) recovering cleanly without freezing the UI.
4. **Blank Canvas** — Empty notebook state before any data is calculated.

Press **`Shift+Enter`** inside the CodeMirror 6 editor to execute edits immediately. Cells can return any ECharts 6 chart option and can also register custom GeoJSON maps dynamically via `{ option, maps: { 'my-map': geoJson } }`.

## Connecting to `codex app-server`

Expand the compact **Codex App-Server Connection** accordion at the bottom of the **Agent Prompt** panel:

### Option A: Direct WebSocket (works in dev & production preview)
Start a local Codex app-server listening on WebSocket:
```bash
codex app-server --listen ws://127.0.0.1:4500
```
Leave **Vite Stdio Bridge** unchecked, confirm `ws://127.0.0.1:4500`, and click **Connect**.

### Option B: Built-in Vite Dev-Server Stdio Bridge (`pnpm dev` only)
Toggle **Vite Stdio Bridge** on and click **Connect**. The Vite plugin (`vite-plugin-codex-bridge.ts`) exposes `/__codex_bridge`, spawns `codex app-server --stdio`, and bridges JSON-RPC 2.0 frames bidirectionally.

## Scripts

```bash
pnpm test       # Run Vitest unit & QuickJS sandbox integration tests
pnpm typecheck  # Strict TypeScript check (tsc --noEmit)
pnpm build      # Production build (emits QuickJS .wasm worker assets)
pnpm preview    # Preview production bundle locally
```
