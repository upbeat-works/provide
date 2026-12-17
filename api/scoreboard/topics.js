import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { validateChart } from './charts.ts';
import { DECIMALS_ERROR, isValidDecimals } from './types.ts';

const topicsDirectory = join(dirname(fileURLToPath(import.meta.url)), 'topics');
const text = (value) => typeof value === 'string' && value.trim().length > 0;

function requireField(valid, message) {
  if (!valid) throw new Error(message);
}

function uniqueNames(items, field, name) {
  requireField(Array.isArray(items), `${name} must be an array`);
  const names = items.map((item) => item?.[field]);
  requireField(names.every(text) && new Set(names).size === names.length, `${name} need unique, nonempty ${field} values`);
}

export function validateTopic(topic) {
  requireField(text(topic?.label), 'label is required');
  requireField(topic.order === undefined || Number.isFinite(topic.order), 'order must be a number');
  requireField(topic.decimals === undefined || isValidDecimals(topic.decimals), DECIMALS_ERROR);
  const map = topic.map;
  requireField(map && typeof map === 'object', 'map is required');
  uniqueNames(map.indicators, 'name', 'map.indicators');
  uniqueNames(map.scenarios, 'id', 'map.scenarios');
  for (const scenario of map.scenarios) {
    requireField(scenario.rasterName === undefined || text(scenario.rasterName), `${scenario.id}: rasterName must be a nonempty string`);
  }
  requireField(map.scenarios.length > 0, 'map.scenarios must not be empty');
  requireField(Array.isArray(map.years) && map.years.length > 0 && map.years.every((year) => Number.isInteger(year) && year >= 1000 && year <= 9999), 'map.years must contain four-digit numbers');
  requireField(map.defaultIndicator == null || map.indicators.some(({ name }) => name === map.defaultIndicator), 'map.defaultIndicator must name an indicator');
  if (map.ranking !== undefined) {
    requireField(map.ranking && typeof map.ranking === 'object' && !Array.isArray(map.ranking), 'map.ranking must be an object');
    requireField(text(map.ranking.variable), 'map.ranking.variable is required');
    requireField(map.ranking.unit === undefined || text(map.ranking.unit), 'map.ranking.unit must be a nonempty string');
    requireField(map.ranking.model === undefined || text(map.ranking.model), 'map.ranking.model must be a nonempty string');
    requireField(
      Array.isArray(map.ranking.bins) &&
        map.ranking.bins.length === 3 &&
        map.ranking.bins.every((value) => typeof value === 'number' && Number.isFinite(value)) &&
        map.ranking.bins.every((value, index) => index === 0 || value > map.ranking.bins[index - 1]),
      'map.ranking.bins must contain three increasing numbers'
    );
  }
  for (const indicator of map.indicators) {
    requireField(indicator.unit === undefined || text(indicator.unit), `${indicator.name}: unit must be a nonempty string`);
    requireField(indicator.model === undefined || text(indicator.model), `${indicator.name}: model must be a nonempty string`);
    requireField(
      indicator.colorRamp === undefined || (Array.isArray(indicator.colorRamp) && indicator.colorRamp.every(text)),
      `${indicator.name}: colorRamp must be a list of strings`
    );
    if (indicator.type === 'choropleth') {
      requireField(text(indicator.variable), `${indicator.name}: variable is required`);
      requireField(['NUTS1', 'NUTS2', 'NUTS3'].includes(indicator.level), `${indicator.name}: level must be NUTS1, NUTS2 or NUTS3`);
      requireField(['NUTS0', 'NUTS2', 'NUTS3'].includes(indicator.europeLevel), `${indicator.name}: europeLevel must be NUTS0, NUTS2 or NUTS3`);
      requireField(indicator.aggregate === undefined || indicator.aggregate === 'sum', `${indicator.name}: aggregate must be sum`);
    } else {
      requireField(indicator.europeLevel === undefined, `${indicator.name}: europeLevel is only supported for choropleth maps`);
      requireField(indicator.type === 'raster', `${indicator.name}: unsupported map type`);
      requireField(text(indicator.indicator), `${indicator.name}: indicator is required`);
      for (const key of ['reference', 'time', 'spatial']) {
        requireField(indicator[key] === undefined || text(indicator[key]), `${indicator.name}: ${key} must be a nonempty string`);
      }
    }
  }
  uniqueNames(topic.charts, 'chartId', 'charts');
  for (const chart of topic.charts) validateChart(chart);
}

export function readTopics(directory = topicsDirectory) {
  const files = readdirSync(directory, { withFileTypes: true }).filter((entry) => entry.isFile() && entry.name.endsWith('.json'));
  const topics = files.map(({ name }) => {
    try {
      const uid = name.slice(0, -5);
      requireField(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(uid), 'filename must use lowercase words or numbers separated by hyphens');
      let topic;
      try {
        topic = JSON.parse(readFileSync(join(directory, name), 'utf8'));
      } catch {
        throw new Error('Cannot read valid JSON');
      }
      validateTopic(topic);
      return { ...topic, uid };
    } catch (error) {
      throw new Error(`Invalid scoreboard topic ${name}: ${error.message}`);
    }
  });
  requireField(topics.length > 0, 'No scoreboard topics found');
  return topics.sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.uid.localeCompare(b.uid));
}
