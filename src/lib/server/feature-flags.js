import { DEFAULT_ALT_TEXT, resolveAltText } from '$lib/content/feature-flags.js';
import { CMS_TIMEOUT_MS } from '$lib/requests/index.js';
import { loadFromStrapi } from '$utils/apis.js';

export const DEFAULT_FEATURE_FLAGS = Object.freeze({
  euScoreboard: false,
  ...DEFAULT_ALT_TEXT,
});
export const FEATURE_FLAGS_CACHE_TTL_MS = 30_000;

let cached = null;
let pending = null;

function normalizeFeatureFlags(entry) {
  return {
    euScoreboard: entry?.euScoreboard === true,
    homeHeroTextWhenOff: resolveAltText(entry?.homeHeroTextWhenOff, DEFAULT_ALT_TEXT.homeHeroTextWhenOff),
    homeProjectIntroWhenOff: resolveAltText(entry?.homeProjectIntroWhenOff, DEFAULT_ALT_TEXT.homeProjectIntroWhenOff),
    aboutSparccleTextWhenOff: resolveAltText(entry?.aboutSparccleTextWhenOff, DEFAULT_ALT_TEXT.aboutSparccleTextWhenOff),
    sparccleHeroTextWhenOff: resolveAltText(entry?.sparccleHeroTextWhenOff, DEFAULT_ALT_TEXT.sparccleHeroTextWhenOff),
  };
}

export function resetFeatureFlagsCache() {
  cached = null;
  pending = null;
}

/**
 * Load site feature flags and flag-off alternative copy from the Strapi
 * `feature-flag` single type. Successful responses are cached briefly (30s)
 * so admin toggles take effect quickly without hitting Strapi on every SSR
 * navigation; failures are never cached and fall back safely to all flags OFF.
 */
export async function loadFeatureFlags({ fetch, now = () => Date.now(), cacheTtlMs = FEATURE_FLAGS_CACHE_TTL_MS } = {}) {
  const timestamp = now();
  if (cacheTtlMs > 0 && cached && timestamp - cached.updatedAt < cacheTtlMs) {
    return { ...cached.flags };
  }

  if (!pending) {
    pending = (async () => {
      try {
        const entry = await loadFromStrapi('feature-flag', fetch, undefined, undefined, { timeoutMs: CMS_TIMEOUT_MS });
        const flags = normalizeFeatureFlags(entry);
        cached = { flags, updatedAt: now() };
        return { ...flags };
      } catch (reason) {
        console.warn('Feature flags unavailable, defaulting to OFF', { status: reason?.status, errorType: reason?.name });
        return { ...DEFAULT_FEATURE_FLAGS };
      } finally {
        pending = null;
      }
    })();
  }

  return pending;
}
