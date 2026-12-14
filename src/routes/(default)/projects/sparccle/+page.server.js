import { load as loadLanding } from '../../+page.server.js';
import { loadProjectPartners } from '$lib/server/site-content.js';
import { generatePageTitle } from '$utils/meta.js';

export const load = async (event) => {
  const [landing, partnersSection] = await Promise.all([loadLanding(event), loadProjectPartners('sparccle', event.fetch)]);
  return {
    ...landing,
    partnersSection,
    title: generatePageTitle('SPARCCLE'),
  };
};
