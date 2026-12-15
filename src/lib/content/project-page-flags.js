import { filterScoreboardAnalysisCards, isGatedScoreboardPath, mentionsGatedBrand, SPARCCLE_HERO_DESCRIPTION_WHEN_OFF, stripGatedScoreboardLinks } from '$lib/content/feature-flags.js';

function sanitizeLink(link) {
  if (!link) return null;
  if (isGatedScoreboardPath(link.href) || mentionsGatedBrand(link.label)) return null;
  return link;
}

/**
 * Apply PR #127's `euScoreboard` feature flag rules to a Strapi-backed project page.
 * When OFF:
 * - Hides EU Scoreboard / SPARCCLE tool cards (and the entire Tools section if none remain).
 * - Replaces the SPARCCLE hero intro with plain European climate-risk wording.
 * - Unwraps links pointing to `/impacts/eu-scoreboard` or `/projects/sparccle` and removes gated items.
 */
export function applyProjectPageFeatureFlags(projectPage, { euScoreboard = false } = {}) {
  if (!projectPage || euScoreboard) return projectPage;

  const hero = projectPage.hero
    ? {
        ...projectPage.hero,
        introHtml: projectPage.slug === 'sparccle' ? `<p>${SPARCCLE_HERO_DESCRIPTION_WHEN_OFF}</p>` : stripGatedScoreboardLinks(projectPage.hero.introHtml),
      }
    : null;

  const learnAbout = projectPage.learnAbout
    ? {
        ...projectPage.learnAbout,
        intro: projectPage.learnAbout.intro
          ? {
              ...projectPage.learnAbout.intro,
              html: stripGatedScoreboardLinks(projectPage.learnAbout.intro.html),
              link: sanitizeLink(projectPage.learnAbout.intro.link),
            }
          : null,
        highlights: projectPage.learnAbout.highlights
          ? {
              ...projectPage.learnAbout.highlights,
              items: (projectPage.learnAbout.highlights.items ?? []).filter((item) => !mentionsGatedBrand(item?.title) && !mentionsGatedBrand(item?.description)),
              link: sanitizeLink(projectPage.learnAbout.highlights.link),
            }
          : null,
      }
    : null;

  const scenarios = projectPage.scenarios
    ? {
        ...projectPage.scenarios,
        link: sanitizeLink(projectPage.scenarios.link),
      }
    : null;

  const filteredTools = projectPage.tools ? filterScoreboardAnalysisCards(projectPage.tools.cards, false) : [];
  const tools = projectPage.tools && filteredTools.length ? { ...projectPage.tools, cards: filteredTools } : null;

  return {
    ...projectPage,
    hero,
    learnAbout,
    scenarios,
    tools,
  };
}
