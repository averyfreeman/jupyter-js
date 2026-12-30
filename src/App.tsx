import { createSignal, For, onCleanup, onMount, type Component } from 'solid-js';
import { CodeCell } from './components/CodeCell';
import { ParamControls } from './components/ParamControls';
import { EChartCanvas } from './components/EChartCanvas';
import { mergeParamValues, parseParamSpecs } from './lib/paramParser';
import { SandboxClient } from './lib/sandboxClient';
import { NOTEBOOK_PRESETS, type NotebookPreset } from './presets';
import type { ParamSpec, ParamValue, ParamValues } from './types/params';
import type { ChartPayload, SandboxErrorKind, SandboxStats } from './types/sandbox';

export const App: Component = () => {
  const initialPreset = NOTEBOOK_PRESETS[0]!;
  const initialSpecs = parseParamSpecs(initialPreset.code);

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

  let sandbox: SandboxClient | undefined;
  let rafHandle: number | null = null;

  async function executeCell(source = code(), values = paramValues()): Promise<void> {
    if (!sandbox) return;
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
    void executeCell(preset.code, defaults);
  }

  onMount(() => {
    sandbox = new SandboxClient({ watchdogMs: 2500 });
    void executeCell();
  });

  onCleanup(() => {
    if (rafHandle !== null) cancelAnimationFrame(rafHandle);
    sandbox?.dispose();
  });

  return (
    <div class="h-screen flex flex-col bg-base-300 text-base-content overflow-hidden">
      <header class="navbar bg-base-100 border-b border-base-content/10 min-h-12 px-4 gap-3">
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
                class={`btn btn-xs ${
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
      </header>

      <main class="flex-1 min-h-0 p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 overflow-hidden">
        <section class="lg:col-span-5 flex flex-col gap-3 min-h-0">
          <div class="flex-1 min-h-0">
            <CodeCell
              code={code()}
              onChange={handleCodeChange}
              onRun={() => void executeCell()}
              running={running()}
              stats={stats()}
              error={error()}
              logs={logs()}
            />
          </div>
          <ParamControls
            specs={paramSpecs()}
            values={paramValues()}
            onChange={handleParamChange}
            onReset={handleResetParams}
          />
        </section>

        <section class="lg:col-span-7 min-h-0">
          <EChartCanvas payload={payload()} />
        </section>
      </main>
    </div>
  );
};
