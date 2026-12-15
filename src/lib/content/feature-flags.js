import { PATH_EU_SCOREBOARD, PATH_IMPACT, PATH_PROJECTS, PATH_SPARCCLE } from '$config';

export const HOME_PROJECT_INTRO_WHEN_OFF =
  '<p>This platform brings together research from <strong>PROVIDE</strong>, a Horizon Europe consortium developing faster ways to project climate impacts and analyse overshoot pathways, alongside EU focused indicators and contributing research projects adding further models, scenarios, and sectors. Together, these projects contribute the datasets, methods, and documentation that power the charts and maps you see here.</p>';

export const SPARCCLE_HERO_DESCRIPTION_WHEN_OFF = 'Explore climate risk across Europe and compare places, scenarios and years through maps and charts.';

const GATED_PREFIXES = [`/${PATH_PROJECTS}/${PATH_SPARCCLE}`, `/${PATH_IMPACT}/${PATH_EU_SCOREBOARD}`].map((path) => path.toLowerCase());
const GATED_BRAND_RE = /\b(?:sparccle|eu(?:[\s-]|&nbsp;)+scoreboard)\b/i;
const PROVIDE_BRAND_RE = /\bprovide\b/i;
const ANCHOR_RE = /<a\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/a>/gi;
const HREF_RE = /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i;
const HEADING_RE = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
const STANDALONE_BLOCK_RE = /<(p|li)\b[^>]*>[\s\S]*?<\/\1>/gi;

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

export function mentionsGatedBrand(text) {
  return typeof text === 'string' && GATED_BRAND_RE.test(text);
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
  return cards.filter(
    (card) =>
      !isGatedScoreboardPath(card?.path) && !mentionsGatedBrand(card?.project) && !mentionsGatedBrand(card?.dataSource) && !mentionsGatedBrand(card?.description) && !mentionsGatedBrand(card?.imageAlt)
  );
}

export function filterGatedFacetGroups(groups = [], euScoreboardEnabled = false) {
  if (!Array.isArray(groups) || euScoreboardEnabled) return groups ?? [];
  return groups
    .map((group) => {
      const options = group?.options ?? [];
      const filtered = options.filter((option) => !mentionsGatedBrand(option?.value));
      if (options.length > 0 && filtered.length === 0) return null;
      return { ...group, options: filtered };
    })
    .filter(Boolean);
}

export function filterGatedTags(tags = [], euScoreboardEnabled = false) {
  if (!Array.isArray(tags) || euScoreboardEnabled) return tags ?? [];
  return tags.filter((tag) => !mentionsGatedBrand(String(tag ?? '')));
}

function isGatedLink(link) {
  return Boolean(link && (isGatedScoreboardPath(link.url) || mentionsGatedBrand(link.label)));
}

function sanitizeProjectCard(card) {
  if (!card) return card;
  const items = Array.isArray(card.items)
    ? card.items
        .filter((item) => !mentionsGatedBrand(item?.title) && !mentionsGatedBrand(item?.description))
        .map((item) => (typeof item?.description === 'string' ? { ...item, description: stripGatedScoreboardLinks(item.description) } : item))
    : card.items;
  return {
    ...card,
    text: stripGatedScoreboardLinks(card.text),
    items,
    link: isGatedLink(card.link) ? null : card.link,
  };
}

export function sanitizeProjectSection(projectSection, euScoreboardEnabled = false) {
  if (!projectSection || euScoreboardEnabled) return projectSection;

  const intro = projectSection.intro
    ? {
        ...projectSection.intro,
        text: HOME_PROJECT_INTRO_WHEN_OFF,
        link: isGatedLink(projectSection.intro.link) ? null : projectSection.intro.link,
      }
    : projectSection.intro;

  return {
    ...projectSection,
    intro,
    highlights: sanitizeProjectCard(projectSection.highlights),
  };
}

/**
 * Omit any heading subsection or standalone SPARCCLE/EU Scoreboard paragraph
 * from About HTML, and unwrap any remaining gated links.
 */
export function sanitizeAboutHtml(html, euScoreboardEnabled = false) {
  if (typeof html !== 'string' || !html || euScoreboardEnabled) return html;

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
  }
  output += html.slice(cursor);

  const withoutGatedBlocks = output.replace(STANDALONE_BLOCK_RE, (block) => (mentionsGatedBrand(block) && !PROVIDE_BRAND_RE.test(block) ? '' : block));
  return stripGatedScoreboardLinks(withoutGatedBlocks).trim();
}

export function sanitizeAboutBlocks(blocks = [], euScoreboardEnabled = false) {
  if (!Array.isArray(blocks) || euScoreboardEnabled) return blocks;
  return blocks
    .filter((block) => block?.status !== 'ready' || !mentionsGatedBrand(block.data?.title))
    .map((block) => {
      if (block?.status !== 'ready') return block;
      const hadContent = Boolean(block.data?.content?.trim());
      const content = sanitizeAboutHtml(block.data.content, false);
      if (hadContent && !content) return null;
      return {
        ...block,
        data: {
          ...block.data,
          content,
        },
      };
    })
    .filter(Boolean);
}
