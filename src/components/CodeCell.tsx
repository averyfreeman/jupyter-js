/**
 * CodeMirror 6 TypeScript Notebook Cell editor with `Shift+Enter` execution,
 * Ocean Sunset light/dark theming, sandbox error display, and console log drawer.
 *
 * @module
 */
import { createEffect, onCleanup, onMount, Show, type Component } from 'solid-js';
import { Compartment, EditorState, Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import type { SandboxErrorKind } from '../types/sandbox';
import type { ThemeMode } from '../lib/theme';

const oceanSunsetLightEditor = EditorView.theme({
  '&': {
    backgroundColor: '#fdfaf2',
    color: '#062840',
  },
  '.cm-gutters': {
    backgroundColor: '#f6eedc',
    color: '#004777',
    borderRight: '1px solid rgba(0, 71, 119, 0.15)',
  },
  '.cm-activeLine': {
    backgroundColor: 'rgba(239, 210, 141, 0.25)',
  },
  '.cm-cursor': {
    borderLeftColor: '#ff7700',
  },
});

/** Props accepted by {@link CodeCell}. */
export interface CodeCellProps {
  /** Active Notebook Cell TypeScript source code. */
  code: string;
  /** Active Ocean Sunset color mode synced into the CodeMirror theme compartment. */
  themeMode: ThemeMode;
  /** Fired whenever the user edits the document in CodeMirror. */
  onChange: (code: string) => void;
  /** Fired when the user presses `Shift+Enter` inside the editor. */
  onRun: () => void;
  /** Active sandbox or render error displayed below the editor, or `null`. */
  error: { kind: SandboxErrorKind; message: string } | null;
  /** Captured `console.log`/`warn`/`info` output lines from the latest run. */
  logs: string[];
}

/** Resizable CodeMirror 6 TypeScript code editor with integrated sandbox console output. */
export const CodeCell: Component<CodeCellProps> = (props) => {
  let hostRef: HTMLDivElement | undefined;
  let view: EditorView | undefined;
  const themeCompartment = new Compartment();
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
        themeCompartment.of(
          props.themeMode === 'dark' ? oneDark : oceanSunsetLightEditor,
        ),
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
    const mode = props.themeMode;
    if (!view) return;
    view.dispatch({
      effects: themeCompartment.reconfigure(
        mode === 'dark' ? oneDark : oceanSunsetLightEditor,
      ),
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
    <div class="flex flex-col">
      <div
        ref={hostRef}
        class="w-full h-44 min-h-28 resize-y overflow-auto border-b border-base-content/10"
      />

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
        <div class="bg-base-300/60 border-t border-base-content/10 px-3 py-1.5 max-h-28 overflow-auto font-mono text-xs">
          <div class="text-[10px] uppercase opacity-55 mb-0.5">Sandbox Console</div>
          {props.logs.map((line) => (
            <div class="opacity-85 whitespace-pre-wrap">{line}</div>
          ))}
        </div>
      </Show>
    </div>
  );
};
