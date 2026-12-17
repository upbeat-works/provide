import { describe, test, expect } from 'bun:test';
import { chartEyebrow, combinedBinBounds, combinedValues, comparisonViews, mapValues, seedComparison } from './comparison.js';

const options = [{ uid: 'a' }, { uid: 'b' }, { uid: 'c' }];

describe('seedComparison', () => {
  test('opens on the current value and the next one along', () => {
    expect(seedComparison(options, { uid: 'a' })).toEqual([{ uid: 'a' }, { uid: 'b' }]);
    expect(seedComparison(options, { uid: 'b' })).toEqual([{ uid: 'b' }, { uid: 'c' }]);
  });

  test('wraps at the end, so the two sides are never the same', () => {
    const [left, right] = seedComparison(options, { uid: 'c' });
    expect(right).not.toEqual(left);
    expect(right).toEqual({ uid: 'a' });
  });

  test('starts at the first option when there is no current value', () => {
    // "All countries" is a real selection with no option of its own.
    expect(seedComparison(options, undefined)).toEqual([undefined, { uid: 'a' }]);
  });

  test('survives an empty list rather than reading past its end', () => {
    expect(seedComparison([], { uid: 'a' })).toEqual([{ uid: 'a' }, { uid: 'a' }]);
  });
});

describe('comparisonViews', () => {
  const shared = { scenario: 's', year: 2025, geography: undefined };

  test('leaves the selection alone when not comparing', () => {
    expect(comparisonViews(undefined, [], shared)).toEqual([shared]);
  });

  test('overrides only the compared dimension, per side', () => {
    expect(comparisonViews('year', [2025, 2026], shared)).toEqual([
      { scenario: 's', year: 2025, geography: undefined },
      { scenario: 's', year: 2026, geography: undefined },
    ]);
  });
});

test('uses finite raster cells when two maps share a colour scale', () => {
  const raster = { grid: { data: [[1, null], [2, 3]] } };
  expect(mapValues(raster)).toEqual([{ value: 1 }, { value: 2 }, { value: 3 }]);
  expect(combinedValues([raster, { grid: { data: [[4]] } }])).toEqual([
    { value: 1 }, { value: 2 }, { value: 3 }, { value: 4 },
  ]);
});

describe('chartEyebrow', () => {
  const selection = {
    region: { uid: 'Austria', label: 'Austria' },
    scenario: { uid: 'CurrentPolicies', label: 'Current Policies' },
    year: { uid: '2050', label: '2050' },
  };

  test('names only the region outside a comparison', () => {
    expect(chartEyebrow(selection)).toBe('Austria');
  });

  test('adds the scenario and year while comparing', () => {
    expect(chartEyebrow(selection, true)).toBe('Austria · Current Policies · 2050');
  });

  test('falls back to the uid for an unlabelled value', () => {
    expect(chartEyebrow({ ...selection, year: { uid: '2080' } }, true)).toBe('Austria · Current Policies · 2080');
  });

  test('says so when nothing is selected', () => {
    expect(chartEyebrow({})).toBe('No region');
    expect(chartEyebrow({}, true)).toBe('No region');
  });
});

describe('combinedBinBounds', () => {
  test('returns undefined when no ready map carries finite bounds', () => {
    expect(combinedBinBounds([])).toBeUndefined();
    expect(combinedBinBounds([{ status: 'loading', binBounds: { min: 0, max: 10 } }])).toBeUndefined();
    expect(combinedBinBounds([{ status: 'ready', binBounds: { min: null, max: null } }])).toBeUndefined();
  });

  test('preserves shared bounds and widens to the envelope across regions', () => {
    expect(combinedBinBounds([
      { status: 'ready', binBounds: { min: 0, max: 100 } },
      { status: 'ready', binBounds: { min: 0, max: 100 } },
    ])).toEqual({ min: 0, max: 100 });

    expect(combinedBinBounds([
      { status: 'ready', binBounds: { min: 2, max: 80 } },
      { status: 'ready', binBounds: { min: 0, max: 120 } },
      { status: 'loading', binBounds: { min: -999, max: 999 } },
    ])).toEqual({ min: 0, max: 120 });
  });

  test('keeps partial bounds when only min or max is finite and falls back per-map when a sibling lacks bounds', () => {
    expect(combinedBinBounds([{ status: 'ready', binBounds: { min: 1.5, max: null } }])).toEqual({ min: 1.5, max: null });

    expect(combinedBinBounds([
      { status: 'ready', values: [{ value: 5 }, { value: 15 }], binBounds: { min: 0, max: 30 } },
      { status: 'ready', values: [{ value: 50 }, { value: 250 }], binBounds: { min: 10, max: null } },
    ])).toEqual({ min: 0, max: 250 });

    expect(combinedBinBounds([
      { status: 'ready', values: [{ value: 10 }, { value: 20 }], binBounds: { min: 5, max: 40 } },
      { status: 'ready', values: [{ value: 1 }, { value: 90 }] },
    ])).toEqual({ min: 1, max: 90 });
  });
});
