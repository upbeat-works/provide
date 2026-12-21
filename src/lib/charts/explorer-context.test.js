import { describe, expect, test } from 'vitest';
import {
  formatMetadataList,
  formatReferenceClause,
  isAbsoluteReference,
  mapDescription,
  mapLegendCaption,
  timingDescription,
} from './explorer-context.js';

describe('reference helpers', () => {
  test('distinguishes absolute references from relative baselines', () => {
    expect(isAbsoluteReference('Absolute Values (No Change)')).toBe(true);
    expect(isAbsoluteReference('Absolute')).toBe(true);
    expect(isAbsoluteReference('2011-2020 (Present Day)')).toBe(false);
    expect(isAbsoluteReference('1850-1900 (Pre-industrial)')).toBe(false);
    expect(isAbsoluteReference(undefined)).toBe(false);
  });

  test('formats reference clauses without duplicating prepositions', () => {
    expect(formatReferenceClause('2011-2020 (Present Day)')).toBe('relative to 2011-2020 (Present Day)');
    expect(formatReferenceClause('Relative to 1850-1900')).toBe('relative to 1850-1900');
    expect(formatReferenceClause('Absolute Values (No Change)')).toBe('absolute values');
    expect(formatReferenceClause('  ')).toBe('');
  });

  test('deduplicates and joins metadata strings or arrays', () => {
    expect(formatMetadataList(['ISIMIP', 'ISIMIP', 'CORDEX', ' '])).toBe('ISIMIP, CORDEX');
    expect(formatMetadataList('MESMER')).toBe('MESMER');
    expect(formatMetadataList([])).toBeUndefined();
  });
});

describe('mapDescription', () => {
  const base = {
    indicator: 'Mean Temperature',
    geography: 'Cameroon',
    year: 2030,
    reference: '2011-2020 (Present Day)',
    time: 'Annual',
    spatial: 'Area',
  };

  test('describes a single-scenario relative map with its baseline and facets', () => {
    expect(mapDescription({ ...base, scenarios: [{ uid: 'Low Demand', label: 'Low Demand' }] })).toBe(
      'Projected change in Mean Temperature for Cameroon in 2030 under Low Demand, relative to 2011-2020 (Present Day) — 50th percentile, Annual, Area.'
    );
  });

  test('omits repeating the scenario list for side-by-side multi-scenario maps', () => {
    expect(mapDescription({
      ...base,
      reference: '1850-1900 (Pre-industrial)',
      scenarios: [{ label: 'Low Demand' }, { label: '2020 Climate Policies' }],
    })).toBe(
      'Projected change in Mean Temperature for Cameroon in 2030, relative to 1850-1900 (Pre-industrial) — 50th percentile, Annual, Area.'
    );
  });

  test('avoids duplicating "change" when the indicator label already includes it', () => {
    expect(mapDescription({
      ...base,
      indicator: 'Mean Temperature Change',
      scenarios: [{ label: 'Low Demand' }],
    })).toBe(
      'Projected Mean Temperature Change for Cameroon in 2030 under Low Demand, relative to 2011-2020 (Present Day) — 50th percentile, Annual, Area.'
    );
  });

  test('describes absolute-value maps without saying relative to', () => {
    expect(mapDescription({
      ...base,
      reference: 'Absolute Values (No Change)',
      scenarios: [{ label: 'Current Policies' }],
    })).toBe(
      'Projected Mean Temperature for Cameroon in 2030 under Current Policies — absolute values, 50th percentile, Annual, Area.'
    );
  });

  test('states the exact subtraction direction (second minus first) in difference mode', () => {
    expect(mapDescription({
      ...base,
      scenarios: [{ label: 'Low Demand' }, { label: '2020 Climate Policies' }],
      showDifference: true,
    })).toBe(
      'Projected difference in Mean Temperature for Cameroon in 2030: 2020 Climate Policies minus Low Demand — 50th percentile, Annual, Area.'
    );
  });
});

describe('mapLegendCaption', () => {
  test('shows baseline, absolute values, or subtraction direction', () => {
    expect(mapLegendCaption({ reference: '2011-2020 (Present Day)' })).toBe('Relative to 2011-2020 (Present Day)');
    expect(mapLegendCaption({ reference: 'relative to 1850-1900' })).toBe('Relative to 1850-1900');
    expect(mapLegendCaption({ reference: 'Absolute Values (No Change)' })).toBe('Absolute values');
    expect(mapLegendCaption({
      reference: '2011-2020 (Present Day)',
      scenarios: [{ label: 'Low Demand' }, { label: '2020 Climate Policies' }],
      showDifference: true,
    })).toBe('2020 Climate Policies − Low Demand');
    expect(mapLegendCaption({})).toBeUndefined();
  });
});

describe('timingDescription', () => {
  test('explains the reference period for timing charts and stays empty without one', () => {
    expect(timingDescription({
      indicator: 'Mean Temperature',
      geography: 'Cameroon',
      reference: '2011-2020 (Present Day)',
      time: 'Annual',
      spatial: 'Area',
    })).toBe(
      'Projected change in Mean Temperature for Cameroon, relative to 2011-2020 (Present Day) — 5th–95th percentile range and median, Annual, Area.'
    );
    expect(timingDescription({
      indicator: 'Mean Air Temperature',
      geography: 'Austria',
      reference: 'Absolute Values (No Change)',
      time: 'Annual',
      spatial: 'Area',
    })).toBe(
      'Projected Mean Air Temperature for Austria — absolute values, 5th–95th percentile range and median, Annual, Area.'
    );
    expect(timingDescription({ indicator: 'Mean Temperature', geography: 'Cameroon' })).toBe('');
  });
});
