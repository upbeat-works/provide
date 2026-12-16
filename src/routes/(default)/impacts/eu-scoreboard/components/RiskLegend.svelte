<script>
  // The colour ramp under a map panel's heading, shared by the ranking and
  // indicator views so the two legends can't drift apart. One swatch per class,
  // not a gradient: the map is a step choropleth, so a country is in a class
  // rather than somewhere along a continuum, and a gradient would blend through
  // colours the map never paints.
  // Scale literals rather than tokens: the scoreboard's ramps aren't in
  // color-tokens-light.json.
  export let scale = [];
  export let labels = [];
  export let ticks = [];
  export let ranges = [];
</script>

<div class="overflow-x-auto">
  {#if ticks.length}
    <div class="flex min-w-max flex-col gap-2">
      <!-- Butted together, not spaced: the classes partition one range, and a gap
           between them reads as a gap in the data. Square ends, no rounding — the
           ramp is a measured axis, not a pill. -->
      <div class="flex h-3.5 w-full">
        {#each scale as color}
          <div class="h-full flex-1" style="background-color: {color}" />
        {/each}
      </div>
      <div class="flex justify-between gap-x-[3px] text-xs tabular-nums text-theme-stronger" class:justify-center={ticks.length === 1}>
        {#each ticks as tick}<span>{tick}</span>{/each}
      </div>
    </div>
  {:else if scale.length}
    {@const rows = ['auto', ...(labels.length ? ['auto'] : []), ...(ranges.length ? ['auto'] : [])].join(' ')}
    <div
      class="grid w-full grid-flow-col items-start"
      style="grid-template-columns: repeat({scale.length}, minmax(0, 1fr)); grid-template-rows: {rows}"
    >
      {#each scale as color, i}
        <div class="h-3.5 w-full" style="background-color: {color}" />
        {#if labels.length}
          <span class="mt-1.5 min-w-0 break-words px-0.5 text-center text-xs leading-tight text-theme-stronger">{labels[i] ?? ''}</span>
        {/if}
        {#if ranges.length}
          <span class="mt-0.5 min-w-0 break-words px-0.5 text-center text-[10px] leading-tight tabular-nums text-text-weaker">{ranges[i] ?? ''}</span>
        {/if}
      {/each}
    </div>
  {/if}
</div>
