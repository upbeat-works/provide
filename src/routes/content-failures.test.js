import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/svelte';

vi.mock('$app/stores', async () => {
  const { readable } = await import('svelte/store');
  return { page: readable({ url: new URL('https://site.example/'), data: {} }), navigating: readable(null), updated: readable(false) };
});

const CMS = 'https://cms.example';
const API = 'https://api.example/api';
const story = { Slug: 'adaptation', Title: 'Adaptation', MainContent: [{ __component: 'section.section', Title: 'Planning', Text: 'Useful guidance.' }] };

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
  vi.stubEnv('SSR', true);
  vi.stubEnv('VITE_CMS_URL', CMS);
  vi.stubEnv('VITE_CMS_URL_INTERNAL', CMS);
  vi.stubEnv('VITE_API_URL', API);
  vi.stubEnv('VITE_API_URL_INTERNAL', API);
  vi.stubEnv('VITE_DATA_API_URL', 'https://legacy.example/api');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

function pageFetch(overrides = {}) {
  return async (input) => {
    const url = new URL(input);
    const path = url.pathname.replace(/\/$/, '');
    const override = overrides[path];
    if (override) return override();
    if (url.origin === CMS) {
      const content = {
        'case-study-dynamics': [story],
        'case-study-outro': { Title: 'Get involved', Text: 'Contact the team.' },
        'landing-project': { Intro: { Text: 'About the project.' } },
        'landing-analysis-cards': [],
        scenarios: [],
        indicators: [],
        'scenario-presets': [],
        glossaries: [{ Title: 'Warming', Description: 'A useful definition.', Category: 'Climate' }],
      };
      return Response.json({ data: content[path.slice('/api/'.length)] ?? null });
    }
    if (path === '/api/indicators') return Response.json({ indicators: [], failedInstances: [] });
    if (path === '/api/geographies' || path === '/api/geographies/types') return Response.json([]);
    if (path === '/api/methodology-scenarios') return Response.json([{ id: 'Low', instance: 'provide-internal', label: 'Low warming' }]);
    if (path === '/api/meta') return Response.json({ cities: [{ uid: 'lisbon', label: 'Lisbon' }] });
    if (path === '/api/study-locations') return Response.json({ studyLocations: [] });
    if (path === '/api/likelihoods') return Response.json({ likelihoods: [] });
    throw new Error(`Unexpected request: ${input}`);
  };
}

const forbidden = () => Response.json({ error: { message: 'Forbidden' } }, { status: 403 });

test.each([403, 404, 500])('keeps a case study readable when its outro returns %s', async (status) => {
  const { load } = await import('./(default)/case-studies/[slug]/+page.server.js');
  const data = await load({ params: { slug: 'adaptation' }, fetch: pageFetch({ '/api/case-study-outro': () => Response.json({}, { status }) }) });

  expect(data.caseStudy.mainContent[0].text).toContain('Useful guidance.');
  expect(data.caseStudyOutro.unavailable).toBe(true);
});

test('keeps healthy case-study sections when a section cannot be read', async () => {
  const { load } = await import('./(default)/case-studies/[slug]/+page.server.js');
  const broken = { __component: 'image-slider.image-slider', Title: 'Comparison', ImageSliderPair: null };
  const data = await load({
    params: { slug: 'adaptation' },
    fetch: pageFetch({
      '/api/case-study-dynamics': () => Response.json({ data: [{ ...story, MainContent: [broken, ...story.MainContent] }] }),
    }),
  });

  expect(data.caseStudy.mainContent).toEqual([
    expect.objectContaining({ type: 'unavailable', title: 'Comparison' }),
    expect.objectContaining({ type: 'section', text: expect.stringContaining('Useful guidance.') }),
  ]);
  expect(data.caseStudyOutro.title).toBe('Get involved');
});

test('keeps case-study text when catalog metadata is unavailable', async () => {
  const { load } = await import('./(default)/case-studies/[slug]/+page.server.js');
  const data = await load({ params: { slug: 'adaptation' }, fetch: pageFetch({ '/api/geographies': forbidden, '/api/indicators': forbidden }) });
  expect(data.caseStudy.mainContent[0].text).toContain('Useful guidance.');
});

test('distinguishes a blocked case-study collection from a missing case study', async () => {
  const { load } = await import('./(default)/case-studies/[slug]/+page.server.js');
  const data = await load({ params: { slug: 'adaptation' }, fetch: pageFetch({ '/api/case-study-dynamics': forbidden }) });
  expect(data).toMatchObject({ caseStudy: null, contentUnavailable: true });
  await expect(load({ params: { slug: 'unknown' }, fetch: pageFetch() })).rejects.toMatchObject({ status: 404 });
});

test.each([
  ['about', './(default)/about/+page.server.js', 'content'],
  ['contact', './(default)/contact/+page.server.js', 'text'],
  ['issue', './(default)/issues/+page.server.js', 'issues'],
  ['impact', './(default)/methodology/+page.server.js', 'methodology'],
  ['models', './(default)/methodology/models/+page.server.js', 'sections'],
  ['data-processing', './(default)/methodology/data-processing/+page.server.js', 'sections'],
])('%s keeps its page shell when CMS content is blocked or missing', async (endpoint, module, field) => {
  const { load } = await import(module);
  for (const response of [forbidden, () => Response.json({ data: null })]) {
    const data = await load({ fetch: pageFetch({ [`/api/${endpoint}`]: response }) });
    expect(data.contentUnavailable).toBe(true);
    expect(data[field]).toBeDefined();
  }
});

test('shows an error within the About page when its content fails', async () => {
  const { load } = await import('./(default)/about/+page.server.js');
  const { default: About } = await import('./(default)/about/+page.svelte');
  const data = await load({ fetch: pageFetch({ '/api/about': forbidden }) });
  render(About, { data });
  expect(screen.getByRole('heading', { level: 1, name: 'Behind the dashboard' })).toBeTruthy();
  expect(screen.getByRole('alert')).toBeTruthy();
});

test.each(['explore', 'avoid'])('%s keeps its data tools when case-study links fail', async (page) => {
  const { load } = await import(`./(default)/impacts/${page}/+page.server.js`);
  const data = await load({ fetch: pageFetch({ '/api/case-study-dynamics': forbidden }) });
  expect(data.caseStudies).toEqual([]);
  if (page === 'avoid') expect(data.avoidMeta.cities).toEqual([{ uid: 'lisbon', label: 'Lisbon' }]);
});

test('shows a content error instead of empty search results when case studies are blocked', async () => {
  const { load } = await import('./(default)/case-studies/+page.server.js');
  expect(await load({ fetch: pageFetch({ '/api/case-study-dynamics': forbidden }) })).toMatchObject({ caseStudies: [], contentUnavailable: true });
});

test('keeps homepage blocks when project text is malformed', async () => {
  const { load } = await import('./(default)/+page.server.js');
  const data = await load({ fetch: pageFetch({ '/api/landing-project': () => Response.json({ data: { Intro: { Text: {} } } }) }) });
  expect(data.projectSection).toBeNull();
  expect(data.caseStudies).toHaveLength(1);
});

test('keeps scenario data when glossary and preset content fail', async () => {
  const { load } = await import('./(default)/methodology/key-terms/+page.server.js');
  const data = await load({ fetch: pageFetch({ '/api/glossaries': forbidden, '/api/scenario-presets': forbidden }), setHeaders: () => {} });
  expect(await data.glossary).toMatchObject({ content: [], unavailable: true });
  expect(await data.explainer).toMatchObject({ scenarios: [{ uid: 'Low' }], scenarioPresets: [], presetsUnavailable: true });
});

test('does not turn a cancelled page request into a content error', async () => {
  const { load } = await import('./(default)/about/+page.server.js');
  await expect(
    load({
      fetch: async () => {
        throw new DOMException('Cancelled', 'AbortError');
      },
    })
  ).rejects.toMatchObject({ name: 'AbortError' });
});

test.each([
  [
    'network failure',
    () => {
      throw new TypeError('Failed to fetch');
    },
  ],
  [
    'timeout',
    () => {
      throw new DOMException('Timed out', 'TimeoutError');
    },
  ],
  ['invalid JSON', () => new Response('<html>Unavailable</html>')],
])('keeps the page readable after an outro %s', async (_, response) => {
  const { load } = await import('./(default)/case-studies/[slug]/+page.server.js');
  const data = await load({ params: { slug: 'adaptation' }, fetch: pageFetch({ '/api/case-study-outro': response }) });
  expect(data.caseStudy.mainContent[0].text).toContain('Useful guidance.');
  expect(data.caseStudyOutro.unavailable).toBe(true);
});

test('renders working text beside a broken case-study section', async () => {
  const { load } = await import('./(default)/case-studies/[slug]/+page.server.js');
  const { default: CaseStudy } = await import('./(default)/case-studies/[slug]/+page.svelte');
  const data = await load({
    params: { slug: 'adaptation' },
    fetch: pageFetch({
      '/api/case-study-dynamics': () => Response.json({ data: [{ ...story, MainContent: [...story.MainContent, { __component: 'image-slider.image-slider' }] }] }),
    }),
  });
  render(CaseStudy, { data });
  expect(screen.getByText('Useful guidance.')).toBeTruthy();
  expect(screen.getByRole('alert')).toBeTruthy();
});

test('keeps the scenario section visible when the glossary fails', async () => {
  const { load } = await import('./(default)/methodology/key-terms/+page.server.js');
  const { default: KeyTerms } = await import('./(default)/methodology/key-terms/+page.svelte');
  const data = await load({ fetch: pageFetch({ '/api/glossaries': forbidden }), setHeaders: () => {} });
  render(KeyTerms, { data });
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(await screen.findByRole('heading', { name: 'Scenarios', exact: true })).toBeTruthy();
});

test('keeps the avoid page shell when its data source fails', async () => {
  const { load } = await import('./(default)/impacts/avoid/+page.server.js');
  const data = await load({ fetch: pageFetch({ '/api/meta': forbidden }) });
  expect(data).toMatchObject({ avoidMeta: null, contentUnavailable: true });
});

test('reports missing snapshot images within the chart section', async () => {
  const { default: FutureImpacts } = await import('./(default)/case-studies/[slug]/sections/FutureImpacts.svelte');
  render(FutureImpacts, {
    explorerUrl: '/impacts/explore',
    impactGeoDescription: 'Local heat',
    impactTimeDescription: 'Heat over time',
    impactGeoSnapshots: [{ indicator: { uid: 'Heat' }, year: '2050', image: null }],
    impactTimeSnapshots: [{ indicator: { uid: 'Heat' }, image: { url: 'https://images.example/heat.png' } }],
  });
  expect(screen.getByRole('alert')).toBeTruthy();
});

test.each([
  ['about', './(default)/about/+page.server.js', 'Section', 'content', 'Text'],
  ['issue', './(default)/issues/+page.server.js', 'Issues', 'issues', 'Description'],
  ['models', './(default)/methodology/models/+page.server.js', 'Sections', 'sections', 'Text'],
])('%s keeps healthy sections when one text block is malformed', async (endpoint, module, sourceField, resultField, textField) => {
  const { load } = await import(module);
  const data = await load({
    fetch: pageFetch({
      [`/api/${endpoint}`]: () =>
        Response.json({
          data: {
            [sourceField]: [
              { Title: 'Broken', [textField]: {} },
              { Title: 'Working', [textField]: 'Useful guidance.' },
            ],
          },
        }),
    }),
  });
  expect(data[resultField]).toEqual([{ status: 'unavailable' }, expect.objectContaining({ status: 'ready', data: expect.objectContaining({ title: 'Working' }) })]);
});

test('keeps other impact descriptions when one model block is malformed', async () => {
  const { load } = await import('./(default)/methodology/+page.server.js');
  const data = await load({
    fetch: pageFetch({
      '/api/impact': () =>
        Response.json({
          data: {
            Sections: [
              { Impact: 'Heat', Category: 'Models', Title: 'Broken', Text: {} },
              { Impact: 'Heat', Category: 'Models', Title: 'Working', Text: 'Useful guidance.' },
            ],
          },
        }),
    }),
  });
  expect(data.methodology[0].models).toEqual([expect.objectContaining({ unavailable: true }), expect.objectContaining({ title: 'Working' })]);
});

test('keeps healthy glossary entries when one definition is malformed', async () => {
  const { load } = await import('./(default)/methodology/key-terms/+page.server.js');
  const data = await load({
    fetch: pageFetch({
      '/api/glossaries': () =>
        Response.json({
          data: [
            { Title: 'Broken', Category: 'Climate', Description: {} },
            { Title: 'Working', Category: 'Climate', Description: 'Useful definition.' },
          ],
        }),
    }),
    setHeaders: () => {},
  });
  const glossary = await data.glossary;
  expect(glossary.raw).toEqual([expect.objectContaining({ unavailable: true }), expect.objectContaining({ title: 'Working' })]);
  await data.explainer;
});

test('shows an error for an image comparison with missing media', async () => {
  const { load } = await import('./(default)/case-studies/[slug]/+page.server.js');
  const data = await load({
    params: { slug: 'adaptation' },
    fetch: pageFetch({
      '/api/case-study-dynamics': () =>
        Response.json({
          data: [{ ...story, MainContent: [{ __component: 'image-slider.image-slider', ShowThumbnails: true, ImageSliderPair: [{ Image1: null, Image2: null }] }, ...story.MainContent] }],
        }),
    }),
  });
  expect(data.caseStudy.mainContent[0].type).toBe('unavailable');
  expect(data.caseStudy.mainContent[1].text).toContain('Useful guidance.');
});

test('keeps technical scenarios when the CMS descriptions have an invalid shape', async () => {
  const { load } = await import('./(default)/methodology/key-terms/+page.server.js');
  const data = await load({ fetch: pageFetch({ '/api/scenarios': () => Response.json({ data: {} }) }), setHeaders: () => {} });
  expect((await data.explainer).scenarios).toMatchObject([{ uid: 'Low' }]);
  await data.glossary;
});

test('keeps avoid data when CMS indicator descriptions have an invalid shape', async () => {
  const { load } = await import('./(default)/impacts/avoid/+page.server.js');
  const data = await load({ fetch: pageFetch({ '/api/indicators': () => Response.json({ data: {} }) }) });
  expect(data.avoidMeta.cities).toEqual([{ uid: 'lisbon', label: 'Lisbon' }]);
});
