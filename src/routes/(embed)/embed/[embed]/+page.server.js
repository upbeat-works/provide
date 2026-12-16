import { EMBED_UID } from '$lib/charts/chart-embed.js';
import { loadChartFromDefinition } from '$lib/server/charts.js';
import { MAP_EMBED_UID, parseMapEmbed } from '$lib/maps/map-embed.js';
import { loadMapFromTopic, mapEmbedTopicOrFail } from '$lib/server/maps.js';
import { loadScenarioLabels } from '$lib/server/catalog-content.js';
import { parse } from 'qs';

const option = (uid, label = uid) => ({ uid, label });

async function loadMapEmbed({ fetch, request, url }) {
  const embed = parseMapEmbed(url);
  if (!embed) return { map: undefined };
  const { definition, scenario, rasterScenario, region, year, sector } = embed;
  const signal = request?.signal;
  const topic = mapEmbedTopicOrFail(definition, { scenario, rasterScenario, region, year, sector });
  const [result, labels] = await Promise.all([
    loadMapFromTopic({ topic, scenario, region, year, fetch, signal }),
    loadScenarioLabels(fetch, { ids: [scenario], signal }),
  ]);
  return {
    map: {
      definition,
      topic,
      result,
      selection: { scenario: option(scenario, labels[scenario]), region: option(region, region === 'all' ? 'Europe' : region), year: option(year) },
    },
  };
}

export const load = async ({ fetch, params, request, url }) => {
  if (params.embed === MAP_EMBED_UID) return loadMapEmbed({ fetch, request, url });
  if (params.embed !== EMBED_UID) return {};
  const instance = url.searchParams.get('instance');
  const scenario = url.searchParams.get('scenario');
  const region = url.searchParams.get('region');
  const year = url.searchParams.get('year');
  const selections = { scenario, region, year };
  const selection = Object.fromEntries(Object.entries(selections).map(([key, uid]) => [key, uid ? { uid, label: uid } : null]));
  const { chart } = parse(url.search, { ignoreQueryPrefix: true, comma: true });
  if (!instance || chart === undefined || Object.values(selection).some((value) => !value) || !/^\d{4}$/.test(year)) return { chart: undefined, instance, selection };
  if (typeof chart?.decimals === 'string' && /^\d+$/.test(chart.decimals)) chart.decimals = Number(chart.decimals);
  if (chart?.hideInEuropeView === 'true') chart.hideInEuropeView = true;
  if (chart?.hideInEuropeView === 'false') chart.hideInEuropeView = false;
  if (chart?.showOnlyInEuropeView === 'true') chart.showOnlyInEuropeView = true;
  if (chart?.showOnlyInEuropeView === 'false') chart.showOnlyInEuropeView = false;
  return { chart: await loadChartFromDefinition({ definition: chart, instance, fetch, selections, signal: request?.signal }), instance, selection };
};
