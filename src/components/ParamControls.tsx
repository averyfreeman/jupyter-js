import { For, Match, Show, Switch, type Component } from 'solid-js';
import type { ParamSpec, ParamValue, ParamValues } from '../types/params';

export interface ParamControlsProps {
  specs: ParamSpec[];
  values: ParamValues;
  onChange: (name: string, value: ParamValue) => void;
  onReset: () => void;
}

export const ParamControls: Component<ParamControlsProps> = (props) => {
  return (
    <div class="bg-base-100 rounded-box border border-base-content/10 p-3">
      <div class="flex items-center justify-between mb-2">
        <span class="text-xs font-semibold uppercase tracking-wide opacity-80">
          Parametric Controls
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
          <p class="text-xs opacity-60 font-mono">
            Add <code class="text-primary">// @param name: number = 1 [0..10]</code> comments to bind live DaisyUI controls.
          </p>
        }
      >
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                      <label class="flex flex-col gap-1">
                        <div class="flex items-center justify-between text-xs">
                          <span class="font-mono font-medium">{numSpec().name}</span>
                          <span class="badge badge-neutral badge-xs font-mono">
                            {current()}
                          </span>
                        </div>
                        <input
                          type="range"
                          class="range range-primary range-xs"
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
                      <label class="flex items-center justify-between gap-2 bg-base-200/60 rounded-lg px-2.5 py-1.5 cursor-pointer">
                        <span class="text-xs font-mono font-medium">
                          {boolSpec().name}
                        </span>
                        <input
                          type="checkbox"
                          class="toggle toggle-primary toggle-sm"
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
                      <label class="flex flex-col gap-1">
                        <span class="text-xs font-mono font-medium">
                          {selSpec().name}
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
