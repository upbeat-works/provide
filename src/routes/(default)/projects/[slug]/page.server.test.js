import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const CMS = 'https://cms.example.test';

beforeEach(() => {
  vi.stubEnv('SSR', true);
  vi.stubEnv('VITE_CMS_URL', CMS);
  vi.stubEnv('VITE_CMS_URL_INTERNAL', CMS);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('/projects/[slug] +page.server.js', () => {
  test('throws 404 when Strapi returns empty array for the slug', async () => {
    const { load } = await import('./+page.server.js');
    const fetch = vi.fn(async () => Response.json({ data: [] }));
    await expect(load({ params: { slug: 'does-not-exist' }, fetch, parent: async () => ({ featureFlags: { euScoreboard: false } }) })).rejects.toMatchObject({ status: 404 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['HTTP 500', async () => new Response('Server error', { status: 500 })],
    ['HTTP 403', async () => new Response('Forbidden', { status: 403 })],
    [
      'network failure',
      async () => {
        throw new Error('ECONNREFUSED');
      },
    ],
    [
      'timeout',
      async () => {
        throw new DOMException('Timed out', 'TimeoutError');
      },
    ],
  ])('returns contentUnavailable shell instead of 404 on Strapi %s', async (_label, fetchImpl) => {
    const { load } = await import('./+page.server.js');
    const fetch = vi.fn(fetchImpl);
    const result = await load({
      params: { slug: 'provide' },
      fetch,
      parent: async () => ({ featureFlags: { euScoreboard: false } }),
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      projectPage: null,
      caseStudies: [],
      contentUnavailable: true,
    });
  });

  test('loads page data, headerTheme, description, title, and skips case-study fetch when UseCmsCaseStudies is false', async () => {
    const { load } = await import('./+page.server.js');
    const fetch = vi.fn(async (input) => {
      const url = new URL(input);
      expect(url.pathname).toBe('/api/landing-project-pages');
      return Response.json({
        data: [
          {
            Slug: 'rescue',
            Title: 'RESCUE',
            ThemePreset: 'rescue',
            Hero: { Title: 'RESCUE Hero', Intro: 'Investigating carbon dioxide removal portfolios.' },
            CaseStudies: { Heading: 'Case studies', UseCmsCaseStudies: false, Cards: [{ Title: 'CDR', Abstract: 'Study' }] },
          },
        ],
      });
    });

    const result = await load({ params: { slug: 'rescue' }, fetch, parent: async () => ({ featureFlags: { euScoreboard: false } }) });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(result.title).toBe('RESCUE – CLIMATE RISK DASHBOARD – PROVIDE');
    expect(result.description).toBe('Investigating carbon dioxide removal portfolios.');
    expect(result.headerTheme).toEqual({ bg: 'bg-[#205B4E]', border: 'border-white/40', menuText: 'text-[#205B4E]' });
    expect(result.caseStudies).toEqual([]);
    expect(result.projectPage.slug).toBe('rescue');
  });

  test('applies euScoreboard feature flag server-side so gated tools and copy stay out of server payload', async () => {
    const { load } = await import('./+page.server.js');
    const fetch = vi.fn(async () =>
      Response.json({
        data: [
          {
            Slug: 'sparccle',
            Title: 'SPARCCLE',
            ThemePreset: 'sparccle',
            Hero: { Title: 'SPARCCLE’s contribution', Intro: 'Secret SPARCCLE stress-test copy' },
            Tools: {
              Heading: 'Go deeper with the EU Scoreboard',
              Cards: [{ Key: 'eu-scoreboard', Path: '/impacts/eu-scoreboard', Description: 'EU Scoreboard card', Project: 'SPARCCLE' }],
            },
          },
        ],
      })
    );

    const result = await load({ params: { slug: 'sparccle' }, fetch, parent: async () => ({ featureFlags: { euScoreboard: false } }) });
    expect(result.projectPage.tools).toBeNull();
    expect(result.projectPage.hero.introHtml).not.toContain('Secret SPARCCLE stress-test copy');
    expect(result.description).not.toContain('Secret SPARCCLE stress-test copy');
  });

  test('loads CMS case studies and deduplicates PROVIDE in page title', async () => {
    const { load } = await import('./+page.server.js');
    const fetch = vi.fn(async (input) => {
      const url = new URL(input);
      if (url.pathname === '/api/landing-project-pages') {
        return Response.json({
          data: [
            {
              Slug: 'provide',
              Title: 'PROVIDE',
              ThemePreset: 'provide',
              Hero: { Title: 'PROVIDE Hero', Intro: 'Overshoot impacts text' },
              CaseStudies: { Heading: 'Case studies', UseCmsCaseStudies: true, ProjectFilter: 'provide' },
            },
          ],
        });
      }
      if (url.pathname === '/api/case-study-dynamics') {
        expect(url.searchParams.get('filters[Project][UID][$eq]')).toBe('provide');
        return Response.json({
          data: [{ Slug: 'nassau', Title: 'Nassau', Abstract: 'Nassau summary', Topics: [{ Title: 'Adaptation' }], CoverImage: null }],
        });
      }
      throw new Error(`Unexpected URL: ${input}`);
    });

    const result = await load({ params: { slug: 'provide' }, fetch, parent: async () => ({ featureFlags: { euScoreboard: false } }) });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(result.title).toBe('PROVIDE – CLIMATE RISK DASHBOARD');
    expect(result.caseStudies).toHaveLength(1);
    expect(result.caseStudies[0].city).toEqual({ uid: 'nassau', label: 'Nassau' });
  });
});
