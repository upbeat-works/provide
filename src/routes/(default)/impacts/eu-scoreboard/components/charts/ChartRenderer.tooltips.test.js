import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { stringify } from 'qs';
import { api } from '../../../../../../../api/index';
import * as platform from '../../../../../../../api/platform';
import { load } from '$routes/(embed)/embed/[embed]/+page.server.js';
import Fixture from './ChartRenderer.test.fixture.svelte';
import BubbleChart from './BubbleChart.svelte';

const selections = { scenario: 'SSP1', region: 'Austria', year: '2050' };
const queryOptions = { arrayFormat: 'comma', commaRoundTrip: true, encodeValuesOnly: true };
const unit = '<img src=x onerror="window.chartReview=true"> & people';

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

async function renderChartWithDecimals(chartType, data, decimals) {
  const values = { X: 1.25, Y: 2.5, Size: 3.75, Mean: 2.5, Low: 1.25, High: 3.75, 'Part A': 1.25, 'Part B': 2.5 };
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
    data: { ...data, groupBy: 'region', regions: ['Austria'] },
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
  const point = await waitFor(() => within(figure).getAllByLabelText(/Austria/)[0]);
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

test.each([
  ['scatter', { variables: ['Value|X', 'Value|Y'], x: 'X', y: 'Y' }, 'million'],
  ['bubble', { variables: ['Value|X', 'Value|Y', 'Value|Size'], x: 'X', y: 'Y', size: 'Size' }, 'million'],
  ['line', { variables: ['Value|Mean'] }, ''],
  ['line_with_range', { variables: ['Value|Mean', 'Value|Low', 'Value|High'], line: 'Mean', rangeLow: 'Low', rangeHigh: 'High' }, ''],
  ['stacked_bar', { variables: ['Value|Part A', 'Value|Part B'] }, ''],
  ['box_plot', { variables: ['Value|Mean', 'Value|Low', 'Value|High'], median: 'Mean', boxLow: 'Low', boxHigh: 'High' }, ''],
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
    data: { ...data, unitFallback: unit, groupBy: 'region', regions: ['Austria'] },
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

  const point = await waitFor(() => within(screen.getByRole('figure')).getAllByLabelText(/Austria/)[0]);
  await fireEvent.mouseEnter(point);
  const tooltip = await screen.findByRole('tooltip');
  expect(tooltip.querySelector('img')).toBeNull();
  expect(tooltip.textContent).toContain(unit);
  expect(within(tooltip).getByText('Austria')).toBeTruthy();
  if (chartType === 'line_with_range') expect(within(tooltip).getByText('Range')).toBeTruthy();
  if (chartType === 'box_plot') expect(within(tooltip).getByText('Low – High')).toBeTruthy();
});

const chartCases = [
  ['scatter', { variables: ['Value|X', 'Value|Y'], x: 'X', y: 'Y' }],
  ['bubble', { variables: ['Value|X', 'Value|Y', 'Value|Size'], x: 'X', y: 'Y', size: 'Size' }],
  ['line', { variables: ['Value|Mean'] }],
  ['line_with_range', { variables: ['Value|Mean', 'Value|Low', 'Value|High'], line: 'Mean', rangeLow: 'Low', rangeHigh: 'High' }],
  ['stacked_bar', { variables: ['Value|Part A', 'Value|Part B'] }],
  ['box_plot', { variables: ['Value|Mean', 'Value|Low', 'Value|High'], median: 'Mean', boxLow: 'Low', boxHigh: 'High' }],
];

test.each(chartCases)('formats %s tooltip values and value-axis ticks to 3 decimals', async (chartType, data) => {
  const { figure, tooltip } = await renderChartWithDecimals(chartType, data, 3);
  expect(tooltip.textContent).toMatch(/\b(1\.250|2\.500)\b/);
  const ticks = tickLabels(figure);
  const yearTick = (label) => /^20\d{2}$/.test(label);
  const numericValueTicks = ticks.filter((label) => label !== 'Austria' && label !== '0' && !yearTick(label));
  expect(numericValueTicks.length).toBeGreaterThan(0);
  for (const label of numericValueTicks) expect(label).toMatch(/\.\d{3}(?:\s|$)/);
  if (chartType === 'line' || chartType === 'line_with_range') {
    expect(ticks).toContain('2040');
    expect(ticks).toContain('2050');
    expect(ticks.some((label) => /^20\d{2}\./.test(label))).toBe(false);
  }
});

test.each(chartCases)('formats %s tooltip values and value-axis ticks to 0 decimals', async (chartType, data) => {
  const { figure, tooltip } = await renderChartWithDecimals(chartType, data, 0);
  expect(tooltip.textContent).not.toMatch(/\d+\.\d+/);
  const ticks = tickLabels(figure).filter((label) => label !== 'Austria');
  expect(ticks.length).toBeGreaterThan(0);
  for (const label of ticks) expect(label).not.toMatch(/\d+\.\d+/);
});

test.each(chartCases)('keeps %s default formatting unchanged when decimals is unset', async (chartType, data) => {
  const { figure, tooltip } = await renderChartWithDecimals(chartType, data, undefined);
  expect(tooltip.textContent).not.toMatch(/\.\d{3}\b/);
  const ticks = tickLabels(figure).filter((label) => label !== 'Austria');
  expect(ticks.some((label) => /\.\d{3}\b/.test(label))).toBe(false);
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
    for (const label of tickLabels(figure)) expect(label).not.toMatch(/\d+\.\d+/);
  });
});
