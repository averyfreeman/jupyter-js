/**
 * Codex App-Server prompt composer, dynamic model/reasoning selectors, separated
 * Agent Message vs. Generated Code Stream drawer, and collapsible connection setup.
 *
 * @module
 */
import { createEffect, createMemo, createSignal, For, Show, type Component } from 'solid-js';
import type { CodexModelInfo, ConnectionState } from '../types/codex';
import type { SandboxErrorKind } from '../types/sandbox';
import { formatEffortLabel } from '../lib/codexPrefs';
import { splitAgentResponse } from '../lib/paramParser';

/** Props accepted by {@link AgentPromptBar}. */
export interface AgentPromptBarProps {
  /** Target WebSocket URL for `codex app-server`. */
  wsUrl: string;
  /** Updates `wsUrl`. */
  onWsUrlChange: (url: string) => void;
  /** Whether Vite stdio bridge mode is enabled. */
  useDevBridge: boolean;
  /** Toggles Vite stdio bridge mode. */
  onToggleDevBridge: (useBridge: boolean) => void;
  /** Active Codex connection state. */
  connectionState: ConnectionState;
  /** Status or error text associated with the connection. */
  connectionMessage: string;
  /** Initiates connection and handshake. */
  onConnect: () => void;
  /** Disconnects from `codex app-server`. */
  onDisconnect: () => void;
  /** Available models queried via `model/list`. */
  models: CodexModelInfo[];
  /** Currently selected model ID. */
  selectedModel: string;
  /** Updates the selected model ID. */
  onSelectModel: (model: string) => void;
  /** Currently selected reasoning effort ID. */
  selectedEffort: string;
  /** Updates the selected reasoning effort ID. */
  onSelectEffort: (effort: string) => void;
  /** Whether Context & Cache is enabled. */
  contextCacheEnabled: boolean;
  /** Toggles Context & Cache. */
  onToggleContextCache: (enabled: boolean) => void;
  /** `true` while a turn is actively streaming. */
  streaming: boolean;
  /** Accumulated reasoning summary text. */
  thoughtText: string;
  /** Accumulated agent response Markdown. */
  agentText: string;
  /** Last submitted user prompt for one-click reuse. */
  lastPrompt: string;
  /** Non-empty badge label when the latest turn hit local cache. */
  cacheHitNotice: string;
  /** Active sandbox/render error enabling "Ask Codex to Fix Error". */
  sandboxError: { kind: SandboxErrorKind; message: string } | null;
  /** Submits a new natural-language visualization prompt. */
  onSubmitPrompt: (prompt: string) => void;
  /** Sends a targeted fix prompt for `sandboxError`. */
  onAskCodexFix: () => void;
  /** Interrupts the active streaming turn. */
  onInterrupt: () => void;
}

/** Natural-language Codex prompt panel with model/effort controls and live response drawer. */
export const AgentPromptBar: Component<AgentPromptBarProps> = (props) => {
  const [prompt, setPrompt] = createSignal('');
  const [drawerOpen, setDrawerOpen] = createSignal(false);
  const [setupOpen, setSetupOpen] = createSignal(false);
  const [atBottom, setAtBottom] = createSignal(true);
  let streamRef: HTMLDivElement | undefined;

  const activeModelInfo = createMemo(() =>
    props.models.find((m) => m.model === props.selectedModel),
  );

  const availableEfforts = createMemo(() => {
    const info = activeModelInfo();
    if (info && info.supportedReasoningEfforts.length > 0) {
      return info.supportedReasoningEfforts;
    }
    return [
      { reasoningEffort: 'low', description: 'Faster responses' },
      { reasoningEffort: 'medium', description: 'Balanced reasoning' },
      { reasoningEffort: 'high', description: 'Deeper reasoning' },
    ];
  });

  const parsedStream = createMemo(() => splitAgentResponse(props.agentText));

  function updateScrollState(): void {
    if (!streamRef) return;
    const distance =
      streamRef.scrollHeight - streamRef.scrollTop - streamRef.clientHeight;
    setAtBottom(distance < 24);
  }

  function jumpToBottom(): void {
    if (!streamRef) return;
    streamRef.scrollTop = streamRef.scrollHeight;
    setAtBottom(true);
  }

  createEffect(() => {
    void props.thoughtText;
    void props.agentText;
    if (drawerOpen() && streamRef) {
      if (atBottom()) {
        streamRef.scrollTop = streamRef.scrollHeight;
      } else {
        updateScrollState();
      }
    }
  });

  function submit(): void {
    const text = prompt().trim();
    if (!text || props.connectionState !== 'connected' || props.streaming) return;
    setDrawerOpen(true);
    props.onSubmitPrompt(text);
    setPrompt('');
  }

  const statusDotClass = () => {
    switch (props.connectionState) {
      case 'connected':
        return 'bg-success';
      case 'connecting':
        return 'bg-warning';
      case 'error':
        return 'bg-error';
      default:
        return 'bg-base-content/30';
    }
  };

  return (
    <div class="p-3 flex flex-col gap-2.5">
      {/* Inference Controls: Dynamic Model, Per-Model Reasoning Effort & Context Cache */}
      <div class="flex flex-wrap items-center gap-2 text-xs">
        <label class="flex items-center gap-1.5">
          <span class="opacity-70 font-medium">Model</span>
          <select
            class="select select-bordered select-xs font-mono max-w-52"
            aria-label="Select Codex model"
            disabled={props.connectionState !== 'connected' || props.models.length === 0}
            value={props.selectedModel}
            onChange={(e) => props.onSelectModel(e.currentTarget.value)}
          >
            <Show
              when={props.models.length > 0}
              fallback={<option value="">Connect to load models</option>}
            >
              <For each={props.models}>
                {(m) => (
                  <option value={m.model} title={m.description}>
                    {m.displayName}
                  </option>
                )}
              </For>
            </Show>
          </select>
        </label>

        <label class="flex items-center gap-1.5">
          <span class="opacity-70 font-medium">Reasoning</span>
          <select
            class="select select-bordered select-xs font-mono"
            aria-label="Select reasoning level"
            disabled={props.connectionState !== 'connected'}
            value={props.selectedEffort}
            onChange={(e) => props.onSelectEffort(e.currentTarget.value)}
          >
            <For each={availableEfforts()}>
              {(opt) => (
                <option value={opt.reasoningEffort} title={opt.description}>
                  {formatEffortLabel(opt.reasoningEffort)}
                </option>
              )}
            </For>
          </select>
        </label>

        <label
          class="label cursor-pointer gap-1.5 py-0 ml-auto"
          title="Reuse thread context without resending unchanged cell code (preserves prompt cache) and memoize identical turns locally"
        >
          <span class="label-text text-xs opacity-75">Context &amp; Cache</span>
          <input
            type="checkbox"
            class="toggle toggle-xs toggle-success"
            checked={props.contextCacheEnabled}
            onChange={(e) => props.onToggleContextCache(e.currentTarget.checked)}
          />
        </label>
      </div>

      <div class="flex flex-col gap-2">
        <textarea
          rows={4}
          class="textarea textarea-bordered w-full resize-y min-h-24 text-sm leading-snug"
          placeholder={
            props.connectionState === 'connected'
              ? 'Describe the visualization you want Codex to build or refine (⌘↵ / Ctrl+Enter to send)...'
              : 'Expand "Codex App-Server Connection" below to connect, or edit/run cells directly offline...'
          }
          value={prompt()}
          disabled={props.connectionState !== 'connected'}
          onInput={(e) => setPrompt(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              submit();
            }
          }}
        />

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <Show when={props.thoughtText || props.agentText}>
              <button
                type="button"
                class="btn btn-ghost btn-xs"
                onClick={() => setDrawerOpen((v) => !v)}
              >
                {drawerOpen() ? '▾ Hide Agent Stream' : '▸ Show Agent Stream'}
              </button>
            </Show>

            <Show when={props.lastPrompt}>
              <button
                type="button"
                class="btn btn-ghost btn-xs opacity-75"
                title={props.lastPrompt}
                onClick={() => setPrompt(props.lastPrompt)}
              >
                ↺ Reuse Last Prompt
              </button>
            </Show>

            <Show when={props.sandboxError && props.connectionState === 'connected' && !props.streaming}>
              <button
                type="button"
                class="btn btn-warning btn-xs"
                onClick={() => {
                  setDrawerOpen(true);
                  props.onAskCodexFix();
                }}
              >
                Ask Codex to Fix Error
              </button>
            </Show>

            <Show when={props.cacheHitNotice}>
              <span class="badge badge-success badge-outline badge-xs font-mono">
                {props.cacheHitNotice}
              </span>
            </Show>
          </div>

          <Show
            when={props.streaming}
            fallback={
              <button
                type="button"
                class="btn btn-primary btn-sm"
                disabled={props.connectionState !== 'connected' || !prompt().trim()}
                onClick={() => submit()}
              >
                Generate Visualization
              </button>
            }
          >
            <button
              type="button"
              class="btn btn-warning btn-sm gap-1.5"
              onClick={() => props.onInterrupt()}
            >
              <span class="loading loading-spinner loading-xs" />
              Stop Turn
            </button>
          </Show>
        </div>
      </div>

      {/* Separated Agent Message (prose) + Reasoning + Scrollable Code Stream */}
      <Show when={drawerOpen() && (props.thoughtText || props.agentText)}>
        <div class="space-y-2">
          <Show when={parsedStream().message}>
            <div class="bg-base-200/90 border border-primary/25 rounded-lg p-3 text-xs leading-relaxed">
              <div class="text-[10px] uppercase tracking-wider text-primary font-semibold mb-1">
                Agent Message
              </div>
              <div class="whitespace-pre-wrap">{parsedStream().message}</div>
            </div>
          </Show>

          <div class="relative">
            <div
              ref={streamRef}
              onScroll={updateScrollState}
              class="bg-base-200/80 border border-base-content/10 rounded-lg p-2.5 max-h-56 overflow-auto text-xs font-mono space-y-2"
            >
              <Show when={props.thoughtText}>
                <div>
                  <div class="text-[10px] uppercase tracking-wider text-secondary mb-0.5">
                    Agent Reasoning Summary
                  </div>
                  <pre class="whitespace-pre-wrap opacity-80">{props.thoughtText}</pre>
                </div>
              </Show>
              <Show when={parsedStream().code || (!parsedStream().message && props.agentText)}>
                <div>
                  <div class="text-[10px] uppercase tracking-wider opacity-60 mb-0.5">
                    Generated Code Stream
                  </div>
                  <pre class="whitespace-pre-wrap">
                    {parsedStream().code ?? props.agentText}
                  </pre>
                </div>
              </Show>
            </div>
            <Show when={!atBottom()}>
              <button
                type="button"
                class="btn btn-xs btn-neutral shadow-md absolute bottom-2 right-3 opacity-90 hover:opacity-100"
                onClick={jumpToBottom}
              >
                ↓ Jump to bottom
              </button>
            </Show>
          </div>
        </div>
      </Show>

      {/* Nested, obscured Codex App-Server setup accordion */}
      <div class="border-t border-base-content/10 pt-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            class="flex items-center gap-1.5 text-[11px] opacity-65 hover:opacity-100 cursor-pointer select-none font-mono"
            aria-expanded={setupOpen()}
            onClick={() => setSetupOpen((v) => !v)}
          >
            <span>{setupOpen() ? '▾' : '▸'}</span>
            <span class={`inline-block w-2 h-2 rounded-full ${statusDotClass()}`} />
            <span>Codex App-Server Connection ({props.connectionState})</span>
          </button>

          <Show when={props.connectionState === 'error' && props.connectionMessage}>
            <span class="text-[11px] font-mono text-error truncate max-w-md">
              {props.connectionMessage}
            </span>
          </Show>
        </div>

        <Show when={setupOpen()}>
          <div class="mt-2 p-2.5 rounded-lg bg-base-200/60 border border-base-content/10 flex flex-wrap items-center gap-2 text-[11px]">
            <label class="label cursor-pointer gap-1.5 py-0">
              <span class="label-text text-[11px] opacity-80">Vite Stdio Bridge</span>
              <input
                type="checkbox"
                class="toggle toggle-xs toggle-secondary"
                checked={props.useDevBridge}
                onChange={(e) => props.onToggleDevBridge(e.currentTarget.checked)}
              />
            </label>

            <Show when={!props.useDevBridge}>
              <input
                type="text"
                class="input input-bordered input-xs font-mono text-[11px] w-56"
                value={props.wsUrl}
                onInput={(e) => props.onWsUrlChange(e.currentTarget.value)}
                placeholder="ws://127.0.0.1:4500"
              />
            </Show>

            <Show
              when={props.connectionState === 'connected'}
              fallback={
                <button
                  type="button"
                  class="btn btn-secondary btn-xs text-[11px]"
                  disabled={props.connectionState === 'connecting'}
                  onClick={() => props.onConnect()}
                >
                  {props.connectionState === 'connecting' ? 'Connecting...' : 'Connect'}
                </button>
              }
            >
              <button
                type="button"
                class="btn btn-outline btn-xs text-[11px]"
                onClick={() => props.onDisconnect()}
              >
                Disconnect
              </button>
            </Show>

            <Show when={props.connectionMessage}>
              <span class="opacity-70 font-mono truncate max-w-md">
                {props.connectionMessage}
              </span>
            </Show>
          </div>
        </Show>
      </div>
    </div>
  );
};
