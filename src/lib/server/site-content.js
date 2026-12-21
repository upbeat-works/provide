import { CMS_TIMEOUT_MS } from '$lib/requests/index.js';
import { loadContentBlock, loadContentValue } from '$lib/server/content-block.js';
import { loadFromStrapi } from '$utils/apis.js';
import { generatePageTitle } from '$utils/meta.js';
import { readTextSections } from './text-content.js';
import { parse } from 'marked';
import { LABEL_ABOUT, LABEL_CONTACT } from '$config';
import { toProjectSection } from '$lib/content/landing-project.js';
import { toAnalysisCards } from '$lib/content/landing-analysis-cards.js';
import { toProjectPage } from '$lib/content/landing-project-page.js';
import { toEuScoreboardPage } from '$lib/content/eu-scoreboard-page.js';

const EU_SCOREBOARD_PAGE_POPULATE = [
  'populate[Overview]=true',
  'populate[Method]=true',
  'populate[Scenarios][populate]=*',
  'populate[MoreData]=true',
].join('&');

export async function loadEuScoreboardPage({ fetch, request }) {
  const entry = await loadContentValue(
    'EU Scoreboard',
    () =>
      loadFromStrapi('eu-scoreboard-page', fetch, EU_SCOREBOARD_PAGE_POPULATE, undefined, {
        signal: request?.signal,
        timeoutMs: CMS_TIMEOUT_MS,
        limit: 1,
      }),
    null
  );
  return toEuScoreboardPage(entry);
}

export const PROJECT_PAGE_POPULATE = [
  'populate[HeroLogo]=true',
  'populate[Logo]=true',
  'populate[Hero]=true',
  'populate[LearnAbout][populate][Intro]=true',
  'populate[LearnAbout][populate][Highlights][populate]=*',
  'populate[Scenarios][populate][Image]=true',
  'populate[Explorer]=true',
  'populate[Tools][populate][Cards][populate][Image]=true',
  'populate[Tools][populate][Cards][populate][Logo]=true',
  'populate[CaseStudies][populate][Cards][populate][Image]=true',
  'populate[Partners][populate][Coordinator][populate][Logo]=true',
  'populate[Partners][populate][Partners][populate][Logo]=true',
].join('&');

export async function loadProjectPage(slug, fetch) {
  const block = await loadContentBlock(`project page (${slug})`, async () => {
    const entries = await loadFromStrapi('landing-project-pages', fetch, PROJECT_PAGE_POPULATE, `filters[Slug][$eq]=${encodeURIComponent(slug)}`, {
      timeoutMs: CMS_TIMEOUT_MS,
      limit: 1,
    });
    if (!Array.isArray(entries)) {
      throw new Error('Unexpected response shape for landing-project-pages');
    }
    return toProjectPage(entries[0], import.meta.env.VITE_CMS_URL);
  });

  if (block.status === 'unavailable') return { status: 'unavailable' };
  if (!block.data) return { status: 'not-found' };
  return { status: 'ready', data: block.data };
}

export const loadProjectCaseStudies = (fetch, projectFilter = '') =>
  loadContentValue(
    `project case studies (${projectFilter || 'all'})`,
    async () => {
      const filter = projectFilter ? `filters[Project][UID][$eq]=${encodeURIComponent(projectFilter)}` : undefined;
      const studies = await loadFromStrapi('case-study-dynamics', fetch, 'populate[CoverImage]=true&populate[Topics]=true', filter, {
        timeoutMs: CMS_TIMEOUT_MS,
      });
      return (studies ?? []).map((study) => ({
        city: { uid: study.Slug, label: study.Title || study.Slug },
        abstract: study.Abstract,
        category: study.Topics?.[0]?.Title,
        image: study.CoverImage ?? null,
      }));
    },
    []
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
