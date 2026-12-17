import { beforeEach, expect, test, vi } from 'vitest';
import { loadFromStrapi, loadScoreboardChart, loadScoreboardDefinition, loadScoreboardMap, loadScoreboardRanking } from '$utils/apis.js';
import { GET as getChart } from '$routes/app/scoreboard/charts/[chartId]/+server.js';
import { loadChart, loadMap, loadRanking, selectionsFromUrl } from './controller.server.js';
import { getTestScoreboard as getScoreboard } from '../../../../../test/fixtures/scoreboard.js';

vi.mock('$utils/apis.js', () => ({ loadScoreboardChart: vi.fn(), loadScoreboardDefinition: vi.fn(), loadScoreboardMap: vi.fn(), loadScoreboardRanking: vi.fn(), loadFromStrapi: vi.fn() }));

beforeEach(() => vi.resetAllMocks());

const scoreboard = getScoreboard('testing', 'Mean Air Temperature');
const selections = { indicator: 'Mean Air Temperature', scenario: 'CurrentPolicies', region: 'Austria', year: '2050' };

test('loads the selected indicator map', async () => {
  const ready = { definition: scoreboard.indicator, status: 'ready', values: [] };
  loadScoreboardMap.mockResolvedValue(ready);

  await expect(loadMap({ scoreboard, selections, fetch: vi.fn() })).resolves.toBe(ready);
  expect(loadScoreboardMap).toHaveBeenCalledWith(expect.any(Function), { sector: 'testing', ...selections }, expect.any(Object));
});

test('keeps chart and map failures inside their own result', async () => {
  loadScoreboardChart.mockRejectedValue(new Error('private chart details'));
  loadScoreboardMap.mockRejectedValue(new Error('private map details'));

  await expect(loadChart({ scoreboard, chartId: scoreboard.charts[0].chartId, selections, fetch: vi.fn() })).resolves.toMatchObject({
    definition: scoreboard.charts[0],
    status: 'error',
    data: [],
    error: 'Chart data could not be loaded.',
  });
  await expect(loadMap({ scoreboard, selections, fetch: vi.fn() })).resolves.toMatchObject({
    definition: scoreboard.indicator,
    status: 'error',
    values: [],
    error: 'Map data could not be loaded.',
  });
});

test('does not load an unknown chart', async () => {
  await expect(loadChart({ scoreboard, chartId: 'unknown', selections, fetch: vi.fn() })).resolves.toBeUndefined();
  expect(loadScoreboardChart).not.toHaveBeenCalled();
});

test('requests only the linked case study and keeps the chart if the CMS fails', async () => {
  const definition = { ...scoreboard.charts[0], caseStudyId: 'lisbon-document' };
  const chart = { definition, status: 'ready', data: [] };
  loadScoreboardChart.mockResolvedValue(chart);
  loadFromStrapi.mockRejectedValue(new Error('CMS unavailable'));

  const result = await loadChart({ scoreboard: { ...scoreboard, charts: [definition] }, chartId: definition.chartId, selections, fetch: vi.fn() });

  expect(result).toEqual(chart);
  expect(loadFromStrapi).toHaveBeenCalledWith('case-study-dynamics', expect.any(Function), expect.any(String), 'filters[documentId][$eq]=lisbon-document', expect.any(Object));
});

test('attaches the linked case study by its document identity', async () => {
  const definition = { ...scoreboard.charts[0], caseStudyId: 'lisbon-document' };
  loadScoreboardChart.mockResolvedValue({ definition, status: 'ready', data: [] });
  loadFromStrapi.mockResolvedValue([{ id: 91, documentId: 'lisbon-document', Slug: 'lisbon', Title: 'Lisbon', CoverImage: { url: '/uploads/lisbon.png' } }]);
  const result = await loadChart({ scoreboard: { ...scoreboard, charts: [definition] }, chartId: definition.chartId, selections, fetch: vi.fn() });
  expect(result.caseStudy).toMatchObject({ slug: 'lisbon', title: 'Lisbon', image: { url: '/uploads/lisbon.png' } });
});

test('reads the map indicator with the shared chart choices', () => {
  const url = new URL(
    'https://example.test/app/scoreboard/map?indicator=Mean%20Air%20Temperature&scenario=CurrentPolicies&region=Austria&year=2050'
  );

  expect(selectionsFromUrl(url)).toEqual(selections);
});

test('returns an unavailable map for a charts-only sector without an upstream request', async () => {
  const chartsOnly = { ...scoreboard, indicator: undefined };

  await expect(loadMap({ scoreboard: chartsOnly, selections, fetch: vi.fn() })).resolves.toEqual({ status: 'unavailable', values: [], metadata: null });
  expect(loadScoreboardMap).not.toHaveBeenCalled();
});

test('uses the configured map indicator when the request omits it', async () => {
  const configured = { sector: { uid: 'example' }, indicator: { name: 'Population' } };
  const fetch = vi.fn();
  const choices = { scenario: 'Scenario B', region: 'Austria', year: '2050' };
  loadScoreboardMap.mockResolvedValue({ status: 'ready', values: [{ region: 'AT11', value: 12 }] });

  await expect(loadMap({ scoreboard: configured, selections: choices, fetch })).resolves.toMatchObject({ status: 'ready' });
  expect(loadScoreboardMap).toHaveBeenCalledWith(fetch, {
    sector: 'example', indicator: 'Population', ...choices,
  }, expect.any(Object));
});

test.each([
  ['CMS failure', () => loadFromStrapi.mockRejectedValue(new Error('CMS unavailable')), 'no-store'],
  ['successful empty lookup', () => loadFromStrapi.mockResolvedValue([]), null],
])('chart cache policy after a %s', async (_label, configureCMS, cacheControl) => {
  const definition = { ...scoreboard.charts[0], caseStudyId: 'lisbon-document' };
  const chart = { definition, status: 'ready', data: [] };
  loadScoreboardDefinition.mockResolvedValue({ ...scoreboard, charts: [definition] });
  loadScoreboardChart.mockResolvedValue(chart);
  configureCMS();
  const url = new URL('https://example.test/app/scoreboard/charts/test?sector=testing&scenario=1.5C&region=Austria&year=2050');

  const response = await getChart({ fetch: vi.fn(), url, params: { chartId: definition.chartId } });

  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe(cacheControl);
  expect(response.headers.get('x-content-incomplete')).toBe(cacheControl ? 'true' : null);
  await expect(response.json()).resolves.toEqual(chart);
});

test('loads the ranking data and isolates upstream ranking failures', async () => {
  const ready = { definition: scoreboard.map.ranking, status: 'ready', values: [{ region: 'Spain', value: 22 }] };
  loadScoreboardRanking.mockResolvedValueOnce(ready);

  await expect(loadRanking({ scoreboard, selections, fetch: vi.fn() })).resolves.toBe(ready);
  expect(loadScoreboardRanking).toHaveBeenCalledWith(
    expect.any(Function),
    { sector: 'testing', scenario: 'CurrentPolicies', year: '2050' },
    expect.any(Object)
  );

  loadScoreboardRanking.mockRejectedValueOnce(new Error('private ranking details'));
  await expect(loadRanking({ scoreboard, selections, fetch: vi.fn() })).resolves.toMatchObject({
    definition: scoreboard.map.ranking,
    status: 'error',
    values: [],
    error: 'Ranking data could not be loaded.',
  });
});

test('returns unavailable when a sector omits map.ranking without calling the API', async () => {
  const { ranking: _omitted, ...mapWithoutRanking } = scoreboard.map;
  await expect(loadRanking({ scoreboard: { ...scoreboard, map: mapWithoutRanking }, selections, fetch: vi.fn() })).resolves.toEqual({
    status: 'unavailable',
    values: [],
    metadata: null,
  });
  expect(loadScoreboardRanking).not.toHaveBeenCalled();
});
