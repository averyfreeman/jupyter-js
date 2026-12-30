# ADR 0001: QuickJS WebAssembly Sandbox in a Dedicated Web Worker

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

`jupyter-js` executes user-authored and LLM-generated TypeScript/JavaScript code inside the browser to compute datasets and Apache ECharts configurations in real time (targeting 60fps parametric slider updates). Running untrusted or agent-generated code via `eval()` / `new Function()` on the main thread exposes `window`, `document`, `fetch`, `localStorage`, and credentials, and allows synchronous infinite loops to freeze the browser tab.

## Decision

Execute all cell code through a two-stage pipeline inside a dedicated ES-module Web Worker (`src/workers/sandbox.worker.ts`):

1. **TypeScript Transpilation (`sucrase`):** Strip TypeScript syntax and convert ESM `export` statements to CommonJS inside the worker. Cache transpiled JS by raw `code` string so dragging DaisyUI parameter sliders skips transpilation completely.
2. **WASM Isolation (`quickjs-emscripten` + `@jitl/quickjs-wasmfile-release-sync`):**
   - Load the QuickJS WASM module once per worker using `newVariant(RELEASE_SYNC, { wasmLocation: wasmUrl })` with Vite `?url` asset resolution so both dev and production builds load without CSP or MIME-type errors.
   - Enforce a 64 MB memory limit (`runtime.setMemoryLimit(64 * 1024 * 1024)`), 512 KB stack limit, and a 1500 ms CPU interrupt handler (`runtime.setInterruptHandler`).
   - Inject only pure read-only globals (`params`, `datasets`, captured `console.log`, and pure math helpers). Expose zero browser, network, or storage APIs.
   - Dispose all QuickJS handles deterministically in `finally` blocks to prevent WASM heap growth across 60fps slider drags.
3. **Main-Thread Watchdog (`src/lib/sandboxClient.ts`):** Maintain a 2500 ms hard timeout per execution request. If a worker fails to respond, terminate and immediately respawn it so the UI remains responsive.

## Alternatives Considered

- **Sandboxed `<iframe>` (`sandbox="allow-scripts"`):** Still runs native V8 JS with potential browser API surface, higher message-passing overhead, and harder deterministic memory/CPU step capping.
- **`esbuild-wasm` for transpilation:** Much larger WASM payload (~10 MB) than `sucrase` (~100 KB pure JS) when we only need fast TS-to-JS stripping without bundling.
- **Custom Rust WASI sandbox crate:** Adds a Rust/Cargo toolchain dependency and slows iteration compared to the battle-tested `quickjs-emscripten` JS engine.

## Consequences

- **Positive:** Zero main-thread `eval`, deterministic memory and CPU caps, clean infinite-loop recovery, and sub-millisecond cached slider ticks.
- **Negative:** Cell code is restricted to ES2020/QuickJS pure computation (no async `fetch`, DOM access, or dynamic npm imports inside the cell).
