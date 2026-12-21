import { describe, expect, test } from 'vitest';
import { stringify } from 'qs';
import { MAP_EMBED_QUERY_OPTIONS, mapEmbedParams, mapEmbedTopic, parseMapEmbed } from './map-embed.js';
import { validateTopic } from '../../../api/scoreboard/topics.js';

const option = (uid) => ({ uid, label: uid });
const selection = { region: option('Austria'), scenario: option('CurrentPolicies'), year: option('2050') };
const choropleth = {
  name: 'High Heat Risk',
  unit: 'days/yr',
  variable: 'High Heat Risk|Absolute Values (No Change)|Annual|Area|50th Percentile',
  type: 'choropleth',
  europeLevel: 'NUTS2',
  level: 'NUTS2',
  aggregate: 'sum',
  colorRamp: ['#ffffcc', '#bd0026'],
};
const raster = { name: 'Mean Temperature', type: 'raster', indicator: 'Mean Temperature', reference: '1850-1900 (Pre-industrial)', time: 'Annual', spatial: 'Area', unit: '°C' };
const scenarios = [{ id: 'CurrentPolicies', rasterName: 'Current Policies' }, { id: '1.5C' }];
const linkFor = (definition, chosen = selection, sector = undefined) =>
  new URL(`https://provide.example/embed/map?${stringify(mapEmbedParams(definition, chosen, scenarios, sector), MAP_EMBED_QUERY_OPTIONS)}`);

describe('map embed links', () => {
  test('round-trips a choropleth definition and selection through the URL', () => {
    expect(parseMapEmbed(linkFor(choropleth))).toEqual({ definition: choropleth, scenario: 'CurrentPolicies', region: 'Austria', year: '2050', rasterScenario: undefined });
    expect(parseMapEmbed(linkFor(choropleth, selection, 'socioeconomic'))).toEqual({
      definition: choropleth,
      sector: 'socioeconomic',
      scenario: 'CurrentPolicies',
      region: 'Austria',
      year: '2050',
      rasterScenario: undefined,
    });
  });

  test('keeps names with separators intact', () => {
    const definition = { ...choropleth, name: 'Heat, extreme | 1 in 10 years' };
    expect(parseMapEmbed(linkFor(definition)).definition.name).toBe('Heat, extreme | 1 in 10 years');
  });

  test.each([1, 24])('keeps the colours in a custom ramp of length %i', (length) => {
    const colorRamp = Array.from({ length }, (_, i) => `#bd00${i.toString(16).padStart(2, '0')}`);
    expect(parseMapEmbed(linkFor({ ...choropleth, colorRamp })).definition.colorRamp).toEqual(colorRamp);
  });

  test("carries a raster map's scenario layer, and only for a raster", () => {
    expect(parseMapEmbed(linkFor(raster)).rasterScenario).toBe('Current Policies');
    expect(linkFor(choropleth).searchParams.has('rasterScenario')).toBe(false);
    expect(linkFor(raster, { ...selection, scenario: option('1.5C') }).searchParams.has('rasterScenario')).toBe(false);
  });

  test.each([
    ['no definition', '?scenario=CurrentPolicies&region=Austria&year=2050'],
    ['a definition without a name', '?map[type]=choropleth&scenario=CurrentPolicies&region=Austria&year=2050'],
    ['no scenario', '?map[name]=Heat&region=Austria&year=2050'],
    ['whitespace-only scenario', '?map[name]=Heat&scenario=%20&region=Austria&year=2050'],
    ['no region', '?map[name]=Heat&scenario=CurrentPolicies&year=2050'],
    ['whitespace-only region', '?map[name]=Heat&scenario=CurrentPolicies&region=%20&year=2050'],
    ['a year that is not four digits', '?map[name]=Heat&scenario=CurrentPolicies&region=Austria&year=50'],
  ])('treats a link with %s as incomplete', (_, search) => {
    expect(parseMapEmbed(new URL(`https://provide.example/embed/map${search}`))).toBeUndefined();
  });

  test('drops whitespace-only rasterScenario values', () => {
    const url = new URL(`https://provide.example/embed/map?${stringify(mapEmbedParams(raster, selection, scenarios), MAP_EMBED_QUERY_OPTIONS)}`);
    url.searchParams.set('rasterScenario', '   ');
    expect(parseMapEmbed(url).rasterScenario).toBeUndefined();
  });

  test('wraps the definition in a topic the scoreboard accepts', () => {
    const topic = mapEmbedTopic(raster, { scenario: 'CurrentPolicies', rasterScenario: 'Current Policies', year: '2050', sector: 'testing' });
    expect(topic.label).toBe('testing');
    expect(topic.map).toEqual({ defaultIndicator: 'Mean Temperature', indicators: [raster], scenarios: [{ id: 'CurrentPolicies', rasterName: 'Current Policies' }], years: [2050] });
    expect(() => validateTopic(topic)).not.toThrow();
  });
});
