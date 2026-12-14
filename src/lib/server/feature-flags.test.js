// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DEFAULT_ALT_TEXT } from '$lib/content/feature-flags.js';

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

test('reads euScoreboard and custom Strapi alternative copy from feature-flag', async () => {
  const { loadFeatureFlags, resetFeatureFlagsCache } = await import('./feature-flags.js');

  resetFeatureFlagsCache();
  let flags = await loadFeatureFlags({
    fetch: async () =>
      Response.json({
        data: {
          euScoreboard: true,
          homeHeroTextWhenOff: 'Custom home hero',
          homeProjectIntroWhenOff: 'Custom project intro',
          aboutSparccleTextWhenOff: 'Custom about note',
          sparccleHeroTextWhenOff: 'Custom sparccle hero',
        },
      }),
    cacheTtlMs: 0,
  });
  expect(flags).toEqual({
    euScoreboard: true,
    homeHeroTextWhenOff: 'Custom home hero',
    homeProjectIntroWhenOff: 'Custom project intro',
    aboutSparccleTextWhenOff: 'Custom about note',
    sparccleHeroTextWhenOff: 'Custom sparccle hero',
  });

  resetFeatureFlagsCache();
  flags = await loadFeatureFlags({
    fetch: async () => Response.json({ data: { euScoreboard: false, homeHeroTextWhenOff: '   ', aboutSparccleTextWhenOff: '' } }),
    cacheTtlMs: 0,
  });
  expect(flags).toEqual({
    euScoreboard: false,
    ...DEFAULT_ALT_TEXT,
  });
});

test.each([
  ['null entry', () => Response.json({ data: null })],
  ['missing field', () => Response.json({ data: {} })],
  ['null field', () => Response.json({ data: { euScoreboard: null } })],
  ['non-boolean string', () => Response.json({ data: { euScoreboard: 'true' } })],
  ['403 forbidden', () => Response.json({ error: { message: 'Forbidden' } }, { status: 403 })],
  ['500 error', () => Response.json({ error: { message: 'Boom' } }, { status: 500 })],
  ['network error', () => Promise.reject(new Error('ECONNREFUSED'))],
])('defaults euScoreboard to false with default alt texts on %s', async (_, handler) => {
  const { loadFeatureFlags, resetFeatureFlagsCache } = await import('./feature-flags.js');
  resetFeatureFlagsCache();

  const flags = await loadFeatureFlags({ fetch: handler, cacheTtlMs: 0 });
  expect(flags).toEqual({ euScoreboard: false, ...DEFAULT_ALT_TEXT });
});

test('caches successful reads for the TTL window and never caches failures', async () => {
  const { loadFeatureFlags, resetFeatureFlagsCache } = await import('./feature-flags.js');
  resetFeatureFlagsCache();

  let nowMs = 1000;
  let calls = 0;
  const fetch = async () => {
    calls += 1;
    if (calls === 1) throw new Error('temporary outage');
    return Response.json({ data: { euScoreboard: calls === 2 } });
  };

  // Failure falls back to OFF and is not cached, so the next call recovers immediately.
  expect(await loadFeatureFlags({ fetch, now: () => nowMs })).toEqual({ euScoreboard: false, ...DEFAULT_ALT_TEXT });
  expect(await loadFeatureFlags({ fetch, now: () => nowMs })).toEqual({ euScoreboard: true, ...DEFAULT_ALT_TEXT });
  expect(calls).toBe(2);

  // Within the 30s TTL, cached true is returned without fetching again.
  nowMs += 15_000;
  expect(await loadFeatureFlags({ fetch, now: () => nowMs })).toEqual({ euScoreboard: true, ...DEFAULT_ALT_TEXT });
  expect(calls).toBe(2);

  // Once the TTL expires, Strapi is queried again and picks up the toggle.
  nowMs += 20_000;
  expect(await loadFeatureFlags({ fetch, now: () => nowMs })).toEqual({ euScoreboard: false, ...DEFAULT_ALT_TEXT });
  expect(calls).toBe(3);
});
