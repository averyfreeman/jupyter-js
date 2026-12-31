/**
 * Shared type contracts for the QuickJS WebAssembly sandbox runtime,
 * Web Worker messaging envelopes, and normalized ECharts chart payloads.
 *
 * @module
 */
import type { ParamValues } from './params';

/** Plain JSON-serializable Apache ECharts option object returned by a cell. */
export type EChartsOptionRecord = Record<string, unknown>;

/**
 * Normalized chart output produced by evaluating a Notebook Cell inside QuickJS.
 *
 * @remarks
 * Single-chart cells return a plain option (optionally paired with dynamic GeoJSON `maps`).
 * Multi-chart cells return `{ charts, connect }` to render side-by-side panels optionally
 * linked via `echarts.connect()`.
 */
export type ChartPayload =
  | {
      /** Discriminator for a single ECharts instance payload. */
      kind: 'single';
      /** ECharts option passed to `chart.setOption()`. */
      option: EChartsOptionRecord;
      /** Optional custom GeoJSON FeatureCollections keyed by map name. */
      maps?: Record<string, unknown>;
    }
  | {
      /** Discriminator for a multi-chart payload. */
      kind: 'multi';
      /** Ordered ECharts options rendered into separate slots. */
      charts: EChartsOptionRecord[];
      /** Whether to link the rendered ECharts instances via `echarts.connect()`. */
      connect: boolean;
      /** Optional custom GeoJSON FeatureCollections keyed by map name. */
      maps?: Record<string, unknown>;
    };

/** Performance telemetry recorded for a single sandbox evaluation. */
export interface SandboxStats {
  /** Time spent transpiling TypeScript to ES2022 JS via Sucrase, in milliseconds. */
  transpileMs: number;
  /** Time spent evaluating inside the QuickJS WASM VM, in milliseconds. */
  evalMs: number;
  /** `true` when transpilation was skipped because the cell source was unchanged. */
  cacheHit: boolean;
}

/** Category of failure returned when a Notebook Cell cannot produce a valid payload. */
export type SandboxErrorKind =
  | 'transpile'
  | 'runtime'
  | 'interrupt'
  | 'watchdog_timeout'
  | 'serialization';

/** Structured outcome of running a Notebook Cell in the QuickJS WASM sandbox. */
export type ExecutionResult =
  | {
      /** Indicates the cell evaluated and serialized cleanly. */
      ok: true;
      /** Normalized single- or multi-chart payload ready for ECharts. */
      payload: ChartPayload;
      /** Captured `console.log`/`warn`/`info` lines emitted during evaluation (max 100). */
      logs: string[];
      /** Transpile and evaluation timing statistics. */
      stats: SandboxStats;
    }
  | {
      /** Indicates evaluation failed or was terminated. */
      ok: false;
      /** Human-readable diagnostic error message. */
      error: string;
      /** Failure category used for UI badges and recovery behavior. */
      kind: SandboxErrorKind;
      /** Captured console lines emitted prior to failure. */
      logs: string[];
      /** Transpile and evaluation timing statistics. */
      stats: SandboxStats;
    };

/** Input payload posted from the main thread to the QuickJS sandbox Web Worker. */
export interface SandboxRunRequest {
  /** Raw TypeScript or JavaScript Notebook Cell source code. */
  code: string;
  /** Current reactive parameter values injected as frozen `params`. */
  params: ParamValues;
  /** Optional map of loaded local datasets injected as frozen `datasets`. */
  datasets?: Record<string, unknown>;
}

/** Envelope sent to `sandbox.worker.ts` correlating each execution request by `id`. */
export interface WorkerRequestEnvelope {
  /** Monotonic request identifier assigned by `SandboxClient`. */
  id: number;
  /** Cell code, parameters, and datasets to evaluate. */
  request: SandboxRunRequest;
}

/** Envelope posted back by `sandbox.worker.ts` matching a `WorkerRequestEnvelope.id`. */
export interface WorkerResponseEnvelope {
  /** Request identifier matching the originating `WorkerRequestEnvelope`. */
  id: number;
  /** Sandbox evaluation result. */
  result: ExecutionResult;
}
