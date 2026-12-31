import { describe, expect, it } from 'vitest';
import {
  computeRenderKey,
  createExecutionController,
} from './executionController';
import type { LoadedDataset } from '../types/dataset';
import type { ExecutionResult, SandboxRunRequest } from '../types/sandbox';

function makeDataset(key: string, rowCount = 3): LoadedDataset {
  return {
    key,
    filename: `${key}.csv`,
    format: 'csv',
    columns: ['a', 'b'],
    rows: Array.from({ length: rowCount }, (_, i) => ({ a: i, b: i * 2 })),
    rowCount,
    preamble: [],
  };
}

function okResult(title: string): ExecutionResult {
  return {
    ok: true,
    payload: { kind: 'single', option: { title: { text: title } } },
    logs: [],
    stats: { transpileMs: 1, evalMs: 2, cacheHit: false },
  };
}

describe('executionController (B3, B4, B5)', () => {
  it('computes identical renderKey on same-code param updates and distinct renderKey on code or dataset changes (B5)', () => {
    const ds1 = makeDataset('bea', 50);
    const ds2 = makeDataset('bea', 51);
    const k1 = computeRenderKey('export function render(p) { return { a: p.x }; }', [ds1]);
    const k2 = computeRenderKey('export function render(p) { return { a: p.x }; }', [ds1]);
    const kCodeEdited = computeRenderKey('export function render(p) { return { b: p.x }; }', [ds1]);
    const kDatasetChanged = computeRenderKey('export function render(p) { return { a: p.x }; }', [ds2]);

    expect(k1).toBe(k2);
    expect(kCodeEdited).not.toBe(k1);
    expect(kDatasetChanged).not.toBe(k1);
  });

  it('prevents out-of-order async dataset fetches from overwriting newer runs or clearing running early (B4)', async () => {
    let resolveFetchA!: () => void;
    let resolveRunB!: (res: ExecutionResult) => void;
    const sandboxCalls: string[] = [];

    const ctrl = createExecutionController({
      ensureDatasetsForCode: async (code) => {
        if (code.includes('RUN_A')) {
          await new Promise<void>((r) => {
            resolveFetchA = r;
          });
        }
        return { datasets: [], missingKeys: [] };
      },
      runSandbox: async (req: SandboxRunRequest) => {
        sandboxCalls.push(req.code);
        if (req.code.includes('RUN_B')) {
          return new Promise<ExecutionResult>((r) => {
            resolveRunB = r;
          });
        }
        return okResult('FROM_A');
      },
    });

    // Start slow run A (blocked in dataset fetch)
    const pA = ctrl.execute('RUN_A', {});
    // Start newer run B immediately (proceeds straight to sandbox)
    const pB = ctrl.execute('RUN_B', {});
    await Promise.resolve();
    await Promise.resolve();

    expect(ctrl.running()).toBe(true);

    // Resolve slow fetch for stale run A while run B is still in flight
    resolveFetchA();
    await pA;

    // Stale run A must NOT have invoked sandbox or cleared running()
    expect(sandboxCalls).toEqual(['RUN_B']);
    expect(ctrl.running()).toBe(true);

    // Now finish run B
    resolveRunB(okResult('FROM_B'));
    await pB;

    expect(ctrl.running()).toBe(false);
    expect(ctrl.payload()).toEqual({
      kind: 'single',
      option: { title: { text: 'FROM_B' } },
    });
  });

  it('surfaces missing dataset keys without force-reloading dismissed datasets (B3)', async () => {
    const ctrl = createExecutionController({
      ensureDatasetsForCode: async () => ({
        datasets: [],
        missingKeys: ['ds_bea_income'],
      }),
      runSandbox: async () => okResult('Empty fallback'),
    });

    await ctrl.execute('export function render(p, datasets) { return datasets.ds_bea_income; }', {});
    expect(ctrl.missingDatasetKeys()).toEqual(['ds_bea_income']);
    expect(ctrl.error()).toBeNull();
  });

  it('changes renderKey when forceReset=true on explicit Run click even if code is unchanged', async () => {
    const ctrl = createExecutionController({
      ensureDatasetsForCode: async () => ({ datasets: [], missingKeys: [] }),
      runSandbox: async () => okResult('Same'),
    });

    await ctrl.execute('export function render() { return {}; }', {}, { forceReset: false });
    const k1 = ctrl.renderKey();
    await ctrl.execute('export function render() { return {}; }', {}, { forceReset: false });
    expect(ctrl.renderKey()).toBe(k1);

    await ctrl.execute('export function render() { return {}; }', {}, { forceReset: true });
    expect(ctrl.renderKey()).not.toBe(k1);
  });
});
