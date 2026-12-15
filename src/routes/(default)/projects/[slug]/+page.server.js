import { error } from '@sveltejs/kit';
import { loadProjectCaseStudies, loadProjectPage } from '$lib/server/site-content.js';
import { generatePageTitle } from '$utils/meta.js';

export const load = async ({ params, fetch }) => {
  const projectPage = await loadProjectPage(params.slug, fetch);
  if (!projectPage) {
    throw error(404, 'Project page not found');
  }

  const caseStudies = projectPage.caseStudies?.useCmsCaseStudies ? await loadProjectCaseStudies(fetch, projectPage.caseStudies.projectFilter) : [];

  return {
    projectPage,
    caseStudies,
    headerTheme: projectPage.theme.header,
    title: generatePageTitle(projectPage.title),
  };
};
