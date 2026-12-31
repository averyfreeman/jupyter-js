/**
 * Browser-persisted Codex model, reasoning effort, and context-cache preferences
 * plus prompt memoization key helpers.
 *
 * @module
 */
import type { CodexModelInfo } from '../types/codex';
import type { StorageLike } from './historyStore';

/** Persisted user preferences for Codex App-Server turns (`jupyter-js-codex-prefs-v1`). */
export interface CodexPrefs {
  /** Last selected Codex model identifier (empty string uses server default). */
  model: string;
  /** Last selected reasoning effort level (defaults to `'medium'`). */
  effort: string;
  /** Whether thread context reuse and local prompt memoization are enabled. */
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

/**
 * Formats a raw Codex reasoning effort identifier into a display label (e.g. `'xhigh'` -> `'xHigh'`).
 *
 * @param effort - Raw reasoning effort string from `model/list`.
 * @returns Human-friendly label for dropdown rendering.
 */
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

/**
 * Loads saved Codex preferences from `localStorage`, falling back to defaults on missing or invalid JSON.
 *
 * @param storage - Optional storage implementation override for tests.
 * @returns Loaded or default {@link CodexPrefs}.
 */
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

/**
 * Persists Codex model, reasoning effort, and context-cache preferences to storage.
 *
 * @param prefs - Preferences object to serialize.
 * @param storage - Optional storage implementation override for tests.
 */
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

/**
 * Resolves the effective model and reasoning effort from a live `model/list` catalog
 * and previously saved preferences, falling back to `'medium'` or the model's default effort.
 *
 * @param models - Catalog returned by `CodexRpcClient.listModels()`.
 * @param saved - User's previously stored {@link CodexPrefs}.
 * @returns Validated `{ model, effort }` pair supported by the server.
 */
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

/**
 * Builds a deterministic local memoization key for a Codex prompt turn.
 *
 * @param parts - Prompt text (including dataset schema), cell code, model, and effort.
 * @returns Serialized cache key string.
 */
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
