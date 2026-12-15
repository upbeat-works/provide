export type BinAnchor = { scenario: string; year: number; rasterName?: string };

export type BinBounds = { min: number | null; max: number | null };

export type TopicBinOverride = {
  aliases?: string[];
  min?: number | null;
  max?: number | null;
  indicators?: Record<string, BinBounds>;
};

export type BinPolicy = { mode: 'fixed'; bounds: BinBounds } | { mode: 'scenario'; min: BinAnchor; max: BinAnchor };

export type BinConfig = {
  scenarios: { min: BinAnchor; max: BinAnchor };
  overrides: Record<string, TopicBinOverride>;
};

export type AnchorScalar = {
  min: number | null;
  max: number | null;
  unit?: string;
};

export type AnchorLease = {
  promise: Promise<AnchorScalar>;
  release: () => void;
};

export type BinAnchorCache = {
  acquire: (key: string, compute: (signal: AbortSignal) => Promise<AnchorScalar>) => AnchorLease;
  clear: () => void;
  size: () => number;
};

export const BIN_ANCHOR_CACHE_TTL_MS = 10 * 60 * 1000;
export const BIN_ANCHOR_CACHE_MAX_ENTRIES = 500;
export const DEFAULT_ANCHOR_TIMEOUT_MS = 5_000;

/**
 * Default scenario/year anchors for EU Scoreboard map color bins across all
 * scenario-driven topics. Years and scenario IDs are configurable in this one place.
 */
export const DEFAULT_BIN_SCENARIOS: { min: BinAnchor; max: BinAnchor } = {
  min: { scenario: '1.5C', year: 2020 },
  max: { scenario: 'STS3', year: 2100 },
};

/**
 * Per-topic hard-coded min/max overrides that replace the scenario-based anchors.
 *
 * Keys match the topic filename UID under `api/scoreboard/topics/` (e.g.
 * `socioeconomic` for `socioeconomic.json`). Any `null` min or max falls back
 * to the dynamic min or max of the currently displayed map values.
 */
export const TOPIC_BIN_OVERRIDES: Record<string, TopicBinOverride> = {
  // "Socioeconomic development" (api/scoreboard/topics/socioeconomic.json, uid: "socioeconomic", label: "Socioeconomic")
  // Uses SSP1–SSP5 scenarios rather than 1.5C/STS3.
  // TODO: awaiting values from Mia — replace null with numeric min/max once provided.
  // Any null value falls back to the current dynamic min/max from displayed map values.
  socioeconomic: {
    aliases: ['socioeconomic-development'],
    min: null, // TODO: awaiting values from Mia
    max: null, // TODO: awaiting values from Mia
    indicators: {
      'Old age dependency ratio': { min: null, max: null }, // TODO: awaiting values from Mia
      'Gender Differential Vulnerability': { min: null, max: null }, // TODO: awaiting values from Mia
      'Gender Differential Adaptive Capacity': { min: null, max: null }, // TODO: awaiting values from Mia
      'Heat wave fatalities': { min: null, max: null }, // TODO: awaiting values from Mia
      'Heat wave economic losses': { min: null, max: null }, // TODO: awaiting values from Mia
    },
  },
};

export const DEFAULT_BIN_CONFIG: BinConfig = {
  scenarios: DEFAULT_BIN_SCENARIOS,
  overrides: TOPIC_BIN_OVERRIDES,
};

function own<T>(record: Record<string, T> | undefined, key: string): T | undefined {
  if (!record || !Object.hasOwn(record, key)) return undefined;
  return record[key];
}

function findOverrideByKeyOrAlias(overrides: Record<string, TopicBinOverride>, key: string): TopicBinOverride | undefined {
  const direct = own(overrides, key);
  if (direct) return direct;
  for (const name of Object.keys(overrides)) {
    const candidate = overrides[name];
    if (Array.isArray(candidate?.aliases) && candidate.aliases.includes(key)) {
      return candidate;
    }
  }
  return undefined;
}

export function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function normalizeBinBounds(bounds: BinBounds | null | undefined): BinBounds | undefined {
  if (!bounds) return undefined;
  const min = finiteOrNull(bounds.min);
  const max = finiteOrNull(bounds.max);
  if (min === null && max === null) return undefined;
  if (min !== null && max !== null && min > max) return undefined;
  return { min, max };
}

function topicUidSlug(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Resolves whether a topic + indicator uses hard-coded min/max overrides or
 * the configured scenario/year anchors.
 */
export function resolveBinPolicy(sectorUid: string, indicatorName: string, topicLabel?: string, config: BinConfig = DEFAULT_BIN_CONFIG): BinPolicy {
  let override = findOverrideByKeyOrAlias(config.overrides, sectorUid);
  if (!override && sectorUid === 'preview' && topicLabel) {
    override = findOverrideByKeyOrAlias(config.overrides, topicUidSlug(topicLabel));
  }
  if (!override && sectorUid === 'preview' && (!topicLabel || topicLabel === indicatorName)) {
    for (const name of Object.keys(config.overrides)) {
      const candidate = config.overrides[name];
      if (own(candidate?.indicators, indicatorName) !== undefined) {
        override = candidate;
        break;
      }
    }
  }
  if (override) {
    const indicatorOverride = own(override.indicators, indicatorName);
    const min = finiteOrNull(indicatorOverride?.min) ?? finiteOrNull(override.min);
    const max = finiteOrNull(indicatorOverride?.max) ?? finiteOrNull(override.max);
    return { mode: 'fixed', bounds: { min, max } };
  }
  return { mode: 'scenario', min: config.scenarios.min, max: config.scenarios.max };
}

export function valuesMin(values: Array<{ value: number }> = []): number | null {
  let min = Infinity;
  for (const entry of values) {
    if (typeof entry?.value === 'number' && Number.isFinite(entry.value) && entry.value < min) {
      min = entry.value;
    }
  }
  return min === Infinity ? null : min;
}

export function valuesMax(values: Array<{ value: number }> = []): number | null {
  let max = -Infinity;
  for (const entry of values) {
    if (typeof entry?.value === 'number' && Number.isFinite(entry.value) && entry.value > max) {
      max = entry.value;
    }
  }
  return max === -Infinity ? null : max;
}

export function gridMin(grid: { data: Array<Array<number | null>> } | null | undefined): number | null {
  if (!Array.isArray(grid?.data)) return null;
  let min = Infinity;
  for (const column of grid.data) {
    if (!Array.isArray(column)) continue;
    for (const value of column) {
      if (typeof value === 'number' && Number.isFinite(value) && value < min) {
        min = value;
      }
    }
  }
  return min === Infinity ? null : min;
}

export function gridMax(grid: { data: Array<Array<number | null>> } | null | undefined): number | null {
  if (!Array.isArray(grid?.data)) return null;
  let max = -Infinity;
  for (const column of grid.data) {
    if (!Array.isArray(column)) continue;
    for (const value of column) {
      if (typeof value === 'number' && Number.isFinite(value) && value > max) {
        max = value;
      }
    }
  }
  return max === -Infinity ? null : max;
}

type CacheEntry = {
  promise: Promise<AnchorScalar>;
  expiresAt: number;
  controller: AbortController;
  waiters: number;
  settled: boolean;
};

/**
 * Bounded TTL cache with in-flight Promise coalescing and refcounted abort
 * for bin anchor scalar bounds (`{ min, max, unit }`).
 */
export function createBinAnchorCache({
  ttlMs = BIN_ANCHOR_CACHE_TTL_MS,
  maxEntries = BIN_ANCHOR_CACHE_MAX_ENTRIES,
  now = Date.now,
}: {
  ttlMs?: number;
  maxEntries?: number;
  now?: () => number;
} = {}): BinAnchorCache {
  const entries = new Map<string, CacheEntry>();

  function prune(currentTime: number) {
    for (const [key, entry] of entries) {
      if (entry.expiresAt <= currentTime) entries.delete(key);
    }
    while (entries.size >= maxEntries) {
      const oldest = entries.keys().next().value;
      if (oldest === undefined) break;
      entries.delete(oldest);
    }
  }

  return {
    acquire(key, compute) {
      const currentTime = now();
      const existing = entries.get(key);
      if (existing && existing.expiresAt > currentTime) {
        // Refresh insertion order for LRU eviction.
        entries.delete(key);
        entries.set(key, existing);
        if (!existing.settled) existing.waiters += 1;
        let released = false;
        return {
          promise: existing.promise,
          release() {
            if (released) return;
            released = true;
            existing.waiters = Math.max(0, existing.waiters - 1);
            if (!existing.settled && existing.waiters === 0) {
              if (entries.get(key) === existing) entries.delete(key);
              existing.controller.abort(new DOMException('Bin anchor request cancelled', 'AbortError'));
            }
          },
        };
      }
      if (existing) entries.delete(key);
      if (maxEntries > 0) prune(currentTime);

      const controller = new AbortController();
      const entry: CacheEntry = {
        promise: Promise.resolve({ min: null, max: null }),
        expiresAt: currentTime + ttlMs,
        controller,
        waiters: 1,
        settled: false,
      };

      const raw = new Promise<AnchorScalar>((resolve) => {
        resolve(compute(controller.signal));
      }).then(
        (value) => {
          entry.settled = true;
          return value;
        },
        (reason) => {
          entry.settled = true;
          if (entries.get(key) === entry) entries.delete(key);
          throw reason;
        }
      );

      // Prevent unhandled rejection if every waiter detaches before rejection.
      raw.catch(() => {});
      entry.promise = raw;
      if (maxEntries > 0) entries.set(key, entry);

      let released = false;
      return {
        promise: raw,
        release() {
          if (released) return;
          released = true;
          entry.waiters = Math.max(0, entry.waiters - 1);
          if (!entry.settled && entry.waiters === 0) {
            if (entries.get(key) === entry) entries.delete(key);
            controller.abort(new DOMException('Bin anchor request cancelled', 'AbortError'));
          }
        },
      };
    },
    clear() {
      for (const entry of entries.values()) {
        if (!entry.settled) {
          entry.controller.abort(new DOMException('Bin anchor cache cleared', 'AbortError'));
        }
      }
      entries.clear();
    },
    size() {
      return entries.size;
    },
  };
}

const defaultAnchorCache = createBinAnchorCache();

// Test seam: clears cached bin anchor scalars so tests start from a cold cache.
export function __resetBinAnchorCache(): void {
  defaultAnchorCache.clear();
}

function normalizeUnit(unit: unknown): string | undefined {
  if (typeof unit !== 'string') return undefined;
  const trimmed = unit.trim();
  return trimmed ? trimmed : undefined;
}

function raceWithDeadline<T>(promise: Promise<T>, deadlineMs: number, onTimeout: () => T): Promise<T> {
  if (!(deadlineMs > 0 && Number.isFinite(deadlineMs))) {
    return promise.catch(onTimeout);
  }
  return new Promise<T>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(onTimeout());
    }, deadlineMs);
    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(onTimeout());
      }
    );
  });
}

/**
 * Loads the primary map result and, when using scenario-anchored bins, loads
 * the min/max anchor queries in parallel (reusing the primary result whenever
 * the current selection already matches an anchor, coalescing + caching scalar
 * bounds, aborting unshared anchors if the primary map fails/is empty, and
 * bounding wait time with `anchorTimeoutMs`).
 */
export async function loadMapWithBinBounds<T>(options: {
  policy: BinPolicy;
  currentScenario: string;
  currentYear: number;
  loadMain: () => Promise<T>;
  loadAnchor: (anchor: BinAnchor, signal: AbortSignal) => Promise<T>;
  isReady: (result: T) => boolean;
  extractMin: (result: T) => number | null;
  extractMax: (result: T) => number | null;
  extractUnit?: (result: T) => string | undefined;
  anchorCacheKey?: (kind: 'min' | 'max' | 'both', anchor: BinAnchor) => string;
  cache?: BinAnchorCache;
  signal?: AbortSignal;
  anchorTimeoutMs?: number;
  onAnchorError?: (anchor: BinAnchor, reason: unknown) => void;
  onUnitMismatch?: (anchor: BinAnchor, detail: { primaryUnit: string; anchorUnit: string }) => void;
}): Promise<{ result: T; binBounds?: BinBounds }> {
  const {
    policy,
    currentScenario,
    currentYear,
    loadMain,
    loadAnchor,
    isReady,
    extractMin,
    extractMax,
    extractUnit,
    anchorCacheKey,
    cache = defaultAnchorCache,
    signal,
    anchorTimeoutMs = DEFAULT_ANCHOR_TIMEOUT_MS,
    onAnchorError,
    onUnitMismatch,
  } = options;

  // Always start the primary query first so errors propagate as primary map
  // failures and test mocks observe the primary request before any anchors.
  const mainPromise = loadMain();

  if (policy.mode === 'fixed') {
    const result = await mainPromise;
    return {
      result,
      binBounds: isReady(result) ? normalizeBinBounds(policy.bounds) : undefined,
    };
  }

  const minMatchesCurrent = currentScenario === policy.min.scenario && currentYear === policy.min.year;
  const maxMatchesCurrent = currentScenario === policy.max.scenario && currentYear === policy.max.year;
  const sameAnchor = policy.min.scenario === policy.max.scenario && policy.min.year === policy.max.year;

  const leases: AnchorLease[] = [];
  const releaseAll = () => {
    for (const lease of leases) lease.release();
  };

  const startScalarLease = (kind: 'min' | 'max' | 'both', anchor: BinAnchor): AnchorLease => {
    const compute = async (anchorSignal: AbortSignal): Promise<AnchorScalar> => {
      const anchorResult = await loadAnchor(anchor, anchorSignal);
      if (!isReady(anchorResult)) {
        return { min: null, max: null, unit: normalizeUnit(extractUnit?.(anchorResult)) };
      }
      return {
        min: kind === 'max' ? null : extractMin(anchorResult),
        max: kind === 'min' ? null : extractMax(anchorResult),
        unit: normalizeUnit(extractUnit?.(anchorResult)),
      };
    };

    if (anchorCacheKey) {
      return cache.acquire(anchorCacheKey(kind, anchor), compute);
    }

    const controller = new AbortController();
    let settled = false;
    const promise = new Promise<AnchorScalar>((resolve) => {
      resolve(compute(controller.signal));
    }).finally(() => {
      settled = true;
    });
    promise.catch(() => {});
    return {
      promise,
      release() {
        if (!settled) controller.abort(new DOMException('Bin anchor request cancelled', 'AbortError'));
      },
    };
  };

  let minLease: AnchorLease | null = null;
  let maxLease: AnchorLease | null = null;

  const onClientAbort = () => releaseAll();
  if (!signal?.aborted) {
    if (sameAnchor && !minMatchesCurrent && !maxMatchesCurrent) {
      minLease = startScalarLease('both', policy.min);
      maxLease = minLease;
      leases.push(minLease);
    } else {
      if (!minMatchesCurrent) {
        minLease = startScalarLease('min', policy.min);
        leases.push(minLease);
      }
      if (!maxMatchesCurrent) {
        maxLease = startScalarLease('max', policy.max);
        leases.push(maxLease);
      }
    }
    signal?.addEventListener('abort', onClientAbort, { once: true });
  }

  let result: T;
  try {
    result = await mainPromise;
  } catch (reason) {
    releaseAll();
    signal?.removeEventListener('abort', onClientAbort);
    throw reason;
  }

  if (!isReady(result)) {
    releaseAll();
    signal?.removeEventListener('abort', onClientAbort);
    return { result, binBounds: undefined };
  }

  const awaitLease = (lease: AnchorLease | null, anchor: BinAnchor): Promise<AnchorScalar | null> => {
    if (!lease || signal?.aborted) return Promise.resolve(null);
    let timedOut = false;
    const guarded = lease.promise.catch((reason) => {
      if (!timedOut) onAnchorError?.(anchor, reason);
      return null;
    });
    return raceWithDeadline(guarded, anchorTimeoutMs, () => {
      timedOut = true;
      lease.release();
      onAnchorError?.(anchor, new DOMException('Bin anchor timed out', 'TimeoutError'));
      return null;
    });
  };

  try {
    const [minScalar, maxScalar] =
      sameAnchor && minLease
        ? await awaitLease(minLease, policy.min).then((scalar) => [scalar, scalar] as const)
        : await Promise.all([awaitLease(minLease, policy.min), awaitLease(maxLease, policy.max)]);

    const primaryUnit = normalizeUnit(extractUnit?.(result));

    const checkUnit = (anchor: BinAnchor, scalar: AnchorScalar | null): boolean => {
      if (!scalar || !primaryUnit || !scalar.unit || scalar.unit === primaryUnit) return true;
      onUnitMismatch?.(anchor, { primaryUnit, anchorUnit: scalar.unit });
      return false;
    };

    const min = minMatchesCurrent ? extractMin(result) : checkUnit(policy.min, minScalar) ? minScalar?.min ?? null : null;

    const max = maxMatchesCurrent ? extractMax(result) : checkUnit(policy.max, maxScalar) ? maxScalar?.max ?? null : null;

    return {
      result,
      binBounds: normalizeBinBounds({ min, max }),
    };
  } finally {
    releaseAll();
    signal?.removeEventListener('abort', onClientAbort);
  }
}
