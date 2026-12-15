export type BinAnchor = { scenario: string; year: number };

export type BinBounds = { min: number | null; max: number | null };

export type TopicBinOverride = {
  min?: number | null;
  max?: number | null;
  indicators?: Record<string, BinBounds>;
};

export type BinPolicy = { mode: 'fixed'; bounds: BinBounds } | { mode: 'scenario'; min: BinAnchor; max: BinAnchor };

export type BinConfig = {
  scenarios: { min: BinAnchor; max: BinAnchor };
  overrides: Record<string, TopicBinOverride>;
};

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

export function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function normalizeBinBounds(bounds: BinBounds | null | undefined): BinBounds | undefined {
  if (!bounds) return undefined;
  const min = finiteOrNull(bounds.min);
  const max = finiteOrNull(bounds.max);
  if (min === null && max === null) return undefined;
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
  let override = config.overrides[sectorUid];
  if (!override && sectorUid === 'preview' && topicLabel) {
    override = config.overrides[topicUidSlug(topicLabel)];
  }
  if (override) {
    const indicatorOverride = override.indicators?.[indicatorName];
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

/**
 * Loads the primary map result and, when using scenario-anchored bins, loads
 * the min/max anchor queries in parallel (reusing the primary result whenever
 * the current selection already matches an anchor).
 */
export async function loadMapWithBinBounds<T>(options: {
  policy: BinPolicy;
  currentScenario: string;
  currentYear: number;
  loadMain: () => Promise<T>;
  loadAnchor: (scenario: string, year: number) => Promise<T>;
  isReady: (result: T) => boolean;
  extractMin: (result: T) => number | null;
  extractMax: (result: T) => number | null;
  onAnchorError?: (anchor: BinAnchor, reason: unknown) => void;
}): Promise<{ result: T; binBounds?: BinBounds }> {
  const { policy, currentScenario, currentYear, loadMain, loadAnchor, isReady, extractMin, extractMax, onAnchorError } = options;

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

  const safeAnchor = (anchor: BinAnchor): Promise<T | null> =>
    loadAnchor(anchor.scenario, anchor.year).catch((reason) => {
      onAnchorError?.(anchor, reason);
      return null;
    });

  const minPromise = minMatchesCurrent ? Promise.resolve(null) : safeAnchor(policy.min);
  const maxPromise = maxMatchesCurrent ? Promise.resolve(null) : sameAnchor ? minPromise : safeAnchor(policy.max);

  const result = await mainPromise;
  if (!isReady(result)) {
    return { result, binBounds: undefined };
  }

  const [minResult, maxResult] = await Promise.all([minPromise, maxPromise]);
  const min = minMatchesCurrent ? extractMin(result) : minResult && isReady(minResult) ? extractMin(minResult) : null;
  const max = maxMatchesCurrent ? extractMax(result) : maxResult && isReady(maxResult) ? extractMax(maxResult) : null;

  return {
    result,
    binBounds: normalizeBinBounds({ min, max }),
  };
}
