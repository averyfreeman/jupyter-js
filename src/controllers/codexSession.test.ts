import { describe, expect, it, vi } from 'vitest';
import { createCodexSession } from './codexSession';
import type { CodexRpcCallbacks } from '../lib/codexRpc';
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

describe('codexSession', () => {
  it('connects, loads models, prefers final_answer on turn completion, and serves cached turns', async () => {
    const storage = createMemoryStorage();
    let capturedCallbacks: CodexRpcCallbacks | undefined;
    const applied: Array<{ markdown: string; prompt: string }> = [];
    const notices: string[] = [];
    const sendPrompt = vi.fn(async () => {});
    const respondApproval = vi.fn();

    const session = createCodexSession({
      storage,
      getCurrentCode: () => 'export function render() { return {}; }',
      getDatasetsContext: () => '',
      getSandboxError: () => null,
      onAgentCodeReady: (markdown, prompt) => applied.push({ markdown, prompt }),
      onNotice: (msg) => notices.push(msg),
      createClient: (cbs) => {
        capturedCallbacks = cbs;
        return {
          connect: vi.fn(async () => {
            cbs.onStateChange?.('connected', 'Connected');
          }),
          listModels: vi.fn(async () => [
            {
              id: 'm1',
              model: 'gpt-5.3-codex',
              displayName: 'GPT-5.3 Codex',
              description: '',
              isDefault: true,
              defaultReasoningEffort: 'medium',
              supportedReasoningEfforts: [
                { reasoningEffort: 'medium', description: 'Balanced' },
              ],
            },
          ]),
          sendPrompt,
          interruptTurn: vi.fn(async () => {}),
          respondApproval,
          disconnect: vi.fn(() => cbs.onStateChange?.('disconnected')),
        };
      },
    });

    await session.connect('http:', 'localhost:5173');
    expect(session.connectionState()).toBe('connected');
    expect(session.selectedModel()).toBe('gpt-5.3-codex');

    await session.submitPrompt('Build a bar chart');
    expect(sendPrompt).toHaveBeenCalledTimes(1);

    capturedCallbacks?.onAgentDelta?.('Checking...');
    capturedCallbacks?.onAgentMessageCompleted?.({
      phase: 'final_answer',
      text: 'Done.\n```ts\nexport function render() { return { series: [] }; }\n```',
    });
    capturedCallbacks?.onTurnCompleted?.('completed');

    expect(applied).toHaveLength(1);
    expect(applied[0]?.markdown).toContain('export function render()');

    // Identical prompt + code hits local cache without calling sendPrompt again
    await session.submitPrompt('Build a bar chart');
    expect(sendPrompt).toHaveBeenCalledTimes(1);
    expect(session.cacheHitNotice()).toBe('Local cache hit');
    expect(applied).toHaveLength(2);

    // Non-completed turn triggers notice and does NOT apply code
    await session.submitPrompt('Another prompt');
    capturedCallbacks?.onTurnCompleted?.('interrupted');
    expect(notices.at(-1)).toContain('interrupted');
    expect(applied).toHaveLength(2);

    session.dispose();
  });
});
