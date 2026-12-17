// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { stringify } from 'qs';
import { api } from '../../../../../api/index';
import * as platform from '../../../../../api/platform';
import { __resetBinAnchorCache } from '../../../../../api/scoreboard/bins';
import { MAP_EMBED_QUERY_OPTIONS, MAP_EMBED_UID } from '$lib/maps/map-embed.js';
import { safeCaseStudyEmbedUrl } from '$lib/catalog/case-study-embed-url.js';
import { load } from './+page.server.js';

// Europe drawn by country: one ixmp4 read across the scoreboard countries, no
// boundary files, so the test reaches the real API route end to end.
const definition = { name: 'People at risk', unit: 'people', variable: 'Population|Exposure', type: 'choropleth', europeLevel: 'NUTS0', level: 'NUTS2' };
const selections = { scenario: 'CurrentPolicies', region: 'all', year: '2050' };

function requestFetch(input, init) {
  const url = new URL(input, 'https://example.test');
  return api.request(`${url.pathname}${url.search}`, init, { DB: {}, IXMP4_USERNAME: 'test', IXMP4_PASSWORD: 'test' });
}
const embedUrl = (query = {}) => new URL(`https://example.test/embed/${MAP_EMBED_UID}?${stringify({ map: definition, ...selections, ...query }, MAP_EMBED_QUERY_OPTIONS)}`);

beforeEach(() => __resetBinAnchorCache());
afterEach(() => vi.restoreAllMocks());

function source() {
  const tabulate = vi.fn(async (query) => ({
    columns: ['variable', 'scenario', 'region', 'model', 'unit', '2050'],
    values: [
      [query.variable.name, query.scenario.name, 'Austria', 'Model', 'people', 120],
      [query.variable.name, query.scenario.name, 'Belgium', 'Model', 'people', 0],
    ],
  }));
  vi.spyOn(platform, 'createPlatform').mockResolvedValue({ iamc: { tabulate } });
  return tabulate;
}

test('loads a map from the definition in its URL, without a saved topic', async () => {
  const tabulate = source();
  const data = await load({ fetch: vi.fn(requestFetch), params: { embed: MAP_EMBED_UID }, url: embedUrl() });

  expect(data.map.definition).toEqual(definition);
  expect(data.map.result).toMatchObject({ status: 'ready', metadata: { unit: 'people' } });
  expect(data.map.result.values).toEqual(expect.arrayContaining([expect.objectContaining({ value: 120 }), expect.objectContaining({ value: 0 })]));
  expect(data.map.selection.region).toEqual({ uid: 'all', label: 'Europe' });
  expect(data.map.selection.year).toEqual({ uid: '2050', label: '2050' });
  expect(data.map.topic.map.indicators).toEqual([definition]);
  expect(tabulate).toHaveBeenCalledWith(expect.objectContaining({ variable: { name: 'Population|Exposure' }, scenario: { name: 'CurrentPolicies' } }));
});

test('reports an incomplete link without loading anything', async () => {
  const fetch = vi.fn(requestFetch);
  const url = new URL(`https://example.test/embed/${MAP_EMBED_UID}?${stringify({ map: definition, scenario: 'CurrentPolicies', year: '2050' }, MAP_EMBED_QUERY_OPTIONS)}`);
  expect(await load({ fetch, params: { embed: MAP_EMBED_UID }, url })).toEqual({ map: undefined });
  expect(fetch).not.toHaveBeenCalled();
});

test.each([
  ['a choropleth without a variable', { ...definition, variable: '' }],
  ['an unknown map type', { ...definition, type: 'heatmap' }],
  ['a level the scoreboard does not draw', { ...definition, level: 'NUTS9' }],
  ['a non-string unit', { ...definition, unit: { nested: 'people' } }],
  ['a non-string model', { ...definition, model: { nested: 'Model' } }],
])('rejects %s as a bad request', async (_, map) => {
  const fetch = vi.fn(requestFetch);
  await expect(load({ fetch, params: { embed: MAP_EMBED_UID }, url: embedUrl({ map }) })).rejects.toMatchObject({ status: 400 });
  expect(fetch).not.toHaveBeenCalled();
});

test('rejects an unknown region as a bad request before fetching', async () => {
  const fetch = vi.fn(requestFetch);
  await expect(load({ fetch, params: { embed: MAP_EMBED_UID }, url: embedUrl({ region: 'Atlantis' }) })).rejects.toMatchObject({ status: 400 });
  expect(fetch).not.toHaveBeenCalled();
});

test('is accepted by a case study live chart block, inline', () => {
  const path = safeCaseStudyEmbedUrl(embedUrl().href);
  expect(path.startsWith('/embed/map?')).toBe(true);
  expect(new URL(path, 'https://provide.example').searchParams.get('inline')).toBe('true');
});

test('skips 1.5C and STS3 anchor queries on socioeconomic embeds with or without sector param', async () => {
  const socioDef = {
    name: 'Old age dependency ratio',
    variable: 'Population|Old Age Dependency [Ratio]',
    type: 'choropleth',
    europeLevel: 'NUTS0',
    level: 'NUTS2',
  };
  for (const extra of [{ sector: 'socioeconomic' }, {}]) {
    const tabulate = source();
    const data = await load({
      fetch: vi.fn(requestFetch),
      params: { embed: MAP_EMBED_UID },
      url: embedUrl({ map: socioDef, scenario: 'SSP2', ...extra }),
    });
    expect(data.map.result.status).toBe('ready');
    expect(data.map.result.binBounds).toEqual({ min: 0, max: 1.5 });
    expect(tabulate).toHaveBeenCalledTimes(1);
  }
});
