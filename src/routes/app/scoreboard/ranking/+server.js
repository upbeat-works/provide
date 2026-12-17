import { json } from '@sveltejs/kit';
import { loadScoreboardDefinition } from '$utils/apis.js';
import { loadRanking, selectionsFromUrl } from '$routes/(default)/impacts/eu-scoreboard/controller.server.js';

export const GET = async ({ fetch, request, url }) =>
  json(
    await loadRanking({
      scoreboard: await loadScoreboardDefinition(fetch, { sector: url.searchParams.get('sector') ?? undefined }, { signal: request?.signal }),
      fetch,
      signal: request?.signal,
      selections: selectionsFromUrl(url),
    })
  );
