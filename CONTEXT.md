# Domain Glossary (`jupyter-js`)

Canonical vocabulary for the interactive computational notebook. Keep this file strictly a glossary of domain concepts.

## Notebook Cell
The active unit of executable TypeScript/JavaScript analysis code displayed in CodeMirror 6. A Notebook Cell exports a `render(params, datasets)` function (or evaluates to a Chart Payload) and may declare reactive parameters via `// @param` annotations.

## Param Spec
A typed metadata declaration parsed from a `// @param` comment in a Notebook Cell (`number` range slider, `boolean` toggle, or `select` dropdown) containing its name, type, default value, and optional bounds/options.

## Param Values
The reactive key-value map (`Record<string, number | boolean | string>`) bound to DaisyUI controls and passed into the Sandbox Runtime on every control change.

## Sandbox Runtime
The isolated QuickJS WebAssembly virtual machine running inside a dedicated ES-module Web Worker with strict memory (64 MB) and CPU interrupt (1500 ms) limits, zero DOM/network/storage globals, and a main-thread Watchdog (2500 ms).

## Watchdog
The main-thread supervisor in `sandboxClient.ts` that enforces a hard execution timeout (2500 ms), terminates any wedged Web Worker, and immediately respawns a clean worker without freezing the UI.

## Chart Payload
The JSON-serializable output returned by a Notebook Cell: either a single Apache ECharts `EChartsOption` object or a linked multi-chart descriptor `{ charts: EChartsOption[]; connect?: boolean }` connected via `echarts.connect()`.

## Execution Result
The structured outcome returned by the Sandbox Runtime for a run request: either `{ ok: true, payload, logs, stats }` or `{ ok: false, error, kind, logs, stats }`.

## Codex Thread
A stateful conversation session created on the connected `codex app-server` via `thread/start` with notebook-specific `developerInstructions` and `sandbox: "read-only"`.

## Turn
A single user prompt submission (`turn/start`) within a Codex Thread that streams `item/agentMessage/delta` and reasoning notifications until `turn/completed`.

## Approval Request
A server-initiated JSON-RPC 2.0 request from `codex app-server` asking the user to approve or decline a command execution or file change (v2: `item/commandExecution/requestApproval`, `item/fileChange/requestApproval`, `item/permissions/requestApproval`; legacy: `execCommandApproval`, `applyPatchApproval`).

## Preset
A self-contained, offline-runnable Notebook Cell bundled with the application (including any required local datasets such as GeoJSON) for immediate testing without a live Codex connection.
