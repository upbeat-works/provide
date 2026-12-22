<script>
  import { LayerCake, Svg } from 'layercake';
  import { scaleBand } from 'd3-scale';
  import { filterTicksForDecimals, findDecimalsForDistinctValues, formatCompact, formatValue } from '$lib/utils/formatting';
  import AxisY from '$lib/components/charts/axes/AxisY.svelte';
  import BoxPlotLayer from '$lib/components/charts/layers/BoxPlotLayer.svelte';
  import ChartFigure from './ChartFigure.svelte';
  import renderTemplate from '$utils/renderTemplate';
  import popoverTemplate from './popover-box.html?raw';
  import rangeRowTemplate from './popover-series-range.html?raw';

  export let rows = [];
  export let legend = [];
  export let labels = {};
  export let yLabel = undefined;
  export let yDomain = undefined;
  export let unit = undefined;
  export let fill;
  export let stroke;
  export let height = 'h-[420px]';
  // Accepted from the adapter but intentionally unrendered: the year is already
  // stated by the panel's filters, so a pill on the chart just repeats it.
  export let selectedYear = undefined;
  // Fixed decimal places for values, from the chart definition's `decimals`.
  // Unset, the fewest decimals that keep distinct values distinct are used.
  export let decimals = undefined;

  $: xDomain = rows.map(({ label }) => label);
  const padding = { top: 10, right: 24, bottom: 30, left: 60 };

  $: valueDecimals = decimals ?? findDecimalsForDistinctValues(
    rows.flatMap((row) => Object.keys(labels).map((role) => row[role])),
    unit,
    0,
    2
  );
  $: format = (d) => formatValue(d, unit, { decimals: valueDecimals, addSuffix: false });
  // Bare numbers on the axis (compact SI numbers when `decimals` is unset,
  // fixed-decimal numbers when set): the caption under it names the unit.
  $: formatTick = (d) =>
    decimals !== undefined
      ? formatValue(d, unit, { decimals, addSuffix: false })
      : formatCompact(d, unit);
  $: filterTicks = decimals !== undefined ? (vals) => filterTicksForDecimals(vals, decimals, { unit, formatTick }) : undefined;

  $: tooltipRows = rows.map((row) => ({
    ...row,
    popoverContent: renderTemplate(popoverTemplate, {
      label: row.label,
      formattedValue: `${format(row.value)}${unit ? ` ${unit}` : ''}`,
      valueLabel: labels.value,
      rangeRows: renderTemplate(rangeRowTemplate, {
        rangeLabel: `${labels.whiskerLow} – ${labels.whiskerHigh}`,
        range: `${format(row.whiskerLow)} – ${format(row.whiskerHigh)}`,
      }),
    }),
  }));
</script>

<ChartFigure {legend} {yLabel} {height} {...$$restProps}>
  <div class="h-full w-full animate-defer-visibility">
    <LayerCake {padding} x="label" y="value" data={tooltipRows} {xDomain} {yDomain} xScale={scaleBand().padding(0.1)}>
      <Svg>
        <AxisY ticks={6} {formatTick} {filterTicks} />
        <BoxPlotLayer {fill} {stroke} />
      </Svg>
    </LayerCake>
  </div>
</ChartFigure>
