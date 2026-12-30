# Animated & Multi-Period Time-Series Exports (`v0.3.0`)

> **For agentic workers:** Use `task-runner:run-tasks` to implement this plan task-by-task.

**Goal:** Default time-series exports to animated / multi-period outputs (`Animated HTML5`, `Animated WebM Video`, `Multi-Period JSON`) when an ECharts `timeline` is detected, preserving all periods and GeoJSON maps.

---

### Task 31: Multi-period timeline snapshot freezer & Animated HTML5 / Multi-Period JSON exporters

**Blocked by:** None (can start immediately)

**Files:**
- Modify: `src/types/export.ts`
- Modify: `src/lib/snapshotFreeze.ts`
- Modify: `src/lib/snapshotExporters.ts`
- Modify: `src/lib/snapshotExporters.test.ts`

- [ ] **Step 1:** Add `preserveTimeline` to `freezeSnapshot`, add `html-animated`, `webm`, `json-timeseries` to `EXPORT_FORMATS`, and add unit tests.
- [ ] **Step 2:** Verify `pnpm test src/lib/snapshotExporters.test.ts && pnpm typecheck` and commit.

---

### Task 32: Timeline frame-stepping capture & WebM video recorder in EChartCanvas and visualExporter

**Blocked by:** Task 31

**Files:**
- Modify: `src/lib/visualExporter.ts`
- Modify: `src/lib/visualExporter.test.ts`
- Modify: `src/components/EChartCanvas.tsx`

- [ ] **Step 1:** Expose `captureTimelineFrames` on `ChartCaptureHandle` and implement `renderFramesToWebmBlob` in `visualExporter.ts`.
- [ ] **Step 2:** Verify `pnpm test && pnpm typecheck` and commit.

---

### Task 33: Default ExportBar to animated time-series formats when timeline is detected

**Blocked by:** Task 31, Task 32

**Files:**
- Modify: `src/components/ExportBar.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1:** Add `Animated / Time Series` format group in `ExportBar.tsx`, defaulting to `html-animated` when `hasTimeline` is true.
- [ ] **Step 2:** Verify `pnpm test && pnpm typecheck && pnpm build` and commit.

---

### Task 34: Update docs, verify, merge to main & release `v0.3.0`

**Blocked by:** Task 33

**Files:**
- Modify: `specs/003-static-snapshot-exports/spec.md`
- Modify: `README.md`

- [ ] **Step 1:** Update docs, verify `pnpm test && pnpm typecheck && pnpm build`, merge to `main`, remove worktree, tag `v0.3.0`, push `--tags`, and close `#32`–`#35`.
