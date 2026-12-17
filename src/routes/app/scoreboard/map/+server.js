import { json } from '@sveltejs/kit';
import { loadScoreboardDefinition } from '$utils/apis.js';
import { loadMap, selectionsFromUrl } from '$routes/(default)/impacts/eu-scoreboard/controller.server.js';

export const GET = async ({ fetch, request, url }) => {
  const scoreboard = await loadScoreboardDefinition(
    fetch,
    { sector: url.searchParams.get('sector') ?? undefined, indicator: url.searchParams.get('indicator') ?? undefined },
    { signal: request?.signal }
  );
  const result = await loadMap({
    scoreboard,
    fetch,
    signal: request?.signal,
    selections: selectionsFromUrl(url),
  });
  const init = scoreboard.indicator?.type === 'raster' || result?.status !== 'ready'
    ? { headers: { 'cache-control': 'no-store' } }
    : undefined;
  return json(result, init);
};
