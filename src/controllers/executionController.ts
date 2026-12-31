import { createSignal, type Accessor } from 'solid-js';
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

export interface ExecutionError {
  kind: SandboxErrorKind;
  message: string;
}

export interface ExecutionControllerDeps {
  ensureDatasetsForCode: (
    source: string,
  ) => Promise<{ datasets: LoadedDataset[]; missingKeys: string[] }>;
  runSandbox: (request: SandboxRunRequest) => Promise<ExecutionResult>;
}

export interface ExecuteOptions {
  forceReset?: boolean;
}

export interface ExecutionController {
  payload: Accessor<ChartPayload | null>;
  renderKey: Accessor<string>;
  running: Accessor<boolean>;
  stats: Accessor<SandboxStats | null>;
  logs: Accessor<string[]>;
  error: Accessor<ExecutionError | null>;
  missingDatasetKeys: Accessor<string[]>;
  execute: (
    source: string,
    values: ParamValues,
    options?: ExecuteOptions,
  ) => Promise<void>;
  clear: () => void;
  setRenderError: (message: string | null) => void;
}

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
