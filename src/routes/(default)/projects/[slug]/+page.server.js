import { error } from '@sveltejs/kit';
import { extractMetaDescription } from '$lib/content/landing-project-page.js';
import { applyProjectPageFeatureFlags } from '$lib/content/project-page-flags.js';
import { loadProjectCaseStudies, loadProjectPage } from '$lib/server/site-content.js';
import { generatePageTitle } from '$utils/meta.js';

export const load = async ({ params, fetch, parent }) => {
  const [result, parentData] = await Promise.all([loadProjectPage(params.slug, fetch), typeof parent === 'function' ? parent() : {}]);

  if (result.status === 'not-found') {
    throw error(404, 'Project page not found');
  }

  if (result.status === 'unavailable') {
    return {
      projectPage: null,
      caseStudies: [],
      contentUnavailable: true,
      title: generatePageTitle(params.slug.toUpperCase()),
    };
  }

  const projectPage = applyProjectPageFeatureFlags(result.data, {
    euScoreboard: parentData?.featureFlags?.euScoreboard === true,
  });

  const caseStudies = projectPage.caseStudies?.useCmsCaseStudies ? await loadProjectCaseStudies(fetch, projectPage.caseStudies.projectFilter) : [];
  const description = extractMetaDescription(projectPage);

  return {
    projectPage,
    caseStudies,
    headerTheme: projectPage.theme.header,
    title: generatePageTitle(projectPage.title),
    ...(description ? { description } : {}),
  };
};
