# Agent Directives (`jupyter-js`)

Project-wide conventions for coding agents working in this repository.

## Core Architecture & Vocabulary
- Canonical domain terminology lives in [CONTEXT.md](CONTEXT.md). Keep all new code, specs, and UI copy aligned with those terms.
- Architecture Decision Records live in [docs/adr/](docs/adr/):
  - [0001-quickjs-wasm-worker-sandbox.md](docs/adr/0001-quickjs-wasm-worker-sandbox.md)
  - [0002-codex-app-server-v2-rpc-and-bridge.md](docs/adr/0002-codex-app-server-v2-rpc-and-bridge.md)
  - [0003-client-side-static-snapshot-exports.md](docs/adr/0003-client-side-static-snapshot-exports.md)
  - [0004-local-datasets-and-mcp-api-boundary.md](docs/adr/0004-local-datasets-and-mcp-api-boundary.md)
  - [0005-dev-server-trust-boundary-and-execution-controllers.md](docs/adr/0005-dev-server-trust-boundary-and-execution-controllers.md)
- Formal feature specifications live in `specs/`.

## Toolchain & Verification Gates
- Use `pnpm` exclusively. Keep all project files and caches within the workspace.
- Pin `solid-js@^1.9.21` while `vite-plugin-solid` targets Solid 1.x; use latest stable versions for all other packages.
- Never execute user/agent cell code via main-thread `eval` or `Function`. All cell evaluation must go through the QuickJS WASM Web Worker.
- Before claiming any task complete, run and confirm zero errors:
  ```bash
  pnpm test && pnpm typecheck && pnpm build
  ```

## Mandatory Task, Worktree, Merge & Semver Release Workflow
All feature work, UI alterations, backend/inference changes, and bug fixes in this repository MUST follow this workflow:
1. **Plan & Ticket (`/task-runner:to-tickets`):** Slice approved work into dependency-ordered vertical-slice tasks in `specs/<NNN>-<slug>/tasks.md` (`### Task N:` blocks) and publish matching GitHub issues (`gh issue create`) in dependency order for a complete public audit trail.
2. **Isolate (Git Worktree):** Create a dedicated git worktree and branch before editing code:
   ```bash
   git worktree add .worktrees/feat-<slug> -b feat/<slug>
   ```
3. **Execute (`/task-runner:run-tasks`):** Initialize and execute the queue task-by-task inside the worktree using `task_queue.py` with TDD verification (`pnpm test && pnpm typecheck && pnpm build`) and atomic commits per task.
4. **Merge & Clean Up:** Once all tasks and verification gates pass, fast-forward merge the feature branch back into `main` and remove the temporary worktree and feature branch.
5. **Release Tagging (Conventional Semver):** Tag releases on `main` using annotated conventional semver (`vMAJOR.MINOR.PATCH` — `PATCH` for bugfixes/small polish, `MINOR` for new features):
   ```bash
   git tag -a vX.Y.Z -m "Release vX.Y.Z: <concise summary>"
   git push origin main --tags
   ```
6. **Close Audit Trail:** Close all corresponding GitHub issues referencing the merged commit and release tag.
