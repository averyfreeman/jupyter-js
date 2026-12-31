/**
 * Headless SolidJS controller coordinating async dataset resolution, QuickJS sandbox runs,
 * monotonic run generation tokens, and canonical ECharts `renderKey` derivation (ADR 0005).
 *
 * @module
 */
import { batch, createSignal, type Accessor } from 'solid-js';
import { toSandboxDatasetsMap } from '../lib/datasetParser';
import type { LoadedDataset } from '../types/dataset';
import type { ParamValues } from '../types/params';
import type {
  ChartPayload,
  ExecutionResult,
  SandboxErrorKind,
  SandboxRunRequest,
  SandboxStats,
} from '../types/sandbox';

/** Categorized execution or ECharts rendering error displayed in the UI banner. */
export interface ExecutionError {
  /** Error category badge (`transpile`, `runtime`, `interrupt`, `watchdog_timeout`, `serialization`). */
  kind: SandboxErrorKind;
  /** Human-readable error explanation. */
  message: string;
}

/** Injectable dependencies for {@link createExecutionController}. */
export interface ExecutionControllerDeps {
  /** Resolves loaded/eligible datasets and reports any remaining missing `datasets.<key>` references. */
  ensureDatasetsForCode: (
    source: string,
  ) => Promise<{ datasets: LoadedDataset[]; missingKeys: string[] }>;
  /** Executes the cell inside the QuickJS Web Worker sandbox. */
  runSandbox: (request: SandboxRunRequest) => Promise<ExecutionResult>;
}

/** Per-invocation options for {@link ExecutionController.execute}. */
export interface ExecuteOptions {
  /** When `true` (e.g. explicit Run click or preset switch), forces a fresh `renderKey` (`notMerge: true`). */
  forceReset?: boolean;
}

/** Reactive state and actions exposed by {@link createExecutionController}. */
export interface ExecutionController {
  /** Latest valid chart payload from QuickJS, or `null` on blank canvas. */
  payload: Accessor<ChartPayload | null>;
  /** Canonical render identity string controlling ECharts `notMerge` behavior. */
  renderKey: Accessor<string>;
  /** `true` while the latest run generation is resolving datasets or executing in QuickJS. */
  running: Accessor<boolean>;
  /** Transpile and WASM evaluation timing telemetry for the last settled run. */
  stats: Accessor<SandboxStats | null>;
  /** Captured `console.log`/`warn`/`info` lines from the last settled run. */
  logs: Accessor<string[]>;
  /** Active sandbox or ECharts render error, or `null` when healthy. */
  error: Accessor<ExecutionError | null>;
  /** Dataset keys referenced in cell code that are not currently loaded. */
  missingDatasetKeys: Accessor<string[]>;
  /** Runs `source` with `values`, ignoring results from superseded older generations. */
  execute: (
    source: string,
    values: ParamValues,
    options?: ExecuteOptions,
  ) => Promise<void>;
  /** Cancels in-flight generations and resets all execution signals to an empty state. */
  clear: () => void;
  /** Records an ECharts render failure into the shared `error` signal. */
  setRenderError: (message: string | null) => void;
}

/**
 * Computes a collision-free render identity string from cell source code, loaded dataset
 * signatures (`key:rowCount:columns`), and an explicit reset nonce.
 *
 * @param code - Active Notebook Cell source code.
 * @param datasets - Active loaded datasets.
 * @param resetNonce - Optional counter incremented on explicit Run / preset switches.
 * @returns Canonical key compared by `EChartCanvas` to decide `notMerge`.
 */
export function computeRenderKey(
  code: string,
  datasets: LoadedDataset[],
  resetNonce = 0,
): string {
  const dsSignature = datasets
    .map((d) => `${d.key}:${d.rowCount}:${d.columns.length}`)
    .sort()
    .join('|');
  return `${resetNonce}\0${dsSignature}\0${code}`;
}

/**
 * Creates a headless execution controller with monotonic run-generation guarding so
 * out-of-order async dataset fetches never overwrite newer chart results or prematurely
 * clear the `running` spinner.
 *
 * @param deps - Injectable dataset resolver and sandbox runner.
 * @returns Reactive {@link ExecutionController} handle.
 */
export function createExecutionController(
  deps: ExecutionControllerDeps,
): ExecutionController {
  const [payload, setPayload] = createSignal<ChartPayload | null>(null);
  const [renderKey, setRenderKey] = createSignal<string>('');
  const [running, setRunning] = createSignal<boolean>(false);
  const [stats, setStats] = createSignal<SandboxStats | null>(null);
  const [logs, setLogs] = createSignal<string[]>([]);
  const [error, setError] = createSignal<ExecutionError | null>(null);
  const [missingDatasetKeys, setMissingDatasetKeys] = createSignal<string[]>([]);

  let generation = 0;
  let resetNonce = 0;

  function clear(): void {
    generation++;
    setPayload(null);
    setRenderKey('');
    setRunning(false);
    setStats(null);
    setLogs([]);
    setError(null);
    setMissingDatasetKeys([]);
  }

  function setRenderError(message: string | null): void {
    if (message) {
      setError({ kind: 'runtime', message: `ECharts render error: ${message}` });
    }
  }

  async function execute(
    source: string,
    values: ParamValues,
    options: ExecuteOptions = {},
  ): Promise<void> {
    const gen = ++generation;
    if (!source.trim()) {
      setPayload(null);
      setRenderKey('');
      setError(null);
      setLogs([]);
      setStats(null);
      setMissingDatasetKeys([]);
      setRunning(false);
      return;
    }

    setRunning(true);
    try {
      const { datasets, missingKeys } = await deps.ensureDatasetsForCode(source);
      if (gen !== generation) return;
      setMissingDatasetKeys(missingKeys);

      const result = await deps.runSandbox({
        code: source,
        params: values,
        datasets: toSandboxDatasetsMap(datasets),
      });
      if (gen !== generation) return;

      batch(() => {
        setStats(result.stats);
        setLogs(result.logs);

        if (result.ok) {
          if (options.forceReset) {
            resetNonce++;
          }
          setError(null);
          setRenderKey(computeRenderKey(source, datasets, resetNonce));
          setPayload(result.payload);
        } else if (
          result.kind !== 'interrupt' ||
          !result.error.startsWith('Superseded')
        ) {
          setError({ kind: result.kind, message: result.error });
        }
      });
    } catch (err) {
      if (gen !== generation) return;
      setError({
        kind: 'runtime',
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      if (gen === generation) {
        setRunning(false);
      }
    }
  }

  return {
    payload,
    renderKey,
    running,
    stats,
    logs,
    error,
    missingDatasetKeys,
    execute,
    clear,
    setRenderError,
  };
}
