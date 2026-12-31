import { describe, expect, it, vi } from 'vitest';
import { createDatasetsController } from './datasetsController';
import type { StorageLike } from '../lib/historyStore';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

describe('datasetsController', () => {
  it('auto-loads data/ files on init, respects Remove dismissal during ensureDatasetsForCode (B3), and restores on explicit load', async () => {
    const storage = createMemoryStorage();
    const onChanged = vi.fn();
    const csv = 'State,Income\nCA,20000\nTX,16000\n';

    const fetchFn = vi.fn(async (url: string) => {
      if (url.startsWith('/__data/list')) {
        return {
          ok: true,
          json: async () => ({ files: [{ name: 'bea.csv', size: csv.length }] }),
          text: async () => '',
        } as unknown as Response;
      }
      if (url.startsWith('/__data/file')) {
        return {
          ok: true,
          json: async () => ({}),
          text: async () => csv,
        } as unknown as Response;
      }
      return { ok: false, json: async () => ({}), text: async () => '' } as unknown as Response;
    });

    const ctrl = createDatasetsController({
      fetchFn,
      storage,
      onDatasetsChanged: onChanged,
    });

    await ctrl.initAutoLoad();
    expect(ctrl.loadedDatasets()).toHaveLength(1);
    expect(ctrl.loadedDatasets()[0]?.key).toBe('bea');

    // User clicks Remove -> must persist dismissal and stay removed during ensureDatasetsForCode
    ctrl.removeDataset('bea');
    expect(ctrl.loadedDatasets()).toHaveLength(0);
    expect(onChanged).toHaveBeenCalledTimes(1);

    const ensured = await ctrl.ensureDatasetsForCode(
      'export function render(p, datasets) { return datasets.bea?.rows; }',
    );
    expect(ensured.datasets).toHaveLength(0);
    expect(ensured.missingKeys).toEqual(['bea']);

    // Explicit click on Load clears dismissal and restores dataset
    await ctrl.loadFromDataDir('bea.csv');
    expect(ctrl.loadedDatasets()).toHaveLength(1);
    expect(onChanged).toHaveBeenCalledTimes(2);
  });

  it('marks staticHostMode=true when /__data/list is unavailable', async () => {
    const ctrl = createDatasetsController({
      fetchFn: vi.fn(async () => {
        throw new Error('offline');
      }),
      storage: createMemoryStorage(),
      onDatasetsChanged: () => {},
    });

    await ctrl.initAutoLoad();
    expect(ctrl.staticHostMode()).toBe(true);
    expect(ctrl.availableDataFiles()).toEqual([]);
  });
});
