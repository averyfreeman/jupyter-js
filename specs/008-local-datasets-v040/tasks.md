# Local Datasets & CSV/JSON Ingestion (`v0.4.0`)

> **For agentic workers:** Use `task-runner:run-tasks` to implement this plan task-by-task.

**Goal:** Enable loading local `.csv`, `.tsv`, `.json`, and `.geojson` datasets (via `data/` auto-discovery or browser upload) into `datasets` inside QuickJS WASM and inject compact schema summaries into Codex prompts.

---

### Task 35: Implement BEA/BLS-aware CSV/TSV/JSON dataset parser and Codex schema formatter

**Blocked by:** None (can start immediately)

**Files:**
- Create: `src/types/dataset.ts`
- Create: `src/lib/datasetParser.ts`
- Test: `src/lib/datasetParser.test.ts`

- [ ] **Step 1:** Implement `datasetParser.ts` and unit tests in `datasetParser.test.ts` (including BEA preamble + footnote fixture).
- [ ] **Step 2:** Verify `pnpm test src/lib/datasetParser.test.ts && pnpm typecheck` and commit.

---

### Task 36: Add read-only path-safe `/__data` endpoints to Vite plugin and initialize `data/` folder

**Blocked by:** None (can start immediately)

**Files:**
- Create: `data/README.md`
- Modify: `vite-plugin-codex-bridge.ts`
- Modify: `src/lib/codexProxy.ts`
- Modify: `src/lib/codexProxy.test.ts`

- [ ] **Step 1:** Add `isSafeDataFilename()` + `/__data/list` & `/__data/file?name=...` to Vite dev & preview servers with unit tests.
- [ ] **Step 2:** Verify `pnpm test && pnpm typecheck && pnpm build` and commit.

---

### Task 37: Build collapsible DatasetsPanel UI with file upload, `data/` discovery, and preview

**Blocked by:** Task 35, Task 36

**Files:**
- Create: `src/components/DatasetsPanel.tsx`
- Modify: `src/components/components.test.ts`

- [ ] **Step 1:** Build `DatasetsPanel.tsx` and export test in `components.test.ts`.
- [ ] **Step 2:** Verify `pnpm test && pnpm typecheck` and commit.

---

### Task 38: Wire loaded datasets into QuickJS sandbox execution and Codex prompt context

**Blocked by:** Task 35, Task 37

**Files:**
- Modify: `src/types/codex.ts`
- Modify: `src/lib/codexRpc.ts`
- Modify: `src/App.tsx`

- [ ] **Step 1:** Pass `datasets` into `sandbox.run()` and compact `datasetsContext` into Codex prompts; update `NOTEBOOK_DEVELOPER_INSTRUCTIONS`.
- [ ] **Step 2:** Verify `pnpm test && pnpm typecheck && pnpm build` and commit.

---

### Task 39: Add ADR 0004, update CONTEXT/README/AGENTS, move BEA CSV to `data/`, verify & release `v0.4.0`

**Blocked by:** Task 38

**Files:**
- Create: `docs/adr/0004-local-datasets-and-mcp-api-boundary.md`
- Modify: `CONTEXT.md`
- Modify: `AGENTS.md`
- Modify: `README.md`

- [ ] **Step 1:** Write ADR 0004, update docs, verify `pnpm test && pnpm typecheck && pnpm build`, merge to `main`, move BEA CSV into `data/`, tag `v0.4.0`, push `--tags`, and close `#36`–`#40`.
