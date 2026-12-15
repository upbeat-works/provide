import { CMS_TIMEOUT_MS, requestJson } from '$lib/requests/index.js';
import { cmsApiUrl } from '$utils/apis.js';

export const DEFAULT_FEATURE_FLAGS = Object.freeze({ euScoreboard: false });
export const FEATURE_FLAGS_CACHE_TTL_MS = 30_000;

let cached = null;
let pending = null;

function normalizeFeatureFlags(entry) {
  return {
    euScoreboard: entry?.euScoreboard === true,
  };
}

export function resetFeatureFlagsCache() {
  cached = null;
  pending = null;
}

/**
 * Load site feature flags from the Strapi `feature-flag` single type.
 * Concurrent callers share a process-level fetch (not tied to any single
 * request's disconnect signal) so one client aborting cannot poison another
 * SSR response. Successful reads are cached briefly (30s); failures are never
 * cached and fall back safely to all flags OFF.
 */
export async function loadFeatureFlags({ fetch = globalThis.fetch, now = () => Date.now(), cacheTtlMs = FEATURE_FLAGS_CACHE_TTL_MS } = {}) {
  const timestamp = now();
  if (cacheTtlMs > 0 && cached && timestamp - cached.updatedAt < cacheTtlMs) {
    return { ...cached.flags };
  }

  if (!pending) {
    pending = (async () => {
      try {
        const payload = await requestJson(cmsApiUrl('feature-flag'), { fetch, timeoutMs: CMS_TIMEOUT_MS });
        const flags = normalizeFeatureFlags(payload?.data);
        if (cacheTtlMs > 0) {
          cached = { flags, updatedAt: now() };
        }
        return flags;
      } catch (reason) {
        console.warn('Feature flags unavailable, defaulting to OFF', { status: reason?.status, errorType: reason?.name });
        return { ...DEFAULT_FEATURE_FLAGS };
      } finally {
        pending = null;
      }
    })();
  }

  return { ...(await pending) };
}
