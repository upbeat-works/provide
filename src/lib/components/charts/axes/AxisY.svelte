<script>
  import { formatRange } from '$lib/utils/formatting';
  import { getContext } from 'svelte';
  const { width, height, yScale } = getContext('LayerCake');

  export let ticks = 4;
  export let ticksHighlighted = [0];
  export let showTickLines = true;
  export let showTickLabels = true;

  export let axisLabel = undefined;
  export let padding = {};
  export let x = undefined; // Base x position of the axis, usually full width or 0
  export let y = 0; // Base y position of the axis, usually 0
  export let labelX = 10; // Defines the distance between zero position of the chart and the x center of the label
  export let lineStart = 0; // If 0, tick line starts at zero position of the chart
  export let lineLength = undefined; // If positive, line extends to bottom, if negative extends to top. Default is -height
  export let orientation = 1; // 1 for left hand axis extending to right, -1 if other way around
  export let textAnchor = 'start';
  export let unit = 'default';
  // Overrides the unit formatting for one axis, the way AxisX takes a
  // formatter. A band scale's ticks are its own labels and are never formatted.
  export let formatTick = undefined;
  // Optional filter applied to generated numeric ticks before label formatting.
  export let filterTicks = undefined;
  // Tick text styling, for a chart whose row names carry the reading order.
  export let tickClass = 'fill-contour-weak text-xs';

  $: xPos = x ?? orientation === 1 ? 0 : $width;
  $: yPos = y;
  $: labelTextAnchor = textAnchor || orientation === 1 ? 'end' : 'start';

  $: isBandwidth = typeof $yScale.bandwidth === 'function';

  $: rawTickVals = Array.isArray(ticks) ? ticks : isBandwidth ? $yScale.domain() : $yScale.ticks(ticks);
  $: tickVals = !isBandwidth && filterTicks ? filterTicks(rawTickVals) : rawTickVals;
  $: tickLabels = formatTick ? tickVals.map(formatTick) : isBandwidth ? tickVals : formatRange(tickVals, unit).values;
</script>

{#if axisLabel}
  <text transform={`translate(${-(padding?.left ?? 0) / 2}, ${-(padding?.top ?? 0) / 2})`} dominant-baseline="middle" class="text-xs fill-contour-weaker">↑ {axisLabel}</text>
{/if}
<g transform={`translate(${xPos}, ${yPos})`}>
  {#each tickVals as tick, i}
    <g transform="translate(0, {$yScale(tick) + (isBandwidth ? $yScale.bandwidth() / 2 : 0)})">
      {#if showTickLines !== false}
        <line
          class={`stroke-contour-weakest stroke-dasharray-2-3`}
          class:stroke-contour-weaker={ticksHighlighted.includes(tick)}
          x1={lineStart}
          x2={lineLength ? lineLength * orientation : $width * orientation}
        />
      {/if}
      {#if showTickLabels}
        <text x={labelX * -orientation} class={tickClass} dominant-baseline="middle" style="text-anchor: {labelTextAnchor};">
          {tickLabels[i]}
          <title>{tickLabels[i]}</title>
        </text>
      {/if}
    </g>
  {/each}
  <g transform="translate({[0, $height]})rotate(-90)">
    <slot />
  </g>
</g>
