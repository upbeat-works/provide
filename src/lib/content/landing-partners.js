export const DEFAULT_MOBILE_INITIAL_COUNT = 5;

const DEFAULT_SHOW_ALL_LABEL = 'Show all {count} partners';
const DEFAULT_SHOW_FEWER_LABEL = 'Show fewer partners';

/** Allow only http(s) URLs or root-relative paths. */
function sanitizeUrl(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

function resolveMediaUrl(url, cmsUrl) {
  if (typeof url !== 'string' || !url.trim()) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (typeof cmsUrl === 'string' && cmsUrl.trim()) {
    try {
      return new URL(trimmed, cmsUrl).href;
    } catch {
      return null;
    }
  }
  return trimmed;
}

function toOrder(value) {
  if (value === null || value === undefined || value === '') return Number.MAX_SAFE_INTEGER;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER;
}

function toPartnerItem(item, cmsUrl, { coordinator = false } = {}) {
  const name = typeof item?.Name === 'string' ? item.Name.trim() : '';
  if (!name) return null;

  const media = item.Logo?.data?.attributes ?? item.Logo ?? null;
  const logoAlt = typeof media?.alternativeText === 'string' ? media.alternativeText.trim() : '';

  return {
    name,
    fullName: typeof item.FullName === 'string' ? item.FullName.trim() : '',
    country: typeof item.Country === 'string' ? item.Country.trim() : '',
    logo: resolveMediaUrl(media?.url, cmsUrl),
    logoAlt: logoAlt || name,
    linkUrl: sanitizeUrl(item.LinkUrl) || null,
    order: toOrder(item.Order),
    coordinator,
  };
}

/**
 * Map a Strapi `landing-partner-section` entry (or its `Block` component) to
 * the props expected by `ProjectPartners.svelte`.
 * Returns `null` when absent, empty, or lacking any valid partner items so the
 * caller can fall back cleanly.
 */
export function toPartnersSection(entry, cmsUrl) {
  const block = entry?.Block ?? (entry && (entry.Heading || entry.Partners || entry.Coordinator) ? entry : null);
  if (!block) return null;

  const coordinator = toPartnerItem(block.Coordinator, cmsUrl, { coordinator: true });
  const otherPartners = (Array.isArray(block.Partners) ? block.Partners : [])
    .map((item, index) => {
      const mapped = toPartnerItem(item, cmsUrl);
      return mapped ? { ...mapped, _index: index } : null;
    })
    .filter(Boolean)
    .sort((left, right) => left.order - right.order || left._index - right._index)
    .map(({ _index, ...partner }) => partner);

  const partners = [...(coordinator ? [coordinator] : []), ...otherPartners];
  if (partners.length === 0) return null;

  const linkLabel = typeof block.LinkLabel === 'string' ? block.LinkLabel.trim() : '';
  const linkHref = sanitizeUrl(block.LinkUrl);
  const hasValidLink = Boolean(linkLabel && linkHref);

  const mobileInitialCount = Number.isInteger(block.MobileInitialCount) && block.MobileInitialCount >= 1 ? block.MobileInitialCount : DEFAULT_MOBILE_INITIAL_COUNT;

  return {
    eyebrow: (typeof block.Eyebrow === 'string' ? block.Eyebrow.trim() : '') || 'CONSORTIUM',
    heading: typeof block.Heading === 'string' ? block.Heading.trim() : '',
    summary: typeof block.Summary === 'string' ? block.Summary.trim() : '',
    linkLabel: hasValidLink ? linkLabel : '',
    linkHref: hasValidLink ? linkHref : '',
    coordinatorLabel: typeof block.CoordinatorLabel === 'string' ? block.CoordinatorLabel.trim() : 'COORDINATOR',
    mobileInitialCount,
    showAllLabel: (typeof block.ShowAllLabel === 'string' ? block.ShowAllLabel.trim() : '') || DEFAULT_SHOW_ALL_LABEL,
    showFewerLabel: (typeof block.ShowFewerLabel === 'string' ? block.ShowFewerLabel.trim() : '') || DEFAULT_SHOW_FEWER_LABEL,
    partners,
  };
}

export function resolvePartnersSection(cmsSection, fallbackSection) {
  return cmsSection ?? fallbackSection;
}
