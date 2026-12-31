# Blueprint, TSDoc, Astro Starlight Docs & GitHub Pages (`v0.5.0`) Implementation Plan

> **For agentic workers:** Use `task-runner:run-tasks` to implement this plan task-by-task.

**Goal:** Author the core-component blueprint, add complete TSDoc documentation across all confirmed TypeScript public surfaces enforced by TypeDoc validation, build an Astro Starlight + `starlight-typedoc` documentation site with a live offline `/app/` demo, publish to GitHub Pages, set the repository homepage URL, and release `v0.5.0`.
**Spec:** `specs/011-docs-site-and-pages/tasks.md` (GitHub Issues `#51`–`#55`)

## Confirmed Language Profile Override (`spit-roast:confirm-language`)
- **Language / Style:** TypeScript / TSX (`/** ... */` TSDoc with `@param`, `@returns`, `@throws`, `@remarks`)
- **In-scope roots:** `src/types/`, `src/lib/`, `src/controllers/`, `src/workers/sandbox.worker.ts`, `src/components/` (components + `Props`), `src/presets/index.ts` (exports only), `src/data/` (module headers only), `vite-plugin-codex-bridge.ts`.
- **Excluded:** `*.test.ts`, GeoJSON coordinate bodies, preset template strings, `node_modules/`, `dist/`, `.worktrees/`, `.task-runner/`, `.hermes/`, `data/*.csv`, `assets/`.

---

### Task 1: Author core-component blueprint (`docs/blueprints/README.md`) (Issue #51)

**Blocked by:** None (Phase 1 `#50` released in `v0.4.2`)

**Files:**
- Create: `docs/blueprints/README.md`

- [x] **Step 1: Write `docs/blueprints/README.md` covering Purpose, Core Components table, Dependency Direction & Test Seams, Top-5 Documentation Priority, Exclusions, and Handoff**
- [x] **Step 2: Verify `pnpm test && pnpm typecheck && pnpm build`**
- [x] **Step 3: Commit atomically referencing `#51`**

---

### Task 2: Add TSDoc pass 1 — types, sandbox, Codex RPC, parsers, controllers (Issue #52)

**Blocked by:** Task 1

**Files:**
- Modify: `src/types/*.ts`, `src/lib/{sandboxCore,sandboxClient,codexRpc,codexProxy,codexPrefs,paramParser,datasetParser}.ts`, `src/workers/sandbox.worker.ts`, `src/controllers/*.ts`

- [x] **Step 1: Add accurate, evidence-backed TSDoc module headers and export comments across all pass-1 files**
- [x] **Step 2: Verify `pnpm test && pnpm typecheck && pnpm build`**
- [x] **Step 3: Commit atomically referencing `#52`**

---

### Task 3: Add TSDoc pass 2 — components, exporters, presets, plugin + TypeDoc check gate (Issue #53)

**Blocked by:** Task 2

**Files:**
- Modify: `src/components/*.tsx`, `src/lib/{snapshotExporters,snapshotFreeze,visualExporter,historyStore,theme}.ts`, `src/presets/index.ts`, `src/data/*.ts` (headers only), `vite-plugin-codex-bridge.ts`, `package.json`, `typedoc.json`

- [x] **Step 1: Add TSDoc across all pass-2 files**
- [x] **Step 2: Add `typedoc` devDependency, `typedoc.json`, and `pnpm docs:check` enforcing zero undocumented public exports**
- [x] **Step 3: Verify `pnpm docs:check && pnpm test && pnpm typecheck && pnpm build`**
- [x] **Step 4: Commit atomically referencing `#53`**

---

### Task 4: Build Astro Starlight + `starlight-typedoc` docs site & static `/app/` live demo (Issue #54)

**Blocked by:** Task 3

**Files:**
- Create: `pnpm-workspace.yaml`, `site/package.json`, `site/astro.config.mjs`, `site/tsconfig.json`, `site/src/content.config.ts`, `site/src/content/docs/**`
- Modify: `package.json` (`docs:dev`, `docs:build`, `docs:check`, `build:pages`, version `0.5.0`), `.gitignore`

- [x] **Step 1: Configure pnpm workspace with `site/` Astro Starlight + `starlight-typedoc` package targeting `https://averyfreeman.github.io/jupyter-js`**
- [x] **Step 2: Author landing page, guides, architecture/ADR pages, and generated API reference**
- [x] **Step 3: Wire `pnpm build:pages` to build Starlight into `site/dist/` and the offline live app into `site/dist/app/`**
- [x] **Step 4: Verify `pnpm build:pages && pnpm docs:check && pnpm test && pnpm typecheck && pnpm build`**
- [x] **Step 5: Commit atomically referencing `#54`**

---

### Task 5: Publish GitHub Pages workflow, verify live URL, set repo homepage, release `v0.5.0` (Issue #55)

**Blocked by:** Task 4

**Files:**
- Create: `.github/workflows/pages.yml`
- Modify: `README.md`, `PLAN.md`, `specs/011-docs-site-and-pages/tasks.md`

- [x] **Step 1: Add least-privilege `.github/workflows/pages.yml` deploying `site/dist` via GitHub Actions Pages**
- [x] **Step 2: Update `README.md` & `PLAN.md` for `v0.5.0`**
- [x] **Step 3: Run full local verification (`pnpm test && pnpm typecheck && pnpm build && pnpm docs:check && pnpm build:pages`) and commit atomically referencing `#55`**
- [x] **Step 4: Merge to `main`, enable Pages workflow source, tag `v0.5.0`, push `--tags`, verify HTTP 200 on live URL & `/app/`, set `gh repo edit --homepage`, and close `#51`–`#55`**
