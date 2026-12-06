// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import MapPanel from './MapPanel.svelte';
import { parseMapEmbed } from '$lib/maps/map-embed.js';

const { copy } = vi.hoisted(() => ({ copy: vi.fn(() => true) }));
vi.mock('copy-to-clipboard', () => ({ default: copy }));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('./ScoreboardMap.svelte', () => import('./MapPanelMap.test.fixture.svelte'));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$app/stores', async () => {
  const { readable } = await import('svelte/store');
  return { page: readable({ url: new URL('https://provide.example/impacts/eu-scoreboard/indicators?sector=testing&region=Austria') }) };
});

afterEach(() => {
  cleanup();
  copy.mockClear();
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
  expect(parseMapEmbed(link)).toEqual({ definition, scenario: 'CurrentPolicies', region: 'Austria', year: '2050', rasterScenario: undefined });
});

test('offers no embed link on a map that is already the embed', () => {
  render(MapPanel, { ...props, embeddable: false });
  expect(screen.getByRole('button', { name: 'About this layer' })).toBeTruthy();
  expect(screen.queryByText('Copy embed link')).toBeNull();
});
