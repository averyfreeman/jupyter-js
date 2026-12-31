# Core-Component Blueprint (`jupyter-js`)

## Purpose
`jupyter-js` is a browser-native interactive computational notebook that lets users author or AI-generate TypeScript visualization cells, evaluate them safely inside an isolated QuickJS WebAssembly Web Worker, and render interactive Apache ECharts 6 visualizations with reactive DaisyUI parameter controls and client-side static/animated exports. When running locally under `pnpm dev` or `pnpm preview`, a loopback-guarded Vite plugin bridges browser sessions to `codex app-server` (JSON-RPC 2.0) and exposes read-only local datasets from `data/`.

## Core Components

| Component | Path | Responsibility | Public Interface | Data Owned | Entry Points |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Root Workspace Shell** | `src/App.tsx`, `src/main.tsx` | Composes navbar, theme toggle, offline demo banner, collapsible accordion sections, and wires the 4 headless controllers to UI components | `App` | Theme mode signal, active timeline status, `SandboxClient` instance, rAF param throttle handle | `index.html` → `src/main.tsx` → `App` |
| **Execution Controller** | `src/controllers/executionController.ts` | Coordinates async dataset preparation and sandbox runs with monotonic run generation tokens and canonical `renderKey` calculation | `createExecutionController`, `computeRenderKey`, `ExecutionController` | `payload`, `renderKey`, `running`, `stats`, `logs`, `error`, `missingDatasetKeys`, generation counter | Triggered by `App` mount, Run button, `Shift+Enter`, slider drags, dataset changes, preset/history switches |
| **Datasets Controller & Parser** | `src/controllers/datasetsController.ts`, `src/lib/datasetParser.ts` | Discovers/auto-loads `data/` files (`<= 5 MB`, max 10), respects persisted removals, parses BEA/BLS CSV/TSV/JSON, formats Codex schemas, and detects missing `datasets.<key>` references | `createDatasetsController`, `parseDatasetFile`, `parseDelimitedDataset`, `toDatasetKey`, `toSandboxDatasetsMap`, `formatDatasetsForPrompt`, `selectAutoLoadDataFiles`, `findMissingDatasetKeys` | `loadedDatasets`, `availableDataFiles`, `staticHostMode`, `localStorage` dismissed filenames (`jupyter-js-dismissed-datasets-v1`) | `App` mount (`initAutoLoad`), `DatasetsPanel` actions, `executionController.ensureDatasetsForCode` |
| **QuickJS WASM Sandbox** | `src/lib/sandboxCore.ts`, `src/workers/sandbox.worker.ts`, `src/lib/sandboxClient.ts` | Transpiles TypeScript with Sucrase (cached), evaluates cells in a zero-DOM QuickJS WASM VM (64 MB RAM, 1500 ms interrupt), and supervises the worker with a 2500 ms main-thread watchdog | `QuickJSSandboxCore`, `SandboxClient`, `WorkerLike` | Transpile cache (`lastSourceCode`/`lastTranspiledJs`), active worker handle, pending execution timeout | `SandboxClient.run()` → `sandbox.worker.ts` `onmessage` → `QuickJSSandboxCore.execute()` |
| **Codex Session & RPC Client** | `src/controllers/codexSession.ts`, `src/lib/codexRpc.ts`, `src/lib/codexProxy.ts`, `src/lib/codexPrefs.ts` | Manages JSON-RPC 2.0 WebSocket lifecycle (`initialize` → `initialized` → `thread/start` → `turn/start`), dynamic `model/list`, prompt caching, multi-item `commentary`/`final_answer` reconciliation, and protocol-accurate approval replies | `createCodexSession`, `CodexRpcClient`, `buildApprovalResponse`, `NOTEBOOK_DEVELOPER_INSTRUCTIONS`, `buildCodexConnectionUrl`, `isTrustedLocalRequest`, `resolveModelAndEffort` | Connection state, model/effort preferences (`jupyter-js-codex-prefs-v1`), response cache, streaming buffers, `approvalQueue` | `AgentPromptBar` Connect/Generate/Stop buttons, `ApprovalModal` decisions |
| **History & Param State** | `src/controllers/historyController.ts`, `src/lib/historyStore.ts`, `src/lib/paramParser.ts`, `src/presets/index.ts` | Parses `// @param` metadata and fenced TypeScript code blocks, manages presets and browser-persisted Work History + active drafts, and imports `.snapshot.json` files | `createHistoryController`, `parseParamSpecs`, `mergeParamValues`, `extractCodeBlock`, `splitAgentResponse`, `saveExperimentToHistory`, `loadActiveDraft`, `NOTEBOOK_PRESETS` | `history` (`jupyter-js-history-v1`), `activeDraft` (`jupyter-js-active-draft-v1`), active `code`, `paramSpecs`, `paramValues` | Navbar Presets/History/Save/Import/Delete controls, `CodeCell` edits, `ParamControls` changes |
| **Visualization Canvas** | `src/components/EChartCanvas.tsx`, `src/data/*.ts` | Manages persistent Apache ECharts 6 canvas instances, `ResizeObserver`, `echarts.connect()`, built-in (`world-regions`, `usa`/`USA`/`US`) & dynamic GeoJSON map registration, `renderKey`-driven `notMerge` policy, timeline playback, and render error boundary | `EChartCanvas`, `applyChartThemeDefaults`, `getChartTopologyKey`, `extractTimelineInfo`, `ensureBuiltInMapsRegistered`, `registerDynamicMaps`, `isValidGeoJson`, `shouldUseNotMerge` | ECharts instance pool, timeline playback state, last topology/theme/`renderKey` | SolidJS `createEffect` on `payload`, `themeMode`, `renderKey` |
| **Snapshot & Video Exporters** | `src/lib/snapshotFreeze.ts`, `src/lib/snapshotExporters.ts`, `src/lib/visualExporter.ts`, `src/components/ExportBar.tsx` | Freezes active frames (or preserves multi-period timelines), bundles referenced GeoJSON maps, and generates client-side JSON, PNG 2x, WebP, SVG, HTML5, WebM video, SolidJS, React, Astro, and Next.js artifacts | `freezeSnapshot`, `generateTextExport`, `capturePngBlob`, `captureWebpBlob`, `captureSvgString`, `captureAnimatedWebmBlob`, `ExportBar` | Export UI selection state (format, status notice) | `ExportBar` Download / Copy actions |
| **Dev-Server Trust & Bridge Plugin** | `vite-plugin-codex-bridge.ts` | Enforces `isTrustedLocalRequest` (loopback `Host` + same-origin `Origin`) on WebSocket upgrades (`/__codex_proxy`, `/__codex_bridge`) and `/__data/*`, and enforces `fs.realpath` containment inside `data/` | `codexBridgePlugin`, `attachCodexEndpoints`, `attachDataMiddleware` | Active spawned `codex` child processes and upstream proxy sockets | Vite `configureServer` & `configurePreviewServer` hooks |

## Dependency Direction & Test Seams

```mermaid
flowchart TD
  App["src/App.tsx (JSX Shell)"] --> Exec["executionController"]
  App --> DS["datasetsController"]
  App --> Hist["historyController"]
  App --> CodexS["codexSession"]
  App --> UI["src/components/*"]

  Exec --> SBClient["SandboxClient (Web Worker + Watchdog)"]
  SBClient --> Worker["sandbox.worker.ts"]
  Worker --> SBCore["QuickJSSandboxCore (Sucrase + QuickJS WASM)"]

  DS --> DSParser["datasetParser.ts"]
  DS -. "GET /__data/*" .-> Plugin["vite-plugin-codex-bridge.ts"]

  CodexS --> RPC["CodexRpcClient"]
  CodexS --> Prefs["codexPrefs.ts"]
  RPC -. "WS /__codex_proxy | /__codex_bridge" .-> Plugin

  Hist --> HStore["historyStore.ts"]
  Hist --> PParser["paramParser.ts"]
  Hist --> Presets["src/presets/index.ts"]

  UI --> Canvas["EChartCanvas (ECharts 6)"]
  UI --> Export["snapshotFreeze + snapshotExporters + visualExporter"]

  Types["src/types/*"] -. "shared contracts" .-> Exec
  Types -.-> DS
  Types -.-> CodexS
  Types -.-> UI
```

**Primary Test Seams (25 Vitest suites across dual `unit` Node and `dom` jsdom projects):**
- `QuickJSSandboxCore` executes directly in Node via `getQuickJS()` (bypassing browser Web Worker instantiation) while `SandboxClient` accepts an injectable `createWorker` factory.
- `CodexRpcClient` accepts an injectable `createWebSocket` factory, exports `buildApprovalResponse` as a pure function, and verifies `src/types/codexProtocol.ts` against optional local `vendor/openai/codex/current/{ts,json-schema}` bindings when installed via `scripts/install-codex-bindings.sh`.
- All 4 controllers (`src/controllers/*.ts`) accept injected `fetchFn`, `storage`, `runSandbox`, and `createClient` dependencies.
- `attachCodexEndpoints` and `attachDataMiddleware` mount on real ephemeral `node:http` servers for live CSWSH and symlink-containment regression tests.
- SolidJS components (`DatasetsPanel`, `ParamControls`, `EChartCanvas`, `ApprovalModal`, `ExportBar`) render in the Vitest `dom` project (`jsdom` + `@solidjs/testing-library`).

## Documentation Priority (Top 5 Public Surfaces to Document First)
1. **`src/types/*.ts` (`sandbox.ts`, `codex.ts`, `dataset.ts`, `params.ts`, `export.ts`)** — Canonical domain contracts crossing every worker, RPC, dataset, and export boundary.
2. **`src/lib/sandboxCore.ts`, `src/lib/sandboxClient.ts`, `src/workers/sandbox.worker.ts`** — Core security sandbox (ADR 0001): memory/CPU/watchdog budgets, frozen globals, and disposal invariants.
3. **`src/controllers/*.ts`** — Headless application orchestration: run generation tokens, `renderKey` semantics, dismissal-aware auto-loading, and Codex session caching.
4. **`src/lib/codexRpc.ts` & `src/lib/codexProxy.ts` & `vite-plugin-codex-bridge.ts`** — Codex App-Server v2 protocol, approval adaptation, and loopback/Origin trust boundary (ADRs 0002 & 0005).
5. **`src/components/EChartCanvas.tsx`, `src/lib/paramParser.ts`, `src/lib/datasetParser.ts`, and `src/lib/snapshotExporters.ts`** — Rendering contract, `@param` grammar, BEA/BLS dataset parsing, and client-side snapshot export APIs.

## Open Questions & Excluded Paths
- **Confirmed Language Override:** TypeScript / TSX TSDoc (`/** ... */`) on exported public symbols across `src/` and `vite-plugin-codex-bridge.ts`.
- **Excluded from docstring writes & API generation:** `node_modules/`, `dist/`, `vendor/`, `site/dist/`, `.worktrees/`, `.task-runner/`, `.hermes/`, `data/*.csv`, `pnpm-lock.yaml`, `assets/`, `**/*.test.ts`, `**/*.test.tsx`, raw coordinate arrays inside `src/data/*.ts` (module header only), and embedded preset source strings inside `src/presets/index.ts`.

## Handoff
This blueprint guides `spit-roast:add-docstrings` (Tasks 2–3 of `specs/011-docs-site-and-pages/tasks.md`) and `spit-roast:build-docs` (Task 4), ensuring generated TypeDoc API references align directly with canonical domain terminology in [CONTEXT.md](../../CONTEXT.md) and ADRs `0001`–`0005`.
