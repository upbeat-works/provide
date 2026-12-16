import { describe, expect, test } from 'vitest';
import { rankingMapResult, regionalMapResult } from './maps';

const variable = 'Maximum Air Temperature|Absolute Values (No Change)|Annual|Area|50th Percentile';
const indicator = { name: 'Maximum Air Temperature', variable, type: 'choropleth', europeLevel: 'NUTS0', level: 'NUTS2' } as const;

describe('regional map result', () => {
  test('joins by row region, keeps zero and reports response metadata', () => {
    const rows = [
      { variable, scenario: 'CurrentPolicies', region: 'AT11', model: 'RIME-X', unit: '°C', '2050': 0 },
      { variable, scenario: 'CurrentPolicies', region: 'AT12', model: 'RIME-X', unit: '°C', '2050': null },
    ];

    expect(regionalMapResult(rows, indicator, 'CurrentPolicies', 2050)).toEqual({
      definition: indicator,
      status: 'ready',
      values: [{ region: 'AT11', value: 0 }],
      metadata: { variable, model: 'RIME-X', unit: '°C' },
    });
  });

  test('rejects two finite values for one region', () => {
    const rows = [
      { variable, scenario: 'CurrentPolicies', region: 'AT11', model: 'RIME-X', unit: '°C', '2050': 1 },
      { variable, scenario: 'CurrentPolicies', region: 'AT11', model: 'RIME-X', unit: '°C', '2050': 2 },
    ];

    expect(() => regionalMapResult(rows, indicator, 'CurrentPolicies', 2050)).toThrow('Ambiguous regional map rows');
  });
});

describe('ranking map result', () => {
  const ranking = { variable, bins: [12, 16, 20] as [number, number, number] };

  test('ranks finite country values descending with alphabetical tie-break and keeps zero', () => {
    const rows = [
      { variable, scenario: 'CurrentPolicies', region: 'Austria', model: 'RIME-X', unit: '°C', '2050': 15 },
      { variable, scenario: 'CurrentPolicies', region: 'Spain', model: 'RIME-X', unit: '°C', '2050': 22 },
      { variable, scenario: 'CurrentPolicies', region: 'Belgium', model: 'RIME-X', unit: '°C', '2050': 15 },
      { variable, scenario: 'CurrentPolicies', region: 'Finland', model: 'RIME-X', unit: '°C', '2050': 0 },
      { variable, scenario: 'CurrentPolicies', region: 'Malta', model: 'RIME-X', unit: '°C', '2050': null },
    ];

    expect(rankingMapResult(rows, ranking, 'CurrentPolicies', 2050)).toEqual({
      definition: ranking,
      status: 'ready',
      values: [
        { region: 'Spain', value: 22 },
        { region: 'Austria', value: 15 },
        { region: 'Belgium', value: 15 },
        { region: 'Finland', value: 0 },
      ],
      metadata: { variable, model: 'RIME-X', unit: '°C' },
    });
  });

  test('returns empty with null metadata when no finite values match the scenario and year', () => {
    const rows = [{ variable, scenario: 'CurrentPolicies', region: 'Austria', model: 'RIME-X', unit: '°C', '2050': null }];

    expect(rankingMapResult(rows, ranking, 'CurrentPolicies', 2050)).toEqual({
      definition: ranking,
      status: 'empty',
      values: [],
      metadata: null,
    });
  });

  test('rejects duplicate finite values for the same country', () => {
    const rows = [
      { variable, scenario: 'CurrentPolicies', region: 'Austria', model: 'RIME-X', unit: 'days/yr', '2050': 4 },
      { variable, scenario: 'CurrentPolicies', region: 'Austria', model: 'RIME-X', unit: '°C', '2050': 5 },
    ];

    expect(() => rankingMapResult(rows, ranking, 'CurrentPolicies', 2050)).toThrow('Ambiguous ranking map rows');
  });

  test('rejects mixed units or models across different countries', () => {
    const mixedUnits = [
      { variable, scenario: 'CurrentPolicies', region: 'Austria', model: 'RIME-X', unit: 'days/yr', '2050': 4 },
      { variable, scenario: 'CurrentPolicies', region: 'Spain', model: 'RIME-X', unit: '°C', '2050': 20 },
    ];
    const mixedModels = [
      { variable, scenario: 'CurrentPolicies', region: 'Austria', model: 'Model A', unit: '°C', '2050': 4 },
      { variable, scenario: 'CurrentPolicies', region: 'Spain', model: 'Model B', unit: '°C', '2050': 20 },
    ];

    expect(() => rankingMapResult(mixedUnits, ranking, 'CurrentPolicies', 2050)).toThrow('Ambiguous ranking map rows');
    expect(() => rankingMapResult(mixedModels, ranking, 'CurrentPolicies', 2050)).toThrow('Ambiguous ranking map rows');
  });

  test('normalizes nullish unit and model metadata to empty strings', () => {
    const rows = [{ variable, scenario: 'CurrentPolicies', region: 'Austria', model: undefined, unit: null, '2050': 0.6 }];

    expect(rankingMapResult(rows, ranking, 'CurrentPolicies', 2050).metadata).toEqual({
      variable,
      model: '',
      unit: '',
    });
  });
});
