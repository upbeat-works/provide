import { describe, expect, spyOn, test } from 'bun:test';
import { writeArrayBuffer } from 'geotiff';
import {
  buildRasterParameters,
  buildRastersLookupUrl,
  buildScoreboardRasterParameters,
  coverageIdSegment,
  fetchImpactGeoRaster,
  fetchScoreboardRaster,
  ImpactGeoConfigurationError,
  ImpactGeoCoverageNotFoundError,
  ImpactGeoUpstreamError,
  resolveGeoTiffUrl,
  scoreboardSpatialConfig,
  scseSpatialConfig,
  type ImpactGeoParams,
  type ScseSpatialConfig,
} from './impact-geo';

const spatial: ScseSpatialConfig = {
  url: 'https://spatial.test',
  platform: 'provide',
  hierarchyId: 3,
};

const params: ImpactGeoParams = {
  indicator: 'Mean Temperature',
  geography: 'Cameroon',
  reference: '2011-2020 (Present Day)',
  time: 'Annual',
  spatial: 'Area',
  scenario: '2020 Climate Policies',
  year: 2030,
};

const expectedParameters = {
  indicator: 'mean-temperature',
  scenario: '2020-climate-policies',
  geography: 'cameroon',
  reference_period: '2011-2020-present-day',
  temporal: 'annual',
  spatial: 'area',
  percentile: '50th-percentile',
  year: 2030,
};

test('validates scse-spatial configuration and rejects unsafe URLs', () => {
  expect(scseSpatialConfig({
    SCSE_SPATIAL_URL: 'https://spatial.test/',
    SCSE_SPATIAL_PLATFORM: 'provide',
    SCSE_SPATIAL_HIERARCHY_ID: '3',
  })).toEqual({
    url: 'https://spatial.test',
    platform: 'provide',
    hierarchyId: 3,
  });

  expect(scseSpatialConfig({
    SCSE_SPATIAL_URL: 'https://spatial.test/sub///',
    SCSE_SPATIAL_PLATFORM: 'provide',
    SCSE_SPATIAL_HIERARCHY_ID: '3',
  })).toEqual({
    url: 'https://spatial.test/sub',
    platform: 'provide',
    hierarchyId: 3,
  });

  expect(scseSpatialConfig({
    SCSE_SPATIAL_URL: 'http://scse-spatial:8000',
    SCSE_SPATIAL_PLATFORM: 'sparccle',
    SCSE_SPATIAL_HIERARCHY_ID: '12',
  }).url).toBe('http://scse-spatial:8000');

  for (const invalid of [
    {},
    { SCSE_SPATIAL_URL: 'https://user:pass@spatial.test', SCSE_SPATIAL_PLATFORM: 'provide', SCSE_SPATIAL_HIERARCHY_ID: '3' },
    { SCSE_SPATIAL_URL: 'https://spatial.test?token=foo', SCSE_SPATIAL_PLATFORM: 'provide', SCSE_SPATIAL_HIERARCHY_ID: '3' },
    { SCSE_SPATIAL_URL: 'https://spatial.test#frag', SCSE_SPATIAL_PLATFORM: 'provide', SCSE_SPATIAL_HIERARCHY_ID: '3' },
    { SCSE_SPATIAL_URL: 'file:///etc/passwd', SCSE_SPATIAL_PLATFORM: 'provide', SCSE_SPATIAL_HIERARCHY_ID: '3' },
    { SCSE_SPATIAL_URL: 'ftp://spatial.test', SCSE_SPATIAL_PLATFORM: 'provide', SCSE_SPATIAL_HIERARCHY_ID: '3' },
    { SCSE_SPATIAL_URL: 'https://spatial.test', SCSE_SPATIAL_PLATFORM: '.', SCSE_SPATIAL_HIERARCHY_ID: '3' },
    { SCSE_SPATIAL_URL: 'https://spatial.test', SCSE_SPATIAL_PLATFORM: '..', SCSE_SPATIAL_HIERARCHY_ID: '3' },
    { SCSE_SPATIAL_URL: 'https://spatial.test', SCSE_SPATIAL_PLATFORM: '../bad', SCSE_SPATIAL_HIERARCHY_ID: '3' },
    { SCSE_SPATIAL_URL: 'https://spatial.test', SCSE_SPATIAL_PLATFORM: 'provide', SCSE_SPATIAL_HIERARCHY_ID: '0' },
    { SCSE_SPATIAL_URL: 'https://spatial.test', SCSE_SPATIAL_PLATFORM: 'provide', SCSE_SPATIAL_HIERARCHY_ID: 'abc' },
  ]) {
    expect(() => scseSpatialConfig(invalid)).toThrow(ImpactGeoConfigurationError);
  }
});

test('reads the Scoreboard hierarchy from its own variable', () => {
  const env = { SCSE_SPATIAL_URL: 'https://spatial.test', SCSE_SPATIAL_PLATFORM: 'sparccle', SCSE_SPATIAL_HIERARCHY_ID: '3' };
  expect(scoreboardSpatialConfig({ ...env, SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID: '2' })).toEqual({
    url: 'https://spatial.test',
    platform: 'sparccle',
    hierarchyId: 2,
  });
  for (const invalid of [undefined, '', '0', 'abc']) {
    expect(() => scoreboardSpatialConfig({ ...env, SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID: invalid }))
      .toThrow('SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID must be a positive integer');
  }
});

test('looks Scoreboard rasters up by scenario, country, indicator and year only', async () => {
  const selection = { indicator: 'Annual Maximum Temperature', country: 'Bosnia and Herzegovina', scenario: '1.5 °C', year: 2050 };
  const parameters = { indicator: 'annual-maximum-temperature', country: 'bosnia-and-herzegovina', scenario: '1-5-c', year: 2050 };
  expect(buildScoreboardRasterParameters(selection)).toEqual(parameters);

  const bodies: unknown[] = [];
  const fetcher = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method !== 'PATCH') return new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/tiff' } });
    bodies.push(JSON.parse(String(init.body)));
    return Response.json({ results: [{ geotiff_path: 'sparccle/rasters/scoreboard/a.tif' }], total: 1 });
  }) as typeof fetch;
  expect((await fetchScoreboardRaster({ ...spatial, hierarchyId: 2 }, selection, fetcher)).status).toBe(200);
  expect(bodies).toEqual([{ hierarchy_id: 2, parameters }]);
});

test('builds exact normalized scse-spatial lookup parameters and URL', () => {
  expect(coverageIdSegment('Stabilisation at 1.5 °C')).toBe('stabilisation-at-1-5-c');
  expect(buildRasterParameters(params)).toEqual(expectedParameters);
  const url = buildRastersLookupUrl(spatial);
  expect(url.href).toBe('https://spatial.test/v1/provide/rasters?limit=2');
});

test('keeps both raster requests on the configured host when the path starts with two slashes', () => {
  const url = 'https://spatial.test//maps';
  expect(buildRastersLookupUrl({ ...spatial, url, platform: 'sparccle' }).href)
    .toBe('https://spatial.test//maps/v1/sparccle/rasters?limit=2');
  expect(resolveGeoTiffUrl(url, 'sparccle/a.tif').href)
    .toBe('https://spatial.test//maps/data/sparccle/a.tif');
});

test('locks down resolveGeoTiffUrl to relative same-origin /data/ paths without stripping data/', () => {
  expect(resolveGeoTiffUrl('https://spatial.test', 'provide/cameroon_2030.tif').href)
    .toBe('https://spatial.test/data/provide/cameroon_2030.tif');
  expect(resolveGeoTiffUrl('https://spatial.test', 'data/a.tif').href)
    .toBe('https://spatial.test/data/data/a.tif');
  expect(resolveGeoTiffUrl('https://spatial.test/sub///', 'provide/a%2Bb.tif').href)
    .toBe('https://spatial.test/sub/data/provide/a%2Bb.tif');

  for (const unsafe of [
    '',
    '/',
    '/secret.tif',
    '/data/',
    '/data/a.tif',
    '../secret.tif',
    'a/../b.tif',
    'a/./b.tif',
    '%2e%2e/secret.tif',
    'a/%2e%2e/b.tif',
    'a/%2e/b.tif',
    'a%2fb.tif',
    'a%5cb.tif',
    'a%00.tif',
    '%ZZ/a.tif',
    '//evil.example/a.tif',
    'https://evil.example/a.tif',
    'http://169.254.169.254/latest/meta-data',
    'file:///etc/passwd',
    'a\\b.tif',
    'a.tif?token=1',
    'a.tif#frag',
  ]) {
    expect(() => resolveGeoTiffUrl('https://spatial.test', unsafe)).toThrow(ImpactGeoUpstreamError);
  }
});

describe('scse-spatial two-hop raster fetch', () => {
  const tiff = writeArrayBuffer(new Float32Array([3, -9999, 1, 2]), {
    width: 2,
    height: 2,
    ModelPixelScale: [2, 2, 0],
    ModelTiepoint: [0, 0, 0, 10, 24, 0],
    GeographicTypeGeoKey: 4326,
    GTModelTypeGeoKey: 2,
    GTRasterTypeGeoKey: 1,
    GDAL_NODATA: '-9999',
  });

  test('performs PATCH lookup then streams GeoTIFF from /data/', async () => {
    const calls: Array<{ url: string; method?: string; body?: string; redirect?: RequestRedirect }> = [];
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        method: init?.method,
        body: typeof init?.body === 'string' ? init.body : undefined,
        redirect: init?.redirect,
      });
      if (calls.length === 1) {
        return Response.json({
          results: [{ id: 1, geotiff_path: 'provide/2020-climate-policies_cameroon_2030.tif' }],
          total: 1,
        });
      }
      return new Response(tiff, { headers: { 'content-type': 'image/tiff' } });
    }) as typeof fetch;

    const response = await fetchImpactGeoRaster(spatial, params, fetcher);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toMatchObject({
      url: 'https://spatial.test/v1/provide/rasters?limit=2',
      method: 'PATCH',
      redirect: 'manual',
    });
    expect(JSON.parse(calls[0].body!)).toEqual({
      hierarchy_id: 3,
      parameters: expectedParameters,
    });
    expect(calls[1]).toMatchObject({
      url: 'https://spatial.test/data/provide/2020-climate-policies_cameroon_2030.tif',
      method: 'GET',
      redirect: 'manual',
    });
    expect(await response.arrayBuffer()).toEqual(tiff);
  });

  test('warns when Hop 1 returns duplicate rasters and still streams the first match', async () => {
    const warn = spyOn(console, 'warn').mockImplementation(() => {});
    let step = 0;
    const fetcher = (async () => {
      step += 1;
      if (step === 1) {
        return Response.json({
          results: [
            { id: 101, geotiff_path: 'provide/first.tif' },
            { id: 102, geotiff_path: 'provide/second.tif' },
          ],
          total: 2,
        });
      }
      return new Response(tiff, { headers: { 'content-type': 'image/tiff' } });
    }) as typeof fetch;

    try {
      const response = await fetchImpactGeoRaster(spatial, params, fetcher);
      expect(await response.arrayBuffer()).toEqual(tiff);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(JSON.parse(warn.mock.calls[0][0])).toMatchObject({
        event: 'map_duplicate_rasters',
        platform: 'provide',
        hierarchyId: 3,
        total: 2,
        ids: [101, 102],
      });

      warn.mockClear();
      step = 0;
      const totalOnlyFetcher = (async () => {
        step += 1;
        if (step === 1) {
          return Response.json({
            results: [{ id: 201, geotiff_path: 'provide/first.tif' }],
            total: 2,
          });
        }
        return new Response(tiff, { headers: { 'content-type': 'image/tiff' } });
      }) as typeof fetch;
      await fetchImpactGeoRaster(spatial, params, totalOnlyFetcher);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(JSON.parse(warn.mock.calls[0][0])).toMatchObject({
        event: 'map_duplicate_rasters',
        total: 2,
        ids: [201],
      });
    } finally {
      warn.mockRestore();
    }
  });

  test('maps empty Hop 1 results or null geotiff_path to CoverageNotFoundError', async () => {
    for (const payload of [
      { results: [], total: 0 },
      { results: [{ id: 1, geotiff_path: null }], total: 1 },
      { results: [{ id: 1, geotiff_path: '' }], total: 1 },
    ]) {
      const fetcher = (async () => Response.json(payload)) as typeof fetch;
      await expect(fetchImpactGeoRaster(spatial, params, fetcher)).rejects.toBeInstanceOf(ImpactGeoCoverageNotFoundError);
    }
  });

  test('maps Hop 2 404 to MAP_ASSET_NOT_FOUND upstream error instead of 404', async () => {
    let step = 0;
    const fetcher = (async () => {
      step += 1;
      if (step === 1) return Response.json({ results: [{ geotiff_path: 'missing.tif' }] });
      return new Response('Not Found', { status: 404 });
    }) as typeof fetch;

    await expect(fetchImpactGeoRaster(spatial, params, fetcher)).rejects.toMatchObject({
      code: 'MAP_ASSET_NOT_FOUND',
      upstreamStatus: 404,
      operation: 'FetchGeoTiff',
    });
  });

  test('rejects redirects on Hop 1 and Hop 2 without following them', async () => {
    const hop1Redirect = (async () => new Response(null, { status: 302, headers: { location: 'https://evil.example' } })) as typeof fetch;
    await expect(fetchImpactGeoRaster(spatial, params, hop1Redirect)).rejects.toMatchObject({
      code: 'MAP_HTTP_ERROR',
      upstreamStatus: 302,
      operation: 'LookupRaster',
    });

    let step = 0;
    const hop2Redirect = (async () => {
      step += 1;
      if (step === 1) return Response.json({ results: [{ geotiff_path: 'a.tif' }] });
      return new Response(null, { status: 302, headers: { location: 'https://evil.example/a.tif' } });
    }) as typeof fetch;
    await expect(fetchImpactGeoRaster(spatial, params, hop2Redirect)).rejects.toMatchObject({
      code: 'MAP_HTTP_ERROR',
      upstreamStatus: 302,
      operation: 'FetchGeoTiff',
    });
  });

  test('rejects Hop 1 malformed payloads, stream errors, HTTP failures, and non-TIFF Hop 2 responses', async () => {
    const hop1Error = (async () => new Response('private upstream details', { status: 403 })) as typeof fetch;
    await expect(fetchImpactGeoRaster(spatial, params, hop1Error)).rejects.toMatchObject({
      code: 'MAP_HTTP_ERROR',
      upstreamStatus: 403,
      operation: 'LookupRaster',
    });

    for (const badHop1 of [
      new Response('not-json', { headers: { 'content-type': 'application/json' } }),
      Response.json({ results: 'not-an-array' }),
      Response.json({ results: [null] }),
      Response.json({ results: [{ geotiff_path: 42 }] }),
    ]) {
      const fetcher = (async () => badHop1) as typeof fetch;
      await expect(fetchImpactGeoRaster(spatial, params, fetcher)).rejects.toMatchObject({
        code: 'MAP_INVALID_RESPONSE',
        operation: 'LookupRaster',
      });
    }

    const brokenBody = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new TypeError('stream reset'));
      },
    });
    const streamFailFetcher = (async () => new Response(brokenBody, { headers: { 'content-type': 'application/json' } })) as typeof fetch;
    await expect(fetchImpactGeoRaster(spatial, params, streamFailFetcher)).rejects.toMatchObject({
      code: 'MAP_NETWORK_ERROR',
      operation: 'LookupRaster',
    });

    let step = 0;
    const htmlHop2 = (async () => {
      step += 1;
      if (step === 1) return Response.json({ results: [{ geotiff_path: 'a.tif' }] });
      return new Response('<html>error</html>', { status: 200, headers: { 'content-type': 'text/html' } });
    }) as typeof fetch;
    await expect(fetchImpactGeoRaster(spatial, params, htmlHop2)).rejects.toMatchObject({
      code: 'MAP_INVALID_RESPONSE',
      operation: 'FetchGeoTiff',
    });
  });

  test('distinguishes connection failures without exposing the original error', async () => {
    const fetcher = (async () => {
      throw new Error('https://secret@spatial.test/private');
    }) as typeof fetch;
    await expect(fetchImpactGeoRaster(spatial, params, fetcher)).rejects.toMatchObject({
      code: 'MAP_NETWORK_ERROR',
      message: 'Could not connect to the map service.',
      operation: 'LookupRaster',
    });
  });

  test('shares deadline across Hop 1 and Hop 2 and clears timer once streaming starts', async () => {
    let hop1Signal: AbortSignal | undefined;
    const slowHop1 = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      hop1Signal = init?.signal ?? undefined;
      return new Promise<Response>((resolve, reject) => {
        const timer = setTimeout(() => resolve(Response.json({ results: [] })), 100);
        hop1Signal?.addEventListener('abort', () => {
          clearTimeout(timer);
          reject(hop1Signal?.reason);
        }, { once: true });
      });
    }) as typeof fetch;
    await expect(fetchImpactGeoRaster({ ...spatial, timeoutMs: 20 }, params, slowHop1)).rejects.toMatchObject({
      code: 'MAP_TIMEOUT',
      timeoutMs: 20,
      operation: 'LookupRaster',
    });
    expect(hop1Signal?.aborted).toBe(true);

    // Slow Hop 1 body read hitting deadline
    let hop1BodyController: ReadableStreamDefaultController<Uint8Array>;
    const slowHop1Body = new ReadableStream<Uint8Array>({ start(c) { hop1BodyController = c; } });
    const slowHop1BodyFetcher = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      init?.signal?.addEventListener('abort', () => hop1BodyController.error(init.signal?.reason), { once: true });
      return new Response(slowHop1Body, { headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    await expect(fetchImpactGeoRaster({ ...spatial, timeoutMs: 20 }, params, slowHop1BodyFetcher)).rejects.toMatchObject({
      code: 'MAP_TIMEOUT',
      timeoutMs: 20,
      operation: 'LookupRaster',
    });

    // Combined Hop 1 + Hop 2 time exceeding one shared deadline
    let combinedStep = 0;
    const combinedSlow = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      combinedStep += 1;
      const delay = 50;
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, delay);
        init?.signal?.addEventListener('abort', () => {
          clearTimeout(timer);
          reject(init.signal?.reason);
        }, { once: true });
      });
      if (combinedStep === 1) return Response.json({ results: [{ geotiff_path: 'a.tif' }] });
      return new Response(tiff, { headers: { 'content-type': 'image/tiff' } });
    }) as typeof fetch;
    await expect(fetchImpactGeoRaster({ ...spatial, timeoutMs: 80 }, params, combinedSlow)).rejects.toMatchObject({
      code: 'MAP_TIMEOUT',
      timeoutMs: 80,
      operation: 'FetchGeoTiff',
    });

    // Caller abort takes precedence over deadline check
    const alreadyAborted = new AbortController();
    alreadyAborted.abort(new Error('caller disconnected'));
    await expect(fetchImpactGeoRaster({ ...spatial, timeoutMs: 0 }, params, slowHop1, alreadyAborted.signal))
      .rejects.toThrow('caller disconnected');

    let step = 0;
    let controller: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start(value) { controller = value; } });
    const slowStream = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      step += 1;
      if (step === 1) return Response.json({ results: [{ geotiff_path: 'a.tif' }] });
      init?.signal?.addEventListener('abort', () => controller.error(init.signal?.reason), { once: true });
      return new Response(body, { headers: { 'content-type': 'image/tiff' } });
    }) as typeof fetch;
    const response = await fetchImpactGeoRaster({ ...spatial, timeoutMs: 40 }, params, slowStream);
    await Bun.sleep(60);
    controller!.enqueue(new Uint8Array([1, 2]));
    controller!.close();
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2]));
  });

  test('cancels a Hop 2 GeoTIFF stream when the caller disconnects after receiving headers', async () => {
    const caller = new AbortController();
    let step = 0;
    let signal: AbortSignal | null | undefined;
    const fetcher = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      step += 1;
      if (step === 1) return Response.json({ results: [{ geotiff_path: 'a.tif' }] });
      signal = init?.signal;
      return new Response('download', { headers: { 'content-type': 'image/tiff' } });
    }) as typeof fetch;

    await fetchImpactGeoRaster(spatial, params, fetcher, caller.signal);
    caller.abort();
    expect(signal?.aborted).toBe(true);
  });
});
