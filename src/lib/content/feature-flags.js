import { parse } from 'marked';
import { PATH_EU_SCOREBOARD, PATH_IMPACT, PATH_PROJECTS, PATH_SPARCCLE } from '$config';

export const DEFAULT_ALT_TEXT = Object.freeze({
  homeHeroTextWhenOff: 'Compare scenarios, explore climate risks, and export evidence for your reports.',
  homeProjectIntroWhenOff:
    'This platform brings together research from **PROVIDE**, a Horizon Europe consortium developing faster ways to project climate impacts and analyse overshoot pathways, alongside contributing research projects adding further models, scenarios, and sectors. Together, these projects contribute the datasets, methods, and documentation that power the charts and maps you see here.',
  aboutSparccleTextWhenOff: 'Additional partner projects and regional climate risk datasets are being integrated into the dashboard.',
  sparccleHeroTextWhenOff: 'Explore climate risk projections across Europe and compare how different scenarios shape future impacts across regions and timeframes.',
});

const GATED_PREFIXES = [`/${PATH_PROJECTS}/${PATH_SPARCCLE}`, `/${PATH_IMPACT}/${PATH_EU_SCOREBOARD}`].map((path) => path.toLowerCase());
const GATED_MENTION_RE = /\b(?:sparccle|eu\s+scoreboard)\b/i;
const ANCHOR_RE = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
const HREF_RE = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i;
const HEADING_RE = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;

export function resolveAltText(value, fallback) {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

/**
 * Return true when `url` targets `/projects/sparccle` or `/impacts/eu-scoreboard`
 * (including subpaths, query strings, hashes, or absolute URLs).
 */
export function isGatedScoreboardPath(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed, 'https://placeholder.invalid');
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const pathname = parsed.pathname.toLowerCase().replace(/\/+$/, '');
    return GATED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  } catch {
    return false;
  }
}

/**
 * Unwrap HTML `<a>` tags targeting gated SPARCCLE / EU Scoreboard routes while
 * preserving the readable text and leaving unrelated links intact.
 */
export function stripGatedScoreboardLinks(html) {
  if (typeof html !== 'string' || !html) return html;
  return html.replace(ANCHOR_RE, (fullMatch, attrs, inner) => {
    const hrefMatch = attrs.match(HREF_RE);
    const href = hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3];
    return isGatedScoreboardPath(href) ? inner : fullMatch;
  });
}

function mentionsGatedBrand(text) {
  return typeof text === 'string' && GATED_MENTION_RE.test(text);
}

export function filterScoreboardAnalysisCards(cards = [], euScoreboardEnabled = false) {
  if (!Array.isArray(cards)) return [];
  if (euScoreboardEnabled) return cards;
  return cards.filter(
    (card) =>
      !isGatedScoreboardPath(card?.path) && !mentionsGatedBrand(card?.project) && !mentionsGatedBrand(card?.dataSource) && !mentionsGatedBrand(card?.description) && !mentionsGatedBrand(card?.imageAlt)
  );
}

function sanitizeProjectCard(card) {
  if (!card) return card;
  return {
    ...card,
    text: stripGatedScoreboardLinks(card.text),
    link: card.link && isGatedScoreboardPath(card.link.url) ? null : card.link,
  };
}

export function sanitizeProjectSection(projectSection, euScoreboardEnabled = false, featureFlags = undefined) {
  if (!projectSection || euScoreboardEnabled) return projectSection;

  const altIntroMarkdown = resolveAltText(featureFlags?.homeProjectIntroWhenOff, DEFAULT_ALT_TEXT.homeProjectIntroWhenOff);
  const intro = projectSection.intro
    ? {
        ...projectSection.intro,
        text: stripGatedScoreboardLinks(parse(altIntroMarkdown)),
        link: projectSection.intro.link && isGatedScoreboardPath(projectSection.intro.link.url) ? null : projectSection.intro.link,
      }
    : projectSection.intro;

  return {
    ...projectSection,
    intro,
    highlights: sanitizeProjectCard(projectSection.highlights),
  };
}

/**
 * Replace any heading subsection naming SPARCCLE or EU Scoreboard with neutral
 * Strapi-configured alternative text, and unwrap any remaining gated links.
 */
export function sanitizeAboutHtml(html, euScoreboardEnabled = false, featureFlags = undefined) {
  if (typeof html !== 'string' || !html || euScoreboardEnabled) return html;

  const replacement = stripGatedScoreboardLinks(parse(resolveAltText(featureFlags?.aboutSparccleTextWhenOff, DEFAULT_ALT_TEXT.aboutSparccleTextWhenOff)));
  const headings = [...html.matchAll(HEADING_RE)].map((match) => ({
    index: match.index,
    level: Number(match[1]),
    plainText: match[2].replace(/<[^>]+>/g, '').trim(),
  }));

  let output = '';
  let cursor = 0;
  for (let i = 0; i < headings.length; i++) {
    const heading = headings[i];
    if (heading.index < cursor || !mentionsGatedBrand(heading.plainText)) continue;

    output += html.slice(cursor, heading.index);
    const nextPeer = headings.slice(i + 1).find((candidate) => candidate.level <= heading.level);
    cursor = nextPeer ? nextPeer.index : html.length;
    output += replacement;
  }
  output += html.slice(cursor);

  return stripGatedScoreboardLinks(output);
}

export function sanitizeAboutBlocks(blocks = [], euScoreboardEnabled = false, featureFlags = undefined) {
  if (!Array.isArray(blocks) || euScoreboardEnabled) return blocks;
  return blocks
    .filter((block) => block?.status !== 'ready' || !mentionsGatedBrand(block.data?.title))
    .map((block) => {
      if (block?.status !== 'ready') return block;
      return {
        ...block,
        data: {
          ...block.data,
          content: sanitizeAboutHtml(block.data.content, false, featureFlags),
        },
      };
    });
}
