import { loadSectionsTab } from '$lib/server/methodology-content.js';

export const load = ({ fetch }) => loadSectionsTab(fetch, 'data-processing');
