/**
 * Root `jupyter-js` SolidJS workspace shell composing the top navbar, collapsible
 * Visualization/Export/Datasets/Code/Agent sections, and the 4 headless controllers.
 *
 * @module
 */
import { createSignal, For, lazy, onCleanup, onMount, Show, Suspense, type Component } from 'solid-js';
import { AccordionSection } from './components/AccordionSection';
import { AgentPromptBar } from './components/AgentPromptBar';
import { ApprovalModal } from './components/ApprovalModal';
import { DatasetsPanel } from './components/DatasetsPanel';
import { EChartCanvas, type TimelineStatus } from './components/EChartCanvas';
import { ExportBar } from './components/ExportBar';
import { ParamControls } from './components/ParamControls';

const CodeCell = lazy(() =>
  import('./components/CodeCell').then((m) => ({ default: m.CodeCell })),
);
import { createCodexSession } from './controllers/codexSession';
import { createDatasetsController } from './controllers/datasetsController';
import { createExecutionController } from './controllers/executionController';
import { createHistoryController } from './controllers/historyController';
import { formatDatasetsForPrompt, toDatasetKey } from './lib/datasetParser';
import { extractCodeBlock } from './lib/paramParser';
import { SandboxClient } from './lib/sandboxClient';
import {
  applyTheme,
  getInitialTheme,
  getNextThemeMode,
  type ThemeMode,
} from './lib/theme';
import type { ChartCaptureHandle } from './lib/visualExporter';
import { NOTEBOOK_PRESETS } from './presets';

/** Root SolidJS application component for the `jupyter-js` interactive computational notebook. */
export const App: Component = () => {
  const [themeMode, setThemeMode] = createSignal<ThemeMode>(getInitialTheme());
  const [timelineStatus, setTimelineStatus] = createSignal<TimelineStatus>({
    hasTimeline: false,
    playing: false,
    index: 0,
    total: 0,
    label: '',
  });

  let sandbox: SandboxClient | undefined;
  let captureHandle: ChartCaptureHandle | undefined;
  let fileInputRef: HTMLInputElement | undefined;
  let rafHandle: number | null = null;
  let disposed = false;

  function cancelPendingParamRun(): void {
    if (rafHandle !== null) {
      cancelAnimationFrame(rafHandle);
      rafHandle = null;
    }
  }

  function scheduleParamRun(): void {
    if (rafHandle !== null) return;
    rafHandle = requestAnimationFrame(() => {
      rafHandle = null;
      if (disposed) return;
      void execution.execute(historyCtrl.code(), historyCtrl.paramValues(), {
        forceReset: false,
      });
    });
  }

  const datasetsCtrl = createDatasetsController({
    onDatasetsChanged: () => {
      void execution.execute(historyCtrl.code(), historyCtrl.paramValues(), {
        forceReset: false,
      });
    },
  });

  const execution = createExecutionController({
    ensureDatasetsForCode: (source) => datasetsCtrl.ensureDatasetsForCode(source),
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

  const historyCtrl = createHistoryController({
    presets: NOTEBOOK_PRESETS,
    onSelectionApplied: (nextCode, nextParams, opts) => {
      cancelPendingParamRun();
      if (opts.blank || !nextCode.trim()) {
        execution.clear();
        return;
      }
      void execution.execute(nextCode, nextParams, { forceReset: true });
    },
    onParamsEdited: () => {
      scheduleParamRun();
    },
  });

  const codexSession = createCodexSession({
    getCurrentCode: () => historyCtrl.code(),
    getDatasetsContext: () =>
      formatDatasetsForPrompt(datasetsCtrl.loadedDatasets()),
    getSandboxError: () => execution.error(),
    onAgentCodeReady: (markdown, promptLabel) => {
      const extracted = extractCodeBlock(markdown);
      if (!extracted) {
        historyCtrl.flashNotice(
          'Codex replied without an extractable TypeScript code block — inspect Agent Stream.',
        );
        return;
      }
      historyCtrl.applyAgentCode(extracted, promptLabel);
    },
    onNotice: (msg) => historyCtrl.flashNotice(msg),
  });

  function toggleTheme(): void {
    const next = getNextThemeMode(themeMode());
    setThemeMode(next);
    applyTheme(next);
  }

  async function handleImportJsonFile(file: File): Promise<void> {
    try {
      const text = await file.text();
      historyCtrl.importJsonText(text, file.name);
    } catch (err) {
      historyCtrl.flashNotice(err instanceof Error ? err.message : 'Import failed');
    }
  }

  onMount(() => {
    applyTheme(themeMode());
    sandbox = new SandboxClient({ watchdogMs: 2500 });
    void datasetsCtrl.initAutoLoad().then(() => {
      if (disposed) return;
      void execution.execute(historyCtrl.code(), historyCtrl.paramValues(), {
        forceReset: true,
      });
    });
  });

  onCleanup(() => {
    disposed = true;
    cancelPendingParamRun();
    sandbox?.dispose();
    codexSession.dispose();
    historyCtrl.dispose();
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
            value={historyCtrl.activePresetId()}
            onChange={(e) => {
              const found = NOTEBOOK_PRESETS.find((p) => p.id === e.currentTarget.value);
              if (found) historyCtrl.selectPreset(found);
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
            value={historyCtrl.activeHistoryId()}
            onChange={(e) => {
              if (e.currentTarget.value) historyCtrl.selectHistoryItem(e.currentTarget.value);
            }}
          >
            <option value="">
              {historyCtrl.history().length > 0
                ? `History (${historyCtrl.history().length})...`
                : 'History (empty)'}
            </option>
            <For each={historyCtrl.history()}>
              {(item) => <option value={item.id}>{item.title}</option>}
            </For>
          </select>

          <button
            type="button"
            class="btn btn-ghost btn-xs border border-base-content/15"
            title="Save current experiment to History"
            disabled={!historyCtrl.code().trim()}
            onClick={() => historyCtrl.saveCurrent(codexSession.lastPrompt())}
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

          <Show when={historyCtrl.activeHistoryId()}>
            <button
              type="button"
              class="btn btn-ghost btn-xs text-error"
              title="Delete selected item from History"
              onClick={() => historyCtrl.deleteActive()}
            >
              Delete
            </button>
          </Show>

          <Show when={historyCtrl.notice()}>
            <span class="text-[11px] font-mono opacity-75">{historyCtrl.notice()}</span>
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
        <Show when={datasetsCtrl.staticHostMode()}>
          <div class="alert alert-info text-xs py-2 px-3">
            <span>
              <strong>Offline / Static Demo Mode:</strong> QuickJS WASM, all presets, browser CSV/JSON uploads, History, and client-side exports work fully offline. Connect to a local <code class="font-mono">pnpm dev</code> server for <code class="font-mono">data/</code> auto-discovery and <code class="font-mono">codex app-server</code> generation.
            </span>
          </div>
        </Show>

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
                  Cell references unloaded dataset
                  {execution.missingDatasetKeys().length === 1 ? '' : 's'}:{' '}
                  {execution.missingDatasetKeys().map((k) => `datasets.${k}`).join(', ')}.
                </span>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <For
                  each={datasetsCtrl
                    .availableDataFiles()
                    .filter((entry) =>
                      execution.missingDatasetKeys().includes(toDatasetKey(entry.name)),
                    )}
                >
                  {(entry) => (
                    <button
                      type="button"
                      class="btn btn-xs btn-secondary"
                      disabled={datasetsCtrl.loading()}
                      onClick={() => void datasetsCtrl.loadFromDataDir(entry.name)}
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
            specs={historyCtrl.paramSpecs()}
            values={historyCtrl.paramValues()}
            onChange={historyCtrl.handleParamChange}
            onReset={historyCtrl.handleResetParams}
          />
        </AccordionSection>

        {/* 1b. Collapsible Export Snapshot Section (Collapsed by default) */}
        <AccordionSection title="Export Snapshot" defaultOpen={false}>
          <ExportBar
            payload={execution.payload()}
            themeMode={themeMode()}
            params={historyCtrl.paramValues()}
            code={historyCtrl.code()}
            hasTimeline={timelineStatus().hasTimeline}
            captureHandle={() => captureHandle}
          />
        </AccordionSection>

        {/* 1c. Collapsible Local Datasets Section (Collapsed by default) */}
        <AccordionSection
          title="Local Datasets"
          defaultOpen={false}
          headerRight={
            <Show
              when={
                datasetsCtrl.loadedDatasets().length > 0 ||
                datasetsCtrl.availableDataFiles().length > 0
              }
            >
              <span class="badge badge-ghost badge-xs font-mono">
                {datasetsCtrl.loadedDatasets().length} loaded
                <Show when={datasetsCtrl.availableDataFiles().length > 0}>
                  {` · ${datasetsCtrl.availableDataFiles().length} in data/`}
                </Show>
              </span>
            </Show>
          }
        >
          <DatasetsPanel
            datasets={datasetsCtrl.loadedDatasets()}
            availableFiles={datasetsCtrl.availableDataFiles()}
            loading={datasetsCtrl.loading()}
            notice={datasetsCtrl.notice()}
            onRefreshAvailable={() => void datasetsCtrl.refreshAvailable()}
            onLoadFromDataDir={(name) => void datasetsCtrl.loadFromDataDir(name)}
            onUploadFile={(file) => void datasetsCtrl.uploadFile(file)}
            onRemoveDataset={datasetsCtrl.removeDataset}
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
                onClick={() => {
                  cancelPendingParamRun();
                  void execution.execute(
                    historyCtrl.code(),
                    historyCtrl.paramValues(),
                    { forceReset: true },
                  );
                }}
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
          <Suspense
            fallback={
              <div class="p-4 text-xs font-mono opacity-60">
                Loading TypeScript editor…
              </div>
            }
          >
            <CodeCell
              code={historyCtrl.code()}
              themeMode={themeMode()}
              onChange={historyCtrl.handleCodeChange}
              onRun={() => {
                cancelPendingParamRun();
                void execution.execute(
                  historyCtrl.code(),
                  historyCtrl.paramValues(),
                  { forceReset: true },
                );
              }}
              error={execution.error()}
              logs={execution.logs()}
            />
          </Suspense>
        </AccordionSection>

        {/* 3. Bottom: Agent Prompt + Nested Compact Codex Setup (Open by default) */}
        <AccordionSection
          title="Agent Prompt"
          badge="Codex"
          badgeClass="badge-neutral"
          defaultOpen={true}
        >
          <AgentPromptBar
            wsUrl={codexSession.wsUrl()}
            onWsUrlChange={codexSession.setWsUrl}
            useDevBridge={codexSession.useDevBridge()}
            onToggleDevBridge={codexSession.setUseDevBridge}
            connectionState={codexSession.connectionState()}
            connectionMessage={codexSession.connectionMessage()}
            onConnect={() =>
              void codexSession.connect(
                window.location.protocol,
                window.location.host,
              )
            }
            onDisconnect={codexSession.disconnect}
            models={codexSession.models()}
            selectedModel={codexSession.selectedModel()}
            onSelectModel={codexSession.selectModel}
            selectedEffort={codexSession.selectedEffort()}
            onSelectEffort={codexSession.selectEffort}
            contextCacheEnabled={codexSession.contextCacheEnabled()}
            onToggleContextCache={codexSession.toggleContextCache}
            streaming={codexSession.streaming()}
            thoughtText={codexSession.thoughtText()}
            agentText={codexSession.agentText()}
            lastPrompt={codexSession.lastPrompt()}
            cacheHitNotice={codexSession.cacheHitNotice()}
            sandboxError={execution.error()}
            onSubmitPrompt={(p) => void codexSession.submitPrompt(p)}
            onAskCodexFix={codexSession.askFixError}
            onInterrupt={() => void codexSession.interrupt()}
          />
        </AccordionSection>
      </main>

      <ApprovalModal
        approval={codexSession.approvalQueue()[0] ?? null}
        onDecision={codexSession.decideApproval}
      />
    </div>
  );
};
