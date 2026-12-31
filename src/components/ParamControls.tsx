/**
 * Reactive DaisyUI parameter control strip dynamically rendered from `// @param` metadata
 * comments (earthy forest green range sliders, boolean toggles, and select dropdowns).
 *
 * @module
 */
import { For, Match, Show, Switch, type Component } from 'solid-js';
import type { ParamSpec, ParamValue, ParamValues } from '../types/params';

/** Props accepted by {@link ParamControls}. */
export interface ParamControlsProps {
  /** Ordered parameter declarations parsed from the active Notebook Cell. */
  specs: ParamSpec[];
  /** Current bound parameter values. */
  values: ParamValues;
  /** Fired whenever the user drags a slider, flips a toggle, or picks a select option. */
  onChange: (name: string, value: ParamValue) => void;
  /** Restores all parameter values to their `@param` defaults. */
  onReset: () => void;
}

/** Reactive parameter control strip bound to the Notebook Cell's `@param` declarations. */
export const ParamControls: Component<ParamControlsProps> = (props) => {
  return (
    <div class="border-t border-base-content/10 bg-base-200/40 px-3 py-2.5">
      <div class="flex items-center justify-between mb-2">
        <span class="text-xs font-semibold uppercase tracking-wide opacity-80">
          Interactive Controls
        </span>
        <Show when={props.specs.length > 0}>
          <button
            type="button"
            class="btn btn-ghost btn-xs"
            onClick={() => props.onReset()}
          >
            Reset Defaults
          </button>
        </Show>
      </div>

      <Show
        when={props.specs.length > 0}
        fallback={
          <p class="text-xs opacity-65 font-mono">
            No controls declared yet. Add{' '}
            <code class="text-primary">
              // @param name: number = 1 [0..10] &quot;Control Label&quot;
            </code>{' '}
            in the code cell or generate a chart via Codex.
          </p>
        }
      >
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <For each={props.specs}>
            {(spec) => (
              <Switch>
                <Match when={spec.type === 'number' ? spec : undefined}>
                  {(numSpec) => {
                    const current = () => {
                      const v = props.values[numSpec().name];
                      return typeof v === 'number' ? v : numSpec().defaultValue;
                    };
                    return (
                      <label class="flex flex-col gap-1" title={numSpec().name}>
                        <div class="flex items-center justify-between gap-2 text-xs">
                          <span class="font-medium truncate">{numSpec().label}</span>
                          <span class="badge badge-neutral badge-xs font-mono shrink-0">
                            {current()}
                          </span>
                        </div>
                        <input
                          type="range"
                          class="range range-success range-xs"
                          min={numSpec().min}
                          max={numSpec().max}
                          step={numSpec().step}
                          value={current()}
                          onInput={(e) =>
                            props.onChange(numSpec().name, Number(e.currentTarget.value))
                          }
                        />
                      </label>
                    );
                  }}
                </Match>

                <Match when={spec.type === 'boolean' ? spec : undefined}>
                  {(boolSpec) => {
                    const checked = () => {
                      const v = props.values[boolSpec().name];
                      return typeof v === 'boolean' ? v : boolSpec().defaultValue;
                    };
                    return (
                      <label
                        class="flex items-center justify-between gap-2 bg-base-100/70 border border-base-content/10 rounded-lg px-2.5 py-1.5 cursor-pointer"
                        title={boolSpec().name}
                      >
                        <span class="text-xs font-medium truncate">
                          {boolSpec().label}
                        </span>
                        <input
                          type="checkbox"
                          class="toggle toggle-success toggle-sm shrink-0"
                          checked={checked()}
                          onChange={(e) =>
                            props.onChange(boolSpec().name, e.currentTarget.checked)
                          }
                        />
                      </label>
                    );
                  }}
                </Match>

                <Match when={spec.type === 'select' ? spec : undefined}>
                  {(selSpec) => {
                    const selected = () => {
                      const v = props.values[selSpec().name];
                      return typeof v === 'string' ? v : selSpec().defaultValue;
                    };
                    return (
                      <label class="flex flex-col gap-1" title={selSpec().name}>
                        <span class="text-xs font-medium truncate">
                          {selSpec().label}
                        </span>
                        <select
                          class="select select-bordered select-xs w-full"
                          value={selected()}
                          onChange={(e) =>
                            props.onChange(selSpec().name, e.currentTarget.value)
                          }
                        >
                          <For each={selSpec().options}>
                            {(opt) => <option value={opt}>{opt}</option>}
                          </For>
                        </select>
                      </label>
                    );
                  }}
                </Match>
              </Switch>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
};
