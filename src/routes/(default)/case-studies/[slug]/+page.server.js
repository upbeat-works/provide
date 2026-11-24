import { error } from '@sveltejs/kit';
import { loadCaseStudyPage } from '$lib/server/case-study-content.js';

export async function load({ fetch, params, request }) {
  const content = await loadCaseStudyPage({ fetch, slug: params.slug, signal: request?.signal });
  if (content.status === 'not-found') error(404, { message: 'No case study available for this slug' });
  if (content.status === 'unavailable') return { caseStudy: null, caseStudies: [], contentUnavailable: true };
  return content.data;
}
