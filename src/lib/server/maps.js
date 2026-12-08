import { error } from '@sveltejs/kit';
import { HEAVY_TIMEOUT_MS, requestJson } from '$lib/requests/index.js';
import { catalogApiUrl } from '$utils/apis.js';
import { MAP_EMBED_SECTOR, mapEmbedTopic } from '$lib/maps/map-embed.js';
import { scoreboardCountry } from '../../../api/scoreboard/countries.ts';
import { validateTopic } from '../../../api/scoreboard/topics.js';

function reportFailure(operation, reason) {
  console.error('Map request failed', { operation, reasonName: reason instanceof Error ? reason.name : typeof reason, status: reason?.status });
}

/**
 * The one-indicator topic an embedded map loads through, checked against the
 * topic schema first, so a link with a broken definition fails as a bad
 * request — before anything is fetched — rather than as missing data.
 */
export function mapEmbedTopicOrFail(definition, selection) {
  if (selection.region !== undefined && selection.region !== 'all' && !scoreboardCountry(selection.region)) {
    error(400, 'Unknown scoreboard region');
  }
  const topic = mapEmbedTopic(definition, selection);
  try {
    validateTopic(topic);
  } catch (reason) {
    error(400, reason.message);
  }
  return topic;
}

/** Loads an embedded map from its topic, as a chart embed loads from its definition. */
export async function loadMapFromTopic({ topic, scenario, region, year, fetch, signal }) {
  const definition = topic.map.indicators[0];
  const query = new URLSearchParams({ sector: MAP_EMBED_SECTOR, indicator: definition.name, scenario, region, year });
  try {
    return await requestJson(`${catalogApiUrl('scoreboard/map')}?${query}`, {
      fetch,
      signal,
      timeoutMs: HEAVY_TIMEOUT_MS,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(topic),
    });
  } catch (reason) {
    signal?.throwIfAborted();
    if (reason?.name === 'AbortError') throw reason;
    if (reason?.status >= 400 && reason?.status < 500) error(reason.status, reason.message);
    reportFailure('load-map-definition', reason);
    return { status: 'error', values: [], metadata: null, error: 'Map data could not be loaded.' };
  }
}
