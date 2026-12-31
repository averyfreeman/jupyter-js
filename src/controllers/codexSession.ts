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

export interface CodexClientLike {
  connect(url: string): Promise<void>;
  listModels(): Promise<CodexModelInfo[]>;
  sendPrompt(prompt: string, codeOrOptions?: string | SendPromptOptions): Promise<void>;
  interruptTurn(): Promise<void>;
  respondApproval(approval: PendingApproval, decision: ApprovalDecision): void;
  disconnect(): void;
}

export interface CodexSessionDeps {
  storage?: StorageLike | null;
  createClient?: (callbacks: CodexRpcCallbacks) => CodexClientLike;
  getCurrentCode: () => string;
  getDatasetsContext: () => string;
  getSandboxError: () => ExecutionError | null;
  onAgentCodeReady: (markdown: string, promptLabel: string) => void;
  onNotice?: (message: string) => void;
}

export interface CodexSession {
  wsUrl: Accessor<string>;
  setWsUrl: (url: string) => void;
  useDevBridge: Accessor<boolean>;
  setUseDevBridge: (useBridge: boolean) => void;
  connectionState: Accessor<ConnectionState>;
  connectionMessage: Accessor<string>;
  models: Accessor<CodexModelInfo[]>;
  selectedModel: Accessor<string>;
  selectedEffort: Accessor<string>;
  contextCacheEnabled: Accessor<boolean>;
  cacheHitNotice: Accessor<string>;
  streaming: Accessor<boolean>;
  thoughtText: Accessor<string>;
  agentText: Accessor<string>;
  lastPrompt: Accessor<string>;
  approvalQueue: Accessor<PendingApproval[]>;
  connect: (locationProtocol: string, locationHost: string) => Promise<void>;
  disconnect: () => void;
  selectModel: (nextModel: string) => void;
  selectEffort: (nextEffort: string) => void;
  toggleContextCache: (enabled: boolean) => void;
  submitPrompt: (prompt: string, forceIncludeCode?: boolean) => Promise<void>;
  askFixError: () => void;
  interrupt: () => Promise<void>;
  decideApproval: (decision: ApprovalDecision) => void;
  dispose: () => void;
}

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
