/** Turn a curated sector slug (`terrestrial-climate`) into a label. */
export function sectorLabel(sector) {
  if (!sector) return '';
  return String(sector)
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function indicatorTags(indicator) {
  const { sector, models = [], project, dataSources = [], spatialResolutions = [], temporalResolutions = [] } = indicator ?? {};
  const tags = [sectorLabel(sector), ...models, project, ...dataSources, ...spatialResolutions, ...temporalResolutions];
  return [...new Set(tags.map((tag) => String(tag ?? '').trim()).filter((tag) => tag && tag !== '-'))];
}
