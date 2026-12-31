# ADR 0005: Dev-Server Trust Boundary & Execution Controllers

- **Status:** Accepted
- **Date:** 2026-12-30

## Context
Two systemic vulnerabilities and architectural seams surfaced during a fresh audit of `v0.4.1`:
1. **Cross-Site WebSocket Hijacking (CSWSH) & Symlink Escape:** `vite-plugin-codex-bridge.ts` proxied `/__codex_proxy` (stripping the browser's `Origin` header) and spawned `codex app-server --stdio` on `/__codex_bridge` without validating `Host` or `Origin` on WebSocket upgrades, allowing any third-party browser tab to drive the local Codex app-server while `pnpm dev` was running. Separately, `/__data/file` validated `path.resolve` without resolving symlinks via `fs.realpath`.
2. **Monolithic UI Orchestration & Execution Races:** `src/App.tsx` exceeded 1,000 lines and mixed async dataset auto-fetching, sandbox execution, Codex session state, and history persistence. Slow dataset fetches could race newer sandbox runs, removing a `data/` dataset could be silently undone on the next run, and manual `codeRevision` counters risked stale `notMerge: false` renders after code edits + slider drags.

## Decision
1. **Trusted Local Request Guard:** Introduce `isLoopbackHostHeader()` and `isTrustedLocalRequest()` in `src/lib/codexProxy.ts` and enforce them at the entry point of both the WebSocket `upgrade` handler (`/__codex_proxy`, `/__codex_bridge` -> HTTP `403` + socket destroy) and the `/__data/*` HTTP middleware. Require `fs.realpath` containment inside `data/` for both `/__data/list` and `/__data/file`.
2. **Protocol-Adapted Approval Replies:** Add `buildApprovalResponse(approval, decision)` in `src/lib/codexRpc.ts` so v2 `commandExecution`/`fileChange`, v2 `item/permissions/requestApproval` (`{ permissions, scope }`), and legacy `execCommandApproval`/`applyPatchApproval` (`ReviewDecision`) all emit protocol-accurate JSON-RPC replies.
3. **Headless Reactive Controllers (`src/controllers/`):** Extract `createExecutionController`, `createDatasetsController`, `createHistoryController`, and `createCodexSession` with injectable dependencies and unit tests:
   - **Run Generation Token:** Every `execution.execute()` increments a monotonic generation token checked after every `await` so stale runs never overwrite state or clear `running` prematurely.
   - **Render Key:** Replace manual `codeRevision` counters with `computeRenderKey(code, datasets, resetNonce)`, guaranteeing `notMerge: true` on any code edit, dataset change, or explicit Run while preserving `notMerge: false` for same-code 60fps slider drags.
   - **Dismissal-Aware Dataset Loading:** `datasetsController.ensureDatasetsForCode()` honors persisted `localStorage` dismissals and `AUTO_LOAD_MAX_BYTES`; users can consciously reload dismissed files via an inline **Load** button.

## Consequences
- **Positive:** Eliminates CSWSH on local dev/preview servers, prevents `data/` symlink escapes, makes all core orchestration unit-testable without a DOM, and cuts `src/App.tsx` in half (~488 lines).
- **Trade-off:** Non-loopback LAN access to Vite dev endpoints is intentionally rejected (`403`) by default; remote usage should tunnel over SSH port-forwarding to `localhost`.
