import { SCOREBOARD_COUNTRIES } from './countries';

export type NutsLevel = 'NUTS1' | 'NUTS2' | 'NUTS3';

const SCOREBOARD_COUNTRY_CODES = new Set<string>(SCOREBOARD_COUNTRIES.map(({ code }) => code));

export function filterRegionalBoundaries(collection: GeoJSON.FeatureCollection, countryCode: string | undefined, level: NutsLevel): GeoJSON.FeatureCollection {
  const levelCode = Number(level.slice(-1));
  const features = collection.features.filter(
    ({ properties }) =>
      SCOREBOARD_COUNTRY_CODES.has(properties?.CNTR_CODE) &&
      (countryCode === undefined || properties?.CNTR_CODE === countryCode) &&
      Number(properties.LEVL_CODE) === levelCode
  );
  return { ...collection, features };
}

async function loadBoundaryCollection(level: NutsLevel): Promise<GeoJSON.FeatureCollection> {
  if (level === 'NUTS1') return (await import('./data/nuts1.json')).default as GeoJSON.FeatureCollection;
  if (level === 'NUTS2') return (await import('./data/nuts2.json')).default as GeoJSON.FeatureCollection;
  return (await import('./data/nuts3.json')).default as GeoJSON.FeatureCollection;
}

export async function loadRegionalBoundaries(countryCode: string | undefined, level: NutsLevel): Promise<GeoJSON.FeatureCollection> {
  const collection = await loadBoundaryCollection(level);
  return filterRegionalBoundaries(collection, countryCode, level);
}
