import { afterEach, describe, expect, test, vi } from 'vitest';
import { filterRegionalBoundaries, loadRegionalBoundaries } from './boundaries';

const austria = { type: 'Feature', properties: { NUTS_ID: 'AT11', CNTR_CODE: 'AT', LEVL_CODE: 2 }, geometry: null } as unknown as GeoJSON.Feature;
const otherLevel = { type: 'Feature', properties: { NUTS_ID: 'AT1', CNTR_CODE: 'AT', LEVL_CODE: 1 }, geometry: null } as unknown as GeoJSON.Feature;
const france = { type: 'Feature', properties: { NUTS_ID: 'FR10', CNTR_CODE: 'FR', LEVL_CODE: 2 }, geometry: null } as unknown as GeoJSON.Feature;
const albania = { type: 'Feature', properties: { NUTS_ID: 'AL01', CNTR_CODE: 'AL', LEVL_CODE: 2 }, geometry: null } as unknown as GeoJSON.Feature;
const turkey = { type: 'Feature', properties: { NUTS_ID: 'TR10', CNTR_CODE: 'TR', LEVL_CODE: 2 }, geometry: null } as unknown as GeoJSON.Feature;
const ukraine = { type: 'Feature', properties: { NUTS_ID: 'UA01', CNTR_CODE: 'UA', LEVL_CODE: 2 }, geometry: null } as unknown as GeoJSON.Feature;
const collection = { type: 'FeatureCollection', features: [austria, otherLevel, france, albania, turkey, ukraine] } as GeoJSON.FeatureCollection;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('regional NUTS boundaries', () => {
  test('returns unchanged matching features', () => {
    expect(filterRegionalBoundaries(collection, 'AT', 'NUTS2')).toEqual({ type: 'FeatureCollection', features: [austria] });
    expect(filterRegionalBoundaries(collection, 'AT', 'NUTS2').features[0]).toBe(austria);
  });

  test('excludes hidden countries (AL, TR, UA) from filtered and Europe-wide regional boundaries', async () => {
    expect(filterRegionalBoundaries(collection, undefined, 'NUTS2').features).toEqual([austria, france]);
    expect(filterRegionalBoundaries(collection, 'AL', 'NUTS2').features).toEqual([]);
    expect(filterRegionalBoundaries(collection, 'TR', 'NUTS2').features).toEqual([]);

    const europe = await loadRegionalBoundaries(undefined, 'NUTS2');
    const codes = new Set(europe.features.map(({ properties }) => properties?.CNTR_CODE));
    expect(codes.has('AL')).toBe(false);
    expect(codes.has('TR')).toBe(false);
    expect(codes.has('UA')).toBe(false);
  });

  test.each([
    ['NUTS1' as const, 1],
    ['NUTS2' as const, 2],
  ])('loads packaged Austrian %s boundaries without a network request', async (level, levelCode) => {
    const fetcher = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      throw new Error('Network access is not allowed');
    });

    const result = await loadRegionalBoundaries('AT', level);

    expect(result.type).toBe('FeatureCollection');
    expect(result.features.length).toBeGreaterThan(0);
    expect(result.features.every(({ properties }) => properties?.CNTR_CODE === 'AT' && properties.NUTS_ID && Number(properties.LEVL_CODE) === levelCode)).toBe(true);
    expect(fetcher).not.toHaveBeenCalled();
  });

  test('loads the packaged United Kingdom NUTS2 shapes', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network access is not allowed'));

    const result = await loadRegionalBoundaries('UK', 'NUTS2');

    expect(result.features.length).toBeGreaterThan(0);
    expect(result.features.every(({ properties, geometry }) => properties?.CNTR_CODE === 'UK' && properties.NUTS_ID?.startsWith('UK') && geometry !== null)).toBe(true);
    expect(result.features.every(({ geometry }) => ['Polygon', 'MultiPolygon'].includes(geometry.type))).toBe(true);
  });
});

test('loads NUTS3 boundaries for Austria and the United Kingdom without network access', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network access is not allowed'));
  for (const country of ['AT', 'UK']) {
    const result = await loadRegionalBoundaries(country, 'NUTS3');
    expect(result.features.length).toBeGreaterThan(0);
    expect(result.features.every(({ properties }) => properties?.CNTR_CODE === country && Number(properties.LEVL_CODE) === 3 && properties.NUTS_ID)).toBe(true);
  }
  expect(fetch).not.toHaveBeenCalled();
});
