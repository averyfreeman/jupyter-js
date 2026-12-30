import { describe, expect, it } from 'vitest';
import {
  deleteExperimentFromHistory,
  loadActiveDraft,
  loadHistory,
  parseImportedSnapshotJson,
  saveActiveDraft,
  saveExperimentToHistory,
  type StorageLike,
} from './historyStore';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('historyStore', () => {
  it('saves, deduplicates by code, and deletes history experiments', () => {
    const storage = createMemoryStorage();
    const { saved: first } = saveExperimentToHistory(
      {
        title: 'NAFTA Unemployment',
        code: 'export function render() { return { title: { text: "A" } }; }',
        params: { startYear: 1988 },
        source: 'agent',
      },
      storage,
    );

    saveExperimentToHistory(
      {
        title: 'NAFTA Unemployment (Updated)',
        code: 'export function render() { return { title: { text: "A" } }; }',
        params: { startYear: 1994 },
        source: 'manual',
      },
      storage,
    );

    const list = loadHistory(storage);
    expect(list).toHaveLength(1);
    expect(list[0]?.title).toBe('NAFTA Unemployment (Updated)');
    expect(list[0]?.params.startYear).toBe(1994);

    const afterDelete = deleteExperimentFromHistory(list[0]!.id, storage);
    expect(afterDelete).toHaveLength(0);
    expect(first.id).toBeTruthy();
  });

  it('persists and restores active draft state', () => {
    const storage = createMemoryStorage();
    saveActiveDraft(
      {
        sourceId: 'history:exp-1',
        code: 'export function render() { return {}; }',
        params: { frequency: 3.5 },
      },
      storage,
    );

    const restored = loadActiveDraft(storage);
    expect(restored?.sourceId).toBe('history:exp-1');
    expect(restored?.params.frequency).toBe(3.5);
  });

  it('imports .snapshot.json files and uses filename when title is generic', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      title: 'jupyter-js Snapshot',
      params: { startYear: 1988, showLabels: true },
      code: 'export function render(p: any) { return { startYear: p.startYear }; }',
    });

    const imported = parseImportedSnapshotJson(
      raw,
      'jupyter-js-snapshot-NAFTA-BLS-1988.json',
    );
    expect(imported.title).toBe('jupyter js snapshot NAFTA BLS 1988');
    expect(imported.params).toEqual({ startYear: 1988, showLabels: true });
    expect(imported.code).toContain('export function render');
  });
});
