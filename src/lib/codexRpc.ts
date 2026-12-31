/**
 * Codex App-Server v2 bidirectional JSON-RPC 2.0 WebSocket client, developer prompt
 * contract, and protocol-specific approval response adapter (ADR 0002 & ADR 0005).
 *
 * @module
 */
import type {
  ApprovalDecision,
  ApprovalMethod,
  CodexModelInfo,
  ConnectionState,
  JsonRpcId,
  PendingApproval,
  ReasoningEffortOption,
  SendPromptOptions,
} from '../types/codex';
import type {
  CodexApprovalResponsePayload,
  CodexGrantedPermissionProfile,
  CodexInitializeParams,
  CodexThreadStartParams,
  CodexTurnStartParams,
} from '../types/codexProtocol';

/** Minimal WebSocket interface enabling deterministic mock transports in unit tests. */
export interface WebSocketLike {
  /** WebSocket ready state (`1 === OPEN`). */
  readyState: number;
  /** Invoked when the WebSocket handshake completes. */
  onopen: (() => void) | null;
  /** Invoked when a text JSON-RPC frame arrives. */
  onmessage: ((ev: { data: string }) => void) | null;
  /** Invoked on transport errors. */
  onerror: ((ev: unknown) => void) | null;
  /** Invoked when the WebSocket closes. */
  onclose: ((ev: { code?: number; reason?: string }) => void) | null;
  /** Transmits a serialized JSON-RPC string frame. */
  send(data: string): void;
  /** Closes the WebSocket connection. */
  close(): void;
}

/** Lifecycle and streaming callbacks accepted by {@link CodexRpcClient}. */
export interface CodexRpcCallbacks {
  /** Optional WebSocket factory override for tests. */
  createWebSocket?: (url: string) => WebSocketLike;
  /** Fires whenever connection/handshake state changes. */
  onStateChange?: (state: ConnectionState, message?: string) => void;
  /** Streams incremental `item/agentMessage/delta` text (with `\n\n` separating distinct items). */
  onAgentDelta?: (delta: string) => void;
  /** Fires when an `agentMessage` item completes with its final reconciled text and optional phase. */
  onAgentMessageCompleted?: (item: { text: string; phase?: string }) => void;
  /** Streams incremental reasoning summary deltas. */
  onReasoningDelta?: (delta: string) => void;
  /** Fires on `turn/completed` with the server turn status (`'completed'`, `'interrupted'`, `'failed'`). */
  onTurnCompleted?: (status: string) => void;
  /** Fires when the server sends a v2 or legacy approval request. */
  onApprovalRequest?: (approval: PendingApproval) => void;
  /** Fires when the server sends a JSON-RPC `error` notification. */
  onServerError?: (message: string) => void;
}

interface PendingRpc {
  resolve: (result: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const APPROVAL_METHODS = new Set<ApprovalMethod>([
  'item/commandExecution/requestApproval',
  'item/fileChange/requestApproval',
  'item/permissions/requestApproval',
  'execCommandApproval',
  'applyPatchApproval',
]);

/**
 * System-level developer instructions injected during `thread/start`, defining the
 * synchronous `render(params, datasets)` QuickJS contract, `@param` syntax, offline GeoJSON
 * map capabilities, and Ocean Sunset palette guidance.
 */
export const NOTEBOOK_DEVELOPER_INSTRUCTIONS = `You are an interactive data visualization engineer inside jupyter-js, a browser-native computational notebook.
When asked to create or modify a visualization:
1. First write a brief 1–3 sentence plain-language summary explaining what you built or changed (including any data source or methodology notes).
2. Then reply with a single self-contained TypeScript fenced code block (\`\`\`ts) that:
   - Declares optional reactive UI controls at the top with human-friendly labels:
     // @param frequency: number = 2 [0.5..10, step=0.1] "Signal Frequency (Hz)"
     // @param enabled: boolean = true "Show Reference Line"
     // @param mode: select = "optA" ["optA", "optB"] "Display Mode"
   - Exports a SYNCHRONOUS \`export function render(params: Record<string, any>, datasets?: Record<string, any>)\` (never \`async\`) returning any Apache ECharts 6 option (line, bar, scatter, pie, heatmap, radar, sankey, candlestick, geo + timeline, etc.):
     - When local datasets are listed in the prompt, read them directly from \`datasets.<key>.rows\` (or \`datasets.<key>.data\` for JSON objects) instead of hardcoding large tables inline.
     - a plain ECharts \`EChartsOption\` JSON-serializable object, OR
     - \`{ connect: true, charts: [option1, option2] }\` for linked multi-chart views, OR
     - \`{ option, maps: { 'custom-map': geoJsonFeatureCollection } }\` to dynamically register custom GeoJSON maps.
     Pre-registered offline GeoJSON maps available for \`geo.map\`: \`'world-regions'\` (6 continents) and \`'usa'\` (7 US macro-regions, NOT 50 individual state polygons). For 50-state visualizations, either plot state coordinates \`[lon, lat, value]\` via \`scatter\`/\`effectScatter\` on \`geo: { map: 'usa' }\` OR return \`{ option, maps: { 'us-states': geoJsonFeatureCollection } }\` with valid state polygons.
   - Uses ONLY pure ES2022 math/data transforms compatible with a QuickJS WASM sandbox (no DOM, no fetch, no imports, no setTimeout). Available global helpers: \`linspace(start, end, count)\`, \`clamp(v, min, max)\`, \`lerp(a, b, t)\`, \`seededRandom(seed)\`.
   - Never returns functions inside the ECharts option (use string formatters like '{b}: {c}') so the option serializes cleanly via JSON.stringify. Prefer the Ocean Sunset palette: #004777, #a30000, #ff7700, #efd28d, #00afb5.`;

/**
 * Translates a UI {@link ApprovalDecision} into the exact JSON-RPC result payload required
 * by the originating Codex approval method (`codex-cli 0.180.0` v2 and legacy bindings).
 *
 * @param approval - Server-initiated approval request metadata.
 * @param decision - User decision chosen in `ApprovalModal`.
 * @returns Protocol-compliant JSON-RPC `result` object.
 */
export function buildApprovalResponse(
  approval: PendingApproval,
  decision: ApprovalDecision,
): CodexApprovalResponsePayload {
  if (
    approval.method === 'execCommandApproval' ||
    approval.method === 'applyPatchApproval'
  ) {
    switch (decision) {
      case 'accept':
        return { decision: 'approved' };
      case 'acceptForSession':
        return { decision: 'approved_for_session' };
      case 'cancel':
        return { decision: 'abort' };
      case 'decline':
      default:
        return { decision: { denied: { rejection: 'Declined in jupyter-js' } } };
    }
  }

  if (approval.method === 'item/permissions/requestApproval') {
    if (decision === 'decline' || decision === 'cancel') {
      return { permissions: {}, scope: 'turn' };
    }
    const raw =
      typeof approval.rawParams === 'object' && approval.rawParams !== null
        ? (approval.rawParams as Record<string, unknown>)
        : {};
    const requested =
      typeof raw.permissions === 'object' && raw.permissions !== null
        ? (raw.permissions as Record<string, unknown>)
        : {};
    const granted: CodexGrantedPermissionProfile = {};
    if (requested.network && typeof requested.network === 'object') {
      granted.network = requested.network as CodexGrantedPermissionProfile['network'];
    }
    if (requested.fileSystem && typeof requested.fileSystem === 'object') {
      granted.fileSystem =
        requested.fileSystem as CodexGrantedPermissionProfile['fileSystem'];
    }
    return {
      permissions: granted,
      scope: decision === 'acceptForSession' ? 'session' : 'turn',
    };
  }

  return { decision };
}

function formatApproval(
  id: JsonRpcId,
  method: ApprovalMethod,
  params: unknown,
): PendingApproval {
  const rec =
    typeof params === 'object' && params !== null
      ? (params as Record<string, unknown>)
      : {};

  if (method === 'item/commandExecution/requestApproval' || method === 'execCommandApproval') {
    const cmd = Array.isArray(rec.command)
      ? rec.command.join(' ')
      : typeof rec.command === 'string'
        ? rec.command
        : JSON.stringify(rec);
    const reason = typeof rec.reason === 'string' ? `\nReason: ${rec.reason}` : '';
    return {
      id,
      method,
      title: 'Command Execution Approval',
      detail: `${cmd}${reason}`,
      rawParams: params,
    };
  }

  if (method === 'item/fileChange/requestApproval' || method === 'applyPatchApproval') {
    const reason = typeof rec.reason === 'string' ? rec.reason : JSON.stringify(rec, null, 2);
    return {
      id,
      method,
      title: 'File Change Approval',
      detail: reason,
      rawParams: params,
    };
  }

  return {
    id,
    method,
    title: 'Permissions Approval',
    detail: JSON.stringify(rec, null, 2),
    rawParams: params,
  };
}

/**
 * Stateful JSON-RPC 2.0 WebSocket client for `codex app-server`.
 *
 * @remarks
 * Performs the required `initialize` -> `initialized` -> `thread/start` handshake,
 * correlates requests with a 30-second timeout, reconciles multi-item `commentary` +
 * `final_answer` agent messages, and preserves handshake errors if `onclose` fires
 * immediately after `onerror`.
 */
export class CodexRpcClient {
  private readonly callbacks: CodexRpcCallbacks;
  private ws: WebSocketLike | null = null;
  private nextId = 0;
  private pending = new Map<JsonRpcId, PendingRpc>();
  private _threadId: string | null = null;
  private _activeTurnId: string | null = null;
  private activeAgentItemId: string | null = null;
  private hadAgentOutputInTurn = false;
  private streamedByItem = new Map<string, string>();

  /**
   * Creates a new disconnected client bound to the given event callbacks.
   *
   * @param callbacks - Event listeners and optional WebSocket factory.
   */
  constructor(callbacks: CodexRpcCallbacks = {}) {
    this.callbacks = callbacks;
  }

  /** Active Codex thread identifier returned by `thread/start`, or `null` when disconnected. */
  get threadId(): string | null {
    return this._threadId;
  }

  /** Active in-flight turn identifier returned by `turn/start`, or `null` when idle. */
  get activeTurnId(): string | null {
    return this._activeTurnId;
  }

  /**
   * Opens the WebSocket connection and completes `initialize`, `initialized`, and `thread/start`.
   *
   * @param url - WebSocket URL (direct or `/__codex_proxy` / `/__codex_bridge`).
   * @throws Error if the WebSocket fails to open or the handshake RPC rejects.
   */
  async connect(url: string): Promise<void> {
    this.disconnect();
    this.callbacks.onStateChange?.('connecting', `Connecting to ${url}...`);

    const ws = this.callbacks.createWebSocket
      ? this.callbacks.createWebSocket(url)
      : (new WebSocket(url) as unknown as WebSocketLike);
    this.ws = ws;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let opened = false;
      ws.onopen = () => {
        if (settled) return;
        settled = true;
        opened = true;
        resolve();
      };
      ws.onerror = () => {
        if (settled) return;
        settled = true;
        const msg = `WebSocket connection failed (${url})`;
        this.callbacks.onStateChange?.('error', msg);
        reject(new Error(msg));
      };
      ws.onclose = (ev) => {
        if (!settled) {
          settled = true;
          const msg = `WebSocket closed before opening (${ev.code ?? 'unknown'})`;
          this.callbacks.onStateChange?.('error', msg);
          reject(new Error(msg));
          return;
        }
        if (!opened) {
          // Handshake already failed via onerror; preserve 'error' state instead of overwriting with 'disconnected'
          return;
        }
        this.rejectAllPending(new Error('WebSocket disconnected'));
        this._threadId = null;
        this._activeTurnId = null;
        this.callbacks.onStateChange?.('disconnected', ev.reason || 'Disconnected');
      };
      ws.onmessage = (ev) => {
        this.handleRawMessage(ev.data);
      };
    });

    try {
      // 1. initialize
      const initParams: CodexInitializeParams = {
        clientInfo: {
          name: 'jupyter-js',
          title: 'jupyter-js Interactive Notebook',
          version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.6.0',
        },
        capabilities: null,
      };
      await this.request('initialize', initParams);

      // 2. initialized notification (no id)
      this.notify('initialized');

      // 3. thread/start with notebook developerInstructions & read-only sandbox
      const threadParams: CodexThreadStartParams = {
        developerInstructions: NOTEBOOK_DEVELOPER_INSTRUCTIONS,
        sandbox: 'read-only',
        approvalPolicy: 'on-request',
        ephemeral: true,
      };
      const threadRes = (await this.request('thread/start', threadParams)) as {
        thread?: { id?: string };
      };

      const threadId = threadRes?.thread?.id;
      if (!threadId) {
        throw new Error('codex app-server did not return a thread.id');
      }
      this._threadId = threadId;
      this.callbacks.onStateChange?.('connected', `Connected (thread ${threadId.slice(0, 8)})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.callbacks.onStateChange?.('error', msg);
      this.disconnect();
      throw err;
    }
  }

  /**
   * Queries `model/list` (`includeHidden: false`) and normalizes visible Codex models
   * and their per-model reasoning effort catalogs.
   *
   * @returns Normalized list of available {@link CodexModelInfo} entries.
   */
  async listModels(): Promise<CodexModelInfo[]> {
    const res = (await this.request('model/list', {
      includeHidden: false,
    })) as { data?: Array<Record<string, unknown>> };

    const rawList = Array.isArray(res?.data) ? res.data : [];
    return rawList
      .filter((item) => item && item.hidden !== true && typeof item.model === 'string')
      .map((item) => {
        const efforts = Array.isArray(item.supportedReasoningEfforts)
          ? (item.supportedReasoningEfforts as ReasoningEffortOption[]).filter(
              (e) => e && typeof e.reasoningEffort === 'string',
            )
          : [];
        return {
          id: typeof item.id === 'string' ? item.id : String(item.model),
          model: String(item.model),
          displayName:
            typeof item.displayName === 'string' && item.displayName.trim()
              ? item.displayName
              : String(item.model),
          description: typeof item.description === 'string' ? item.description : '',
          isDefault: Boolean(item.isDefault),
          defaultReasoningEffort:
            typeof item.defaultReasoningEffort === 'string'
              ? item.defaultReasoningEffort
              : 'medium',
          supportedReasoningEfforts: efforts,
        };
      });
  }

  /**
   * Submits a natural-language prompt as a new `turn/start` on the active Codex thread.
   *
   * @param prompt - User instruction describing the chart to create or modify.
   * @param codeOrOptions - Either raw current cell code or structured {@link SendPromptOptions}.
   * @throws Error if the client is not connected to an active thread.
   */
  async sendPrompt(
    prompt: string,
    codeOrOptions?: string | SendPromptOptions,
  ): Promise<void> {
    if (!this._threadId) {
      throw new Error('Not connected to codex app-server.');
    }

    const opts: SendPromptOptions =
      typeof codeOrOptions === 'string'
        ? { currentCode: codeOrOptions, includeCode: true }
        : (codeOrOptions ?? {});

    const shouldAttachCode =
      opts.includeCode !== false && Boolean(opts.currentCode && opts.currentCode.trim());

    const sections: string[] = [prompt];
    if (opts.datasetsContext && opts.datasetsContext.trim()) {
      sections.push(opts.datasetsContext.trim());
    }
    if (shouldAttachCode) {
      sections.push(`Current cell code for reference:\n\`\`\`ts\n${opts.currentCode}\n\`\`\``);
    }
    const fullText = sections.join('\n\n');

    const params: CodexTurnStartParams = {
      threadId: this._threadId,
      input: [{ type: 'text', text: fullText, text_elements: [] }],
      summary: opts.summary ?? 'concise',
      ...(opts.model ? { model: opts.model } : {}),
      ...(opts.effort ? { effort: opts.effort } : {}),
    };

    const res = (await this.request('turn/start', params)) as {
      turn?: { id?: string };
    };

    this.resetTurnBuffers();
    this._activeTurnId = res?.turn?.id ?? null;
  }

  /** Requests graceful cancellation of the currently streaming turn via `turn/interrupt`. */
  async interruptTurn(): Promise<void> {
    if (!this._threadId || !this._activeTurnId) return;
    await this.request('turn/interrupt', {
      threadId: this._threadId,
      turnId: this._activeTurnId,
    });
  }

  /**
   * Sends a JSON-RPC 2.0 approval response for a server-initiated approval request.
   *
   * @param approvalOrId - Full {@link PendingApproval} (preferred for protocol adaptation) or raw request ID.
   * @param decision - User's chosen approval decision.
   */
  respondApproval(
    approvalOrId: PendingApproval | JsonRpcId,
    decision: ApprovalDecision,
  ): void {
    const isApprovalObj =
      typeof approvalOrId === 'object' &&
      approvalOrId !== null &&
      'id' in approvalOrId &&
      'method' in approvalOrId;
    const id = isApprovalObj ? approvalOrId.id : approvalOrId;
    const result = isApprovalObj
      ? buildApprovalResponse(approvalOrId, decision)
      : { decision };
    this.sendJson({
      jsonrpc: '2.0',
      id,
      result,
    });
  }

  /** Closes the WebSocket, rejects pending RPC requests, and resets thread/turn buffers. */
  disconnect(): void {
    this.rejectAllPending(new Error('Disconnected'));
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onerror = null;
      this.ws.onclose = null;
      try {
        this.ws.close();
      } catch {
        // ignore close error
      }
      this.ws = null;
    }
    this._threadId = null;
    this._activeTurnId = null;
    this.resetTurnBuffers();
    this.callbacks.onStateChange?.('disconnected');
  }

  private resetTurnBuffers(): void {
    this.activeAgentItemId = null;
    this.hadAgentOutputInTurn = false;
    this.streamedByItem.clear();
  }

  private request(method: string, params?: unknown, timeoutMs = 30000): Promise<unknown> {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`JSON-RPC timeout waiting for ${method}`));
      }, timeoutMs);

      this.pending.set(id, { resolve, reject, timer });
      this.sendJson({
        jsonrpc: '2.0',
        id,
        method,
        ...(params !== undefined ? { params } : {}),
      });
    });
  }

  private notify(method: string, params?: unknown): void {
    this.sendJson({
      jsonrpc: '2.0',
      method,
      ...(params !== undefined ? { params } : {}),
    });
  }

  private sendJson(payload: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== 1) {
      throw new Error('WebSocket is not open.');
    }
    this.ws.send(JSON.stringify(payload));
  }

  private handleRawMessage(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    // Response to a client request
    if ('id' in msg && !('method' in msg)) {
      const id = msg.id as JsonRpcId;
      const pending = this.pending.get(id);
      if (!pending) return;
      this.pending.delete(id);
      clearTimeout(pending.timer);
      if ('error' in msg && msg.error) {
        const errObj = msg.error as { message?: string };
        pending.reject(new Error(errObj.message || 'JSON-RPC error'));
      } else {
        pending.resolve(msg.result);
      }
      return;
    }

    // Server-initiated request (has both id and method)
    if ('id' in msg && typeof msg.method === 'string') {
      const method = msg.method as ApprovalMethod;
      const id = msg.id as JsonRpcId;
      if (APPROVAL_METHODS.has(method)) {
        this.callbacks.onApprovalRequest?.(formatApproval(id, method, msg.params));
      } else {
        this.sendJson({
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Unsupported server request: ${msg.method}` },
        });
      }
      return;
    }

    // Server notification (method without id)
    if (typeof msg.method === 'string') {
      const params =
        typeof msg.params === 'object' && msg.params !== null
          ? (msg.params as Record<string, unknown>)
          : {};

      if (msg.method === 'item/started') {
        const item = params.item as { id?: unknown; type?: unknown } | undefined;
        if (item?.type === 'agentMessage' && typeof item.id === 'string') {
          this.activeAgentItemId = item.id;
        }
      } else if (msg.method === 'item/agentMessage/delta' && typeof params.delta === 'string') {
        const itemId =
          typeof params.itemId === 'string'
            ? params.itemId
            : this.activeAgentItemId ?? '__default';
        const existing = this.streamedByItem.get(itemId);
        if (existing === undefined && this.hadAgentOutputInTurn) {
          this.callbacks.onAgentDelta?.('\n\n');
        }
        this.streamedByItem.set(itemId, (existing ?? '') + params.delta);
        this.hadAgentOutputInTurn = true;
        this.callbacks.onAgentDelta?.(params.delta);
      } else if (msg.method === 'item/completed') {
        const item = params.item as
          | { id?: unknown; type?: unknown; text?: unknown; phase?: unknown }
          | undefined;
        if (item?.type === 'agentMessage' && typeof item.text === 'string' && item.text.length > 0) {
          const itemId =
            typeof item.id === 'string'
              ? item.id
              : this.activeAgentItemId ?? '__completed';
          const already = this.streamedByItem.get(itemId);
          if (already === undefined) {
            if (this.hadAgentOutputInTurn) {
              this.callbacks.onAgentDelta?.('\n\n');
            }
            this.streamedByItem.set(itemId, item.text);
            this.hadAgentOutputInTurn = true;
            this.callbacks.onAgentDelta?.(item.text);
          } else if (item.text.length > already.length && item.text.startsWith(already)) {
            const missing = item.text.slice(already.length);
            this.streamedByItem.set(itemId, item.text);
            this.callbacks.onAgentDelta?.(missing);
          }
          this.callbacks.onAgentMessageCompleted?.({
            text: item.text,
            ...(typeof item.phase === 'string' ? { phase: item.phase } : {}),
          });
        }
      } else if (
        (msg.method === 'item/reasoning/summaryTextDelta' ||
          msg.method === 'item/reasoning/textDelta') &&
        typeof params.delta === 'string'
      ) {
        this.callbacks.onReasoningDelta?.(params.delta);
      } else if (msg.method === 'turn/completed') {
        const turn = params.turn as { status?: string } | undefined;
        this._activeTurnId = null;
        this.resetTurnBuffers();
        this.callbacks.onTurnCompleted?.(turn?.status ?? 'completed');
      } else if (msg.method === 'error') {
        const errMsg =
          typeof params.message === 'string'
            ? params.message
            : JSON.stringify(params);
        this.callbacks.onServerError?.(errMsg);
      }
    }
  }

  private rejectAllPending(err: Error): void {
    for (const [, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.reject(err);
    }
    this.pending.clear();
  }
}
