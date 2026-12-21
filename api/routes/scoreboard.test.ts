import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { writeArrayBuffer } from 'geotiff';
import * as platformModule from '../platform';
import { getScoreboard } from '../scoreboard/controller.js';
import * as controller from '../scoreboard/controller.js';
import * as topics from '../scoreboard/topics.js';
import { __resetBinAnchorCache } from '../scoreboard/bins';
import { scoreboardTopicsDirectory } from '../../test/fixtures/scoreboard.js';
import { graphParamsFor } from '../../src/lib/charts/chart-embed.js';

const readTopics = topics.readTopics;
const tabulate = vi.fn();
let createPlatform;

const env = {
  IXMP4_USERNAME: 'user', IXMP4_PASSWORD: 'secret', DB: {} as never,
  SCSE_SPATIAL_URL: 'https://spatial.test', SCSE_SPATIAL_PLATFORM: 'sparccle', SCSE_SPATIAL_HIERARCHY_ID: '3',
  SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID: '2',
};
const variable = 'Maximum Air Temperature|Absolute Values (No Change)|Annual|Area|50th Percentile';
const meanVariable = 'Mean Air Temperature|Absolute Values (No Change)|Annual|Area|50th Percentile';
const highHeatRiskVariable = 'High Heat Risk|Absolute Values (No Change)|Annual|Area|50th Percentile';
const mapPath = (overrides: Record<string, string> = {}) => {
  const values = { sector: 'testing', indicator: 'Maximum Air Temperature', scenario: 'CurrentPolicies', region: 'Austria', year: '2050', ...overrides };
  return `/api/scoreboard/map?${new URLSearchParams(values)}`;
};
const rasterMapPath = (overrides: Record<string, string> = {}) => {
  const values = { sector: 'heat-stress', indicator: 'Mean Temperature', scenario: 'CurrentPolicies', region: 'Germany', year: '2030', ...overrides };
  return `/api/scoreboard/map?${new URLSearchParams(values)}`;
};
const chartPath = (chartId: string, region = 'Austria', scenario = 'CurrentPolicies', year = 2050) =>
  `/api/scoreboard/charts/${chartId}?sector=testing&scenario=${scenario}&region=${region}&year=${year}`;
const frame = (rows: unknown[][]) => ({ columns: ['variable', 'scenario', 'region', 'model', 'unit', '2040', '2050', '2100'], values: rows });
const recorded2050 = {
  [meanVariable]: { unit: '°C', Austria: 8.786127090454102, Germany: 10.9244384765625, France: 14.90442848205566 },
  [variable]: { unit: '°C', Austria: 12.93789386749268, Germany: 15.02653026580811, France: 19.48232650756836 },
  [highHeatRiskVariable]: { unit: 'days/yr', Austria: 4.434183597564697, Germany: 4.537012100219727, France: 57.37626266479492 },
};

function recordedFrame(query) {
  const source = recorded2050[query.variable.name];
  const exactReference = (!query.unit || query.unit.name === source?.unit);
  const requestedRecordedYear = query.stepYear === undefined || query.stepYear === 2050;
  if (!source || !exactReference || !requestedRecordedYear || query.scenario?.name !== 'CurrentPolicies') return frame([]);
  const rows = query.region.name_in.flatMap((region) => {
    const value = source[region];
    return value === undefined ? [] : [[query.variable.name, 'CurrentPolicies', region, 'RIME-X v1.0.0', source.unit, null, value, null]];
  });
  return frame(rows);
}
beforeEach(() => {
  vi.clearAllMocks();
  __resetBinAnchorCache();
  vi.spyOn(topics, 'readTopics').mockImplementation(() => readTopics(scoreboardTopicsDirectory));
  createPlatform = vi.spyOn(platformModule, 'createPlatform');
  createPlatform.mockResolvedValue({ iamc: { tabulate } });
  tabulate.mockResolvedValue(
    frame([
      [variable, 'CurrentPolicies', 'AT11', 'RIME-X v1.0.0', '°C', 1, 0, 2],
      [variable, 'CurrentPolicies', 'AT12', 'RIME-X v1.0.0', '°C', 1, null, 2],
    ])
  );
});
afterEach(() => vi.restoreAllMocks());

const request = async (path: string) => (await import('../index')).api.request(path, {}, env);

function configureRaster() {
  const indicator = {
    name: 'Mean Temperature', type: 'raster', indicator: 'mean-temperature',
    reference: '1850-1900-pre-industrial', time: 'annual', spatial: 'area', unit: '°C',
  };
  vi.spyOn(controller, 'getScoreboard').mockReturnValue({
    ...getScoreboard('heat-stress'),
    indicator,
    map: { indicators: [indicator], scenarios: [{ id: 'CurrentPolicies', rasterName: 'current-policies' }], years: [2030] },
  } as never);
  return indicator;
}

// Fakes both scse-spatial hops. The lookup names the file after the requested
// scenario and year, so the download can answer for the same layer.
const rasterFetcher = (tiffFor: (layer: string) => ArrayBuffer | null) => async (input: RequestInfo | URL, init?: RequestInit) => {
  if (init?.method === 'PATCH') {
    const { parameters } = JSON.parse(String(init.body));
    const layer = `${parameters.scenario}_${parameters.year}`;
    return Response.json({ results: tiffFor(layer) ? [{ geotiff_path: `sparccle/${layer}.tif` }] : [] });
  }
  const layer = new URL(String(input)).pathname.split('/').pop()!.replace('.tif', '');
  return new Response(tiffFor(layer), { headers: { 'content-type': 'image/tiff' } });
};
const only2030 = (tiff: ArrayBuffer) => (layer: string) => (layer.endsWith('_2030') ? tiff : null);

describe('scoreboard requests', () => {
  test('serves topic choices and definitions without querying ixmp4', async () => {
    const response = await request('/api/scoreboard/definition?sector=testing&indicator=Mean%20Air%20Temperature');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({
      sector: { uid: 'testing', label: 'Testing' },
      indicator: { name: 'Mean Air Temperature' },
      sectors: expect.arrayContaining([
        expect.objectContaining({
          uid: 'heat-stress',
          label: 'Heat stress',
          defaultIndicator: 'High Heat Risk',
          indicators: [
            expect.objectContaining({ name: 'High Heat Risk', variable: 'High Heat Risk|Absolute Values (No Change)|Annual|Area|50th Percentile' }),
          ],
        }),
      ]),
      charts: expect.arrayContaining([expect.objectContaining({ chartId: 'mean-air-temperature' })]),
    });
    expect(createPlatform).not.toHaveBeenCalled();
  });

  test('loads a configured map variable for the selected scenario, region and year', async () => {
    const indicator = { name: 'People at risk', variable: 'Population|Exposure', type: 'choropleth', europeLevel: 'NUTS0', level: 'NUTS2' };
    const configured = getScoreboard('testing');
    vi.spyOn(controller, 'getScoreboard').mockReturnValue({
      ...configured,
      indicator,
      map: { indicators: [indicator], scenarios: [{ id: 'SSP2' }], years: [2050] },
    });
    tabulate.mockResolvedValue(frame([
      [indicator.variable, 'SSP2', 'AT11', 'Population model', 'percent', null, 12, null],
    ]));

    const response = await request(mapPath({ indicator: indicator.name, scenario: 'SSP2' }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 'ready',
      values: [{ region: 'AT11', value: 12 }],
      metadata: { variable: indicator.variable, model: 'Population model', unit: 'percent' },
    });
    expect(tabulate).toHaveBeenCalledWith(expect.objectContaining({
      variable: { name: indicator.variable },
      scenario: { name: 'SSP2' },
      region: { name_in: ['AT12', 'AT13', 'AT21', 'AT22', 'AT31', 'AT32', 'AT33', 'AT34', 'AT11'] },
      stepYear: 2050,
    }));
  });

  test('does not expose the removed options endpoint', async () => {
    expect((await request('/api/scoreboard/options?sector=testing')).status).toBe(404);
    expect(createPlatform).not.toHaveBeenCalled();
  });

  test('validates every configured map choice before reading a source', async () => {
    for (const path of [
      mapPath({ indicator: 'Missing' }),
      mapPath({ scenario: 'Missing' }),
      mapPath({ region: 'Canada' }),
      mapPath({ region: 'Albania' }),
      mapPath({ region: 'Turkey' }),
      mapPath({ region: 'Ukraine' }),
      mapPath({ year: '2041' }),
      mapPath({ sector: 'missing' }),
      '/api/scoreboard/map?sector=testing',
    ]) {
      expect((await request(path)).status).toBe(400);
    }
    expect(createPlatform).not.toHaveBeenCalled();
  });

  test('queries configured NUTS regions and returns source metadata, zero and missing values', async () => {
    const response = await request(mapPath());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      definition: { name: 'Maximum Air Temperature', variable, type: 'choropleth', europeLevel: 'NUTS2', level: 'NUTS2' },
      status: 'ready',
      values: [{ region: 'AT11', value: 0 }],
      metadata: { variable, model: 'RIME-X v1.0.0', unit: '°C' },
    });
    expect(tabulate).toHaveBeenCalledWith({
      variable: { name: variable },
      run: { defaultOnly: true },
      scenario: { name: 'CurrentPolicies' },
      region: { name_in: ['AT12', 'AT13', 'AT21', 'AT22', 'AT31', 'AT32', 'AT33', 'AT34', 'AT11'] },
      stepYear: 2050,
      wide: true,
    });
  });

  test('uses the configured source variable when its display name is unrelated', async () => {
    const indicator = { name: 'Population overview', variable: 'Population', type: 'choropleth', europeLevel: 'NUTS0', level: 'NUTS2' };
    const scoreboard = getScoreboard('testing');
    const indicators = scoreboard.map.indicators;
    indicators.push(indicator);
    vi.spyOn(controller, 'getScoreboard').mockReturnValue({ ...scoreboard, indicator });
    tabulate.mockImplementation((query) => {
      if (query.variable.name !== 'Population') return frame([]);
      return frame([['Population', 'CurrentPolicies', 'AT11', 'Population model', 'million', null, 12, null]]);
    });

    try {
      const response = await request(mapPath({ indicator: indicator.name }));

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        definition: indicator,
        status: 'ready',
        values: [{ region: 'AT11', value: 12 }],
        metadata: { variable: 'Population', model: 'Population model', unit: 'million' },
      });
      expect(tabulate).toHaveBeenCalledWith(expect.objectContaining({ variable: { name: 'Population' } }));
    } finally {
      indicators.pop();
    }
  });

  test('rejects a blank configured source variable before querying the source', async () => {
    const indicator = { name: 'Broken map', variable: '   ', type: 'choropleth', europeLevel: 'NUTS0', level: 'NUTS2' };
    const scoreboard = getScoreboard('testing');
    const indicators = scoreboard.map.indicators;
    indicators.push(indicator);
    vi.spyOn(controller, 'getScoreboard').mockReturnValue({ ...scoreboard, indicator });

    try {
      const response = await request(mapPath({ indicator: indicator.name }));

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'Invalid scoreboard map configuration' });
      expect(createPlatform).not.toHaveBeenCalled();
      expect(tabulate).not.toHaveBeenCalled();
    } finally {
      indicators.pop();
    }
  });

  test('returns an empty map when the configured query has no rows', async () => {
    tabulate.mockResolvedValue(frame([]));

    expect(await (await request(mapPath())).json()).toEqual({
      definition: { name: 'Maximum Air Temperature', variable, type: 'choropleth', europeLevel: 'NUTS2', level: 'NUTS2' },
      status: 'empty',
      values: [],
      metadata: null,
    });
  });

  test('loads a configured scse-spatial raster for the selected country and IAMC scenario', async () => {
    const indicator = configureRaster();
    const tiff = writeArrayBuffer(new Float32Array([3, -9999, 1, 2]), {
      width: 2, height: 2, ModelPixelScale: [2, 2, 0], ModelTiepoint: [0, 0, 0, 10, 24, 0],
      GeographicTypeGeoKey: 4326, GTModelTypeGeoKey: 2, GTRasterTypeGeoKey: 1, GDAL_NODATA: '-9999',
    });
    const fetcher = vi.fn(rasterFetcher(only2030(tiff)));
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetcher as typeof fetch;

    try {
      const response = await request(rasterMapPath());

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toEqual({
        definition: indicator,
        status: 'ready',
        grid: { coordinatesOrigin: [11, 21], resolution: 2, data: [[1, 3], [2, null]] },
        metadata: { unit: '°C' },
      });
      expect(String(fetcher.mock.calls[0][0])).toBe('https://spatial.test/v1/sparccle/rasters?limit=2');
      expect(JSON.parse(String((fetcher.mock.calls[0][1] as RequestInit).body))).toEqual({
        hierarchy_id: 2,
        parameters: {
          indicator: 'mean-temperature',
          scenario: 'current-policies',
          country: 'germany',
          year: 2030,
        },
      });
      expect(fetcher.mock.calls.map(([input]) => String(input))).toContain('https://spatial.test/data/sparccle/current-policies_2030.tif');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('returns an empty raster map with cache-control: no-store when scse-spatial has no matching layer', async () => {
    configureRaster();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => Response.json({ results: [] })) as typeof fetch;

    try {
      const response = await request(rasterMapPath());
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toMatchObject({ status: 'empty', values: [], grid: null, metadata: { unit: '°C' } });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('returns 503 with cache-control: no-store when scse-spatial config is missing for a raster map', async () => {
    configureRaster();
    const { api } = await import('../index');
    for (const missing of ['SCSE_SPATIAL_URL', 'SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID']) {
      const response = await api.request(rasterMapPath(), {}, { ...env, [missing]: undefined });
      expect(response.status).toBe(503);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect((await response.json()).error).toContain(missing);
    }
  });

  test('normalizes Float32 GDAL_NODATA fill values such as 1e20 to null in scoreboard rasters', async () => {
    configureRaster();
    const tiff = writeArrayBuffer(new Float32Array([3, 1e20, 1, 2]), {
      width: 2, height: 2, ModelPixelScale: [2, 2, 0], ModelTiepoint: [0, 0, 0, 10, 24, 0],
      GeographicTypeGeoKey: 4326, GTModelTypeGeoKey: 2, GTRasterTypeGeoKey: 1, GDAL_NODATA: '1e20',
    });
    const originalFetch = globalThis.fetch;
    globalThis.fetch = rasterFetcher(only2030(tiff)) as typeof fetch;

    try {
      const response = await request(rasterMapPath());
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        status: 'ready',
        grid: { data: [[1, 3], [2, null]] },
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('returns 504 on scse-spatial timeout and logs structured upstream details for raster errors', async () => {
    configureRaster();
    const impactGeo = await import('../views/impact-geo');
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchSpy = vi.spyOn(impactGeo, 'fetchScoreboardRaster');

    try {
      fetchSpy.mockRejectedValue(new impactGeo.ImpactGeoUpstreamError('Timed out', {
        code: 'MAP_TIMEOUT',
        timeoutMs: 30000,
        operation: 'LookupRaster',
      }));
      const timeoutResponse = await request(rasterMapPath());
      expect(timeoutResponse.status).toBe(504);
      expect(timeoutResponse.headers.get('cache-control')).toBe('no-store');
      expect(await timeoutResponse.json()).toEqual({ error: 'Map data unavailable' });
      expect(errorLog).toHaveBeenCalledWith('Map data unavailable', expect.objectContaining({
        code: 'MAP_TIMEOUT',
        operation: 'LookupRaster',
        reasonName: 'ImpactGeoUpstreamError',
      }));

      errorLog.mockClear();
      fetchSpy.mockRejectedValue(new impactGeo.ImpactGeoUpstreamError('Asset missing', {
        code: 'MAP_ASSET_NOT_FOUND',
        upstreamStatus: 404,
        operation: 'FetchGeoTiff',
      }));
      const upstreamResponse = await request(rasterMapPath());
      expect(upstreamResponse.status).toBe(502);
      expect(upstreamResponse.headers.get('cache-control')).toBe('no-store');
      expect(errorLog).toHaveBeenCalledWith('Map data unavailable', expect.objectContaining({
        code: 'MAP_ASSET_NOT_FOUND',
        operation: 'FetchGeoTiff',
        upstreamStatus: 404,
      }));
    } finally {
      fetchSpy.mockRestore();
      errorLog.mockRestore();
    }
  });

  test('accepts a country when its boundary source has no regional features', async () => {
    const configured = getScoreboard('testing');
    const indicator = { ...configured.indicator, level: 'NUTS3' };
    vi.spyOn(controller, 'getScoreboard').mockReturnValue({
      ...configured,
      indicator,
      map: { ...configured.map, indicators: [indicator] },
    } as never);

    const response = await request(mapPath({ region: 'Bosnia and Herzegovina' }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'empty', values: [] });
    expect(createPlatform).not.toHaveBeenCalled();
  });

  test('rejects duplicate values for one regional ID', async () => {
    tabulate.mockResolvedValue(
      frame([
        [variable, 'CurrentPolicies', 'AT11', 'RIME-X v1.0.0', '°C', 1, 2, 3],
        [variable, 'CurrentPolicies', 'AT11', 'RIME-X v1.0.0', '°C', 1, 4, 5],
      ])
    );

    const response = await request(mapPath());
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'Map data unavailable' });
  });

  test('loads the three climate examples for one current filter selection', async () => {
    tabulate.mockImplementation(recordedFrame);

    const line = await (await request(chartPath('mean-air-temperature'))).json();
    const bar = await (await request(chartPath('high-heat-risk-by-country'))).json();
    const bubble = await (await request(chartPath('temperature-and-heat-risk'))).json();

    expect(line).toMatchObject({ definition: { chartType: 'line' }, status: 'ready' });
    expect(line.data[0].line).toContainEqual({ year: 2050, value: recorded2050[meanVariable].Austria });
    expect(bar).toMatchObject({ definition: { chartType: 'stacked_bar' }, status: 'ready' });
    expect(bar.data).toHaveLength(3);
    expect(bar.data[0].series).toEqual([{ segment: recorded2050[highHeatRiskVariable].Austria }]);
    expect(bubble).toMatchObject({ definition: { chartType: 'bubble' }, status: 'ready' });
    expect(bubble.data).toHaveLength(3);
  });

  test.each([
    ['high-heat-risk-by-country', 1],
    ['temperature-and-heat-risk', 3],
  ])('keeps %s on its fixed country scope when selection country changes', async (chartId, queryCount) => {
    tabulate.mockImplementation(recordedFrame);

    expect((await request(chartPath(chartId, 'Austria', 'CurrentPolicies', 2050))).status).toBe(200);
    const firstQueries = tabulate.mock.calls.map(([query]) => query);
    expect(firstQueries).toHaveLength(queryCount);
    tabulate.mockClear();
    expect((await request(chartPath(chartId, 'Netherlands', 'CurrentPolicies', 2050))).status).toBe(200);
    const secondQueries = tabulate.mock.calls.map(([query]) => query);

    const expectedRegions = ['Austria', 'Germany', 'France'];
    for (const query of [...firstQueries, ...secondQueries]) {
      expect(query).toMatchObject({ scenario: { name: 'CurrentPolicies' }, region: { name_in: expectedRegions }, stepYear: 2050 });
    }
    expect(firstQueries).toEqual(secondQueries);
  });

  test('chart requests keep their exact configured references', async () => {
    tabulate.mockResolvedValue(frame([[variable, 'CurrentPolicies', 'Austria', 'RIME-X v1.0.0', '°C', 1, 2, 3]]));

    const response = await request('/api/scoreboard/charts/maximum-air-temperature-range?sector=testing&scenario=CurrentPolicies&region=Austria&year=2050');

    expect(response.status).toBe(200);
    expect(tabulate).toHaveBeenCalledTimes(3);
    for (const [query] of tabulate.mock.calls) {
      expect(query).toMatchObject({
        run: { defaultOnly: true },
        scenario: { name: 'CurrentPolicies' },
        region: { name_in: ['Austria'] },
      });
      expect(query).not.toHaveProperty('stepYear');
      expect(query).not.toHaveProperty('model');
    }
  });
});

test('queries country rows when the Europe level is NUTS0', async () => {
  const configured = getScoreboard('testing');
  const indicator = { ...configured.indicator, europeLevel: 'NUTS0' };
  vi.spyOn(controller, 'getScoreboard').mockReturnValue({ ...configured, indicator } as never);
  const response = await request(mapPath({ region: 'all' }));
  expect(response.status).toBe(200);
  const regions = tabulate.mock.calls[0][0].region.name_in;
  expect(regions).toContain('Austria');
  expect(regions).toContain('France');
  expect(regions).not.toContain('Albania');
  expect(regions).not.toContain('Turkey');
  expect(regions).not.toContain('Ukraine');
  expect(regions).not.toContain('AT11');
});

test('totals regions into countries for an indicator published only at NUTS level', async () => {
  const indicator = { name: 'Heat wave fatalities', variable: 'Vulnerability|Fatalities', type: 'choropleth', europeLevel: 'NUTS0', level: 'NUTS2', aggregate: 'sum' };
  vi.spyOn(controller, 'getScoreboard').mockReturnValue({
    ...getScoreboard('testing'),
    indicator,
    map: { indicators: [indicator], scenarios: [{ id: 'CurrentPolicies' }], years: [2050] },
  } as never);
  tabulate.mockResolvedValue(frame([
    [indicator.variable, 'CurrentPolicies', 'AT11', 'Model', 'people', null, 3, null],
    [indicator.variable, 'CurrentPolicies', 'AT12', 'Model', 'people', null, 4, null],
    [indicator.variable, 'CurrentPolicies', 'FR10', 'Model', 'people', null, 10, null],
  ]));

  const response = await request(mapPath({ region: 'all', indicator: indicator.name }));
  expect(response.status).toBe(200);
  // Queried at NUTS level, returned as countries.
  expect(tabulate.mock.calls[0][0].region.name_in).toContain('AT11');
  const { values } = await response.json();
  expect(values).toContainEqual({ region: 'Austria', value: 7 });
  expect(values).toContainEqual({ region: 'France', value: 10 });
});

describe('scoreboard map bin bounds', () => {
  test('computes scenario-anchored binBounds from 1.5C (2020) min and STS3 (2100) max', async () => {
    tabulate.mockImplementation(async (query) => {
      if (query.scenario.name === '1.5C' && query.stepYear === 2020) {
        return {
          columns: ['variable', 'scenario', 'region', 'model', 'unit', '2020'],
          values: [
            [variable, '1.5C', 'AT11', 'RIME-X v1.0.0', '°C', 2],
            [variable, '1.5C', 'AT12', 'RIME-X v1.0.0', '°C', 5],
          ],
        };
      }
      if (query.scenario.name === 'STS3' && query.stepYear === 2100) {
        return frame([
          [variable, 'STS3', 'AT11', 'RIME-X v1.0.0', '°C', null, null, 28],
          [variable, 'STS3', 'AT12', 'RIME-X v1.0.0', '°C', null, null, 35],
        ]);
      }
      return frame([
        [variable, 'CurrentPolicies', 'AT11', 'RIME-X v1.0.0', '°C', null, 12, null],
        [variable, 'CurrentPolicies', 'AT12', 'RIME-X v1.0.0', '°C', null, 18, null],
      ]);
    });

    const response = await request(mapPath({ scenario: 'CurrentPolicies', year: '2050' }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 'ready',
      values: [{ region: 'AT11', value: 12 }, { region: 'AT12', value: 18 }],
      binBounds: { min: 2, max: 35 },
    });
    expect(tabulate).toHaveBeenCalledTimes(3);
  });

  test('reuses the current query when the selection matches the min or max anchor', async () => {
    const frame2020 = { columns: ['variable', 'scenario', 'region', 'model', 'unit', '2020', '2050', '2100'], values: [[variable, '1.5C', 'AT11', 'RIME-X v1.0.0', '°C', 3, null, null]] };
    tabulate.mockImplementation(async (query) => {
      if (query.scenario.name === '1.5C' && query.stepYear === 2020) return frame2020;
      return frame([[variable, 'STS3', 'AT11', 'RIME-X v1.0.0', '°C', null, null, 40]]);
    });

    const minResponse = await request(mapPath({ scenario: '1.5C', year: '2020' }));
    expect(minResponse.status).toBe(200);
    expect(await minResponse.json()).toMatchObject({
      status: 'ready',
      binBounds: { min: 3, max: 40 },
    });
    expect(tabulate).toHaveBeenCalledTimes(2);

    __resetBinAnchorCache();
    tabulate.mockClear();
    const configured = getScoreboard('testing');
    vi.spyOn(controller, 'getScoreboard').mockReturnValue({
      ...configured,
      map: {
        ...configured.map,
        scenarios: [...configured.map.scenarios, { id: 'STS3' }],
      },
    } as never);
    const maxResponse = await request(mapPath({ scenario: 'STS3', year: '2100' }));
    expect(maxResponse.status).toBe(200);
    expect(await maxResponse.json()).toMatchObject({
      status: 'ready',
      binBounds: { min: 3, max: 40 },
    });
    expect(tabulate).toHaveBeenCalledTimes(2);
  });

  test('reuses cached anchor bounds across consecutive scenario and year requests', async () => {
    const frame2020 = { columns: ['variable', 'scenario', 'region', 'model', 'unit', '2020'], values: [[variable, '1.5C', 'AT11', 'RIME-X v1.0.0', '°C', 2]] };
    tabulate.mockImplementation(async (query) => {
      if (query.scenario.name === '1.5C' && query.stepYear === 2020) return frame2020;
      if (query.scenario.name === 'STS3' && query.stepYear === 2100) {
        return frame([[variable, 'STS3', 'AT11', 'RIME-X v1.0.0', '°C', null, null, 35]]);
      }
      return frame([[variable, 'CurrentPolicies', 'AT11', 'RIME-X v1.0.0', '°C', 10, 15, 22]]);
    });

    const first = await request(mapPath({ scenario: 'CurrentPolicies', year: '2050' }));
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ binBounds: { min: 2, max: 35 } });
    expect(tabulate).toHaveBeenCalledTimes(3);

    tabulate.mockClear();
    const second = await request(mapPath({ scenario: 'CurrentPolicies', year: '2040' }));
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ binBounds: { min: 2, max: 35 } });
    expect(tabulate).toHaveBeenCalledTimes(1);
  });

  test('skips scenario anchor queries for socioeconomic and returns fixed or fallback binBounds', async () => {
    const socioeconomic = {
      uid: 'socioeconomic',
      label: 'Socioeconomic',
      map: {
        defaultIndicator: 'Old age dependency ratio',
        indicators: [
          { name: 'Old age dependency ratio', variable: 'Population|Old Age Dependency [Ratio]', type: 'choropleth', europeLevel: 'NUTS2', level: 'NUTS2' },
          { name: 'Heat wave fatalities', variable: 'Vulnerability|Fatalities|Heat Waves|Return Period|1 Year', type: 'choropleth', europeLevel: 'NUTS2', level: 'NUTS2' },
        ],
        scenarios: [{ id: 'SSP2' }],
        years: [2050],
      },
      charts: [],
    };
    vi.spyOn(controller, 'getScoreboard').mockImplementation((_sector, indicatorName) => ({
      instance: 'sparccle-internal',
      sectors: [{ uid: 'socioeconomic', label: 'Socioeconomic', indicators: socioeconomic.map.indicators, defaultIndicator: 'Old age dependency ratio' }],
      sector: { uid: 'socioeconomic', label: 'Socioeconomic' },
      map: socioeconomic.map,
      charts: socioeconomic.charts,
      indicator: socioeconomic.map.indicators.find(({ name }) => name === indicatorName) ?? socioeconomic.map.indicators[0],
    }) as never);
    const ratioVar = socioeconomic.map.indicators[0].variable;
    tabulate.mockResolvedValue(frame([[ratioVar, 'SSP2', 'AT11', 'SubNatMultiPop', 'ratio', null, 0.45, null]]));

    const response = await request(mapPath({
      sector: 'socioeconomic',
      indicator: socioeconomic.map.indicators[0].name,
      scenario: 'SSP2',
      year: '2050',
    }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.status).toBe('ready');
    expect(body.binBounds).toEqual({ min: 0, max: 1.5 });
    expect(tabulate).toHaveBeenCalledTimes(1);

    tabulate.mockClear();
    const fallbackResponse = await request(mapPath({
      sector: 'socioeconomic',
      indicator: 'Heat wave fatalities',
      scenario: 'SSP2',
      year: '2050',
    }));
    expect(fallbackResponse.status).toBe(200);
    const fallbackBody = await fallbackResponse.json();
    expect(fallbackBody.status).toBe('ready');
    expect(fallbackBody).not.toHaveProperty('binBounds');
    expect(tabulate).toHaveBeenCalledTimes(1);
  });

  test('returns partial binBounds when an anchor query fails or returns empty', async () => {
    const frame2020 = { columns: ['variable', 'scenario', 'region', 'model', 'unit', '2020', '2050', '2100'], values: [[variable, '1.5C', 'AT11', 'RIME-X v1.0.0', '°C', 1.5, null, null]] };
    tabulate.mockImplementation(async (query) => {
      if (query.scenario.name === '1.5C' && query.stepYear === 2020) return frame2020;
      if (query.scenario.name === 'STS3' && query.stepYear === 2100) return Promise.reject(new Error('anchor down'));
      return frame([[variable, 'CurrentPolicies', 'AT11', 'RIME-X v1.0.0', '°C', null, 14, null]]);
    });

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const response = await request(mapPath({ scenario: 'CurrentPolicies', year: '2050' }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 'ready',
      values: [{ region: 'AT11', value: 14 }],
      binBounds: { min: 1.5, max: null },
    });
    expect(warn).toHaveBeenCalledOnce();
  });

  test('computes binBounds over aggregated country totals when aggregate is sum', async () => {
    const indicator = { name: 'Heat wave fatalities', variable: 'Vulnerability|Fatalities', type: 'choropleth', europeLevel: 'NUTS0', level: 'NUTS2', aggregate: 'sum' };
    vi.spyOn(controller, 'getScoreboard').mockReturnValue({
      ...getScoreboard('testing'),
      indicator,
      map: { indicators: [indicator], scenarios: [{ id: 'CurrentPolicies' }, { id: '1.5C' }, { id: 'STS3' }], years: [2020, 2050, 2100] },
    } as never);
    tabulate.mockImplementation(async (query) => {
      if (query.scenario.name === '1.5C' && query.stepYear === 2020) {
        return {
          columns: ['variable', 'scenario', 'region', 'model', 'unit', '2020'],
          values: [
            [indicator.variable, '1.5C', 'AT11', 'Model', 'people', 1],
            [indicator.variable, '1.5C', 'AT12', 'Model', 'people', 2],
            [indicator.variable, '1.5C', 'FR10', 'Model', 'people', 5],
          ],
        };
      }
      if (query.scenario.name === 'STS3' && query.stepYear === 2100) {
        return {
          columns: ['variable', 'scenario', 'region', 'model', 'unit', '2100'],
          values: [
            [indicator.variable, 'STS3', 'AT11', 'Model', 'people', 10],
            [indicator.variable, 'STS3', 'AT12', 'Model', 'people', 15],
            [indicator.variable, 'STS3', 'FR10', 'Model', 'people', 50],
          ],
        };
      }
      return frame([
        [indicator.variable, 'CurrentPolicies', 'AT11', 'Model', 'people', null, 4, null],
        [indicator.variable, 'CurrentPolicies', 'AT12', 'Model', 'people', null, 6, null],
      ]);
    });

    const response = await request(mapPath({ region: 'all', indicator: indicator.name, scenario: 'CurrentPolicies', year: '2050' }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 'ready',
      values: [{ region: 'Austria', value: 10 }],
      binBounds: { min: 3, max: 50 },
    });
  });

  test('discards choropleth anchor bounds when anchor unit differs from primary unit', async () => {
    const frame2020 = { columns: ['variable', 'scenario', 'region', 'model', 'unit', '2020'], values: [[variable, '1.5C', 'AT11', 'RIME-X v1.0.0', 'days/yr', 99]] };
    tabulate.mockImplementation(async (query) => {
      if (query.scenario.name === '1.5C' && query.stepYear === 2020) return frame2020;
      if (query.scenario.name === 'STS3' && query.stepYear === 2100) {
        return frame([[variable, 'STS3', 'AT11', 'RIME-X v1.0.0', '°C', null, null, 35]]);
      }
      return frame([[variable, 'CurrentPolicies', 'AT11', 'RIME-X v1.0.0', '°C', null, 14, null]]);
    });

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const response = await request(mapPath({ scenario: 'CurrentPolicies', year: '2050' }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 'ready',
      binBounds: { min: null, max: 35 },
    });
    expect(warn).toHaveBeenCalledWith(
      'Scoreboard choropleth bin anchor unit mismatch',
      expect.objectContaining({ primaryUnit: '°C', anchorUnit: 'days/yr' })
    );
  });

  test('computes raster binBounds from 1.5C (2020) and STS3 (2100) coverages when available and reuses matching anchors', async () => {
    const indicator = {
      name: 'Mean Temperature', type: 'raster', indicator: 'mean-temperature',
      reference: '1850-1900-pre-industrial', time: 'annual', spatial: 'area', unit: '°C',
    };
    vi.spyOn(controller, 'getScoreboard').mockReturnValue({
      ...getScoreboard('heat-stress'),
      indicator,
      map: {
        indicators: [indicator],
        scenarios: [{ id: 'CurrentPolicies', rasterName: 'current-policies' }, { id: '1.5C' }, { id: 'STS3' }],
        years: [2020, 2030, 2100],
      },
    } as never);
    const makeTiff = (values: number[]) =>
      writeArrayBuffer(new Float32Array(values), {
        width: 2, height: 2, ModelPixelScale: [2, 2, 0], ModelTiepoint: [0, 0, 0, 10, 24, 0],
        GeographicTypeGeoKey: 4326, GTModelTypeGeoKey: 2, GTRasterTypeGeoKey: 1, GDAL_NODATA: '-9999',
      });
    const fetcher = vi.fn(rasterFetcher((layer) => {
      if (layer === '1-5c_2020') return makeTiff([0.5, -9999, 2, 3]);
      if (layer === 'sts3_2100') return makeTiff([10, -9999, 20, 42]);
      return makeTiff([3, -9999, 1, 2]);
    }));
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetcher as typeof fetch;

    try {
      const response = await request(rasterMapPath());
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        status: 'ready',
        binBounds: { min: 0.5, max: 42 },
      });
      // Two hops for the map and for each of the two anchors.
      expect(fetcher).toHaveBeenCalledTimes(6);
      expect(fetcher.mock.calls.map(([input]) => String(input))).toEqual(expect.arrayContaining([
        'https://spatial.test/data/sparccle/current-policies_2030.tif',
        'https://spatial.test/data/sparccle/1-5c_2020.tif',
        'https://spatial.test/data/sparccle/sts3_2100.tif',
      ]));

      __resetBinAnchorCache();
      fetcher.mockClear();
      const reused = await request(rasterMapPath({ scenario: '1.5C', year: '2020' }));
      expect(reused.status).toBe(200);
      expect(await reused.json()).toMatchObject({
        status: 'ready',
        binBounds: { min: 0.5, max: 42 },
      });
      expect(fetcher).toHaveBeenCalledTimes(4);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('does not log warnings when a client aborts a raster anchor fetch', async () => {
    configureRaster();
    const controllerAbort = new AbortController();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const originalFetch = globalThis.fetch;
    const tiff = writeArrayBuffer(new Float32Array([3, -9999, 1, 2]), {
      width: 2, height: 2, ModelPixelScale: [2, 2, 0], ModelTiepoint: [0, 0, 0, 10, 24, 0],
      GeographicTypeGeoKey: 4326, GTModelTypeGeoKey: 2, GTRasterTypeGeoKey: 1, GDAL_NODATA: '-9999',
    });
    const load = rasterFetcher(() => tiff);
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const isAnchorLookup = init?.method === 'PATCH' && JSON.parse(String(init.body)).parameters.year !== 2030;
      if (!isAnchorLookup) return load(input, init);
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        controllerAbort.abort();
      });
    }) as typeof fetch;

    try {
      const { api } = await import('../index');
      await api.request(rasterMapPath(), { signal: controllerAbort.signal }, env);
      expect(warn).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('logs structured upstream details when a raster bin anchor fails', async () => {
    configureRaster();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const originalFetch = globalThis.fetch;
    const tiff = writeArrayBuffer(new Float32Array([3, -9999, 1, 2]), {
      width: 2, height: 2, ModelPixelScale: [2, 2, 0], ModelTiepoint: [0, 0, 0, 10, 24, 0],
      GeographicTypeGeoKey: 4326, GTModelTypeGeoKey: 2, GTRasterTypeGeoKey: 1, GDAL_NODATA: '-9999',
    });
    const load = rasterFetcher(() => tiff);
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'PATCH' && JSON.parse(String(init.body)).parameters.year === 2020) {
        return new Response('Upstream error', { status: 503 });
      }
      return load(input, init);
    }) as typeof fetch;

    try {
      const response = await request(rasterMapPath());
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ status: 'ready', binBounds: { min: null, max: 3 } });
      expect(warn).toHaveBeenCalledWith('Scoreboard raster bin anchor unavailable', expect.objectContaining({
        reasonName: 'ImpactGeoUpstreamError',
        code: 'MAP_HTTP_ERROR',
        operation: 'LookupRaster',
        upstreamStatus: 503,
      }));
    } finally {
      globalThis.fetch = originalFetch;
      warn.mockRestore();
    }
  });

  test('keeps coalesced raster anchor alive for Request B when Request A aborts', async () => {
    const indicator = {
      name: 'Mean Temperature', type: 'raster', indicator: 'mean-temperature',
      reference: '1850-1900-pre-industrial', time: 'annual', spatial: 'area', unit: '°C',
    };
    vi.spyOn(controller, 'getScoreboard').mockReturnValue({
      ...getScoreboard('heat-stress'),
      indicator,
      map: {
        indicators: [indicator],
        scenarios: [{ id: 'CurrentPolicies', rasterName: 'current-policies' }, { id: '2.0C' }, { id: '1.5C' }, { id: 'STS3' }],
        years: [2020, 2030, 2050, 2100],
      },
    } as never);
    const makeTiff = (values: number[]) =>
      writeArrayBuffer(new Float32Array(values), {
        width: 2, height: 2, ModelPixelScale: [2, 2, 0], ModelTiepoint: [0, 0, 0, 10, 24, 0],
        GeographicTypeGeoKey: 4326, GTModelTypeGeoKey: 2, GTRasterTypeGeoKey: 1, GDAL_NODATA: '-9999',
      });

    let releaseAnchors!: () => void;
    const anchorsGate = new Promise<void>((resolve) => {
      releaseAnchors = resolve;
    });
    let anchorFetchesStarted = 0;
    let resolveBothAnchorsStarted!: () => void;
    const bothAnchorsStarted = new Promise<void>((resolve) => {
      resolveBothAnchorsStarted = resolve;
    });
    const anchorAborts: boolean[] = [];

    const originalFetch = globalThis.fetch;
    const load = rasterFetcher((layer) => {
      if (layer === '1-5c_2020') return makeTiff([0.5, -9999, 2, 3]);
      if (layer === 'sts3_2100') return makeTiff([10, -9999, 20, 42]);
      return makeTiff([3, -9999, 1, 2]);
    });
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'PATCH' && ['1-5c', 'sts3'].includes(JSON.parse(String(init.body)).parameters.scenario)) {
        anchorFetchesStarted += 1;
        if (anchorFetchesStarted === 2) resolveBothAnchorsStarted();
        await anchorsGate;
        anchorAborts.push(Boolean(init.signal?.aborted));
      }
      return load(input, init);
    }) as typeof fetch;

    try {
      const { api } = await import('../index');
      const abortA = new AbortController();
      const reqA = api.request(rasterMapPath({ scenario: 'CurrentPolicies', year: '2030' }), { signal: abortA.signal }, env);
      const reqB = api.request(rasterMapPath({ scenario: '2.0C', year: '2050' }), {}, env);

      await bothAnchorsStarted;
      abortA.abort();
      releaseAnchors();

      const [, resB] = await Promise.all([reqA, reqB]);
      expect(resB.status).toBe(200);
      expect(await resB.json()).toMatchObject({
        status: 'ready',
        binBounds: { min: 0.5, max: 42 },
      });
      expect(anchorAborts).toEqual([false, false]);
      expect(anchorFetchesStarted).toBe(2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('does not collide in anchor cache when aggregated NUTS0 sums differ by level (NUTS2 vs NUTS3)', async () => {
    const baseIndicator = {
      name: 'Heat wave fatalities',
      variable: 'Vulnerability|Fatalities',
      type: 'choropleth' as const,
      europeLevel: 'NUTS0' as const,
      aggregate: 'sum' as const,
    };
    const configured = getScoreboard('testing');
    const indicatorNuts2 = { ...baseIndicator, level: 'NUTS2' as const };
    const indicatorNuts3 = { ...baseIndicator, level: 'NUTS3' as const };

    tabulate.mockImplementation(async (query) => {
      const isNuts3 = query.region.name_in.includes('AT111');
      if (query.scenario.name === '1.5C' && query.stepYear === 2020) {
        return {
          columns: ['variable', 'scenario', 'region', 'model', 'unit', '2020'],
          values: [[baseIndicator.variable, '1.5C', isNuts3 ? 'AT111' : 'AT11', 'Model', 'people', isNuts3 ? 100 : 1]],
        };
      }
      if (query.scenario.name === 'STS3' && query.stepYear === 2100) {
        return {
          columns: ['variable', 'scenario', 'region', 'model', 'unit', '2100'],
          values: [[baseIndicator.variable, 'STS3', isNuts3 ? 'AT111' : 'AT11', 'Model', 'people', isNuts3 ? 900 : 50]],
        };
      }
      return frame([[baseIndicator.variable, 'CurrentPolicies', isNuts3 ? 'AT111' : 'AT11', 'Model', 'people', null, 10, null]]);
    });

    const spy = vi.spyOn(controller, 'getScoreboard').mockReturnValue({
      ...configured,
      indicator: indicatorNuts2,
      map: { indicators: [indicatorNuts2], scenarios: [{ id: 'CurrentPolicies' }, { id: '1.5C' }, { id: 'STS3' }], years: [2020, 2050, 2100] },
    } as never);

    const first = await request(mapPath({ region: 'all', indicator: baseIndicator.name, scenario: 'CurrentPolicies', year: '2050' }));
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ binBounds: { min: 1, max: 50 } });

    spy.mockReturnValue({
      ...configured,
      indicator: indicatorNuts3,
      map: { indicators: [indicatorNuts3], scenarios: [{ id: 'CurrentPolicies' }, { id: '1.5C' }, { id: 'STS3' }], years: [2020, 2050, 2100] },
    } as never);

    const second = await request(mapPath({ region: 'all', indicator: baseIndicator.name, scenario: 'CurrentPolicies', year: '2050' }));
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ binBounds: { min: 100, max: 900 } });
  });
});

test('GET /api/scoreboard/charts/:chartId inherits topic decimals, lets chart 0 override, and propagates to graphParamsFor', async () => {
  const configured = getScoreboard('testing');
  const [firstChart, secondChart] = configured.charts;
  const chartWithoutDecimals = { ...firstChart, chartId: 'inherited' };
  delete chartWithoutDecimals.decimals;
  const chartWithZero = { ...secondChart, chartId: 'overridden', decimals: 0 };
  vi.spyOn(controller, 'getScoreboard').mockReturnValue({
    ...configured,
    decimals: 3,
    charts: [chartWithoutDecimals, chartWithZero],
  } as never);
  tabulate.mockResolvedValue(frame([[firstChart.data.variables[0], 'CurrentPolicies', 'Austria', 'Model', '°C', 1, 2, 3]]));

  const inheritedRes = await request('/api/scoreboard/charts/inherited?sector=testing&scenario=CurrentPolicies&region=Austria&year=2050');
  expect(inheritedRes.status).toBe(200);
  const inheritedJson = await inheritedRes.json();
  expect(inheritedJson.definition.decimals).toBe(3);
  expect(graphParamsFor(inheritedJson.definition, { scenario: { uid: 'CurrentPolicies' }, region: { uid: 'Austria' }, year: { uid: '2050' } }, 'sparccle-internal').chart.decimals).toBe(3);

  const overriddenRes = await request('/api/scoreboard/charts/overridden?sector=testing&scenario=CurrentPolicies&region=Austria&year=2050');
  expect(overriddenRes.status).toBe(200);
  expect((await overriddenRes.json()).definition.decimals).toBe(0);
});

describe('scoreboard ranking requests', () => {
  const rankingPath = (overrides: Record<string, string> = {}) => {
    const values = { sector: 'heat-stress', scenario: 'CurrentPolicies', year: '2050', ...overrides };
    return `/api/scoreboard/ranking?${new URLSearchParams(values)}`;
  };

  test('queries country rows for the configured ranking variable, unit and bins', async () => {
    tabulate.mockImplementation(recordedFrame);

    const response = await request(rankingPath());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      definition: { variable: highHeatRiskVariable, unit: 'days/yr', bins: [2, 6, 23] },
      status: 'ready',
      values: [
        { region: 'France', value: recorded2050[highHeatRiskVariable].France },
        { region: 'Germany', value: recorded2050[highHeatRiskVariable].Germany },
        { region: 'Austria', value: recorded2050[highHeatRiskVariable].Austria },
      ],
      metadata: { variable: highHeatRiskVariable, model: 'RIME-X v1.0.0', unit: 'days/yr' },
    });
    const query = tabulate.mock.calls[0][0];
    expect(query).toMatchObject({
      variable: { name: highHeatRiskVariable },
      unit: { name: 'days/yr' },
      scenario: { name: 'CurrentPolicies' },
      stepYear: 2050,
      run: { defaultOnly: true },
      wide: true,
    });
    expect(query.region.name_in).toContain('Austria');
    expect(query.region.name_in).toContain('France');
    expect(query.region.name_in).not.toContain('AT11');
  });

  test('validates ranking parameters before querying ixmp4', async () => {
    for (const path of [
      '/api/scoreboard/ranking?sector=heat-stress',
      rankingPath({ sector: 'missing' }),
      rankingPath({ scenario: 'Missing' }),
      rankingPath({ year: '2041' }),
      rankingPath({ year: '50' }),
    ]) {
      expect((await request(path)).status).toBe(400);
    }
    expect(createPlatform).not.toHaveBeenCalled();
  });

  test('returns unavailable without querying ixmp4 when a topic omits map.ranking', async () => {
    const configured = getScoreboard('testing');
    const { ranking: _omitted, ...mapWithoutRanking } = configured.map;
    vi.spyOn(controller, 'getScoreboard').mockReturnValue({ ...configured, map: mapWithoutRanking } as never);

    const response = await request(rankingPath({ sector: 'testing' }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'unavailable', values: [], metadata: null });
    expect(createPlatform).not.toHaveBeenCalled();
  });

  test('returns empty when no country rows match the selection', async () => {
    tabulate.mockResolvedValue(frame([]));

    const response = await request(rankingPath());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      definition: { variable: highHeatRiskVariable, unit: 'days/yr', bins: [2, 6, 23] },
      status: 'empty',
      values: [],
      metadata: null,
    });
  });

  test('returns 502 when ixmp4 returns ambiguous duplicate rows for a country', async () => {
    tabulate.mockResolvedValue(
      frame([
        [highHeatRiskVariable, 'CurrentPolicies', 'Austria', 'RIME-X v1.0.0', 'days/yr', null, 4, null],
        [highHeatRiskVariable, 'CurrentPolicies', 'Austria', 'RIME-X v1.0.0', '°C', null, 5, null],
      ])
    );

    const response = await request(rankingPath());
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'Ranking data unavailable' });
  });
});
