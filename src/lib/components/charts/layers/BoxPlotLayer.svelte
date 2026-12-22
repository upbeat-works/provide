<script>
  import { getContext } from 'svelte';
  import tooltip from '$lib/utils/tooltip';
  import AxisX from '../axes/AxisX.svelte';

  export let fill;
  export let stroke;

  const { data, xScale, yScale } = getContext('LayerCake');

  $: width = Math.min(64, $xScale.bandwidth());
  $: cap = Math.min(7, width / 4);
  $: baseline = $yScale(0);
  $: labels = $xScale.domain();
  $: prefix = labels[0]?.match(/^(.+\s)\d+$/)?.[1];
  $: shorten = prefix && labels.every((label) => label.startsWith(prefix) && /^\d+$/.test(label.slice(prefix.length)));
  $: tick = (label) => shorten ? label.slice(prefix.length) : label;
  $: spacing = Math.max(38, ...labels.map((label) => tick(label).length * 7 + 10));
  $: stride = Math.max(1, Math.ceil(spacing / $xScale.step()));
  $: ticks = labels.filter((_, i) => i % stride === 0);
</script>

<AxisX {ticks} formatTick={tick} showTickLines={false} minTickSpace={0} />
{#each $data as row (row.uid)}
  {@const middle = $xScale(row.label) + $xScale.bandwidth() / 2}
  {@const end = $yScale(row.value)}
  {@const low = $yScale(row.whiskerLow)}
  {@const high = $yScale(row.whiskerHigh)}
  <g use:tooltip={{ content: row.popoverContent, allowHTML: true }}>
    <rect x={middle - width / 2} y={Math.min(end, baseline)} {width} height={Math.abs(end - baseline)} {fill} />
    <path d="M{middle},{low} V{high} M{middle - cap},{low} h{2 * cap} M{middle - cap},{high} h{2 * cap}" {stroke} stroke-width="1.5" />
    <rect x={$xScale(row.label)} y={Math.min(high, low, end, baseline) - 3} width={$xScale.bandwidth()} height={Math.max(high, low, end, baseline) - Math.min(high, low, end, baseline) + 6} fill="transparent" />
  </g>
{/each}
