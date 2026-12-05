// @vitest-environment node
import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

test.each([
  ['no language setting', undefined],
  ['an en language setting', 'en'],
])('loads published English content with %s', async (_, locale) => {
  vi.stubEnv('SSR', true);
  vi.stubEnv('VITE_CMS_URL', 'https://cms.example');
  vi.stubEnv('VITE_CMS_URL_INTERNAL', 'https://cms.example');
  vi.stubEnv('VITE_STRAPI_LOCALE', locale);
  const fetch = async (input) => {
    const url = new URL(input);
    if (url.searchParams.get('locale') !== 'en-EU') return Response.json({ data: [] });
    if (url.pathname === '/api/about') return Response.json({ data: { Section: [{ Title: 'About', Text: 'Published page text.' }] } });
    if (url.pathname === '/api/indicators') return Response.json({ data: [{ UID: 'Heat', Description: 'Published indicator text.' }] });
    if (url.pathname === '/api/scenarios') return Response.json({ data: [{ UID: 'Policies', Description: 'Published scenario text.', Label: 'Current policies' }] });
    throw new Error(`Unexpected CMS path: ${url.pathname}`);
  };
  const { loadFromStrapi } = await import('./apis.js');
  const { loadIndicatorDescription, loadScenarioDescription, loadScenarioLabels } = await import('../server/catalog-content.js');

  await expect(loadFromStrapi('about', fetch)).resolves.toEqual({ Section: [{ Title: 'About', Text: 'Published page text.' }] });
  await expect(loadIndicatorDescription(fetch, { id: 'Heat' })).resolves.toEqual({ description: 'Published indicator text.', failed: false });
  await expect(loadScenarioDescription(fetch, { id: 'Policies' })).resolves.toEqual({ description: 'Published scenario text.', failed: false });
  await expect(loadScenarioLabels(fetch, { ids: ['Policies'] })).resolves.toEqual({ Policies: 'Current policies' });
});
