# Execution, ECharts & Dataset Reliability (`v0.4.1`) Implementation Plan

> **For agentic workers:** Use `task-runner:run-tasks` to implement this plan task-by-task.

**Goal:** Eliminate silent chart update failures after Codex turns and manual Run clicks by auto-loading local `data/` datasets on startup, catching ECharts render errors with clean `notMerge` semantics, reconciling multi-item Codex streams and code fences, and hardening `SandboxClient` / `executeCell` lifecycles.
**Spec:** `specs/009-execution-and-dataset-reliability/tasks.md` (GitHub Issues `#41`–`#45`)

## Global Constraints
- Package manager: `pnpm` exclusively.
- Pin `solid-js@^1.9.21`; zero main-thread `eval` / `Function`.
- Every task must be TDD-verified (`pnpm test && pnpm typecheck && pnpm build`) with an atomic commit inside `.worktrees/feat-execution-reliability`.

## Review Focus
- `data/` auto-load must never block or crash on static hosts (`/__data/list` unavailable) and must respect user removals via `localStorage`.
- `EChartCanvas` must NEVER swallow `registerMap`/`setOption` exceptions silently, and must use `notMerge: true` on code/dataset/Run changes while preserving `notMerge: false` for 60fps parameter drags.
- `CodexRpcClient` must handle multi-item `commentary` + `final_answer` streams and `item/completed` reconciliation without breaking existing streaming deltas.

---

### Task 1: Auto-load `data/` datasets on startup and detect missing dataset keys (Issue #41)

**Blocked by:** None (can start immediately)

**Files:**
- Modify: `src/lib/datasetParser.ts`
- Modify: `src/App.tsx`
- Modify: `src/components/DatasetsPanel.tsx`
- Test: `src/lib/datasetParser.test.ts`

**Interfaces:**
- Consumes: `DataFileEntry`, `LoadedDataset`, `StorageLike`
- Produces:
  - `AUTO_LOAD_MAX_BYTES` (`5 * 1024 * 1024`), `AUTO_LOAD_MAX_FILES` (`10`)
  - `loadDismissedDataFiles(storage?)`, `saveDismissedDataFiles(names, storage?)`
  - `selectAutoLoadDataFiles(available: DataFileEntry[], dismissed: Set<string>): DataFileEntry[]`
  - `findMissingDatasetKeys(code: string, loadedKeys: Set<string>): string[]`

- [x] **Step 1: Write failing unit tests in `src/lib/datasetParser.test.ts` for `selectAutoLoadDataFiles`, dismissal persistence, and `findMissingDatasetKeys`**
- [x] **Step 2: Run `pnpm test` to confirm new tests fail**
- [x] **Step 3: Implement helpers in `src/lib/datasetParser.ts` and wire startup auto-load + missing-dataset warning in `src/App.tsx` & `src/components/DatasetsPanel.tsx`**
- [x] **Step 4: Run `pnpm test && pnpm typecheck && pnpm build`**
- [x] **Step 5: Commit atomically referencing `#41`**

---

### Task 2: ECharts render error boundary, code-revision `notMerge`, and dynamic map refresh (Issue #42)

**Blocked by:** None (can start immediately)

**Files:**
- Modify: `src/components/EChartCanvas.tsx`
- Modify: `src/lib/codexRpc.ts`
- Modify: `src/App.tsx`
- Test: `src/components/components.test.ts`

**Interfaces:**
- Consumes: `ChartPayload`, `ThemeMode`, `SandboxErrorKind`
- Produces:
  - `isValidGeoJson(input: unknown): boolean`
  - `shouldUseNotMerge(opts: { topologyChanged: boolean; themeChanged: boolean; codeRevisionChanged: boolean }): boolean`
  - `EChartCanvasProps.codeRevision?: number`
  - `EChartCanvasProps.onRenderError?: (message: string | null) => void`
  - Case-insensitive `'USA'` / `'US'` built-in map aliases alongside `'usa'`

- [x] **Step 1: Write failing unit tests in `src/components/components.test.ts` for GeoJSON validation, `shouldUseNotMerge`, unregistered map error reporting, and map re-registration**
- [x] **Step 2: Run `pnpm test` to confirm new tests fail**
- [x] **Step 3: Implement ECharts error boundary, `codeRevision`-driven `notMerge`, dynamic map re-registration, `'USA'`/`'US'` aliases, and clearer `'usa'` 7-region guidance in `NOTEBOOK_DEVELOPER_INSTRUCTIONS`**
- [x] **Step 4: Run `pnpm test && pnpm typecheck && pnpm build`**
- [x] **Step 5: Commit atomically referencing `#42`**

---

### Task 3: Reconcile Codex `item/completed` messages and harden code-fence extraction (Issue #43)

**Blocked by:** None (can start immediately)

**Files:**
- Modify: `src/lib/paramParser.ts`
- Modify: `src/lib/codexRpc.ts`
- Modify: `src/App.tsx`
- Test: `src/lib/paramParser.test.ts`
- Test: `src/lib/codexRpc.test.ts`

**Interfaces:**
- Consumes: `CodexRpcCallbacks`
- Produces:
  - `CodexRpcCallbacks.onAgentMessageCompleted?: (item: { text: string; phase?: string }) => void`
  - `extractCodeBlock()` supporting trailing spaces, info strings, and 3+ backtick fences
  - Non-silent `applyAgentResponse()` and `onTurnCompleted(status)` notices in `src/App.tsx`

- [x] **Step 1: Write failing tests in `src/lib/paramParser.test.ts` and `src/lib/codexRpc.test.ts` for fence edge cases, multi-item `commentary` + `final_answer` separation, and `item/completed` reconciliation**
- [x] **Step 2: Run `pnpm test` to confirm new tests fail**
- [x] **Step 3: Implement parser fixes, `CodexRpcClient` item lifecycle tracking, and visible UI feedback in `src/App.tsx`**
- [x] **Step 4: Run `pnpm test && pnpm typecheck && pnpm build`**
- [x] **Step 5: Commit atomically referencing `#43`**

---

### Task 4: Harden `SandboxClient` `postMessage`/`onerror` and `executeCell` lifecycle (Issue #44)

**Blocked by:** None (can start immediately)

**Files:**
- Modify: `src/lib/sandboxClient.ts`
- Modify: `src/App.tsx`
- Test: `src/lib/sandbox.test.ts`

**Interfaces:**
- Consumes: `SandboxClient`, `WorkerLike`, `ExecutionResult`
- Produces: Safe `postMessage` catch, startup `worker.onerror` recovery, and `try/finally` `executeCell()` lifecycle

- [x] **Step 1: Write failing tests in `src/lib/sandbox.test.ts` for synchronous `postMessage` throw and early `worker.onerror` crash recovery**
- [x] **Step 2: Run `pnpm test` to confirm new tests fail**
- [x] **Step 3: Implement `SandboxClient` hardening and `executeCell()` `try/finally` guard in `src/App.tsx`**
- [x] **Step 4: Run `pnpm test && pnpm typecheck && pnpm build`**
- [x] **Step 5: Commit atomically referencing `#44`**

---

### Task 5: End-to-end regression verification, spec/docs sync, and release prep (Issue #45)

**Blocked by:** Tasks 1, 2, 3, 4

**Files:**
- Modify: `README.md` (if needed to note automatic `data/` startup loading)
- Modify: `specs/009-execution-and-dataset-reliability/tasks.md`
- Test: `src/lib/agentFlow.test.ts`

**Interfaces:**
- Consumes: All modules updated in Tasks 1–4
- Produces: Verified end-to-end regression coverage and clean release candidate for `v0.4.1`

- [x] **Step 1: Add end-to-end regression test in `src/lib/agentFlow.test.ts` covering multi-item Codex BEA response + fence extraction + QuickJS execution with loaded dataset**
- [x] **Step 2: Update `README.md` local dataset note for automatic `data/` loading on startup**
- [x] **Step 3: Run full verification gate (`pnpm test && pnpm typecheck && pnpm build`)**
- [x] **Step 4: Commit atomically referencing `#45`**
