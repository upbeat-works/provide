import { Marked, Renderer } from 'marked';
import { toPartnersSection } from './landing-partners.js';
import { getProjectTheme } from './project-themes.js';
import { isExternalHttpUrl, resolveMediaUrl, sanitizeUrl } from './safe-url.js';

const LOGO_SIZE_CLASSES = {
  sm: 'h-[26px] w-auto',
  md: 'h-[30px] w-auto',
  lg: 'h-[35px] w-auto',
};

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

function escapeAttr(value) {
  return String(value ?? '')
    .replace(/&(?!#?\w+;)/g, '&amp;')
    .replace(/[<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

const safeRenderer = new Renderer();
safeRenderer.html = (html) => escapeHtml(html);
safeRenderer.link = (href, title, text) => {
  const safeHref = sanitizeUrl(href);
  if (!safeHref) return text;
  const titleAttr = title ? ` title="${escapeAttr(title)}"` : '';
  const relAttrs = isExternalHttpUrl(safeHref) ? ' target="_blank" rel="noopener noreferrer"' : '';
  return `<a href="${escapeHtml(safeHref)}"${titleAttr}${relAttrs}>${text}</a>`;
};
safeRenderer.image = (href, title, text) => {
  const safeSrc = sanitizeUrl(href, { allowHash: false });
  if (!safeSrc) return escapeHtml(text || '');
  const titleAttr = title ? ` title="${escapeAttr(title)}"` : '';
  return `<img src="${escapeHtml(safeSrc)}" alt="${escapeAttr(text || '')}"${titleAttr}>`;
};

const safeMarked = new Marked({ renderer: safeRenderer });

function resolveImage(mediaOrWrapper, staticUrl, cmsUrl) {
  const media = mediaOrWrapper?.data?.attributes ?? mediaOrWrapper ?? null;
  const uploadedUrl = resolveMediaUrl(media?.url, cmsUrl);
  const alt = typeof media?.alternativeText === 'string' ? media.alternativeText.trim() : '';
  return {
    src: uploadedUrl || sanitizeUrl(staticUrl, { allowHash: false }) || null,
    alt,
  };
}

function renderMarkdown(source) {
  if (typeof source !== 'string' || !source.trim()) return '';
  return String(safeMarked.parse(source.trim()));
}

function toLink(labelValue, urlValue) {
  const label = typeof labelValue === 'string' ? labelValue.trim() : '';
  const href = sanitizeUrl(urlValue);
  if (!label || !href) return null;
  return { label, href };
}

function toHero(entry, theme, heroLogo) {
  const hero = entry.Hero;
  if (!hero) return null;
  const title = typeof hero.Title === 'string' ? hero.Title.trim() : '';
  const introHtml = renderMarkdown(hero.Intro);
  if (!title && !introHtml) return null;

  const safeSlugId =
    (typeof entry.Slug === 'string' ? entry.Slug : '')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'project';

  return {
    bgClass: theme.heroBg,
    grainId: `${safeSlugId}-hero-grain`,
    logoSrc: heroLogo.src,
    logoAlt: (typeof hero.LogoAlt === 'string' ? hero.LogoAlt.trim() : '') || heroLogo.alt || entry.Title || '',
    logoClass: LOGO_SIZE_CLASSES[hero.LogoSize] ?? LOGO_SIZE_CLASSES.md,
    title,
    introHtml,
  };
}

function toLearnAbout(entry, theme, brandLogo) {
  const block = entry.LearnAbout;
  if (!block) return null;

  const introData = block.Intro;
  const introHtml = renderMarkdown(introData?.Text);
  const introLink = toLink(introData?.LinkLabel, introData?.LinkUrl);
  const intro = introHtml || introLink ? { html: introHtml, link: introLink } : null;

  const highlightsData = block.Highlights;
  const rawItems = Array.isArray(highlightsData?.Items) ? highlightsData.Items : [];
  const items = rawItems
    .filter((item) => (typeof item?.Title === 'string' && item.Title.trim()) || (typeof item?.Description === 'string' && item.Description.trim()))
    .map((item, index) => ({
      number: String(index + 1).padStart(2, '0'),
      title: typeof item.Title === 'string' ? item.Title.trim() : '',
      description: typeof item.Description === 'string' ? item.Description.trim() : '',
    }));
  const highlightsLink = toLink(highlightsData?.LinkLabel, highlightsData?.LinkUrl);
  const highlights = items.length || highlightsLink ? { items, link: highlightsLink } : null;

  if (!intro && !highlights) return null;

  return {
    heading: (typeof block.Heading === 'string' ? block.Heading.trim() : '') || 'Learn about',
    logoSrc: brandLogo.src,
    logoAlt: (typeof block.LogoAlt === 'string' ? block.LogoAlt.trim() : '') || brandLogo.alt || entry.Title || '',
    highlightNumberColor: theme.highlightNumberColor,
    intro,
    highlights,
  };
}

function toScenarios(block, cmsUrl) {
  if (!block) return null;
  const heading = typeof block.Heading === 'string' ? block.Heading.trim() : '';
  const description = typeof block.Description === 'string' ? block.Description.trim() : '';
  if (!heading && !description) return null;

  const image = resolveImage(block.Image, block.ImageUrl, cmsUrl);
  return {
    eyebrow: (typeof block.Eyebrow === 'string' ? block.Eyebrow.trim() : '') || 'PATHWAYS',
    heading: heading || 'Scenarios explained',
    description,
    link: toLink(block.LinkLabel, block.LinkUrl),
    imageSrc: image.src,
    imageAlt: (typeof block.ImageAlt === 'string' ? block.ImageAlt.trim() : '') || image.alt || '',
    showPlaceholder: block.ShowPlaceholder === true,
  };
}

function toExplorer(block) {
  if (!block || block.Enabled === false) return null;
  return {
    heading: (typeof block.Heading === 'string' ? block.Heading.trim() : '') || undefined,
    subheading: (typeof block.Subheading === 'string' ? block.Subheading.trim() : '') || undefined,
  };
}

function toTools(block, cmsUrl) {
  if (!block) return null;
  const cards = (Array.isArray(block.Cards) ? block.Cards : [])
    .map((card) => {
      const path = sanitizeUrl(card?.Path);
      const description = typeof card?.Description === 'string' ? card.Description.trim() : '';
      if (!path || !description) return null;
      const image = resolveImage(card.Image, card.ImageUrl, cmsUrl);
      const logo = resolveImage(card.Logo, card.LogoUrl, cmsUrl);
      return {
        key: typeof card.Key === 'string' ? card.Key.trim() : '',
        path,
        image: image.src,
        imageAlt: (typeof card.ImageAlt === 'string' ? card.ImageAlt.trim() : '') || image.alt || '',
        imageFit: card.ImageFit === 'cover' ? 'cover' : 'contain',
        logo: logo.src,
        logoAlt: (typeof card.LogoAlt === 'string' ? card.LogoAlt.trim() : '') || logo.alt || '',
        description,
        project: typeof card.Project === 'string' ? card.Project.trim() : '',
        geography: typeof card.Geography === 'string' ? card.Geography.trim() : '',
        dataSource: typeof card.DataSource === 'string' ? card.DataSource.trim() : '',
      };
    })
    .filter(Boolean);

  if (!cards.length) return null;
  return {
    heading: typeof block.Heading === 'string' ? block.Heading.trim() : '',
    cards,
  };
}

function toCaseStudies(block, cmsUrl) {
  if (!block) return null;
  const cards = (Array.isArray(block.Cards) ? block.Cards : [])
    .map((card, index) => {
      const title = typeof card?.Title === 'string' ? card.Title.trim() : '';
      if (!title) return null;
      const image = resolveImage(card.Image, card.ImageUrl, cmsUrl);
      return {
        city: {
          uid: (typeof card.Uid === 'string' ? card.Uid.trim() : '') || `case-study-${index + 1}`,
          label: title,
        },
        category: typeof card.Category === 'string' ? card.Category.trim() : '',
        abstract: typeof card.Abstract === 'string' ? card.Abstract.trim() : '',
        imageUrl: image.src,
        imageAlt: image.alt || '',
        href: sanitizeUrl(card.Href) || '/case-studies',
        preserveTitleCase: card.PreserveTitleCase !== false,
      };
    })
    .filter(Boolean);

  const useCmsCaseStudies = block.UseCmsCaseStudies === true;
  if (!useCmsCaseStudies && !cards.length) return null;

  return {
    heading: (typeof block.Heading === 'string' ? block.Heading.trim() : '') || 'Case studies',
    description: typeof block.Description === 'string' ? block.Description.trim() : '',
    viewAllLabel: (typeof block.ViewAllLabel === 'string' ? block.ViewAllLabel.trim() : '') || 'View all ↗',
    useCmsCaseStudies,
    projectFilter: typeof block.ProjectFilter === 'string' ? block.ProjectFilter.trim() : '',
    cards,
  };
}

/**
 * Map a Strapi `landing-project-page` entry to the structured page view model
 * consumed by `/projects/[slug]`.
 * Every optional section resolves to `null` when absent/empty so the route hides it completely.
 */
export function toProjectPage(entry, cmsUrl) {
  if (!entry || typeof entry !== 'object') return null;

  const slug = typeof entry.Slug === 'string' ? entry.Slug.trim() : '';
  const title = typeof entry.Title === 'string' ? entry.Title.trim() : '';
  if (!slug && !title) return null;

  const theme = getProjectTheme(entry.ThemePreset);
  const heroLogo = resolveImage(entry.HeroLogo, entry.HeroLogoUrl, cmsUrl);
  const brandLogo = resolveImage(entry.Logo, entry.LogoUrl, cmsUrl);

  return {
    slug,
    title: title || slug.toUpperCase(),
    themePreset: entry.ThemePreset || 'default',
    theme,
    hero: toHero(entry, theme, heroLogo),
    learnAbout: toLearnAbout(entry, theme, brandLogo),
    scenarios: toScenarios(entry.Scenarios, cmsUrl),
    explorer: toExplorer(entry.Explorer),
    tools: toTools(entry.Tools, cmsUrl),
    caseStudies: toCaseStudies(entry.CaseStudies, cmsUrl),
    partners: toPartnersSection(entry.Partners, cmsUrl),
  };
}

const ENTITY_DECODE_MAP = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
};

/**
 * Extract plain-text meta description from a mapped project page's copy.
 */
export function extractMetaDescription(projectPage, maxLength = 160) {
  if (!projectPage || typeof projectPage !== 'object') return '';
  const candidates = [projectPage.hero?.introHtml, projectPage.learnAbout?.intro?.html, projectPage.scenarios?.description, projectPage.caseStudies?.description];
  for (const raw of candidates) {
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const plain = raw
      .replace(/<[^>]*>/g, ' ')
      .replace(/&(amp|lt|gt|quot|#39|nbsp);/gi, (match) => ENTITY_DECODE_MAP[match.toLowerCase()] ?? match)
      .replace(/\s+/g, ' ')
      .replace(/\s+([.,;:!?])/g, '$1')
      .trim();
    if (!plain) continue;
    if (plain.length <= maxLength) return plain;
    const clipped = plain.slice(0, maxLength - 1);
    const lastSpace = clipped.lastIndexOf(' ');
    const cut = lastSpace > Math.floor(maxLength * 0.5) ? clipped.slice(0, lastSpace) : clipped;
    return `${cut.trimEnd()}…`;
  }
  return '';
}
