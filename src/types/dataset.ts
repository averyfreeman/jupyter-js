/**
 * Data contracts for parsed local tabular/JSON datasets injected into QuickJS
 * and discovered via the dev-server `/__data/*` endpoints.
 *
 * @module
 */

/** Primitive cell value produced by CSV/TSV type coercion. */
export type DatasetCellValue = string | number | boolean | null;

/** Single tabular record mapping column header names to coerced cell values. */
export type DatasetRow = Record<string, DatasetCellValue>;

/** Parsed local dataset available synchronously inside QuickJS as `datasets.<key>`. */
export interface LoadedDataset {
  /** Normalized JS-safe property key derived from `filename` via `toDatasetKey()`. */
  key: string;
  /** Original file basename (e.g. `'1988-2003_BEA-income-per-capita-50-states.csv'`). */
  filename: string;
  /** Detected source file format. */
  format: 'csv' | 'tsv' | 'json';
  /** Ordered column names (or top-level JSON keys for non-array JSON objects). */
  columns: string[];
  /** Parsed data records exposed as `datasets.<key>.rows`. */
  rows: DatasetRow[];
  /** Number of parsed rows in `rows`. */
  rowCount: number;
  /** Leading metadata/title lines stripped above the detected header row (e.g. BEA/BLS preambles). */
  preamble: string[];
  /** Original parsed JSON value when `format === 'json'`, exposed as `datasets.<key>.data`. */
  rawJson?: unknown;
}

/** Directory entry returned by `GET /__data/list` for a file inside `data/`. */
export interface DataFileEntry {
  /** Safe basename of the dataset file inside `data/`. */
  name: string;
  /** File size in bytes. */
  size: number;
}
