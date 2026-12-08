import { ParentComponent, Show } from "solid-js";

const Panel: ParentComponent<{ title: string; badge?: string | number; class?: string }> = (props) => (
  // Add cn from tailwind something
  // <section class={`rounded-lg border border-line bg-card p-3.5 ${props.class ?? ''}`}>
  <section class="flex h-full min-h-0 flex-col rounded-lg border border-line bg-card p-3.5">
    <h2 class="mt-0 mb-3 text-xl font-semibold uppercase tracking-wider text-muted">
      {props.title}{' '}
      <Show when={props.badge !== undefined}>
        <span class="text-text">{props.badge}</span>
      </Show>
    </h2>
    <div class="flex min-h-0 flex-1 flex-col">
      {props.children}
    </div>

  </section>
);

export default Panel