# Domain Glossary (`jupyter-js`)

Canonical vocabulary for the interactive computational notebook. Keep this file strictly a glossary of domain concepts.

## Notebook Cell
The active unit of executable TypeScript/JavaScript analysis code displayed in CodeMirror 6. A Notebook Cell exports a `render(params, datasets)` function (or evaluates to a Chart Payload) and may declare reactive parameters via `// @param` annotations.

## Param Spec
A typed metadata declaration parsed from a `// @param` comment in a Notebook Cell (`number` range slider, `boolean` toggle, or `select` dropdown) containing its name, human-readable label, type, default value, and optional bounds/options.

## Param Values
The reactive key-value map (`Record<string, number | boolean | string>`) bound to DaisyUI controls and passed into the Sandbox Runtime on every control change.

## Sandbox Runtime
The isolated QuickJS WebAssembly virtual machine running inside a dedicated ES-module Web Worker with strict memory (64 MB) and CPU interrupt (1500 ms) limits, zero DOM/network/storage globals, and a main-thread Watchdog (2500 ms).

## Watchdog
The main-thread supervisor in `sandboxClient.ts` that enforces a hard execution timeout (2500 ms), terminates any wedged Web Worker, and immediately respawns a clean worker without freezing the UI.

## Chart Payload
The JSON-serializable output returned by a Notebook Cell: either a single Apache ECharts `EChartsOption` object or a linked multi-chart descriptor `{ charts: EChartsOption[]; connect?: boolean }`, optionally accompanied by `maps` for dynamic GeoJSON registration.

## Dynamic Map
A GeoJSON `FeatureCollection` registered with Apache ECharts for `geo` visualizations — either built-in offline (`world-regions`, `usa`) or supplied dynamically on a Chart Payload via `maps: { [name]: geoJson }`.

## Execution Result
The structured outcome returned by the Sandbox Runtime for a run request: either `{ ok: true, payload, logs, stats }` or `{ ok: false, error, kind, logs, stats }`.

## Frozen Frame
A single, deterministic snapshot of the active Chart Payload at the current Param Values. For `timeline` visualizations, the Frozen Frame merges `baseOption` with the currently displayed `options[activeIndex]` and removes the `timeline` control.

## Static Snapshot
A self-contained, single-experiment export generated 100% client-side (zero inference server required) from a Frozen Frame, its referenced Dynamic Maps, and optional source provenance (`code`, `params`, `themeMode`) without external parameter sliders.

## Export Target
One of the supported Static Snapshot output formats: standalone display (`png`, `webp`, `svg`, `html`) or framework/data import (`json`, `solid`, `react`, `astro`, `nextjs`).

## Ocean Sunset Theme
The dual light/dark DaisyUI v5 visual theme pair (`ocean-sunset-dark`, `ocean-sunset-light`) built from `#004777`, `#a30000`, `#ff7700`, `#efd28d`, and `#00afb5`, paired with earthy forest green (`#588157` / `#344e41`) interactive controls.

## Codex Thread
A stateful conversation session created on the connected `codex app-server` via `thread/start` with notebook-specific `developerInstructions` and `sandbox: "read-only"`.

## Turn
A single user prompt submission (`turn/start`) within a Codex Thread that streams `item/agentMessage/delta` and reasoning notifications until `turn/completed`.

## Approval Request
A server-initiated JSON-RPC 2.0 request from `codex app-server` asking the user to approve or decline a command execution or file change (v2: `item/commandExecution/requestApproval`, `item/fileChange/requestApproval`, `item/permissions/requestApproval`; legacy: `execCommandApproval`, `applyPatchApproval`).

## Preset
A self-contained, offline-runnable Notebook Cell bundled with the application (including any required local datasets such as GeoJSON, or an empty Blank Canvas) for immediate testing without a live Codex connection.

## Work History
The browser-persisted (`localStorage`) collection of Saved Experiments (auto-saved on Codex completion, manually bookmarked, or imported from a `.snapshot.json` file) accessible from the top-bar History selector.

## Saved Experiment
A timestamped Work History record storing `{ id, title, savedAt, code, params, source }` so users can restore prior visualizations and datasets without re-running AI inference prompts.

## Local Dataset
A parsed tabular or JSON dataset loaded from the `data/` directory (via `/__data`) or browser upload into the Sandbox Runtime's frozen `datasets.<key>` map, with a compact schema summary (key, columns, row count, 3 sample rows) shared with Codex prompts.

## Trusted Local Request
An HTTP or WebSocket upgrade request verified by `isTrustedLocalRequest()` to target a loopback `Host` (`localhost`, `127.0.0.1`, `[::1]`) with either a matching same-origin `Origin` header or no `Origin` header (local non-browser client), defending `/__codex_proxy`, `/__codex_bridge`, and `/__data/*` against CSWSH and DNS rebinding.

## Render Key
A canonical identity string derived from cell source code, loaded dataset signatures (`key:rowCount:columns`), and explicit reset nonces (`computeRenderKey()`). `EChartCanvas` passes `notMerge: true` whenever the Render Key changes and reserves `notMerge: false` strictly for same-code 60fps parameter updates.

## Run Generation
A monotonically increasing integer token allocated per `executionController.execute()` call and re-checked after each asynchronous boundary (`ensureDatasetsForCode`, `sandbox.run`) so superseded executions never overwrite newer results or clear `running` prematurely.
