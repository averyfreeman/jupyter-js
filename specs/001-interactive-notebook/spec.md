# Specification 001: Browser-Native Interactive Computational Notebook

## Overview

Build `jupyter-js`, a browser-native, real-time interactive computational notebook web application targeting macOS 27.3 (`aarch64`) and Chrome 159+.

> **Follow-up specifications:**
> - [specs/002-ocean-sunset-layout/tasks.md](../002-ocean-sunset-layout/tasks.md) — Ocean Sunset light/dark themes, X/Y scrolling, collapsible vertical accordion workspace, dynamic `@param` labels, offline USA GeoJSON, and Blank Canvas preset.
> - [specs/003-static-snapshot-exports/spec.md](../003-static-snapshot-exports/spec.md) — 100% client-side single-frame static snapshot exports (JSON, PNG 2x, WebP, Standalone HTML5, SVG, SolidJS, React/Preact, Astro, Next.js).

## Technical Stack

- **Package Manager:** `pnpm` (all files, builds, and caches strictly within the project root).
- **Frontend:** Vite 8 + SolidJS (`^1.9.21`, compatible with stable `vite-plugin-solid@^2.11.17`) + TypeScript (`strict: true`).
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`) + DaisyUI v5 (`@plugin "daisyui"`).
- **Code Editor:** CodeMirror 6 (`@codemirror/state`, `@codemirror/view`, `@codemirror/lang-javascript` with TypeScript support, `Shift+Enter` execution).
- **Visualization:** Apache ECharts 6 (`echarts`) using HTML5 Canvas rendering, supporting `geo` + `timeline`, standard charts (line, bar, scatter, pie), and `echarts.connect()`.
- **WASM Sandbox:** `quickjs-emscripten` + `@jitl/quickjs-wasmfile-release-sync` inside a dedicated ES-module Web Worker, paired with `sucrase` for TS-to-JS transpilation.
- **Agent Connector:** Bidirectional JSON-RPC 2.0 WebSocket client (`src/lib/codexRpc.ts`) + optional Vite dev-server WS-to-stdio bridge (`vite-plugin-codex-bridge.ts`).

## Functional Requirements

### FR-1: Split Notebook Workspace
- **Agent Prompt Bar:** Configurable WS URL (`ws://127.0.0.1:4500` default) + Direct WS / Dev Bridge mode toggle + Connect/Disconnect controls, prompt textarea + submit/interrupt buttons, and a collapsible streaming Thought/Output drawer.
- **Code & Parametric Controls Pane:**
  - CodeMirror 6 editor displaying the active cell's TypeScript code with `Shift+Enter` execution, manual Run button, execution timing badge (`transpileMs` / `evalMs`), and sandbox console/error panel.
  - Reactive DaisyUI control strip dynamically generated from `// @param` annotations (sliders, toggles, selects) bound to SolidJS signals (`params`).
- **Visualization Canvas Area:**
  - Persistent ECharts HTML5 Canvas container(s) managed via `onMount` / `createEffect` / `onCleanup` (never recreating ECharts instances on data ticks; updating via `setOption` with `ResizeObserver`).
  - Supports both a single `EChartsOption` and linked multi-chart payloads (`{ charts: EChartsOption[], connect?: boolean }` using `echarts.connect()`).

### FR-2: WASM Sandbox Security & Performance
- **Zero Main-Thread Execution:** User/agent code MUST NEVER run via `eval` or `Function` on the main thread.
- **Worker + QuickJS Isolation:** 64 MB memory limit, 512 KB stack limit, 1500 ms interrupt handler, zero access to `window`, `document`, `fetch`, `localStorage`, or Node/system APIs.
- **Transpile Caching:** Unchanged cell code skips `sucrase` transpilation so DaisyUI slider drags update at 60fps.
- **Main-Thread Watchdog:** 2500 ms hard timeout terminates and respawns any hung worker without freezing the UI.

### FR-3: Codex App-Server JSON-RPC 2.0 Integration
- Lifecycle handshake: `initialize` -> `initialized` -> `thread/start` (injecting notebook `developerInstructions`, `sandbox: "read-only"`, `ephemeral: true`) -> `turn/start`.
- Stream `item/agentMessage/delta` and reasoning deltas into the Thought drawer; automatically extract the generated TypeScript code block into the CodeMirror cell and execute it on `turn/completed`.
- Display a DaisyUI Approval Modal for server-initiated approval requests (v2: `item/commandExecution/requestApproval`, `item/fileChange/requestApproval`, `item/permissions/requestApproval`; legacy: `execCommandApproval`, `applyPatchApproval`) with Approve / Approve for Session / Decline actions.

### FR-4: Built-in Offline Starter Presets
1. **Parametric Signal & Pie Distribution:** Live DaisyUI sliders updating both a time-series curve and a linked pie chart (`echarts.connect()`).
2. **Geospatial Time Series (`geo` + `timeline`):** Registers a lightweight bundled GeoJSON map offline and animates regional metrics across timestamps using ECharts `timeline`.
3. **Infinite Loop Safety Test:** Demonstrates the QuickJS interrupt handler and Web Worker watchdog recovering cleanly without freezing the UI.

## Acceptance Criteria

- `pnpm tsc --noEmit` exits 0 with `strict: true`.
- `pnpm test` passes all unit tests (param parser, sandbox security/interrupts, Codex RPC client, preset execution).
- `pnpm build` succeeds and bundles QuickJS `.wasm` assets cleanly for Chrome 159+ with zero CSP or MIME-type errors.
- All 3 presets run offline without a Codex connection; Preset 3 recovers cleanly and leaves the sandbox ready for subsequent runs.
- `README.md` documents local dev startup (`pnpm dev`), production build (`pnpm build`), and connecting to `codex app-server`.
