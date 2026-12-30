# Local Datasets (`data/`)

Place `.csv`, `.tsv`, `.json`, or `.geojson` files here to make them discoverable in the **Datasets** panel of `jupyter-js` (during `pnpm dev` and `pnpm preview`).

- Loaded files are parsed client-side (automatically handling BEA/BLS preamble headers and footnote footers) and injected into the QuickJS WASM sandbox as `datasets.<key>`.
- Only a compact schema + 3 sample rows are shared with `codex app-server` in prompts so Codex can write fast, accurate `render(params, datasets)` visualizations without hardcoding raw tables.
