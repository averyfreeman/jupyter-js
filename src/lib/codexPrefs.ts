import type { CodexModelInfo } from '../types/codex';
import type { StorageLike } from './historyStore';

export interface CodexPrefs {
  model: string;
  effort: string;
  contextCacheEnabled: boolean;
}

const PREFS_KEY = 'jupyter-js-codex-prefs-v1';

const DEFAULT_PREFS: CodexPrefs = {
  model: '',
  effort: 'medium',
  contextCacheEnabled: true,
};

function defaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function formatEffortLabel(effort: string): string {
  const map: Record<string, string> = {
    none: 'None',
    minimal: 'Minimal',
    low: 'Low',
    medium: 'Medium',
    high: 'High',
    xhigh: 'xHigh',
    max: 'Max',
    ultra: 'Ultra',
  };
  return map[effort.toLowerCase()] ?? effort;
}

export function loadCodexPrefs(storage: StorageLike | null = defaultStorage()): CodexPrefs {
  if (!storage) return { ...DEFAULT_PREFS };
  try {
    const raw = storage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<CodexPrefs>;
    return {
      model: typeof parsed.model === 'string' ? parsed.model : DEFAULT_PREFS.model,
      effort: typeof parsed.effort === 'string' ? parsed.effort : DEFAULT_PREFS.effort,
      contextCacheEnabled:
        typeof parsed.contextCacheEnabled === 'boolean'
          ? parsed.contextCacheEnabled
          : DEFAULT_PREFS.contextCacheEnabled,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveCodexPrefs(
  prefs: CodexPrefs,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

export function resolveModelAndEffort(
  models: CodexModelInfo[],
  saved: CodexPrefs,
): { model: string; effort: string } {
  if (models.length === 0) {
    return { model: saved.model, effort: saved.effort || 'medium' };
  }

  const chosen =
    models.find((m) => m.model === saved.model) ??
    models.find((m) => m.isDefault) ??
    models[0]!;

  const supported = chosen.supportedReasoningEfforts.map((o) => o.reasoningEffort);
  if (supported.length === 0) {
    return {
      model: chosen.model,
      effort: saved.effort || chosen.defaultReasoningEffort || 'medium',
    };
  }

  if (saved.effort && supported.includes(saved.effort)) {
    return { model: chosen.model, effort: saved.effort };
  }
  if (supported.includes('medium')) {
    return { model: chosen.model, effort: 'medium' };
  }
  if (supported.includes(chosen.defaultReasoningEffort)) {
    return { model: chosen.model, effort: chosen.defaultReasoningEffort };
  }
  return { model: chosen.model, effort: supported[0]! };
}

export function buildPromptCacheKey(parts: {
  prompt: string;
  code: string;
  model: string;
  effort: string;
}): string {
  return JSON.stringify([
    parts.model,
    parts.effort,
    parts.prompt.trim(),
    parts.code.trim(),
  ]);
}
