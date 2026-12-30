import { createSignal, Show, type Component } from 'solid-js';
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

  function submit(): void {
    const text = prompt().trim();
    if (!text || props.connectionState !== 'connected' || props.streaming) return;
    setDrawerOpen(true);
    props.onSubmitPrompt(text);
    setPrompt('');
  }

  const badgeClass = () => {
    switch (props.connectionState) {
      case 'connected':
        return 'badge-success';
      case 'connecting':
        return 'badge-warning';
      case 'error':
        return 'badge-error';
      default:
        return 'badge-ghost';
    }
  };

  return (
    <div class="bg-base-100 border-b border-base-content/10 px-4 py-2.5 flex flex-col gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <span class={`badge badge-xs font-mono ${badgeClass()}`}>
          {props.connectionState}
        </span>

        <label class="label cursor-pointer gap-1.5 py-0">
          <span class="label-text text-xs opacity-75">Vite Stdio Bridge</span>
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
            class="input input-bordered input-xs font-mono w-56"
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
              class="btn btn-secondary btn-xs"
              disabled={props.connectionState === 'connecting'}
              onClick={() => props.onConnect()}
            >
              {props.connectionState === 'connecting' ? 'Connecting...' : 'Connect Codex'}
            </button>
          }
        >
          <button
            type="button"
            class="btn btn-outline btn-xs"
            onClick={() => props.onDisconnect()}
          >
            Disconnect
          </button>
        </Show>

        <Show when={props.connectionMessage}>
          <span class="text-xs opacity-70 truncate max-w-md font-mono">
            {props.connectionMessage}
          </span>
        </Show>

        <div class="flex-1" />

        <Show when={props.thoughtText || props.agentText}>
          <button
            type="button"
            class="btn btn-ghost btn-xs"
            onClick={() => setDrawerOpen((v) => !v)}
          >
            {drawerOpen() ? 'Hide Stream' : 'Show Stream'}
          </button>
        </Show>
      </div>

      <div class="flex items-center gap-2">
        <input
          type="text"
          class="input input-bordered input-sm flex-1 text-sm"
          placeholder={
            props.connectionState === 'connected'
              ? 'Ask Codex to generate or modify a chart (e.g., "Plot a Lorenz attractor with sliders for sigma, rho, beta")...'
              : 'Connect to codex app-server (direct WS or Vite Stdio Bridge) to enable prompt-driven generation...'
          }
          value={prompt()}
          disabled={props.connectionState !== 'connected'}
          onInput={(e) => setPrompt(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <Show
          when={props.streaming}
          fallback={
            <button
              type="button"
              class="btn btn-primary btn-sm"
              disabled={props.connectionState !== 'connected' || !prompt().trim()}
              onClick={() => submit()}
            >
              Generate
            </button>
          }
        >
          <button
            type="button"
            class="btn btn-warning btn-sm gap-1.5"
            onClick={() => props.onInterrupt()}
          >
            <span class="loading loading-spinner loading-xs" />
            Stop
          </button>
        </Show>
      </div>

      <Show when={drawerOpen() && (props.thoughtText || props.agentText)}>
        <div class="bg-base-200/80 border border-base-content/10 rounded-lg p-2.5 max-h-40 overflow-y-auto text-xs font-mono space-y-2">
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
      </Show>
    </div>
  );
};
