// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import { stringify } from 'qs';
import MapPanel from './MapPanel.svelte';
import { MAP_EMBED_QUERY_OPTIONS, mapEmbedParams, parseMapEmbed } from '$lib/maps/map-embed.js';

const { copy, goto, page } = vi.hoisted(() => ({ copy: vi.fn(() => true), goto: vi.fn(), page: { set: null } }));
vi.mock('copy-to-clipboard', () => ({ default: copy }));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('./ScoreboardMap.svelte', () => import('./MapPanelMap.test.fixture.svelte'));
vi.mock('$app/navigation', () => ({ goto }));
vi.mock('$app/stores', async () => {
  const { writable } = await import('svelte/store');
  const store = writable({ url: new URL('https://provide.example/impacts/eu-scoreboard/indicators?sector=testing&region=Austria') });
  page.set = store.set;
  return { page: { subscribe: store.subscribe } };
});

afterEach(() => {
  cleanup();
  copy.mockClear();
  goto.mockClear();
  page.set({ url: new URL('https://provide.example/impacts/eu-scoreboard/indicators?sector=testing&region=Austria') });
});

const option = (uid) => ({ uid, label: uid });
const definition = { name: 'Maximum Air Temperature', variable: 'Temperature|Max', type: 'choropleth', europeLevel: 'NUTS0', level: 'NUTS2' };
const selection = { indicator: option(definition.name), region: option('Austria'), scenario: option('CurrentPolicies'), year: option('2050') };
const result = { definition, status: 'ready', values: [{ region: 'AT11', value: 3 }], metadata: { unit: 'K' } };
const props = { definition, result, selection, sector: 'testing' };

test("copies a link that embeds the map with its definition and selection", async () => {
  render(MapPanel, props);
  screen.getByText('Copy embed link').closest('button').click();

  const link = new URL(copy.mock.calls[0][0]);
  expect(link.pathname).toBe('/embed/map');
  expect(parseMapEmbed(link)).toEqual({ definition, sector: 'testing', scenario: 'CurrentPolicies', region: 'Austria', year: '2050', rasterScenario: undefined });
});

test('includes rasterScenario in the embed link for a raster indicator', () => {
  const raster = { name: 'Mean Temperature', type: 'raster', indicator: 'Mean Temperature', reference: '1850-1900', time: 'Annual', spatial: 'Area' };
  const scenarios = [{ id: 'CurrentPolicies', rasterName: 'Current Policies' }];
  render(MapPanel, { ...props, definition: raster, selection: { ...selection, indicator: option(raster.name) }, scenarios });
  screen.getByText('Copy embed link').closest('button').click();

  expect(parseMapEmbed(new URL(copy.mock.calls[0][0])).rasterScenario).toBe('Current Policies');
});

test('preserves custom colorRamp commas when clicking a country on a Europe embed', async () => {
  const rampDefinition = { ...definition, colorRamp: ['#ffffcc', '#bd0026'] };
  const europeSelection = { ...selection, region: option('all') };
  const query = stringify(mapEmbedParams(rampDefinition, europeSelection), MAP_EMBED_QUERY_OPTIONS);
  page.set({ url: new URL(`https://provide.example/embed/map?${query}&inline=true`) });

  render(MapPanel, {
    ...props,
    definition: rampDefinition,
    selection: europeSelection,
    result: { definition: rampDefinition, status: 'ready', values: [{ region: 'AUT', value: 3 }], metadata: { unit: 'K' } },
    embeddable: false,
  });

  await fireEvent.click(screen.getByRole('button', { name: 'Select Austria' }));
  const nextUrl = goto.mock.calls[0][0];
  expect(parseMapEmbed(nextUrl)).toMatchObject({ region: 'Austria', definition: { colorRamp: ['#ffffcc', '#bd0026'] } });
  expect(nextUrl.searchParams.get('inline')).toBe('true');
});

test('offers no embed link on a map that is already the embed', () => {
  render(MapPanel, { ...props, embeddable: false });
  expect(screen.getByRole('button', { name: 'About this layer' })).toBeTruthy();
  expect(screen.queryByText('Copy embed link')).toBeNull();
});
