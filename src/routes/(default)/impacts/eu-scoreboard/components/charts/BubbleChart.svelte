<script>
  import { LayerCake, Svg } from 'layercake';
  import { paddedDomain, radiusForArea } from './adapter.js';
  import { filterTicksForDecimals, formatCompact, formatValue } from '$lib/utils/formatting';
  import { getMarginLeft } from '$lib/utils/utils.js';
  import AxisX from '$lib/components/charts/axes/AxisX.svelte';
  import AxisY from '$lib/components/charts/axes/AxisY.svelte';
  import BubbleLayer from '$lib/components/charts/layers/BubbleLayer.svelte';
  import ChartFigure from './ChartFigure.svelte';
  import renderTemplate from '$utils/renderTemplate';
  import popoverTemplate from './popover-bubble.html?raw';
  import scatterPopoverTemplate from './popover-scatter.html?raw';

  export let points = [];
  export let levels = [];
  export let sizeLabel = undefined;
  export let xLabel = undefined;
  export let yLabel = undefined;
  export let xUnit = undefined;
  export let yUnit = undefined;
  export let sizeUnit = undefined;
  export let xDomain = undefined;
  // Fixed decimal places for values, from the chart definition's `decimals`.
  // Unset, each unit's default format is used.
  export let decimals = undefined;
  // Tooltips name each value, so they carry the unit; the axes already caption
  // it, so their ticks are bare numbers rather than repeating it on every one.
  export let formatX = undefined;
  export let formatY = undefined;
  export let formatSize = undefined;
  // Ticks are the tightest space on the figure, so they take SI prefixes (42k)
  // when `decimals` is unset while the tooltip above spells the value out in full.
  export let formatXTick = undefined;
  export let formatYTick = undefined;
  export let height = 'h-[460px]';
  export let tooltipLabels = {};
  export let pointMode = 'bubble';
  // Accepted from the adapter but intentionally unrendered: the year is already
  // stated by the panel's filters, so a pill on the chart just repeats it.
  export let selectedYear = undefined;

  $: resolvedFormatX = formatX ?? ((d) => formatValue(d, xUnit, { decimals }));
  $: resolvedFormatY = formatY ?? ((d) => formatValue(d, yUnit, { decimals }));
  $: resolvedFormatSize = formatSize ?? ((d) => formatValue(d, sizeUnit, { decimals }));
  $: resolvedFormatXTick = formatXTick ?? ((d) => (decimals !== undefined ? formatValue(d, xUnit, { decimals, addSuffix: false }) : formatCompact(d, xUnit)));
  $: resolvedFormatYTick = formatYTick ?? ((d) => (decimals !== undefined ? formatValue(d, yUnit, { decimals, addSuffix: false }) : formatCompact(d, yUnit)));
  $: filterTickX = decimals !== undefined ? (vals) => filterTicksForDecimals(vals, decimals, { unit: xUnit, formatTick: resolvedFormatXTick }) : undefined;
  $: filterTickY = decimals !== undefined ? (vals) => filterTicksForDecimals(vals, decimals, { unit: yUnit, formatTick: resolvedFormatYTick }) : undefined;

  $: colorFor = (risk) => levels.find(({ uid }) => uid === risk)?.color;
  $: drawablePoints = points.filter(({ x, y, size }) => Number.isFinite(x) && Number.isFinite(y) && (pointMode === 'scatter' || Number.isFinite(size)));
  $: maximumSize = Math.max(0, ...drawablePoints.map(({ size }) => size));
  $: data = drawablePoints.map((point) => ({
    ...point,
    color: point.color ?? colorFor(point.risk),
    r: pointMode === 'scatter' ? 6 : radiusForArea(point.size, maximumSize),
    popoverContent: renderTemplate(pointMode === 'scatter' ? scatterPopoverTemplate : popoverTemplate, {
      label: point.label,
      xLabel: tooltipLabels.x ?? xLabel ?? '',
      yLabel: tooltipLabels.y ?? yLabel ?? '',
      sizeLabel: tooltipLabels.size ?? sizeLabel ?? '',
      formattedX: resolvedFormatX(point.x),
      formattedY: resolvedFormatY(point.y),
      formattedSize: resolvedFormatSize(point.size),
    }),
  }));

  $: resolvedXDomain = xDomain ?? paddedDomain(drawablePoints.map(({ x }) => x));
  $: yDomain = paddedDomain(drawablePoints.map(({ y }) => y));
  $: yEndpoints = (yDomain ?? []).filter(Number.isFinite);
  $: padding = {
    top: 10,
    right: 96,
    bottom: 34,
    left:
      decimals !== undefined && yEndpoints.length
        ? Math.max(62, ...yEndpoints.map((value) => getMarginLeft(value, yUnit, 0, { decimals, addSuffix: false }) + 16))
        : 62,
  };

  $: legend = [...levels, ...(sizeLabel ? [{ uid: 'size', label: sizeLabel, variant: 'note' }] : [])];
</script>

<ChartFigure {legend} {xLabel} {yLabel} {height} {...$$restProps}>
  <div class="h-full w-full animate-defer-visibility">
    <LayerCake {padding} x="x" y="y" {data} xDomain={resolvedXDomain} {yDomain}>
      <Svg>
        <AxisX ticks={5} formatTick={resolvedFormatXTick} filterTicks={filterTickX} snapTicks={true} />
        <AxisY ticks={8} formatTick={resolvedFormatYTick} filterTicks={filterTickY} ticksHighlighted={[]} labelX={14} />
        <BubbleLayer />
      </Svg>
    </LayerCake>
  </div>
</ChartFigure>
