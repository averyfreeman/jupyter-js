# Codex Bindings Conformance, Rolldown Code Splitting & SolidJS DOM Tests (`v0.6.0`) Implementation Plan

> **For agentic workers:** Use `task-runner:run-tasks` to implement this plan task-by-task.

**Goal:** Harden and track `scripts/install-codex-bindings.sh` (ignoring `vendor/`), add typed `src/types/codexProtocol.ts` + conditional local TS/JSON-Schema conformance tests, configure Vite 8 Rolldown chunk splitting + lazy `CodeCell`/`ExportBar`, and add Vitest 5 dual `unit`/`dom` projects with `@solidjs/testing-library` DOM component tests.
**Spec:** `specs/012-bindings-splitting-dom-tests/tasks.md` (GitHub Issues `#56`–`#60`)

## Global Constraints
- Package manager: `pnpm` exclusively. Pin `solid-js@^1.9.21`.
- Track `scripts/install-codex-bindings.sh`, never track `vendor/`.
- All builds/tests/CI must pass both WITH and WITHOUT `vendor/` present.

---

### Task 1: Harden & track `scripts/install-codex-bindings.sh` and git-ignore `vendor/` (Issue #56)

**Blocked by:** None (can start immediately)

**Files:**
- Create: `scripts/install-codex-bindings.sh`
- Modify: `.gitignore`
- Modify: `package.json`

- [ ] **Step 1: Write hardened `scripts/install-codex-bindings.sh` fixing `${VENDOR}` -> `${VERSION}`, adding `set -euo pipefail`, `$1` validation (`ts` | `json-schema`), `--force`, and `vendor/openai/codex/current/{ts,json-schema}` symlink**
- [ ] **Step 2: Add `vendor/` to `.gitignore` and add `codex:bindings` / `codex:bindings:schema` scripts to `package.json`**
- [ ] **Step 3: Execute both `pnpm codex:bindings` and `pnpm codex:bindings:schema` locally to verify generation + symlinks and verify `git status` ignores `vendor/`**
- [ ] **Step 4: Run `pnpm test && pnpm typecheck && pnpm build`**
- [ ] **Step 5: Commit atomically referencing `#56`**

---

### Task 2: Add typed `src/types/codexProtocol.ts` wire subset and local TS/JSON-Schema conformance tests (Issue #57)

**Blocked by:** Task 1

**Files:**
- Create: `src/types/codexProtocol.ts`
- Modify: `src/lib/codexRpc.ts`
- Create: `src/lib/codexProtocolConformance.test.ts`

- [ ] **Step 1: Write `src/types/codexProtocol.ts` with complete TSDoc covering all wire payloads sent/received by `CodexRpcClient`**
- [ ] **Step 2: Type `src/lib/codexRpc.ts` (`buildApprovalResponse`, `initialize`, `thread/start`, `turn/start`) against `src/types/codexProtocol.ts`**
- [ ] **Step 3: Write `src/lib/codexProtocolConformance.test.ts` verifying always-on invariants plus conditional in-memory TypeScript assignability against `vendor/openai/codex/current/ts` and runtime JSON-Schema validation against `vendor/openai/codex/current/json-schema`**
- [ ] **Step 4: Run `pnpm test && pnpm typecheck && pnpm build`**
- [ ] **Step 5: Commit atomically referencing `#57`**

---

### Task 3: Configure Vite 8 Rolldown `codeSplitting` and lazy-load `CodeCell` & `ExportBar` (Issue #58)

**Blocked by:** None (can start immediately)

**Files:**
- Modify: `vite.config.ts`
- Modify: `src/App.tsx`
- Modify: `src/components/ExportBar.tsx`

- [ ] **Step 1: Configure `build.rolldownOptions.output.codeSplitting.groups` (`vendor-echarts`, `vendor-codemirror`, `vendor-solid`) and `chunkSizeWarningLimit: 1200` in `vite.config.ts`**
- [ ] **Step 2: Lazy-load `CodeCell` via SolidJS `lazy()` + `<Suspense>` in `src/App.tsx`**
- [ ] **Step 3: Dynamically import `snapshotFreeze`, `snapshotExporters`, and `visualExporter` on demand in `src/components/ExportBar.tsx`**
- [ ] **Step 4: Run `pnpm test && pnpm typecheck && pnpm build` and verify main entry chunk < 120 kB with zero chunk warnings**
- [ ] **Step 5: Commit atomically referencing `#58`**

---

### Task 4: Add Vitest 5 dual `unit`/`dom` projects and `@solidjs/testing-library` component tests (Issue #59)

**Blocked by:** Task 3

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml`, `vitest.config.ts`
- Create: `src/components/DatasetsPanel.test.tsx`
- Create: `src/components/ParamControls.test.tsx`
- Create: `src/components/EChartCanvas.test.tsx`
- Create: `src/components/ApprovalModal.test.tsx`
- Create: `src/components/ExportBar.test.tsx`

- [ ] **Step 1: Install `@solidjs/testing-library` and `jsdom` as devDependencies and configure Vitest 5 `test.projects` (`unit` Node + `dom` jsdom)**
- [ ] **Step 2: Implement all 5 DOM component test suites covering real SolidJS rendering and user interactions**
- [ ] **Step 3: Run `pnpm test && pnpm typecheck && pnpm build`**
- [ ] **Step 4: Commit atomically referencing `#59`**

---

### Task 5: Sync TSDoc/Starlight docs, bump to `0.6.0`, verify full gate, merge & release `v0.6.0` (Issue #60)

**Blocked by:** Tasks 1, 2, 3, 4

**Files:**
- Modify: `typedoc.json`, `site/astro.config.mjs`, `package.json`, `site/package.json`
- Modify: `README.md`, `PLAN.md`, `docs/blueprints/README.md`, `site/src/content/docs/guides/codex-integration.md`, `site/src/content/docs/guides/getting-started.md`, `specs/012-bindings-splitting-dom-tests/tasks.md`

- [ ] **Step 1: Register `src/types/codexProtocol.ts` in `typedoc.json` and `site/astro.config.mjs`**
- [ ] **Step 2: Update docs and bump `package.json` + `site/package.json` to `0.6.0`**
- [ ] **Step 3: Run full verification (`pnpm test && pnpm typecheck && pnpm build && pnpm docs:check && pnpm build:pages`)**
- [ ] **Step 4: Commit atomically referencing `#60`, merge to `main`, tag `v0.6.0`, push `--tags`, verify Pages CI, and close `#56`–`#60`**
