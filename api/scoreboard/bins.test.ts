import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  __resetBinAnchorCache,
  createBinAnchorCache,
  DEFAULT_BIN_SCENARIOS,
  gridMax,
  gridMin,
  loadMapWithBinBounds,
  normalizeBinBounds,
  resolveBinPolicy,
  TOPIC_BIN_OVERRIDES,
  valuesMax,
  valuesMin,
  type BinConfig,
} from './bins';

beforeEach(() => {
  __resetBinAnchorCache();
});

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

  test('uses fixed override bounds for configured socioeconomic indicators, aliases, and legacy preview embeds', () => {
    const expectedByIndicator = {
      'Old age dependency ratio': { min: 0, max: 1.5 },
      'Gender Differential Vulnerability': { min: 0.7, max: 1 },
      'Gender Differential Adaptive Capacity': { min: 0.7, max: 1 },
      'Heat wave fatalities': { min: null, max: null },
      'Heat wave economic losses': { min: null, max: null },
    };
    for (const [indicator, bounds] of Object.entries(expectedByIndicator)) {
      expect(resolveBinPolicy('socioeconomic', indicator)).toEqual({
        mode: 'fixed',
        bounds,
      });
      expect(resolveBinPolicy('preview', indicator, indicator)).toEqual({
        mode: 'fixed',
        bounds,
      });
    }
    expect(resolveBinPolicy('preview', 'Old age dependency ratio', 'Socioeconomic')).toEqual({
      mode: 'fixed',
      bounds: { min: 0, max: 1.5 },
    });
    expect(resolveBinPolicy('preview', 'Old age dependency ratio', 'Socioeconomic development')).toEqual({
      mode: 'fixed',
      bounds: { min: 0, max: 1.5 },
    });
    expect(resolveBinPolicy('socioeconomic-development', 'Old age dependency ratio')).toEqual({
      mode: 'fixed',
      bounds: { min: 0, max: 1.5 },
    });
    expect(resolveBinPolicy('preview', 'Gender Differential Vulnerability', 'Heat stress')).toEqual({
      mode: 'scenario',
      min: { scenario: '1.5C', year: 2020 },
      max: { scenario: 'STS3', year: 2100 },
    });
    expect(resolveBinPolicy('preview', 'Heat wave fatalities', 'Heat stress')).toEqual({
      mode: 'scenario',
      min: { scenario: '1.5C', year: 2020 },
      max: { scenario: 'STS3', year: 2100 },
    });
    expect(resolveBinPolicy('preview', 'Heat wave fatalities', 'Heat wave fatalities')).toEqual({
      mode: 'fixed',
      bounds: { min: null, max: null },
    });
    expect(resolveBinPolicy('preview', 'Heat wave fatalities')).toEqual({
      mode: 'fixed',
      bounds: { min: null, max: null },
    });
  });

  test('matches exact socioeconomic indicator names in topics/socioeconomic.json', () => {
    const topicPath = join(dirname(fileURLToPath(import.meta.url)), 'topics', 'socioeconomic.json');
    const topic = JSON.parse(readFileSync(topicPath, 'utf8'));
    const realNames = new Set(topic.map.indicators.map(({ name }: { name: string }) => name));
    for (const configuredName of ['Old age dependency ratio', 'Gender Differential Vulnerability', 'Gender Differential Adaptive Capacity']) {
      expect(realNames.has(configuredName)).toBe(true);
      expect(Object.hasOwn(TOPIC_BIN_OVERRIDES.socioeconomic.indicators ?? {}, configuredName)).toBe(true);
    }
  });

  test('guards against Object.prototype keys in sectorUid, topicLabel, and indicatorName', () => {
    for (const key of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
      expect(resolveBinPolicy(key, 'High Heat Risk')).toMatchObject({ mode: 'scenario' });
      expect(resolveBinPolicy('preview', 'High Heat Risk', key)).toMatchObject({ mode: 'scenario' });
      expect(resolveBinPolicy('socioeconomic', key)).toEqual({
        mode: 'fixed',
        bounds: { min: null, max: null },
      });
    }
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
  test('normalizes finite bounds, omits empty pairs, and rejects inverted bounds', () => {
    expect(normalizeBinBounds(undefined)).toBeUndefined();
    expect(normalizeBinBounds({ min: null, max: null })).toBeUndefined();
    expect(normalizeBinBounds({ min: Number.NaN, max: Infinity })).toBeUndefined();
    expect(normalizeBinBounds({ min: 50, max: 20 })).toBeUndefined();
    expect(normalizeBinBounds({ min: 0, max: null })).toEqual({ min: 0, max: null });
    expect(normalizeBinBounds({ min: -5, max: 42 })).toEqual({ min: -5, max: 42 });
    expect(normalizeBinBounds({ min: 10, max: 10 })).toEqual({ min: 10, max: 10 });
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

describe('createBinAnchorCache', () => {
  test('caches scalar bounds with TTL expiry, bounded size, error eviction, and refcounted abort', async () => {
    let clock = 1000;
    const cache = createBinAnchorCache({ ttlMs: 100, maxEntries: 2, now: () => clock });
    const compute = vi.fn(async () => ({ min: 1, max: null, unit: '°C' }));

    const l1 = cache.acquire('k1', compute);
    const l2 = cache.acquire('k1', compute);
    expect(await Promise.all([l1.promise, l2.promise])).toEqual([
      { min: 1, max: null, unit: '°C' },
      { min: 1, max: null, unit: '°C' },
    ]);
    expect(compute).toHaveBeenCalledTimes(1);
    l1.release();
    l2.release();

    // Cache hit before TTL expiry
    clock = 1050;
    const l3 = cache.acquire('k1', compute);
    expect(await l3.promise).toEqual({ min: 1, max: null, unit: '°C' });
    expect(compute).toHaveBeenCalledTimes(1);
    l3.release();

    // Evicts oldest when exceeding maxEntries
    const a2 = cache.acquire('k2', async () => ({ min: 2, max: null }));
    await a2.promise;
    a2.release();
    const a3 = cache.acquire('k3', async () => ({ min: 3, max: null }));
    await a3.promise;
    a3.release();
    expect(cache.size()).toBe(2);

    // TTL expiry triggers recompute
    clock = 1200;
    const l4 = cache.acquire('k3', compute);
    await l4.promise;
    expect(compute).toHaveBeenCalledTimes(2);
    l4.release();

    // Errors are evicted, not cached
    const failing = vi.fn(async () => {
      throw new Error('fail');
    });
    const bad = cache.acquire('bad', failing);
    await expect(bad.promise).rejects.toThrow('fail');
    bad.release();
    const bad2 = cache.acquire('bad', failing);
    await expect(bad2.promise).rejects.toThrow('fail');
    expect(failing).toHaveBeenCalledTimes(2);
    bad2.release();

    // Releasing all waiters before settlement aborts signal and removes entry
    let aborted = false;
    const slow = cache.acquire(
      'slow',
      (signal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            aborted = true;
            reject(new DOMException('aborted', 'AbortError'));
          });
        })
    );
    const slow2 = cache.acquire('slow', vi.fn());
    slow.release();
    expect(aborted).toBe(false);
    slow2.release();
    expect(aborted).toBe(true);
    expect(cache.size()).toBe(1);
  });
});

describe('loadMapWithBinBounds', () => {
  type MapResult = { status: string; values: Array<{ value: number }>; unit?: string };
  const ready = (values: number[], unit?: string): MapResult => ({
    status: 'ready',
    values: values.map((value) => ({ value })),
    unit,
  });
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
    const loadAnchor = vi.fn(async ({ scenario, year }) => {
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
    expect(loadAnchor).toHaveBeenCalledWith({ scenario: 'STS3', year: 2100 }, expect.any(AbortSignal));
    expect(settled.binBounds).toEqual({ min: 2, max: 50 });
  });

  test('coalesces identical min and max anchors into a single upstream request', async () => {
    const loadAnchor = vi.fn(async () => ready([4, 24]));
    const settled = await loadMapWithBinBounds<MapResult>({
      policy: { mode: 'scenario', min: { scenario: '1.5C', year: 2050 }, max: { scenario: '1.5C', year: 2050 } },
      currentScenario: 'CurrentPolicies',
      currentYear: 2030,
      loadMain: async () => ready([10, 15]),
      loadAnchor,
      isReady: (result) => result.status === 'ready',
      extractMin: (result) => valuesMin(result.values),
      extractMax: (result) => valuesMax(result.values),
      anchorCacheKey: (kind, anchor) => `${kind}:${anchor.scenario}:${anchor.year}`,
    });

    expect(loadAnchor).toHaveBeenCalledTimes(1);
    expect(settled.binBounds).toEqual({ min: 4, max: 24 });
  });

  test('aborts anchor requests and omits binBounds when primary map is empty or fails', async () => {
    const signals: AbortSignal[] = [];
    const loadAnchor = vi.fn(async (_anchor, signal: AbortSignal) => {
      signals.push(signal);
      return new Promise<MapResult>(() => {});
    });

    const emptyResult = await loadMapWithBinBounds<MapResult>({
      policy: { mode: 'scenario', min: { scenario: '1.5C', year: 2020 }, max: { scenario: 'STS3', year: 2100 } },
      currentScenario: '2.0C',
      currentYear: 2050,
      loadMain: async () => empty(),
      loadAnchor,
      isReady: (result) => result.status === 'ready',
      extractMin: (result) => valuesMin(result.values),
      extractMax: (result) => valuesMax(result.values),
      anchorCacheKey: (kind, anchor) => `empty:${kind}:${anchor.scenario}:${anchor.year}`,
    });

    expect(emptyResult.binBounds).toBeUndefined();
    expect(signals).toHaveLength(2);
    expect(signals.every((s) => s.aborted)).toBe(true);

    signals.length = 0;
    await expect(
      loadMapWithBinBounds<MapResult>({
        policy: { mode: 'scenario', min: { scenario: '1.5C', year: 2020 }, max: { scenario: 'STS3', year: 2100 } },
        currentScenario: '2.0C',
        currentYear: 2050,
        loadMain: async () => {
          throw new Error('primary failed');
        },
        loadAnchor,
        isReady: (result) => result.status === 'ready',
        extractMin: (result) => valuesMin(result.values),
        extractMax: (result) => valuesMax(result.values),
        anchorCacheKey: (kind, anchor) => `fail:${kind}:${anchor.scenario}:${anchor.year}`,
      })
    ).rejects.toThrow('primary failed');
    expect(signals.every((s) => s.aborted)).toBe(true);
  });

  test('times out slow anchors without stalling a ready primary map and aborts the slow anchor', async () => {
    let slowAborted = false;
    const onAnchorError = vi.fn();
    const cache = createBinAnchorCache();
    const settled = await loadMapWithBinBounds<MapResult>({
      policy: { mode: 'scenario', min: { scenario: '1.5C', year: 2020 }, max: { scenario: 'STS3', year: 2100 } },
      currentScenario: 'CurrentPolicies',
      currentYear: 2050,
      loadMain: async () => ready([5, 15]),
      loadAnchor: async ({ scenario }, signal) => {
        if (scenario === 'STS3') {
          return new Promise<MapResult>((_resolve, reject) => {
            signal.addEventListener('abort', () => {
              slowAborted = true;
              reject(new DOMException('aborted', 'AbortError'));
            });
          });
        }
        return ready([1, 4]);
      },
      isReady: (result) => result.status === 'ready',
      extractMin: (result) => valuesMin(result.values),
      extractMax: (result) => valuesMax(result.values),
      anchorCacheKey: (kind, anchor) => `timeout:${kind}:${anchor.scenario}:${anchor.year}`,
      cache,
      anchorTimeoutMs: 25,
      onAnchorError,
    });

    expect(settled.binBounds).toEqual({ min: 1, max: null });
    expect(slowAborted).toBe(true);
    expect(onAnchorError).toHaveBeenCalledOnce();
    expect(onAnchorError.mock.calls[0][1]).toMatchObject({ name: 'TimeoutError' });
    // Only the settled min anchor stays cached; the timed-out max anchor was evicted.
    expect(cache.size()).toBe(1);
  });

  test('skips anchor leases when signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const loadAnchor = vi.fn();
    const settled = await loadMapWithBinBounds<MapResult>({
      policy: { mode: 'scenario', min: { scenario: '1.5C', year: 2020 }, max: { scenario: 'STS3', year: 2100 } },
      currentScenario: 'CurrentPolicies',
      currentYear: 2050,
      signal: controller.signal,
      loadMain: async () => ready([5, 15]),
      loadAnchor,
      isReady: (result) => result.status === 'ready',
      extractMin: (result) => valuesMin(result.values),
      extractMax: (result) => valuesMax(result.values),
    });

    expect(loadAnchor).not.toHaveBeenCalled();
    expect(settled.binBounds).toBeUndefined();
  });

  test('discards anchor bound on unit mismatch and isolates anchor failures', async () => {
    const onAnchorError = vi.fn();
    const onUnitMismatch = vi.fn();
    const settled = await loadMapWithBinBounds<MapResult>({
      policy: { mode: 'scenario', min: { scenario: '1.5C', year: 2020 }, max: { scenario: 'STS3', year: 2100 } },
      currentScenario: 'CurrentPolicies',
      currentYear: 2050,
      loadMain: async () => ready([5, 15], '°C'),
      loadAnchor: async ({ scenario }) => {
        if (scenario === 'STS3') throw new Error('boom');
        return ready([1, 4], 'days/yr');
      },
      isReady: (result) => result.status === 'ready',
      extractMin: (result) => valuesMin(result.values),
      extractMax: (result) => valuesMax(result.values),
      extractUnit: (result) => result.unit,
      onAnchorError,
      onUnitMismatch,
    });

    expect(onAnchorError).toHaveBeenCalledOnce();
    expect(onUnitMismatch).toHaveBeenCalledWith({ scenario: '1.5C', year: 2020 }, { primaryUnit: '°C', anchorUnit: 'days/yr' });
    expect(settled.binBounds).toBeUndefined();
  });
});
