/**
 * Headless controller managing active Notebook Cell source code, `@param` reactive specs/values,
 * starter presets, Work History persistence, and `.snapshot.json` imports (ADR 0005).
 *
 * @module
 */
import { createSignal, type Accessor } from 'solid-js';
import {
  deleteExperimentFromHistory,
  loadActiveDraft,
  loadHistory,
  parseImportedSnapshotJson,
  saveActiveDraft,
  saveExperimentToHistory,
  type SavedExperiment,
  type StorageLike,
} from '../lib/historyStore';
import { mergeParamValues, parseParamSpecs } from '../lib/paramParser';
import type { NotebookPreset } from '../presets';
import type { ParamSpec, ParamValue, ParamValues } from '../types/params';

/** Injectable dependencies for {@link createHistoryController}. */
export interface HistoryControllerDeps {
  /** Starter notebook presets offered in the navbar Presets dropdown. */
  presets: NotebookPreset[];
  /** Optional `localStorage` override for deterministic unit tests. */
  storage?: StorageLike | null;
  /** Fired when a preset, history item, import, reset, or agent cell should execute immediately. */
  onSelectionApplied?: (
    code: string,
    params: ParamValues,
    options: { blank?: boolean },
  ) => void;
  /** Fired when a user adjusts an individual parameter control (throttled via rAF in `App`). */
  onParamsEdited?: (code: string, params: ParamValues) => void;
}

/** Reactive state and actions exposed by {@link createHistoryController}. */
export interface HistoryController {
  /** Saved Work History entries ordered newest-first. */
  history: Accessor<SavedExperiment[]>;
  /** Currently selected preset ID, or `''` when editing a history/custom cell. */
  activePresetId: Accessor<string>;
  /** Currently selected history entry ID, or `''` when viewing a preset/unsaved cell. */
  activeHistoryId: Accessor<string>;
  /** Transient status toast shown in the top navbar. */
  notice: Accessor<string>;
  /** Active Notebook Cell TypeScript source code. */
  code: Accessor<string>;
  /** Parsed `// @param` metadata definitions for `code()`. */
  paramSpecs: Accessor<ParamSpec[]>;
  /** Active reactive parameter values matching `paramSpecs()`. */
  paramValues: Accessor<ParamValues>;
  /** Displays a temporary 3-second notice in the navbar. */
  flashNotice: (msg: string) => void;
  /** Updates cell source, re-parses `@param` specs, and persists the active draft. */
  handleCodeChange: (nextCode: string) => void;
  /** Updates one parameter value, persists the active draft, and notifies `onParamsEdited`. */
  handleParamChange: (name: string, value: ParamValue) => void;
  /** Resets all parameter values to their `@param` defaults and re-runs the cell. */
  handleResetParams: () => void;
  /** Loads a built-in {@link NotebookPreset} and persists it as the active draft. */
  selectPreset: (preset: NotebookPreset) => void;
  /** Restores a saved history item by ID. */
  selectHistoryItem: (id: string) => void;
  /** Bookmarks the active cell into browser Work History. */
  saveCurrent: (lastPrompt?: string) => void;
  /** Deletes the currently selected history entry from storage. */
  deleteActive: () => void;
  /** Imports a `.snapshot.json` or `.timeseries.json` file into Work History and activates it. */
  importJsonText: (rawJson: string, filename?: string) => void;
  /** Auto-saves Codex-generated code into Work History and triggers execution. */
  applyAgentCode: (extractedCode: string, promptLabel: string) => void;
  /** Clears any pending transient notice timers on component unmount. */
  dispose: () => void;
}

/**
 * Creates a headless history and parameter controller restored from the active browser draft.
 *
 * @param deps - Presets, storage override, and execution callbacks.
 * @returns Reactive {@link HistoryController} handle.
 */
export function createHistoryController(
  deps: HistoryControllerDeps,
): HistoryController {
  const storage = deps.storage;
  const initialPreset = deps.presets[0]!;
  const restoredDraft = loadActiveDraft(storage);
  const initialCode = restoredDraft ? restoredDraft.code : initialPreset.code;
  const initialSpecs = parseParamSpecs(initialCode);
  const initialParams = mergeParamValues(
    initialSpecs,
    restoredDraft ? restoredDraft.params : {},
  );

  const [history, setHistory] = createSignal<SavedExperiment[]>(loadHistory(storage));
  const [activePresetId, setActivePresetId] = createSignal<string>(
    restoredDraft?.sourceId.startsWith('preset:')
      ? restoredDraft.sourceId.slice('preset:'.length)
      : restoredDraft
        ? ''
        : initialPreset.id,
  );
  const [activeHistoryId, setActiveHistoryId] = createSignal<string>(
    restoredDraft?.sourceId.startsWith('history:')
      ? restoredDraft.sourceId.slice('history:'.length)
      : '',
  );
  const [notice, setNotice] = createSignal('');
  const [code, setCode] = createSignal<string>(initialCode);
  const [paramSpecs, setParamSpecs] = createSignal<ParamSpec[]>(initialSpecs);
  const [paramValues, setParamValues] = createSignal<ParamValues>(initialParams);

  let noticeTimer: ReturnType<typeof setTimeout> | null = null;

  function currentSourceId(): string {
    if (activeHistoryId()) return `history:${activeHistoryId()}`;
    if (activePresetId()) return `preset:${activePresetId()}`;
    return 'custom';
  }

  function persistDraft(sourceId: string, nextCode: string, nextParams: ParamValues): void {
    saveActiveDraft({ sourceId, code: nextCode, params: nextParams }, storage);
  }

  function flashNotice(msg: string): void {
    if (noticeTimer !== null) {
      clearTimeout(noticeTimer);
      noticeTimer = null;
    }
    setNotice(msg);
    noticeTimer = setTimeout(() => {
      noticeTimer = null;
      if (notice() === msg) setNotice('');
    }, 3000);
  }

  function handleCodeChange(nextCode: string): void {
    setCode(nextCode);
    const nextSpecs = parseParamSpecs(nextCode);
    const nextValues = mergeParamValues(nextSpecs, paramValues());
    setParamSpecs(nextSpecs);
    setParamValues(nextValues);
    persistDraft(currentSourceId(), nextCode, nextValues);
  }

  function handleParamChange(name: string, value: ParamValue): void {
    const next = { ...paramValues(), [name]: value };
    setParamValues(next);
    persistDraft(currentSourceId(), code(), next);
    deps.onParamsEdited?.(code(), next);
  }

  function handleResetParams(): void {
    const defaults = mergeParamValues(paramSpecs(), {});
    setParamValues(defaults);
    persistDraft(currentSourceId(), code(), defaults);
    deps.onSelectionApplied?.(code(), defaults, { blank: !code().trim() });
  }

  function selectPreset(preset: NotebookPreset): void {
    setActivePresetId(preset.id);
    setActiveHistoryId('');
    const nextSpecs = parseParamSpecs(preset.code);
    const defaults = mergeParamValues(nextSpecs, {});
    setCode(preset.code);
    setParamSpecs(nextSpecs);
    setParamValues(defaults);
    persistDraft(`preset:${preset.id}`, preset.code, defaults);
    deps.onSelectionApplied?.(preset.code, defaults, {
      blank: Boolean(preset.blank) || !preset.code.trim(),
    });
  }

  function selectHistoryItem(id: string): void {
    const item = history().find((h) => h.id === id);
    if (!item) return;
    setActivePresetId('');
    setActiveHistoryId(item.id);
    const nextSpecs = parseParamSpecs(item.code);
    const merged = mergeParamValues(nextSpecs, item.params);
    setCode(item.code);
    setParamSpecs(nextSpecs);
    setParamValues(merged);
    persistDraft(`history:${item.id}`, item.code, merged);
    deps.onSelectionApplied?.(item.code, merged, { blank: !item.code.trim() });
  }

  function saveCurrent(lastPrompt = ''): void {
    const currentCode = code().trim();
    if (!currentCode) return;
    const defaultTitle =
      lastPrompt.slice(0, 48).trim() ||
      `Experiment ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const { saved, history: nextHistory } = saveExperimentToHistory(
      {
        title: defaultTitle,
        code: code(),
        params: paramValues(),
        prompt: lastPrompt || undefined,
        source: 'manual',
      },
      storage,
    );
    setHistory(nextHistory);
    setActivePresetId('');
    setActiveHistoryId(saved.id);
    persistDraft(`history:${saved.id}`, saved.code, saved.params);
    flashNotice(`Saved "${saved.title}"`);
  }

  function deleteActive(): void {
    const id = activeHistoryId();
    if (!id) return;
    const next = deleteExperimentFromHistory(id, storage);
    setHistory(next);
    setActiveHistoryId('');
    persistDraft(currentSourceId(), code(), paramValues());
    flashNotice('Removed from history');
  }

  function importJsonText(rawJson: string, filename?: string): void {
    try {
      const imported = parseImportedSnapshotJson(rawJson, filename);
      const nextSpecs = parseParamSpecs(imported.code);
      const merged = mergeParamValues(nextSpecs, imported.params);
      const { saved, history: nextHistory } = saveExperimentToHistory(
        {
          title: imported.title,
          code: imported.code,
          params: merged,
          source: 'import',
        },
        storage,
      );
      setHistory(nextHistory);
      setActivePresetId('');
      setActiveHistoryId(saved.id);
      setCode(saved.code);
      setParamSpecs(nextSpecs);
      setParamValues(merged);
      persistDraft(`history:${saved.id}`, saved.code, merged);
      deps.onSelectionApplied?.(saved.code, merged, { blank: !saved.code.trim() });
      flashNotice(`Imported "${saved.title}"`);
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Import failed');
    }
  }

  function applyAgentCode(extractedCode: string, promptLabel: string): void {
    const nextSpecs = parseParamSpecs(extractedCode);
    const nextValues = mergeParamValues(nextSpecs, paramValues());
    const autoTitle =
      promptLabel.slice(0, 52).trim() ||
      `Agent Chart (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
    const { saved, history: nextHistory } = saveExperimentToHistory(
      {
        title: autoTitle,
        code: extractedCode,
        params: nextValues,
        prompt: promptLabel || undefined,
        source: 'agent',
      },
      storage,
    );
    setHistory(nextHistory);
    setActivePresetId('');
    setActiveHistoryId(saved.id);
    setCode(extractedCode);
    setParamSpecs(nextSpecs);
    setParamValues(nextValues);
    persistDraft(`history:${saved.id}`, extractedCode, nextValues);
    deps.onSelectionApplied?.(extractedCode, nextValues, { blank: false });
    flashNotice(`Auto-saved "${saved.title}"`);
  }

  function dispose(): void {
    if (noticeTimer !== null) {
      clearTimeout(noticeTimer);
      noticeTimer = null;
    }
  }

  return {
    history,
    activePresetId,
    activeHistoryId,
    notice,
    code,
    paramSpecs,
    paramValues,
    flashNotice,
    handleCodeChange,
    handleParamChange,
    handleResetParams,
    selectPreset,
    selectHistoryItem,
    saveCurrent,
    deleteActive,
    importJsonText,
    applyAgentCode,
    dispose,
  };
}
