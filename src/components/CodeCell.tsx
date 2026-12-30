import { createEffect, onCleanup, onMount, Show, type Component } from 'solid-js';
import { EditorState, Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import type { SandboxErrorKind, SandboxStats } from '../types/sandbox';

export interface CodeCellProps {
  code: string;
  onChange: (code: string) => void;
  onRun: () => void;
  running: boolean;
  stats: SandboxStats | null;
  error: { kind: SandboxErrorKind; message: string } | null;
  logs: string[];
}

export const CodeCell: Component<CodeCellProps> = (props) => {
  let hostRef: HTMLDivElement | undefined;
  let view: EditorView | undefined;
  let internalUpdate = false;

  onMount(() => {
    if (!hostRef) return;

    const runShortcut = Prec.highest(
      keymap.of([
        {
          key: 'Shift-Enter',
          run: () => {
            props.onRun();
            return true;
          },
        },
      ]),
    );

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged && !internalUpdate) {
        props.onChange(update.state.doc.toString());
      }
    });

    const state = EditorState.create({
      doc: props.code,
      extensions: [
        basicSetup,
        javascript({ typescript: true }),
        oneDark,
        runShortcut,
        updateListener,
        EditorView.lineWrapping,
      ],
    });

    view = new EditorView({
      state,
      parent: hostRef,
    });
  });

  createEffect(() => {
    const externalCode = props.code;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== externalCode) {
      internalUpdate = true;
      view.dispatch({
        changes: { from: 0, to: current.length, insert: externalCode },
      });
      internalUpdate = false;
    }
  });

  onCleanup(() => {
    view?.destroy();
    view = undefined;
  });

  return (
    <div class="flex flex-col h-full min-h-0 bg-base-100 rounded-box border border-base-content/10 overflow-hidden">
      <div class="flex items-center justify-between gap-2 px-3 py-2 bg-base-200 border-b border-base-content/10">
        <div class="flex items-center gap-2">
          <span class="badge badge-primary badge-sm font-mono">TS</span>
          <span class="text-xs font-semibold tracking-wide uppercase opacity-80">
            Active Notebook Cell
          </span>
          <Show when={props.stats}>
            {(st) => (
              <span class="badge badge-ghost badge-xs font-mono">
                {st().cacheHit ? 'cached' : `ts ${st().transpileMs}ms`} · wasm {st().evalMs}ms
              </span>
            )}
          </Show>
        </div>
        <button
          type="button"
          class="btn btn-primary btn-xs gap-1"
          disabled={props.running}
          onClick={() => props.onRun()}
        >
          <Show when={props.running} fallback={<span>Run</span>}>
            <span class="loading loading-spinner loading-xs" />
            <span>Running</span>
          </Show>
          <kbd class="kbd kbd-xs bg-primary-content/20 text-primary-content border-none">
            ⇧↵
          </kbd>
        </button>
      </div>

      <div ref={hostRef} class="flex-1 min-h-0 overflow-hidden" />

      <Show when={props.error}>
        {(err) => (
          <div class="alert alert-error rounded-none text-xs py-2 px-3 border-t border-error/30">
            <span class="badge badge-neutral badge-xs uppercase font-mono">
              {err().kind}
            </span>
            <span class="font-mono break-all">{err().message}</span>
          </div>
        )}
      </Show>

      <Show when={props.logs.length > 0}>
        <div class="bg-base-300/80 border-t border-base-content/10 px-3 py-1.5 max-h-24 overflow-y-auto font-mono text-xs">
          <div class="text-[10px] uppercase opacity-50 mb-0.5">Sandbox Console</div>
          {props.logs.map((line) => (
            <div class="opacity-85 whitespace-pre-wrap">{line}</div>
          ))}
        </div>
      </Show>
    </div>
  );
};
