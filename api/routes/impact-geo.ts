import { Hono, type Context } from 'hono';
import { instances } from '../instances';
import type { Env } from '../types';
import {
  coverageIdSegment,
  fetchImpactGeoRaster,
  ImpactGeoConfigurationError,
  ImpactGeoCoverageNotFoundError,
  ImpactGeoUpstreamError,
  scseSpatialConfig,
  type ImpactGeoParams,
  type ImpactGeoSelection,
} from '../views/impact-geo';

const impactGeo = new Hono<Env>();
const MAP_INSTANCE = 'provide-internal';

function selection(c: Context<Env>): ImpactGeoSelection | null {
  const indicator = c.req.query('indicator');
  const geography = c.req.query('geography');
  const reference = c.req.query('reference');
  const time = c.req.query('time');
  const spatial = c.req.query('spatial');
  if (!indicator || !geography || !reference || !time || !spatial) return null;
  return { indicator, geography, reference, time, spatial };
}

function instanceStatus(instance: string | undefined): 'supported' | 'unavailable' | 'unknown' | 'missing' {
  if (!instance) return 'missing';
  if (!instances.some((entry) => entry.slug === instance)) return 'unknown';
  return instance === MAP_INSTANCE ? 'supported' : 'unavailable';
}

function invalidOptionalParams(c: Context<Env>): string | null {
  const format = c.req.query('format');
  if (format !== undefined && format !== 'geotiff') {
    return `Unsupported format: ${format}. Only GeoTIFF is supported (use format=geotiff).`;
  }
  const resolution = c.req.query('resolution');
  if (resolution !== undefined && resolution !== 'native') return `Unsupported resolution: ${resolution}`;
  const frequency = c.req.query('frequency');
  if (frequency !== undefined && frequency !== '0.5') return `Unsupported frequency: ${frequency}`;
  const threshold = c.req.query('threshold');
  if (threshold !== undefined && threshold !== '50th Percentile') return `Unsupported threshold: ${threshold}`;
  const indicatorValue = c.req.query('indicator_value');
  if (indicatorValue !== undefined) return `Unsupported indicator_value: ${indicatorValue}`;
  return null;
}

function errorResponse(c: Context<Env>, error: unknown, started: number) {
  if (error instanceof ImpactGeoCoverageNotFoundError) {
    c.header('cache-control', 'no-store');
    return c.json({ message: error.message, isExpected: true }, 404);
  }
  let status: 502 | 503 | 504 = 502;
  let code = 'MAP_UPSTREAM_ERROR';
  let message = 'Map service request failed. Please try again.';
  if (error instanceof ImpactGeoConfigurationError) {
    status = 503;
    code = 'MAP_CONFIGURATION_ERROR';
    message = error.message;
  }
  const upstream = error instanceof ImpactGeoUpstreamError ? error : undefined;
  if (upstream) {
    code = upstream.code;
    message = upstream.message;
    if (code === 'MAP_TIMEOUT') status = 504;
  }
  const requestId = crypto.randomUUID();
  let spatialHost: string | undefined;
  try {
    spatialHost = new URL(c.env.SCSE_SPATIAL_URL ?? '').host;
  } catch {}
  const platform = c.env.SCSE_SPATIAL_PLATFORM?.trim() || undefined;
  const rawHierarchyId = c.env.SCSE_SPATIAL_HIERARCHY_ID?.trim();
  const parsedHierarchyId = rawHierarchyId && /^[1-9]\d*$/.test(rawHierarchyId) ? Number(rawHierarchyId) : undefined;
  const hierarchyId = parsedHierarchyId !== undefined && Number.isSafeInteger(parsedHierarchyId) ? parsedHierarchyId : undefined;
  const details = { upstreamStatus: upstream?.upstreamStatus, timeoutMs: upstream?.timeoutMs };
  console.error(JSON.stringify({
    event: 'map_request_failed',
    requestId,
    cfRay: c.req.header('cf-ray'),
    method: c.req.method,
    path: c.req.path,
    operation: upstream?.operation,
    status,
    code,
    message,
    ...details,
    elapsedMs: Math.round(performance.now() - started),
    spatialHost,
    platform,
    hierarchyId,
    selection: { ...selection(c), scenario: c.req.query('scenario'), year: c.req.query('year'), format: c.req.query('format') },
  }));
  c.header('x-request-id', requestId);
  c.header('cache-control', 'no-store');
  return c.json({ error: message, code, requestId, ...details }, status);
}

impactGeo.get('/', async (c) => {
  const started = performance.now();
  const selected = selection(c);
  const scenario = c.req.query('scenario');
  const rawYear = c.req.query('year');
  const year = Number(rawYear);
  const status = instanceStatus(c.req.query('instance'));
  if (!selected || !scenario || !rawYear || !Number.isInteger(year) || status === 'missing') {
    return c.json({ error: 'Missing or invalid required selection params, scenario, year, or instance' }, 400);
  }
  if (status === 'unknown') return c.json({ error: `Unknown instance: ${c.req.query('instance')}` }, 404);
  if (status === 'unavailable') return c.json({ message: 'Map unavailable for this instance', isExpected: true }, 404);
  const optionalError = invalidOptionalParams(c);
  if (optionalError) return c.json({ error: optionalError }, 400);
  const params: ImpactGeoParams = { ...selected, scenario, year };
  try {
    const config = scseSpatialConfig(c.env);
    const raster = await fetchImpactGeoRaster(config, params, fetch, c.req.raw.signal);
    const headers: Record<string, string> = {
      'content-type': raster.headers.get('content-type') ?? 'image/tiff',
      'cache-control': 'no-store',
    };
    if (c.req.query('format') === 'geotiff') {
      headers['content-disposition'] = `attachment; filename="impact-geo_${coverageIdSegment(scenario)}_${year}.tif"`;
    }
    return new Response(raster.body, { status: 200, headers });
  } catch (error) {
    if (c.req.raw.signal.aborted) return new Response(null, { status: 499, headers: { 'cache-control': 'no-store' } });
    return errorResponse(c, error, started);
  }
});

export { impactGeo };
