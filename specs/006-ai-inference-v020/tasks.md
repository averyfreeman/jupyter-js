# AI Inference Controls, Context Caching & Serialization Resilience (`v0.2.0`)

> **For agentic workers:** Use `task-runner:run-tasks` to implement this plan task-by-task.

**Goal:** Add dynamic `model/list` and per-model `reasoning_level` (`effort`) selectors with `localStorage` memory, `Context Reuse & Cache` toggle (ON by default), `summary: 'concise'`, separated Agent Message vs. Code Stream, Last Prompt reuse + "Ask Codex to Fix" recovery, and exact QuickJS serialization diagnostics.

---

### Task 26: Sandbox serialization diagnostics, option fallback, extractCodeBlock hardening & splitAgentResponse

**Blocked by:** None (can start immediately)

**Files:**
- Modify: `src/lib/sandboxCore.ts`
- Modify: `src/lib/sandbox.test.ts`
- Modify: `src/lib/paramParser.ts`
- Modify: `src/lib/paramParser.test.ts`

- [ ] **Step 1:** Implement exact serialization error diagnostics, `export const option` fallback, hardened `extractCodeBlock`, and `splitAgentResponse` with unit tests.
- [ ] **Step 2:** Verify `pnpm test && pnpm typecheck` and commit.

---

### Task 27: Codex RPC v2 model/list, per-turn model/effort/summary, and Context Reuse & Cache

**Blocked by:** Task 26

**Files:**
- Modify: `src/types/codex.ts`
- Modify: `src/lib/codexRpc.ts`
- Modify: `src/lib/codexRpc.test.ts`

- [ ] **Step 1:** Implement `listModels()`, `model`/`effort`/`summary: 'concise'` on `turn/start`, `reuseContext` skipping unchanged code resends, local response cache, and updated `NOTEBOOK_DEVELOPER_INSTRUCTIONS` with unit tests.
- [ ] **Step 2:** Verify `pnpm test src/lib/codexRpc.test.ts && pnpm typecheck` and commit.

---

### Task 28: Persist last-used Codex model, reasoning effort, and cache toggle in localStorage

**Blocked by:** Task 27

**Files:**
- Create: `src/lib/codexPrefs.ts`
- Test: `src/lib/codexPrefs.test.ts`

- [ ] **Step 1:** Implement `codexPrefs.ts` (`loadCodexPrefs`, `saveCodexPrefs`, `resolveModelAndEffort`) and unit tests.
- [ ] **Step 2:** Verify `pnpm test src/lib/codexPrefs.test.ts && pnpm typecheck` and commit.

---

### Task 29: AgentPromptBar UI for Model/Effort pickers, Cache toggle, Message/Code split, Last Prompt & Ask Codex to Fix

**Blocked by:** Task 26, Task 27, Task 28

**Files:**
- Modify: `src/components/AgentPromptBar.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1:** Add dynamic Model & Reasoning Effort selectors, Context & Cache toggle (ON by default), separated Agent Message vs Code Stream, Last Prompt Reuse, and "Ask Codex to Fix" button.
- [ ] **Step 2:** Verify `pnpm test && pnpm typecheck && pnpm build` and commit.

---

### Task 30: Verify, live model/list check, update docs, merge to main & release `v0.2.0`

**Blocked by:** Task 29

**Files:**
- Modify: `README.md`
- Modify: `specs/001-interactive-notebook/spec.md`

- [ ] **Step 1:** Update docs, verify `pnpm test && pnpm typecheck && pnpm build` + live `model/list` against `ws://127.0.0.1:4500`, merge to `main`, remove worktree, tag `v0.2.0`, push `--tags`, and close `#27`–`#31`.
