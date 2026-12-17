import { afterEach, beforeEach, expect, test } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getScoreboard } from './controller.js';

let directory: string;
beforeEach(() => { directory = mkdtempSync(join(tmpdir(), 'scoreboard-topics-')); });
afterEach(() => rmSync(directory, { recursive: true, force: true }));

function topic(label = 'Flood risk', order = 10) {
  return {
    label, order,
    map: { defaultIndicator: 'Flood days', indicators: [{ name: 'Flood days', variable: 'Flood|Days', type: 'choropleth', europeLevel: 'NUTS0', level: 'NUTS2' }], scenarios: [{ id: 'Scenario A' }], years: [2050] },
    charts: [{ chartId: 'flood-days', title: 'Flood days', description: 'Annual flood days.', chartType: 'line', data: { variables: ['Flood|Days'] } }],
  };
}

const save = (name: string, value = topic()) => writeFileSync(join(directory, name), JSON.stringify(value));
const load = (uid?: string) => getScoreboard(uid, undefined, { directory });

test('discovers a topic from its filename and serves its map and charts', () => {
  save('flood-risk.json');
  expect(load('flood-risk')).toMatchObject({
    sector: { uid: 'flood-risk', label: 'Flood risk' },
    sectors: [{ uid: 'flood-risk', label: 'Flood risk' }],
    indicator: { name: 'Flood days', variable: 'Flood|Days' },
    charts: [{ chartId: 'flood-days' }],
  });
});

test('sees added, changed and removed files without restarting the loader', () => {
  save('flood-risk.json');
  expect(load().sectors).toHaveLength(1);
  save('water.json', topic('Water', 20));
  expect(load('water').sector).toEqual({ uid: 'water', label: 'Water' });
  const updated = topic('Water supply', 20);
  updated.map.years = [2030, 2050];
  save('water.json', updated);
  expect(load('water')).toMatchObject({ sector: { label: 'Water supply' }, map: { years: [2030, 2050] } });
  rmSync(join(directory, 'water.json'));
  expect(load('water').sector.uid).toBe('flood-risk');
  expect(load().sectors).toHaveLength(1);
});

test('uses order then filename for menu order and the default topic', () => {
  save('zebra.json', topic('First', 1));
  save('water.json', topic('Water', 20));
  save('air.json', topic('Air', 20));
  expect(load('unknown').sector.uid).toBe('zebra');
  expect(load().sectors.map(({ uid }) => uid)).toEqual(['zebra', 'air', 'water']);
});

test('ignores notes and directories and allows a topic with only charts', () => {
  const value = topic();
  writeFileSync(join(directory, 'flood-risk.json'), JSON.stringify({ ...value, map: { ...value.map, indicators: [], defaultIndicator: null } }));
  writeFileSync(join(directory, 'README.md'), 'Topic files');
  mkdirSync(join(directory, 'draft.json'));
  expect(load().sectors).toHaveLength(1);
  expect(load().indicator).toBeUndefined();
});

test('puts topics without an order after ordered topics, sorted by filename', () => {
  const { order, ...value } = topic();
  writeFileSync(join(directory, 'zebra.json'), JSON.stringify(value));
  writeFileSync(join(directory, 'air.json'), JSON.stringify(value));
  save('water.json', topic('Water', 10));
  expect(load().sectors.map(({ uid }) => uid)).toEqual(['water', 'air', 'zebra']);
});

test.each([
  ['label', (value) => { delete value.label; }],
  ['order', (value) => { value.order = 'first'; }],
  ['scenarios', (value) => { value.map.scenarios = []; }],
  ['years', (value) => { value.map.years = ['2050']; }],
  ['defaultIndicator', (value) => { value.map.defaultIndicator = 'Missing'; }],
  ['indicators', (value) => { value.map.indicators.push(value.map.indicators[0]); }],
  ['variable', (value) => { value.map.indicators[0].variable = ''; }],
  ['chartId', (value) => { value.charts.push(value.charts[0]); }],
  ['role', (value) => { value.charts[0].chartType = 'scatter'; }],
])('names the file when its %s config is invalid', (_, change) => {
  const value = topic();
  change(value);
  save('flood-risk.json', value);
  expect(() => load()).toThrow(/flood-risk\.json/);
});

test('reports malformed JSON and an empty topic directory', () => {
  expect(() => load()).toThrow(/No scoreboard topics/);
  writeFileSync(join(directory, 'broken.json'), '{');
  expect(() => load()).toThrow(/broken\.json/);
});

test.each([-1, 1.5, 7, '2', null])('rejects chart decimals value %s', (decimals) => {
  const value = topic();
  save('flood-risk.json', { ...value, charts: value.charts.map((chart) => ({ ...chart, decimals })) });
  expect(() => load()).toThrow('decimals must be a whole number from 0 to 6');
});

test.each([0, 2, 6])('accepts chart decimals value %s', (decimals) => {
  const value = topic();
  save('flood-risk.json', { ...value, charts: value.charts.map((chart) => ({ ...chart, decimals })) });
  expect(() => load()).not.toThrow();
});

test.each([-1, 1.5, 7, '2', null])('rejects topic decimals value %s', (decimals) => {
  save('flood-risk.json', { ...topic(), decimals });
  expect(() => load()).toThrow('decimals must be a whole number from 0 to 6');
});

test.each([0, 2, 6])('accepts topic decimals value %s and surfaces it on the scoreboard definition', (decimals) => {
  save('flood-risk.json', { ...topic(), decimals });
  expect(load('flood-risk').decimals).toBe(decimals);
});

test('leaves topic decimals undefined when unset', () => {
  save('flood-risk.json', topic());
  expect(load('flood-risk')).not.toHaveProperty('decimals');
});

test.each(['true', 1, null])('rejects hideInEuropeView value %s', (hideInEuropeView) => {
  const value = topic();
  save('flood-risk.json', { ...value, charts: value.charts.map((chart) => ({ ...chart, hideInEuropeView })) });
  expect(() => load()).toThrow('hideInEuropeView must be a boolean');
});

test.each(['true', 1, null])('rejects showOnlyInEuropeView value %s', (showOnlyInEuropeView) => {
  const value = topic();
  save('flood-risk.json', { ...value, charts: value.charts.map((chart) => ({ ...chart, showOnlyInEuropeView })) });
  expect(() => load()).toThrow('showOnlyInEuropeView must be a boolean');
});

test.each([
  [true, undefined],
  [undefined, true],
  [true, false],
  [false, true],
  [false, false],
])('accepts non-contradictory Europe visibility flags hideInEuropeView=%s showOnlyInEuropeView=%s', (hideInEuropeView, showOnlyInEuropeView) => {
  const value = topic();
  save('flood-risk.json', {
    ...value,
    charts: value.charts.map((chart) => ({
      ...chart,
      ...(hideInEuropeView !== undefined ? { hideInEuropeView } : {}),
      ...(showOnlyInEuropeView !== undefined ? { showOnlyInEuropeView } : {}),
    })),
  });
  expect(() => load()).not.toThrow();
});

test('rejects setting both hideInEuropeView and showOnlyInEuropeView to true', () => {
  const value = topic();
  save('flood-risk.json', { ...value, charts: value.charts.map((chart) => ({ ...chart, hideInEuropeView: true, showOnlyInEuropeView: true })) });
  expect(() => load()).toThrow(/flood-risk\.json.*hideInEuropeView and showOnlyInEuropeView cannot both be true/);
});

test('accepts valid map.ranking config with optional unit and model', () => {
  const value = topic();
  save('flood-risk.json', {
    ...value,
    map: { ...value.map, ranking: { variable: 'Flood|Days', unit: 'days/yr', model: 'FloodModel', bins: [2, 6, 23] } },
  });
  expect(load('flood-risk').map.ranking).toEqual({
    variable: 'Flood|Days',
    unit: 'days/yr',
    model: 'FloodModel',
    bins: [2, 6, 23],
  });
});

test.each([
  ['null ranking', null, /map\.ranking must be an object/],
  ['array ranking', [], /map\.ranking must be an object/],
  ['blank variable', { variable: '  ', bins: [1, 2, 3] }, /map\.ranking\.variable is required/],
  ['blank unit', { variable: 'Flood|Days', unit: '', bins: [1, 2, 3] }, /map\.ranking\.unit must be a nonempty string/],
  ['blank model', { variable: 'Flood|Days', model: '', bins: [1, 2, 3] }, /map\.ranking\.model must be a nonempty string/],
  ['too few bins', { variable: 'Flood|Days', bins: [1, 2] }, /map\.ranking\.bins must contain three increasing numbers/],
  ['too many bins', { variable: 'Flood|Days', bins: [1, 2, 3, 4] }, /map\.ranking\.bins must contain three increasing numbers/],
  ['non-increasing bins', { variable: 'Flood|Days', bins: [2, 2, 5] }, /map\.ranking\.bins must contain three increasing numbers/],
  ['descending bins', { variable: 'Flood|Days', bins: [5, 2, 10] }, /map\.ranking\.bins must contain three increasing numbers/],
  ['non-numeric bin', { variable: 'Flood|Days', bins: [1, '2', 3] }, /map\.ranking\.bins must contain three increasing numbers/],
])('rejects invalid map.ranking (%s)', (_label, ranking, pattern) => {
  const value = topic();
  save('flood-risk.json', { ...value, map: { ...value.map, ranking } });
  expect(() => load()).toThrow(pattern);
});
