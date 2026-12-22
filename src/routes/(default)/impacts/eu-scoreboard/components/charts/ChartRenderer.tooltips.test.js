import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { stringify } from 'qs';
import { api } from '../../../../../../../api/index';
import * as platform from '../../../../../../../api/platform';
import { load } from '$routes/(embed)/embed/[embed]/+page.server.js';
import Fixture from './ChartRenderer.test.fixture.svelte';
import BubbleChart from './BubbleChart.svelte';
import BoxPlotChart from './BoxPlotChart.svelte';
import StackedBarChart from './StackedBarChart.svelte';
import LineTimeSeries from '$lib/components/charts/LineTimeSeries.svelte';

const selections = { scenario: 'SSP1', region: 'Austria', year: '2050' };
const queryOptions = { arrayFormat: 'comma', commaRoundTrip: true, encodeValuesOnly: true };
const unit = '<img src=x onerror="window.chartReview=true"> & people';

const riceBox = { variables: ['Rice|Mean', 'Rice|Low', 'Rice|High'], bars: ['Rice'], value: 'Mean', whiskerLow: 'Low', whiskerHigh: 'High' };
const groupForChart = (chartType) => chartType === 'box_plot' ? {} : { groupBy: 'region', regions: ['Austria'] };

function directText(node) {
  return Array.from(node.childNodes)
    .filter((child) => child.nodeType === 3)
    .map((child) => child.textContent)
    .join('')
    .trim();
}

function tickLabels(figure) {
  return Array.from(figure.querySelectorAll('svg g g text:not(.label)'))
    .map(directText)
    .filter(Boolean);
}

async function renderChartWithDecimals(chartType, data, decimals, valueOverrides = {}) {
  const values = { X: 1.25, Y: 2.5, Size: 3.75, Mean: 2.5, Low: 1.25, High: 3.75, 'Part A': 1.25, 'Part B': 2.5, ...valueOverrides };
  const tabulate = vi.fn(async (query) => {
    const value = values[query.variable.name.split('|').at(-1)];
    return {
      columns: ['variable', 'scenario', 'region', 'model', 'unit', '2040', '2050'],
      values: [[query.variable.name, query.scenario.name, 'Austria', 'Model', 'days/yr', value, value]],
    };
  });
  vi.spyOn(platform, 'createPlatform').mockResolvedValue({ iamc: { tabulate } });
  const chart = {
    chartId: 'decimals', title: 'Decimals', description: '', chartType,
    ...(decimals !== undefined ? { decimals } : {}),
    data: { ...data, ...groupForChart(chartType) },
  };
  const url = new URL(`https://example.test/embed/chart?${stringify({ chart, instance: 'provide-internal', ...selections }, queryOptions)}`);
  const fetch = (input, { signal, ...init }) => {
    signal.throwIfAborted();
    const target = new URL(input, url);
    return api.request(`${target.pathname}${target.search}`, init, { DB: {}, IXMP4_USERNAME: 'test', IXMP4_PASSWORD: 'test' });
  };
  const loaded = await load({ fetch, params: { embed: 'chart' }, url });
  render(Fixture, { result: loaded.chart, selection: loaded.selection });
  const figure = await waitFor(() => screen.getByRole('figure'));
  const point = await waitFor(() => within(figure).getAllByLabelText(chartType === 'box_plot' ? /Rice/ : /Austria/)[0]);
  await fireEvent.mouseEnter(point);
  const tooltip = await screen.findByRole('tooltip');
  return { figure, tooltip };
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('the last cohort still has its own values when only some axis labels fit', async () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(360);
  const bars = Array.from({ length: 16 }, (_, i) => `Birth Cohort ${1950 + 5 * i}`);
  const variables = bars.flatMap((bar) => ['Estimate', 'Lower', 'Upper'].map((role) => `Exposure|${bar}|${role}`));
  const result = {
    status: 'ready',
    definition: {
      chartId: 'exposure', chartType: 'box_plot',
      data: { bars, variables, value: 'Estimate', whiskerLow: 'Lower', whiskerHigh: 'Upper', unit: 'events' },
    },
    data: bars.map((_, i) => ({ value: i + 1, whiskerLow: i, whiskerHigh: i + 2 })),
  };
  render(Fixture, { result });
  const figure = screen.getByRole('figure');
  expect(within(figure).getAllByLabelText(/Birth Cohort/)).toHaveLength(16);
  await fireEvent.mouseEnter(within(figure).getByLabelText(/Birth Cohort 2025/));
  const tooltip = await screen.findByRole('tooltip');
  expect(tooltip.textContent).toContain('16 events');
  expect(tooltip.textContent).toContain('15 – 17');
});

test.each([
  ['scatter', { variables: ['Value|X', 'Value|Y'], x: 'X', y: 'Y' }, 'million'],
  ['bubble', { variables: ['Value|X', 'Value|Y', 'Value|Size'], x: 'X', y: 'Y', size: 'Size' }, 'million'],
  ['line', { variables: ['Value|Mean'] }, ''],
  ['line_with_range', { variables: ['Value|Mean', 'Value|Low', 'Value|High'], line: 'Mean', rangeLow: 'Low', rangeHigh: 'High' }, ''],
  ['stacked_bar', { variables: ['Value|Part A', 'Value|Part B'] }, ''],
  ['box_plot', riceBox, ''],
])('shows URL-supplied text safely in a %s tooltip', async (chartType, data, sourceUnit) => {
  const values = { X: 1, Y: 2, Size: 3, Mean: 2, Low: 1, High: 3, 'Part A': 1, 'Part B': 2 };
  const tabulate = vi.fn(async (query) => {
    const value = values[query.variable.name.split('|').at(-1)];
    return {
      columns: ['variable', 'scenario', 'region', 'model', 'unit', '2040', '2050'],
      values: [[query.variable.name, query.scenario.name, 'Austria', 'Model', sourceUnit, value, value]],
    };
  });
  vi.spyOn(platform, 'createPlatform').mockResolvedValue({ iamc: { tabulate } });
  const chart = {
    chartId: 'population', title: 'Population', description: '', chartType,
    data: { ...data, unitFallback: unit, ...groupForChart(chartType) },
  };
  const url = new URL(`https://example.test/embed/chart?${stringify({ chart, instance: 'provide-internal', ...selections }, queryOptions)}`);
  const fetch = (input, { signal, ...init }) => {
    signal.throwIfAborted();
    const target = new URL(input, url);
    return api.request(`${target.pathname}${target.search}`, init, { DB: {}, IXMP4_USERNAME: 'test', IXMP4_PASSWORD: 'test' });
  };
  const loaded = await load({ fetch, params: { embed: 'chart' }, url });
  expect(loaded.chart.status).toBe('ready');
  render(Fixture, { result: loaded.chart, selection: loaded.selection });

  const point = await waitFor(() => within(screen.getByRole('figure')).getAllByLabelText(chartType === 'box_plot' ? /Rice/ : /Austria/)[0]);
  await fireEvent.mouseEnter(point);
  const tooltip = await screen.findByRole('tooltip');
  expect(tooltip.querySelector('img')).toBeNull();
  expect(tooltip.textContent).toContain(unit);
  expect(within(tooltip).getByText(chartType === 'box_plot' ? 'Rice' : 'Austria')).toBeTruthy();
  if (chartType === 'line_with_range') expect(within(tooltip).getByText('Range')).toBeTruthy();
  if (chartType === 'box_plot') expect(within(tooltip).getByText('Low – High')).toBeTruthy();
});

const chartCases = [
  ['scatter', { variables: ['Value|X', 'Value|Y'], x: 'X', y: 'Y' }],
  ['bubble', { variables: ['Value|X', 'Value|Y', 'Value|Size'], x: 'X', y: 'Y', size: 'Size' }],
  ['line', { variables: ['Value|Mean'] }],
  ['line_with_range', { variables: ['Value|Mean', 'Value|Low', 'Value|High'], line: 'Mean', rangeLow: 'Low', rangeHigh: 'High' }],
  ['stacked_bar', { variables: ['Value|Part A', 'Value|Part B'] }],
  ['box_plot', riceBox],
];

test.each(chartCases)('formats %s tooltip values and value-axis ticks to 3 decimals', async (chartType, data) => {
  const { figure, tooltip } = await renderChartWithDecimals(chartType, data, 3);
  if (chartType === 'scatter') {
    expect(tooltip.textContent).toContain('1.250 days/yr');
    expect(tooltip.textContent).toContain('2.500 days/yr');
  } else if (chartType === 'bubble') {
    expect(tooltip.textContent).toContain('1.250 days/yr');
    expect(tooltip.textContent).toContain('2.500 days/yr');
    expect(tooltip.textContent).toContain('3.750 days/yr');
  } else if (chartType === 'line') {
    expect(tooltip.textContent).toContain('2.500 days/yr');
  } else if (chartType === 'line_with_range') {
    expect(tooltip.textContent).toContain('2.500 days/yr');
    expect(tooltip.textContent).toContain('1.250 days/yr – 3.750 days/yr');
  } else if (chartType === 'stacked_bar') {
    expect(tooltip.textContent).toMatch(/\b(1\.250|2\.500)\b/);
  } else if (chartType === 'box_plot') {
    expect(tooltip.textContent).toContain('2.500 days/yr');
    expect(tooltip.textContent).toContain('1.250 – 3.750');
  }
  const ticks = tickLabels(figure);
  const yearTick = (label) => /^20\d{2}$/.test(label);
  const numericValueTicks = ticks.filter((label) => label !== 'Austria' && label !== 'Rice' && label !== '0' && !yearTick(label));
  expect(numericValueTicks.length).toBeGreaterThan(0);
  for (const label of numericValueTicks) expect(label).toMatch(/\.\d{3}(?:\s|$)/);
  if (chartType === 'line' || chartType === 'line_with_range') {
    expect(ticks).toContain('2040');
    expect(ticks).toContain('2050');
    expect(ticks.some((label) => /^20\d{2}\./.test(label))).toBe(false);
  }
});

test.each(chartCases)('formats %s tooltip values and unique value-axis ticks to 0 decimals', async (chartType, data) => {
  const { figure, tooltip } = await renderChartWithDecimals(chartType, data, 0);
  expect(tooltip.textContent).not.toMatch(/\d+\.\d+/);
  const ticks = tickLabels(figure).filter((label) => label !== 'Austria' && label !== 'Rice');
  expect(ticks.length).toBeGreaterThan(0);
  for (const label of ticks) expect(label).not.toMatch(/\d+\.\d+/);
  if (chartType === 'scatter' || chartType === 'bubble') {
    const xTicks = Array.from(figure.querySelectorAll('svg > g > g:first-child text')).map(directText).filter(Boolean);
    const yTicks = Array.from(figure.querySelectorAll('svg > g > g:nth-child(2) text')).map(directText).filter(Boolean);
    expect(xTicks.length).toBeGreaterThan(0);
    expect(yTicks.length).toBeGreaterThan(0);
    expect(new Set(xTicks).size).toBe(xTicks.length);
    expect(new Set(yTicks).size).toBe(yTicks.length);
  } else {
    expect(new Set(ticks).size).toBe(ticks.length);
  }
});

test.each(chartCases)('keeps %s default formatting unchanged when decimals is unset', async (chartType, data) => {
  const large = chartType === 'bubble' || chartType === 'box_plot'
    ? { X: 41844, Y: 41844, Size: 50000, Mean: 41844, Low: 35000, High: 50000 }
    : {};
  const { figure, tooltip } = await renderChartWithDecimals(chartType, data, undefined, large);
  expect(tooltip.textContent).not.toMatch(/\.\d{3}\b/);
  const ticks = tickLabels(figure).filter((label) => label !== 'Austria' && label !== 'Rice');
  expect(ticks.length).toBeGreaterThan(0);
  expect(ticks.some((label) => /\.\d{3}\b/.test(label))).toBe(false);
  if (chartType === 'bubble' || chartType === 'box_plot') {
    expect(ticks.some((label) => /\dk\b/.test(label))).toBe(true);
  }
});

test('avoids duplicate half-step ticks on StackedBarChart and LineTimeSeries with decimals: 0', () => {
  const barView = render(StackedBarChart, {
    rows: [{ uid: 'at', label: 'Austria', total: 4, values: [{ uid: '0', label: 'Part', value: 4, start: 0, end: 4, color: '#000' }] }],
    layers: [{ uid: '0', label: 'Part', color: '#000' }],
    unit: '°C',
    decimals: 0,
  });
  const barTicks = tickLabels(barView.container).filter((label) => label !== 'Austria');
  expect(barTicks).toEqual(['0', '1', '2', '3', '4']);
  barView.unmount();

  const lineView = render(LineTimeSeries, {
    data: [{ uid: '0', label: 'Temp', color: '#000', values: [{ year: 2040, value: 9.8 }, { year: 2050, value: 12.7 }] }],
    unit: '°C',
    yDomain: [9.8, 12.7],
    yTicks: 6,
    decimals: 0,
  });
  const lineYTicks = tickLabels(lineView.container).filter((label) => !/^20\d{2}$/.test(label));
  expect(lineYTicks).toEqual(['10 °C', '11 °C', '12 °C']);
  expect(new Set(lineYTicks).size).toBe(lineYTicks.length);
});

test('renders bare percent ticks without % suffix when decimals is set on BoxPlotChart and BubbleChart', () => {
  const boxView = render(BoxPlotChart, {
    rows: [{ uid: 'at', label: 'Austria', whiskerLow: 0.1, value: 0.25, whiskerHigh: 0.4 }],
    labels: { whiskerLow: 'Low', value: 'Median', whiskerHigh: 'High' },
    yDomain: [0, 0.4],
    unit: 'percent',
    fill: '#ccc',
    stroke: '#000',
    decimals: 2,
  });
  const boxTicks = tickLabels(boxView.container).filter((label) => label !== 'Austria');
  expect(boxTicks.length).toBeGreaterThan(0);
  for (const label of boxTicks.filter((tick) => tick !== '0')) {
    expect(label).not.toContain('%');
    expect(label).toMatch(/^\d+\.\d{2}$/);
  }
  boxView.unmount();

  const bubbleView = render(BubbleChart, {
    points: [{ uid: 'at', label: 'Austria', x: 0.1, y: 0.25, size: 0.5 }],
    xDomain: [0.1, 0.4],
    xUnit: 'percent',
    yUnit: 'percent',
    sizeUnit: 'percent',
    decimals: 2,
  });
  const bubbleTicks = tickLabels(bubbleView.container);
  expect(bubbleTicks.length).toBeGreaterThan(0);
  for (const label of bubbleTicks) {
    expect(label).not.toContain('%');
    expect(label).toMatch(/^\d+\.\d{2}$/);
  }
});

test('sizes left margin for BubbleChart and LineTimeSeries without narrow-decimal bloat or negative clipping', async () => {
  const leftPaddingOf = (container) => {
    const transform = container.querySelector('g.layercake-layout-svg_g').getAttribute('transform');
    return parseFloat(transform.match(/translate\(([^,]+),/)[1]);
  };

  const narrowBubble = render(BubbleChart, {
    points: [{ uid: 'at', label: 'Austria', x: 1, y: 2, size: 3 }],
    xUnit: '°C',
    yUnit: '°C',
    sizeUnit: 'days/yr',
    decimals: 0,
  });
  expect(leftPaddingOf(narrowBubble.container)).toBe(62);
  narrowBubble.unmount();

  const wideBubble = render(BubbleChart, {
    points: [
      { uid: 'at', label: 'Austria', x: 1, y: -1234.567, size: 3 },
      { uid: 'de', label: 'Germany', x: 2, y: 100, size: 4 },
    ],
    xUnit: '°C',
    yUnit: '°C',
    sizeUnit: 'days/yr',
    decimals: 3,
  });
  expect(leftPaddingOf(wideBubble.container)).toBeGreaterThan(62);
  wideBubble.unmount();

  const negLine = render(LineTimeSeries, {
    data: [{ uid: '0', label: 'Temp', color: '#000', values: [{ year: 2040, value: -9.2 }, { year: 2050, value: 9.8 }] }],
    unit: '°C',
    yDomain: [-9.2, 9.8],
    decimals: 3,
  });
  const negLeft = leftPaddingOf(negLine.container);
  negLine.unmount();

  const posLine = render(LineTimeSeries, {
    data: [{ uid: '0', label: 'Temp', color: '#000', values: [{ year: 2040, value: 1.2 }, { year: 2050, value: 9.8 }] }],
    unit: '°C',
    yDomain: [1.2, 9.8],
    decimals: 3,
  });
  const posLeft = leftPaddingOf(posLine.container);
  expect(negLeft).toBeGreaterThan(posLeft);
});

test('updates BubbleChart tooltips and axis ticks reactively when decimals changes', async () => {
  const { component } = render(BubbleChart, {
    points: [{ uid: 'at', label: 'Austria', x: 1.25, y: 2.5, size: 3.75 }],
    xUnit: '°C',
    yUnit: '°C',
    sizeUnit: 'days/yr',
  });
  const figure = screen.getByRole('figure');
  expect(tickLabels(figure).some((label) => /\.\d{3}$/.test(label))).toBe(false);

  await component.$set({ decimals: 3 });
  await waitFor(() => {
    const ticks = tickLabels(figure).filter((label) => label !== '0');
    expect(ticks.length).toBeGreaterThan(0);
    for (const label of ticks) expect(label).toMatch(/\.\d{3}$/);
  });
  await fireEvent.mouseEnter(within(figure).getByLabelText(/Austria/));
  expect((await screen.findByRole('tooltip')).textContent).toContain('1.250');

  await component.$set({ decimals: 0 });
  await waitFor(() => {
    const xTicks = Array.from(figure.querySelectorAll('svg > g > g:first-child text')).map(directText).filter(Boolean);
    const yTicks = Array.from(figure.querySelectorAll('svg > g > g:nth-child(2) text')).map(directText).filter(Boolean);
    expect(xTicks.length).toBeGreaterThan(0);
    expect(yTicks.length).toBeGreaterThan(0);
    expect(new Set(xTicks).size).toBe(xTicks.length);
    expect(new Set(yTicks).size).toBe(yTicks.length);
    for (const label of [...xTicks, ...yTicks]) expect(label).not.toMatch(/\d+\.\d+/);
  });
});
