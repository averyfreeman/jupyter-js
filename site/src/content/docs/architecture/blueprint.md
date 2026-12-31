---
title: Component Blueprint
description: High-level component map, data ownership, dependency direction, and test seams.
---

This page mirrors the repository's canonical [core-component blueprint](https://github.com/averyfreeman/jupyter-js/blob/main/docs/blueprints/README.md).

## Core Components

| Component | Path | Responsibility | Data Owned |
| :--- | :--- | :--- | :--- |
| **Root Workspace Shell** | `src/App.tsx` | Navbar, theme toggle, offline demo banner, collapsible accordions, controller wiring | Theme signal, timeline status, rAF param throttle |
| **Execution Controller** | `src/controllers/executionController.ts` | Async dataset resolution + sandbox runs guarded by monotonic Run Generation tokens and canonical `renderKey` | `payload`, `renderKey`, `running`, `stats`, `logs`, `error`, `missingDatasetKeys` |
| **Datasets Controller & Parser** | `src/controllers/datasetsController.ts`, `src/lib/datasetParser.ts` | Startup `data/` auto-load, dismissal persistence, BEA/BLS CSV/TSV/JSON parsing, Codex schema formatting | `loadedDatasets`, `availableDataFiles`, `staticHostMode`, dismissed filenames |
| **QuickJS WASM Sandbox** | `src/lib/sandboxCore.ts`, `src/lib/sandboxClient.ts`, `src/workers/sandbox.worker.ts` | Sucrase transpile cache, QuickJS WASM VM (64 MB / 1500 ms), 2500 ms main-thread watchdog | Transpile cache, worker instance, pending timeout |
| **Codex Session & RPC Client** | `src/controllers/codexSession.ts`, `src/lib/codexRpc.ts`, `src/lib/codexProxy.ts`, `src/lib/codexPrefs.ts` | JSON-RPC 2.0 handshake, `model/list`, Context & Cache memoization, multi-item stream reconciliation, protocol-adapted approvals | Connection state, model/effort prefs, prompt cache, approval queue |
| **History & Param State** | `src/controllers/historyController.ts`, `src/lib/historyStore.ts`, `src/lib/paramParser.ts` | `// @param` parsing, fenced code extraction, presets, Work History & active draft persistence | `history`, `activeDraft`, `code`, `paramSpecs`, `paramValues` |
| **Visualization Canvas** | `src/components/EChartCanvas.tsx`, `src/data/*.ts` | Persistent ECharts 6 instances, `ResizeObserver`, built-in & dynamic GeoJSON registration, `renderKey` `notMerge`, render error boundary | ECharts instance pool, timeline state, last topology/`renderKey` |
| **Snapshot & Video Exporters** | `src/lib/snapshotFreeze.ts`, `src/lib/snapshotExporters.ts`, `src/lib/visualExporter.ts` | Frame freezing / timeline preservation, map bundling, 12 text/image/video export targets | Export selection & status notice |
| **Dev-Server Trust & Bridge Plugin** | `vite-plugin-codex-bridge.ts` | Same-origin loopback guard on `/__codex_proxy`, `/__codex_bridge`, and `realpath`-contained `/__data/*` | Active child processes & upstream WS proxies |

## Verification & Test Seams

Every core boundary is unit-tested in Node via Vitest (19 suites, 74 tests) without requiring a browser:

- `QuickJSSandboxCore` runs directly via QuickJS's Node WASM loader; `SandboxClient` accepts an injectable `createWorker`.
- `CodexRpcClient` accepts an injectable `createWebSocket` and exports `buildApprovalResponse` as a pure function.
- All 4 controllers accept injected `fetchFn`, `storage`, `runSandbox`, and `createClient` dependencies.
- `attachCodexEndpoints` and `attachDataMiddleware` mount on real ephemeral `node:http` servers to test live CSWSH `403` rejection and symlink containment.

Browse the auto-generated [API Reference](/jupyter-js/api/readme/) for full symbol signatures and TSDoc comments linked back to source on `main`.
