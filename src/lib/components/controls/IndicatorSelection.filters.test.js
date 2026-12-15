// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import { get } from 'svelte/store';
import { catalogFlow } from '$stores/catalog-flow.js';
import { runtimeCatalog } from '$stores/runtime-catalog.js';
import { SELECTION_MODE } from '$stores/state.js';
import IndicatorSelection from './IndicatorSelection.svelte';

vi.mock('$app/stores', async () => {
  const { writable } = await import('svelte/store');
  return { page: writable({ url: new URL('http://localhost/'), data: { featureFlags: { euScoreboard: true } } }) };
});

afterEach(() => {
  cleanup();
  catalogFlow.stop();
  runtimeCatalog.indicatorFilters.set({});
  runtimeCatalog.selectGeography(undefined);
  SELECTION_MODE.set('geography');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('updates other filter counts, disables empty options, and restores them when cleared', async () => {
  const biodiversity = { id: 'Pollinators', label: 'Pollinators', instance: 'provide', unit: '%' };
  const heat = { id: 'Heat', label: 'Heat', instance: 'sparccle', unit: 'days' };
  const filters = [
    {
      key: 'Sector',
      label: 'Sector',
      color: 'grass',
      options: [
        { value: 'Biodiversity', count: 1 },
        { value: 'Health', count: 1 },
      ],
    },
    {
      key: 'Project',
      label: 'Project',
      color: 'pink',
      options: [
        { value: 'PROVIDE', count: 1 },
        { value: 'SPARCCLE', count: 1 },
      ],
    },
    { key: 'Data Source', label: 'Data Source', color: 'gray', options: [{ value: 'CMIP6', count: 2 }] },
    {
      key: 'Spatial Resolution',
      label: 'Spatial Resolution',
      color: 'orange',
      options: [
        { value: 'Global', count: 1 },
        { value: 'National', count: 1 },
      ],
    },
    {
      key: 'Temporal Resolution',
      label: 'Temporal',
      color: 'sky',
      options: [
        { value: 'Annual', count: 1 },
        { value: 'Monthly', count: 1 },
      ],
    },
  ];
  const scopedFilters = filters.map((group) => ({
    ...group,
    options: group.options.map((option) => ({ ...option, count: ['SPARCCLE', 'National', 'Monthly'].includes(option.value) ? 0 : 1 })),
  }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname === '/api/indicators/filters') return Response.json({ filters, failedInstances: [] });
      if (url.pathname !== '/api/indicators') throw new Error(`Unexpected request: ${url}`);
      if (url.searchParams.get('Sector') === 'Biodiversity') {
        return Response.json({ indicators: [biodiversity], filters: scopedFilters, failedInstances: [] });
      }
      return Response.json({ indicators: [biodiversity, heat], filters, failedInstances: [] });
    })
  );
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
  HTMLElement.prototype.scrollTo = vi.fn();
  SELECTION_MODE.set('indicator');
  await runtimeCatalog.loadIndicatorIndex({ refresh: true });
  render(IndicatorSelection);
  await fireEvent.click(screen.getByRole('button', { name: 'Select an indicator' }));
  await fireEvent.click(screen.getByRole('button', { name: /Advanced Filters/ }));
  expect((await screen.findByRole('button', { name: 'SPARCCLE 1' })).disabled).toBe(false);

  await fireEvent.click(screen.getByRole('button', { name: 'Biodiversity 1' }));
  await waitFor(() => expect(screen.queryByRole('radio', { name: 'Heat' })).toBeNull());
  for (const name of ['SPARCCLE', 'National', 'Monthly']) {
    const option = await screen.findByRole('button', { name, exact: true });
    expect(option.disabled).toBe(true);
  }
  expect(get(runtimeCatalog.indicatorFilters)).toEqual({ Sector: ['Biodiversity'] });
  expect(screen.getByRole('button', { name: 'CMIP6 1' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Health 1' }).disabled).toBe(false);

  await fireEvent.click(screen.getByRole('button', { name: /Clear/ }));
  for (const name of ['SPARCCLE 1', 'National 1', 'Monthly 1']) {
    expect((await screen.findByRole('button', { name })).disabled).toBe(false);
  }
  expect(screen.getByRole('button', { name: 'CMIP6 2' })).toBeTruthy();
  expect(await screen.findByRole('radio', { name: 'Heat' })).toBeTruthy();
});

test('offers filters after the region indicator request fails', async () => {
  const heat = { id: 'Heat', label: 'Heat', instance: 'source-b', unit: 'days' };
  const flood = { id: 'Flood', label: 'Flood', instance: 'source-b', unit: 'm' };
  const sector = { key: 'Sector', label: 'Sector', color: 'grass' };
  const health = { value: 'Health', count: 1 };
  const water = { value: 'Water', count: 1 };
  const filters = [{ ...sector, options: [health, water] }];
  const scopedFilters = [{ ...sector, options: [health, water] }];
  const franceResponse = Promise.withResolvers();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname.endsWith('/api/indicators/filters')) return Response.json({ filters, failedInstances: [] });
      if (!url.pathname.endsWith('/api/indicators')) throw new Error(`Unexpected request: ${url}`);
      if (!url.searchParams.has('region')) return Response.json({ indicators: [heat, flood], failedInstances: [] });
      if (url.searchParams.get('region') === 'France') return franceResponse.promise;
      if (url.searchParams.get('Sector') === 'Health') return Response.json({ indicators: [heat], failedInstances: [], filters: scopedFilters });
      return Response.json({ error: 'Offline' }, { status: 503 });
    })
  );
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
  HTMLElement.prototype.scrollTo = vi.fn();
  runtimeCatalog.selectGeography('Spain');
  await runtimeCatalog.loadIndicatorIndex();
  render(IndicatorSelection);
  await fireEvent.click(screen.getByRole('button', { name: 'Select an indicator' }));
  await screen.findByRole('button', { name: 'Retry indicators' });

  await fireEvent.click(screen.getByRole('button', { name: /Advanced Filters/ }));
  await fireEvent.click(await screen.findByRole('button', { name: /Health/ }));

  await screen.findByRole('radio', { name: 'Heat' });
  expect(screen.getByRole('button', { name: 'Water 1' }).disabled).toBe(false);
  expect(screen.getByRole('radio', { name: 'Heat' })).toBeTruthy();
  expect(screen.queryByRole('radio', { name: 'Flood' })).toBeNull();

  runtimeCatalog.selectGeography('France');
  expect((await screen.findByRole('button', { name: 'Water 1' })).disabled).toBe(false);
  franceResponse.resolve(Response.json({ error: 'Offline' }, { status: 503 }));
  await screen.findByRole('button', { name: 'Retry indicators' });
  expect(screen.getByRole('button', { name: 'Water 1' }).disabled).toBe(false);
  expect(screen.getByRole('button', { name: /Clear/ })).toBeTruthy();
});
