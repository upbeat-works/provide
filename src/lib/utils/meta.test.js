import { describe, test, expect } from 'bun:test';
import { extractEndYear, generatePageTitle } from './meta.js';

describe('extractEndYear', () => {
  test('returns the top-level endYear when present', () => {
    expect(extractEndYear({ endYear: 2100 })).toBe(2100);
  });

  test('tolerates undefined / bare scenarios without throwing', () => {
    expect(() => extractEndYear(undefined)).not.toThrow();
    expect(extractEndYear(undefined)).toBe(0);
    // A bare convention scenario ({uid, label}) has no year metadata yet.
    expect(extractEndYear({ uid: 'curpol', label: 'curpol' })).toBe(0);
    // A scenario carrying an explicit `characteristics: undefined` must not throw.
    expect(() => extractEndYear({ uid: 'x', characteristics: undefined })).not.toThrow();
  });
});

describe('generatePageTitle', () => {
  test('formats site titles and avoids duplicating PROVIDE at the end', () => {
    expect(generatePageTitle()).toBe('CLIMATE RISK DASHBOARD – PROVIDE');
    expect(generatePageTitle('About')).toBe('About – CLIMATE RISK DASHBOARD – PROVIDE');
    expect(generatePageTitle('RESCUE')).toBe('RESCUE – CLIMATE RISK DASHBOARD – PROVIDE');
    expect(generatePageTitle('PROVIDE')).toBe('PROVIDE – CLIMATE RISK DASHBOARD');
  });
});
