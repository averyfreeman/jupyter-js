import { describe, expect, it } from 'vitest';
import {
  CodexRpcClient,
  buildApprovalResponse,
  type WebSocketLike,
} from './codexRpc';
import type { PendingApproval } from '../types/codex';

class MockWebSocket implements WebSocketLike {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  onclose: ((ev: { code?: number; reason?: string }) => void) | null = null;
  sent: Array<Record<string, unknown>> = [];

  open() {
    this.readyState = 1;
    this.onopen?.();
  }

  send(data: string) {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }

  receive(payload: Record<string, unknown>) {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  close() {
    this.readyState = 3;
    this.onclose?.({ code: 1000, reason: 'closed' });
  }
}

describe('CodexRpcClient', () => {
  it('performs initialize -> initialized -> thread/start -> turn/start and streams deltas', async () => {
    const ws = new MockWebSocket();
    const deltas: string[] = [];
    const thoughts: string[] = [];
    let completed = false;

    const client = new CodexRpcClient({
      createWebSocket: () => ws,
      onAgentDelta: (delta) => deltas.push(delta),
      onReasoningDelta: (delta) => thoughts.push(delta),
      onTurnCompleted: () => {
        completed = true;
      },
    });

    const connectPromise = client.connect('ws://127.0.0.1:4500');
    ws.open();

    // 1. initialize request
    await Promise.resolve();
    expect(ws.sent[0]).toMatchObject({
      jsonrpc: '2.0',
      method: 'initialize',
      params: {
        clientInfo: { name: 'jupyter-js', version: __APP_VERSION__ },
      },
    });
    ws.receive({ jsonrpc: '2.0', id: ws.sent[0]?.id, result: { userAgent: 'codex/0.180.0' } });

    // 2. initialized notification + thread/start request
    await new Promise((r) => setTimeout(r, 0));
    expect(ws.sent[1]).toEqual({ jsonrpc: '2.0', method: 'initialized' });
    expect(ws.sent[2]).toMatchObject({
      jsonrpc: '2.0',
      method: 'thread/start',
      params: {
        sandbox: 'read-only',
        ephemeral: true,
      },
    });
    ws.receive({
      jsonrpc: '2.0',
      id: ws.sent[2]?.id,
      result: { thread: { id: 'thr_123' } },
    });

    await connectPromise;
    expect(client.threadId).toBe('thr_123');

    // 3. turn/start
    const turnPromise = client.sendPrompt('Plot a sine wave');
    await Promise.resolve();
    expect(ws.sent[3]).toMatchObject({
      jsonrpc: '2.0',
      method: 'turn/start',
      params: {
        threadId: 'thr_123',
        input: [{ type: 'text', text: 'Plot a sine wave', text_elements: [] }],
      },
    });
    ws.receive({ jsonrpc: '2.0', id: ws.sent[3]?.id, result: { turn: { id: 'turn_1' } } });
    await turnPromise;

    // 4. Streaming notifications
    ws.receive({
      jsonrpc: '2.0',
      method: 'item/reasoning/summaryTextDelta',
      params: { threadId: 'thr_123', turnId: 'turn_1', itemId: 'r1', delta: 'Thinking...' },
    });
    ws.receive({
      jsonrpc: '2.0',
      method: 'item/agentMessage/delta',
      params: { threadId: 'thr_123', turnId: 'turn_1', itemId: 'm1', delta: '```ts\n' },
    });
    ws.receive({
      jsonrpc: '2.0',
      method: 'item/agentMessage/delta',
      params: { threadId: 'thr_123', turnId: 'turn_1', itemId: 'm1', delta: 'export function render() { return {}; }\n```' },
    });
    ws.receive({
      jsonrpc: '2.0',
      method: 'turn/completed',
      params: { threadId: 'thr_123', turn: { id: 'turn_1', status: 'completed' } },
    });

    expect(thoughts).toEqual(['Thinking...']);
    expect(deltas.join('')).toContain('export function render()');
    expect(completed).toBe(true);
    client.disconnect();
  });

  it('handles v2 and legacy approval requests and responds with decision', async () => {
    const ws = new MockWebSocket();
    const approvals: PendingApproval[] = [];

    const client = new CodexRpcClient({
      createWebSocket: () => ws,
      onApprovalRequest: (req) => approvals.push(req),
    });

    const connectPromise = client.connect('ws://127.0.0.1:4500');
    ws.open();
    await Promise.resolve();
    ws.receive({ jsonrpc: '2.0', id: ws.sent[0]?.id, result: {} });
    await new Promise((r) => setTimeout(r, 0));
    ws.receive({ jsonrpc: '2.0', id: ws.sent[2]?.id, result: { thread: { id: 'thr_1' } } });
    await connectPromise;

    ws.receive({
      jsonrpc: '2.0',
      id: 'srv-1',
      method: 'item/commandExecution/requestApproval',
      params: { command: 'ls -la', reason: 'Inspect workspace' },
    });
    ws.receive({
      jsonrpc: '2.0',
      id: 'srv-2',
      method: 'item/fileChange/requestApproval',
      params: { reason: 'Write helper file' },
    });
    ws.receive({
      jsonrpc: '2.0',
      id: 'srv-3',
      method: 'execCommandApproval',
      params: { command: ['echo', 'hi'] },
    });

    expect(approvals).toHaveLength(3);
    expect(approvals[0]?.method).toBe('item/commandExecution/requestApproval');
    expect(approvals[1]?.method).toBe('item/fileChange/requestApproval');
    expect(approvals[2]?.method).toBe('execCommandApproval');

    client.respondApproval('srv-1', 'accept');
    client.respondApproval('srv-2', 'decline');

    const lastTwo = ws.sent.slice(-2);
    expect(lastTwo).toEqual([
      { jsonrpc: '2.0', id: 'srv-1', result: { decision: 'accept' } },
      { jsonrpc: '2.0', id: 'srv-2', result: { decision: 'decline' } },
    ]);
    client.disconnect();
  });

  it('preserves error state when onerror is immediately followed by onclose during failed handshake', async () => {
    const ws = new MockWebSocket();
    const states: Array<{ state: string; msg?: string }> = [];

    const client = new CodexRpcClient({
      createWebSocket: () => ws,
      onStateChange: (state, msg) => states.push({ state, msg }),
    });

    const p = client.connect('ws://127.0.0.1:4500');
    ws.onerror?.(new Error('403 Forbidden'));
    ws.onclose?.({ code: 1006, reason: '' });

    await expect(p).rejects.toThrow(/WebSocket connection failed/);
    expect(states.at(-1)?.state).toBe('error');
    expect(states.at(-1)?.msg).toContain('ws://127.0.0.1:4500');
  });

  it('queries model/list and forwards model, effort, summary, and includeCode=false on turn/start', async () => {
    const ws = new MockWebSocket();
    const client = new CodexRpcClient({ createWebSocket: () => ws });

    const connectP = client.connect('ws://127.0.0.1:4500');
    ws.open();
    await Promise.resolve();
    ws.receive({ jsonrpc: '2.0', id: ws.sent[0]?.id, result: {} });
    await new Promise((r) => setTimeout(r, 0));
    ws.receive({ jsonrpc: '2.0', id: ws.sent[2]?.id, result: { thread: { id: 'thr_m' } } });
    await connectP;

    const modelsP = client.listModels();
    await Promise.resolve();
    expect(ws.sent[3]).toMatchObject({ method: 'model/list', params: { includeHidden: false } });
    ws.receive({
      jsonrpc: '2.0',
      id: ws.sent[3]?.id,
      result: {
        data: [
          {
            id: 'm1',
            model: 'gpt-5.3-codex',
            displayName: 'GPT-5.3 Codex',
            description: 'Coding model',
            hidden: false,
            isDefault: true,
            defaultReasoningEffort: 'medium',
            supportedReasoningEfforts: [
              { reasoningEffort: 'low', description: 'Fast' },
              { reasoningEffort: 'medium', description: 'Balanced' },
              { reasoningEffort: 'high', description: 'Deep' },
            ],
          },
          { id: 'm2', model: 'hidden-model', hidden: true },
        ],
      },
    });

    const models = await modelsP;
    expect(models).toHaveLength(1);
    expect(models[0]?.model).toBe('gpt-5.3-codex');
    expect(models[0]?.supportedReasoningEfforts).toHaveLength(3);

    const turnP = client.sendPrompt('Change bar color to orange', {
      currentCode: 'export function render() { return {}; }',
      includeCode: false,
      model: 'gpt-5.3-codex',
      effort: 'low',
    });
    await Promise.resolve();
    expect(ws.sent[4]).toMatchObject({
      method: 'turn/start',
      params: {
        threadId: 'thr_m',
        model: 'gpt-5.3-codex',
        effort: 'low',
        summary: 'concise',
        input: [{ type: 'text', text: 'Change bar color to orange', text_elements: [] }],
      },
    });
    ws.receive({ jsonrpc: '2.0', id: ws.sent[4]?.id, result: { turn: { id: 't2' } } });
    await turnP;
    client.disconnect();
  });

  it('separates multi-item commentary and final_answer messages and reconciles item/completed text without deltas', async () => {
    const ws = new MockWebSocket();
    const deltas: string[] = [];
    const completedItems: Array<{ text: string; phase?: string }> = [];

    const client = new CodexRpcClient({
      createWebSocket: () => ws,
      onAgentDelta: (d) => deltas.push(d),
      onAgentMessageCompleted: (item) => completedItems.push(item),
    });

    const connectP = client.connect('ws://127.0.0.1:4500');
    ws.open();
    await Promise.resolve();
    ws.receive({ jsonrpc: '2.0', id: ws.sent[0]?.id, result: {} });
    await new Promise((r) => setTimeout(r, 0));
    ws.receive({ jsonrpc: '2.0', id: ws.sent[2]?.id, result: { thread: { id: 'thr_multi' } } });
    await connectP;

    // Item 1: commentary streamed via delta
    ws.receive({
      jsonrpc: '2.0',
      method: 'item/started',
      params: { item: { id: 'm1', type: 'agentMessage', phase: 'commentary' } },
    });
    ws.receive({
      jsonrpc: '2.0',
      method: 'item/agentMessage/delta',
      params: { itemId: 'm1', delta: 'Inspecting data/ CSV.' },
    });
    ws.receive({
      jsonrpc: '2.0',
      method: 'item/completed',
      params: { item: { id: 'm1', type: 'agentMessage', phase: 'commentary', text: 'Inspecting data/ CSV.' } },
    });

    // Item 2: final_answer delivered ONLY via item/completed (missed deltas)
    ws.receive({
      jsonrpc: '2.0',
      method: 'item/started',
      params: { item: { id: 'm2', type: 'agentMessage', phase: 'final_answer' } },
    });
    ws.receive({
      jsonrpc: '2.0',
      method: 'item/completed',
      params: {
        item: {
          id: 'm2',
          type: 'agentMessage',
          phase: 'final_answer',
          text: 'Updated chart.\n```ts\nexport function render() { return {}; }\n```',
        },
      },
    });

    expect(deltas.join('')).toBe(
      'Inspecting data/ CSV.\n\nUpdated chart.\n```ts\nexport function render() { return {}; }\n```',
    );
    expect(completedItems).toHaveLength(2);
    expect(completedItems[1]?.phase).toBe('final_answer');
    client.disconnect();
  });

  it('builds protocol-correct approval payloads for v2, permissions, and legacy methods', async () => {
    const cmdApproval: PendingApproval = {
      id: 'a1',
      method: 'item/commandExecution/requestApproval',
      title: 'Command',
      detail: 'ls',
      rawParams: {},
    };
    expect(buildApprovalResponse(cmdApproval, 'accept')).toEqual({ decision: 'accept' });
    expect(buildApprovalResponse(cmdApproval, 'decline')).toEqual({ decision: 'decline' });

    const fileApproval: PendingApproval = {
      id: 'a2',
      method: 'item/fileChange/requestApproval',
      title: 'File',
      detail: 'edit',
      rawParams: {},
    };
    expect(buildApprovalResponse(fileApproval, 'acceptForSession')).toEqual({
      decision: 'acceptForSession',
    });

    const permApproval: PendingApproval = {
      id: 'a3',
      method: 'item/permissions/requestApproval',
      title: 'Permissions',
      detail: 'network',
      rawParams: { permissions: { network: { enabled: true } } },
    };
    expect(buildApprovalResponse(permApproval, 'accept')).toEqual({
      permissions: { network: { enabled: true } },
      scope: 'turn',
    });
    expect(buildApprovalResponse(permApproval, 'acceptForSession')).toEqual({
      permissions: { network: { enabled: true } },
      scope: 'session',
    });
    expect(buildApprovalResponse(permApproval, 'decline')).toEqual({
      permissions: {},
      scope: 'turn',
    });

    const legacyExec: PendingApproval = {
      id: 'a4',
      method: 'execCommandApproval',
      title: 'Legacy Exec',
      detail: 'echo hi',
      rawParams: {},
    };
    expect(buildApprovalResponse(legacyExec, 'accept')).toEqual({ decision: 'approved' });
    expect(buildApprovalResponse(legacyExec, 'acceptForSession')).toEqual({
      decision: 'approved_for_session',
    });
    expect(buildApprovalResponse(legacyExec, 'decline')).toEqual({
      decision: { denied: { rejection: 'Declined in jupyter-js' } },
    });
    expect(buildApprovalResponse(legacyExec, 'cancel')).toEqual({ decision: 'abort' });

    const legacyPatch: PendingApproval = {
      id: 'a5',
      method: 'applyPatchApproval',
      title: 'Legacy Patch',
      detail: 'patch',
      rawParams: {},
    };
    expect(buildApprovalResponse(legacyPatch, 'accept')).toEqual({ decision: 'approved' });

    // Verify respondApproval(PendingApproval, decision) sends the adapted payload over WS
    const ws = new MockWebSocket();
    const client = new CodexRpcClient({ createWebSocket: () => ws });
    const connectP = client.connect('ws://127.0.0.1:4500');
    ws.open();
    await Promise.resolve();
    ws.receive({ jsonrpc: '2.0', id: ws.sent[0]?.id, result: {} });
    await new Promise((r) => setTimeout(r, 0));
    ws.receive({ jsonrpc: '2.0', id: ws.sent[2]?.id, result: { thread: { id: 'thr_ap' } } });
    await connectP;

    client.respondApproval(permApproval, 'acceptForSession');
    client.respondApproval(legacyExec, 'decline');
    expect(ws.sent.slice(-2)).toEqual([
      {
        jsonrpc: '2.0',
        id: 'a3',
        result: { permissions: { network: { enabled: true } }, scope: 'session' },
      },
      {
        jsonrpc: '2.0',
        id: 'a4',
        result: { decision: { denied: { rejection: 'Declined in jupyter-js' } } },
      },
    ]);
    client.disconnect();
  });
});
