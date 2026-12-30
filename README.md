# jupyter-js

![jupyter-js interactive computational notebook hero](assets/hero.png)

Browser-native, real-time interactive computational notebook built with **Vite 8**, **SolidJS**, **Tailwind CSS v4 + DaisyUI v5**, **CodeMirror 6**, **Apache ECharts 6**, **QuickJS WebAssembly** (isolated inside a Web Worker), and a **Codex App-Server v2 JSON-RPC 2.0** client.

## Quick Start

```bash
pnpm install
pnpm dev
```

Open the local Vite URL in Chrome. Three offline presets are available immediately in the top bar:
1. **Parametric Signal & Pie** — 60fps DaisyUI sliders updating a damped signal and linked pie chart (`echarts.connect()`).
2. **Geospatial Time Series** — Offline GeoJSON (`world-regions`) + ECharts native `timeline` scrubbing.
3. **Infinite Loop Safety** — Demonstrates the QuickJS interrupt handler (1500 ms) and main-thread Web Worker watchdog (2500 ms) recovering cleanly without freezing the UI.

Press **`Shift+Enter`** inside the CodeMirror 6 editor to execute edits immediately.

## Connecting to `codex app-server`

### Option A: Direct WebSocket (works in dev & production preview)
Start a local Codex app-server listening on WebSocket:
```bash
codex app-server --listen ws://127.0.0.1:4500
```
In the notebook top bar, leave **Vite Stdio Bridge** unchecked, confirm `ws://127.0.0.1:4500`, and click **Connect Codex**.

### Option B: Built-in Vite Dev-Server Stdio Bridge (`pnpm dev` only)
Toggle **Vite Stdio Bridge** on and click **Connect Codex**. The Vite plugin (`vite-plugin-codex-bridge.ts`) exposes `/__codex_bridge`, spawns `codex app-server --stdio`, and bridges JSON-RPC 2.0 frames bidirectionally.

## Scripts

```bash
pnpm test       # Run Vitest unit & QuickJS sandbox integration tests
pnpm typecheck  # Strict TypeScript check (tsc --noEmit)
pnpm build      # Production build (emits QuickJS .wasm worker assets)
pnpm preview    # Preview production bundle locally
```

## Architecture & Docs

- [CONTEXT.md](CONTEXT.md) — Domain glossary
- [specs/001-interactive-notebook/spec.md](specs/001-interactive-notebook/spec.md) — Functional & security specification
- [docs/adr/0001-quickjs-wasm-worker-sandbox.md](docs/adr/0001-quickjs-wasm-worker-sandbox.md) — QuickJS WASM Web Worker sandbox design
- [docs/adr/0002-codex-app-server-v2-rpc-and-bridge.md](docs/adr/0002-codex-app-server-v2-rpc-and-bridge.md) — Codex App-Server v2 RPC & Vite bridge design
