import { describe, expect, test } from 'vitest';
import { chartsForRegion } from './choices.js';
import { getScoreboard, resolveScoreboardChoices, SCOREBOARD_COUNTRIES } from './controller.js';
import { getTestScoreboard } from '../../test/fixtures/scoreboard.js';

describe('scoreboard config', () => {
  const country = SCOREBOARD_COUNTRIES[0].name;
  test('uses the configured default indicator unless a valid indicator is requested', () => {
    const scoreboard = {
      map: {
        defaultIndicator: 'Heat risk',
        indicators: [{ name: 'Temperature' }, { name: 'Heat risk' }],
        scenarios: [{ id: 'Scenario' }],
        years: [2050],
      },
    };

    expect(resolveScoreboardChoices(scoreboard).indicator).toBe('Heat risk');
    expect(resolveScoreboardChoices(scoreboard, { indicator: 'Missing' }).indicator).toBe('Heat risk');
    expect(resolveScoreboardChoices(scoreboard, { indicator: 'Temperature' }).indicator).toBe('Temperature');
  });

  test('selects a named map indicator and returns the sector charts', () => {
    const scoreboard = getTestScoreboard('testing', 'Mean Air Temperature');

    expect(scoreboard.indicator).toEqual({
      name: 'Mean Air Temperature',
      variable: 'Mean Air Temperature|Absolute Values (No Change)|Annual|Area|50th Percentile',
      type: 'choropleth',
      europeLevel: 'NUTS2',
      level: 'NUTS2',
    });
    expect(scoreboard.charts.map(({ chartId }) => chartId)).toContain('maximum-air-temperature-range');
  });

  test('keeps valid URL choices and defaults invalid choices locally', () => {
    const scoreboard = getTestScoreboard('testing');

    expect(
      resolveScoreboardChoices(scoreboard, {
        indicator: 'Mean Air Temperature',
        scenario: '1.5C',
        region: country,
        year: '2100',
      })
    ).toEqual({ indicator: 'Mean Air Temperature', scenario: '1.5C', region: country, year: 2100 });
    expect(resolveScoreboardChoices(scoreboard, { indicator: 'Missing', scenario: 'Missing', region: 'Missing', year: '2041' })).toEqual({
      indicator: 'Maximum Air Temperature',
      scenario: 'CurrentPolicies',
      region: 'all',
      year: 2050,
    });
    expect(resolveScoreboardChoices({ ...scoreboard, map: { ...scoreboard.map, years: [2030, 2100] } }, {})).toMatchObject({ year: 2030 });
  });

  test.each(getScoreboard().sectors.map(({ uid }) => uid))('resolves a usable scoreboard for the %s sector', (uid) => {
    const scoreboard = getScoreboard(uid);

    expect(scoreboard.sector.uid).toBe(uid);
    expect(scoreboard.map.scenarios.length).toBeGreaterThan(0);
    expect(Array.isArray(scoreboard.charts)).toBe(true);
  });

  test('accepts every configured country as a URL choice', () => {
    const scoreboard = getTestScoreboard('testing');
    expect(SCOREBOARD_COUNTRIES.length).toBeGreaterThan(0);
    for (const { name } of SCOREBOARD_COUNTRIES) {
      expect(resolveScoreboardChoices(scoreboard, { region: name }).region).toBe(name);
    }
  });

  test('keeps chart choices usable when a sector has no map indicators', () => {
    const scoreboard = getTestScoreboard('testing');
    const chartsOnly = { ...scoreboard, map: { ...scoreboard.map, indicators: [] } };

    expect(resolveScoreboardChoices(chartsOnly, { indicator: 'Mean Air Temperature', scenario: '1.5C', region: country, year: '2100' })).toEqual({
      indicator: undefined,
      scenario: '1.5C',
      region: country,
      year: 2100,
    });
  });

  test('defaults choices from another sector to the configured indicator and scenario', () => {
    const scoreboard = {
      map: {
        defaultIndicator: 'Population',
        indicators: [{ name: 'Population' }],
        scenarios: [{ id: 'Scenario A' }, { id: 'Scenario B' }],
        years: [2050, 2100],
      },
    };

    expect(resolveScoreboardChoices(scoreboard, { indicator: 'Temperature', scenario: 'Climate scenario', region: country, year: '2050' })).toEqual({
      indicator: 'Population',
      scenario: 'Scenario A',
      region: country,
      year: 2050,
    });
    expect(resolveScoreboardChoices(scoreboard, { scenario: 'Scenario B', region: country, year: '2100' })).toMatchObject({
      scenario: 'Scenario B',
      region: country,
      year: 2100,
    });
  });

  test.each([
    ['all', ['normal', 'explicit-false', 'europe-only']],
    [undefined, ['normal', 'explicit-false', 'europe-only']],
    ['Austria', ['normal', 'explicit-false', 'country-only']],
  ])('filters charts by Europe visibility flags for region %s', (region, expected) => {
    const charts = [
      { chartId: 'normal' },
      { chartId: 'explicit-false', hideInEuropeView: false, showOnlyInEuropeView: false },
      { chartId: 'country-only', hideInEuropeView: true },
      { chartId: 'europe-only', showOnlyInEuropeView: true },
      { chartId: 'contradictory', hideInEuropeView: true, showOnlyInEuropeView: true },
    ];
    expect(chartsForRegion(charts, region).map(({ chartId }) => chartId)).toEqual(expected);
  });
});
