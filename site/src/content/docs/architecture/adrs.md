---
title: Architecture Decisions (ADRs)
description: Summary index of all five Architecture Decision Records governing jupyter-js.
---

All Architecture Decision Records live under [`docs/adr/`](https://github.com/averyfreeman/jupyter-js/tree/main/docs/adr) in the repository.

## ADR 0001 — QuickJS WASM Worker Sandbox
- **Source:** [0001-quickjs-wasm-worker-sandbox.md](https://github.com/averyfreeman/jupyter-js/blob/main/docs/adr/0001-quickjs-wasm-worker-sandbox.md)
- **Decision:** Evaluate all Notebook Cell TypeScript inside an ES-module Web Worker running `quickjs-emscripten` (`@jitl/quickjs-wasmfile-release-sync` loaded via `?url`) with Sucrase transpilation caching, 64 MB memory cap, 1500 ms CPU interrupt handler, and a 2500 ms main-thread watchdog.

## ADR 0002 — Codex App-Server v2 RPC & Vite Bridge
- **Source:** [0002-codex-app-server-v2-rpc-and-bridge.md](https://github.com/averyfreeman/jupyter-js/blob/main/docs/adr/0002-codex-app-server-v2-rpc-and-bridge.md)
- **Decision:** Implement a typed JSON-RPC 2.0 WebSocket client (`initialize` → `initialized` → `thread/start` → `turn/start`) paired with a Vite dev/preview loopback WebSocket proxy (`/__codex_proxy`) and optional stdio bridge (`/__codex_bridge`).

## ADR 0003 — Client-Side Static Snapshot Exports
- **Source:** [0003-client-side-static-snapshot-exports.md](https://github.com/averyfreeman/jupyter-js/blob/main/docs/adr/0003-client-side-static-snapshot-exports.md)
- **Decision:** Generate all single-frame and animated exports (JSON, PNG 2x, WebP, SVG, HTML5, WebM, SolidJS, React, Astro, Next.js) 100% client-side with zero inference server dependency and automatic bundling of referenced GeoJSON maps.

## ADR 0004 — Local Datasets & MCP External API Boundary
- **Source:** [0004-local-datasets-and-mcp-api-boundary.md](https://github.com/averyfreeman/jupyter-js/blob/main/docs/adr/0004-local-datasets-and-mcp-api-boundary.md)
- **Decision:** Serve local files from `data/` via read-only `/__data/*` endpoints alongside browser uploads, parse BEA/BLS CSV/TSV/JSON locally into `datasets.<key>`, and keep external data API credentials at the Codex/MCP layer rather than the browser.

## ADR 0005 — Dev-Server Trust Boundary & Execution Controllers
- **Source:** [0005-dev-server-trust-boundary-and-execution-controllers.md](https://github.com/averyfreeman/jupyter-js/blob/main/docs/adr/0005-dev-server-trust-boundary-and-execution-controllers.md)
- **Decision:** Enforce loopback `Host` + same-origin `Origin` validation (`isTrustedLocalRequest`) on all dev/preview endpoints, require `fs.realpath` containment in `data/`, adapt approval payloads per protocol method, and decompose `App.tsx` into 4 headless unit-tested controllers (`src/controllers/`).
