import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { api } from '../index';
import type { Env } from '../types';
import * as view from '../views/impact-geo';

const base = 'indicator=Mean%20Temperature&geography=Cameroon&reference=2011-2020%20(Present%20Day)&time=Annual&spatial=Area&instance=provide-internal';
const gridQuery = `${base}&scenario=2020%20Climate%20Policies&year=2030`;
const env = {
  SCSE_SPATIAL_URL: 'https://spatial.test',
  SCSE_SPATIAL_PLATFORM: 'provide',
  SCSE_SPATIAL_HIERARCHY_ID: '3',
} as Env['Bindings'];
let rasterSpy: ReturnType<typeof spyOn<typeof view, 'fetchImpactGeoRaster'>>;

beforeEach(() => {
  rasterSpy = spyOn(view, 'fetchImpactGeoRaster').mockImplementation(async () =>
    new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/tiff' } }));
});

afterEach(() => {
  rasterSpy.mockRestore();
});

describe('GET /api/impact-geo errors', () => {
  test.each([
    { code: 'MAP_TIMEOUT', status: 504, timeoutMs: 30000, upstreamStatus: undefined, operation: 'LookupRaster' as const, message: 'Map service did not respond within 30 seconds. Please try again.' },
    { code: 'MAP_ASSET_NOT_FOUND', status: 502, timeoutMs: undefined, upstreamStatus: 404, operation: 'FetchGeoTiff' as const, message: 'Map service GeoTIFF request failed with HTTP 404' },
  ])('explains and logs $code with a request ID', async ({ code, status, timeoutMs, upstreamStatus, operation, message }) => {
    const log = spyOn(console, 'error').mockImplementation(() => {});
    rasterSpy.mockRejectedValueOnce(new view.ImpactGeoUpstreamError(message, { code, timeoutMs, upstreamStatus, operation }));
    try {
      const response = await api.request(`/api/impact-geo?${gridQuery}&token=private`, {
        headers: { 'cf-ray': 'test-ray', authorization: 'Basic private' },
      }, env);
      const body = await response.json();
      expect(response.status).toBe(status);
      expect(body).toMatchObject({ error: message, code });
      expect(typeof body.requestId).toBe('string');
      expect(response.headers.get('x-request-id')).toBe(body.requestId);
      const event = JSON.parse(log.mock.calls[0][0]);
      expect(event).toMatchObject({
        event: 'map_request_failed',
        requestId: body.requestId,
        cfRay: 'test-ray',
        code,
        status,
        operation,
        elapsedMs: expect.any(Number),
        spatialHost: 'spatial.test',
        platform: 'provide',
        hierarchyId: 3,
        selection: { indicator: 'Mean Temperature', geography: 'Cameroon', time: 'Annual', scenario: '2020 Climate Policies' },
      });
      if (timeoutMs) expect(body.timeoutMs).toBe(timeoutMs);
      if (upstreamStatus) expect(body.upstreamStatus).toBe(upstreamStatus);
      expect(JSON.stringify([body, log.mock.calls])).not.toContain('private');
    } finally {
      log.mockRestore();
    }
  });

  test('does not expose unexpected exception text in its response or logs', async () => {
    const log = spyOn(console, 'error').mockImplementation(() => {});
    rasterSpy.mockRejectedValueOnce(new Error('https://secret@spatial.test/private'));
    try {
      const response = await api.request(`/api/impact-geo?${gridQuery}`, {}, env);
      const body = await response.json();
      expect(response.status).toBe(502);
      expect(body).toMatchObject({ code: 'MAP_UPSTREAM_ERROR' });
      expect(typeof body.requestId).toBe('string');
      expect(JSON.parse(log.mock.calls[0][0]).operation).toBeUndefined();
      expect(JSON.stringify([body, log.mock.calls])).not.toMatch(/secret|private/);
    } finally {
      log.mockRestore();
    }
  });

  test('preserves non-default port in spatialHost and trims platform in failure logs', async () => {
    const log = spyOn(console, 'error').mockImplementation(() => {});
    rasterSpy.mockRejectedValueOnce(new view.ImpactGeoUpstreamError('broken', { code: 'MAP_HTTP_ERROR', upstreamStatus: 503, operation: 'LookupRaster' }));
    try {
      const response = await api.request(`/api/impact-geo?${gridQuery}`, {}, {
        ...env,
        SCSE_SPATIAL_URL: 'http://scse-spatial:8000',
        SCSE_SPATIAL_PLATFORM: '  sparccle  ',
      });
      expect(response.status).toBe(502);
      expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({
        spatialHost: 'scse-spatial:8000',
        platform: 'sparccle',
      });
    } finally {
      log.mockRestore();
    }
  });
});

describe('GET /api/impact-geo', () => {
  test('streams a GeoTIFF raster for the browser with cache-control: no-store', async () => {
    const response = await api.request(`/api/impact-geo?${gridQuery}&frequency=0.5`, {}, env);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('image/tiff');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.has('content-disposition')).toBe(false);
    expect(rasterSpy).toHaveBeenCalledWith({
      url: 'https://spatial.test',
      platform: 'provide',
      hierarchyId: 3,
    }, expect.objectContaining({ scenario: '2020 Climate Policies', year: 2030 }), expect.any(Function), expect.any(AbortSignal));
  });

  test('passes raster chunks through before the upstream download finishes', async () => {
    let upstream: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        upstream = controller;
        controller.enqueue(new Uint8Array([1, 2]));
      },
    });
    rasterSpy.mockResolvedValueOnce(new Response(stream, { headers: { 'content-type': 'image/tiff' } }));
    const response = await api.request(`/api/impact-geo?${gridQuery}`, {}, env);
    const reader = response.body!.getReader();
    expect(await reader.read()).toEqual({ done: false, value: new Uint8Array([1, 2]) });
    upstream!.enqueue(new Uint8Array([3, 4]));
    upstream!.close();
    expect(await reader.read()).toEqual({ done: false, value: new Uint8Array([3, 4]) });
    expect((await reader.read()).done).toBe(true);
  });

  test('streams a GeoTIFF attachment from the same selection', async () => {
    const response = await api.request(`/api/impact-geo?${gridQuery}&format=geotiff&resolution=native`, {}, env);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('image/tiff');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-disposition')).toBe('attachment; filename="impact-geo_2020-climate-policies_2030.tif"');
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1, 2, 3]);
    expect(rasterSpy).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ year: 2030 }), expect.any(Function), expect.any(AbortSignal));
  });

  test('rejects netcdf with 400 and rejects invalid selection or optional parameters', async () => {
    const netcdf = await api.request(`/api/impact-geo?${gridQuery}&format=netcdf`, {}, env);
    expect(netcdf.status).toBe(400);
    expect(await netcdf.json()).toEqual({ error: 'Unsupported format: netcdf. Only GeoTIFF is supported (use format=geotiff).' });

    for (const query of [
      gridQuery.replace('provide-internal', 'unknown'),
      gridQuery.replace('provide-internal', 'sparccle-internal'),
      `${gridQuery}&format=png`,
      `${gridQuery}&format=`,
      `${gridQuery}&frequency=1`,
      `${gridQuery}&resolution=2`,
      `${gridQuery}&threshold=90th%20Percentile`,
      `${gridQuery}&indicator_value=35`,
      base,
    ]) {
      const response = await api.request(`/api/impact-geo?${query}`, {}, env);
      expect([400, 404]).toContain(response.status);
    }
    expect(rasterSpy).not.toHaveBeenCalled();
  });

  test('maps missing/invalid configuration, missing coverage, and upstream failure', async () => {
    expect((await api.request(`/api/impact-geo?${gridQuery}`, {}, { ...env, SCSE_SPATIAL_URL: undefined })).status).toBe(503);
    expect((await api.request(`/api/impact-geo?${gridQuery}`, {}, { ...env, SCSE_SPATIAL_HIERARCHY_ID: '0' })).status).toBe(503);

    rasterSpy.mockRejectedValueOnce(new view.ImpactGeoCoverageNotFoundError('missing'));
    const missing = await api.request(`/api/impact-geo?${gridQuery}`, {}, env);
    expect(missing.status).toBe(404);
    expect(missing.headers.get('cache-control')).toBe('no-store');
    expect(await missing.json()).toEqual({ message: 'missing', isExpected: true });

    rasterSpy.mockRejectedValueOnce(new view.ImpactGeoUpstreamError('broken'));
    expect((await api.request(`/api/impact-geo?${gridQuery}`, {}, env)).status).toBe(502);
  });
});
