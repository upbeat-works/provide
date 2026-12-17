// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import MapPanel from './MapPanel.svelte';

vi.mock('./ScoreboardMap.svelte', () => import('./MapPanelMap.test.fixture.svelte'));
const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto }));
vi.mock('$app/stores', async () => {
  const { readable } = await import('svelte/store');
  return { page: readable({ url: new URL('https://provide.example/impacts/eu-scoreboard/indicators?sector=testing&region=all&scenario=CurrentPolicies&year=2050') }) };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  goto.mockClear();
});

const option = (uid) => ({ uid, label: uid });
const definition = { name: 'Maximum Air Temperature', type: 'choropleth', europeLevel: 'NUTS0', level: 'NUTS2' };
const selection = {
  indicator: option(definition.name),
  region: option('Austria'),
  scenario: option('CurrentPolicies'),
  year: option('2050'),
};
const result = (status, values = [], metadata = null) => ({ definition, status, values, metadata });
const props = { definition, result: result('empty'), selection, sector: 'testing' };

test('cancels a pending map retry when the panel closes', async () => {
  let signal;
  vi.stubGlobal('fetch', (_path, options) => {
    signal = options?.signal;
    return new Promise(() => {});
  });
  const panel = render(MapPanel, { ...props, sector: 'closing', result: { ...result('error'), error: 'Map failed' } });
  await fireEvent.click(screen.getByRole('button', { name: 'Retry map' }));
  await waitFor(() => expect(signal).toBeDefined());
  panel.unmount();
  expect(signal.aborted).toBe(true);
});

test.each([
  ['pending', new Promise(() => {})],
  ['empty', result('empty')],
  ['error', { ...result('error'), error: 'Map data could not be loaded.' }],
])('keeps the selected country and level on the map while values are %s', (_, mapResult) => {
  render(MapPanel, { ...props, result: mapResult });
  const map = screen.getByRole('img', { name: 'Regional scoreboard map' });
  expect(map.dataset.country).toBe('Austria');
  expect(map.dataset.level).toBe('NUTS2');
});

test('retries a failed map with its full identity and treats zero as data', async () => {
  const ready = result('ready', [{ region: 'AT11', value: 0 }], { variable: 'tasmax', model: 'RIME-X', unit: 'K' });
  const fetcher = vi.fn().mockResolvedValue(Response.json(ready));
  vi.stubGlobal('fetch', fetcher);
  render(MapPanel, { ...props, result: { ...result('error'), error: 'Map failed' } });

  await fireEvent.click(screen.getByRole('button', { name: 'Retry map' }));

  await waitFor(() => expect(JSON.parse(screen.getByRole('img', { name: 'Regional scoreboard map' }).dataset.values)).toEqual(ready.values));
  expect(fetcher).toHaveBeenCalledWith(
    '/app/scoreboard/map?sector=testing&indicator=Maximum+Air+Temperature&region=Austria&scenario=CurrentPolicies&year=2050',
    { signal: expect.any(AbortSignal) }
  );
  // The unit is named once in the subtitle, so the legend's tick is the bare
  // value — a zero still being a value, not missing data.
  expect(screen.getByText(/Maximum Air Temperature \(K\) · RIME-X/)).toBeTruthy();
  expect(screen.getByText('0')).toBeTruthy();
});

test('passes a ready raster grid to the map and builds its legend from cell values', () => {
  const rasterDefinition = { name: 'Mean Temperature', type: 'raster' };
  const grid = { coordinatesOrigin: [11, 51], resolution: 0.5, data: [[1, null], [2, 3]] };
  const rasterResult = {
    definition: rasterDefinition,
    status: 'ready',
    grid,
    metadata: { unit: '°C' },
  };

  render(MapPanel, {
    ...props,
    definition: rasterDefinition,
    selection: { ...selection, indicator: option(rasterDefinition.name) },
    result: rasterResult,
  });

  const map = screen.getByRole('img', { name: 'Regional scoreboard map' });
  expect(JSON.parse(map.dataset.grid)).toEqual(grid);
  expect(JSON.parse(map.dataset.classes)).toHaveLength(4);
  expect(screen.getAllByText(/°C/)).toHaveLength(1);
  expect(screen.getByText('1.5')).toBeTruthy();
  expect(screen.getByText('3')).toBeTruthy();
});

test('does not paint an old result after indicator and sector change', async () => {
  let finishOld;
  let finishCurrent;
  const oldResult = new Promise((resolve) => {
    finishOld = resolve;
  });
  const currentResult = new Promise((resolve) => {
    finishCurrent = resolve;
  });
  const nextDefinition = { ...definition, name: 'Mean Air Temperature', level: 'NUTS1' };
  const nextSelection = { ...selection, indicator: option(nextDefinition.name) };
  const { rerender } = render(MapPanel, { ...props, result: oldResult });

  await rerender({ ...props, definition: nextDefinition, selection: nextSelection, sector: 'energy', result: currentResult });
  finishOld(result('ready', [{ region: 'AT11', value: 99 }]));
  await Promise.resolve();
  expect(JSON.parse(screen.getByRole('img', { name: 'Regional scoreboard map' }).dataset.values)).toEqual([]);

  const current = { ...result('ready', [{ region: 'AT1', value: 4 }]), definition: nextDefinition };
  finishCurrent(current);
  await waitFor(() => expect(JSON.parse(screen.getByRole('img', { name: 'Regional scoreboard map' }).dataset.values)).toEqual(current.values));
  expect(screen.getByRole('img', { name: 'Regional scoreboard map' }).dataset.level).toBe('NUTS1');
});

test('rekeys comparison requests when indicator or sector changes', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json(result('ready', [{ region: 'AT11', value: 2 }], { unit: 'K' })));
  vi.stubGlobal('fetch', fetcher);
  const other = option('1.5C');
  const comparison = {
    compareBy: option('scenario'),
    sides: [selection.scenario, other],
    optionsFor: () => [selection.scenario, other],
  };
  const { rerender } = render(MapPanel, { ...props, result: result('ready', [{ region: 'AT11', value: 1 }]), ...comparison });
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));

  const nextDefinition = { ...definition, name: 'Mean Air Temperature' };
  const nextSelection = { ...selection, indicator: option(nextDefinition.name) };
  await rerender({ ...props, definition: nextDefinition, selection: nextSelection, sector: 'energy', result: result('ready', []), ...comparison });
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  expect(fetcher.mock.calls[1][0]).toContain('sector=energy&indicator=Mean+Air+Temperature');
});

test('stops comparison requests and keeps the country outline when the next sector has no map', async () => {
  let finishComparison;
  const fetcher = vi.fn(
    () =>
      new Promise((resolve) => {
        finishComparison = resolve;
      })
  );
  vi.stubGlobal('fetch', fetcher);
  const other = option('Net Zero');
  const comparison = {
    compareBy: option('scenario'),
    sides: [selection.scenario, other],
    optionsFor: () => [selection.scenario, other],
  };
  const { rerender } = render(MapPanel, { ...props, result: result('ready', [{ region: 'AT11', value: 1 }]), ...comparison });
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());

  await rerender({
    ...props,
    definition: undefined,
    result: undefined,
    selection: { ...selection, indicator: undefined },
    sector: 'socioeconomic',
    ...comparison,
  });

  expect(fetcher).toHaveBeenCalledOnce();
  expect(screen.getAllByRole('img', { name: 'Regional scoreboard map' })[0].dataset.country).toBe('Austria');
  expect(screen.getAllByText('Regional map data is not available for this sector.')).toHaveLength(2);
  finishComparison(Response.json(result('ready', [{ region: 'AT11', value: 99 }])));
  await Promise.resolve();
  for (const map of screen.getAllByRole('img', { name: 'Regional scoreboard map' })) {
    expect(JSON.parse(map.dataset.values)).toEqual([]);
  }
});

const europe = { ...selection, region: option('all') };

test('opens a clicked country across Europe, keeping the rest of the selection', async () => {
  render(MapPanel, { ...props, selection: europe });
  // The map still has to pan and zoom, so it wakes on a first click before it picks.
  expect(screen.getByRole('img', { name: 'Regional scoreboard map' }).dataset.activation).toBe('true');
  await fireEvent.click(screen.getByRole('button', { name: 'Select Austria' }));
  expect(goto).toHaveBeenCalledOnce();
  const url = goto.mock.calls[0][0];
  expect(url.pathname).toBe('/impacts/eu-scoreboard/indicators');
  expect(Object.fromEntries(url.searchParams)).toEqual({ sector: 'testing', region: 'Austria', scenario: 'CurrentPolicies', year: '2050' });
});

test('offers no click on a single country, whose map is drawn by region', () => {
  render(MapPanel, props);
  expect(screen.getByRole('img', { name: 'Regional scoreboard map' }).dataset.selectable).toBe('false');
  expect(screen.queryByRole('button', { name: 'Select Austria' })).toBeNull();
});

test('comparing geographies, a click sets that map and does not navigate', async () => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
  const regions = [option('all'), option('Austria'), option('Belgium')];
  render(MapPanel, { ...props, selection: europe, compareBy: option('region'), sides: [option('Belgium'), option('all')], optionsFor: () => regions });
  // Only the Europe-wide side is drawn by country, so only it can be clicked.
  const buttons = screen.getAllByRole('button', { name: 'Select Austria' });
  expect(buttons).toHaveLength(1);
  await fireEvent.click(buttons[0]);
  expect(goto).not.toHaveBeenCalled();
  const maps = screen.getAllByRole('img', { name: 'Regional scoreboard map' });
  expect(maps.map(({ dataset }) => dataset.country)).toEqual(['Belgium', 'Austria']);
});

test.each(['NUTS0', 'NUTS2', 'NUTS3'])('shows Europe at %s and keeps country detail when switching geography', async (europeLevel) => {
  const configured = { ...definition, europeLevel };
  const { rerender } = render(MapPanel, { ...props, definition: configured, selection: { ...selection, region: option('all') } });
  const map = screen.getByRole('img', { name: 'Regional scoreboard map' });
  expect(map.dataset.level).toBe(europeLevel);
  expect(map.dataset.selectable).toBe(String(europeLevel === 'NUTS0'));
  await rerender({ ...props, definition: configured, selection });
  expect(map.dataset.level).toBe('NUTS2');
  expect(map.dataset.country).toBe('Austria');
});


test('describes the displayed Europe level in the map details', async () => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  render(MapPanel, {
    ...props,
    definition: { ...definition, europeLevel: 'NUTS3' },
    selection: { ...selection, region: option('all') },
    result: result('ready', [{ region: 'AT111', value: 5 }], { unit: 'days/yr' }),
  });
  await fireEvent.click(screen.getByRole('button', { name: 'About this layer' }));
  expect(screen.getByText('NUTS-3 regions')).toBeTruthy();
});

test('uses API binBounds for legend ticks and classes, falling back when absent', async () => {
  const anchored = { ...result('ready', [{ region: 'AT11', value: 10 }, { region: 'AT12', value: 20 }], { unit: 'days/yr' }), binBounds: { min: 0, max: 40 } };
  const { rerender } = render(MapPanel, { ...props, result: anchored });
  expect(screen.getByText('0')).toBeTruthy();
  expect(screen.getByText('40')).toBeTruthy();
  expect(JSON.parse(screen.getByRole('img', { name: 'Regional scoreboard map' }).dataset.classes).map(({ min }) => min)).toEqual([0, 10, 20, 30]);

  await rerender({ ...props, result: result('ready', [{ region: 'AT11', value: 10 }, { region: 'AT12', value: 20 }], { unit: 'days/yr' }) });
  expect(JSON.parse(screen.getByRole('img', { name: 'Regional scoreboard map' }).dataset.classes).map(({ min }) => min)).toEqual([10, 12.5, 15, 17.5]);
});

test('combines binBounds across comparison maps', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({
    ...result('ready', [{ region: 'AT11', value: 15 }], { unit: 'days/yr' }),
    binBounds: { min: 0, max: 80 },
  }));
  vi.stubGlobal('fetch', fetcher);

  render(MapPanel, {
    ...props,
    result: { ...result('ready', [{ region: 'AT11', value: 10 }], { unit: 'days/yr' }), binBounds: { min: 2, max: 40 } },
    compareBy: option('scenario'),
    sides: [selection.scenario, option('STS3')],
    optionsFor: () => [selection.scenario, option('STS3')],
  });

  await waitFor(() => expect(screen.getAllByText('80')).toHaveLength(2));
  expect(screen.getAllByText('0')).toHaveLength(2);
});

test('does not clip a comparison sibling whose binBounds max is null', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({
    ...result('ready', [{ region: 'ES11', value: 50 }, { region: 'ES12', value: 250 }], { unit: 'days/yr' }),
    binBounds: { min: 10, max: null },
  }));
  vi.stubGlobal('fetch', fetcher);

  render(MapPanel, {
    ...props,
    result: { ...result('ready', [{ region: 'AT11', value: 5 }, { region: 'AT12', value: 15 }], { unit: 'days/yr' }), binBounds: { min: 0, max: 30 } },
    compareBy: option('region'),
    sides: [selection.region, option('Spain')],
    optionsFor: () => [selection.region, option('Spain')],
  });

  await waitFor(() => expect(screen.getAllByText('250')).toHaveLength(2));
  expect(screen.getAllByText('0')).toHaveLength(2);
});
