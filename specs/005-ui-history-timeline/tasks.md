# UI Polish, Work History & Time-Series Play (`v0.1.2`)

> **For agentic workers:** Use `task-runner:run-tasks` to implement this plan task-by-task.

**Goal:** Codify the mandatory `/task-runner:to-tickets` + worktree + GitHub issues + `/task-runner:run-tasks` workflow in `AGENTS.md`, add persistent Work History with `Presets` + `History` navbar dropdowns and `.snapshot.json` import, fix `timeline.currentIndex` freezing & array titles, add a Time-Series Play/Pause button, give Export Snapshot its own collapsed-by-default accordion, and add a floating Jump-to-Bottom button in the Agent Stream.

---

### Task 21: Update AGENTS.md mandatory task-runner/worktree workflow & CONTEXT.md glossary

**Blocked by:** None (can start immediately)

**Files:**
- Modify: `AGENTS.md`
- Modify: `CONTEXT.md`

- [ ] **Step 1:** Update `AGENTS.md` and `CONTEXT.md` and commit.

---

### Task 22: Implement Work History localStorage store, active draft persistence & JSON snapshot importer

**Blocked by:** Task 21

**Files:**
- Create: `src/lib/historyStore.ts`
- Test: `src/lib/historyStore.test.ts`

- [ ] **Step 1:** Implement `historyStore.ts` and unit tests in `historyStore.test.ts`.
- [ ] **Step 2:** Verify `pnpm test src/lib/historyStore.test.ts && pnpm typecheck` and commit.

---

### Task 23: Replace navbar preset pills with Presets + History dropdowns, Save/Import/Delete & auto-save

**Blocked by:** Task 22

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1:** Wire `Presets` + `History` dropdowns, Save, Import `.json`, Delete, agent auto-save, and active draft restore in `src/App.tsx`.
- [ ] **Step 2:** Verify `pnpm test && pnpm typecheck` and commit.

---

### Task 24: Fix timeline currentIndex freeze & array title, add Play/Pause button, Export accordion & Jump-to-Bottom

**Blocked by:** Task 23

**Files:**
- Modify: `src/lib/snapshotFreeze.ts`
- Modify: `src/lib/snapshotExporters.test.ts`
- Modify: `src/components/EChartCanvas.tsx`
- Modify: `src/components/AgentPromptBar.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1:** Fix `currentIndex` and array `title: [...]` in `snapshotFreeze.ts` & `EChartCanvas.tsx`, add Play/Pause button, move `ExportBar` into its own collapsed-by-default `AccordionSection`, and add floating `↓ Jump to bottom` button in `AgentPromptBar.tsx`.
- [ ] **Step 2:** Verify `pnpm test && pnpm typecheck && pnpm build` and commit.

---

### Task 25: Update README, verify, merge to main & release `v0.1.2`

**Blocked by:** Task 24

**Files:**
- Modify: `README.md`

- [ ] **Step 1:** Update `README.md`, run `pnpm test && pnpm typecheck && pnpm build`, merge to `main`, remove worktree, tag `v0.1.2`, push `--tags`, and close `#22`–`#26`.
