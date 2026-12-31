# Security, Protocol & Controller Hardening (`v0.4.2`) Implementation Plan

> **For agentic workers:** Use `task-runner:run-tasks` to implement this plan task-by-task.

**Goal:** Eliminate dev-server CSWSH/symlink vulnerabilities, fix Codex approval protocol mismatches, extract unit-tested controllers out of `App.tsx` to eliminate dataset/run races, unify `__APP_VERSION__`, harden inline script escaping, and ship `v0.4.2`.
**Spec:** `specs/010-security-protocol-hardening/tasks.md` (GitHub Issues `#46`–`#50`)

## Global Constraints
- Package manager: `pnpm` exclusively. Pin `solid-js@^1.9.21`.
- Zero main-thread `eval` / `Function`.
- Every task must be TDD-verified (`pnpm test && pnpm typecheck && pnpm build`) with an atomic commit inside `.worktrees/feat-hardening`.

---

### Task 1: Dev-server Origin/Host trust boundary and `realpath` `data/` containment (Issue #46)

**Blocked by:** None (can start immediately)

**Files:**
- Modify: `src/lib/codexProxy.ts`
- Modify: `vite-plugin-codex-bridge.ts`
- Create: `vite-plugin-codex-bridge.test.ts`

**Interfaces:**
- Produces: `isLoopbackHostHeader(host)`, `isTrustedLocalRequest(headers)`, exported `attachCodexEndpoints`, `attachDataMiddleware`

- [ ] **Step 1: Write failing tests in `vite-plugin-codex-bridge.test.ts` for foreign-Origin 403 rejection, same-origin acceptance, non-loopback Host rejection, and `data/` symlink escape 403**
- [ ] **Step 2: Run `pnpm test` to verify failures**
- [ ] **Step 3: Implement `isTrustedLocalRequest` and `fs.realpath` containment in `src/lib/codexProxy.ts` & `vite-plugin-codex-bridge.ts`**
- [ ] **Step 4: Run `pnpm test && pnpm typecheck && pnpm build`**
- [ ] **Step 5: Commit atomically referencing `#46`**

---

### Task 2: Protocol-correct Codex approval responses for v2, permissions, and legacy methods (Issue #47)

**Blocked by:** None (can start immediately)

**Files:**
- Modify: `src/lib/codexRpc.ts`
- Modify: `src/App.tsx`
- Test: `src/lib/codexRpc.test.ts`

**Interfaces:**
- Produces: `buildApprovalResponse(approval: PendingApproval, decision: ApprovalDecision): Record<string, unknown>`, `CodexRpcClient.respondApproval(approvalOrId, decision)`

- [ ] **Step 1: Write failing unit tests in `src/lib/codexRpc.test.ts` covering all 5 approval methods (`commandExecution`, `fileChange`, `permissions`, `execCommandApproval`, `applyPatchApproval`)**
- [ ] **Step 2: Run `pnpm test` to verify failures**
- [ ] **Step 3: Implement `buildApprovalResponse` and wire `App.tsx`**
- [ ] **Step 4: Run `pnpm test && pnpm typecheck && pnpm build`**
- [ ] **Step 5: Commit atomically referencing `#47`**

---

### Task 3: Extract `executionController` with run generation token, `renderKey`, and dismissal-aware auto-fetch (Issue #48)

**Blocked by:** None (can start immediately)

**Files:**
- Create: `src/controllers/executionController.ts`
- Create: `src/controllers/executionController.test.ts`
- Modify: `src/components/EChartCanvas.tsx`
- Modify: `src/components/components.test.ts`
- Modify: `src/App.tsx`

**Interfaces:**
- Produces: `computeRenderKey(code, datasets)`, `createExecutionController(deps)`, `EChartCanvasProps.renderKey?: string`

- [ ] **Step 1: Write failing unit tests in `src/controllers/executionController.test.ts` covering B3 (dismissed dataset stays removed), B4 (out-of-order async run generation race & `running` state), and B5 (`renderKey` triggers `notMerge: true` on code edit + slider drag)**
- [ ] **Step 2: Run `pnpm test` to verify failures**
- [ ] **Step 3: Implement `executionController`, update `EChartCanvas` to use `renderKey`, and add manual **Load** button in missing-dataset banner**
- [ ] **Step 4: Run `pnpm test && pnpm typecheck && pnpm build`**
- [ ] **Step 5: Commit atomically referencing `#48`**

---

### Task 4: Extract datasets, Codex session, and history controllers + post-refactor bug audit (Issue #49)

**Blocked by:** Tasks 2, 3

**Files:**
- Create: `src/controllers/datasetsController.ts`
- Create: `src/controllers/datasetsController.test.ts`
- Create: `src/controllers/codexSession.ts`
- Create: `src/controllers/codexSession.test.ts`
- Create: `src/controllers/historyController.ts`
- Create: `src/controllers/historyController.test.ts`
- Modify: `src/App.tsx`

**Interfaces:**
- Produces: `createDatasetsController`, `createCodexSession`, `createHistoryController`, streamlined `src/App.tsx`

- [ ] **Step 1: Write failing unit tests for `datasetsController`, `codexSession`, and `historyController`**
- [ ] **Step 2: Implement controllers and rewire `src/App.tsx`**
- [ ] **Step 3: Perform post-refactor bug audit across all 4 controllers and `App.tsx`, fixing any defects found**
- [ ] **Step 4: Run `pnpm test && pnpm typecheck && pnpm build`**
- [ ] **Step 5: Commit atomically referencing `#49`**

---

### Task 5: Unify `__APP_VERSION__`, harden script escaping, sync docs & ADR 0005, release `v0.4.2` (Issue #50)

**Blocked by:** Tasks 1, 2, 3, 4

**Files:**
- Modify: `package.json` (`0.4.2`)
- Modify: `vite.config.ts`, `vitest.config.ts`
- Create: `src/vite-env.d.ts`
- Modify: `src/lib/codexRpc.ts`, `src/lib/snapshotExporters.ts`, `src/lib/snapshotExporters.test.ts`
- Modify: `PLAN.md`, `README.md`, `CONTEXT.md`
- Create: `docs/adr/0005-dev-server-trust-boundary-and-execution-controllers.md`

- [ ] **Step 1: Write failing tests for script-escaping (`<!--`, `\u2028`, `\u2029`) and `__APP_VERSION__`**
- [ ] **Step 2: Implement `__APP_VERSION__` define, script-escaping hardening, ADR 0005, and doc sync**
- [ ] **Step 3: Run `pnpm test && pnpm typecheck && pnpm build`**
- [ ] **Step 4: Commit atomically referencing `#50`**
