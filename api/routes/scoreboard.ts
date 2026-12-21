import { Hono, type Context } from 'hono';
import type { Env } from '../types';
import { instances } from '../instances';
import { createPlatform } from '../platform';
import { readScoreboardMapSeries } from '../views/scoreboard';
import { getScoreboard, previewScoreboard, SCOREBOARD_INSTANCE } from '../scoreboard/controller.js';
import { mapBoundaryLevel } from '../scoreboard/choices.js';
import { SCOREBOARD_COUNTRIES, scoreboardCountry } from '../scoreboard/countries';
import { loadRegionalBoundaries, type NutsLevel } from '../scoreboard/boundaries';
import { aggregatedCountryMapResult, rankingMapResult, regionalMapResult } from '../scoreboard/maps';
import {
  gridMax,
  gridMin,
  loadMapWithBinBounds,
  resolveBinPolicy,
  valuesMax,
  valuesMin,
} from '../scoreboard/bins';
import { emptyRasterMapResult, rasterMapResult } from '../scoreboard/rasters';
import { definitionGroupingError, loadScoreboardChart } from '../scoreboard/charts';
import type { Definition, RasterMapIndicator, Selection } from '../scoreboard/types';
import {
  fetchScoreboardRaster,
  ImpactGeoConfigurationError,
  ImpactGeoCoverageNotFoundError,
  ImpactGeoUpstreamError,
  scoreboardSpatialConfig,
} from '../views/impact-geo';

const scoreboard = new Hono<Env>();

async function requestScoreboard(c: Context<Env>) {
  if (c.req.method !== 'POST') return getScoreboard(c.req.query('sector'), c.req.query('indicator'));
  c.header('Cache-Control', 'no-store');
  try {
    return previewScoreboard(await c.req.json(), c.req.query('indicator'));
  } catch (reason) {
    return c.json({ error: reason instanceof Error ? reason.message : 'Invalid preview JSON' }, 400);
  }
}

function source(c: Context<Env>) {
  const instance = instances.find(({ slug }) => slug === SCOREBOARD_INSTANCE);
  if (!instance) throw new Error('Scoreboard source unavailable');
  return createPlatform(instance, c.env.IXMP4_USERNAME, c.env.IXMP4_PASSWORD);
}

function selectionFromRequest(c: Context<Env>): Selection | null {
  const scenario = c.req.query('scenario');
  const region = c.req.query('region');
  const year = c.req.query('year');
  if (!scenario || !region || !year || !/^\d{4}$/.test(year)) return null;
  return { scenario, region, year: Number(year) };
}

function failure(c: Context<Env>, message: string, reason: unknown) {
  if (c.req.raw.signal.aborted) return c.body(null, 499);
  console.error(message, { path: c.req.path, sector: c.req.query('sector'), reasonName: reason instanceof Error ? reason.name : typeof reason });
  return c.json({ error: message }, 502);
}

function validRasterIndicator(indicator: RasterMapIndicator) {
  return typeof indicator.indicator === 'string' && indicator.indicator.trim().length > 0;
}

scoreboard.on(['GET', 'POST'], '/definition', async (c) => {
  c.header('Cache-Control', 'no-store');
  const definition = await requestScoreboard(c);
  if (definition instanceof Response) return definition;
  return c.json(definition);
});

scoreboard.on(['GET', 'POST'], '/charts/:chartId', async (c) => {
  const scoreboard = await requestScoreboard(c);
  if (scoreboard instanceof Response) return scoreboard;
  const { charts, decimals } = scoreboard;
  const rawDefinition = charts.find(({ chartId }) => chartId === c.req.param('chartId')) as Definition | undefined;
  if (!rawDefinition) return c.json({ error: 'Chart not found' }, 404);
  const definition = rawDefinition.decimals !== undefined || decimals === undefined ? rawDefinition : { ...rawDefinition, decimals };
  const selection = selectionFromRequest(c);
  if (!selection) return c.json({ error: 'scenario, region and a four-digit year are required' }, 400);
  const groupingError = definitionGroupingError(definition);
  if (groupingError) return c.json({ error: groupingError }, 400);
  try {
    return c.json(await loadScoreboardChart(await source(c), c.env.DB, definition, selection));
  } catch (reason) {
    return failure(c, 'Chart data unavailable', reason);
  }
});

scoreboard.on(['GET', 'POST'], '/map', async (c) => {
  const sector = c.req.query('sector');
  const indicatorName = c.req.query('indicator');
  const scenario = c.req.query('scenario');
  const region = c.req.query('region');
  const yearText = c.req.query('year');
  if (!sector || !indicatorName || !scenario || !region || !yearText || !/^\d{4}$/.test(yearText)) {
    return c.json({ error: 'sector, indicator, scenario, region and a four-digit year are required' }, 400);
  }
  const scoreboard = await requestScoreboard(c);
  if (scoreboard instanceof Response) return scoreboard;
  const { map, indicator, sectors } = scoreboard;
  if (!sectors.some(({ uid }) => uid === sector)) return c.json({ error: 'Invalid scoreboard map selection' }, 400);
  const country = scoreboardCountry(region);
  const year = Number(yearText);
  const validIndicator = map.indicators.some(({ name }) => name === indicatorName);
  const scenarioDefinition = map.scenarios.find(({ id }) => id === scenario);
  if (!validIndicator || !scenarioDefinition || (!country && region !== 'all') || !map.years.includes(year)) {
    return c.json({ error: 'Invalid scoreboard map selection' }, 400);
  }
  const policy = resolveBinPolicy(sector, indicator.name, scoreboard.sector.label);
  const isIgnoredAnchorAbort = (reason: unknown) =>
    c.req.raw.signal.aborted || (reason instanceof Error && reason.name === 'AbortError');

  if (indicator.type === 'raster') {
    if (!country) return c.json({ status: 'unavailable', values: [], metadata: null });
    if (!validRasterIndicator(indicator)) return c.json({ error: 'Invalid scoreboard map configuration' }, 400);
    c.header('cache-control', 'no-store');
    let config;
    try {
      config = scoreboardSpatialConfig(c.env);
    } catch (reason) {
      if (reason instanceof ImpactGeoConfigurationError) return c.json({ error: reason.message }, 503);
      return failure(c, 'Map data unavailable', reason);
    }
    const resolveRasterScenario = (targetScenario: string, fallbackRasterName?: string) =>
      map.scenarios.find(({ id }) => id === targetScenario)?.rasterName ?? fallbackRasterName ?? targetScenario;
    const loadRaster = async (targetScenario: string, targetYear: number, requestSignal: AbortSignal, fallbackRasterName?: string) => {
      const raster = await fetchScoreboardRaster(config, {
        indicator: indicator.indicator,
        country: country.name,
        scenario: resolveRasterScenario(targetScenario, fallbackRasterName),
        year: targetYear,
      }, fetch, requestSignal);
      return rasterMapResult(raster, indicator);
    };
    try {
      const { result, binBounds } = await loadMapWithBinBounds({
        policy,
        currentScenario: scenario,
        currentYear: year,
        signal: c.req.raw.signal,
        loadMain: () => loadRaster(scenario, year, c.req.raw.signal),
        loadAnchor: async (anchor, anchorSignal) => {
          try {
            return await loadRaster(anchor.scenario, anchor.year, anchorSignal, anchor.rasterName);
          } catch (reason) {
            if (reason instanceof ImpactGeoCoverageNotFoundError) return emptyRasterMapResult(indicator);
            throw reason;
          }
        },
        isReady: (item) => item.status === 'ready',
        extractMin: (item) => gridMin(item.grid),
        extractMax: (item) => gridMax(item.grid),
        anchorCacheKey: (kind, anchor) =>
          JSON.stringify([
            'raster',
            config.url,
            config.platform,
            config.hierarchyId,
            indicator.indicator,
            country.name,
            resolveRasterScenario(anchor.scenario, anchor.rasterName),
            kind,
            anchor.scenario,
            anchor.year,
          ]),
        onAnchorError: (anchor, reason) => {
          if (isIgnoredAnchorAbort(reason) || reason instanceof ImpactGeoCoverageNotFoundError) return;
          const upstream = reason instanceof ImpactGeoUpstreamError
            ? { code: reason.code, operation: reason.operation, upstreamStatus: reason.upstreamStatus }
            : {};
          console.warn('Scoreboard raster bin anchor unavailable', {
            sector,
            indicator: indicator.name,
            anchor,
            reasonName: reason instanceof Error ? reason.name : typeof reason,
            ...upstream,
          });
        },
      });
      return c.json(binBounds ? { ...result, binBounds } : result);
    } catch (reason) {
      if (c.req.raw.signal.aborted) return c.body(null, 499);
      if (reason instanceof ImpactGeoCoverageNotFoundError) {
        return c.json(emptyRasterMapResult(indicator));
      }
      if (reason instanceof ImpactGeoUpstreamError) {
        console.error('Map data unavailable', {
          path: c.req.path,
          sector: c.req.query('sector'),
          reasonName: reason.name,
          code: reason.code,
          operation: reason.operation,
          upstreamStatus: reason.upstreamStatus,
        });
        return c.json({ error: 'Map data unavailable' }, reason.code === 'MAP_TIMEOUT' ? 504 : 502);
      }
      return failure(c, 'Map data unavailable', reason);
    }
  }
  if (indicator.type !== 'choropleth' || !indicator.level) return c.json({ error: 'Unsupported scoreboard map type' }, 400);
  if (typeof indicator.variable !== 'string' || indicator.variable.trim().length === 0) {
    return c.json({ error: 'Invalid scoreboard map configuration' }, 400);
  }
  try {
    const level = mapBoundaryLevel(indicator, region);
    const aggregateCountry = level === 'NUTS0' && indicator.aggregate === 'sum';
    const queryLevel = aggregateCountry ? indicator.level : level;
    let targetRegions: string[];
    if (level === 'NUTS0' && !aggregateCountry) {
      targetRegions = SCOREBOARD_COUNTRIES.map(({ name }) => name);
    } else {
      const boundaries = await loadRegionalBoundaries(level === 'NUTS0' ? undefined : country?.code, queryLevel as NutsLevel);
      targetRegions = [...new Set(boundaries.features.flatMap(({ properties }) => (typeof properties?.NUTS_ID === 'string' ? [properties.NUTS_ID] : [])))];
    }
    const toResult = aggregateCountry ? aggregatedCountryMapResult : regionalMapResult;
    if (!targetRegions.length) return c.json(toResult([], indicator, scenario, year));
    const platform = await source(c);
    const loadChoropleth = async (targetScenario: string, targetYear: number) => {
      const rows = await readScoreboardMapSeries(platform, indicator, { scenario: targetScenario, regions: targetRegions, year: targetYear });
      return toResult(rows, indicator, targetScenario, targetYear);
    };
    const model = ('model' in indicator && typeof indicator.model === 'string') ? indicator.model : '';
    const { result, binBounds } = await loadMapWithBinBounds({
      policy,
      currentScenario: scenario,
      currentYear: year,
      signal: c.req.raw.signal,
      loadMain: () => loadChoropleth(scenario, year),
      loadAnchor: (anchor) => loadChoropleth(anchor.scenario, anchor.year),
      isReady: (item) => item.status === 'ready',
      extractMin: (item) => valuesMin(item.values),
      extractMax: (item) => valuesMax(item.values),
      extractUnit: (item) => item.metadata?.unit,
      anchorCacheKey: (kind, anchor) =>
        JSON.stringify([
          'choropleth',
          indicator.variable,
          model,
          indicator.unit ?? '',
          level,
          queryLevel,
          aggregateCountry ? 'sum' : '',
          region,
          kind,
          anchor.scenario,
          anchor.year,
        ]),
      onAnchorError: (anchor, reason) => {
        if (isIgnoredAnchorAbort(reason)) return;
        console.warn('Scoreboard choropleth bin anchor unavailable', { sector, indicator: indicator.name, anchor, reasonName: reason instanceof Error ? reason.name : typeof reason });
      },
      onUnitMismatch: (anchor, detail) => {
        console.warn('Scoreboard choropleth bin anchor unit mismatch', { sector, indicator: indicator.name, anchor, ...detail });
      },
    });
    return c.json(binBounds ? { ...result, binBounds } : result);
  } catch (reason) {
    return failure(c, 'Map data unavailable', reason);
  }
});

scoreboard.on(['GET', 'POST'], '/ranking', async (c) => {
  const sector = c.req.query('sector');
  const scenario = c.req.query('scenario');
  const yearText = c.req.query('year');
  if (!sector || !scenario || !yearText || !/^\d{4}$/.test(yearText)) {
    return c.json({ error: 'sector, scenario and a four-digit year are required' }, 400);
  }
  const scoreboard = await requestScoreboard(c);
  if (scoreboard instanceof Response) return scoreboard;
  const { map, sectors } = scoreboard;
  if (!sectors.some(({ uid }) => uid === sector)) return c.json({ error: 'Invalid scoreboard ranking selection' }, 400);
  const year = Number(yearText);
  const scenarioDefinition = map.scenarios.find(({ id }) => id === scenario);
  if (!scenarioDefinition || !map.years.includes(year)) {
    return c.json({ error: 'Invalid scoreboard ranking selection' }, 400);
  }
  const ranking = map.ranking;
  if (!ranking) return c.json({ status: 'unavailable', values: [], metadata: null });
  try {
    const regions = SCOREBOARD_COUNTRIES.map(({ name }) => name);
    const platform = await source(c);
    const rows = await readScoreboardMapSeries(platform, ranking, { scenario, regions, year });
    return c.json(rankingMapResult(rows, ranking, scenario, year));
  } catch (reason) {
    return failure(c, 'Ranking data unavailable', reason);
  }
});

export { scoreboard };
