# Agent Directives (`jupyter-js`)

Project-wide conventions for coding agents working in this repository.

## Core Architecture & Vocabulary
- Canonical domain terminology lives in [CONTEXT.md](CONTEXT.md). Keep all new code, specs, and UI copy aligned with those terms.
- Architecture Decision Records live in [docs/adr/](docs/adr/):
  - [0001-quickjs-wasm-worker-sandbox.md](docs/adr/0001-quickjs-wasm-worker-sandbox.md)
  - [0002-codex-app-server-v2-rpc-and-bridge.md](docs/adr/0002-codex-app-server-v2-rpc-and-bridge.md)
  - [0003-client-side-static-snapshot-exports.md](docs/adr/0003-client-side-static-snapshot-exports.md)
- Formal feature specifications live in `specs/`.

## Toolchain & Verification Gates
- Use `pnpm` exclusively. Keep all project files and caches within the workspace.
- Pin `solid-js@^1.9.21` while `vite-plugin-solid` targets Solid 1.x; use latest stable versions for all other packages.
- Never execute user/agent cell code via main-thread `eval` or `Function`. All cell evaluation must go through the QuickJS WASM Web Worker.
- Before claiming any task complete, run and confirm zero errors:
  ```bash
  pnpm test && pnpm typecheck && pnpm build
  ```

## Branching, Merge & Conventional Semver Tagging Convention
1. Track feature work via `task-runner:to-tickets` task plans (`specs/<NNN>-<slug>/tasks.md`) and matching GitHub issues in dependency order.
2. Develop multi-task feature releases on an isolated feature branch/worktree (`.worktrees/feat-<slug>`, branch `feat/<slug>`).
3. After all verification gates pass, fast-forward merge the feature branch back into `main` and remove the temporary worktree and feature branch.
4. For releases on `main`, create an **annotated conventional semver tag** (`vMAJOR.MINOR.PATCH`, e.g., `v0.1.0`, `v0.2.0`, `v1.0.0`):
   ```bash
   git tag -a vX.Y.Z -m "Release vX.Y.Z: <concise summary>"
   git push origin main --tags
   ```
5. Close corresponding GitHub issues referencing the merged commit/release.
