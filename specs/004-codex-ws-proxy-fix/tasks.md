# Codex WebSocket Browser Proxy & State Fix (`v0.1.1`)

> **For agentic workers:** Use `task-runner:run-tasks` to implement this plan task-by-task.

**Goal:** Fix browser WebSocket connection to `codex app-server --listen ws://127.0.0.1:4500` by stripping the browser `Origin` header via a localhost-only Vite WS proxy and preserving error state on failed handshakes.

---

### Task 18: Fix CodexRpcClient onerror/onclose state overwrite with regression test

**Blocked by:** None (can start immediately)

**Files:**
- Modify: `src/lib/codexRpc.ts`
- Modify: `src/lib/codexRpc.test.ts`

- [ ] **Step 1:** Add regression test in `src/lib/codexRpc.test.ts` verifying `onerror` followed by `onclose` during handshake keeps `'error'` state.
- [ ] **Step 2:** Fix `CodexRpcClient.connect()` to track `opened` and never overwrite `'error'` with `'disconnected'` on pre-open close.
- [ ] **Step 3:** Verify `pnpm test src/lib/codexRpc.test.ts && pnpm typecheck` and commit.

---

### Task 19: Add localhost-restricted `/__codex_proxy` to Vite dev & preview plugin

**Blocked by:** None (can start immediately)

**Files:**
- Create: `src/lib/codexProxy.ts`
- Create: `src/lib/codexProxy.test.ts`
- Modify: `vite-plugin-codex-bridge.ts`

- [ ] **Step 1:** Write `src/lib/codexProxy.ts` (loopback validation + proxy URL builder) and `src/lib/codexProxy.test.ts`.
- [ ] **Step 2:** Extend `vite-plugin-codex-bridge.ts` with `/__codex_proxy` on both `configureServer` and `configurePreviewServer`.
- [ ] **Step 3:** Verify `pnpm test && pnpm typecheck && pnpm build` and commit.

---

### Task 20: Wire auto-proxy in App.tsx, update ADR 0002 & README, verify live & tag `v0.1.1`

**Blocked by:** Task 18, Task 19

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/AgentPromptBar.tsx`
- Modify: `docs/adr/0002-codex-app-server-v2-rpc-and-bridge.md`
- Modify: `README.md`

- [ ] **Step 1:** Wire `buildCodexConnectionUrl` in `App.tsx` and surface connection errors cleanly in `AgentPromptBar.tsx`.
- [ ] **Step 2:** Update ADR 0002 and `README.md`.
- [ ] **Step 3:** Run `pnpm test && pnpm typecheck && pnpm build` + live `/__codex_proxy` handshake test against `ws://127.0.0.1:4500`, merge to `main`, tag `v0.1.1`, push `--tags`, and close `#19`–`#21`.
