import { describe, expect, test, vi } from 'vitest';
import { DEFAULT_BIN_SCENARIOS, gridMax, gridMin, loadMapWithBinBounds, normalizeBinBounds, resolveBinPolicy, valuesMax, valuesMin, type BinConfig } from './bins';

describe('scoreboard bin config', () => {
  test('uses 1.5C (2020) min and STS3 (2100) max as default scenario anchors', () => {
    expect(DEFAULT_BIN_SCENARIOS).toEqual({
      min: { scenario: '1.5C', year: 2020 },
      max: { scenario: 'STS3', year: 2100 },
    });
  });

  test('uses scenario-anchored bins for non-override topics', () => {
    for (const sector of ['heat-stress', 'health', 'testing', 'other-topic']) {
      expect(resolveBinPolicy(sector, 'High Heat Risk')).toEqual({
        mode: 'scenario',
        min: { scenario: '1.5C', year: 2020 },
        max: { scenario: 'STS3', year: 2100 },
      });
    }
  });

  test('uses fixed override policy with null placeholders for socioeconomic indicators', () => {
    const indicators = ['Old age dependency ratio', 'Gender Differential Vulnerability', 'Gender Differential Adaptive Capacity', 'Heat wave fatalities', 'Heat wave economic losses'];
    for (const indicator of indicators) {
      expect(resolveBinPolicy('socioeconomic', indicator)).toEqual({
        mode: 'fixed',
        bounds: { min: null, max: null },
      });
    }
    expect(resolveBinPolicy('preview', 'Old age dependency ratio', 'Socioeconomic')).toEqual({
      mode: 'fixed',
      bounds: { min: null, max: null },
    });
  });

  test('resolves topic-wide, per-indicator, and partial fixed overrides', () => {
    const config: BinConfig = {
      scenarios: DEFAULT_BIN_SCENARIOS,
      overrides: {
        socioeconomic: {
          min: 0,
          max: 1,
          indicators: {
            'Heat wave fatalities': { min: 0, max: 500 },
            'Partial indicator': { min: 10, max: null },
          },
        },
      },
    };
    expect(resolveBinPolicy('socioeconomic', 'Old age dependency ratio', undefined, config)).toEqual({
      mode: 'fixed',
      bounds: { min: 0, max: 1 },
    });
    expect(resolveBinPolicy('socioeconomic', 'Heat wave fatalities', undefined, config)).toEqual({
      mode: 'fixed',
      bounds: { min: 0, max: 500 },
    });
    expect(resolveBinPolicy('socioeconomic', 'Partial indicator', undefined, config)).toEqual({
      mode: 'fixed',
      bounds: { min: 10, max: 1 },
    });
  });
});

describe('bin bound helpers', () => {
  test('normalizes finite bounds and omits empty pairs', () => {
    expect(normalizeBinBounds(undefined)).toBeUndefined();
    expect(normalizeBinBounds({ min: null, max: null })).toBeUndefined();
    expect(normalizeBinBounds({ min: Number.NaN, max: Infinity })).toBeUndefined();
    expect(normalizeBinBounds({ min: 0, max: null })).toEqual({ min: 0, max: null });
    expect(normalizeBinBounds({ min: -5, max: 42 })).toEqual({ min: -5, max: 42 });
  });

  test('computes min and max for value lists and raster grids safely', () => {
    expect(valuesMin([{ value: 5 }, { value: -2 }, { value: Number.NaN }])).toBe(-2);
    expect(valuesMax([{ value: 5 }, { value: -2 }, { value: Number.NaN }])).toBe(5);
    expect(valuesMin([])).toBeNull();
    expect(valuesMax([])).toBeNull();

    const grid = {
      data: [
        [null, -1.5],
        [0, 12.25],
      ],
    };
    expect(gridMin(grid)).toBe(-1.5);
    expect(gridMax(grid)).toBe(12.25);
    expect(gridMin(null)).toBeNull();
    expect(gridMax(undefined)).toBeNull();
  });
});

describe('loadMapWithBinBounds', () => {
  type MapResult = { status: string; values: Array<{ value: number }> };
  const ready = (values: number[]): MapResult => ({ status: 'ready', values: values.map((value) => ({ value })) });
  const empty = (): MapResult => ({ status: 'empty', values: [] });

  test('skips anchor queries for fixed policies and returns normalized bounds when ready', async () => {
    const loadAnchor = vi.fn();
    const settled = await loadMapWithBinBounds<MapResult>({
      policy: { mode: 'fixed', bounds: { min: 0, max: 100 } },
      currentScenario: 'SSP2',
      currentYear: 2050,
      loadMain: async () => ready([20, 40]),
      loadAnchor,
      isReady: (result) => result.status === 'ready',
      extractMin: (result) => valuesMin(result.values),
      extractMax: (result) => valuesMax(result.values),
    });

    expect(loadAnchor).not.toHaveBeenCalled();
    expect(settled.binBounds).toEqual({ min: 0, max: 100 });
  });

  test('fetches min and max anchors in parallel and reuses matching current selection', async () => {
    const loadAnchor = vi.fn(async (scenario: string, year: number) => {
      if (scenario === '1.5C' && year === 2020) return ready([1, 5]);
      if (scenario === 'STS3' && year === 2100) return ready([10, 50]);
      return empty();
    });

    const settled = await loadMapWithBinBounds<MapResult>({
      policy: { mode: 'scenario', min: { scenario: '1.5C', year: 2020 }, max: { scenario: 'STS3', year: 2100 } },
      currentScenario: '1.5C',
      currentYear: 2020,
      loadMain: async () => ready([2, 6]),
      loadAnchor,
      isReady: (result) => result.status === 'ready',
      extractMin: (result) => valuesMin(result.values),
      extractMax: (result) => valuesMax(result.values),
    });

    expect(loadAnchor).toHaveBeenCalledTimes(1);
    expect(loadAnchor).toHaveBeenCalledWith('STS3', 2100);
    expect(settled.binBounds).toEqual({ min: 2, max: 50 });
  });

  test('isolates anchor failures so the primary map still succeeds', async () => {
    const onAnchorError = vi.fn();
    const settled = await loadMapWithBinBounds<MapResult>({
      policy: { mode: 'scenario', min: { scenario: '1.5C', year: 2020 }, max: { scenario: 'STS3', year: 2100 } },
      currentScenario: 'CurrentPolicies',
      currentYear: 2050,
      loadMain: async () => ready([5, 15]),
      loadAnchor: async (scenario) => {
        if (scenario === 'STS3') throw new Error('boom');
        return ready([1, 4]);
      },
      isReady: (result) => result.status === 'ready',
      extractMin: (result) => valuesMin(result.values),
      extractMax: (result) => valuesMax(result.values),
      onAnchorError,
    });

    expect(onAnchorError).toHaveBeenCalledOnce();
    expect(settled.binBounds).toEqual({ min: 1, max: null });
  });
});
