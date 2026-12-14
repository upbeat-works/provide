import { loadProjectPartners } from '$lib/server/site-content.js';
import { generatePageTitle } from '$utils/meta.js';

export const load = async (event) => ({
  partnersSection: await loadProjectPartners('rescue', event.fetch),
  title: generatePageTitle('RESCUE'),
});
