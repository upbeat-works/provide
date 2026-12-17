import { REPRESENTATIVE_VALUE } from '../conventions';
import type { Env } from '../types';

export interface ImpactGeoSelection {
  indicator: string;
  geography: string;
  reference: string;
  time: string;
  spatial: string;
}

export interface ScseSpatialConfig {
  url: string;
  platform: string;
  hierarchyId: number;
  timeoutMs?: number;
}

export interface ImpactGeoParams extends ImpactGeoSelection {
  scenario: string;
  year: number;
}

/** The Scoreboard dataset is keyed by these four fields only. */
export interface ScoreboardRasterParams {
  indicator: string;
  country: string;
  scenario: string;
  year: number;
}

export type MapOperation = 'LookupRaster' | 'FetchGeoTiff';

export class ImpactGeoCoverageNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImpactGeoCoverageNotFoundError';
  }
}

export class ImpactGeoUpstreamError extends Error {
  readonly code: string;
  readonly upstreamStatus?: number;
  readonly timeoutMs?: number;
  readonly operation?: MapOperation;

  constructor(
    message: string,
    details: { code?: string; upstreamStatus?: number; timeoutMs?: number; operation?: MapOperation } = {},
  ) {
    super(message);
    this.name = 'ImpactGeoUpstreamError';
    this.code = details.code ?? 'MAP_UPSTREAM_ERROR';
    this.upstreamStatus = details.upstreamStatus;
    this.timeoutMs = details.timeoutMs;
    this.operation = details.operation;
  }
}

export class ImpactGeoConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImpactGeoConfigurationError';
  }
}

const MAP_TIMEOUT_MS = 30_000;

export function coverageIdSegment(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function parseSpatialBaseUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new ImpactGeoConfigurationError('SCSE_SPATIAL_URL must be a valid URL');
  }
  if (parsed.username || parsed.password) {
    throw new ImpactGeoConfigurationError('SCSE_SPATIAL_URL must not contain embedded credentials');
  }
  if (parsed.search || parsed.hash) {
    throw new ImpactGeoConfigurationError('SCSE_SPATIAL_URL must not contain a query string or fragment');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ImpactGeoConfigurationError('SCSE_SPATIAL_URL must use http or https');
  }
  return parsed;
}

type SpatialServiceEnv = Pick<Env['Bindings'], 'SCSE_SPATIAL_URL' | 'SCSE_SPATIAL_PLATFORM'>;
type HierarchyVariable = 'SCSE_SPATIAL_HIERARCHY_ID' | 'SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID';

function spatialConfig(env: SpatialServiceEnv, hierarchyVariable: HierarchyVariable, hierarchyValue?: string): ScseSpatialConfig {
  const url = env.SCSE_SPATIAL_URL?.trim();
  if (!url) throw new ImpactGeoConfigurationError('SCSE_SPATIAL_URL is not configured');
  const parsed = parseSpatialBaseUrl(url);

  const platform = env.SCSE_SPATIAL_PLATFORM?.trim();
  if (!platform || platform === '.' || platform === '..' || !/^[a-zA-Z0-9._-]+$/.test(platform)) {
    throw new ImpactGeoConfigurationError('SCSE_SPATIAL_PLATFORM is missing or invalid');
  }

  const rawHierarchyId = hierarchyValue?.trim();
  const hierarchyId = Number(rawHierarchyId);
  if (!rawHierarchyId || !/^[1-9]\d*$/.test(rawHierarchyId) || !Number.isSafeInteger(hierarchyId)) {
    throw new ImpactGeoConfigurationError(`${hierarchyVariable} must be a positive integer`);
  }

  return {
    url: parsed.href.replace(/\/+$/, ''),
    platform,
    hierarchyId,
  };
}

/** The Explorer dataset, keyed by the eight Explorer parameters. */
export function scseSpatialConfig(env: SpatialServiceEnv & Pick<Env['Bindings'], 'SCSE_SPATIAL_HIERARCHY_ID'>): ScseSpatialConfig {
  return spatialConfig(env, 'SCSE_SPATIAL_HIERARCHY_ID', env.SCSE_SPATIAL_HIERARCHY_ID);
}

/** The EU Scoreboard dataset: same service and platform, its own hierarchy. */
export function scoreboardSpatialConfig(env: SpatialServiceEnv & Pick<Env['Bindings'], 'SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID'>): ScseSpatialConfig {
  return spatialConfig(env, 'SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID', env.SCSE_SPATIAL_SCOREBOARD_HIERARCHY_ID);
}

export function buildScoreboardRasterParameters(params: ScoreboardRasterParams) {
  return {
    indicator: coverageIdSegment(params.indicator),
    scenario: coverageIdSegment(params.scenario),
    country: coverageIdSegment(params.country),
    year: params.year,
  };
}

export function buildRasterParameters(params: ImpactGeoParams) {
  return {
    indicator: coverageIdSegment(params.indicator),
    scenario: coverageIdSegment(params.scenario),
    geography: coverageIdSegment(params.geography),
    reference_period: coverageIdSegment(params.reference),
    temporal: coverageIdSegment(params.time),
    spatial: coverageIdSegment(params.spatial),
    percentile: coverageIdSegment(REPRESENTATIVE_VALUE),
    year: params.year,
  };
}

export function buildRastersLookupUrl(config: ScseSpatialConfig): URL {
  const base = parseSpatialBaseUrl(config.url);
  const basePath = base.pathname.replace(/\/+$/, '');
  const url = new URL(`${basePath}/v1/${encodeURIComponent(config.platform)}/rasters`, base.origin);
  url.search = 'limit=2';
  return url;
}

export function resolveGeoTiffUrl(baseUrl: string, geotiffPath: string): URL {
  const base = parseSpatialBaseUrl(baseUrl);
  const invalid = (reason: string) =>
    new ImpactGeoUpstreamError(`Map service returned an invalid GeoTIFF path: ${reason}`, {
      code: 'MAP_INVALID_RESPONSE',
      operation: 'FetchGeoTiff',
    });

  if (typeof geotiffPath !== 'string' || !geotiffPath) throw invalid('empty path');
  if (/[\x00-\x1f\x7f\s?#]/.test(geotiffPath)) throw invalid('disallowed characters');
  if (geotiffPath.startsWith('/') || geotiffPath.includes('\\') || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(geotiffPath)) {
    throw invalid('must be a relative path');
  }

  const encodedSegments = geotiffPath.split('/').map((rawSegment) => {
    let decoded: string;
    try {
      decoded = decodeURIComponent(rawSegment);
    } catch {
      throw invalid('invalid percent-encoding');
    }
    if (!decoded || decoded === '.' || decoded === '..' || /[\x00-\x1f\x7f\s/\\?#]/.test(decoded)) {
      throw invalid('invalid path segment');
    }
    return encodeURIComponent(decoded);
  });

  const basePath = base.pathname.replace(/\/+$/, '');
  const dataRoot = new URL(`${basePath}/data/`, base.origin);
  const resolved = new URL(encodedSegments.join('/'), dataRoot);
  if (
    resolved.origin !== base.origin ||
    !resolved.pathname.startsWith(dataRoot.pathname) ||
    resolved.pathname.length <= dataRoot.pathname.length
  ) {
    throw invalid('escaped data directory');
  }
  return resolved;
}

async function boundedRequest<T>(
  url: URL,
  init: RequestInit,
  operation: MapOperation,
  deadlineAt: number,
  timeoutMs: number,
  fetcher: typeof fetch,
  callerSignal: AbortSignal | undefined,
  consume: (response: Response) => Promise<T>,
): Promise<T> {
  callerSignal?.throwIfAborted();
  const remainingMs = deadlineAt - performance.now();
  if (remainingMs <= 0) {
    throw new ImpactGeoUpstreamError(`Map service did not respond within ${timeoutMs / 1000} seconds. Please try again.`, {
      code: 'MAP_TIMEOUT',
      timeoutMs,
      operation,
    });
  }

  const controller = new AbortController();
  const signal = callerSignal ? AbortSignal.any([callerSignal, controller.signal]) : controller.signal;

  let timer: ReturnType<typeof setTimeout>;
  let onAbort: () => void;
  let response: Response | undefined;

  const cancellation = new Promise<never>((_resolve, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => {
      const error = new ImpactGeoUpstreamError(
        `Map service did not respond within ${timeoutMs / 1000} seconds. Please try again.`,
        { code: 'MAP_TIMEOUT', timeoutMs, operation },
      );
      controller.abort(error);
    }, remainingMs);
  });

  try {
    const request = (async () => {
      response = await fetcher(url, { ...init, redirect: 'manual', signal });
      if (signal.aborted) {
        void response.body?.cancel().catch(() => {});
        throw signal.reason;
      }
      if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400)) {
        void response.body?.cancel().catch(() => {});
        throw new ImpactGeoUpstreamError(`Map service returned unexpected redirect HTTP ${response.status}`, {
          code: 'MAP_HTTP_ERROR',
          upstreamStatus: response.status,
          operation,
        });
      }
      return consume(response);
    })();
    request.catch(() => {});
    return await Promise.race([request, cancellation]);
  } catch (error) {
    void response?.body?.cancel().catch(() => {});
    callerSignal?.throwIfAborted();
    if (error instanceof ImpactGeoUpstreamError || error instanceof ImpactGeoCoverageNotFoundError) throw error;
    const message = response ? 'Could not read the map service response.' : 'Could not connect to the map service.';
    throw new ImpactGeoUpstreamError(message, {
      code: 'MAP_NETWORK_ERROR',
      upstreamStatus: response?.status,
      operation,
    });
  } finally {
    clearTimeout(timer!);
    signal.removeEventListener('abort', onAbort!);
  }
}

export function fetchImpactGeoRaster(
  config: ScseSpatialConfig,
  params: ImpactGeoParams,
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<Response> {
  return fetchRaster(config, params, buildRasterParameters(params), fetcher, signal);
}

export function fetchScoreboardRaster(
  config: ScseSpatialConfig,
  params: ScoreboardRasterParams,
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<Response> {
  return fetchRaster(config, params, buildScoreboardRasterParameters(params), fetcher, signal);
}

async function fetchRaster(
  config: ScseSpatialConfig,
  params: Pick<ImpactGeoParams, 'indicator' | 'scenario' | 'year'>,
  parameters: Record<string, string | number>,
  fetcher: typeof fetch,
  signal?: AbortSignal,
): Promise<Response> {
  const timeoutMs = config.timeoutMs ?? MAP_TIMEOUT_MS;
  const deadlineAt = performance.now() + timeoutMs;

  const geotiffPath = await boundedRequest(
    buildRastersLookupUrl(config),
    {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        hierarchy_id: config.hierarchyId,
        parameters,
      }),
    },
    'LookupRaster',
    deadlineAt,
    timeoutMs,
    fetcher,
    signal,
    async (response) => {
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        throw new ImpactGeoUpstreamError(`Map service lookup failed with HTTP ${response.status}`, {
          code: 'MAP_HTTP_ERROR',
          upstreamStatus: response.status,
          operation: 'LookupRaster',
        });
      }
      let payload: { results?: unknown[]; total?: unknown };
      try {
        payload = (await response.json()) as { results?: unknown[]; total?: unknown };
      } catch (error) {
        if (error instanceof SyntaxError) {
          throw new ImpactGeoUpstreamError('Map service returned an invalid JSON lookup response', {
            code: 'MAP_INVALID_RESPONSE',
            operation: 'LookupRaster',
          });
        }
        throw error;
      }
      if (!payload || !Array.isArray(payload.results)) {
        throw new ImpactGeoUpstreamError('Map service returned an unexpected lookup payload', {
          code: 'MAP_INVALID_RESPONSE',
          operation: 'LookupRaster',
        });
      }
      if (payload.results.length === 0) {
        throw new ImpactGeoCoverageNotFoundError(`No map layer found for ${params.indicator} (${params.scenario}, ${params.year})`);
      }
      const total = typeof payload.total === 'number' ? payload.total : payload.results.length;
      if (total > 1 || payload.results.length > 1) {
        const ids = payload.results
          .map((entry) => (entry && typeof entry === 'object' && !Array.isArray(entry) ? (entry as { id?: unknown }).id : undefined))
          .filter((id) => id !== undefined);
        console.warn(JSON.stringify({
          event: 'map_duplicate_rasters',
          platform: config.platform,
          hierarchyId: config.hierarchyId,
          total,
          ids,
          parameters,
        }));
      }
      const first = payload.results[0];
      if (!first || typeof first !== 'object' || Array.isArray(first)) {
        throw new ImpactGeoUpstreamError('Map service returned an unexpected lookup entry', {
          code: 'MAP_INVALID_RESPONSE',
          operation: 'LookupRaster',
        });
      }
      const rawPath = (first as { geotiff_path?: unknown }).geotiff_path;
      if (rawPath === null || rawPath === undefined || rawPath === '') {
        throw new ImpactGeoCoverageNotFoundError(`Map layer has no GeoTIFF for ${params.indicator} (${params.scenario}, ${params.year})`);
      }
      if (typeof rawPath !== 'string') {
        throw new ImpactGeoUpstreamError('Map service returned a non-string geotiff_path', {
          code: 'MAP_INVALID_RESPONSE',
          operation: 'LookupRaster',
        });
      }
      return rawPath;
    },
  );

  const tiffUrl = resolveGeoTiffUrl(config.url, geotiffPath);
  return boundedRequest(
    tiffUrl,
    { method: 'GET' },
    'FetchGeoTiff',
    deadlineAt,
    timeoutMs,
    fetcher,
    signal,
    async (response) => {
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        throw new ImpactGeoUpstreamError(`Map service GeoTIFF request failed with HTTP ${response.status}`, {
          code: response.status === 404 ? 'MAP_ASSET_NOT_FOUND' : 'MAP_HTTP_ERROR',
          upstreamStatus: response.status,
          operation: 'FetchGeoTiff',
        });
      }
      const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
      if (!contentType.includes('image/tiff') && !contentType.includes('application/octet-stream')) {
        void response.body?.cancel().catch(() => {});
        throw new ImpactGeoUpstreamError('Map service returned an invalid GeoTIFF response', {
          code: 'MAP_INVALID_RESPONSE',
          operation: 'FetchGeoTiff',
        });
      }
      return response;
    },
  );
}
