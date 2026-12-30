# ADR 0002: Codex App-Server v2 JSON-RPC 2.0 Client & Vite Stdio Bridge

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

The notebook connects to a local `codex app-server` (`codex-cli 0.180.0`) for prompt-driven visualization code generation. By default, `codex app-server` listens on `stdio://`, though it also supports `--listen ws://127.0.0.1:4500`. Browsers cannot connect to `stdio://` directly, and protocol inspection via `codex app-server generate-ts` showed that `codex-cli 0.180.0` uses v2 method names and shapes that differ from older examples (notably, `fileChangeApproval` does not exist; v2 uses `item/commandExecution/requestApproval` and `item/fileChange/requestApproval`, alongside legacy `execCommandApproval` and `applyPatchApproval`).

## Decision

1. **Typed JSON-RPC 2.0 WebSocket Client (`src/lib/codexRpc.ts`):**
   - Connect directly to a user-configurable WebSocket URL (`ws://127.0.0.1:4500` by default) or fall back to the local Vite dev bridge (`/__codex_bridge`).
   - Implement the verified `codex-cli 0.180.0` handshake: `initialize` (`{ clientInfo, capabilities: null }`) -> `initialized` notification -> `thread/start` (`{ developerInstructions, sandbox: "read-only", ephemeral: true, approvalPolicy: "on-request" }`) -> `turn/start` (`{ threadId, input: [{ type: "text", text, text_elements: [] }] }`).
   - Stream `item/agentMessage/delta` and `item/reasoning/summaryTextDelta` / `item/reasoning/textDelta` notifications into the UI thought drawer until `turn/completed`.
   - Handle both v2 (`item/commandExecution/requestApproval`, `item/fileChange/requestApproval`, `item/permissions/requestApproval`) and legacy (`execCommandApproval`, `applyPatchApproval`) server-initiated approval requests via a DaisyUI approval modal.
2. **Vite Dev & Preview Bridge + Localhost WS Proxy (`vite-plugin-codex-bridge.ts`):**
   - `codex app-server --listen ws://127.0.0.1:4500` enforces Cross-Site WebSocket Hijacking (CSWSH) protection by rejecting any browser WebSocket upgrade containing an `Origin` header with `403 Forbidden`.
   - To let browsers connect seamlessly to a running localhost `codex app-server` in both `pnpm dev` and `pnpm preview`, the plugin mounts a loopback-restricted `/__codex_proxy?target=<wsUrl>` endpoint that validates `127.0.0.1`/`localhost`/`[::1]` targets and opens an upstream Node `ws` connection without forwarding `Origin`.
   - The plugin also exposes `/__codex_bridge`, spawning `codex app-server --stdio` on demand and cleaning up on disconnect or server shutdown.

## Alternatives Considered

- **Direct WebSocket only:** Requires every user to manually start `codex app-server --listen ws://127.0.0.1:4500` in a separate terminal before testing locally.
- **Standalone Node proxy server:** Adds an extra process and startup command; a Vite dev plugin keeps `pnpm dev` single-command.

## Consequences

- **Positive:** Works out-of-the-box in `pnpm dev` via the stdio bridge AND works in `pnpm preview` / production builds against `codex app-server --listen ws://127.0.0.1:4500`. Full compatibility with `codex-cli 0.180.0` approval flows.
- **Negative:** The Vite stdio bridge is dev-server only; production static deployments must point at a running `--listen ws://...` instance.
