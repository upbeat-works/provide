import { PATH_EU_SCOREBOARD, PATH_IMPACT, PATH_PROJECTS, PATH_SPARCCLE } from '$config';

const GATED_PREFIXES = [`/${PATH_PROJECTS}/${PATH_SPARCCLE}`, `/${PATH_IMPACT}/${PATH_EU_SCOREBOARD}`].map((path) => path.toLowerCase());
const ANCHOR_RE = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
const HREF_RE = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i;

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

export function filterScoreboardAnalysisCards(cards = [], euScoreboardEnabled = false) {
  if (!Array.isArray(cards)) return [];
  if (euScoreboardEnabled) return cards;
  return cards.filter((card) => !isGatedScoreboardPath(card?.path));
}

function sanitizeProjectCard(card) {
  if (!card) return card;
  return {
    ...card,
    text: stripGatedScoreboardLinks(card.text),
    link: card.link && isGatedScoreboardPath(card.link.url) ? null : card.link,
  };
}

export function sanitizeProjectSection(projectSection, euScoreboardEnabled = false) {
  if (!projectSection || euScoreboardEnabled) return projectSection;
  return {
    ...projectSection,
    intro: sanitizeProjectCard(projectSection.intro),
    highlights: sanitizeProjectCard(projectSection.highlights),
  };
}
