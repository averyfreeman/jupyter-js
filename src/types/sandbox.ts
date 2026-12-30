import type { ParamValues } from './params';

export type EChartsOptionRecord = Record<string, unknown>;

export type ChartPayload =
  | {
      kind: 'single';
      option: EChartsOptionRecord;
      maps?: Record<string, unknown>;
    }
  | {
      kind: 'multi';
      charts: EChartsOptionRecord[];
      connect: boolean;
      maps?: Record<string, unknown>;
    };

export interface SandboxStats {
  transpileMs: number;
  evalMs: number;
  cacheHit: boolean;
}

export type SandboxErrorKind =
  | 'transpile'
  | 'runtime'
  | 'interrupt'
  | 'watchdog_timeout'
  | 'serialization';

export type ExecutionResult =
  | {
      ok: true;
      payload: ChartPayload;
      logs: string[];
      stats: SandboxStats;
    }
  | {
      ok: false;
      error: string;
      kind: SandboxErrorKind;
      logs: string[];
      stats: SandboxStats;
    };

export interface SandboxRunRequest {
  code: string;
  params: ParamValues;
  datasets?: Record<string, unknown>;
}

export interface WorkerRequestEnvelope {
  id: number;
  request: SandboxRunRequest;
}

export interface WorkerResponseEnvelope {
  id: number;
  result: ExecutionResult;
}
