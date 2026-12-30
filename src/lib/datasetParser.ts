import type {
  DataFileEntry,
  DatasetCellValue,
  DatasetRow,
  LoadedDataset,
} from '../types/dataset';
import type { StorageLike } from './historyStore';

export const AUTO_LOAD_MAX_BYTES = 5 * 1024 * 1024;
export const AUTO_LOAD_MAX_FILES = 10;

const DISMISSED_DATASETS_KEY = 'jupyter-js-dismissed-datasets-v1';

const IGNORED_DATASET_PROPS = new Set([
  'toString',
  'valueOf',
  'hasOwnProperty',
  'constructor',
  'length',
  'prototype',
]);

function defaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadDismissedDataFiles(
  storage: StorageLike | null = defaultStorage(),
): Set<string> {
  if (!storage) return new Set();
  try {
    const raw = storage.getItem(DISMISSED_DATASETS_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

export function saveDismissedDataFiles(
  names: Set<string>,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(DISMISSED_DATASETS_KEY, JSON.stringify(Array.from(names)));
  } catch {
    // ignore storage quota errors
  }
}

export function selectAutoLoadDataFiles(
  available: DataFileEntry[],
  dismissed: Set<string>,
): DataFileEntry[] {
  const selected: DataFileEntry[] = [];
  for (const entry of available) {
    if (selected.length >= AUTO_LOAD_MAX_FILES) break;
    if (dismissed.has(entry.name)) continue;
    if (entry.size > AUTO_LOAD_MAX_BYTES) continue;
    selected.push(entry);
  }
  return selected;
}

export function findMissingDatasetKeys(
  code: string,
  loadedKeys: Set<string>,
): string[] {
  const referenced = new Set<string>();
  const dotRe = /\bdatasets\s*\??\.\s*([a-zA-Z_$][\w$]*)/g;
  for (const match of code.matchAll(dotRe)) {
    const key = match[1];
    if (key && !IGNORED_DATASET_PROPS.has(key)) {
      referenced.add(key);
    }
  }
  const bracketRe = /\bdatasets\s*(?:\?\.)?\s*\[\s*(['"])([^'"]+)\1\s*\]/g;
  for (const match of code.matchAll(bracketRe)) {
    const key = match[2];
    if (key && !IGNORED_DATASET_PROPS.has(key)) {
      referenced.add(key);
    }
  }
  return Array.from(referenced).filter((key) => !loadedKeys.has(key));
}

export function toDatasetKey(filename: string): string {
  const stem = filename.replace(/\.[^.]+$/, '');
  const normalized = stem
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!normalized) return 'dataset';
  return /^[0-9]/.test(normalized) ? `ds_${normalized}` : normalized;
}

function parseDelimitedLine(line: string, delimiter: ',' | '\t'): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function coerceValue(raw: string): DatasetCellValue {
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === '(NA)' || trimmed === '(D)' || trimmed === 'N/A') {
    return null;
  }
  // Strip trailing footnote marker like "Alaska *" -> "Alaska"
  const cleaned = trimmed.replace(/\s+\*+$/, '');
  if (/^-?\d+(?:\.\d+)?$/.test(cleaned)) {
    const num = Number(cleaned);
    if (Number.isFinite(num)) return num;
  }
  // Handle comma-formatted numbers like "13,800" inside quoted CSV cells
  if (/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(cleaned)) {
    const num = Number(cleaned.replace(/,/g, ''));
    if (Number.isFinite(num)) return num;
  }
  return cleaned;
}

function isFooterLine(line: string): boolean {
  const trimmed = line.trim().toLowerCase();
  return (
    trimmed.startsWith('legend/footnotes') ||
    trimmed.startsWith('note.') ||
    trimmed.startsWith('notes:') ||
    trimmed.startsWith('source:') ||
    trimmed.startsWith('last updated:') ||
    trimmed.startsWith('"  last updated:')
  );
}

export function parseDelimitedDataset(
  text: string,
  filename: string,
  delimiter: ',' | '\t' = ',',
): LoadedDataset {
  const rawLines = text.replace(/^\uFEFF/, '').split(/\r?\n/);

  // Detect the header row: first row with >= 2 columns where the following row also has matching width
  let headerIdx = -1;
  const parsedLines = rawLines.map((line) =>
    line.trim().length > 0 ? parseDelimitedLine(line, delimiter) : [],
  );

  for (let i = 0; i < parsedLines.length; i++) {
    const row = parsedLines[i]!;
    if (row.length < 2) continue;
    const nextRow = parsedLines[i + 1];
    if (nextRow && nextRow.length >= Math.max(2, row.length - 1)) {
      headerIdx = i;
      break;
    }
  }

  if (headerIdx === -1) {
    throw new Error(`Could not locate a valid header row in "${filename}".`);
  }

  const preamble = rawLines
    .slice(0, headerIdx)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const columns = parsedLines[headerIdx]!.map((col, idx) =>
    col.trim() || `col_${idx + 1}`,
  );

  const rows: DatasetRow[] = [];
  for (let i = headerIdx + 1; i < rawLines.length; i++) {
    const rawLine = rawLines[i] ?? '';
    if (!rawLine.trim()) {
      // Blank line after data typically precedes BEA/BLS Legend/Footnotes
      if (rows.length > 0) break;
      continue;
    }
    if (isFooterLine(rawLine)) break;

    const cells = parsedLines[i]!;
    if (cells.length < 2) {
      if (rows.length > 0) break;
      continue;
    }

    const rowObj: DatasetRow = {};
    for (let c = 0; c < columns.length; c++) {
      const colName = columns[c]!;
      rowObj[colName] = coerceValue(cells[c] ?? '');
    }
    rows.push(rowObj);
  }

  return {
    key: toDatasetKey(filename),
    filename,
    format: delimiter === '\t' ? 'tsv' : 'csv',
    columns,
    rows,
    rowCount: rows.length,
    preamble,
  };
}

export function parseDatasetFile(text: string, filename: string): LoadedDataset {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.tsv')) {
    return parseDelimitedDataset(text, filename, '\t');
  }
  if (lower.endsWith('.json') || lower.endsWith('.geojson')) {
    const parsed: unknown = JSON.parse(text);
    if (Array.isArray(parsed)) {
      const rows = parsed.filter(
        (item): item is DatasetRow =>
          typeof item === 'object' && item !== null && !Array.isArray(item),
      );
      const colSet = new Set<string>();
      for (const r of rows.slice(0, 20)) {
        for (const k of Object.keys(r)) colSet.add(k);
      }
      return {
        key: toDatasetKey(filename),
        filename,
        format: 'json',
        columns: Array.from(colSet),
        rows,
        rowCount: rows.length,
        preamble: [],
        rawJson: parsed,
      };
    }

    return {
      key: toDatasetKey(filename),
      filename,
      format: 'json',
      columns:
        parsed && typeof parsed === 'object' ? Object.keys(parsed as Record<string, unknown>) : [],
      rows: [],
      rowCount: 0,
      preamble: [],
      rawJson: parsed,
    };
  }

  return parseDelimitedDataset(text, filename, ',');
}

export function toSandboxDatasetsMap(
  datasets: LoadedDataset[],
): Record<string, unknown> {
  const map: Record<string, unknown> = {};
  for (const ds of datasets) {
    map[ds.key] = {
      filename: ds.filename,
      format: ds.format,
      columns: ds.columns,
      rowCount: ds.rowCount,
      preamble: ds.preamble,
      rows: ds.rows,
      ...(ds.rawJson !== undefined ? { data: ds.rawJson } : {}),
    };
  }
  return map;
}

export function formatDatasetsForPrompt(datasets: LoadedDataset[]): string {
  if (datasets.length === 0) return '';
  const blocks = datasets.map((ds) => {
    const header = `- \`datasets.${ds.key}\` (from \`${ds.filename}\`, ${ds.rowCount} rows, columns: ${ds.columns.join(', ')})`;
    const preambleLine =
      ds.preamble.length > 0 ? `  Notes: ${ds.preamble.join(' | ')}` : '';
    const sample =
      ds.rows.length > 0
        ? `  Sample rows (first ${Math.min(3, ds.rows.length)}): ${JSON.stringify(ds.rows.slice(0, 3))}`
        : ds.rawJson !== undefined
          ? `  JSON keys: ${ds.columns.join(', ')}`
          : '';
    return [header, preambleLine, sample].filter(Boolean).join('\n');
  });

  return [
    'Loaded local datasets available synchronously as the 2nd argument `datasets` in `export function render(params, datasets)` (do NOT hardcode or re-type this data inline; read `datasets.<key>.rows` directly):',
    ...blocks,
  ].join('\n');
}
