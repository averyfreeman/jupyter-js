import { describe, expect, it, vi } from 'vitest';
import { QuickJSSandboxCore } from './sandboxCore';
import { SandboxClient, type WorkerLike } from './sandboxClient';

describe('QuickJSSandboxCore', () => {
  it('transpiles TypeScript and executes render(params) for single and multi-chart payloads', async () => {
    const core = await QuickJSSandboxCore.create();

    const singleCode = `
      interface Opt { title: { text: string }; series: unknown[]; }
      export function render(params: Record<string, any>): Opt {
        console.log('freq=', params.frequency);
        return {
          title: { text: 'Freq ' + params.frequency },
          series: [{ type: 'line', data: linspace(0, params.frequency, 4) }],
        };
      }
    `;

    const r1 = core.execute({ code: singleCode, params: { frequency: 3 } });
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      expect(r1.payload.kind).toBe('single');
      expect(r1.stats.cacheHit).toBe(false);
      expect(r1.logs).toEqual(['freq= 3']);
      if (r1.payload.kind === 'single') {
        expect(r1.payload.option.title).toEqual({ text: 'Freq 3' });
      }
    }

    // Second call with identical code should hit the transpile cache
    const r2 = core.execute({ code: singleCode, params: { frequency: 6 } });
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.stats.cacheHit).toBe(true);
      if (r2.payload.kind === 'single') {
        expect(r2.payload.option.title).toEqual({ text: 'Freq 6' });
      }
    }

    // Multi-chart payload
    const multiCode = `
      export function render() {
        return {
          connect: true,
          charts: [
            { title: { text: 'Chart A' } },
            { title: { text: 'Chart B' } },
          ],
        };
      }
    `;
    const r3 = core.execute({ code: multiCode, params: {} });
    expect(r3.ok).toBe(true);
    if (r3.ok) {
      expect(r3.payload.kind).toBe('multi');
      if (r3.payload.kind === 'multi') {
        expect(r3.payload.connect).toBe(true);
        expect(r3.payload.charts).toHaveLength(2);
      }
    }
  });

  it('blocks access to window, document, fetch, and localStorage inside QuickJS', async () => {
    const core = await QuickJSSandboxCore.create();
    const code = `
      export function render() {
        return {
          title: {
            text: [
              typeof window,
              typeof document,
              typeof fetch,
              typeof localStorage,
            ].join(','),
          },
        };
      }
    `;
    const res = core.execute({ code, params: {} });
    expect(res.ok).toBe(true);
    if (res.ok && res.payload.kind === 'single') {
      expect(res.payload.option.title).toEqual({
        text: 'undefined,undefined,undefined,undefined',
      });
    }
  });

  it('interrupts infinite loops cleanly and stays healthy for subsequent runs', async () => {
    const core = await QuickJSSandboxCore.create({ interruptTimeoutMs: 120 });
    const hang = core.execute({
      code: `export function render() { while (true) {} }`,
      params: {},
    });
    expect(hang.ok).toBe(false);
    if (!hang.ok) {
      expect(hang.kind).toBe('interrupt');
    }

    const healthy = core.execute({
      code: `export function render() { return { title: { text: 'recovered' } }; }`,
      params: {},
    });
    expect(healthy.ok).toBe(true);
  });

  it('preserves dynamic custom GeoJSON maps returned in payload', async () => {
    const core = await QuickJSSandboxCore.create();
    const res = core.execute({
      code: `
        export function render() {
          return {
            maps: { custom: { type: 'FeatureCollection', features: [] } },
            option: { geo: { map: 'custom' } },
          };
        }
      `,
      params: {},
    });
    expect(res.ok).toBe(true);
    if (res.ok && res.payload.kind === 'single') {
      expect(res.payload.maps).toEqual({
        custom: { type: 'FeatureCollection', features: [] },
      });
      expect(res.payload.option).toEqual({ geo: { map: 'custom' } });
    }
  });

  it('reports exact diagnostics for missing render, undefined return, async render, and supports export const option', async () => {
    const core = await QuickJSSandboxCore.create();

    const noRender = core.execute({ code: 'const x = 1;', params: {} });
    expect(noRender.ok).toBe(false);
    if (!noRender.ok) expect(noRender.error).toContain('No render(params) function');

    const undef = core.execute({ code: 'export function render() {}', params: {} });
    expect(undef.ok).toBe(false);
    if (!undef.ok) expect(undef.error).toContain('returned undefined');

    const asyncRender = core.execute({
      code: 'export async function render() { return {}; }',
      params: {},
    });
    expect(asyncRender.ok).toBe(false);
    if (!asyncRender.ok) expect(asyncRender.error).toContain('Promise');

    const optExport = core.execute({
      code: 'export const option = { title: { text: "Direct Option" } };',
      params: {},
    });
    expect(optExport.ok).toBe(true);
    if (optExport.ok && optExport.payload.kind === 'single') {
      expect(optExport.payload.option.title).toEqual({ text: 'Direct Option' });
    }
  });
});

describe('SandboxClient watchdog', () => {
  it('terminates and respawns a hung worker on watchdog timeout', async () => {
    const terminated: number[] = [];
    let spawnCount = 0;

    const factory = (): WorkerLike => {
      const id = ++spawnCount;
      let onmessage: ((ev: { data: unknown }) => void) | null = null;
      return {
        set onmessage(fn) {
          onmessage = fn;
        },
        get onmessage() {
          return onmessage;
        },
        onerror: null,
        postMessage: (msg: unknown) => {
          // First worker hangs forever; second worker responds immediately
          if (id === 2 && onmessage && typeof msg === 'object' && msg !== null) {
            const req = msg as { id: number };
            setTimeout(() => {
              onmessage?.({
                data: {
                  id: req.id,
                  result: {
                    ok: true,
                    payload: { kind: 'single', option: { title: { text: 'ok' } } },
                    logs: [],
                    stats: { transpileMs: 0, evalMs: 1, cacheHit: true },
                  },
                },
              });
            }, 5);
          }
        },
        terminate: vi.fn(() => {
          terminated.push(id);
        }),
      };
    };

    const client = new SandboxClient({ watchdogMs: 60, createWorker: factory });
    const first = await client.run({ code: 'while(true){}', params: {} });
    expect(first.ok).toBe(false);
    if (!first.ok) {
      expect(first.kind).toBe('watchdog_timeout');
    }
    expect(terminated).toEqual([1]);

    const second = await client.run({ code: 'return {}', params: {} });
    expect(second.ok).toBe(true);
    client.dispose();
  });

  it('catches synchronous postMessage errors and recovers on subsequent runs', async () => {
    let calls = 0;
    const factory = (): WorkerLike => {
      let onmessage: ((ev: { data: unknown }) => void) | null = null;
      return {
        set onmessage(fn) {
          onmessage = fn;
        },
        get onmessage() {
          return onmessage;
        },
        onerror: null,
        postMessage: (msg: unknown) => {
          calls++;
          if (calls === 1) {
            throw new Error('DataCloneError: object could not be cloned');
          }
          const req = msg as { id: number };
          setTimeout(() => {
            onmessage?.({
              data: {
                id: req.id,
                result: {
                  ok: true,
                  payload: { kind: 'single', option: { title: { text: 'ok' } } },
                  logs: [],
                  stats: { transpileMs: 0, evalMs: 1, cacheHit: false },
                },
              },
            });
          }, 5);
        },
        terminate: vi.fn(),
      };
    };

    const client = new SandboxClient({ watchdogMs: 100, createWorker: factory });
    const first = await client.run({ code: 'export function render() { return {}; }', params: {} });
    expect(first.ok).toBe(false);
    if (!first.ok) {
      expect(first.kind).toBe('runtime');
      expect(first.error).toContain('DataCloneError');
    }

    const second = await client.run({ code: 'export function render() { return {}; }', params: {} });
    expect(second.ok).toBe(true);
    client.dispose();
  });

  it('respawns worker cleanly if onerror fires before any pending execution', async () => {
    const workers: WorkerLike[] = [];
    const factory = (): WorkerLike => {
      let onmessage: ((ev: { data: unknown }) => void) | null = null;
      const w: WorkerLike = {
        set onmessage(fn) {
          onmessage = fn;
        },
        get onmessage() {
          return onmessage;
        },
        onerror: null,
        postMessage: (msg: unknown) => {
          const req = msg as { id: number };
          setTimeout(() => {
            onmessage?.({
              data: {
                id: req.id,
                result: {
                  ok: true,
                  payload: { kind: 'single', option: { title: { text: 'healthy' } } },
                  logs: [],
                  stats: { transpileMs: 0, evalMs: 1, cacheHit: false },
                },
              },
            });
          }, 5);
        },
        terminate: vi.fn(),
      };
      workers.push(w);
      return w;
    };

    const client = new SandboxClient({ watchdogMs: 100, createWorker: factory });
    expect(workers).toHaveLength(1);
    // Simulate early startup crash before any run() call
    workers[0]!.onerror?.({ message: 'Worker failed to load WASM' });
    expect(workers[0]!.terminate).toHaveBeenCalledTimes(1);

    // Next run() should spawn a fresh worker and succeed
    const res = await client.run({ code: 'export function render() { return {}; }', params: {} });
    expect(workers).toHaveLength(2);
    expect(res.ok).toBe(true);
    client.dispose();
  });
});
