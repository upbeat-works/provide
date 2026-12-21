// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { writeArrayBuffer } from 'geotiff';
import { processMapRequests } from '$lib/maps/impact-geo-grid.js';

vi.mock('$app/environment', () => ({ browser: true }));

vi.mock('svelte', async () => ({
  ...(await vi.importActual('svelte')),
  onMount: (await vi.importActual('svelte/internal')).onMount,
}));

vi.mock('mapbox-gl', () => ({
  Map: class {
    constructor() {
      this.scrollZoom = this.boxZoom = this.dragRotate = this.dragPan = this.keyboard = this.doubleClickZoom = this.touchZoomRotate = { enable() {}, disable() {} };
    }
    on(event, callback) {
      if (event === 'load') queueMicrotask(callback);
    }
    setStyle() {}
    fitBounds() {}
    flyTo() {}
    setPaintProperty() {}
  },
}));

vi.mock('@mapbox/mapbox-gl-sync-move', () => ({ default: vi.fn() }));

const worker = { posts: 0 };
let requests = [];
let caseNumber = 0;
let mismatchComparison = false;
let rasterUnit;
let failMapRequests = false;
let unavailableMapStatus;

vi.mock('$workers/geomask.js?worker', () => ({
  default: class {
    postMessage({ geoData }) {
      worker.posts += 1;
      setTimeout(() => this.onmessage?.({
        data: {
          status: 'finished',
          data: geoData.map(({ features, label }) => ({ label, data: { type: 'FeatureCollection', features } })),
        },
      }), 0);
    }
    terminate() {}
  },
}));

vi.mock('$lib/workers/impact-geo.js?worker', () => ({
  default: class {
    postMessage(requests) {
      processMapRequests(requests, (data) => {
        if (rasterUnit && data.result.data) data.result.data.unit = rasterUnit;
        this.onmessage?.({ data });
      });
    }
    terminate() {}
  },
}));

beforeEach(() => {
  unavailableMapStatus = undefined;
  vi.stubEnv('VITE_DATA_API_URL', 'https://data.example/api');
  caseNumber += 1;
  vi.stubEnv('VITE_API_URL', `https://app-${caseNumber}.example/api`);
  vi.stubGlobal('fetch', vi.fn(async (input) => {
    const url = new URL(String(input));
    requests.push(url);
    if (url.pathname === '/api/impact-geo/') {
      if (failMapRequests) return Response.json({ error: 'Map service unavailable' }, { status: 502 });
      const year = Number(url.searchParams.get('year'));
      if (year === 2030 && unavailableMapStatus) {
        return Response.json({ message: 'Map could not be loaded', isExpected: unavailableMapStatus === 404 }, { status: unavailableMapStatus });
      }
      let longitude = -0.5;
      if (mismatchComparison && url.searchParams.get('scenario') === 'Delayed Transition') longitude = 0.5;
      const tiff = writeArrayBuffer(new Float32Array([year, year + 1, year + 2, year + 3]), {
        width: 2, height: 2, ModelPixelScale: [1, 1, 0], ModelTiepoint: [0, 0, 0, longitude, 1.5, 0],
        GeographicTypeGeoKey: 4326, GTModelTypeGeoKey: 2, GTRasterTypeGeoKey: 1,
      });
      return new Response(tiff, { headers: { 'content-type': 'image/tiff' } });
    }
    if (url.pathname === '/api/geo-shape/') {
      return Response.json({
        data: {
          type: 'FeatureCollection',
          features: [{ type: 'Feature', properties: { uid: 'CMR' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [2, 0], [2, 2], [0, 0]]] } }],
        },
      });
    }
    throw new Error(`Unexpected request: ${url}`);
  }));
  vi.stubGlobal('Worker', class {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    clearRect() {},
    fillRect() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    set fillStyle(value) {},
  });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
});

afterEach(() => {
  cleanup();
  worker.posts = 0;
  requests = [];
  mismatchComparison = false;
  rasterUnit = undefined;
  failMapRequests = false;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test('settles map processing after the request and a year change', async () => {
  const { default: Fixture } = await import('./ImpactGeo.test.fixture.svelte');
  const view = render(Fixture, { year: 2050 });

  await screen.findByRole('heading', { name: 'Mean Temperature map 2050' });
  await waitFor(() => expect(worker.posts).toBeGreaterThan(0));
  await waitFor(() => expect(screen.getByRole('figure').getAttribute('aria-busy')).toBe('false'));
  const firstRuns = worker.posts;
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(worker.posts).toBe(firstRuns);

  await view.rerender({ year: 2100 });

  await screen.findByRole('heading', { name: 'Mean Temperature map 2100' });
  await waitFor(() => expect(worker.posts).toBeGreaterThan(firstRuns));
  await waitFor(() => expect(screen.getByRole('figure').getAttribute('aria-busy')).toBe('false'));
  const secondRuns = worker.posts;
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(worker.posts).toBe(secondRuns);
  expect(requests.filter((url) => url.pathname === '/api/impact-geo/').map((url) => url.searchParams.get('year'))).toEqual(['2050', '2100']);
  expect(requests.some((url) => url.pathname.includes('availability'))).toBe(false);
});

test('uses 2030 when the requested year is outside the supported map years', async () => {
  const { default: Fixture } = await import('./ImpactGeo.test.fixture.svelte');
  render(Fixture, { year: 2040 });
  await screen.findByRole('heading', { name: 'Mean Temperature map 2030' });
  expect(screen.getByRole('combobox', { name: 'Year' }).value).toBe('2030');
});

test('offers the fixed map years and loads the chosen year directly', async () => {
  const { default: Fixture } = await import('./ImpactGeo.test.fixture.svelte');
  render(Fixture, { year: 2050 });
  await screen.findByRole('heading', { name: 'Mean Temperature map 2050' });
  const year = screen.getByRole('combobox', { name: 'Year' });
  expect([...year.options].map((option) => option.value)).toEqual(['2030', '2050', '2070', '2090', '2100', '2200', '2300']);
  await fireEvent.change(year, { target: { value: '2300' } });
  await screen.findByRole('heading', { name: 'Mean Temperature map 2300' });
  expect(requests.filter((url) => url.pathname === '/api/impact-geo/').map((url) => url.searchParams.get('year'))).toEqual(['2050', '2300']);
  expect(requests.some((url) => url.pathname.includes('availability'))).toBe(false);
});

test.each([404, 502])('allows another year to be selected after the map returns HTTP %s', async (status) => {
  unavailableMapStatus = status;
  const { default: Fixture } = await import('./ImpactGeo.test.fixture.svelte');
  render(Fixture, { year: 2030 });
  await screen.findByText('Map could not be loaded');
  await fireEvent.change(screen.getByRole('combobox', { name: 'Year' }), { target: { value: '2050' } });
  await screen.findByRole('heading', { name: 'Mean Temperature map 2050' });
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  expect(screen.getAllByRole('combobox', { name: 'Year' })).toHaveLength(1);
  expect(requests.filter((url) => url.pathname === '/api/impact-geo/').map((url) => url.searchParams.get('year'))).toEqual(['2030', '2050']);
});

test('exports the selected year as a map image and native GeoTIFF', async () => {
  const { default: Fixture } = await import('./ImpactGeo.test.fixture.svelte');
  render(Fixture, { year: 2050, staticMode: false });
  await screen.findByRole('heading', { name: 'Mean Temperature map 2050' });
  await waitFor(() => expect(screen.getByRole('figure').getAttribute('aria-busy')).toBe('false'));
  const dataLink = await screen.findByRole('link', { name: 'Download data' });
  const dataUrl = new URL(dataLink.href);
  expect(dataUrl.origin + dataUrl.pathname).toBe(`${import.meta.env.VITE_API_URL}/impact-geo/`);
  expect(dataUrl.searchParams.get('scenario')).toBe('Low Demand');
  expect(dataUrl.searchParams.get('year')).toBe('2050');
  expect(dataUrl.searchParams.get('instance')).toBe('provide-internal');
  expect(dataUrl.searchParams.get('resolution')).toBe('native');
  expect(dataUrl.searchParams.get('format')).toBe('geotiff');
  expect(screen.queryByRole('radio', { name: 'netcdf' })).toBeNull();
  await fireEvent.click(screen.getByRole('button', { name: 'Download map' }));
  const image = await screen.findByRole('button', { name: 'Download map as png file' });
  const imageUrl = new URL(image.getAttribute('data-graph'));
  expect(imageUrl.pathname).toBe('/embed/impact-geo');
  expect(imageUrl.searchParams.get('year')).toBe('2050');
});

test('offers scenario selection with GeoTIFF only in multi-scenario download menu', async () => {
  const { default: Fixture } = await import('./ImpactGeo.test.fixture.svelte');
  render(Fixture, { year: 2050, compare: true, staticMode: false });
  await screen.findByText('Low Demand');
  await waitFor(() => expect(screen.getByRole('figure').getAttribute('aria-busy')).toBe('false'));
  await fireEvent.click(screen.getByRole('button', { name: 'Download data' }));
  const dataLink = await screen.findByRole('link', { name: 'Download data' });
  const dataUrl = new URL(dataLink.href);
  expect(dataUrl.searchParams.get('format')).toBe('geotiff');
  expect(screen.queryByRole('radio', { name: 'netcdf' })).toBeNull();
});

test('loads both canonical scenarios in their selected order', async () => {
  const { default: Fixture } = await import('./ImpactGeo.test.fixture.svelte');
  render(Fixture, { year: 2050, compare: true });
  await screen.findByText('Low Demand');
  await screen.findByText('2020 Climate Policies');
  await waitFor(() => expect(requests.some((url) => url.searchParams.get('scenario') === '2020 Climate Policies')).toBe(true));
  await waitFor(() => expect(screen.getByRole('figure').getAttribute('aria-busy')).toBe('false'));
});

test('keeps comparison controls usable when grids cannot be subtracted', async () => {
  mismatchComparison = true;
  const { default: Fixture } = await import('./ImpactGeo.test.fixture.svelte');
  const view = render(Fixture, { year: 2050, compare: true, alternateComparison: true, displayOption: 'difference' });
  await screen.findByRole('alert');
  expect(screen.getByText('Map comparison is not available')).toBeTruthy();
  expect(screen.getByText('Map grids cannot be compared')).toBeTruthy();
  await fireEvent.click(screen.getByRole('button', { name: 'Show side by side' }));
  await waitFor(() => expect(screen.queryByText('Map comparison is not available')).toBeNull());
  await waitFor(() => expect(view.container.querySelectorAll('.map')).toHaveLength(2));
});

test('labels a side-by-side raster unit error as a map failure', async () => {
  rasterUnit = 'kelvin';
  const { default: Fixture } = await import('./ImpactGeo.test.fixture.svelte');
  render(Fixture, { year: 2050, compare: true, unitComparison: true });
  await screen.findByText('Map unavailable');
  expect(screen.queryByText('Map comparison is not available')).toBeNull();
});


test('retries a failed raster request and displays the selected map', async () => {
  failMapRequests = true;
  const { default: Fixture } = await import('./ImpactGeo.test.fixture.svelte');
  render(Fixture, { year: 2050 });
  await screen.findByText('Map service unavailable');
  failMapRequests = false;
  await fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByRole('heading', { name: 'Mean Temperature map 2050' });
  await waitFor(() => expect(screen.getByRole('figure').getAttribute('aria-busy')).toBe('false'));
  expect(requests.filter((url) => url.pathname === '/api/impact-geo/')).toHaveLength(2);
});

test('explains the reference baseline, legend caption, and layer metadata for maps', async () => {
  const { default: Fixture } = await import('./ImpactGeo.test.fixture.svelte');
  render(Fixture, { year: 2050, staticMode: false });

  await screen.findByText(
    'Projected change in Mean Temperature for Cameroon in 2050 under Low Demand, relative to 2011-2020 (Present Day) — 50th percentile, Annual, Area.'
  );
  expect(screen.getByText('Relative to 2011-2020 (Present Day)')).toBeTruthy();

  await fireEvent.click(screen.getByRole('button', { name: 'About the data' }));
  expect(screen.getByText('Reference period')).toBeTruthy();
  expect(screen.getByText('2011-2020 (Present Day)')).toBeTruthy();
  expect(screen.getByText('50th Percentile')).toBeTruthy();
  expect(screen.getByText('MESMER')).toBeTruthy();
  expect(screen.getByText('PROVIDE')).toBeTruthy();
});

test('explains absolute values and difference subtraction direction on the map and legend', async () => {
  const { default: Fixture } = await import('./ImpactGeo.test.fixture.svelte');
  const view = render(Fixture, { year: 2050, reference: 'Absolute Values (No Change)' });

  await screen.findByText(
    'Projected Mean Temperature for Cameroon in 2050 under Low Demand — absolute values, 50th percentile, Annual, Area.'
  );
  expect(screen.getByText('Absolute values')).toBeTruthy();

  await view.rerender({ year: 2050, compare: true, displayOption: 'difference', reference: '2011-2020 (Present Day)' });
  await screen.findByText(
    'Projected difference in Mean Temperature for Cameroon in 2050: 2020 Climate Policies minus Low Demand — 50th percentile, Annual, Area.'
  );
  expect(screen.getByText('2020 Climate Policies − Low Demand')).toBeTruthy();
});

test('renders template-like characters in reference parameters as literal text', async () => {
  const { default: Fixture } = await import('./ImpactGeo.test.fixture.svelte');
  render(Fixture, { year: 2050, reference: '{{1+1}}' });

  await screen.findByText(
    'Projected change in Mean Temperature for Cameroon in 2050 under Low Demand, relative to {{1+1}} — 50th percentile, Annual, Area.'
  );
});
