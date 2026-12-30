import { createEffect, createSignal, Show, type Component } from 'solid-js';
import type { ConnectionState } from '../types/codex';

export interface AgentPromptBarProps {
  wsUrl: string;
  onWsUrlChange: (url: string) => void;
  useDevBridge: boolean;
  onToggleDevBridge: (useBridge: boolean) => void;
  connectionState: ConnectionState;
  connectionMessage: string;
  onConnect: () => void;
  onDisconnect: () => void;
  streaming: boolean;
  thoughtText: string;
  agentText: string;
  onSubmitPrompt: (prompt: string) => void;
  onInterrupt: () => void;
}

export const AgentPromptBar: Component<AgentPromptBarProps> = (props) => {
  const [prompt, setPrompt] = createSignal('');
  const [drawerOpen, setDrawerOpen] = createSignal(false);
  const [setupOpen, setSetupOpen] = createSignal(false);
  const [atBottom, setAtBottom] = createSignal(true);
  let streamRef: HTMLDivElement | undefined;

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
    // Track streamed chunks and auto-scroll if the user is at the bottom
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
          <div class="flex items-center gap-2">
            <Show when={props.thoughtText || props.agentText}>
              <button
                type="button"
                class="btn btn-ghost btn-xs"
                onClick={() => setDrawerOpen((v) => !v)}
              >
                {drawerOpen() ? '▾ Hide Agent Stream' : '▸ Show Agent Stream'}
              </button>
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

      <Show when={drawerOpen() && (props.thoughtText || props.agentText)}>
        <div class="relative">
          <div
            ref={streamRef}
            onScroll={updateScrollState}
            class="bg-base-200/80 border border-base-content/10 rounded-lg p-2.5 max-h-56 overflow-auto text-xs font-mono space-y-2"
          >
            <Show when={props.thoughtText}>
              <div>
                <div class="text-[10px] uppercase tracking-wider text-secondary mb-0.5">
                  Agent Reasoning
                </div>
                <pre class="whitespace-pre-wrap opacity-80">{props.thoughtText}</pre>
              </div>
            </Show>
            <Show when={props.agentText}>
              <div>
                <div class="text-[10px] uppercase tracking-wider text-primary mb-0.5">
                  Agent Message Stream
                </div>
                <pre class="whitespace-pre-wrap">{props.agentText}</pre>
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
