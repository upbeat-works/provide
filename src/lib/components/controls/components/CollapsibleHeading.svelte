<script>
  // A group heading in a selection list that opens and closes the rows beneath
  // it, with a count of what it holds — Explore's continents in the geography
  // list, the scoreboard's topics in its indicator picker.
  import { createEventDispatcher } from 'svelte';
  import Chevron from '$lib/components/icons/Chevron.svelte';

  export let label;
  // The label with search matches marked up; the accessible name stays plain.
  export let html = undefined;
  export let count = undefined;
  export let open = true;
  export let disabled = false;

  const dispatch = createEventDispatcher();
</script>

<!-- RadioGroup marks descendants without a role as presentational. -->
<button
  type="button"
  role="button"
  class="mt-4 mb-1 px-5 text-xs font-medium uppercase tracking-wider text-theme-weaker flex w-full items-center justify-between text-left hover:text-theme-base focus:outline-none focus:text-theme-base"
  aria-label="{open ? 'Collapse' : 'Expand'} {label}"
  aria-expanded={open}
  {disabled}
  on:click={() => dispatch('toggle')}
  on:keydown={(event) => { if (event.key === ' ') event.stopPropagation(); }}
>
  <span>{#if html !== undefined}{@html html}{:else}{label}{/if}</span>
  <span class="flex items-center gap-2">
    {#if count !== undefined}<span class="tabular-nums text-text-weaker">{count}</span>{/if}
    <Chevron class="h-4 w-4" isOpen={open} />
  </span>
</button>
