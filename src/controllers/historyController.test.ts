import { describe, expect, it, vi } from 'vitest';
import { createHistoryController } from './historyController';
import type { StorageLike } from '../lib/historyStore';
import { NOTEBOOK_PRESETS } from '../presets';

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

describe('historyController', () => {
  it('switches presets, persists edits, saves to history, imports JSON snapshots, and deletes entries', () => {
    const storage = createMemoryStorage();
    const onSelectionApplied = vi.fn();

    const ctrl = createHistoryController({
      presets: NOTEBOOK_PRESETS,
      storage,
      onSelectionApplied,
    });

    expect(ctrl.activePresetId()).toBe(NOTEBOOK_PRESETS[0]!.id);

    const blankPreset = NOTEBOOK_PRESETS.find((p) => p.blank)!;
    ctrl.selectPreset(blankPreset);
    expect(ctrl.activePresetId()).toBe(blankPreset.id);
    expect(onSelectionApplied).toHaveBeenLastCalledWith('', {}, { blank: true });

    ctrl.handleCodeChange('// @param n: number = 5 [1..10]\nexport function render(p) { return { n: p.n }; }');
    expect(ctrl.paramValues().n).toBe(5);

    ctrl.saveCurrent('My Custom Chart');
    expect(ctrl.history()).toHaveLength(1);
    const savedId = ctrl.activeHistoryId();
    expect(savedId).toBeTruthy();

    ctrl.importJsonText(
      JSON.stringify({
        title: 'Imported Snapshot',
        code: 'export function render() { return { title: { text: "Imported" } }; }',
        params: {},
      }),
      'imported.snapshot.json',
    );
    expect(ctrl.history()).toHaveLength(2);
    expect(ctrl.code()).toContain('Imported');

    ctrl.deleteActive();
    expect(ctrl.history()).toHaveLength(1);
    expect(ctrl.activeHistoryId()).toBe('');
  });
});
