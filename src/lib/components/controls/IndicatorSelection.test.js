// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { get } from 'svelte/store';
import IndicatorSelection from './IndicatorSelection.svelte';
import { runtimeCatalog } from '$stores/runtime-catalog.js';
import { catalogFlow } from '$stores/catalog-flow.js';
import { CURRENT_INDICATOR, SELECTION_MODE } from '$stores/state.js';

const resourceFixture = vi.hoisted(() => ({ client: undefined, persistence: undefined }));
vi.mock('$lib/requests/index.js', async (importOriginal) => {
  const core = await importOriginal();
  return {
    ...core,
    requestResources: {
      acquire(...args) {
        resourceFixture.client ??= core.createRequestResources({ persistence: resourceFixture.persistence });
        return resourceFixture.client.acquire(...args);
      },
    },
  };
});

const nativeFetch = globalThis.fetch;
const indicator = {
  uid: 'flood/depth',
  label: 'Flood depth',
  instance: 'source-b',
  unit: 'm',
};

beforeEach(() => {
  resourceFixture.client = undefined;
  resourceFixture.persistence = undefined;
  HTMLElement.prototype.scrollTo = vi.fn();
  globalThis.IntersectionObserver = class {
    observe() {}
    disconnect() {}
  };
  runtimeCatalog.selectIndicator(undefined);
  runtimeCatalog.selectGeography(undefined);
  globalThis.fetch = vi.fn(async (input) => {
    const url = String(input);
    if (url.includes('/app/indicator-details/')) {
      return Response.json({ id: indicator.uid, instance: indicator.instance, parameters: [] });
    }
    if (url.includes('/api/geography-availability')) {
      return Response.json({ geographyIds: [] });
    }
    throw new Error(`Unexpected request: ${url}`);
  });
});

afterEach(() => {
  cleanup();
  catalogFlow.stop();
  runtimeCatalog.selectIndicator(undefined);
  runtimeCatalog.selectGeography(undefined);
  runtimeCatalog.indicatorFilters.set({});
  SELECTION_MODE.set('geography');
  globalThis.fetch = nativeFetch;
  vi.restoreAllMocks();
});

describe('IndicatorSelection', () => {
  test('shows available filter values for the preview and removes them when the next indicator has none', async () => {
    globalThis.fetch = vi.fn(async (input) => {
      if (String(input).includes('Heat')) return Response.json({ id: 'Heat', instance: indicator.instance, description: 'Heat description.' });
      return Response.json({
        id: indicator.uid, instance: indicator.instance, description: 'Flood description.',
        project: 'PROVIDE', dataSources: ['CMIP6'], spatialResolutions: ['0.5°', '1°'], temporalResolutions: ['Annual'],
      });
    });
    render(IndicatorSelection, {
      indicatorIndexRequest: { status: 'success', data: { indicators: [
        { ...indicator, sector: 'water' },
        { ...indicator, uid: 'Heat', label: 'Heat', sector: 'health' },
      ], failedInstances: [] } },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Select an indicator' }));
    await fireEvent.mouseOver(screen.getByRole('button', { name: 'Flood depth' }));
    await screen.findByText('Flood description.');
    const tags = screen.getByText('Water', { exact: false });
    for (const value of ['PROVIDE', 'CMIP6', '0.5°', '1°', 'Annual']) expect(tags.textContent).toContain(value);

    await fireEvent.mouseOver(screen.getByRole('button', { name: 'Heat' }));
    await screen.findByText('Heat description.');
    expect(screen.getByText('Health')).toBeTruthy();
    for (const value of ['PROVIDE', 'CMIP6', '0.5°', '1°', 'Annual']) expect(screen.queryByText(value, { exact: false })).toBeNull();
    expect(get(runtimeCatalog.selection).indicator).toBeUndefined();
  });

  test('reuses saved details when reopening the selector and after reloading the page', async () => {
    let saved;
    resourceFixture.persistence = {
      persistClient: vi.fn((value) => { saved = structuredClone(value); }),
      restoreClient: () => saved,
      removeClient: () => { saved = undefined; },
    };
    globalThis.fetch = vi.fn(async () => Response.json({
      id: indicator.uid, instance: indicator.instance, description: 'Saved flood description.',
      project: 'PROVIDE', dataSources: ['CMIP6'], spatialResolutions: ['0.5°'], temporalResolutions: ['Annual'],
    }));
    const props = {
      indicatorIndexRequest: { status: 'success', data: { indicators: [indicator], failedInstances: [] } },
    };
    render(IndicatorSelection, props);
    await fireEvent.click(screen.getByRole('button', { name: 'Select an indicator' }));
    await fireEvent.mouseOver(screen.getByRole('button', { name: 'Flood depth' }));
    expect(await screen.findByText('Saved flood description.')).toBeTruthy();
    await waitFor(() => expect(resourceFixture.persistence.persistClient).toHaveBeenCalled());

    await fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Select an indicator' }));
    expect(await screen.findByText('Saved flood description.')).toBeTruthy();
    for (const value of ['PROVIDE', 'CMIP6', '0.5°', 'Annual']) expect(screen.getByText(value, { exact: false })).toBeTruthy();
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);

    cleanup();
    resourceFixture.client = undefined;
    render(IndicatorSelection, props);
    await fireEvent.click(screen.getByRole('button', { name: 'Select an indicator' }));
    await fireEvent.mouseOver(screen.getByRole('button', { name: 'Flood depth' }));
    expect(await screen.findByText('Saved flood description.')).toBeTruthy();
    for (const value of ['PROVIDE', 'CMIP6', '0.5°', 'Annual']) expect(screen.getByText(value, { exact: false })).toBeTruthy();
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(get(runtimeCatalog.selection).indicator).toBeUndefined();
  });

  test.each(['hover', 'focus', 'choose'])('loads a description on %s without applying the indicator', async (action) => {
    globalThis.fetch = vi.fn(async () => Response.json({
      id: indicator.uid, instance: indicator.instance, parameters: [], description: 'Published flood description.',
    }));
    render(IndicatorSelection, {
      indicatorIndexRequest: { status: 'success', data: { indicators: [indicator], failedInstances: [] } },
    });
    expect(globalThis.fetch).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole('button', { name: 'Select an indicator' }));
    if (action === 'choose') await fireEvent.click(screen.getByRole('radio', { name: 'Flood depth' }));
    else if (action === 'focus') await fireEvent.focus(screen.getByRole('button', { name: 'Flood depth' }));
    else await fireEvent.mouseOver(screen.getByRole('button', { name: 'Flood depth' }));

    expect(await screen.findByText('Published flood description.')).toBeTruthy();
    expect(get(runtimeCatalog.selection).indicator).toBeUndefined();
    expect(get(runtimeCatalog.indicatorDetails).status).toBe('idle');
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(globalThis.fetch).toHaveBeenCalledWith('/app/indicator-details/flood%2Fdepth?instance=source-b', { signal: expect.any(AbortSignal) });
  });

  test('keeps the preview on the latest source when an earlier request finishes late', async () => {
    let finishFirst;
    let firstSignal;
    const pending = new Promise((resolve) => { finishFirst = resolve; });
    globalThis.fetch = vi.fn((input, { signal }) => {
      if (String(input).endsWith('instance=source-a')) {
        firstSignal = signal;
        return pending;
      }
      return Promise.resolve(Response.json({ id: indicator.uid, instance: 'source-b', description: 'Source B description.' }));
    });
    render(IndicatorSelection, {
      indicatorIndexRequest: { status: 'success', data: { indicators: [
        { ...indicator, instance: 'source-a', label: 'Flood A' },
        { ...indicator, label: 'Flood B' },
      ], failedInstances: [] } },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Select an indicator' }));
    await fireEvent.mouseOver(screen.getByRole('button', { name: 'Flood A' }));
    await waitFor(() => expect(firstSignal).toBeDefined());
    await fireEvent.mouseOver(screen.getByRole('button', { name: 'Flood B' }));

    expect(await screen.findByText('Source B description.')).toBeTruthy();
    expect(firstSignal.aborted).toBe(true);
    finishFirst(Response.json({ id: indicator.uid, instance: 'source-a', description: 'Source A description.' }));
    await fireEvent.mouseLeave(screen.getByRole('button', { name: 'Flood B' }));
    expect(screen.getByText('Source B description.')).toBeTruthy();
    expect(screen.queryByText('Source A description.')).toBeNull();
    expect(get(runtimeCatalog.selection).indicator).toBeUndefined();
  });

  test('retries a failed preview without applying the indicator', async () => {
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: 'Unavailable' }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ id: indicator.uid, instance: indicator.instance, description: 'Recovered description.' }));
    render(IndicatorSelection, {
      indicatorIndexRequest: { status: 'success', data: { indicators: [indicator], failedInstances: [] } },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Select an indicator' }));
    await fireEvent.click(screen.getByRole('radio', { name: 'Flood depth' }));
    await fireEvent.click(await screen.findByRole('button', { name: 'Retry details' }));

    expect(await screen.findByText('Recovered description.')).toBeTruthy();
    expect(get(runtimeCatalog.selection).indicator).toBeUndefined();
  });

  test('cancels the preview when the selector closes', async () => {
    let signal;
    globalThis.fetch = vi.fn((_input, options) => {
      signal = options.signal;
      return new Promise(() => {});
    });
    render(IndicatorSelection, {
      indicatorIndexRequest: { status: 'success', data: { indicators: [indicator], failedInstances: [] } },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Select an indicator' }));
    await fireEvent.mouseOver(screen.getByRole('button', { name: 'Flood depth' }));
    await waitFor(() => expect(signal).toBeDefined());
    await fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' });

    await waitFor(() => expect(signal.aborted).toBe(true));
    expect(get(runtimeCatalog.selection).indicator).toBeUndefined();
  });

  test('keeps a recovered selection through another geography source failure', async () => {
    const heat = { id: 'Heat', label: 'Heat', instance: 'source-b', unit: 'days' };
    globalThis.fetch = vi.fn(async (input) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname.startsWith('/app/indicator-details/')) return Response.json({ ...heat, parameters: [] });
      if (url.pathname.endsWith('/api/geography-availability')) return Response.json({ geographyIds: ['Austria'] });
      if (url.pathname.endsWith('/api/scenario-availability')) return Response.json({ scenarios: [] });
      if (!url.pathname.endsWith('/api/indicators') && !url.pathname.endsWith('/api/indicators/filters')) throw new Error(`Unexpected request: ${url}`);
      if (!url.searchParams.has('region')) {
        return Response.json({ indicators: [], failedInstances: [{ instance: 'source-b', code: 'unavailable' }] });
      }
      if (url.searchParams.get('region') === 'Austria') return Response.json({ indicators: [heat], failedInstances: [] });
      return Response.json({ indicators: [], failedInstances: [{ instance: 'source-b', code: 'unavailable' }] });
    });
    SELECTION_MODE.set('geography');
    runtimeCatalog.selectGeography('Germany');
    await runtimeCatalog.loadIndicatorIndex();
    render(IndicatorSelection);
    await fireEvent.click(screen.getByRole('button', { name: 'Select an indicator' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Retry missing sources' })).toBeTruthy());

    runtimeCatalog.selectGeography('Austria');

    await waitFor(() => expect(screen.getByRole('radio', { name: 'Heat' })).toBeTruthy());
    expect(screen.queryByText('No indicators found.')).toBeNull();
    await fireEvent.click(screen.getByRole('radio', { name: 'Heat' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(get(runtimeCatalog.selection).indicator).toEqual({ id: 'Heat', instance: 'source-b' });
    await waitFor(() => expect(get(runtimeCatalog.indicatorDetails).status).toBe('success'));

    runtimeCatalog.selectGeography('France');
    await fireEvent.click(screen.getByRole('button', { name: 'Heat' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Retry missing sources' })).toBeTruthy());
    expect(screen.getByRole('radio', { name: 'Heat' })).toBeTruthy();
    expect(get(CURRENT_INDICATOR).unit.uid).toBe('days');
    expect(get(runtimeCatalog.selection).indicator).toEqual({ id: 'Heat', instance: 'source-b' });
  });

  test('uses fresh units and removes withdrawn indicators after switching mode and refreshing the index', async () => {
    const heat = { id: 'Heat', label: 'Heat', instance: 'source-b', unit: 'days' };
    const flood = { id: 'Flood', label: 'Flood', instance: 'source-b', unit: 'm' };
    let index = [heat, flood];
    globalThis.fetch = vi.fn(async (input) => {
      const url = new URL(String(input), 'http://localhost');
      if (!url.pathname.endsWith('/api/indicators') && !url.pathname.endsWith('/api/indicators/filters')) throw new Error(`Unexpected request: ${url}`);
      const indicators = url.searchParams.has('region') ? [heat, flood] : index;
      return Response.json({ indicators, failedInstances: [] });
    });
    SELECTION_MODE.set('geography');
    runtimeCatalog.selectGeography('Austria');
    await runtimeCatalog.loadIndicatorIndex();
    render(IndicatorSelection);
    await fireEvent.click(screen.getByRole('button', { name: 'Select an indicator' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Flood' })).toBeTruthy());
    runtimeCatalog.selectIndicator({ id: heat.id, instance: heat.instance });

    SELECTION_MODE.set('indicator');
    await waitFor(() => expect(get(runtimeCatalog.filteredIndicators).status).toBe('idle'));
    index = [{ ...heat, unit: 'hours' }];
    await runtimeCatalog.loadIndicatorIndex({ refresh: true });

    await waitFor(() => expect(get(CURRENT_INDICATOR).unit.uid).toBe('hours'));
    expect(screen.queryByRole('radio', { name: 'Flood' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Heat' })).toBeTruthy();
  });

  test('shows progress beside the filters while a filtered list loads', async () => {
    const heat = { id: 'Heat', label: 'Heat', instance: 'source-b', unit: 'days' };
    const filters = [
      { key: 'Sector', label: 'Sector', color: 'grass', options: [{ value: 'Health', count: 1 }] },
      { key: 'Project', label: 'Project', color: 'pink', options: [{ value: 'PROVIDE', count: 1 }] },
      { key: 'Data Source', label: 'Data Source', color: 'gray', options: [] },
      { key: 'Spatial Resolution', label: 'Spatial Resolution', color: 'orange', options: [] },
      { key: 'Temporal Resolution', label: 'Temporal', color: 'sky', options: [] },
    ];
    let finishRequest;
    const pendingResponse = new Promise((resolve) => { finishRequest = resolve; });
    globalThis.fetch = vi.fn(async (input) => {
      // The component fetches a relative path; give it a base so the mock can
      // read its params instead of throwing on an invalid URL.
      const url = new URL(String(input), 'http://localhost');
      if (!url.pathname.endsWith('/api/indicators') && !url.pathname.endsWith('/api/indicators/filters')) throw new Error(`Unexpected request: ${url}`);
      if (url.searchParams.get('Sector') === 'Health') return pendingResponse;
      return Response.json({ indicators: [heat], failedInstances: [], filters });
    });
    SELECTION_MODE.set('indicator');
    await Promise.all([runtimeCatalog.loadIndicatorIndex(), runtimeCatalog.loadFilterGroups()]);
    render(IndicatorSelection);

    await fireEvent.click(screen.getByRole('button', { name: 'Select an indicator' }));
    await fireEvent.click(screen.getByRole('button', { name: /Advanced Filters/ }));
    for (const { label } of filters) expect(screen.getByText(label)).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: /Health/ }));

    expect(get(runtimeCatalog.indicatorFilters)).toEqual({ Sector: ['Health'] });
    expect(get(runtimeCatalog.filteredIndicators).status).toBe('loading');
    expect(get(runtimeCatalog.indicatorIndex).status).toBe('success');
    await waitFor(() => expect(screen.getByText('Updating indicators…')).toBeTruthy());
    finishRequest(Response.json({ indicators: [heat], failedInstances: [], filters }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Heat' })).toBeTruthy());
    for (const { label } of filters) expect(screen.getByText(label)).toBeTruthy();
  });

  test('restores the list when an empty filter is deselected', async () => {
    const heat = { id: 'Heat', label: 'Heat', instance: 'source-b', unit: 'days' };
    const flood = { id: 'Flood', label: 'Flood', instance: 'source-b', unit: 'm' };
    const filters = [{ key: 'Sector', label: 'Sector', color: 'grass', options: [{ value: 'Health', count: 1 }, { value: 'Water', count: 0 }] }];
    const emptyFilters = [{ key: 'Sector', label: 'Sector', color: 'grass', options: [{ value: 'Health', count: 0 }, { value: 'Water', count: 0 }] }];
    let regionRequests = 0;
    globalThis.fetch = vi.fn(async (input) => {
      // The component fetches a relative path; give it a base so the mock can
      // read its params instead of throwing on an invalid URL.
      const url = new URL(String(input), 'http://localhost');
      if (!url.pathname.endsWith('/api/indicators') && !url.pathname.endsWith('/api/indicators/filters')) throw new Error(`Unexpected request: ${url}`);
      if (url.searchParams.get('Sector') === 'Health') return Response.json({ indicators: [], failedInstances: [], filters: emptyFilters });
      if (url.pathname.endsWith('/api/indicators') && url.searchParams.get('region') === 'DEU' && !url.searchParams.has('Sector')) {
        regionRequests++;
        if (regionRequests > 1) return Response.json({ error: 'Repeated region request' }, { status: 503 });
      }
      return Response.json({ indicators: [heat, flood], failedInstances: [], filters });
    });
    runtimeCatalog.selectGeography('DEU');
    await Promise.all([runtimeCatalog.loadIndicatorIndex(), runtimeCatalog.loadFilterGroups()]);
    render(IndicatorSelection);

    await fireEvent.click(screen.getByRole('button', { name: 'Select an indicator' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Heat' })).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: /Advanced Filters/ }));
    await screen.findByRole('button', { name: 'Health 1' });
    expect(screen.queryByRole('button', { name: /Water/ })).toBeNull();
    expect(get(runtimeCatalog.indicatorFilters)).toEqual({});
    await fireEvent.click(screen.getByRole('button', { name: /Health/ }));
    await waitFor(() => expect(screen.getByText('No indicators found.')).toBeTruthy());

    expect(screen.getByRole('button', { name: 'Health', exact: true }).disabled).toBe(false);
    await fireEvent.click(screen.getByRole('button', { name: 'Health', exact: true }));
    expect(get(runtimeCatalog.indicatorFilters)).toEqual({});
    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Heat' })).toBeTruthy();
      expect(screen.getByRole('radio', { name: 'Flood' })).toBeTruthy();
    });
    expect(regionRequests).toBe(1);
  });

  test('applies a staged source-bound indicator choice from the modal footer', async () => {
    render(IndicatorSelection, {
      indicatorIndexRequest: {
        status: 'success',
        data: { indicators: [indicator], failedInstances: [] },
      },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Select an indicator' }));
    await fireEvent.click(screen.getByRole('radio', { name: 'Flood depth' }));

    expect(screen.getByRole('button', { name: 'Apply' })).toBeTruthy();
    expect(get(runtimeCatalog.selection).indicator).toBeUndefined();
    await fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByRole('button', { name: 'Flood depth' })).toBeTruthy();
      expect(globalThis.fetch).toHaveBeenCalledWith(expect.stringMatching(/\/app\/indicator-details\/flood%2Fdepth\?instance=source-b$/), { signal: expect.any(AbortSignal) });
      expect(globalThis.fetch).toHaveBeenCalledWith(expect.stringMatching(/\/api\/geography-availability\?indicator=flood%2Fdepth&instance=source-b$/), { signal: expect.any(AbortSignal) });
    });
  });
});
