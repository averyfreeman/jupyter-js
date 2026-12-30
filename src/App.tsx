import { createSignal, For, onCleanup, onMount, Show, type Component } from 'solid-js';
import { AccordionSection } from './components/AccordionSection';
import { AgentPromptBar } from './components/AgentPromptBar';
import { ApprovalModal } from './components/ApprovalModal';
import { CodeCell } from './components/CodeCell';
import { ParamControls } from './components/ParamControls';
import { EChartCanvas } from './components/EChartCanvas';
import { CodexRpcClient } from './lib/codexRpc';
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
  ConnectionState,
  PendingApproval,
} from './types/codex';
import type { ParamSpec, ParamValue, ParamValues } from './types/params';
import type { ChartPayload, SandboxErrorKind, SandboxStats } from './types/sandbox';

export const App: Component = () => {
  const initialPreset = NOTEBOOK_PRESETS[0]!;
  const initialSpecs = parseParamSpecs(initialPreset.code);

  // Theme state
  const [themeMode, setThemeMode] = createSignal<ThemeMode>(getInitialTheme());

  // Notebook cell & sandbox state
  const [activePresetId, setActivePresetId] = createSignal<string>(initialPreset.id);
  const [code, setCode] = createSignal<string>(initialPreset.code);
  const [paramSpecs, setParamSpecs] = createSignal<ParamSpec[]>(initialSpecs);
  const [paramValues, setParamValues] = createSignal<ParamValues>(
    mergeParamValues(initialSpecs, {}),
  );
  const [payload, setPayload] = createSignal<ChartPayload | null>(null);
  const [running, setRunning] = createSignal(false);
  const [stats, setStats] = createSignal<SandboxStats | null>(null);
  const [logs, setLogs] = createSignal<string[]>([]);
  const [error, setError] = createSignal<{ kind: SandboxErrorKind; message: string } | null>(
    null,
  );

  // Codex app-server state
  const [wsUrl, setWsUrl] = createSignal('ws://127.0.0.1:4500');
  const [useDevBridge, setUseDevBridge] = createSignal(false);
  const [connectionState, setConnectionState] =
    createSignal<ConnectionState>('disconnected');
  const [connectionMessage, setConnectionMessage] = createSignal('');
  const [streaming, setStreaming] = createSignal(false);
  const [thoughtText, setThoughtText] = createSignal('');
  const [agentText, setAgentText] = createSignal('');
  const [approvalQueue, setApprovalQueue] = createSignal<PendingApproval[]>([]);

  let sandbox: SandboxClient | undefined;
  let codex: CodexRpcClient | undefined;
  let rafHandle: number | null = null;

  function toggleTheme(): void {
    const next = getNextThemeMode(themeMode());
    setThemeMode(next);
    applyTheme(next);
  }

  async function executeCell(source = code(), values = paramValues()): Promise<void> {
    if (!sandbox) return;
    if (!source.trim()) {
      setPayload(null);
      setError(null);
      setLogs([]);
      setStats(null);
      return;
    }

    setRunning(true);
    const result = await sandbox.run({ code: source, params: values });
    setRunning(false);
    setStats(result.stats);
    setLogs(result.logs);

    if (result.ok) {
      setError(null);
      setPayload(result.payload);
    } else if (result.error !== 'Superseded by newer execution request.') {
      setError({ kind: result.kind, message: result.error });
    }
  }

  function scheduleParamRun(): void {
    if (rafHandle !== null) return;
    rafHandle = requestAnimationFrame(() => {
      rafHandle = null;
      void executeCell();
    });
  }

  function handleCodeChange(nextCode: string): void {
    setCode(nextCode);
    const nextSpecs = parseParamSpecs(nextCode);
    setParamSpecs(nextSpecs);
    setParamValues((prev) => mergeParamValues(nextSpecs, prev));
  }

  function handleParamChange(name: string, value: ParamValue): void {
    setParamValues((prev) => ({ ...prev, [name]: value }));
    scheduleParamRun();
  }

  function handleResetParams(): void {
    const defaults = mergeParamValues(paramSpecs(), {});
    setParamValues(defaults);
    void executeCell(code(), defaults);
  }

  function selectPreset(preset: NotebookPreset): void {
    setActivePresetId(preset.id);
    const nextSpecs = parseParamSpecs(preset.code);
    const defaults = mergeParamValues(nextSpecs, {});
    setCode(preset.code);
    setParamSpecs(nextSpecs);
    setParamValues(defaults);
    setError(null);
    setLogs([]);

    if (preset.blank || !preset.code.trim()) {
      setPayload(null);
      setStats(null);
      return;
    }
    void executeCell(preset.code, defaults);
  }

  function resolveBridgeUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/__codex_bridge`;
  }

  async function handleConnectCodex(): Promise<void> {
    if (!codex) return;
    const targetUrl = useDevBridge() ? resolveBridgeUrl() : wsUrl().trim();
    try {
      await codex.connect(targetUrl);
    } catch (err) {
      setConnectionState('error');
      setConnectionMessage(err instanceof Error ? err.message : String(err));
    }
  }

  function handleDisconnectCodex(): void {
    codex?.disconnect();
    setStreaming(false);
  }

  async function handleSubmitPrompt(prompt: string): Promise<void> {
    if (!codex) return;
    setThoughtText('');
    setAgentText('');
    setStreaming(true);
    try {
      await codex.sendPrompt(prompt, code() || undefined);
    } catch (err) {
      setStreaming(false);
      setConnectionMessage(err instanceof Error ? err.message : String(err));
    }
  }

  function handleApprovalDecision(decision: ApprovalDecision): void {
    const [first, ...rest] = approvalQueue();
    if (!first || !codex) return;
    codex.respondApproval(first.id, decision);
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
      onTurnCompleted: () => {
        setStreaming(false);
        const extracted = extractCodeBlock(agentText());
        if (extracted) {
          setActivePresetId('agent-generated');
          const nextSpecs = parseParamSpecs(extracted);
          const nextValues = mergeParamValues(nextSpecs, paramValues());
          setCode(extracted);
          setParamSpecs(nextSpecs);
          setParamValues(nextValues);
          void executeCell(extracted, nextValues);
        }
      },
      onApprovalRequest: (approval) => {
        setApprovalQueue((prev) => [...prev, approval]);
      },
      onServerError: (msg) => {
        setStreaming(false);
        setConnectionMessage(`Server error: ${msg}`);
      },
    });
    void executeCell();
  });

  onCleanup(() => {
    if (rafHandle !== null) cancelAnimationFrame(rafHandle);
    sandbox?.dispose();
    codex?.disconnect();
  });

  return (
    <div class="min-h-screen flex flex-col bg-base-300 text-base-content overflow-x-auto overflow-y-auto">
      <header class="navbar sticky top-0 z-20 bg-base-100/95 backdrop-blur border-b border-base-content/10 min-h-12 px-4 gap-3">
        <div class="flex items-center gap-2 shrink-0">
          <span class="font-bold tracking-tight text-primary text-base">jupyter-js</span>
          <span class="badge badge-outline badge-xs font-mono opacity-75">
            QuickJS WASM
          </span>
        </div>

        <div class="flex-1 flex items-center justify-end gap-1.5 overflow-x-auto">
          <For each={NOTEBOOK_PRESETS}>
            {(preset) => (
              <button
                type="button"
                class={`btn btn-xs shrink-0 ${
                  activePresetId() === preset.id ? 'btn-primary' : 'btn-ghost'
                }`}
                title={preset.subtitle}
                onClick={() => selectPreset(preset)}
              >
                {preset.title}
              </button>
            )}
          </For>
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
          badge="ECharts 6"
          badgeClass="badge-secondary"
          defaultOpen={true}
          headerRight={
            <Show when={payload()?.kind === 'multi' && (payload() as { connect: boolean }).connect}>
              <span class="badge badge-accent badge-outline badge-xs font-mono">
                echarts.connect() linked
              </span>
            </Show>
          }
        >
          <EChartCanvas
            payload={payload()}
            themeMode={themeMode()}
            error={error()}
          />
          <ParamControls
            specs={paramSpecs()}
            values={paramValues()}
            onChange={handleParamChange}
            onReset={handleResetParams}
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
              <Show when={stats()}>
                {(st) => (
                  <span class="badge badge-ghost badge-xs font-mono">
                    {st().cacheHit ? 'cached' : `ts ${st().transpileMs}ms`} · wasm {st().evalMs}ms
                  </span>
                )}
              </Show>
              <button
                type="button"
                class="btn btn-primary btn-xs gap-1"
                disabled={running()}
                onClick={() => void executeCell()}
              >
                <Show when={running()} fallback={<span>Run</span>}>
                  <span class="loading loading-spinner loading-xs" />
                  <span>Running</span>
                </Show>
                <kbd class="kbd kbd-xs bg-primary-content/20 text-primary-content border-none">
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
            onRun={() => void executeCell()}
            error={error()}
            logs={logs()}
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
            streaming={streaming()}
            thoughtText={thoughtText()}
            agentText={agentText()}
            onSubmitPrompt={(p) => void handleSubmitPrompt(p)}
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
