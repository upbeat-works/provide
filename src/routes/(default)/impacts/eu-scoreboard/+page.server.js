import { generatePageTitle } from '$utils/meta.js';
import { LABEL_EU_SCOREBOARD } from '$config';
import { loadEuScoreboardPage } from '$lib/server/site-content.js';

export const load = async (event) => ({
  title: generatePageTitle(LABEL_EU_SCOREBOARD),
  scoreboardPage: await loadEuScoreboardPage(event),
});
