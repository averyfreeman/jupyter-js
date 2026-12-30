# Static Snapshot Exports (1–8) & `v0.1.0` Release Plan

> **For agentic workers:** Use `task-runner:run-tasks` to implement this plan task-by-task.

**Goal:** Add 100% client-side, single-frame static snapshot exports (JSON, PNG 2x, WebP, Standalone HTML5, SVG, SolidJS, React/Preact, Astro, Next.js), update all `spec-bbq` docs and agent directives, merge to `main`, and tag `v0.1.0`.
**Spec:** [specs/003-static-snapshot-exports/spec.md](spec.md), [docs/adr/0003-client-side-static-snapshot-exports.md](../../docs/adr/0003-client-side-static-snapshot-exports.md)

---

### Task 13: Spec-BBQ Docs, ADR 0003, Glossary & AGENTS.md Release Convention

**Blocked by:** None (can start immediately)

**Files:**
- Modify: `CONTEXT.md`
- Create: `docs/adr/0003-client-side-static-snapshot-exports.md`
- Create: `specs/003-static-snapshot-exports/spec.md`
- Create: `AGENTS.md`
- Modify: `PLAN.md`

- [ ] **Step 1:** Update `CONTEXT.md`, author ADR 0003, author `specs/003-static-snapshot-exports/spec.md`, create `AGENTS.md` with permanent merge + conventional semver tagging convention, and update `PLAN.md`.
- [ ] **Step 2:** Commit.

---

### Task 14: Single-Frame Freezer & Code/Data Snapshot Exporters (JSON, HTML5, Solid, React/Preact, Astro, Next.js)

**Blocked by:** Task 13

**Files:**
- Create: `src/types/export.ts`
- Create: `src/lib/snapshotFreeze.ts`
- Create: `src/lib/snapshotExporters.ts`
- Test: `src/lib/snapshotExporters.test.ts`

- [ ] **Step 1:** Write failing unit tests in `src/lib/snapshotExporters.test.ts`
- [ ] **Step 2:** Implement `src/types/export.ts`, `src/lib/snapshotFreeze.ts`, and `src/lib/snapshotExporters.ts`
- [ ] **Step 3:** Verify `pnpm test src/lib/snapshotExporters.test.ts && pnpm typecheck`
- [ ] **Step 4:** Commit.

---

### Task 15: Visual Canvas/Vector Exporters (PNG 2x, WebP, SVG) & EChartCanvas Capture Handle

**Blocked by:** Task 14

**Files:**
- Create: `src/lib/visualExporter.ts`
- Modify: `src/components/EChartCanvas.tsx`
- Test: `src/lib/visualExporter.test.ts`

- [ ] **Step 1:** Write failing unit tests in `src/lib/visualExporter.test.ts`
- [ ] **Step 2:** Implement `src/lib/visualExporter.ts` and expose `onCaptureReady` handle on `EChartCanvas.tsx`
- [ ] **Step 3:** Verify `pnpm test && pnpm typecheck`
- [ ] **Step 4:** Commit.

---

### Task 16: Export Snapshot Dropdown Bar & App Integration

**Blocked by:** Task 14, Task 15

**Files:**
- Create: `src/components/ExportBar.tsx`
- Modify: `src/App.tsx`
- Modify: `src/components/components.test.ts`

- [ ] **Step 1:** Add `ExportBar` test to `src/components/components.test.ts`
- [ ] **Step 2:** Implement `src/components/ExportBar.tsx` and wire into `src/App.tsx` underneath `ParamControls`
- [ ] **Step 3:** Verify `pnpm test && pnpm typecheck && pnpm build`
- [ ] **Step 4:** Commit.

---

### Task 17: Public Docs (README.md), Full Verification, Merge to main & v0.1.0 Release Tag

**Blocked by:** Task 16

**Files:**
- Modify: `README.md`
- Modify: `specs/001-interactive-notebook/spec.md`

- [ ] **Step 1:** Update `README.md` and `specs/001-interactive-notebook/spec.md`
- [ ] **Step 2:** Verify `pnpm test && pnpm typecheck && pnpm build`
- [ ] **Step 3:** Merge `feat/static-snapshot-exports` to `main`, clean up worktree, tag annotated `v0.1.0`, push `main --tags`, and close GitHub issues `#14`–`#18`.
