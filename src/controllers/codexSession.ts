/**
 * Headless controller managing the Codex App-Server session lifecycle, dynamic model/effort
 * selection, Context & Cache prompt memoization, streaming buffers, and approval queues (ADR 0005).
 *
 * @module
 */
import { createSignal, type Accessor } from 'solid-js';
import {
  buildPromptCacheKey,
  loadCodexPrefs,
  resolveModelAndEffort,
  saveCodexPrefs,
} from '../lib/codexPrefs';
import { buildCodexConnectionUrl } from '../lib/codexProxy';
import { CodexRpcClient, type CodexRpcCallbacks } from '../lib/codexRpc';
import type { StorageLike } from '../lib/historyStore';
import { extractCodeBlock } from '../lib/paramParser';
import type {
  ApprovalDecision,
  CodexModelInfo,
  ConnectionState,
  PendingApproval,
  SendPromptOptions,
} from '../types/codex';
import type { ExecutionError } from './executionController';

/** Narrow RPC client surface consumed by {@link createCodexSession} for testability. */
export interface CodexClientLike {
  /** Opens and handshakes a WebSocket connection to `codex app-server`. */
  connect(url: string): Promise<void>;
  /** Lists visible Codex models and supported reasoning efforts. */
  listModels(): Promise<CodexModelInfo[]>;
  /** Starts a new inference turn on the active thread. */
  sendPrompt(prompt: string, codeOrOptions?: string | SendPromptOptions): Promise<void>;
  /** Interrupts the active inference turn. */
  interruptTurn(): Promise<void>;
  /** Responds to a queued approval request using protocol-appropriate formatting. */
  respondApproval(approval: PendingApproval, decision: ApprovalDecision): void;
  /** Disconnects the WebSocket and resets client thread state. */
  disconnect(): void;
}

/** Injectable dependencies for {@link createCodexSession}. */
export interface CodexSessionDeps {
  /** Optional storage override for persisted model/effort/cache preferences. */
  storage?: StorageLike | null;
  /** Optional RPC client factory override for unit tests. */
  createClient?: (callbacks: CodexRpcCallbacks) => CodexClientLike;
  /** Returns the active Notebook Cell TypeScript code. */
  getCurrentCode: () => string;
  /** Returns the compact dataset schema summary for Codex prompt injection. */
  getDatasetsContext: () => string;
  /** Returns the active sandbox or ECharts error for one-click "Ask Codex to Fix Error". */
  getSandboxError: () => ExecutionError | null;
  /** Invoked when a turn finishes with Markdown ready for code extraction and execution. */
  onAgentCodeReady: (markdown: string, promptLabel: string) => void;
  /** Optional callback for transient turn status notices (e.g. interrupted turns). */
  onNotice?: (message: string) => void;
}

/** Reactive state and actions exposed by {@link createCodexSession}. */
export interface CodexSession {
  /** Configured direct WebSocket URL (default: `'ws://127.0.0.1:4500'`). */
  wsUrl: Accessor<string>;
  /** Updates the target WebSocket URL. */
  setWsUrl: (url: string) => void;
  /** Whether to connect via the Vite dev-server stdio bridge (`/__codex_bridge`). */
  useDevBridge: Accessor<boolean>;
  /** Toggles between direct/proxied WebSocket mode and Vite stdio bridge mode. */
  setUseDevBridge: (useBridge: boolean) => void;
  /** Current WebSocket & handshake state. */
  connectionState: Accessor<ConnectionState>;
  /** Human-readable connection or server error detail. */
  connectionMessage: Accessor<string>;
  /** Dynamically queried Codex model catalog. */
  models: Accessor<CodexModelInfo[]>;
  /** Active model identifier persisted in `localStorage`. */
  selectedModel: Accessor<string>;
  /** Active reasoning effort identifier persisted in `localStorage`. */
  selectedEffort: Accessor<string>;
  /** Whether prompt thread-context reuse and local response caching are enabled. */
  contextCacheEnabled: Accessor<boolean>;
  /** Badge label shown when a prompt is served from the local turn cache. */
  cacheHitNotice: Accessor<string>;
  /** `true` while waiting for a Codex turn to complete. */
  streaming: Accessor<boolean>;
  /** Streamed reasoning summary text for the current/latest turn. */
  thoughtText: Accessor<string>;
  /** Streamed agent prose and code Markdown for the current/latest turn. */
  agentText: Accessor<string>;
  /** Most recently submitted user prompt (enables "Reuse Last Prompt"). */
  lastPrompt: Accessor<string>;
  /** FIFO queue of pending server-initiated approval requests. */
  approvalQueue: Accessor<PendingApproval[]>;
  /** Connects to Codex, queries `model/list`, and reconciles saved preferences. */
  connect: (locationProtocol: string, locationHost: string) => Promise<void>;
  /** Disconnects from Codex and clears in-flight streaming/approval state. */
  disconnect: () => void;
  /** Selects a model and reconciles a supported reasoning effort level. */
  selectModel: (nextModel: string) => void;
  /** Updates and persists the selected reasoning effort level. */
  selectEffort: (nextEffort: string) => void;
  /** Enables or disables Context & Cache and persists the setting. */
  toggleContextCache: (enabled: boolean) => void;
  /** Submits a prompt (serving from local cache when eligible) and streams responses. */
  submitPrompt: (prompt: string, forceIncludeCode?: boolean) => Promise<void>;
  /** Sends a targeted repair prompt using the current sandbox/render error. */
  askFixError: () => void;
  /** Interrupts the active Codex turn. */
  interrupt: () => Promise<void>;
  /** Resolves the front approval request in `approvalQueue` and pops it. */
  decideApproval: (decision: ApprovalDecision) => void;
  /** Cleans up the session on unmount. */
  dispose: () => void;
}

/**
 * Creates a headless Codex App-Server session controller managing connection state,
 * dynamic models, local prompt caching, multi-item `final_answer` selection, and approvals.
 *
 * @param deps - Injectable client factory, state readers, and code-ready callback.
 * @returns Reactive {@link CodexSession} handle.
 */
export function createCodexSession(deps: CodexSessionDeps): CodexSession {
  const storage = deps.storage;
  const initialPrefs = loadCodexPrefs(storage);

  const [wsUrl, setWsUrl] = createSignal('ws://127.0.0.1:4500');
  const [useDevBridge, setUseDevBridge] = createSignal(false);
  const [connectionState, setConnectionState] =
    createSignal<ConnectionState>('disconnected');
  const [connectionMessage, setConnectionMessage] = createSignal('');
  const [models, setModels] = createSignal<CodexModelInfo[]>([]);
  const [selectedModel, setSelectedModel] = createSignal<string>(initialPrefs.model);
  const [selectedEffort, setSelectedEffort] = createSignal<string>(initialPrefs.effort);
  const [contextCacheEnabled, setContextCacheEnabled] = createSignal<boolean>(
    initialPrefs.contextCacheEnabled,
  );
  const [cacheHitNotice, setCacheHitNotice] = createSignal('');
  const [streaming, setStreaming] = createSignal(false);
  const [thoughtText, setThoughtText] = createSignal('');
  const [agentText, setAgentText] = createSignal('');
  const [lastPrompt, setLastPrompt] = createSignal('');
  const [approvalQueue, setApprovalQueue] = createSignal<PendingApproval[]>([]);

  let lastThreadSyncedCode: string | null = null;
  let pendingCacheKey: string | null = null;
  let finalAnswerText: string | null = null;
  const promptResponseCache = new Map<
    string,
    { thought: string; agent: string; preferred: string }
  >();

  const clientFactory =
    deps.createClient ?? ((callbacks) => new CodexRpcClient(callbacks));

  const client: CodexClientLike = clientFactory({
    onStateChange: (state, msg) => {
      setConnectionState(state);
      if (msg !== undefined) setConnectionMessage(msg);
      if (state === 'disconnected' || state === 'error') {
        setStreaming(false);
        pendingCacheKey = null;
        finalAnswerText = null;
        setApprovalQueue([]);
      }
    },
    onReasoningDelta: (delta) => {
      setThoughtText((prev) => prev + delta);
    },
    onAgentDelta: (delta) => {
      setAgentText((prev) => prev + delta);
    },
    onAgentMessageCompleted: (item) => {
      if (item.phase === 'final_answer' || !finalAnswerText) {
        finalAnswerText = item.text;
      }
    },
    onTurnCompleted: (status) => {
      setStreaming(false);
      const fullText = agentText();
      const preferred =
        finalAnswerText && extractCodeBlock(finalAnswerText)
          ? finalAnswerText
          : fullText;
      finalAnswerText = null;

      if (status !== 'completed') {
        pendingCacheKey = null;
        deps.onNotice?.(`Codex turn ${status} — cell unchanged.`);
        return;
      }

      const extracted = extractCodeBlock(preferred);
      if (pendingCacheKey && contextCacheEnabled() && fullText && extracted) {
        promptResponseCache.set(pendingCacheKey, {
          thought: thoughtText(),
          agent: fullText,
          preferred,
        });
      }
      pendingCacheKey = null;
      if (extracted) {
        lastThreadSyncedCode = extracted;
      }
      deps.onAgentCodeReady(preferred, lastPrompt());
    },
    onApprovalRequest: (approval) => {
      setApprovalQueue((prev) => [...prev, approval]);
    },
    onServerError: (msg) => {
      setStreaming(false);
      pendingCacheKey = null;
      setConnectionMessage(`Server error: ${msg}`);
    },
  });

  function persistPrefs(
    nextModel = selectedModel(),
    nextEffort = selectedEffort(),
    nextCache = contextCacheEnabled(),
  ): void {
    saveCodexPrefs(
      {
        model: nextModel,
        effort: nextEffort,
        contextCacheEnabled: nextCache,
      },
      storage,
    );
  }

  function selectModel(nextModel: string): void {
    const resolved = resolveModelAndEffort(models(), {
      model: nextModel,
      effort: selectedEffort(),
      contextCacheEnabled: contextCacheEnabled(),
    });
    setSelectedModel(resolved.model);
    setSelectedEffort(resolved.effort);
    persistPrefs(resolved.model, resolved.effort, contextCacheEnabled());
  }

  function selectEffort(nextEffort: string): void {
    setSelectedEffort(nextEffort);
    persistPrefs(selectedModel(), nextEffort, contextCacheEnabled());
  }

  function toggleContextCache(enabled: boolean): void {
    setContextCacheEnabled(enabled);
    persistPrefs(selectedModel(), selectedEffort(), enabled);
  }

  async function connect(locationProtocol: string, locationHost: string): Promise<void> {
    const targetUrl = buildCodexConnectionUrl({
      wsUrl: wsUrl(),
      useDevBridge: useDevBridge(),
      locationProtocol,
      locationHost,
    });
    try {
      await client.connect(targetUrl);
      lastThreadSyncedCode = null;
      try {
        const fetched = await client.listModels();
        setModels(fetched);
        const resolved = resolveModelAndEffort(fetched, loadCodexPrefs(storage));
        setSelectedModel(resolved.model);
        setSelectedEffort(resolved.effort);
        persistPrefs(resolved.model, resolved.effort, contextCacheEnabled());
      } catch {
        // model/list optional if server disables it
      }
    } catch (err) {
      setConnectionState('error');
      setConnectionMessage(err instanceof Error ? err.message : String(err));
    }
  }

  function disconnect(): void {
    client.disconnect();
    lastThreadSyncedCode = null;
    pendingCacheKey = null;
    finalAnswerText = null;
    setStreaming(false);
    setApprovalQueue([]);
  }

  async function submitPrompt(
    prompt: string,
    forceIncludeCode = false,
  ): Promise<void> {
    setLastPrompt(prompt);
    setCacheHitNotice('');

    const current = deps.getCurrentCode();
    const datasetsCtx = deps.getDatasetsContext();
    const cacheKey = buildPromptCacheKey({
      prompt: datasetsCtx ? `${prompt}\n${datasetsCtx}` : prompt,
      code: current,
      model: selectedModel(),
      effort: selectedEffort(),
    });

    if (contextCacheEnabled() && !forceIncludeCode) {
      const cached = promptResponseCache.get(cacheKey);
      if (cached) {
        setThoughtText(cached.thought);
        setAgentText(cached.agent);
        setCacheHitNotice('Local cache hit');
        deps.onAgentCodeReady(cached.preferred, prompt);
        return;
      }
    }

    const codeChangedSinceLastTurn = current !== lastThreadSyncedCode;
    const includeCode =
      forceIncludeCode || !contextCacheEnabled() || codeChangedSinceLastTurn;

    pendingCacheKey = cacheKey;
    finalAnswerText = null;
    setThoughtText('');
    setAgentText('');
    setStreaming(true);
    try {
      await client.sendPrompt(prompt, {
        currentCode: current || undefined,
        includeCode,
        datasetsContext: datasetsCtx || undefined,
        model: selectedModel() || undefined,
        effort: selectedEffort() || undefined,
        summary: 'concise',
      });
      if (includeCode && current) {
        lastThreadSyncedCode = current;
      }
    } catch (err) {
      setStreaming(false);
      pendingCacheKey = null;
      setConnectionMessage(err instanceof Error ? err.message : String(err));
    }
  }

  function askFixError(): void {
    const err = deps.getSandboxError();
    if (!err) return;
    const fixPrompt = `The previous cell failed with a ${err.kind} error: "${err.message}". Please fix the TypeScript cell so it exports a synchronous \`export function render(params)\` returning a valid JSON-serializable ECharts option while preserving all data.`;
    void submitPrompt(fixPrompt, true);
  }

  async function interrupt(): Promise<void> {
    await client.interruptTurn();
  }

  function decideApproval(decision: ApprovalDecision): void {
    const [first, ...rest] = approvalQueue();
    if (!first) return;
    client.respondApproval(first, decision);
    setApprovalQueue(rest);
  }

  function dispose(): void {
    disconnect();
  }

  return {
    wsUrl,
    setWsUrl,
    useDevBridge,
    setUseDevBridge,
    connectionState,
    connectionMessage,
    models,
    selectedModel,
    selectedEffort,
    contextCacheEnabled,
    cacheHitNotice,
    streaming,
    thoughtText,
    agentText,
    lastPrompt,
    approvalQueue,
    connect,
    disconnect,
    selectModel,
    selectEffort,
    toggleContextCache,
    submitPrompt,
    askFixError,
    interrupt,
    decideApproval,
    dispose,
  };
}
