import { beforeEach, expect, test, vi } from 'vitest';
import { loadChart, loadMap } from '$routes/(default)/impacts/eu-scoreboard/controller.server.js';
import { GET as getMap } from './map/+server.js';
import { GET as getChart } from './charts/[chartId]/+server.js';
import { getTestScoreboard as getScoreboard } from '../../../../test/fixtures/scoreboard.js';

vi.mock('$routes/(default)/impacts/eu-scoreboard/controller.server.js', async (source) => {
  const actual = await source();
  return { ...actual, loadMap: vi.fn(), loadChart: vi.fn() };
});

beforeEach(() => vi.resetAllMocks());

test('uses the URL indicator for the same-origin map request', async () => {
  loadMap.mockResolvedValue({ status: 'ready', values: [] });
  const url = new URL(
    'https://example.test/app/scoreboard/map?sector=testing&indicator=Mean%20Air%20Temperature&scenario=1.5C&region=Austria&year=2050'
  );

  await getMap({ fetch: vi.fn(async () => Response.json(getScoreboard('testing', 'Mean Air Temperature'))), url });

  expect(loadMap).toHaveBeenCalledWith(
    expect.objectContaining({
      scoreboard: expect.objectContaining({ indicator: expect.objectContaining({ name: 'Mean Air Temperature' }) }),
      selections: { indicator: 'Mean Air Temperature', scenario: '1.5C', region: 'Austria', year: '2050' },
    })
  );
});

test('sets cache-control: no-store for raster and non-ready map responses', async () => {
  const rasterBoard = getScoreboard('testing', 'Mean Temperature');
  rasterBoard.indicator = { name: 'Mean Temperature', type: 'raster', indicator: 'Mean Temperature', reference: '1850-1900', time: 'Annual', spatial: 'Area' };
  loadMap.mockResolvedValue({ status: 'ready', grid: null });
  const rasterResponse = await getMap({
    fetch: vi.fn(async () => Response.json(rasterBoard)),
    url: new URL('https://example.test/app/scoreboard/map?sector=testing&indicator=Mean%20Temperature&scenario=1.5C&region=Austria&year=2050'),
  });
  expect(rasterResponse.headers.get('cache-control')).toBe('no-store');

  for (const status of ['empty', 'error']) {
    loadMap.mockResolvedValue({ status, values: [] });
    const response = await getMap({
      fetch: vi.fn(async () => Response.json(getScoreboard('testing', 'Mean Air Temperature'))),
      url: new URL('https://example.test/app/scoreboard/map?sector=testing&indicator=Mean%20Air%20Temperature&scenario=1.5C&region=Austria&year=2050'),
    });
    expect(response.headers.get('cache-control')).toBe('no-store');
  }
});

test('loads a same-origin chart without an indicator parameter', async () => {
  loadChart.mockResolvedValue({ status: 'ready', data: [] });
  const url = new URL('https://example.test/app/scoreboard/charts/test?sector=testing&scenario=1.5C&region=Austria&year=2050');

  const response = await getChart({ fetch: vi.fn(async () => Response.json(getScoreboard('testing'))), url, params: { chartId: 'test' } });

  expect(response.status).toBe(200);
  expect(loadChart).toHaveBeenCalledWith(
    expect.objectContaining({ selections: { indicator: undefined, scenario: '1.5C', region: 'Austria', year: '2050' } })
  );
});
