import { CMS_TIMEOUT_MS } from '$lib/requests/index.js';
import { loadContentValue } from '$lib/server/content-block.js';
import { loadFromStrapi } from '$utils/apis.js';
import { generatePageTitle } from '$utils/meta.js';
import { readTextSections } from './text-content.js';
import { parse } from 'marked';
import { LABEL_ABOUT, LABEL_CONTACT } from '$config';
import { toProjectSection } from '$lib/content/landing-project.js';
import { toAnalysisCards } from '$lib/content/landing-analysis-cards.js';
import { toPartnersSection } from '$lib/content/landing-partners.js';

export const PARTNERS_POPULATE = 'populate[Block][populate][Coordinator][populate][Logo]=true&populate[Block][populate][Partners][populate][Logo]=true';

export const loadProjectPartners = (slug, fetch) =>
  loadContentValue(
    `project partners (${slug})`,
    async () => {
      const entries = await loadFromStrapi('landing-partner-sections', fetch, PARTNERS_POPULATE, `filters[Slug][$eq]=${encodeURIComponent(slug)}`, {
        timeoutMs: CMS_TIMEOUT_MS,
      });
      const entry = Array.isArray(entries) ? entries[0] : entries;
      return toPartnersSection(entry, import.meta.env.VITE_CMS_URL);
    },
    null
  );

export const loadAboutPage = ({ fetch }) =>
  loadContentValue(
    'about',
    async () => {
      const data = await loadFromStrapi('about', fetch);
      const { Section } = data;

      const title = generatePageTitle(LABEL_ABOUT);

      return {
        content: await readTextSections('about section', Section),
        title,
      };
    },
    { title: generatePageTitle(LABEL_ABOUT), content: [], contentUnavailable: true }
  );

export const loadContactPage = ({ fetch }) =>
  loadContentValue(
    'contact',
    async () => {
      const data = await loadFromStrapi('contact', fetch);
      const { Contact } = data;

      const title = generatePageTitle(LABEL_CONTACT);

      return {
        text: parse(Contact),
        title,
      };
    },
    { title: generatePageTitle(LABEL_CONTACT), text: '', contentUnavailable: true }
  );

export const loadIssuesPage = ({ fetch }) =>
  loadContentValue(
    'issue',
    async () => {
      const data = await loadFromStrapi('issue', fetch);
      const { Issues } = data;

      return {
        issues: await readTextSections(
          'issue section',
          Issues.map(({ Title, Description }) => ({ Title, Text: Description }))
        ),
      };
    },
    { issues: [], contentUnavailable: true }
  );

export const loadHomepage = async ({ fetch }) => {
  const [caseStudies, projectSection, analysisCards] = await Promise.all([
    loadContentValue(
      'homepage case studies',
      async () => {
        const studies = await loadFromStrapi('case-study-dynamics', fetch, 'populate[CoverImage]=true&populate[Topics]=true');
        return studies.map((study) => ({
          city: { uid: study.Slug, label: study.Slug },
          abstract: study.Abstract,
          category: study.Topics?.[0]?.Title,
          image: study.CoverImage ?? null,
        }));
      },
      []
    ),
    loadContentValue(
      'homepage project',
      async () => {
        const project = await loadFromStrapi('landing-project', fetch, 'populate[Intro]=true&populate[Highlights][populate]=*');
        return toProjectSection(project);
      },
      null
    ),
    loadContentValue(
      'homepage analysis',
      async () => {
        const cards = await loadFromStrapi('landing-analysis-cards', fetch, 'populate[Image]=true');
        return toAnalysisCards(cards, import.meta.env.VITE_CMS_URL);
      },
      []
    ),
  ]);

  return { caseStudies, projectSection, analysisCards };
};
