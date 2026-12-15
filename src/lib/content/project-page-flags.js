import { filterScoreboardAnalysisCards, isGatedScoreboardPath, mentionsGatedBrand, SPARCCLE_HERO_DESCRIPTION_WHEN_OFF, stripGatedScoreboardLinks } from '$lib/content/feature-flags.js';

function sanitizeLink(link) {
  if (!link) return null;
  if (isGatedScoreboardPath(link.href) || mentionsGatedBrand(link.label)) return null;
  return link;
}

function hasVisibleHtml(html) {
  return typeof html === 'string' && html.replace(/<[^>]*>/g, '').trim().length > 0;
}

function filterLearnAbout(learnAbout) {
  if (!learnAbout) return null;

  const introHtml = learnAbout.intro ? stripGatedScoreboardLinks(learnAbout.intro.html) : '';
  const introLink = learnAbout.intro ? sanitizeLink(learnAbout.intro.link) : null;
  const intro = learnAbout.intro && (hasVisibleHtml(introHtml) || introLink) ? { ...learnAbout.intro, html: introHtml, link: introLink } : null;

  const items = learnAbout.highlights ? (learnAbout.highlights.items ?? []).filter((item) => !mentionsGatedBrand(item?.title) && !mentionsGatedBrand(item?.description)) : [];
  const highlightsLink = learnAbout.highlights ? sanitizeLink(learnAbout.highlights.link) : null;
  const highlights = learnAbout.highlights && (items.length || highlightsLink) ? { ...learnAbout.highlights, items, link: highlightsLink } : null;

  if (!intro && !highlights) return null;
  return {
    ...learnAbout,
    intro,
    highlights,
  };
}

function filterCaseStudies(caseStudies) {
  if (!caseStudies) return null;
  const cards = (caseStudies.cards ?? []).filter((card) => !isGatedScoreboardPath(card?.href));
  if (!caseStudies.useCmsCaseStudies && cards.length === 0) return null;
  return {
    ...caseStudies,
    cards,
  };
}

function filterPartners(partners) {
  if (!partners) return null;
  const hasGatedHeaderLink = isGatedScoreboardPath(partners.linkHref) || mentionsGatedBrand(partners.linkLabel);
  const filteredPartners = (partners.partners ?? []).map((partner) => (isGatedScoreboardPath(partner?.linkUrl) ? { ...partner, linkUrl: null } : partner));
  return {
    ...partners,
    linkLabel: hasGatedHeaderLink ? '' : partners.linkLabel,
    linkHref: hasGatedHeaderLink ? '' : partners.linkHref,
    partners: filteredPartners,
  };
}

/**
 * Apply PR #127's `euScoreboard` feature flag rules to a Strapi-backed project page.
 * When OFF:
 * - Hides EU Scoreboard / SPARCCLE tool cards (and the entire Tools section if none remain).
 * - Replaces the SPARCCLE hero intro with plain European climate-risk wording.
 * - Unwraps links pointing to `/impacts/eu-scoreboard` or `/projects/sparccle` and removes gated items.
 * - Collapses empty filtered sections/cards to `null` and strips gated links in CaseStudies & Partners.
 */
export function applyProjectPageFeatureFlags(projectPage, { euScoreboard = false } = {}) {
  if (!projectPage || euScoreboard) return projectPage;

  const hero = projectPage.hero
    ? {
        ...projectPage.hero,
        introHtml: projectPage.slug === 'sparccle' ? `<p>${SPARCCLE_HERO_DESCRIPTION_WHEN_OFF}</p>` : stripGatedScoreboardLinks(projectPage.hero.introHtml),
      }
    : null;

  const learnAbout = filterLearnAbout(projectPage.learnAbout);

  const scenarios = projectPage.scenarios
    ? {
        ...projectPage.scenarios,
        link: sanitizeLink(projectPage.scenarios.link),
      }
    : null;

  const filteredTools = projectPage.tools ? filterScoreboardAnalysisCards(projectPage.tools.cards, false) : [];
  const tools = projectPage.tools && filteredTools.length ? { ...projectPage.tools, cards: filteredTools } : null;

  const caseStudies = filterCaseStudies(projectPage.caseStudies);
  const partners = filterPartners(projectPage.partners);

  return {
    ...projectPage,
    hero,
    learnAbout,
    scenarios,
    tools,
    caseStudies,
    partners,
  };
}
