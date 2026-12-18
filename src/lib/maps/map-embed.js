// The EU Scoreboard map as a stand-alone embed, `/embed/map`. Like a chart
// embed it carries its whole definition in the URL — `map[...]` holds one entry
// of a topic's `map.indicators` — so a case study can show a map that no topic
// saves, and a topic edit does not change a map already embedded.
import { error } from '@sveltejs/kit';
import { parse } from 'qs';
import { EMBED_QUERY_OPTIONS } from '$lib/charts/chart-embed.js';
import { DEFAULT_BIN_SCENARIOS } from '../../../api/scoreboard/bins.ts';

export const MAP_EMBED_UID = 'map';
export { EMBED_QUERY_OPTIONS as MAP_EMBED_QUERY_OPTIONS };

// The embed's own name for the draft topic it wraps the definition in; the
// scoreboard API keys a draft's map requests by it.
export const MAP_EMBED_SECTOR = 'preview';

const anchorIds = new Set(Object.values(DEFAULT_BIN_SCENARIOS).map(({ scenario }) => scenario));

export function mapEmbedParams(definition, selection = {}, scenarios = [], sector = undefined) {
  const scenario = selection.scenario?.uid;
  const layers = definition?.type === 'raster' ? scenarios : [];
  const rasterScenario = layers.find(({ id }) => id === scenario)?.rasterName;
  const rasterAliases = layers
    .filter(({ id, rasterName }) => id !== scenario && rasterName && anchorIds.has(id))
    .map(({ id, rasterName }) => [id, rasterName]);
  return {
    map: definition,
    ...(sector && sector !== MAP_EMBED_SECTOR ? { sector } : {}),
    scenario,
    region: selection.region?.uid,
    year: selection.year?.uid,
    ...(rasterScenario ? { rasterScenario } : {}),
    ...(rasterAliases.length ? { rasterAliases: Object.fromEntries(rasterAliases) } : {}),
  };
}

/**
 * A one-indicator topic around the embedded definition: the shape the
 * scoreboard's draft (preview) requests accept, so the map loads through the
 * same validated path as the topic editor's preview.
 */
export function mapEmbedTopic(definition, { scenario, rasterScenario, rasterAliases = {}, year, sector }) {
  const anchors = Object.entries(rasterAliases).map(([id, rasterName]) => ({ id, rasterName }));
  return {
    label: sector || definition.name,
    map: {
      defaultIndicator: definition.name,
      indicators: [definition],
      scenarios: [{ id: scenario, ...(rasterScenario ? { rasterName: rasterScenario } : {}) }, ...anchors],
      years: [Number(year)],
    },
    charts: [],
  };
}

function validateRasterAliases(searchParams, scenario, aliases = {}) {
  if (!aliases || typeof aliases !== 'object' || Array.isArray(aliases)) error(400, 'rasterAliases must be an object');
  // qs can silently drop or shorten malformed keys, changing the colour scale.
  const keys = [];
  for (const key of searchParams.keys()) {
    if (key.startsWith('[rasterAliases]')) error(400, 'Invalid raster aliases');
    if (key === 'rasterAliases' || key.startsWith('rasterAliases[')) keys.push(key);
  }
  const entries = Object.entries(aliases);
  if (keys.length !== entries.length) error(400, 'Invalid raster aliases');
  for (const [id, name] of entries) {
    if (!anchorIds.has(id) || id === scenario || !keys.includes(`rasterAliases[${id}]`)) error(400, 'Invalid raster alias ID');
    if (typeof name !== 'string' || !name.trim()) error(400, 'Raster aliases must be nonempty strings');
  }
}

/**
 * The definition and selection an embed URL names, or `undefined` when it is
 * missing one of them. Every map field is text (a colour ramp is a list of
 * text), so nothing needs its type restored after parsing.
 */
export function parseMapEmbed(url) {
  const { map, rasterAliases } = parse(url.search, { ignoreQueryPrefix: true, comma: true });
  const sector = url.searchParams.get('sector')?.trim() || undefined;
  const scenario = url.searchParams.get('scenario')?.trim();
  const region = url.searchParams.get('region')?.trim();
  const year = url.searchParams.get('year')?.trim();
  const rasterScenario = url.searchParams.get('rasterScenario')?.trim() || undefined;
  if (!map || typeof map !== 'object' || Array.isArray(map) || typeof map.name !== 'string' || !map.name.trim()) return undefined;
  if (!scenario || !region || !year || !/^\d{4}$/.test(year)) return undefined;
  if (map.type === 'raster') validateRasterAliases(url.searchParams, scenario, rasterAliases);
  // `qs` reads a one-colour ramp written without `[]` as text; a ramp is a list.
  if (typeof map.colorRamp === 'string') map.colorRamp = [map.colorRamp];
  return {
    definition: map, scenario, region, year, rasterScenario,
    ...(map.type === 'raster' && rasterAliases ? { rasterAliases } : {}),
    ...(sector ? { sector } : {}),
  };
}
