import { describe, expect, it } from 'vitest';
import {
  AUTO_LOAD_MAX_BYTES,
  AUTO_LOAD_MAX_FILES,
  findMissingDatasetKeys,
  formatDatasetsForPrompt,
  loadDismissedDataFiles,
  parseDatasetFile,
  saveDismissedDataFiles,
  selectAutoLoadDataFiles,
  toDatasetKey,
  toSandboxDatasetsMap,
} from './datasetParser';
import type { StorageLike } from './historyStore';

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

const SAMPLE_BEA_CSV = [
  'SAINC4 Personal income and employment by major component',
  'Per capita personal income 4 (Dollars)',
  'State or DC',
  'GeoFIPS,GeoName,1988,1989,1990',
  '01000,Alabama,13800,14975,15860',
  '02000,Alaska *,20406,22117,23207',
  '15000,Hawaii *,18952,20880,22431',
  '',
  'Legend/Footnotes',
  '4. Per capita personal income is total personal income divided by total midyear population.',
  '* Estimates prior to 1950 are not available for Alaska and Hawaii.',
].join('\r\n');

describe('datasetParser', () => {
  it('normalizes filenames into valid JS property keys', () => {
    expect(toDatasetKey('1988-2003_BEA-income-per-capita-50-states.csv')).toBe(
      'ds_1988_2003_bea_income_per_capita_50_states',
    );
    expect(toDatasetKey('bea-income.csv')).toBe('bea_income');
  });

  it('parses BEA CSV with preamble lines, trailing footnote asterisks, numeric coercion, and footer stripping', () => {
    const ds = parseDatasetFile(
      SAMPLE_BEA_CSV,
      '1988-2003_BEA-income-per-capita-50-states.csv',
    );

    expect(ds.format).toBe('csv');
    expect(ds.preamble).toEqual([
      'SAINC4 Personal income and employment by major component',
      'Per capita personal income 4 (Dollars)',
      'State or DC',
    ]);
    expect(ds.columns).toEqual(['GeoFIPS', 'GeoName', '1988', '1989', '1990']);
    expect(ds.rowCount).toBe(3);
    expect(ds.rows[0]).toEqual({
      GeoFIPS: 1000,
      GeoName: 'Alabama',
      '1988': 13800,
      '1989': 14975,
      '1990': 15860,
    });
    expect(ds.rows[1]?.GeoName).toBe('Alaska');
    expect(ds.rows[2]?.GeoName).toBe('Hawaii');
  });

  it('builds sandbox dataset maps and compact Codex prompt schemas', () => {
    const ds = parseDatasetFile(SAMPLE_BEA_CSV, 'bea-income.csv');
    const map = toSandboxDatasetsMap([ds]);
    expect((map.bea_income as { rowCount: number }).rowCount).toBe(3);

    const promptCtx = formatDatasetsForPrompt([ds]);
    expect(promptCtx).toContain('datasets.bea_income');
    expect(promptCtx).toContain('GeoFIPS, GeoName, 1988, 1989, 1990');
    expect(promptCtx).toContain('Alabama');
  });

  it('selects auto-load data/ files respecting size cap, max count, and dismissed filenames', () => {
    const files = [
      { name: 'small-1.csv', size: 1024 },
      { name: 'dismissed.csv', size: 2048 },
      { name: 'too-big.csv', size: AUTO_LOAD_MAX_BYTES + 1 },
      ...Array.from({ length: AUTO_LOAD_MAX_FILES + 3 }, (_, i) => ({
        name: `extra-${i}.csv`,
        size: 500,
      })),
    ];
    const selected = selectAutoLoadDataFiles(files, new Set(['dismissed.csv']));
    expect(selected.map((f) => f.name)).not.toContain('dismissed.csv');
    expect(selected.map((f) => f.name)).not.toContain('too-big.csv');
    expect(selected.length).toBe(AUTO_LOAD_MAX_FILES);
    expect(selected[0]?.name).toBe('small-1.csv');
  });

  it('persists and loads dismissed data/ filenames cleanly', () => {
    const storage = createMemoryStorage();
    expect(loadDismissedDataFiles(storage).size).toBe(0);
    saveDismissedDataFiles(new Set(['a.csv', 'b.json']), storage);
    const loaded = loadDismissedDataFiles(storage);
    expect(Array.from(loaded).sort()).toEqual(['a.csv', 'b.json']);
  });

  it('detects missing datasets.<key> references in cell code', () => {
    const code = `
      export function render(params, datasets) {
        const a = datasets.ds_1988_2003_bea_income_per_capita_50_states?.rows ?? [];
        const b = datasets?.['extra_metrics']?.rows ?? [];
        const c = datasets["loaded_one"]?.rows ?? [];
        const ignored = Object.keys(datasets || {});
        return { title: { text: String(a.length + b.length + c.length + ignored.length) } };
      }
    `;
    const missing = findMissingDatasetKeys(code, new Set(['loaded_one']));
    expect(missing).toEqual([
      'ds_1988_2003_bea_income_per_capita_50_states',
      'extra_metrics',
    ]);
  });
});
