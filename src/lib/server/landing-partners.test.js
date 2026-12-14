import { describe, expect, test, vi } from 'vitest';
import { loadProjectPartners } from './site-content.js';

describe('loadProjectPartners', () => {
  test('fetches landing-partner-sections filtered by slug with nested Block population and maps coordinator + sorted partners', async () => {
    const fetch = vi.fn(async (input) => {
      const url = new URL(input);
      expect(url.pathname).toBe('/api/landing-partner-sections');
      expect(url.searchParams.get('filters[Slug][$eq]')).toBe('sparccle');
      expect(url.searchParams.get('locale')).toBe('en-EU');
      expect(url.searchParams.get('populate[Block][populate][Coordinator][populate][Logo]')).toBe('true');
      expect(url.searchParams.get('populate[Block][populate][Partners][populate][Logo]')).toBe('true');

      return Response.json({
        data: [
          {
            Slug: 'sparccle',
            Block: {
              Eyebrow: 'CONSORTIUM',
              Heading: 'The SPARCCLE partners',
              Summary: '13 partners',
              LinkLabel: 'Website',
              LinkUrl: 'https://sparccle.eu/',
              CoordinatorLabel: 'COORDINATOR',
              MobileInitialCount: 4,
              Coordinator: { Name: 'IIASA', FullName: 'IIASA', Country: 'AUSTRIA', Order: 0 },
              Partners: [
                { Name: 'CMCC', FullName: 'CMCC', Country: 'ITALY', Order: 2 },
                { Name: 'PIK', FullName: 'PIK', Country: 'GERMANY', Order: 1 },
              ],
            },
          },
        ],
      });
    });

    const section = await loadProjectPartners('sparccle', fetch);
    expect(section).toMatchObject({
      heading: 'The SPARCCLE partners',
      mobileInitialCount: 4,
      coordinatorLabel: 'COORDINATOR',
    });
    expect(section.partners.map((partner) => partner.name)).toEqual(['IIASA', 'PIK', 'CMCC']);
    expect(section.partners[0].coordinator).toBe(true);
  });

  test('degrades to null when Strapi returns empty data, HTTP error, or network error', async () => {
    const emptyFetch = vi.fn(async () => Response.json({ data: [] }));
    expect(await loadProjectPartners('rescue', emptyFetch)).toBeNull();

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const httpErrorFetch = vi.fn(async () => new Response('Server error', { status: 500 }));
      expect(await loadProjectPartners('provide', httpErrorFetch)).toBeNull();

      const networkErrorFetch = vi.fn(async () => {
        throw new Error('ECONNREFUSED');
      });
      expect(await loadProjectPartners('rescue', networkErrorFetch)).toBeNull();
    } finally {
      warn.mockRestore();
    }
  });
});
