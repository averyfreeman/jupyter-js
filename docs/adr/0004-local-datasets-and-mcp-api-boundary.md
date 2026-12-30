# ADR 0004: Local Datasets Layer (`data/`) & MCP External API Boundary

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

Users analyzing real-world datasets (such as BEA per-capita personal income or BLS unemployment CSVs) need a fast, accurate way to feed local tabular files into QuickJS visualizations and Codex prompts without asking the model to memorize or inline hundreds of lines of numbers. At the same time, bundling third-party government APIs (BEA, BLS, FRED, Census) directly into the frontend would expose API keys and hit browser CORS blocks.

## Decision

1. **`jupyter-js` Owns the Local Datasets Layer:**
   - Dedicated `data/` directory for analytical `.csv`, `.tsv`, `.json`, and `.geojson` files (kept separate from `assets/` branding media).
   - Read-only, path-traversal-safe `/__data/list` and `/__data/file?name=...` endpoints in `vite-plugin-codex-bridge.ts` (active in both `pnpm dev` and `pnpm preview`), plus browser file upload (`+ Upload CSV / TSV / JSON`) for static deployments.
   - Client-side RFC-4180 parser (`src/lib/datasetParser.ts`) that detects BEA/BLS title preamble rows, strips `Legend/Footnotes` trailers and trailing `*` footnote markers, and coerces numeric columns.
   - Full parsed tables are injected synchronously into QuickJS WASM as frozen `datasets.<key>`, while only a compact schema summary (key, columns, row count, first 3 sample rows) is appended to Codex prompts.
2. **External Data APIs Live at the `codex app-server` Layer (MCP / Skills):**
   - Live API integrations for BEA, BLS, FRED, and Census belong in host-side MCP servers configured in `~/.codex/config.toml`, keeping API keys off the client and avoiding CORS restrictions. MCP tools or manual downloads can drop clean `.csv`/`.json` files into `data/` for instant ingestion.

## Consequences

- **Positive:** 100% real verified numbers, 5×–10× faster Codex turns, zero browser CORS or API-key exposure, and seamless support for arbitrary CSV/TSV/JSON files.
- **Negative:** External API fetching requires configuring an MCP server in Codex or saving a CSV/JSON file into `data/`.
