// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import Page from './page.ssr.fixture.svelte';
import { getTestScoreboard as getScoreboard } from '../../../../../../test/fixtures/scoreboard.js';

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock('../components/ScoreboardMap.svelte', () => import('./map.test.fixture.svelte'));
vi.mock('$app/navigation', () => ({ goto, invalidate: vi.fn(), invalidateAll: vi.fn() }));
// The sidebar's index watches the article column, which needs an observer
// jsdom does not implement.
beforeEach(() => {
  goto.mockClear();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const option = (uid) => ({ uid, label: uid });
const scoreboard = getScoreboard('testing');
const definition = scoreboard.charts[0];
const readyChart = { definition, status: 'ready', data: [{ line: [{ year: 2050, value: 2 }] }] };
const common = {
  scoreboard,
  indicators: [option('Maximum Air Temperature'), option('Mean Air Temperature')],
  scenarios: [option('scenario')],
  regions: [option('Austria')],
  years: [option('2050')],
  selection: { indicator: option('Maximum Air Temperature'), scenario: option('scenario'), region: option('Austria'), year: option('2050') },
  map: { definition: scoreboard.indicator, status: 'ready', values: [{ region: 'AT11', value: 12 }] },
  charts: [],
};

test('writes the indicator parameter without changing the sector', async () => {
  render(Page, {
    data: common,
    url: new URL('http://localhost/impacts/eu-scoreboard/indicators?sector=testing&indicator=Maximum%20Air%20Temperature'),
  });

  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));
  await fireEvent.click(screen.getByRole('radio', { name: 'Mean Air Temperature' }));
  expect(goto).not.toHaveBeenCalled();
  await fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

  const url = goto.mock.calls[0][0];
  expect(url.searchParams.get('sector')).toBe('testing');
  expect(url.searchParams.get('indicator')).toBe('Mean Air Temperature');
});

test.each([false, true])('changes sector and keeps the full indicator selection while comparison is %s', async (comparing) => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ ...common.map, values: [] }));
  vi.stubGlobal('fetch', fetcher);
  render(Page, {
    data: { ...common, scenarios: [option('scenario'), option('other')] },
    url: new URL(
      'http://localhost/impacts/eu-scoreboard/indicators?sector=testing&indicator=Maximum%20Air%20Temperature&region=Austria&scenario=scenario&year=2050'
    ),
  });
  if (comparing) {
    await fireEvent.click(screen.getByRole('button', { name: 'Compare' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Scenario' }));
    await waitFor(() => expect(screen.getAllByRole('img', { name: 'Mock country map' })).toHaveLength(2));
  }

  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));
  await fireEvent.click(screen.getByRole('button', { name: 'Expand Heat stress' }));
  await fireEvent.click(screen.getByRole('radio', { name: 'High Heat Risk' }));
  expect(goto).not.toHaveBeenCalled();
  await fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

  const url = goto.mock.calls[0][0];
  expect(url.pathname).toBe('/impacts/eu-scoreboard/indicators');
  expect(Object.fromEntries(url.searchParams)).toEqual({
    sector: 'heat-stress',
    indicator: 'High Heat Risk',
    region: 'Austria',
    scenario: 'scenario',
    year: '2050',
  });
});

test('keeps charts and country context available for a sector without a regional map', async () => {
  const chartsOnly = {
    ...scoreboard,
    map: { ...scoreboard.map, indicators: [] },
    indicator: undefined,
    sectors: scoreboard.sectors.map((topic) => {
      if (topic.uid !== scoreboard.sector.uid) return topic;
      return { ...topic, indicators: [], defaultIndicator: undefined };
    }),
  };
  const chartSelection = { ...common.selection, indicator: undefined };
  render(Page, {
    data: {
      ...common,
      scoreboard: chartsOnly,
      indicators: [],
      selection: chartSelection,
      map: undefined,
      charts: [{ definition, result: readyChart }],
    },
    url: new URL('http://localhost/impacts/eu-scoreboard/indicators?sector=testing&region=Austria&scenario=scenario&year=2050'),
  });

  expect(screen.getByRole('heading', { name: definition.title })).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Mock country map' }).dataset.country).toBe('Austria');
  expect(screen.getByText('Regional map data is not available for this sector.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Compare' })).toBeNull();

  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));
  await fireEvent.click(screen.getByRole('button', { name: 'Expand Heat stress' }));
  await fireEvent.click(screen.getByRole('radio', { name: 'High Heat Risk' }));
  await fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(Object.fromEntries(goto.mock.calls[0][0].searchParams)).toEqual({
    sector: 'heat-stress',
    indicator: 'High Heat Risk',
    region: 'Austria',
    scenario: 'scenario',
    year: '2050',
  });
});

test('renders a map and a ready chart while another chart is still loading', async () => {
  let finish;
  const slow = new Promise((resolve) => {
    finish = resolve;
  });
  render(Page, {
    data: {
      ...common,
      charts: [
        { definition, result: readyChart },
        { definition: scoreboard.charts[1], result: slow },
      ],
    },
  });
  expect(screen.getByRole('img', { name: 'Mock country map' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: definition.title })).toBeTruthy();
  expect(screen.getByRole('status')).toBeTruthy();
  expect(screen.getByRole('heading', { name: scoreboard.charts[1].title })).toBeTruthy();
  finish({ definition: scoreboard.charts[1], status: 'empty', data: [] });
  await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  expect(screen.queryByRole('heading', { name: scoreboard.charts[1].title })).toBeNull();
});

test('loads the map and charts in parallel and cancels unfinished work on unmount', async () => {
  const pending = new Map();
  const fetcher = vi.fn((path, { signal }) => new Promise((resolve, reject) => {
    pending.set(path, { signal, resolve });
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));
  vi.stubGlobal('fetch', fetcher);
  const charts = scoreboard.charts.slice(0, 2).map((definition) => ({ definition, result: { status: 'loading' } }));
  const { unmount } = render(Page, {
    data: {
      ...common,
      selection: { ...common.selection, scenario: option('parallel-load') },
      map: { definition: scoreboard.indicator, status: 'loading' },
      charts,
    },
  });

  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3));
  const map = [...pending].find(([path]) => path.includes('/map?'))?.[1];
  const chartRequests = [...pending].filter(([path]) => path.includes('/charts/'));
  expect(chartRequests).toHaveLength(2);
  map.resolve(Response.json(common.map));
  await waitFor(() => expect(JSON.parse(screen.getByRole('img', { name: 'Mock country map' }).dataset.values)).toEqual(common.map.values));
  expect(screen.getAllByRole('status')).toHaveLength(2);

  unmount();
  for (const [, { signal }] of chartRequests) expect(signal.aborted).toBe(true);
});

test('ignores an old map result after the selection changes', async () => {
  let finish;
  const slow = new Promise((resolve) => {
    finish = resolve;
  });
  const { rerender } = render(Page, { data: { ...common, map: slow } });
  await rerender({ data: { ...common, selection: { ...common.selection, year: option('2060') } } });
  const map = screen.getByRole('img', { name: 'Mock country map' });
  expect(JSON.parse(map.dataset.values)).toEqual(common.map.values);
  finish({ ...common.map, values: [{ uid: 'India (R9)', value: 99 }] });
  await Promise.resolve();
  expect(JSON.parse(map.dataset.values)).toEqual(common.map.values);
});

test('retries only the failed map and keeps a ready chart visible', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json(common.map));
  vi.stubGlobal('fetch', fetcher);
  render(Page, { data: { ...common, map: { ...common.map, status: 'error', values: [], error: 'Map unavailable' }, charts: [{ definition, result: readyChart }] } });
  expect(screen.getByRole('heading', { name: definition.title })).toBeTruthy();
  await fireEvent.click(screen.getByRole('button', { name: 'Retry map' }));
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  expect(fetcher).toHaveBeenCalledOnce();
  expect(Object.fromEntries(new URL(fetcher.mock.calls[0][0], 'https://example.test').searchParams)).toEqual({
    sector: 'testing',
    indicator: 'Maximum Air Temperature',
    region: 'Austria',
    scenario: 'scenario',
    year: '2050',
  });
  expect(screen.getByRole('heading', { name: definition.title })).toBeTruthy();
});

test('retries only the failed chart and leaves the map in place', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json(readyChart));
  vi.stubGlobal('fetch', fetcher);
  render(Page, { data: { ...common, charts: [{ definition, result: { definition, status: 'error', error: 'Chart unavailable', data: [] } }] } });
  const map = screen.getByRole('img', { name: 'Mock country map' });
  await fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  expect(fetcher).toHaveBeenCalledOnce();
  const url = new URL(fetcher.mock.calls[0][0], 'https://example.test');
  expect(url.pathname).toBe(`/app/scoreboard/charts/${definition.chartId}`);
  expect(Object.fromEntries(url.searchParams)).toEqual({ sector: 'testing', region: 'Austria', scenario: 'scenario', year: '2050' });
  expect(screen.getByRole('img', { name: 'Mock country map' })).toBe(map);
});

test('compares a dimension side by side, taking it out of the filter bar', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ ...common.map, values: [{ uid: 'India (R9)', label: 'India (R9)', value: 40 }] }));
  vi.stubGlobal('fetch', fetcher);
  render(Page, { data: { ...common, scenarios: [option('scenario'), option('other')] } });

  // One map, and one scenario picker — the filter bar's.
  expect(screen.getAllByRole('img', { name: 'Mock country map' })).toHaveLength(1);
  expect(screen.getAllByRole('button', { name: /^Scenario:/ })).toHaveLength(1);

  await fireEvent.click(screen.getByRole('button', { name: 'Compare' }));
  await fireEvent.click(screen.getByRole('button', { name: 'Scenario' }));

  await waitFor(() => expect(screen.getAllByRole('img', { name: 'Mock country map' })).toHaveLength(2));
  // The compared dimension leaves the bar and reappears on each map: one picker
  // before, two after — the bar's is gone and each map has its own.
  expect(screen.getAllByRole('button', { name: /^Scenario:/ })).toHaveLength(2);
  // Geography and Year stay shared, in the bar, one each.
  expect(screen.getAllByRole('button', { name: /^Geography:/ })).toHaveLength(1);
  expect(screen.getAllByRole('button', { name: /^Year:/ })).toHaveLength(1);
  // The second side opened on a different scenario, so it asked for its own data.
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0]).toContain('scenario=other');
});

test('colours both compared maps on one scale', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ...common.map, values: [{ uid: 'India (R9)', label: 'India (R9)', value: 40 }] })));
  render(Page, { data: { ...common, scenarios: [option('scenario'), option('other')] } });
  await fireEvent.click(screen.getByRole('button', { name: 'Compare' }));
  await fireEvent.click(screen.getByRole('button', { name: 'Scenario' }));

  await waitFor(() => expect(screen.getAllByRole('img', { name: 'Mock country map' })).toHaveLength(2));
  // Two maps read against different ramps cannot be compared by eye, which is
  // the point of putting them side by side.
  const [left, right] = screen.getAllByRole('img', { name: 'Mock country map' });
  expect(left.dataset.classCount).toBe(right.dataset.classCount);
  expect(Number(left.dataset.classCount)).toBeGreaterThan(0);
});


test.each(['', 'Europe'])('keeps the selected indicator when selecting Europe after searching %s', async (search) => {
  render(Page, {
    data: common,
    url: new URL('http://localhost/impacts/eu-scoreboard/indicators?sector=testing&indicator=Maximum%20Air%20Temperature&region=Austria&scenario=scenario&year=2050'),
  });

  await fireEvent.click(screen.getByRole('button', { name: /^Geography:/ }));
  const searchInput = screen.getByPlaceholderText('Search geography');
  await fireEvent.input(searchInput, { target: { value: search } });
  expect(screen.getAllByRole('button', { name: 'Europe' })).toHaveLength(1);
  expect(screen.queryByRole('button', { name: /All countries/i })).toBeNull();
  expect(screen.queryByText(/^View (scoreboard ranking|all countries)$/i)).toBeNull();
  expect(screen.queryByText(/^Explore indicators$/i)).toBeNull();
  expect(screen.queryByText(/Adds the Indicator filter/i)).toBeNull();

  const europe = screen.getByRole('button', { name: 'Europe' });
  expect(searchInput.compareDocumentPosition(europe) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(europe.closest('ul').querySelectorAll('button')[0]).toBe(europe);
  await fireEvent.click(europe);

  const url = goto.mock.calls[0][0];
  expect(url.pathname).toBe('/impacts/eu-scoreboard/indicators');
  expect(Object.fromEntries(url.searchParams)).toEqual({
    sector: 'testing',
    indicator: 'Maximum Air Temperature',
    region: 'all',
    scenario: 'scenario',
    year: '2050',
  });
});

test('hides a country-only chart and its link in Europe, then shows it for Austria', async () => {
  const chart = { ...definition, hideInEuropeView: true };
  const data = { ...common, scoreboard: { ...scoreboard, charts: [chart] }, charts: [{ definition: chart, result: { ...readyChart, definition: chart } }], selection: { ...common.selection, region: option('all') } };
  const url = new URL('http://localhost/impacts/eu-scoreboard/indicators?region=all');
  const { rerender } = render(Page, { data, url });
  expect(screen.queryByRole('heading', { name: chart.title })).toBeNull();
  expect(screen.queryByRole('link', { name: chart.title })).toBeNull();
  await rerender({ data: { ...data, selection: common.selection }, url: new URL('http://localhost/impacts/eu-scoreboard/indicators?region=Austria') });
  expect(screen.getByRole('heading', { name: chart.title })).toBeTruthy();
  expect(screen.getByRole('link', { name: chart.title })).toBeTruthy();
});

test('shows a Europe-only chart and its link in Europe, then hides it for Austria while keeping normal charts', async () => {
  const normal = { ...definition, chartId: 'normal-chart', title: 'Normal chart' };
  const europeOnly = { ...definition, chartId: 'europe-only-chart', title: 'Europe-only chart', showOnlyInEuropeView: true };
  const charts = [
    { definition: normal, result: { ...readyChart, definition: normal } },
    { definition: europeOnly, result: { ...readyChart, definition: europeOnly } },
  ];
  const data = { ...common, scoreboard: { ...scoreboard, charts: [normal, europeOnly] }, charts, selection: { ...common.selection, region: option('all') } };
  const { rerender } = render(Page, { data, url: new URL('http://localhost/impacts/eu-scoreboard/indicators?region=all') });
  expect(screen.getByRole('heading', { name: normal.title })).toBeTruthy();
  expect(screen.getByRole('heading', { name: europeOnly.title })).toBeTruthy();
  expect(screen.getByRole('link', { name: europeOnly.title })).toBeTruthy();
  await rerender({ data: { ...data, selection: common.selection }, url: new URL('http://localhost/impacts/eu-scoreboard/indicators?region=Austria') });
  expect(screen.getByRole('heading', { name: normal.title })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: europeOnly.title })).toBeNull();
  expect(screen.queryByRole('link', { name: europeOnly.title })).toBeNull();
});

test('hides chart, sidebar index, and View charts CTA for an all-Europe-only topic in Austria, then restores them for Europe', async () => {
  const europeOnly = { ...definition, chartId: 'europe-only-chart', title: 'Europe-only chart', showOnlyInEuropeView: true };
  const data = {
    ...common,
    scoreboard: { ...scoreboard, charts: [europeOnly] },
    charts: [{ definition: europeOnly, result: { ...readyChart, definition: europeOnly } }],
    selection: { ...common.selection, region: option('Austria') },
  };
  const { rerender } = render(Page, { data, url: new URL('http://localhost/impacts/eu-scoreboard/indicators?region=Austria') });
  expect(screen.queryByRole('heading', { name: europeOnly.title })).toBeNull();
  expect(screen.queryByRole('link', { name: europeOnly.title })).toBeNull();
  expect(screen.queryByText('Index')).toBeNull();
  expect(screen.queryByRole('link', { name: /View .* charts/ })).toBeNull();

  await rerender({
    data: { ...data, selection: { ...common.selection, region: option('all') } },
    url: new URL('http://localhost/impacts/eu-scoreboard/indicators?region=all'),
  });
  expect(screen.getByRole('heading', { name: europeOnly.title })).toBeTruthy();
  expect(screen.getByRole('link', { name: europeOnly.title })).toBeTruthy();
  expect(screen.getByText('Index')).toBeTruthy();
  expect(screen.getByRole('link', { name: /View .* charts/ })).toBeTruthy();

  await rerender({
    data,
    url: new URL('http://localhost/impacts/eu-scoreboard/indicators?region=Austria'),
  });
  expect(screen.queryByRole('heading', { name: europeOnly.title })).toBeNull();
  expect(screen.queryByText('Index')).toBeNull();
  expect(screen.queryByRole('link', { name: /View .* charts/ })).toBeNull();
});
