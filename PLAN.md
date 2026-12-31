# Interactive Computational Notebook (`jupyter-js`) Implementation Plan

> **For agentic workers:** Use `task-runner:run-tasks` to implement this plan task-by-task.

**Goal:** Build a browser-native SolidJS + CodeMirror 6 + Apache ECharts 6 + QuickJS WASM + Codex App-Server v2 interactive computational notebook.
**Spec:** [specs/001-interactive-notebook/spec.md](specs/001-interactive-notebook/spec.md), [docs/adr/0001-quickjs-wasm-worker-sandbox.md](docs/adr/0001-quickjs-wasm-worker-sandbox.md), [docs/adr/0002-codex-app-server-v2-rpc-and-bridge.md](docs/adr/0002-codex-app-server-v2-rpc-and-bridge.md), [docs/adr/0003-client-side-static-snapshot-exports.md](docs/adr/0003-client-side-static-snapshot-exports.md)

## Release History & Follow-Up Task Plans
- **Tasks 1–7 (Completed):** Core notebook scaffold, `@param` parser, QuickJS WASM worker + watchdog, Codex App-Server v2 RPC client + Vite bridge, offline GeoJSON + presets, SolidJS + CodeMirror + ECharts UI (`#1`–`#7`).
- **Tasks 8–12 (Completed):** [specs/002-ocean-sunset-layout/tasks.md](specs/002-ocean-sunset-layout/tasks.md) — Ocean Sunset light/dark themes, X/Y scrolling, collapsible vertical accordions, dynamic `@param` labels, USA GeoJSON, Blank Canvas preset, and Preset 3 interrupt fix (`#8`–`#12`).
- **Tasks 13–17 (`v0.1.0`):** [specs/003-static-snapshot-exports/tasks.md](specs/003-static-snapshot-exports/tasks.md) — Client-side static single-frame snapshot exports (JSON, PNG 2x, WebP, HTML5, SVG, SolidJS, React/Preact, Astro, Next.js), `spec-bbq` docs, `AGENTS.md`, and `v0.1.0` release tag (`#14`–`#18`).
- **`v0.1.1`:** [specs/004-codex-ws-proxy-fix/tasks.md](specs/004-codex-ws-proxy-fix/tasks.md) — Loopback `/__codex_proxy` WS proxy & `CodexRpcClient` handshake error preservation (`#19`–`#21`).
- **`v0.1.2`:** [specs/005-ui-history-timeline/tasks.md](specs/005-ui-history-timeline/tasks.md) — Work History dropdown + Save/Import/Delete, synced timeline Play/Pause, collapsed Export accordion, floating Jump-to-bottom (`#22`–`#26`).
- **`v0.2.0`:** [specs/006-ai-inference-v020/tasks.md](specs/006-ai-inference-v020/tasks.md) — Dynamic `model/list`, per-model reasoning effort selector, Context & Cache toggle, separated Agent Message vs Code Stream, Ask Codex to Fix Error (`#27`–`#31`).
- **`v0.3.0`:** [specs/007-animated-exports-v030/tasks.md](specs/007-animated-exports-v030/tasks.md) — Animated HTML5, Animated WebM Video, and Multi-Period JSON exports auto-defaulted for timeline charts (`#32`–`#35`).
- **`v0.4.0`:** [specs/008-local-datasets-v040/tasks.md](specs/008-local-datasets-v040/tasks.md) — Local Datasets (`data/` + `/__data/*` + CSV/TSV/JSON upload + BEA/BLS parser + ADR 0004) (`#36`–`#40`).
- **`v0.4.1`:** [specs/009-execution-and-dataset-reliability/tasks.md](specs/009-execution-and-dataset-reliability/tasks.md) — Startup `data/` auto-load, ECharts render error boundary & dynamic map refresh, Codex `item/completed` reconciliation & fence hardening, `SandboxClient` guards (`#41`–`#45`).
- **`v0.4.2`:** [specs/010-security-protocol-hardening/tasks.md](specs/010-security-protocol-hardening/tasks.md) — Dev-server Origin/Host trust boundary & `realpath` containment, protocol-accurate approval responses, headless controllers (`src/controllers/`), `__APP_VERSION__`, script escaping, and ADR 0005 (`#46`–`#50`).
- **`v0.5.0`:** [specs/011-docs-site-and-pages/tasks.md](specs/011-docs-site-and-pages/tasks.md) — Core-component blueprint (`docs/blueprints/README.md`), complete TypeScript TSDoc + strict `pnpm docs:check` gate, Astro Starlight + `starlight-typedoc` docs site, static `/app/` live demo, and GitHub Pages publication (`#51`–`#55`).
- **`v0.6.0`:** [specs/012-bindings-splitting-dom-tests/tasks.md](specs/012-bindings-splitting-dom-tests/tasks.md) — Tracked `scripts/install-codex-bindings.sh` (`ts` & `json-schema`, git-ignored `vendor/`), `src/types/codexProtocol.ts` + local TS/JSON-Schema conformance tests, Rolldown vendor chunk splitting + lazy `CodeCell`/`ExportBar`, and Vitest 5 dual `unit`/`dom` `@solidjs/testing-library` suites (`#56`–`#60`).

## Global Constraints
- Package manager: `pnpm` only; keep all project files and caches inside the workspace root.
- Latest stable dependencies: `vite@^8.4.6`, `tailwindcss@^4.3.5`, `@tailwindcss/vite@^4.3.5`, `daisyui@^5.8.3`, `echarts@^6.1.0`, `quickjs-emscripten@^0.32.0`, `@jitl/quickjs-wasmfile-release-sync@^0.32.0`, `sucrase@^3.35.1`, `codemirror@^6.0.2`, `vitest@^5.1.2`. Compatibility pin: `solid-js@^1.9.21` (`v1-latest`) for stable `vite-plugin-solid@^2.11.17`.
- TypeScript strict mode (`"strict": true`), zero main-thread `eval`/`Function` for user/agent code.
- Vocabulary must match [CONTEXT.md](CONTEXT.md).

## Review Focus
- QuickJS WASM handle disposal (`dispose()`) in `finally` blocks so 60fps slider drags never leak WASM memory.
- QuickJS `.wasm` asset loading via `?url` in both `vite dev` and `vite build` without MIME-type or CSP errors.
- Exact `codex-cli 0.180.0` JSON-RPC 2.0 handshake and both v2 (`item/commandExecution/requestApproval`, `item/fileChange/requestApproval`) and legacy (`execCommandApproval`, `applyPatchApproval`) approval handling.
- ECharts instance reuse (never calling `echarts.init` on parameter ticks) and proper `ResizeObserver` / `echarts.connect()` cleanup.

---

### Task 1: Project Scaffold, Vite 8 + SolidJS + Tailwind v4/DaisyUI v5 + Test Harness

**Blocked by:** None (can start immediately)

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `index.html`
- Create: `src/index.css`
- Create: `src/main.tsx`
- Create: `src/App.tsx`
- Test: `src/App.test.ts`

**Interfaces:**
- Consumes: None
- Produces: Working `pnpm` workspace with `pnpm test`, `pnpm typecheck`, `pnpm build`, Vite 8 ES-module worker config (`worker: { format: 'es' }`), `@tailwindcss/vite` + DaisyUI v5 CSS entry, and minimal `App` root component.

- [ ] **Step 1: Write the failing test**
  Create `src/App.test.ts` verifying the root module exports `App` as a function and that `package.json` scripts/config are wired.
- [ ] **Step 2: Run test to verify it fails for the expected reason**
  Run `pnpm test` before `src/App.tsx` exists (after `pnpm install` for `package.json`).
- [ ] **Step 3: Implement minimal code to make the test pass**
  Create `package.json`, `tsconfig.json`, `vite.config.ts` (including `optimizeDeps: { exclude: ['@jitl/quickjs-wasmfile-release-sync'] }` and `worker: { format: 'es' }`), `index.html`, `src/index.css` (`@import "tailwindcss"; @plugin "daisyui";`), `src/main.tsx`, and minimal `src/App.tsx`.
- [ ] **Step 4: Run test to verify it passes**
  Run `pnpm test && pnpm typecheck && pnpm build` and confirm all exit 0.
- [ ] **Step 5: Commit**
  Commit scaffold with `git commit -m "chore: scaffold vite 8 + solidjs + tailwind v4 + daisyui v5 workspace"`.

---

### Task 2: Param Metadata Parser & Agent Code Block Extractor

**Blocked by:** Task 1

**Files:**
- Create: `src/types/params.ts`
- Create: `src/lib/paramParser.ts`
- Test: `src/lib/paramParser.test.ts`

**Interfaces:**
- Consumes: None
- Produces:
  - `export type ParamSpec = NumberParamSpec | BooleanParamSpec | SelectParamSpec`
  - `export type ParamValues = Record<string, number | boolean | string>`
  - `export function parseParamSpecs(code: string): ParamSpec[]`
  - `export function mergeParamValues(specs: ParamSpec[], previous: ParamValues): ParamValues`
  - `export function extractCodeBlock(markdown: string): string | null`

- [ ] **Step 1: Write the failing test**
  Create `src/lib/paramParser.test.ts` covering:
  - `// @param frequency: number = 2 [0.5..10, step=0.5]`
  - `// @param showEnvelope: boolean = true`
  - `// @param metric: select = "energy" ["energy", "throughput", "latency"]`
  - Preserving existing valid values in `mergeParamValues` while clamping out-of-range numbers and resetting invalid select options.
  - Extracting fenced `ts` / `typescript` / `js` code blocks from mixed markdown prose (choosing the block containing `render` when multiple blocks exist).
- [ ] **Step 2: Run test to verify it fails for the expected reason**
  Run `pnpm test src/lib/paramParser.test.ts` and confirm failure.
- [ ] **Step 3: Implement minimal code to make the test pass**
  Implement `src/types/params.ts` and `src/lib/paramParser.ts`.
- [ ] **Step 4: Run test to verify it passes**
  Run `pnpm test src/lib/paramParser.test.ts && pnpm typecheck`.
- [ ] **Step 5: Commit**
  Commit with `git commit -m "feat: add @param metadata parser and agent code extractor"`.

---

### Task 3: QuickJS WASM Sandbox Worker & Main-Thread Watchdog Client

**Blocked by:** Task 1

**Files:**
- Create: `src/types/sandbox.ts`
- Create: `src/lib/sandboxCore.ts`
- Create: `src/workers/sandbox.worker.ts`
- Create: `src/lib/sandboxClient.ts`
- Test: `src/lib/sandbox.test.ts`

**Interfaces:**
- Consumes: `ParamValues` from `src/types/params.ts`
- Produces:
  - `export type ChartPayload = { kind: 'single'; option: Record<string, unknown> } | { kind: 'multi'; charts: Record<string, unknown>[]; connect: boolean }`
  - `export type ExecutionResult = { ok: true; payload: ChartPayload; logs: string[]; stats: { transpileMs: number; evalMs: number; cacheHit: boolean } } | { ok: false; error: string; kind: 'transpile' | 'runtime' | 'interrupt' | 'watchdog_timeout' | 'serialization'; logs: string[]; stats: { transpileMs: number; evalMs: number; cacheHit: boolean } }`
  - `export class QuickJSSandboxCore` (testable directly in Node/Vitest and used inside `sandbox.worker.ts`)
  - `export class SandboxClient` (`run(req): Promise<ExecutionResult>`, `dispose(): void`, 2500 ms watchdog + worker respawn + latest-wins coalescing)

- [ ] **Step 1: Write the failing test**
  Create `src/lib/sandbox.test.ts` testing `QuickJSSandboxCore` and `SandboxClient`:
  - Transpiles and evaluates `export function render(params) { ... }` returning a single `EChartsOption` and `{ charts: [...], connect: true }`.
  - Verifies second run with identical `code` and updated `params` reports `cacheHit: true`.
  - Verifies `typeof window === 'undefined'`, `typeof fetch === 'undefined'`, `typeof document === 'undefined'`, and `typeof localStorage === 'undefined'` inside QuickJS.
  - Verifies `while (true) {}` triggers the interrupt handler (`kind: 'interrupt'`) within budget without crashing subsequent runs.
  - Verifies `SandboxClient` watchdog terminates and respawns a hung mock worker (`kind: 'watchdog_timeout'`).
- [ ] **Step 2: Run test to verify it fails for the expected reason**
  Run `pnpm test src/lib/sandbox.test.ts` and confirm failure.
- [ ] **Step 3: Implement minimal code to make the test pass**
  Implement `src/types/sandbox.ts`, `src/lib/sandboxCore.ts` (Sucrase cache + QuickJS 64 MB memory limit + 1500 ms interrupt + strict handle disposal + pure math helpers), `src/workers/sandbox.worker.ts` (using `@jitl/quickjs-wasmfile-release-sync/wasm?url`), and `src/lib/sandboxClient.ts`.
- [ ] **Step 4: Run test to verify it passes**
  Run `pnpm test src/lib/sandbox.test.ts && pnpm typecheck && pnpm build`.
- [ ] **Step 5: Commit**
  Commit with `git commit -m "feat: implement QuickJS WASM sandbox worker and watchdog client"`.

---

### Task 4: Codex App-Server v2 JSON-RPC 2.0 Client & Vite Stdio Bridge

**Blocked by:** Task 1

**Files:**
- Create: `src/types/codex.ts`
- Create: `src/lib/codexRpc.ts`
- Create: `vite-plugin-codex-bridge.ts`
- Modify: `vite.config.ts`
- Test: `src/lib/codexRpc.test.ts`

**Interfaces:**
- Consumes: None
- Produces:
  - `export type ApprovalDecision = 'accept' | 'acceptForSession' | 'decline' | 'cancel'`
  - `export interface PendingApproval { id: string | number; method: string; title: string; detail: string; rawParams: unknown }`
  - `export class CodexRpcClient` (`connect(url): Promise<void>`, `disconnect(): void`, `sendPrompt(prompt, currentCode?): Promise<void>`, `interruptTurn(): Promise<void>`, `respondApproval(id, decision): void`)
  - `export function codexBridgePlugin(): Plugin` (mounted at `/__codex_bridge` in `vite.config.ts`)

- [ ] **Step 1: Write the failing test**
  Create `src/lib/codexRpc.test.ts` with an injectable mock WebSocket verifying:
  - Handshake order: `initialize` -> `initialized` notification (no `id`) -> `thread/start` (with `developerInstructions` and `sandbox: "read-only"`).
  - `sendPrompt` issues `turn/start` with `input: [{ type: 'text', text, text_elements: [] }]`.
  - Incoming `item/agentMessage/delta` and `item/reasoning/summaryTextDelta` notifications invoke streaming callbacks and `turn/completed` resolves the turn.
  - Incoming v2 (`item/commandExecution/requestApproval`, `item/fileChange/requestApproval`) and legacy (`execCommandApproval`, `applyPatchApproval`) server requests emit `onApprovalRequest`, and `respondApproval(id, 'accept')` sends `{ jsonrpc: '2.0', id, result: { decision: 'accept' } }`.
- [ ] **Step 2: Run test to verify it fails for the expected reason**
  Run `pnpm test src/lib/codexRpc.test.ts` and confirm failure.
- [ ] **Step 3: Implement minimal code to make the test pass**
  Implement `src/types/codex.ts`, `src/lib/codexRpc.ts`, `vite-plugin-codex-bridge.ts`, and register `codexBridgePlugin()` in `vite.config.ts`.
- [ ] **Step 4: Run test to verify it passes**
  Run `pnpm test src/lib/codexRpc.test.ts && pnpm typecheck && pnpm build`.
- [ ] **Step 5: Commit**
  Commit with `git commit -m "feat: add Codex app-server v2 JSON-RPC client and Vite stdio bridge"`.

---

### Task 5: Bundled Offline GeoJSON & 3 Starter Presets

**Blocked by:** Task 2, Task 3

**Files:**
- Create: `src/data/worldRegionsGeoJson.ts`
- Create: `src/presets/index.ts`
- Test: `src/presets/presets.test.ts`

**Interfaces:**
- Consumes: `parseParamSpecs` (`src/lib/paramParser.ts`), `QuickJSSandboxCore` (`src/lib/sandboxCore.ts`)
- Produces:
  - `export const WORLD_REGIONS_MAP_NAME = 'world-regions'`
  - `export const WORLD_REGIONS_GEOJSON: GeoJsonFeatureCollection`
  - `export interface NotebookPreset { id: string; title: string; subtitle: string; code: string }`
  - `export const NOTEBOOK_PRESETS: NotebookPreset[]` (1: Parametric Signal & Pie Distribution, 2: Geospatial Time Series `geo` + `timeline`, 3: Infinite Loop Safety Test)

- [ ] **Step 1: Write the failing test**
  Create `src/presets/presets.test.ts` verifying:
  - All 3 presets exist and parse non-empty `@param` specs via `parseParamSpecs`.
  - Preset 1 executes in `QuickJSSandboxCore` and returns a `multi` payload with 2 linked charts (`connect: true`).
  - Preset 2 executes in `QuickJSSandboxCore` and returns a `single` payload containing `baseOption.timeline`, `baseOption.geo` referencing `'world-regions'`, and multi-timestamp `options`.
  - Preset 3 triggers `kind: 'interrupt'` when `triggerHang: true` and succeeds with a status option when `triggerHang: false`.
- [ ] **Step 2: Run test to verify it fails for the expected reason**
  Run `pnpm test src/presets/presets.test.ts` and confirm failure.
- [ ] **Step 3: Implement minimal code to make the test pass**
  Create `src/data/worldRegionsGeoJson.ts` and `src/presets/index.ts`.
- [ ] **Step 4: Run test to verify it passes**
  Run `pnpm test src/presets/presets.test.ts && pnpm typecheck`.
- [ ] **Step 5: Commit**
  Commit with `git commit -m "feat: add offline GeoJSON map and 3 starter notebook presets"`.

---

### Task 6: Notebook Workspace UI (CodeMirror 6, DaisyUI Param Controls & ECharts Canvas)

**Blocked by:** Task 2, Task 3, Task 5

**Files:**
- Create: `src/components/CodeCell.tsx`
- Create: `src/components/ParamControls.tsx`
- Create: `src/components/EChartCanvas.tsx`
- Modify: `src/App.tsx`
- Test: `src/components/components.test.ts`

**Interfaces:**
- Consumes: `ParamSpec`, `ParamValues`, `parseParamSpecs`, `mergeParamValues`, `SandboxClient`, `ChartPayload`, `NOTEBOOK_PRESETS`, `WORLD_REGIONS_GEOJSON`
- Produces:
  - `CodeCell` (CodeMirror 6 TS editor, `Shift+Enter` execution, Run button, timing badge, console/error panel)
  - `ParamControls` (reactive DaisyUI range sliders, toggles, selects with `requestAnimationFrame` coalescing)
  - `EChartCanvas` (persistent ECharts instances via `onMount`/`createEffect`/`onCleanup`, `ResizeObserver`, `echarts.registerMap`, `echarts.connect()`)
  - Split notebook layout in `src/App.tsx` with preset tabs and live sandbox execution

- [ ] **Step 1: Write the failing test**
  Create `src/components/components.test.ts` verifying component exports and pure helper logic (e.g., chart group/topology diffing so ECharts instances are reused on parameter ticks and only reset when topology changes).
- [ ] **Step 2: Run test to verify it fails for the expected reason**
  Run `pnpm test src/components/components.test.ts` and confirm failure.
- [ ] **Step 3: Implement minimal code to make the test pass**
  Implement `CodeCell.tsx`, `ParamControls.tsx`, `EChartCanvas.tsx`, and wire the responsive split workspace in `src/App.tsx`.
- [ ] **Step 4: Run test to verify it passes**
  Run `pnpm test && pnpm typecheck && pnpm build`.
- [ ] **Step 5: Commit**
  Commit with `git commit -m "feat: build SolidJS notebook workspace with CodeMirror 6, DaisyUI controls, and ECharts"`.

---

### Task 7: Agent Prompt Bar, Thought Drawer, Approval Modal & Final Verification

**Blocked by:** Task 4, Task 6

**Files:**
- Create: `src/components/AgentPromptBar.tsx`
- Create: `src/components/ApprovalModal.tsx`
- Modify: `src/App.tsx`
- Create: `README.md`

**Interfaces:**
- Consumes: `CodexRpcClient`, `PendingApproval`, `ApprovalDecision`, `extractCodeBlock`
- Produces: Complete end-to-end Codex prompt workflow, streaming thought drawer, approval modal for v2 + legacy server requests, and `README.md`.

- [ ] **Step 1: Write the failing test**
  Add end-to-end state/integration test in `src/lib/agentFlow.test.ts` verifying that streamed `item/agentMessage/delta` chunks followed by `turn/completed` extract the TypeScript code block and produce parsed `@param` specs ready for sandbox execution.
- [ ] **Step 2: Run test to verify it fails for the expected reason**
  Run `pnpm test src/lib/agentFlow.test.ts` and confirm failure.
- [ ] **Step 3: Implement minimal code to make the test pass**
  Implement `AgentPromptBar.tsx`, `ApprovalModal.tsx`, wire them into `src/App.tsx`, and write concise `README.md` covering `pnpm dev`, `pnpm build`, and connecting to `codex app-server`.
- [ ] **Step 4: Run full verification**
  Run `pnpm test && pnpm typecheck && pnpm build` and inspect `dist/assets/` to verify the QuickJS `.wasm` asset is emitted cleanly.
- [ ] **Step 5: Commit**
  Commit with `git commit -m "feat: wire Codex prompt bar, approval modal, and README"`.
