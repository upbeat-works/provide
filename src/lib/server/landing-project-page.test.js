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

describe('loadProjectPage', () => {
  test('queries landing-project-pages with slug filter, limit=1, and nested populate parameters', async () => {
    const { loadProjectPage } = await import('./site-content.js');
    const fetch = vi.fn(async (input) => {
      const url = new URL(input);
      expect(url.pathname).toBe('/api/landing-project-pages');
      expect(url.searchParams.get('filters[Slug][$eq]')).toBe('rescue');
      expect(url.searchParams.get('locale')).toBe('en-EU');
      expect(url.searchParams.get('pagination[limit]')).toBe('1');
      expect(url.searchParams.get('populate[Hero]')).toBe('true');
      expect(url.searchParams.get('populate[Partners][populate][Partners][populate][Logo]')).toBe('true');

      return Response.json({
        data: [
          {
            Slug: 'rescue',
            Title: 'RESCUE',
            ThemePreset: 'rescue',
            Hero: { Title: 'RESCUE hero', Intro: 'Intro paragraph' },
            Partners: {
              Heading: 'The RESCUE partners',
              Coordinator: { Name: 'BSC', FullName: 'BSC', Country: 'SPAIN', Order: 0 },
              Partners: [],
            },
          },
        ],
      });
    });

    const result = await loadProjectPage('rescue', fetch);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(result.status).toBe('ready');
    expect(result.data).toMatchObject({
      slug: 'rescue',
      title: 'RESCUE',
      themePreset: 'rescue',
    });
    expect(result.data.theme.heroBg).toBe('bg-[#205B4E]');
    expect(result.data.hero.title).toBe('RESCUE hero');
    expect(result.data.partners.partners.map((p) => p.name)).toEqual(['BSC']);
  });

  test('distinguishes not-found from Strapi outages (500, 403, network, timeout) and rethrows AbortError', async () => {
    const { loadProjectPage } = await import('./site-content.js');

    const emptyFetch = vi.fn(async () => Response.json({ data: [] }));
    expect(await loadProjectPage('missing-slug', emptyFetch)).toEqual({ status: 'not-found' });
    expect(emptyFetch).toHaveBeenCalledTimes(1);

    const serverErrorFetch = vi.fn(async () => new Response('Server error', { status: 500 }));
    expect(await loadProjectPage('provide', serverErrorFetch)).toEqual({ status: 'unavailable' });

    const forbiddenFetch = vi.fn(async () => new Response('Forbidden', { status: 403 }));
    expect(await loadProjectPage('provide', forbiddenFetch)).toEqual({ status: 'unavailable' });

    const networkErrorFetch = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    });
    expect(await loadProjectPage('sparccle', networkErrorFetch)).toEqual({ status: 'unavailable' });

    const timeoutFetch = vi.fn(async () => {
      throw new DOMException('Timed out', 'TimeoutError');
    });
    expect(await loadProjectPage('provide', timeoutFetch)).toEqual({ status: 'unavailable' });

    const abortFetch = vi.fn(async () => {
      throw new DOMException('Cancelled', 'AbortError');
    });
    await expect(loadProjectPage('provide', abortFetch)).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('loadProjectCaseStudies', () => {
  test('filters case-study-dynamics by Project UID and falls back label to Title then Slug', async () => {
    const { loadProjectCaseStudies } = await import('./site-content.js');
    const fetch = vi.fn(async (input) => {
      const url = new URL(input);
      expect(url.pathname).toBe('/api/case-study-dynamics');
      expect(url.searchParams.get('filters[Project][UID][$eq]')).toBe('provide');
      return Response.json({
        data: [
          { Slug: 'PT001', Title: 'Lisbon Metropolitan Area', Abstract: 'Heat', Topics: [{ Title: 'Adaptation' }], CoverImage: null },
          { Slug: 'nassau', Abstract: 'Coastal flood', Topics: [{ Title: 'Adaptation' }], CoverImage: null },
        ],
      });
    });

    const studies = await loadProjectCaseStudies(fetch, 'provide');
    expect(studies).toEqual([
      { city: { uid: 'PT001', label: 'Lisbon Metropolitan Area' }, abstract: 'Heat', category: 'Adaptation', image: null },
      { city: { uid: 'nassau', label: 'nassau' }, abstract: 'Coastal flood', category: 'Adaptation', image: null },
    ]);
  });
});
