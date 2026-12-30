import { createSignal, Show, type JSX, type ParentComponent } from 'solid-js';

export interface AccordionSectionProps {
  title: string;
  badge?: string;
  badgeClass?: string;
  defaultOpen?: boolean;
  headerRight?: JSX.Element;
}

export const AccordionSection: ParentComponent<AccordionSectionProps> = (props) => {
  const [open, setOpen] = createSignal(props.defaultOpen ?? true);

  return (
    <section class="bg-base-100 rounded-box border border-base-content/15 shadow-sm">
      <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-base-200/80 rounded-t-box border-b border-base-content/10">
        <button
          type="button"
          class="flex items-center gap-2 text-left cursor-pointer select-none hover:opacity-100 opacity-90"
          aria-expanded={open()}
          onClick={() => setOpen((v) => !v)}
        >
          <span
            class="inline-block w-4 text-center text-xs transition-transform duration-150"
            aria-hidden="true"
          >
            {open() ? '▾' : '▸'}
          </span>
          <Show when={props.badge}>
            <span class={`badge badge-sm font-mono ${props.badgeClass ?? 'badge-primary'}`}>
              {props.badge}
            </span>
          </Show>
          <span class="text-xs font-semibold uppercase tracking-wide">
            {props.title}
          </span>
        </button>

        <Show when={props.headerRight}>
          <div class="flex items-center gap-2">{props.headerRight}</div>
        </Show>
      </div>

      <Show when={open()}>
        <div class="overflow-x-auto overflow-y-auto">{props.children}</div>
      </Show>
    </section>
  );
};
