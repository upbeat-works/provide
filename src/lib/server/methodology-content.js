import { readTextSections } from './text-content.js';
import { loadContentValue } from '$lib/server/content-block.js';
import { loadFromStrapi } from '$utils/apis.js';
import { generatePageTitle } from '$utils/meta.js';
import { kebabCase } from 'lodash-es';
import { parse } from 'marked';
import { LABEL_DOCUMENTATION } from '$config';

// The Impact tab. Its CMS content type (`impact`) stores a flat list of sections
// each tagged with an Impact and a Category; regroup them into the per-impact,
// per-category shape the page renders. First-seen order is preserved.
const CATEGORY_KEY = {
  Models: 'models',
  'Model simulations': 'simulation',
  'Data processing': 'processing',
};

export const loadImpactMethodology = ({ fetch }) =>
  loadContentValue(
    'impact',
    async () => {
      const impact = await loadFromStrapi('impact', fetch);
      const title = generatePageTitle(LABEL_DOCUMENTATION);

      const sections = impact.Sections;
      if (!sections.length) {
        console.warn('No impact sections found. This is likely a Strapi issue. Check if you have rights to access the data.');
        return { title, methodology: [] };
      }

      const order = [];
      const byImpact = new Map();
      for (const { Impact, Category, Title, Text } of sections) {
        const impactTitle = (Impact ?? '').trim();
        const key = CATEGORY_KEY[Category];
        if (!impactTitle || !key) continue;
        if (!byImpact.has(impactTitle)) {
          byImpact.set(impactTitle, {
            title: impactTitle,
            slug: kebabCase(impactTitle),
            models: [],
            simulation: [],
            processing: [],
          });
          order.push(impactTitle);
        }
        const section = await loadContentValue(
          'impact section',
          () => {
            const itemTitle = (Title ?? '').trim();
            return { slug: kebabCase(itemTitle), title: itemTitle, description: parse(Text ?? '') };
          },
          { unavailable: true }
        );
        if (section.unavailable || (section.title && section.description)) {
          byImpact.get(impactTitle)[key].push(section);
        }
      }

      return { title, methodology: order.map((k) => byImpact.get(k)) };
    },
    { title: generatePageTitle(LABEL_DOCUMENTATION), methodology: [], contentUnavailable: true }
  );

// Shared loader for the flat methodology tabs (Models, Data processing): fetch a
// single type whose `Sections` is a list of {Title, Text} and shape it for render.
export function loadSectionsTab(fetch, endpoint) {
  return loadContentValue(
    endpoint,
    async () => {
      const entry = await loadFromStrapi(endpoint, fetch);
      const sections = await readTextSections(`${endpoint} section`, entry.Sections);
      return { title: generatePageTitle(LABEL_DOCUMENTATION), sections };
    },
    { title: generatePageTitle(LABEL_DOCUMENTATION), sections: [], contentUnavailable: true }
  );
}
