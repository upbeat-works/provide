import { loadContentValue } from './content-block.js';
import { loadCaseStudyLinks } from './case-study-content.js';
import { loadAvoidMeta } from '$lib/utils/apis.js';
import { generatePageTitle } from '$utils/meta.js';
import { LABEL_AVOID_IMPACTS, LABEL_FUTURE_IMPACTS } from '$config';

export async function loadExplorePage({ fetch }) {
  return { title: generatePageTitle(LABEL_FUTURE_IMPACTS), caseStudies: await loadCaseStudyLinks(fetch) };
}

export async function loadAvoidPage({ fetch }) {
  const [caseStudies, avoidMeta] = await Promise.all([loadCaseStudyLinks(fetch), loadContentValue('avoid impact data', () => loadAvoidMeta(fetch), null)]);
  return { title: generatePageTitle(LABEL_AVOID_IMPACTS), caseStudies, avoidMeta, contentUnavailable: !avoidMeta };
}
