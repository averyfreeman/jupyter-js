/**
 * Browser `localStorage` persistence for Work History, active draft recovery,
 * and `.snapshot.json` / `.timeseries.json` re-import validation.
 *
 * @module
 */
import type { ParamValues } from '../types/params';

/** Minimal `Storage` subset enabling deterministic in-memory unit tests. */
export interface StorageLike {
  /** Reads a string value by key, or `null` if absent. */
  getItem(key: string): string | null;
  /** Stores a string value under `key`. */
  setItem(key: string, value: string): void;
  /** Deletes a stored entry by `key`. */
  removeItem(key: string): void;
}

/** Provenance source of a saved Work History entry. */
export type ExperimentSource = 'agent' | 'manual' | 'import';

/** Saved Work History record stored under `jupyter-js-history-v1` (capped at 30 entries). */
export interface SavedExperiment {
  /** Unique entry identifier. */
  id: string;
  /** Display title shown in the navbar History dropdown. */
  title: string;
  /** ISO-8601 UTC timestamp recording when the entry was saved. */
  savedAt: string;
  /** Notebook Cell TypeScript source code. */
  code: string;
  /** Saved reactive parameter values. */
  params: ParamValues;
  /** Optional Codex prompt that generated or inspired this cell. */
  prompt?: string;
  /** How the entry entered Work History (`'agent'`, `'manual'`, or `'import'`). */
  source: ExperimentSource;
}

/** Active browser draft persisted under `jupyter-js-active-draft-v1` across page reloads. */
export interface ActiveDraft {
  /** Origin marker (`preset:<id>`, `history:<id>`, or `'custom'`). */
  sourceId: string;
  /** Active Notebook Cell source code. */
  code: string;
  /** Active reactive parameter values. */
  params: ParamValues;
  /** ISO-8601 UTC timestamp of the last edit. */
  savedAt: string;
}

const HISTORY_KEY = 'jupyter-js-history-v1';
const DRAFT_KEY = 'jupyter-js-active-draft-v1';
const MAX_HISTORY_ENTRIES = 30;

function defaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Loads all valid Work History entries from storage, returning `[]` on missing or corrupt data.
 *
 * @param storage - Optional storage implementation override.
 * @returns Array of {@link SavedExperiment} records ordered newest-first.
 */
export function loadHistory(storage: StorageLike | null = defaultStorage()): SavedExperiment[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedExperiment =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as SavedExperiment).id === 'string' &&
        typeof (item as SavedExperiment).title === 'string' &&
        typeof (item as SavedExperiment).code === 'string',
    );
  } catch {
    return [];
  }
}

function persistHistory(
  items: SavedExperiment[],
  storage: StorageLike | null = defaultStorage(),
): SavedExperiment[] {
  const trimmed = items.slice(0, MAX_HISTORY_ENTRIES);
  if (storage) {
    try {
      storage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore storage quota errors
    }
  }
  return trimmed;
}

/**
 * Saves an experiment to the top of Work History (deduplicating identical `code` entries
 * and trimming to 30 entries) and persists the updated list.
 *
 * @param entry - Experiment payload without required `id`/`savedAt`.
 * @param storage - Optional storage implementation override.
 * @returns Both the newly saved entry and the updated history list.
 */
export function saveExperimentToHistory(
  entry: Omit<SavedExperiment, 'id' | 'savedAt'> & { id?: string; savedAt?: string },
  storage: StorageLike | null = defaultStorage(),
): { saved: SavedExperiment; history: SavedExperiment[] } {
  const existing = loadHistory(storage);
  const now = entry.savedAt ?? new Date().toISOString();
  const id = entry.id ?? `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const saved: SavedExperiment = {
    id,
    title: entry.title.trim() || 'Untitled Experiment',
    savedAt: now,
    code: entry.code,
    params: { ...entry.params },
    ...(entry.prompt ? { prompt: entry.prompt } : {}),
    source: entry.source,
  };

  // Deduplicate if an entry with identical code already exists (move to top with fresh metadata)
  const filtered = existing.filter((item) => item.id !== id && item.code !== entry.code);
  const history = persistHistory([saved, ...filtered], storage);
  return { saved, history };
}

/**
 * Removes a Work History entry by `id` and persists the remaining entries.
 *
 * @param id - Identifier of the entry to remove.
 * @param storage - Optional storage implementation override.
 * @returns Updated history array.
 */
export function deleteExperimentFromHistory(
  id: string,
  storage: StorageLike | null = defaultStorage(),
): SavedExperiment[] {
  const existing = loadHistory(storage);
  const next = existing.filter((item) => item.id !== id);
  return persistHistory(next, storage);
}

/**
 * Restores the most recent active notebook draft from storage (`jupyter-js-active-draft-v1`).
 *
 * @param storage - Optional storage implementation override.
 * @returns Restored {@link ActiveDraft}, or `null` when none exists.
 */
export function loadActiveDraft(storage: StorageLike | null = defaultStorage()): ActiveDraft | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveDraft>;
    if (typeof parsed.code !== 'string' || typeof parsed.sourceId !== 'string') {
      return null;
    }
    return {
      sourceId: parsed.sourceId,
      code: parsed.code,
      params:
        parsed.params && typeof parsed.params === 'object'
          ? (parsed.params as ParamValues)
          : {},
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

/**
 * Persists the current cell code, parameters, and source ID to survive browser refreshes.
 *
 * @param draft - Active draft payload.
 * @param storage - Optional storage implementation override.
 */
export function saveActiveDraft(
  draft: Omit<ActiveDraft, 'savedAt'> & { savedAt?: string },
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    const full: ActiveDraft = {
      sourceId: draft.sourceId,
      code: draft.code,
      params: { ...draft.params },
      savedAt: draft.savedAt ?? new Date().toISOString(),
    };
    storage.setItem(DRAFT_KEY, JSON.stringify(full));
  } catch {
    // ignore quota errors
  }
}

/**
 * Validates and extracts `{ title, code, params }` from an exported `.snapshot.json` or
 * `.timeseries.json` file for re-import into Work History.
 *
 * @param rawJson - Raw JSON file text.
 * @param fallbackFilename - Optional filename used to derive a title if the JSON title is generic.
 * @returns Extracted experiment data.
 * @throws Error if the JSON is invalid or lacks a non-empty `code` string.
 */
export function parseImportedSnapshotJson(
  rawJson: string,
  fallbackFilename?: string,
): { title: string; code: string; params: ParamValues } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON file.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Snapshot JSON must be an object.');
  }

  const rec = parsed as Record<string, unknown>;
  if (typeof rec.code !== 'string' || rec.code.trim().length === 0) {
    throw new Error('Snapshot JSON does not contain a runnable `code` field.');
  }

  const rawTitle = typeof rec.title === 'string' ? rec.title.trim() : '';
  const cleanedFallback = (fallbackFilename ?? '')
    .replace(/\.snapshot\.json$/i, '')
    .replace(/\.json$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();

  const title =
    rawTitle && rawTitle !== 'jupyter-js Snapshot'
      ? rawTitle
      : cleanedFallback || 'Imported Snapshot';

  const params: ParamValues = {};
  if (rec.params && typeof rec.params === 'object' && !Array.isArray(rec.params)) {
    for (const [k, v] of Object.entries(rec.params as Record<string, unknown>)) {
      if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') {
        params[k] = v;
      }
    }
  }

  return { title, code: rec.code, params };
}
