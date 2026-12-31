---
title: Local Datasets
description: Auto-loading CSV, TSV, and JSON files from data/ or uploading directly in the browser.
---

`jupyter-js` supports local tabular and JSON datasets without bundling large raw tables into your Notebook Cell code (see [ADR 0004](/jupyter-js/architecture/adrs/)).

## Automatic `data/` Discovery (Local Dev & Preview)

1. Drop `.csv`, `.tsv`, `.json`, or `.geojson` files into the repository's `data/` directory.
2. When `pnpm dev` or `pnpm preview` runs, `vite-plugin-codex-bridge.ts` serves read-only `GET /__data/list` and `GET /__data/file?name=...` endpoints (strictly protected by same-origin loopback checks and `fs.realpath` containment).
3. On page load, `datasetsController` automatically loads up to **10 files** up to **5 MB** each into QuickJS (`datasets.<key>`) unless you previously clicked **Remove** (removal preferences persist in `localStorage`).

## Browser Upload (Works Offline & on Static Hosts)

Expand **Local Datasets** and click **+ Upload CSV / TSV / JSON** to parse any file locally in browser memory — no server needed.

## BEA / BLS-Aware Parsing

`parseDelimitedDataset()` automatically handles real-world government statistical exports (such as Bureau of Economic Analysis or BLS CSV downloads):

- Skips leading multi-line title preambles and preserves them on `datasets.<key>.preamble`
- Strips trailing footnote asterisks (e.g. `"Alaska *"` → `"Alaska"`)
- Coerces numeric cells, including comma-formatted quoted numbers (`"13,800"` → `13800`) and `(NA)` / `(D)` → `null`
- Stops cleanly before `Legend/Footnotes`, `Source:`, and `Last updated:` footers

## Accessing Datasets in Cells & Codex

Every loaded dataset is injected into QuickJS as `datasets.<key>` (where filenames starting with digits are prefixed with `ds_`, e.g. `datasets.ds_1988_2003_bea_income_per_capita_50_states.rows`).

When prompting Codex, `formatDatasetsForPrompt()` sends only a **compact schema summary** (key, row count, columns, preamble notes, and 3 sample rows) — keeping prompt token usage small while letting Codex write exact `datasets.<key>.rows` code.
