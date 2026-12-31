/**
 * Headless controller managing `data/` discovery, startup auto-load, dismissal persistence,
 * browser CSV/TSV/JSON uploads, and static-host detection (ADRs 0004 & 0005).
 *
 * @module
 */
import { createSignal, type Accessor } from 'solid-js';
import { DATA_FILE_PATH, DATA_LIST_PATH } from '../lib/codexProxy';
import {
  AUTO_LOAD_MAX_BYTES,
  findMissingDatasetKeys,
  loadDismissedDataFiles,
  parseDatasetFile,
  saveDismissedDataFiles,
  selectAutoLoadDataFiles,
  toDatasetKey,
} from '../lib/datasetParser';
import type { StorageLike } from '../lib/historyStore';
import type { DataFileEntry, LoadedDataset } from '../types/dataset';

/** Injectable dependencies for {@link createDatasetsController}. */
export interface DatasetsControllerDeps {
  /** Optional `fetch` implementation override for unit tests. */
  fetchFn?: (url: string) => Promise<Response>;
  /** Optional storage override for persisted dismissed `data/` filenames. */
  storage?: StorageLike | null;
  /** Callback invoked after a dataset is explicitly loaded, uploaded, or removed. */
  onDatasetsChanged?: () => void;
}

/** Reactive state and actions exposed by {@link createDatasetsController}. */
export interface DatasetsController {
  /** Parsed datasets currently injected into QuickJS and Codex prompt schemas. */
  loadedDatasets: Accessor<LoadedDataset[]>;
  /** Dataset files discovered in the local `data/` folder via `GET /__data/list`. */
  availableDataFiles: Accessor<DataFileEntry[]>;
  /** `true` while fetching or parsing dataset files. */
  loading: Accessor<boolean>;
  /** Short status notice displayed inside `DatasetsPanel`. */
  notice: Accessor<string>;
  /** `true` when `/__data/list` is unavailable (e.g. static GitHub Pages deployment). */
  staticHostMode: Accessor<boolean>;
  /** Re-scans `/__data/list` and updates `availableDataFiles`. */
  refreshAvailable: () => Promise<DataFileEntry[]>;
  /** Discovers `data/` files and automatically loads eligible non-dismissed files on startup. */
  initAutoLoad: () => Promise<void>;
  /** Ensures referenced non-dismissed `data/` files (within size cap) are loaded for `source`. */
  ensureDatasetsForCode: (
    source: string,
  ) => Promise<{ datasets: LoadedDataset[]; missingKeys: string[] }>;
  /** Explicitly loads a file from `data/`, clearing any prior dismissal record. */
  loadFromDataDir: (filename: string) => Promise<void>;
  /** Parses and loads a browser-uploaded CSV, TSV, or JSON `File`. */
  uploadFile: (file: File) => Promise<void>;
  /** Removes a loaded dataset by key and records its filename as dismissed in storage. */
  removeDataset: (key: string) => void;
}

/**
 * Creates a headless local-datasets controller supporting automatic `data/` startup
 * loading, persistent removal dismissals, and static-host fallback detection.
 *
 * @param deps - Optional `fetch`, `storage`, and change callback overrides.
 * @returns Reactive {@link DatasetsController} handle.
 */
export function createDatasetsController(
  deps: DatasetsControllerDeps = {},
): DatasetsController {
  const fetchFn = deps.fetchFn ?? ((url: string) => fetch(url));
  const storage = deps.storage;

  const [loadedDatasets, setLoadedDatasets] = createSignal<LoadedDataset[]>([]);
  const [availableDataFiles, setAvailableDataFiles] = createSignal<DataFileEntry[]>([]);
  const [loading, setLoading] = createSignal(false);
  const [notice, setNotice] = createSignal('');
  const [staticHostMode, setStaticHostMode] = createSignal(false);

  async function refreshAvailable(): Promise<DataFileEntry[]> {
    try {
      const res = await fetchFn(DATA_LIST_PATH);
      if (!res.ok) {
        setStaticHostMode(true);
        return [];
      }
      const json = (await res.json()) as { files?: DataFileEntry[] };
      if (Array.isArray(json.files)) {
        setStaticHostMode(false);
        setAvailableDataFiles(json.files);
        return json.files;
      }
      setStaticHostMode(true);
    } catch {
      // /__data/list unavailable on static host — upload picker still works
      setStaticHostMode(true);
    }
    return [];
  }

  async function fetchAndParseDataFiles(entries: DataFileEntry[]): Promise<LoadedDataset[]> {
    const parsed: LoadedDataset[] = [];
    await Promise.all(
      entries.map(async (entry) => {
        try {
          const res = await fetchFn(
            `${DATA_FILE_PATH}?name=${encodeURIComponent(entry.name)}`,
          );
          if (!res.ok) return;
          const text = await res.text();
          parsed.push(parseDatasetFile(text, entry.name));
        } catch {
          // ignore individual file fetch/parse failures during auto-load
        }
      }),
    );
    return parsed;
  }

  async function initAutoLoad(): Promise<void> {
    const files = await refreshAvailable();
    const toLoad = selectAutoLoadDataFiles(files, loadDismissedDataFiles(storage));
    if (toLoad.length === 0) return;
    setLoading(true);
    try {
      const parsed = await fetchAndParseDataFiles(toLoad);
      if (parsed.length > 0) {
        setLoadedDatasets((prev) => {
          const byKey = new Map(prev.map((d) => [d.key, d]));
          for (const ds of parsed) byKey.set(ds.key, ds);
          return Array.from(byKey.values());
        });
        setNotice(
          `Auto-loaded ${parsed.length} dataset${parsed.length === 1 ? '' : 's'} from data/`,
        );
      }
    } finally {
      setLoading(false);
    }
  }

  async function ensureDatasetsForCode(
    source: string,
  ): Promise<{ datasets: LoadedDataset[]; missingKeys: string[] }> {
    let current = loadedDatasets();
    let missing = findMissingDatasetKeys(
      source,
      new Set(current.map((d) => d.key)),
    );
    if (missing.length > 0 && availableDataFiles().length > 0) {
      const dismissed = loadDismissedDataFiles(storage);
      const availableByKey = new Map(
        availableDataFiles().map((entry) => [toDatasetKey(entry.name), entry]),
      );
      const toAutoFetch = missing
        .map((key) => availableByKey.get(key))
        .filter(
          (entry): entry is DataFileEntry =>
            Boolean(entry) &&
            !dismissed.has(entry!.name) &&
            entry!.size <= AUTO_LOAD_MAX_BYTES,
        );
      if (toAutoFetch.length > 0) {
        const fetched = await fetchAndParseDataFiles(toAutoFetch);
        if (fetched.length > 0) {
          setLoadedDatasets((prev) => {
            const byKey = new Map(prev.map((d) => [d.key, d]));
            for (const ds of fetched) byKey.set(ds.key, ds);
            return Array.from(byKey.values());
          });
          current = loadedDatasets();
          setNotice(
            `Auto-loaded ${fetched.map((d) => `datasets.${d.key}`).join(', ')}`,
          );
          missing = findMissingDatasetKeys(
            source,
            new Set(current.map((d) => d.key)),
          );
        }
      }
    }
    return { datasets: current, missingKeys: missing };
  }

  function upsertDataset(ds: LoadedDataset): void {
    setLoadedDatasets((prev) => [
      ds,
      ...prev.filter((item) => item.key !== ds.key),
    ]);
    setNotice(`Loaded datasets.${ds.key} (${ds.rowCount} rows)`);
    deps.onDatasetsChanged?.();
  }

  async function loadFromDataDir(filename: string): Promise<void> {
    setLoading(true);
    setNotice('');
    try {
      const res = await fetchFn(
        `${DATA_FILE_PATH}?name=${encodeURIComponent(filename)}`,
      );
      if (!res.ok) throw new Error(`Failed to read data/${filename}`);
      const text = await res.text();
      const ds = parseDatasetFile(text, filename);
      const dismissed = loadDismissedDataFiles(storage);
      if (dismissed.delete(filename)) {
        saveDismissedDataFiles(dismissed, storage);
      }
      upsertDataset(ds);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Load failed');
    } finally {
      setLoading(false);
    }
  }

  async function uploadFile(file: File): Promise<void> {
    setLoading(true);
    setNotice('');
    try {
      const text = await file.text();
      const ds = parseDatasetFile(text, file.name);
      const dismissed = loadDismissedDataFiles(storage);
      if (dismissed.delete(file.name)) {
        saveDismissedDataFiles(dismissed, storage);
      }
      upsertDataset(ds);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Parse failed');
    } finally {
      setLoading(false);
    }
  }

  function removeDataset(key: string): void {
    const existing = loadedDatasets().find((d) => d.key === key);
    if (existing) {
      const dismissed = loadDismissedDataFiles(storage);
      dismissed.add(existing.filename);
      saveDismissedDataFiles(dismissed, storage);
    }
    setLoadedDatasets((prev) => prev.filter((d) => d.key !== key));
    setNotice(`Removed datasets.${key}`);
    deps.onDatasetsChanged?.();
  }

  return {
    loadedDatasets,
    availableDataFiles,
    loading,
    notice,
    staticHostMode,
    refreshAvailable,
    initAutoLoad,
    ensureDatasetsForCode,
    loadFromDataDir,
    uploadFile,
    removeDataset,
  };
}
