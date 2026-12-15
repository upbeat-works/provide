// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

beforeEach(() => {
  vi.stubEnv('SSR', true);
  vi.stubEnv('VITE_CMS_URL', 'https://cms.example');
  vi.stubEnv('VITE_CMS_URL_INTERNAL', 'https://cms.example');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.resetModules();
});

test('reads euScoreboard=true and euScoreboard=false from Strapi /api/feature-flag without query params', async () => {
  vi.stubEnv('VITE_CMS_URL', 'https://cms.example/');
  vi.stubEnv('VITE_CMS_URL_INTERNAL', 'https://cms.example/');
  const { loadFeatureFlags, resetFeatureFlagsCache } = await import('./feature-flags.js');

  const urls = [];
  resetFeatureFlagsCache();
  let flags = await loadFeatureFlags({
    fetch: async (url) => {
      urls.push(String(url));
      return Response.json({ data: { euScoreboard: true } });
    },
    cacheTtlMs: 0,
  });
  expect(flags).toEqual({ euScoreboard: true });
  expect(urls).toEqual(['https://cms.example/api/feature-flag']);

  resetFeatureFlagsCache();
  flags = await loadFeatureFlags({
    fetch: async () => Response.json({ data: { euScoreboard: false } }),
    cacheTtlMs: 0,
  });
  expect(flags).toEqual({ euScoreboard: false });
});

test.each([
  ['null entry', () => Response.json({ data: null })],
  ['missing field', () => Response.json({ data: {} })],
  ['null field', () => Response.json({ data: { euScoreboard: null } })],
  ['non-boolean string', () => Response.json({ data: { euScoreboard: 'true' } })],
  ['403 forbidden', () => Response.json({ error: { message: 'Forbidden' } }, { status: 403 })],
  ['500 error', () => Response.json({ error: { message: 'Boom' } }, { status: 500 })],
  ['timeout error', () => Promise.reject(Object.assign(new Error('timed out'), { name: 'TimeoutError' }))],
  ['network error', () => Promise.reject(new Error('ECONNREFUSED'))],
])('defaults euScoreboard to false on %s', async (_, handler) => {
  const { loadFeatureFlags, resetFeatureFlagsCache } = await import('./feature-flags.js');
  resetFeatureFlagsCache();

  const flags = await loadFeatureFlags({ fetch: handler, cacheTtlMs: 0 });
  expect(flags).toEqual({ euScoreboard: false });
});

test('coalesces concurrent reads into one fetch and returns independent copies', async () => {
  const { loadFeatureFlags, resetFeatureFlagsCache } = await import('./feature-flags.js');
  resetFeatureFlagsCache();

  let calls = 0;
  let release;
  const barrier = new Promise((resolve) => {
    release = resolve;
  });
  const fetch = async () => {
    calls += 1;
    await barrier;
    return Response.json({ data: { euScoreboard: true } });
  };

  const first = loadFeatureFlags({ fetch });
  const second = loadFeatureFlags({ fetch });
  release();

  const [a, b] = await Promise.all([first, second]);
  expect(calls).toBe(1);
  expect(a).toEqual({ euScoreboard: true });
  expect(b).toEqual({ euScoreboard: true });
  expect(a).not.toBe(b);
});

test('caches successful reads for the TTL window, never caches failures, and skips caching when TTL is 0', async () => {
  const { loadFeatureFlags, resetFeatureFlagsCache } = await import('./feature-flags.js');
  resetFeatureFlagsCache();

  let nowMs = 1000;
  let calls = 0;
  const fetch = async () => {
    calls += 1;
    if (calls === 1 || calls === 4) throw new Error('temporary outage');
    return Response.json({ data: { euScoreboard: calls === 2 } });
  };

  // cacheTtlMs: 0 does not populate the cache.
  expect(await loadFeatureFlags({ fetch: async () => Response.json({ data: { euScoreboard: true } }), now: () => nowMs, cacheTtlMs: 0 })).toEqual({
    euScoreboard: true,
  });

  // Failure falls back to OFF and is not cached, so the next call recovers immediately.
  expect(await loadFeatureFlags({ fetch, now: () => nowMs })).toEqual({ euScoreboard: false });
  expect(await loadFeatureFlags({ fetch, now: () => nowMs })).toEqual({ euScoreboard: true });
  expect(calls).toBe(2);

  // Within the 30s TTL, cached true is returned without fetching again.
  nowMs += 15_000;
  expect(await loadFeatureFlags({ fetch, now: () => nowMs })).toEqual({ euScoreboard: true });
  expect(calls).toBe(2);

  // Once the TTL expires, Strapi is queried again and picks up the toggle.
  nowMs += 20_000;
  expect(await loadFeatureFlags({ fetch, now: () => nowMs })).toEqual({ euScoreboard: false });
  expect(calls).toBe(3);

  // After TTL expires again and Strapi fails, fails safe to OFF.
  nowMs += 31_000;
  expect(await loadFeatureFlags({ fetch, now: () => nowMs })).toEqual({ euScoreboard: false });
  expect(calls).toBe(4);
});
