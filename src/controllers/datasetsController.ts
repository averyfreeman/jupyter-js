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

export interface DatasetsControllerDeps {
  fetchFn?: (url: string) => Promise<Response>;
  storage?: StorageLike | null;
  onDatasetsChanged?: () => void;
}

export interface DatasetsController {
  loadedDatasets: Accessor<LoadedDataset[]>;
  availableDataFiles: Accessor<DataFileEntry[]>;
  loading: Accessor<boolean>;
  notice: Accessor<string>;
  staticHostMode: Accessor<boolean>;
  refreshAvailable: () => Promise<DataFileEntry[]>;
  initAutoLoad: () => Promise<void>;
  ensureDatasetsForCode: (
    source: string,
  ) => Promise<{ datasets: LoadedDataset[]; missingKeys: string[] }>;
  loadFromDataDir: (filename: string) => Promise<void>;
  uploadFile: (file: File) => Promise<void>;
  removeDataset: (key: string) => void;
}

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
