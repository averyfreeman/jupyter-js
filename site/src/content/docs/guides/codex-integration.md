---
title: Connecting Codex App-Server
description: Configure bidirectional JSON-RPC 2.0 WebSocket or Vite stdio bridge connections to codex app-server.
---

Expand the compact **Codex App-Server Connection** accordion at the bottom of the **Agent Prompt** panel to connect `jupyter-js` to a local `codex app-server`.

## Option A: Localhost WebSocket (`pnpm dev` & `pnpm preview`)

Start `codex app-server` in a separate terminal:

```bash
codex app-server --listen ws://127.0.0.1:4500
```

Leave **Vite Stdio Bridge** unchecked, confirm `ws://127.0.0.1:4500`, and click **Connect**.

Loopback WebSocket URLs automatically route through `/__codex_proxy?target=...`, which validates same-origin loopback access (`isTrustedLocalRequest()`) and strips the browser `Origin` header upstream so `codex app-server` does not reject browser connections with `403 Forbidden`.

## Option B: Built-in Vite Stdio Bridge (`pnpm dev` only)

Toggle **Vite Stdio Bridge** on and click **Connect**. The Vite plugin exposes `/__codex_bridge`, spawns `codex app-server --stdio`, and bridges newline-delimited JSON-RPC 2.0 frames over the WebSocket.

## Inference Controls & Stream Behavior

- **Dynamic Model & Reasoning Selectors:** After handshake (`initialize` → `initialized` → `thread/start`), `jupyter-js` queries `model/list`, populates available models and per-model `supportedReasoningEfforts`, and persists your last choice in `localStorage`.
- **Context & Cache (ON by default):** Skips resending unchanged cell code on follow-up turns within the same thread and memoizes identical prompt + code + dataset turns locally.
- **Separated Agent Message & Code Stream:** Reconciles multi-item `commentary` + `final_answer` streams (`item/started`, `item/agentMessage/delta`, `item/completed`), displaying conversational prose above the scrollable code stream with a floating **↓ Jump to bottom** button.
- **Approval Modal:** Server-initiated approvals (`item/commandExecution/requestApproval`, `item/fileChange/requestApproval`, `item/permissions/requestApproval`, and legacy `execCommandApproval` / `applyPatchApproval`) pause for explicit user review and respond with protocol-exact payloads via `buildApprovalResponse()`.

## Verifying Local Codex Protocol Bindings

If you upgrade your local `codex` CLI and want to verify that `jupyter-js`'s wire types (`src/types/codexProtocol.ts`) and approval replies still conform to your installed version:

```bash
pnpm codex:bindings         # Generates TS bindings into git-ignored vendor/openai/codex/<ver>/bindings/ts
pnpm codex:bindings:schema  # Generates JSON schemas into git-ignored vendor/openai/codex/<ver>/bindings/json-schema
pnpm test                   # Automatically runs TS assignability & JSON-Schema conformance checks when vendor/ is present
```

Generated `vendor/` files are git-ignored so CI and contributors without `codex` installed continue to build and test cleanly.
