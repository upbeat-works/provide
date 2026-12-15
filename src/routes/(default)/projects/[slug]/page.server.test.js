import { describe, expect, test, vi } from 'vitest';
import { load } from './+page.server.js';

describe('/projects/[slug] +page.server.js', () => {
  test('throws 404 when Strapi has no landing-project-page for the slug', async () => {
    const fetch = vi.fn(async () => Response.json({ data: [] }));
    await expect(load({ params: { slug: 'does-not-exist' }, fetch })).rejects.toMatchObject({ status: 404 });
  });

  test('loads page data, headerTheme, title, and skips case-study fetch when UseCmsCaseStudies is false', async () => {
    const fetch = vi.fn(async (input) => {
      const url = new URL(input);
      expect(url.pathname).toBe('/api/landing-project-pages');
      return Response.json({
        data: [
          {
            Slug: 'rescue',
            Title: 'RESCUE',
            ThemePreset: 'rescue',
            Hero: { Title: 'Rescue Hero', Intro: 'Text' },
            CaseStudies: { Heading: 'Case studies', UseCmsCaseStudies: false, Cards: [{ Title: 'CDR', Abstract: 'Study' }] },
          },
        ],
      });
    });

    const result = await load({ params: { slug: 'rescue' }, fetch });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(result.title).toContain('RESCUE');
    expect(result.headerTheme).toEqual({ bg: 'bg-[#205B4E]', border: 'border-white/40', menuText: 'text-[#205B4E]' });
    expect(result.caseStudies).toEqual([]);
    expect(result.projectPage.slug).toBe('rescue');
  });

  test('loads CMS case studies when UseCmsCaseStudies is true', async () => {
    const fetch = vi.fn(async (input) => {
      const url = new URL(input);
      if (url.pathname === '/api/landing-project-pages') {
        return Response.json({
          data: [
            {
              Slug: 'provide',
              Title: 'PROVIDE',
              ThemePreset: 'provide',
              Hero: { Title: 'PROVIDE Hero', Intro: 'Text' },
              CaseStudies: { Heading: 'Case studies', UseCmsCaseStudies: true, ProjectFilter: 'provide' },
            },
          ],
        });
      }
      if (url.pathname === '/api/case-study-dynamics') {
        expect(url.searchParams.get('filters[Project][UID][$eq]')).toBe('provide');
        return Response.json({
          data: [{ Slug: 'nassau', Abstract: 'Nassau summary', Topics: [{ Title: 'Adaptation' }], CoverImage: null }],
        });
      }
      throw new Error(`Unexpected URL: ${input}`);
    });

    const result = await load({ params: { slug: 'provide' }, fetch });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(result.caseStudies).toHaveLength(1);
    expect(result.caseStudies[0].city.uid).toBe('nassau');
  });
});
