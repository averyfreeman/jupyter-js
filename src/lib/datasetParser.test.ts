import { describe, expect, it } from 'vitest';
import {
  formatDatasetsForPrompt,
  parseDatasetFile,
  toDatasetKey,
  toSandboxDatasetsMap,
} from './datasetParser';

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
});
