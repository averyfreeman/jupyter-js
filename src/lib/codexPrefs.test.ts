import { describe, expect, it } from 'vitest';
import {
  formatEffortLabel,
  loadCodexPrefs,
  resolveModelAndEffort,
  saveCodexPrefs,
} from './codexPrefs';
import type { CodexModelInfo } from '../types/codex';
import type { StorageLike } from './historyStore';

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

const SAMPLE_MODELS: CodexModelInfo[] = [
  {
    id: 'm1',
    model: 'codex-default',
    displayName: 'Codex Default',
    description: '',
    isDefault: true,
    defaultReasoningEffort: 'high',
    supportedReasoningEfforts: [
      { reasoningEffort: 'low', description: '' },
      { reasoningEffort: 'medium', description: '' },
      { reasoningEffort: 'high', description: '' },
    ],
  },
  {
    id: 'm2',
    model: 'codex-pro',
    displayName: 'Codex Pro',
    description: '',
    isDefault: false,
    defaultReasoningEffort: 'high',
    supportedReasoningEfforts: [
      { reasoningEffort: 'medium', description: '' },
      { reasoningEffort: 'xhigh', description: '' },
      { reasoningEffort: 'ultra', description: '' },
    ],
  },
];

describe('codexPrefs', () => {
  it('defaults contextCacheEnabled to true and persists prefs', () => {
    const storage = createMemoryStorage();
    expect(loadCodexPrefs(storage)).toEqual({
      model: '',
      effort: 'medium',
      contextCacheEnabled: true,
    });

    saveCodexPrefs(
      { model: 'codex-pro', effort: 'xhigh', contextCacheEnabled: false },
      storage,
    );
    expect(loadCodexPrefs(storage)).toEqual({
      model: 'codex-pro',
      effort: 'xhigh',
      contextCacheEnabled: false,
    });
  });

  it('resolves last-used model & effort, falling back to medium if effort unsupported on model', () => {
    expect(
      resolveModelAndEffort(SAMPLE_MODELS, {
        model: 'codex-pro',
        effort: 'ultra',
        contextCacheEnabled: true,
      }),
    ).toEqual({ model: 'codex-pro', effort: 'ultra' });

    // 'ultra' is not supported on codex-default -> falls back to 'medium'
    expect(
      resolveModelAndEffort(SAMPLE_MODELS, {
        model: 'codex-default',
        effort: 'ultra',
        contextCacheEnabled: true,
      }),
    ).toEqual({ model: 'codex-default', effort: 'medium' });

    expect(formatEffortLabel('xhigh')).toBe('xHigh');
    expect(formatEffortLabel('ultra')).toBe('Ultra');
  });
});
