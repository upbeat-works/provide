import { describe, expect, test, vi } from 'vitest';
import { loadProjectCaseStudies, loadProjectPage } from './site-content.js';

describe('loadProjectPage', () => {
  test('queries landing-project-pages with slug filter and nested populate parameters', async () => {
    const fetch = vi.fn(async (input) => {
      const url = new URL(input);
      expect(url.pathname).toBe('/api/landing-project-pages');
      expect(url.searchParams.get('filters[Slug][$eq]')).toBe('rescue');
      expect(url.searchParams.get('locale')).toBe('en-EU');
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

    const page = await loadProjectPage('rescue', fetch);
    expect(page).toMatchObject({
      slug: 'rescue',
      title: 'RESCUE',
      themePreset: 'rescue',
    });
    expect(page.theme.heroBg).toBe('bg-[#205B4E]');
    expect(page.hero.title).toBe('RESCUE hero');
    expect(page.partners.partners.map((p) => p.name)).toEqual(['BSC']);
  });

  test('degrades to null when Strapi returns empty array, HTTP error, or network error', async () => {
    const emptyFetch = vi.fn(async () => Response.json({ data: [] }));
    expect(await loadProjectPage('missing-slug', emptyFetch)).toBeNull();

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const httpErrorFetch = vi.fn(async () => new Response('Server error', { status: 500 }));
      expect(await loadProjectPage('provide', httpErrorFetch)).toBeNull();

      const networkErrorFetch = vi.fn(async () => {
        throw new Error('ECONNREFUSED');
      });
      expect(await loadProjectPage('sparccle', networkErrorFetch)).toBeNull();
    } finally {
      warn.mockRestore();
    }
  });
});

describe('loadProjectCaseStudies', () => {
  test('filters case-study-dynamics by Project UID when projectFilter is set', async () => {
    const fetch = vi.fn(async (input) => {
      const url = new URL(input);
      expect(url.pathname).toBe('/api/case-study-dynamics');
      expect(url.searchParams.get('filters[Project][UID][$eq]')).toBe('provide');
      return Response.json({
        data: [{ Slug: 'nassau', Abstract: 'Heat', Topics: [{ Title: 'Adaptation' }], CoverImage: null }],
      });
    });

    const studies = await loadProjectCaseStudies(fetch, 'provide');
    expect(studies).toEqual([{ city: { uid: 'nassau', label: 'nassau' }, abstract: 'Heat', category: 'Adaptation', image: null }]);
  });
});
