/**
 * QuickJS WebAssembly sandbox core that transpiles TypeScript with Sucrase and evaluates
 * Notebook Cells inside a zero-DOM, memory- and CPU-bounded VM (ADR 0001).
 *
 * @module
 */
import { transform } from 'sucrase';
import { getQuickJS, type QuickJSWASMModule } from 'quickjs-emscripten';
import type {
  ChartPayload,
  EChartsOptionRecord,
  ExecutionResult,
  SandboxRunRequest,
} from '../types/sandbox';

/** Configuration overrides for {@link QuickJSSandboxCore.create}. */
export interface SandboxCoreOptions {
  /** Preloaded QuickJS WASM module (supplied by `sandbox.worker.ts` using Vite `?url`). */
  wasmModule?: QuickJSWASMModule;
  /** Maximum heap memory allowed per evaluation in bytes (default: 64 MB). */
  memoryLimitBytes?: number;
  /** Maximum VM call stack size in bytes (default: 512 KB). */
  maxStackSizeBytes?: number;
  /** CPU wall-clock interrupt budget per evaluation in milliseconds (default: 1500 ms). */
  interruptTimeoutMs?: number;
}

const DEFAULT_MEMORY_LIMIT = 64 * 1024 * 1024; // 64 MB
const DEFAULT_MAX_STACK = 512 * 1024; // 512 KB
const DEFAULT_INTERRUPT_MS = 1500;
const MAX_LOGS = 100;

const PURE_HELPERS_PRELUDE = `
function linspace(start, end, count) {
  const n = Math.max(0, Math.floor(count));
  if (n === 0) return [];
  if (n === 1) return [start];
  const step = (end - start) / (n - 1);
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = start + step * i;
  return out;
}
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function () {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
`;

function normalizeChartPayload(raw: unknown): ChartPayload {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(
      'render(params) must return an ECharts option object or { charts: EChartsOption[], connect?: boolean }.',
    );
  }

  const record = raw as Record<string, unknown>;
  const maps =
    typeof record.maps === 'object' &&
    record.maps !== null &&
    !Array.isArray(record.maps)
      ? (record.maps as Record<string, unknown>)
      : undefined;

  if (Array.isArray(record.charts)) {
    const charts = record.charts.filter(
      (item): item is EChartsOptionRecord =>
        typeof item === 'object' && item !== null && !Array.isArray(item),
    );
    if (charts.length === 0) {
      throw new Error('Multi-chart payload must contain at least one chart option object.');
    }
    return {
      kind: 'multi',
      charts,
      connect: record.connect !== false,
      ...(maps ? { maps } : {}),
    };
  }

  if (
    maps &&
    typeof record.option === 'object' &&
    record.option !== null &&
    !Array.isArray(record.option)
  ) {
    return {
      kind: 'single',
      option: record.option as EChartsOptionRecord,
      maps,
    };
  }

  return {
    kind: 'single',
    option: record as EChartsOptionRecord,
    ...(maps ? { maps } : {}),
  };
}

/**
 * Isolated QuickJS WASM evaluator with single-entry Sucrase transpile caching.
 *
 * @remarks
 * Every call to {@link execute} spins up a fresh `QuickJSRuntime` and `QuickJSContext`
 * with frozen `params` and `datasets`, pure math helpers (`linspace`, `clamp`, `lerp`,
 * `seededRandom`), and captured `console.log`/`warn`/`info` (up to 100 entries).
 * Handles and runtimes are always disposed in a `finally` block so 60fps parameter
 * updates do not leak WASM memory.
 */
export class QuickJSSandboxCore {
  private readonly wasm: QuickJSWASMModule;
  private readonly memoryLimitBytes: number;
  private readonly maxStackSizeBytes: number;
  private readonly interruptTimeoutMs: number;
  private lastSourceCode: string | null = null;
  private lastTranspiledJs: string | null = null;

  private constructor(wasm: QuickJSWASMModule, options: SandboxCoreOptions) {
    this.wasm = wasm;
    this.memoryLimitBytes = options.memoryLimitBytes ?? DEFAULT_MEMORY_LIMIT;
    this.maxStackSizeBytes = options.maxStackSizeBytes ?? DEFAULT_MAX_STACK;
    this.interruptTimeoutMs = options.interruptTimeoutMs ?? DEFAULT_INTERRUPT_MS;
  }

  /**
   * Instantiates a {@link QuickJSSandboxCore}, loading the default QuickJS WASM module
   * when `options.wasmModule` is omitted.
   *
   * @param options - Optional WASM module and resource-limit overrides.
   * @returns A ready-to-use sandbox evaluator instance.
   */
  static async create(options: SandboxCoreOptions = {}): Promise<QuickJSSandboxCore> {
    const wasm = options.wasmModule ?? (await getQuickJS());
    return new QuickJSSandboxCore(wasm, options);
  }

  /**
   * Transpiles (or reuses cached JS for) `request.code` and evaluates it synchronously
   * inside a fresh QuickJS context.
   *
   * @param request - Cell source code, reactive `params`, and optional `datasets` map.
   * @returns A structured {@link ExecutionResult} containing either a normalized
   *   {@link ChartPayload} or a categorized error diagnostic.
   */
  execute(request: SandboxRunRequest): ExecutionResult {
    const logs: string[] = [];
    let transpileMs = 0;
    let cacheHit = false;
    let transpiledJs: string;

    if (this.lastSourceCode === request.code && this.lastTranspiledJs !== null) {
      transpiledJs = this.lastTranspiledJs;
      cacheHit = true;
    } else {
      const t0 = performance.now();
      try {
        const transformed = transform(request.code, {
          transforms: ['typescript', 'imports'],
          production: true,
        });
        transpiledJs = transformed.code;
        this.lastSourceCode = request.code;
        this.lastTranspiledJs = transpiledJs;
      } catch (err) {
        transpileMs = Math.round((performance.now() - t0) * 100) / 100;
        return {
          ok: false,
          kind: 'transpile',
          error: err instanceof Error ? err.message : String(err),
          logs,
          stats: { transpileMs, evalMs: 0, cacheHit: false },
        };
      }
      transpileMs = Math.round((performance.now() - t0) * 100) / 100;
    }

    const evalStart = performance.now();
    const runtime = this.wasm.newRuntime();
    runtime.setMemoryLimit(this.memoryLimitBytes);
    runtime.setMaxStackSize(this.maxStackSizeBytes);

    let interrupted = false;
    const deadline = Date.now() + this.interruptTimeoutMs;
    runtime.setInterruptHandler(() => {
      if (Date.now() > deadline) {
        interrupted = true;
        return true;
      }
      return false;
    });

    const vm = runtime.newContext();
    try {
      // Inject captured console.log
      const consoleObj = vm.newObject();
      const logFn = vm.newFunction('log', (...args) => {
        if (logs.length >= MAX_LOGS) return;
        const parts = args.map((arg) => {
          const dumped = vm.dump(arg);
          if (typeof dumped === 'string') return dumped;
          try {
            return JSON.stringify(dumped);
          } catch {
            return String(dumped);
          }
        });
        logs.push(parts.join(' '));
      });
      vm.setProp(consoleObj, 'log', logFn);
      vm.setProp(consoleObj, 'warn', logFn);
      vm.setProp(consoleObj, 'info', logFn);
      vm.setProp(vm.global, 'console', consoleObj);
      logFn.dispose();
      consoleObj.dispose();

      // Inject serialized params and datasets as frozen globals
      const paramsJson = JSON.stringify(request.params ?? {});
      const datasetsJson = JSON.stringify(request.datasets ?? {});
      const paramsHandle = vm.newString(paramsJson);
      const datasetsHandle = vm.newString(datasetsJson);
      vm.setProp(vm.global, '__PARAMS_JSON__', paramsHandle);
      vm.setProp(vm.global, '__DATASETS_JSON__', datasetsHandle);
      paramsHandle.dispose();
      datasetsHandle.dispose();

      const wrapperScript = `
"use strict";
${PURE_HELPERS_PRELUDE}
const params = Object.freeze(JSON.parse(__PARAMS_JSON__));
const datasets = Object.freeze(JSON.parse(__DATASETS_JSON__));
const exports = {};
const module = { exports };
let __cellReturn;
let __foundEntry = false;
(function (exports, module, params, datasets) {
${transpiledJs}
  if (typeof exports.render === 'function') {
    __foundEntry = true;
    __cellReturn = exports.render(params, datasets);
  } else if (typeof module.exports === 'function') {
    __foundEntry = true;
    __cellReturn = module.exports(params, datasets);
  } else if (typeof exports.default === 'function') {
    __foundEntry = true;
    __cellReturn = exports.default(params, datasets);
  } else if (typeof render === 'function') {
    __foundEntry = true;
    __cellReturn = render(params, datasets);
  } else if (exports.option && typeof exports.option === 'object') {
    __foundEntry = true;
    __cellReturn = exports.option;
  } else if (exports.default && typeof exports.default === 'object') {
    __foundEntry = true;
    __cellReturn = exports.default;
  } else if (module.exports && Object.keys(module.exports).length > 0) {
    __foundEntry = true;
    __cellReturn = module.exports;
  }
})(exports, module, params, datasets);
if (!__foundEntry) {
  const keys = Object.keys(exports);
  throw new Error('No render(params) function or option export found' + (keys.length ? ' (exports: ' + keys.join(', ') + ')' : '') + '.');
}
if (__cellReturn && typeof __cellReturn.then === 'function') {
  throw new Error('render(params) returned a Promise; async render() is not supported in synchronous QuickJS.');
}
if (__cellReturn === undefined) {
  throw new Error('render(params) returned undefined instead of an ECharts option object.');
}
JSON.stringify(__cellReturn);
`;

      const evalResult = vm.evalCode(wrapperScript, 'cell.ts');
      runtime.removeInterruptHandler();
      const evalMs = Math.round((performance.now() - evalStart) * 100) / 100;

      if (evalResult.error) {
        const dumpedErr = vm.dump(evalResult.error);
        evalResult.error.dispose();
        const message =
          typeof dumpedErr === 'object' && dumpedErr !== null && 'message' in dumpedErr
            ? String((dumpedErr as { message: unknown }).message)
            : String(dumpedErr);

        const isInterrupted = interrupted || /interrupted/i.test(message);
        return {
          ok: false,
          kind: isInterrupted ? 'interrupt' : 'runtime',
          error: isInterrupted
            ? `Execution interrupted after ${this.interruptTimeoutMs}ms CPU budget.`
            : message,
          logs,
          stats: { transpileMs, evalMs, cacheHit },
        };
      }

      const rawOutput = vm.dump(evalResult.value);
      evalResult.value.dispose();

      if (typeof rawOutput !== 'string') {
        return {
          ok: false,
          kind: 'serialization',
          error:
            'Cell did not return a JSON-serializable ECharts option. Export `function render(params)` returning an EChartsOption object.',
          logs,
          stats: { transpileMs, evalMs, cacheHit },
        };
      }

      try {
        const parsed: unknown = JSON.parse(rawOutput);
        const payload = normalizeChartPayload(parsed);
        return {
          ok: true,
          payload,
          logs,
          stats: { transpileMs, evalMs, cacheHit },
        };
      } catch (err) {
        return {
          ok: false,
          kind: 'serialization',
          error: err instanceof Error ? err.message : String(err),
          logs,
          stats: { transpileMs, evalMs, cacheHit },
        };
      }
    } finally {
      vm.dispose();
      runtime.dispose();
    }
  }
}
