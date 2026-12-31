---
title: Security Model
description: QuickJS WASM cell isolation, dev-server Origin/Host trust boundary, symlink containment, and safe HTML exports.
---

`jupyter-js` enforces defense in depth across three boundaries:

## 1. QuickJS WASM Web Worker Sandbox (ADR 0001)

- **Zero main-thread `eval` / `Function`:** All user- and agent-authored TypeScript runs inside `sandbox.worker.ts` using `quickjs-emscripten`.
- **No host capabilities:** `window`, `document`, `fetch`, `localStorage`, and Node/system APIs do not exist inside the QuickJS VM.
- **Strict resource caps:** 64 MB heap limit, 512 KB stack limit, 1500 ms QuickJS CPU interrupt handler, and a 2500 ms main-thread watchdog that terminates and respawns any wedged worker.

## 2. Dev-Server Trust Boundary (ADR 0005)

While `pnpm dev` or `pnpm preview` is running locally, `vite-plugin-codex-bridge.ts` enforces `isTrustedLocalRequest()` on every `/__codex_proxy`, `/__codex_bridge`, and `/__data/*` request:

- **Loopback `Host` check:** Rejects non-loopback `Host` headers (`isLoopbackHostHeader()`) to prevent DNS rebinding.
- **Same-origin `Origin` check:** Any browser request carrying a foreign `Origin` (e.g. `https://evil.example`) receives `HTTP 403 Forbidden` and an immediate socket destroy, preventing Cross-Site WebSocket Hijacking (CSWSH).
- **`realpath` containment:** `/__data/list` and `/__data/file` resolve real filesystem paths with `fs.realpath()` and reject any symlink pointing outside `data/` with `HTTP 403`.

## 3. Safe Snapshot Serialization

`snapshotExporters.ts` escapes `<`, `\u2028`, `\u2029`, `</script`, and `<!--` across both inline JSON payloads and provenance comments so exported standalone HTML5 and Astro files cannot suffer `<script>` tag breakouts.
