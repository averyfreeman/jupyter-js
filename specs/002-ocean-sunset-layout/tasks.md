# Ocean Sunset Theme & Collapsible Vertical Layout Plan

> **For agentic workers:** Use `task-runner:run-tasks` to implement this plan task-by-task.

**Goal:** Redesign the `jupyter-js` UI with Ocean Sunset light/dark themes, X/Y scrolling, collapsible vertical accordions (Visualization -> CodeMirror -> Prompt -> Codex Setup), resizable editors, dynamic `@param` labels, US/custom GeoJSON support, Blank Canvas preset, and the Preset 3 interrupt fix.
**Spec:** Ocean Sunset palette `["#004777", "#a30000", "#ff7700", "#efd28d", "#00afb5"]`

## Global Constraints
- Keep TypeScript strict mode (`pnpm typecheck` 0 errors) and all Vitest suites passing (`pnpm test`).
- Never clip visualization content with `overflow: hidden`; support X and Y scrolling.

---

### Task 8: Ocean Sunset Light/Dark Themes & Root X/Y Scrollable Styles

**Blocked by:** None (can start immediately)

**Files:**
- Create: `src/lib/theme.ts`
- Modify: `src/index.css`
- Modify: `index.html`
- Test: `src/lib/theme.test.ts`

**Interfaces:**
- Consumes: None
- Produces: `export type ThemeMode = 'dark' | 'light'`, `export const THEME_NAMES`, `export const OCEAN_SUNSET_PALETTE`, `export function getInitialTheme()`, `export function applyTheme(mode: ThemeMode)`

- [ ] **Step 1: Write failing test (`src/lib/theme.test.ts`)**
- [ ] **Step 2: Run test to verify failure**
- [ ] **Step 3: Implement `src/lib/theme.ts`, Ocean Sunset themes + scrollable root in `src/index.css` and `index.html`**
- [ ] **Step 4: Verify `pnpm test src/lib/theme.test.ts && pnpm typecheck && pnpm build`**
- [ ] **Step 5: Commit**

---

### Task 9: Dynamic `@param` Labels, QuickJS Interrupt Fix & Dynamic GeoJSON Map Support

**Blocked by:** None (can start immediately)

**Files:**
- Create: `src/data/usaRegionsGeoJson.ts`
- Modify: `src/types/params.ts`
- Modify: `src/lib/paramParser.ts`
- Modify: `src/lib/paramParser.test.ts`
- Modify: `src/types/sandbox.ts`
- Modify: `src/lib/sandboxCore.ts`
- Modify: `src/lib/sandbox.test.ts`
- Modify: `src/lib/codexRpc.ts`

**Interfaces:**
- Consumes: `ParamSpec`, `ChartPayload`
- Produces: `label: string` on `ParamSpec`, `formatParamLabel(name)`, `maps?: Record<string, GeoJsonFeatureCollection>` on `ChartPayload`, `USA_MAP_NAME = 'usa'`, `USA_GEOJSON`, and safe `runtime.removeInterruptHandler()` before `vm.dump()`.

- [ ] **Step 1: Add failing tests in `paramParser.test.ts` and `sandbox.test.ts`**
- [ ] **Step 2: Run tests to verify failure**
- [ ] **Step 3: Implement label parsing, `removeInterruptHandler()`, dynamic `maps` payload, `usaRegionsGeoJson.ts`, and `codexRpc.ts` instructions**
- [ ] **Step 4: Verify `pnpm test && pnpm typecheck`**
- [ ] **Step 5: Commit**

---

### Task 10: Ocean Sunset Starter Presets, Safe Preset 3 Default & 4th Blank Canvas Preset

**Blocked by:** Task 9

**Files:**
- Modify: `src/presets/index.ts`
- Modify: `src/presets/presets.test.ts`

**Interfaces:**
- Consumes: `parseParamSpecs`, `QuickJSSandboxCore`, `OCEAN_SUNSET_PALETTE`
- Produces: 4 presets (Parametric Signal & Pie, Geospatial Time Series, Infinite Loop Safety with `triggerHang = false` default, and Blank Canvas).

- [ ] **Step 1: Update `src/presets/presets.test.ts` to assert 4 presets, safe Preset 3 default, Ocean Sunset colors, and Blank Canvas**
- [ ] **Step 2: Run test to verify failure**
- [ ] **Step 3: Update `src/presets/index.ts`**
- [ ] **Step 4: Verify `pnpm test src/presets/presets.test.ts && pnpm typecheck`**
- [ ] **Step 5: Commit**

---

### Task 11: Collapsible Accordions, Resizable CodeMirror & Prompt Textarea, Compact Codex Setup

**Blocked by:** Task 8, Task 9

**Files:**
- Create: `src/components/AccordionSection.tsx`
- Modify: `src/components/CodeCell.tsx`
- Modify: `src/components/ParamControls.tsx`
- Modify: `src/components/AgentPromptBar.tsx`
- Modify: `src/components/EChartCanvas.tsx`
- Modify: `src/components/components.test.ts`

**Interfaces:**
- Consumes: `ThemeMode`, `ParamSpec.label`, `ChartPayload.maps`, `USA_GEOJSON`
- Produces: `AccordionSection`, theme-aware resizable `CodeCell` (~8 lines default), resizable 4-row `AgentPromptBar` with nested compact collapsed Codex connection accordion, labeled `ParamControls`, and scrollable theme-aware `EChartCanvas`.

- [ ] **Step 1: Update `src/components/components.test.ts` for `AccordionSection` and dynamic theme/map helpers**
- [ ] **Step 2: Run test to verify failure**
- [ ] **Step 3: Implement `AccordionSection.tsx` and update `CodeCell.tsx`, `ParamControls.tsx`, `AgentPromptBar.tsx`, and `EChartCanvas.tsx`**
- [ ] **Step 4: Verify `pnpm test && pnpm typecheck`**
- [ ] **Step 5: Commit**

---

### Task 12: Vertical Workspace Assembly, Top-Right Theme Switcher & Full Verification

**Blocked by:** Task 10, Task 11

**Files:**
- Modify: `src/App.tsx`
- Modify: `README.md`

**Interfaces:**
- Consumes: `AccordionSection`, `ThemeMode`, `getInitialTheme`, `applyTheme`, all 4 presets, updated components
- Produces: Vertical accordion workspace (Visualization [open] -> CodeMirror [collapsed] -> Prompt [open] -> Codex Setup [nested/collapsed]), top-right light/dark toggle, visible recovery banner in Visualization, and updated `README.md`.

- [ ] **Step 1: Update `src/App.tsx` and `README.md`**
- [ ] **Step 2: Run full verification `pnpm test && pnpm typecheck && pnpm build`**
- [ ] **Step 3: Commit, push, and close GitHub issues #8–#12**
