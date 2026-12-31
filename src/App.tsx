import { createSignal, For, onCleanup, onMount, Show, type Component } from 'solid-js';
import { AccordionSection } from './components/AccordionSection';
import { AgentPromptBar } from './components/AgentPromptBar';
import { ApprovalModal } from './components/ApprovalModal';
import { CodeCell } from './components/CodeCell';
import { DatasetsPanel } from './components/DatasetsPanel';
import { ExportBar } from './components/ExportBar';
import { ParamControls } from './components/ParamControls';
import { EChartCanvas, type TimelineStatus } from './components/EChartCanvas';
import type { ChartCaptureHandle } from './lib/visualExporter';
import { CodexRpcClient } from './lib/codexRpc';
import {
  buildCodexConnectionUrl,
  DATA_FILE_PATH,
  DATA_LIST_PATH,
} from './lib/codexProxy';
import {
  AUTO_LOAD_MAX_BYTES,
  findMissingDatasetKeys,
  formatDatasetsForPrompt,
  loadDismissedDataFiles,
  parseDatasetFile,
  saveDismissedDataFiles,
  selectAutoLoadDataFiles,
  toDatasetKey,
} from './lib/datasetParser';
import { createExecutionController } from './controllers/executionController';
import {
  buildPromptCacheKey,
  loadCodexPrefs,
  resolveModelAndEffort,
  saveCodexPrefs,
} from './lib/codexPrefs';
import {
  deleteExperimentFromHistory,
  loadActiveDraft,
  loadHistory,
  parseImportedSnapshotJson,
  saveActiveDraft,
  saveExperimentToHistory,
  type SavedExperiment,
} from './lib/historyStore';
import {
  extractCodeBlock,
  mergeParamValues,
  parseParamSpecs,
} from './lib/paramParser';
import { SandboxClient } from './lib/sandboxClient';
import {
  applyTheme,
  getInitialTheme,
  getNextThemeMode,
  type ThemeMode,
} from './lib/theme';
import { NOTEBOOK_PRESETS, type NotebookPreset } from './presets';
import type {
  ApprovalDecision,
  CodexModelInfo,
  ConnectionState,
  PendingApproval,
} from './types/codex';
import type { DataFileEntry, LoadedDataset } from './types/dataset';
import type { ParamSpec, ParamValue, ParamValues } from './types/params';

export const App: Component = () => {
  const initialPreset = NOTEBOOK_PRESETS[0]!;
  const restoredDraft = loadActiveDraft();
  const initialCode = restoredDraft ? restoredDraft.code : initialPreset.code;
  const initialSpecs = parseParamSpecs(initialCode);
  const initialParams = mergeParamValues(
    initialSpecs,
    restoredDraft ? restoredDraft.params : {},
  );

  // Theme state
  const [themeMode, setThemeMode] = createSignal<ThemeMode>(getInitialTheme());

  // Work history & selection state
  const [history, setHistory] = createSignal<SavedExperiment[]>(loadHistory());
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
  const [historyNotice, setHistoryNotice] = createSignal<string>('');

  // Notebook cell & sandbox state
  const [code, setCode] = createSignal<string>(initialCode);
  const [paramSpecs, setParamSpecs] = createSignal<ParamSpec[]>(initialSpecs);
  const [paramValues, setParamValues] = createSignal<ParamValues>(initialParams);
  const [timelineStatus, setTimelineStatus] = createSignal<TimelineStatus>({
    hasTimeline: false,
    playing: false,
    index: 0,
    total: 0,
    label: '',
  });

  // Local datasets state
  const [loadedDatasets, setLoadedDatasets] = createSignal<LoadedDataset[]>([]);
  const [availableDataFiles, setAvailableDataFiles] = createSignal<DataFileEntry[]>([]);
  const [datasetsLoading, setDatasetsLoading] = createSignal(false);
  const [datasetsNotice, setDatasetsNotice] = createSignal('');

  // Codex app-server state
  const initialPrefs = loadCodexPrefs();
  const [wsUrl, setWsUrl] = createSignal('ws://127.0.0.1:4500');
  const [useDevBridge, setUseDevBridge] = createSignal(false);
  const [connectionState, setConnectionState] =
    createSignal<ConnectionState>('disconnected');
  const [connectionMessage, setConnectionMessage] = createSignal('');
  const [models, setModels] = createSignal<CodexModelInfo[]>([]);
  const [selectedModel, setSelectedModel] = createSignal<string>(initialPrefs.model);
  const [selectedEffort, setSelectedEffort] = createSignal<string>(initialPrefs.effort);
  const [contextCacheEnabled, setContextCacheEnabled] = createSignal<boolean>(
    initialPrefs.contextCacheEnabled,
  );
  const [cacheHitNotice, setCacheHitNotice] = createSignal('');
  const [streaming, setStreaming] = createSignal(false);
  const [thoughtText, setThoughtText] = createSignal('');
  const [agentText, setAgentText] = createSignal('');
  const [lastPrompt, setLastPrompt] = createSignal('');
  const [approvalQueue, setApprovalQueue] = createSignal<PendingApproval[]>([]);

  let sandbox: SandboxClient | undefined;
  let codex: CodexRpcClient | undefined;
  let captureHandle: ChartCaptureHandle | undefined;
  let fileInputRef: HTMLInputElement | undefined;
  let rafHandle: number | null = null;
  let lastThreadSyncedCode: string | null = null;
  let pendingCacheKey: string | null = null;
  let finalAnswerText: string | null = null;
  const promptResponseCache = new Map<string, { thought: string; agent: string }>();

  const execution = createExecutionController({
    ensureDatasetsForCode: async (source) => {
      let currentDatasets = loadedDatasets();
      let missing = findMissingDatasetKeys(
        source,
        new Set(currentDatasets.map((d) => d.key)),
      );
      if (missing.length > 0 && availableDataFiles().length > 0) {
        const dismissed = loadDismissedDataFiles();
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
            currentDatasets = loadedDatasets();
            setDatasetsNotice(
              `Auto-loaded ${fetched.map((d) => `datasets.${d.key}`).join(', ')}`,
            );
            missing = findMissingDatasetKeys(
              source,
              new Set(currentDatasets.map((d) => d.key)),
            );
          }
        }
      }
      return { datasets: currentDatasets, missingKeys: missing };
    },
    runSandbox: async (req) => {
      if (!sandbox) {
        return {
          ok: false,
          kind: 'runtime',
          error: 'Sandbox worker is not initialized.',
          logs: [],
          stats: { transpileMs: 0, evalMs: 0, cacheHit: false },
        };
      }
      return sandbox.run(req);
    },
  });

  function persistCodexPrefs(
    nextModel = selectedModel(),
    nextEffort = selectedEffort(),
    nextCache = contextCacheEnabled(),
  ): void {
    saveCodexPrefs({
      model: nextModel,
      effort: nextEffort,
      contextCacheEnabled: nextCache,
    });
  }

  function handleSelectModel(nextModel: string): void {
    const resolved = resolveModelAndEffort(models(), {
      model: nextModel,
      effort: selectedEffort(),
      contextCacheEnabled: contextCacheEnabled(),
    });
    setSelectedModel(resolved.model);
    setSelectedEffort(resolved.effort);
    persistCodexPrefs(resolved.model, resolved.effort, contextCacheEnabled());
  }

  function handleSelectEffort(nextEffort: string): void {
    setSelectedEffort(nextEffort);
    persistCodexPrefs(selectedModel(), nextEffort, contextCacheEnabled());
  }

  function handleToggleContextCache(enabled: boolean): void {
    setContextCacheEnabled(enabled);
    persistCodexPrefs(selectedModel(), selectedEffort(), enabled);
  }

  function persistCurrentDraft(sourceId: string, nextCode: string, nextParams: ParamValues): void {
    saveActiveDraft({ sourceId, code: nextCode, params: nextParams });
  }

  function currentSourceId(): string {
    if (activeHistoryId()) return `history:${activeHistoryId()}`;
    if (activePresetId()) return `preset:${activePresetId()}`;
    return 'custom';
  }

  function flashNotice(msg: string): void {
    setHistoryNotice(msg);
    setTimeout(() => {
      if (historyNotice() === msg) setHistoryNotice('');
    }, 3000);
  }

  function toggleTheme(): void {
    const next = getNextThemeMode(themeMode());
    setThemeMode(next);
    applyTheme(next);
  }

  async function executeCell(
    source = code(),
    values = paramValues(),
    forceReset = false,
  ): Promise<void> {
    if (!sandbox) return;
    await execution.execute(source, values, { forceReset });
  }

  function scheduleParamRun(): void {
    if (rafHandle !== null) return;
    rafHandle = requestAnimationFrame(() => {
      rafHandle = null;
      void executeCell(code(), paramValues(), false);
    });
  }

  function handleCodeChange(nextCode: string): void {
    setCode(nextCode);
    const nextSpecs = parseParamSpecs(nextCode);
    const nextValues = mergeParamValues(nextSpecs, paramValues());
    setParamSpecs(nextSpecs);
    setParamValues(nextValues);
    persistCurrentDraft(currentSourceId(), nextCode, nextValues);
  }

  function handleParamChange(name: string, value: ParamValue): void {
    const next = { ...paramValues(), [name]: value };
    setParamValues(next);
    persistCurrentDraft(currentSourceId(), code(), next);
    scheduleParamRun();
  }

  function handleResetParams(): void {
    const defaults = mergeParamValues(paramSpecs(), {});
    setParamValues(defaults);
    persistCurrentDraft(currentSourceId(), code(), defaults);
    void executeCell(code(), defaults);
  }

  function selectPreset(preset: NotebookPreset): void {
    setActivePresetId(preset.id);
    setActiveHistoryId('');
    const nextSpecs = parseParamSpecs(preset.code);
    const defaults = mergeParamValues(nextSpecs, {});
    setCode(preset.code);
    setParamSpecs(nextSpecs);
    setParamValues(defaults);
    persistCurrentDraft(`preset:${preset.id}`, preset.code, defaults);

    if (preset.blank || !preset.code.trim()) {
      execution.clear();
      return;
    }
    void executeCell(preset.code, defaults, true);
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
    persistCurrentDraft(`history:${item.id}`, item.code, merged);
    void executeCell(item.code, merged, true);
  }

  function handleSaveCurrentToHistory(): void {
    const currentCode = code().trim();
    if (!currentCode) return;
    const defaultTitle =
      lastPrompt().slice(0, 48).trim() ||
      `Experiment ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const { saved, history: nextHistory } = saveExperimentToHistory({
      title: defaultTitle,
      code: code(),
      params: paramValues(),
      prompt: lastPrompt() || undefined,
      source: 'manual',
    });
    setHistory(nextHistory);
    setActivePresetId('');
    setActiveHistoryId(saved.id);
    persistCurrentDraft(`history:${saved.id}`, saved.code, saved.params);
    flashNotice(`Saved "${saved.title}"`);
  }

  function handleDeleteActiveHistory(): void {
    const id = activeHistoryId();
    if (!id) return;
    const next = deleteExperimentFromHistory(id);
    setHistory(next);
    setActiveHistoryId('');
    flashNotice('Removed from history');
  }

  async function handleImportJsonFile(file: File): Promise<void> {
    try {
      const text = await file.text();
      const imported = parseImportedSnapshotJson(text, file.name);
      const nextSpecs = parseParamSpecs(imported.code);
      const merged = mergeParamValues(nextSpecs, imported.params);
      const { saved, history: nextHistory } = saveExperimentToHistory({
        title: imported.title,
        code: imported.code,
        params: merged,
        source: 'import',
      });
      setHistory(nextHistory);
      setActivePresetId('');
      setActiveHistoryId(saved.id);
      setCode(saved.code);
      setParamSpecs(nextSpecs);
      setParamValues(merged);
      persistCurrentDraft(`history:${saved.id}`, saved.code, merged);
      void executeCell(saved.code, merged, true);
      flashNotice(`Imported "${saved.title}"`);
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Import failed');
    }
  }

  async function refreshAvailableDataFiles(): Promise<DataFileEntry[]> {
    try {
      const res = await fetch(DATA_LIST_PATH);
      if (!res.ok) return [];
      const json = (await res.json()) as { files?: DataFileEntry[] };
      if (Array.isArray(json.files)) {
        setAvailableDataFiles(json.files);
        return json.files;
      }
    } catch {
      // /__data/list unavailable on static host — upload picker still works
    }
    return [];
  }

  async function fetchAndParseDataFiles(entries: DataFileEntry[]): Promise<LoadedDataset[]> {
    const parsed: LoadedDataset[] = [];
    await Promise.all(
      entries.map(async (entry) => {
        try {
          const res = await fetch(
            `${DATA_FILE_PATH}?name=${encodeURIComponent(entry.name)}`,
          );
          if (!res.ok) return;
          const text = await res.text();
          parsed.push(parseDatasetFile(text, entry.name));
        } catch {
          // ignore individual file fetch/parse failures during startup auto-load
        }
      }),
    );
    return parsed;
  }

  async function initLocalDatasetsAndRun(): Promise<void> {
    const files = await refreshAvailableDataFiles();
    const toLoad = selectAutoLoadDataFiles(files, loadDismissedDataFiles());
    if (toLoad.length > 0) {
      setDatasetsLoading(true);
      try {
        const parsed = await fetchAndParseDataFiles(toLoad);
        if (parsed.length > 0) {
          setLoadedDatasets((prev) => {
            const byKey = new Map(prev.map((d) => [d.key, d]));
            for (const ds of parsed) byKey.set(ds.key, ds);
            return Array.from(byKey.values());
          });
          setDatasetsNotice(
            `Auto-loaded ${parsed.length} dataset${parsed.length === 1 ? '' : 's'} from data/`,
          );
        }
      } finally {
        setDatasetsLoading(false);
      }
    }
    void executeCell();
  }

  function upsertDataset(ds: LoadedDataset): void {
    setLoadedDatasets((prev) => [
      ds,
      ...prev.filter((item) => item.key !== ds.key),
    ]);
    setDatasetsNotice(`Loaded datasets.${ds.key} (${ds.rowCount} rows)`);
    void executeCell();
  }

  async function handleLoadFromDataDir(filename: string): Promise<void> {
    setDatasetsLoading(true);
    setDatasetsNotice('');
    try {
      const res = await fetch(
        `${DATA_FILE_PATH}?name=${encodeURIComponent(filename)}`,
      );
      if (!res.ok) throw new Error(`Failed to read data/${filename}`);
      const text = await res.text();
      const ds = parseDatasetFile(text, filename);
      const dismissed = loadDismissedDataFiles();
      if (dismissed.delete(filename)) {
        saveDismissedDataFiles(dismissed);
      }
      upsertDataset(ds);
    } catch (err) {
      setDatasetsNotice(err instanceof Error ? err.message : 'Load failed');
    } finally {
      setDatasetsLoading(false);
    }
  }

  async function handleUploadDatasetFile(file: File): Promise<void> {
    setDatasetsLoading(true);
    setDatasetsNotice('');
    try {
      const text = await file.text();
      const ds = parseDatasetFile(text, file.name);
      upsertDataset(ds);
    } catch (err) {
      setDatasetsNotice(err instanceof Error ? err.message : 'Parse failed');
    } finally {
      setDatasetsLoading(false);
    }
  }

  function handleRemoveDataset(key: string): void {
    const existing = loadedDatasets().find((d) => d.key === key);
    if (existing) {
      const dismissed = loadDismissedDataFiles();
      dismissed.add(existing.filename);
      saveDismissedDataFiles(dismissed);
    }
    setLoadedDatasets((prev) => prev.filter((d) => d.key !== key));
    setDatasetsNotice(`Removed datasets.${key}`);
    void executeCell();
  }

  async function handleConnectCodex(): Promise<void> {
    if (!codex) return;
    const targetUrl = buildCodexConnectionUrl({
      wsUrl: wsUrl(),
      useDevBridge: useDevBridge(),
      locationProtocol: window.location.protocol,
      locationHost: window.location.host,
    });
    try {
      await codex.connect(targetUrl);
      lastThreadSyncedCode = null;
      try {
        const fetched = await codex.listModels();
        setModels(fetched);
        const resolved = resolveModelAndEffort(fetched, loadCodexPrefs());
        setSelectedModel(resolved.model);
        setSelectedEffort(resolved.effort);
        persistCodexPrefs(resolved.model, resolved.effort, contextCacheEnabled());
      } catch {
        // model/list optional if server disables it
      }
    } catch (err) {
      setConnectionState('error');
      setConnectionMessage(err instanceof Error ? err.message : String(err));
    }
  }

  function handleDisconnectCodex(): void {
    codex?.disconnect();
    lastThreadSyncedCode = null;
    setStreaming(false);
  }

  function applyAgentResponse(fullMarkdown: string, promptLabel: string): void {
    const extracted = extractCodeBlock(fullMarkdown);
    if (!extracted) {
      flashNotice('Codex replied without an extractable TypeScript code block — inspect Agent Stream.');
      return;
    }
    lastThreadSyncedCode = extracted;
    const nextSpecs = parseParamSpecs(extracted);
    const nextValues = mergeParamValues(nextSpecs, paramValues());
    const autoTitle =
      promptLabel.slice(0, 52).trim() ||
      `Agent Chart (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
    const { saved, history: nextHistory } = saveExperimentToHistory({
      title: autoTitle,
      code: extracted,
      params: nextValues,
      prompt: promptLabel || undefined,
      source: 'agent',
    });
    setHistory(nextHistory);
    setActivePresetId('');
    setActiveHistoryId(saved.id);
    setCode(extracted);
    setParamSpecs(nextSpecs);
    setParamValues(nextValues);
    persistCurrentDraft(`history:${saved.id}`, extracted, nextValues);
    void executeCell(extracted, nextValues);
    flashNotice(`Auto-saved "${saved.title}"`);
  }

  async function handleSubmitPrompt(prompt: string, forceIncludeCode = false): Promise<void> {
    if (!codex) return;
    setLastPrompt(prompt);
    setCacheHitNotice('');

    const current = code();
    const datasetsCtx = formatDatasetsForPrompt(loadedDatasets());
    const cacheKey = buildPromptCacheKey({
      prompt: datasetsCtx ? `${prompt}\n${datasetsCtx}` : prompt,
      code: current,
      model: selectedModel(),
      effort: selectedEffort(),
    });

    if (contextCacheEnabled() && !forceIncludeCode) {
      const cached = promptResponseCache.get(cacheKey);
      if (cached) {
        setThoughtText(cached.thought);
        setAgentText(cached.agent);
        setCacheHitNotice('Local cache hit');
        applyAgentResponse(cached.agent, prompt);
        return;
      }
    }

    const codeChangedSinceLastTurn = current !== lastThreadSyncedCode;
    const includeCode =
      forceIncludeCode || !contextCacheEnabled() || codeChangedSinceLastTurn;

    pendingCacheKey = cacheKey;
    finalAnswerText = null;
    setThoughtText('');
    setAgentText('');
    setStreaming(true);
    try {
      await codex.sendPrompt(prompt, {
        currentCode: current || undefined,
        includeCode,
        datasetsContext: datasetsCtx || undefined,
        model: selectedModel() || undefined,
        effort: selectedEffort() || undefined,
        summary: 'concise',
      });
      if (includeCode && current) {
        lastThreadSyncedCode = current;
      }
    } catch (err) {
      setStreaming(false);
      pendingCacheKey = null;
      setConnectionMessage(err instanceof Error ? err.message : String(err));
    }
  }

  function handleAskCodexFix(): void {
    const err = execution.error();
    if (!err) return;
    const fixPrompt = `The previous cell failed with a ${err.kind} error: "${err.message}". Please fix the TypeScript cell so it exports a synchronous \`export function render(params)\` returning a valid JSON-serializable ECharts option while preserving all data.`;
    void handleSubmitPrompt(fixPrompt, true);
  }

  function handleApprovalDecision(decision: ApprovalDecision): void {
    const [first, ...rest] = approvalQueue();
    if (!first || !codex) return;
    codex.respondApproval(first, decision);
    setApprovalQueue(rest);
  }

  onMount(() => {
    applyTheme(themeMode());
    sandbox = new SandboxClient({ watchdogMs: 2500 });
    codex = new CodexRpcClient({
      onStateChange: (state, msg) => {
        setConnectionState(state);
        if (msg !== undefined) setConnectionMessage(msg);
      },
      onReasoningDelta: (delta) => {
        setThoughtText((prev) => prev + delta);
      },
      onAgentDelta: (delta) => {
        setAgentText((prev) => prev + delta);
      },
      onAgentMessageCompleted: (item) => {
        if (item.phase === 'final_answer' || !finalAnswerText) {
          finalAnswerText = item.text;
        }
      },
      onTurnCompleted: (status) => {
        setStreaming(false);
        const fullText = agentText();
        const preferred =
          finalAnswerText && extractCodeBlock(finalAnswerText)
            ? finalAnswerText
            : fullText;
        finalAnswerText = null;
        if (status !== 'completed') {
          pendingCacheKey = null;
          flashNotice(`Codex turn ${status} — cell unchanged.`);
          return;
        }
        if (pendingCacheKey && contextCacheEnabled() && fullText) {
          promptResponseCache.set(pendingCacheKey, {
            thought: thoughtText(),
            agent: fullText,
          });
        }
        pendingCacheKey = null;
        applyAgentResponse(preferred, lastPrompt());
      },
      onApprovalRequest: (approval) => {
        setApprovalQueue((prev) => [...prev, approval]);
      },
      onServerError: (msg) => {
        setStreaming(false);
        setConnectionMessage(`Server error: ${msg}`);
      },
    });
    void initLocalDatasetsAndRun();
  });

  onCleanup(() => {
    if (rafHandle !== null) cancelAnimationFrame(rafHandle);
    sandbox?.dispose();
    codex?.disconnect();
  });

  return (
    <div class="min-h-screen flex flex-col bg-base-300 text-base-content overflow-x-auto overflow-y-auto">
      <header class="navbar sticky top-0 z-20 bg-base-100/95 backdrop-blur border-b border-base-content/10 min-h-12 px-4 gap-2 flex-wrap">
        <div class="flex items-center gap-2 shrink-0">
          <span class="font-bold tracking-tight text-primary text-base">jupyter-js</span>
        </div>

        <div class="flex-1 flex flex-wrap items-center justify-end gap-2">
          {/* Presets dropdown */}
          <select
            class="select select-bordered select-xs max-w-48"
            aria-label="Select preset"
            value={activePresetId()}
            onChange={(e) => {
              const found = NOTEBOOK_PRESETS.find((p) => p.id === e.currentTarget.value);
              if (found) selectPreset(found);
            }}
          >
            <option value="" disabled>
              Presets...
            </option>
            <For each={NOTEBOOK_PRESETS}>
              {(preset) => <option value={preset.id}>{preset.title}</option>}
            </For>
          </select>

          {/* Work History dropdown */}
          <select
            class="select select-bordered select-xs max-w-56"
            aria-label="Select saved work history"
            value={activeHistoryId()}
            onChange={(e) => {
              if (e.currentTarget.value) selectHistoryItem(e.currentTarget.value);
            }}
          >
            <option value="">
              {history().length > 0 ? `History (${history().length})...` : 'History (empty)'}
            </option>
            <For each={history()}>
              {(item) => (
                <option value={item.id}>
                  {item.title}
                </option>
              )}
            </For>
          </select>

          <button
            type="button"
            class="btn btn-ghost btn-xs border border-base-content/15"
            title="Save current experiment to History"
            disabled={!code().trim()}
            onClick={handleSaveCurrentToHistory}
          >
            Save
          </button>

          <button
            type="button"
            class="btn btn-ghost btn-xs border border-base-content/15"
            title="Import a .snapshot.json file into History"
            onClick={() => fileInputRef?.click()}
          >
            Import .json
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            class="hidden"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              if (file) void handleImportJsonFile(file);
              e.currentTarget.value = '';
            }}
          />

          <Show when={activeHistoryId()}>
            <button
              type="button"
              class="btn btn-ghost btn-xs text-error"
              title="Delete selected item from History"
              onClick={handleDeleteActiveHistory}
            >
              Delete
            </button>
          </Show>

          <Show when={historyNotice()}>
            <span class="text-[11px] font-mono opacity-75">{historyNotice()}</span>
          </Show>
        </div>

        <button
          type="button"
          class="btn btn-ghost btn-xs gap-1 shrink-0 border border-base-content/15"
          title="Switch light / dark color mode"
          onClick={toggleTheme}
        >
          <span aria-hidden="true">{themeMode() === 'dark' ? '☀️' : '🌙'}</span>
          <span class="hidden sm:inline text-xs">
            {themeMode() === 'dark' ? 'Light' : 'Dark'}
          </span>
        </button>
      </header>

      <main class="flex-1 w-full max-w-7xl mx-auto p-4 flex flex-col gap-4 overflow-x-auto">
        {/* 1. Top: Visualization + Parametric Controls (Open by default) */}
        <AccordionSection
          title="Visualization"
          defaultOpen={true}
          headerRight={
            <Show when={timelineStatus().hasTimeline}>
              <div class="flex items-center gap-2">
                <Show when={timelineStatus().label}>
                  <span class="badge badge-ghost badge-xs font-mono">
                    {timelineStatus().label} · {timelineStatus().index + 1}/{timelineStatus().total}
                  </span>
                </Show>
                <button
                  type="button"
                  class="btn btn-primary btn-xs gap-1"
                  onClick={() => captureHandle?.toggleTimelinePlay()}
                >
                  <span aria-hidden="true">{timelineStatus().playing ? '⏸' : '▶'}</span>
                  <span>{timelineStatus().playing ? 'Pause' : 'Play'}</span>
                </button>
              </div>
            </Show>
          }
        >
          <Show when={execution.missingDatasetKeys().length > 0}>
            <div class="alert alert-info rounded-none text-xs py-2 px-3 border-b border-info/30 flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <span class="badge badge-neutral badge-xs uppercase font-mono">
                  dataset
                </span>
                <span class="font-mono">
                  Cell references unloaded dataset{execution.missingDatasetKeys().length === 1 ? '' : 's'}:{' '}
                  {execution.missingDatasetKeys().map((k) => `datasets.${k}`).join(', ')}.
                </span>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <For
                  each={availableDataFiles().filter((entry) =>
                    execution.missingDatasetKeys().includes(toDatasetKey(entry.name)),
                  )}
                >
                  {(entry) => (
                    <button
                      type="button"
                      class="btn btn-xs btn-secondary"
                      disabled={datasetsLoading()}
                      onClick={() => void handleLoadFromDataDir(entry.name)}
                    >
                      Load {entry.name}
                    </button>
                  )}
                </For>
              </div>
            </div>
          </Show>
          <EChartCanvas
            payload={execution.payload()}
            themeMode={themeMode()}
            renderKey={execution.renderKey()}
            error={execution.error()}
            onCaptureReady={(handle) => {
              captureHandle = handle;
            }}
            onTimelineStatusChange={setTimelineStatus}
            onRenderError={execution.setRenderError}
          />
          <ParamControls
            specs={paramSpecs()}
            values={paramValues()}
            onChange={handleParamChange}
            onReset={handleResetParams}
          />
        </AccordionSection>

        {/* 1b. Collapsible Export Snapshot Section (Collapsed by default) */}
        <AccordionSection
          title="Export Snapshot"
          defaultOpen={false}
        >
          <ExportBar
            payload={execution.payload()}
            themeMode={themeMode()}
            params={paramValues()}
            code={code()}
            hasTimeline={timelineStatus().hasTimeline}
            captureHandle={() => captureHandle}
          />
        </AccordionSection>

        {/* 1c. Collapsible Local Datasets Section (Collapsed by default) */}
        <AccordionSection
          title="Local Datasets"
          defaultOpen={false}
          headerRight={
            <Show when={loadedDatasets().length > 0 || availableDataFiles().length > 0}>
              <span class="badge badge-ghost badge-xs font-mono">
                {loadedDatasets().length} loaded
                <Show when={availableDataFiles().length > 0}>
                  {` · ${availableDataFiles().length} in data/`}
                </Show>
              </span>
            </Show>
          }
        >
          <DatasetsPanel
            datasets={loadedDatasets()}
            availableFiles={availableDataFiles()}
            loading={datasetsLoading()}
            notice={datasetsNotice()}
            onRefreshAvailable={() => void refreshAvailableDataFiles()}
            onLoadFromDataDir={(name) => void handleLoadFromDataDir(name)}
            onUploadFile={(file) => void handleUploadDatasetFile(file)}
            onRemoveDataset={handleRemoveDataset}
          />
        </AccordionSection>

        {/* 2. Middle: CodeMirror Editor (Collapsed by default) */}
        <AccordionSection
          title="Notebook Code Cell"
          badge="TS"
          badgeClass="badge-primary"
          defaultOpen={false}
          headerRight={
            <>
              <Show when={execution.stats()}>
                {(st) => (
                  <span class="badge badge-ghost badge-xs font-mono">
                    {st().cacheHit ? 'cached' : `ts ${st().transpileMs}ms`} · wasm {st().evalMs}ms
                  </span>
                )}
              </Show>
              <button
                type="button"
                class="btn btn-error btn-xs gap-1"
                disabled={execution.running()}
                onClick={() => void executeCell(code(), paramValues(), true)}
              >
                <Show when={execution.running()} fallback={<span>Run</span>}>
                  <span class="loading loading-spinner loading-xs" />
                  <span>Running</span>
                </Show>
                <kbd class="kbd kbd-xs bg-error-content/20 text-error-content border-none">
                  ⇧↵
                </kbd>
              </button>
            </>
          }
        >
          <CodeCell
            code={code()}
            themeMode={themeMode()}
            onChange={handleCodeChange}
            onRun={() => void executeCell(code(), paramValues(), true)}
            error={execution.error()}
            logs={execution.logs()}
          />
        </AccordionSection>

        {/* 3. Bottom: Agent Prompt + Nested Compact Codex Setup (Open by default) */}
        <AccordionSection
          title="Agent Prompt"
          badge="Codex"
          badgeClass="badge-neutral"
          defaultOpen={true}
        >
          <AgentPromptBar
            wsUrl={wsUrl()}
            onWsUrlChange={setWsUrl}
            useDevBridge={useDevBridge()}
            onToggleDevBridge={setUseDevBridge}
            connectionState={connectionState()}
            connectionMessage={connectionMessage()}
            onConnect={() => void handleConnectCodex()}
            onDisconnect={handleDisconnectCodex}
            models={models()}
            selectedModel={selectedModel()}
            onSelectModel={handleSelectModel}
            selectedEffort={selectedEffort()}
            onSelectEffort={handleSelectEffort}
            contextCacheEnabled={contextCacheEnabled()}
            onToggleContextCache={handleToggleContextCache}
            streaming={streaming()}
            thoughtText={thoughtText()}
            agentText={agentText()}
            lastPrompt={lastPrompt()}
            cacheHitNotice={cacheHitNotice()}
            sandboxError={execution.error()}
            onSubmitPrompt={(p) => void handleSubmitPrompt(p)}
            onAskCodexFix={handleAskCodexFix}
            onInterrupt={() => void codex?.interruptTurn()}
          />
        </AccordionSection>
      </main>

      <ApprovalModal
        approval={approvalQueue()[0] ?? null}
        onDecision={handleApprovalDecision}
      />
    </div>
  );
};
