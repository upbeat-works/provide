// The EU Scoreboard map as a stand-alone embed, `/embed/map`. Like a chart
// embed it carries its whole definition in the URL — `map[...]` holds one entry
// of a topic's `map.indicators` — so a case study can show a map that no topic
// saves, and a topic edit does not change a map already embedded.
import { parse } from 'qs';
import { EMBED_QUERY_OPTIONS } from '$lib/charts/chart-embed.js';

export const MAP_EMBED_UID = 'map';
export { EMBED_QUERY_OPTIONS as MAP_EMBED_QUERY_OPTIONS };

// The embed's own name for the draft topic it wraps the definition in; the
// scoreboard API keys a draft's map requests by it.
export const MAP_EMBED_SECTOR = 'preview';

/**
 * The query an embed link carries for a map indicator and selection. A raster
 * map names its scenario's GeoServer layer, which the topic keeps beside the
 * scenario rather than on the indicator, so it travels as its own parameter.
 */
export function mapEmbedParams(definition, selection = {}, scenarios = [], sector = undefined) {
  const scenario = selection.scenario?.uid;
  const rasterScenario = definition?.type === 'raster' ? scenarios.find(({ id }) => id === scenario)?.rasterName : undefined;
  return {
    map: definition,
    ...(sector && sector !== MAP_EMBED_SECTOR ? { sector } : {}),
    scenario,
    region: selection.region?.uid,
    year: selection.year?.uid,
    ...(rasterScenario ? { rasterScenario } : {}),
  };
}

/**
 * A one-indicator topic around the embedded definition: the shape the
 * scoreboard's draft (preview) requests accept, so the map loads through the
 * same validated path as the topic editor's preview.
 */
export function mapEmbedTopic(definition, { scenario, rasterScenario, year, sector }) {
  return {
    label: sector || definition.name,
    map: {
      defaultIndicator: definition.name,
      indicators: [definition],
      scenarios: [{ id: scenario, ...(rasterScenario ? { rasterName: rasterScenario } : {}) }],
      years: [Number(year)],
    },
    charts: [],
  };
}

/**
 * The definition and selection an embed URL names, or `undefined` when it is
 * missing one of them. Every map field is text (a colour ramp is a list of
 * text), so nothing needs its type restored after parsing.
 */
export function parseMapEmbed(url) {
  const { map } = parse(url.search, { ignoreQueryPrefix: true, comma: true });
  const sector = url.searchParams.get('sector')?.trim() || undefined;
  const scenario = url.searchParams.get('scenario')?.trim();
  const region = url.searchParams.get('region')?.trim();
  const year = url.searchParams.get('year')?.trim();
  const rasterScenario = url.searchParams.get('rasterScenario')?.trim() || undefined;
  if (!map || typeof map !== 'object' || Array.isArray(map) || typeof map.name !== 'string' || !map.name.trim()) return undefined;
  if (!scenario || !region || !year || !/^\d{4}$/.test(year)) return undefined;
  // `qs` reads a one-colour ramp written without `[]` as text; a ramp is a list.
  if (typeof map.colorRamp === 'string') map.colorRamp = [map.colorRamp];
  return { definition: map, scenario, region, year, rasterScenario, ...(sector ? { sector } : {}) };
}
