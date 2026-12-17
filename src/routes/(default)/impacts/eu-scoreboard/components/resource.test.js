// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { loadResource, mapResourceKey, rankingResourceKey } from './resource.js';

const option = (uid) => ({ uid, label: uid });
const selection = {
  indicator: option('Maximum Air Temperature'),
  region: option('Austria'),
  scenario: option('CurrentPolicies'),
  year: option('2050'),
};

test('map requests and cache identity include sector, indicator, country, scenario and year', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ status: 'empty', values: [] }));
  await loadResource('map', 'testing', selection, fetcher);

  expect(fetcher).toHaveBeenCalledWith(
    '/app/scoreboard/map?sector=testing&indicator=Maximum+Air+Temperature&region=Austria&scenario=CurrentPolicies&year=2050',
    { signal: expect.any(AbortSignal) }
  );
  expect(mapResourceKey('testing', selection)).toBe('map?sector=testing&indicator=Maximum+Air+Temperature&region=Austria&scenario=CurrentPolicies&year=2050');
});

test('chart requests keep their independent parameters', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ status: 'empty', data: [] }));
  await loadResource('charts/chart-id', 'testing', selection, fetcher);

  expect(fetcher.mock.calls[0][0]).toBe('/app/scoreboard/charts/chart-id?sector=testing&region=Austria&scenario=CurrentPolicies&year=2050');
});

test('map requests do not cache empty responses across reloads', async () => {
  const emptyFetcher = vi.fn().mockImplementation(async () => Response.json({ status: 'empty', values: [] }));
  await loadResource('map', 'testing', selection, emptyFetcher);
  await loadResource('map', 'testing', selection, emptyFetcher);
  expect(emptyFetcher).toHaveBeenCalledTimes(2);

  const readySelection = { ...selection, year: option('2075') };
  const readyFetcher = vi.fn().mockImplementation(async () => Response.json({ status: 'ready', values: [] }));
  await loadResource('map', 'testing', readySelection, readyFetcher);
  await loadResource('map', 'testing', readySelection, readyFetcher);
  expect(readyFetcher).toHaveBeenCalledTimes(1);
});

test('ranking requests and cache identity include only sector, scenario and year', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ status: 'empty', values: [] }));
  await loadResource('ranking', 'heat-stress', selection, fetcher);

  expect(fetcher).toHaveBeenCalledWith(
    '/app/scoreboard/ranking?sector=heat-stress&scenario=CurrentPolicies&year=2050',
    { signal: expect.any(AbortSignal) }
  );
  expect(rankingResourceKey('heat-stress', selection)).toBe('ranking?sector=heat-stress&scenario=CurrentPolicies&year=2050');
});

test('caches ready ranking responses but does not cache unavailable responses', async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ status: 'unavailable', values: [], metadata: null }))
    .mockResolvedValueOnce(Response.json({ status: 'ready', values: [{ region: 'Spain', value: 40 }], metadata: null }));
  const scoped = { ...selection, year: option('2099') };

  await expect(loadResource('ranking', 'heat-stress', scoped, fetcher)).resolves.toMatchObject({ status: 'unavailable' });
  await expect(loadResource('ranking', 'heat-stress', scoped, fetcher)).resolves.toMatchObject({ status: 'ready' });
  await expect(loadResource('ranking', 'heat-stress', scoped, fetcher)).resolves.toMatchObject({ status: 'ready' });
  expect(fetcher).toHaveBeenCalledTimes(2);
});
