function text(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export function isAbsoluteReference(reference) {
  const value = text(reference);
  return Boolean(value && /\b(?:absolute|no\s+change)\b/i.test(value));
}

export function formatReferenceClause(reference) {
  const value = text(reference);
  if (!value) return '';
  if (isAbsoluteReference(value)) return 'absolute values';
  if (/^(?:relative|compared)\s+to\b/i.test(value)) {
    return value[0].toLowerCase() + value.slice(1);
  }
  return `relative to ${value}`;
}

export function formatMetadataList(value) {
  const items = Array.isArray(value) ? value : [value];
  const seen = new Set();
  const clean = [];
  for (const item of items) {
    const entry = text(item);
    if (entry && !seen.has(entry)) {
      seen.add(entry);
      clean.push(entry);
    }
  }
  return clean.length ? clean.join(', ') : undefined;
}

function scenarioName(scenario) {
  return text(scenario?.label) ?? text(scenario?.uid);
}

function projectedSubject(indicator, reference) {
  if (isAbsoluteReference(reference) || /\bchange\b/i.test(indicator)) {
    return `Projected ${indicator}`;
  }
  return `Projected change in ${indicator}`;
}

export function mapDescription({
  indicator,
  geography,
  year,
  reference,
  time,
  spatial,
  scenarios = [],
  showDifference = false,
} = {}) {
  const indicatorLabel = text(indicator);
  if (!indicatorLabel) return '';
  const geographyLabel = text(geography);
  const place = geographyLabel ? ` for ${geographyLabel}` : '';
  const when = year !== undefined && year !== null && String(year).trim() ? ` in ${year}` : '';
  const facets = ['50th percentile', text(time), text(spatial)].filter(Boolean).join(', ');

  if (showDifference && scenarios.length === 2) {
    const first = scenarioName(scenarios[0]);
    const second = scenarioName(scenarios[1]);
    if (first && second) {
      return `Projected difference in ${indicatorLabel}${place}${when}: ${second} minus ${first} — ${facets}.`;
    }
  }

  const singleScenario = scenarios.length === 1 ? scenarioName(scenarios[0]) : undefined;
  const underScenario = singleScenario ? ` under ${singleScenario}` : '';
  const subject = projectedSubject(indicatorLabel, reference);

  if (isAbsoluteReference(reference)) {
    return `${subject}${place}${when}${underScenario} — absolute values, ${facets}.`;
  }
  const refClause = formatReferenceClause(reference);
  if (refClause) {
    return `${subject}${place}${when}${underScenario}, ${refClause} — ${facets}.`;
  }
  return `${subject}${place}${when}${underScenario} — ${facets}.`;
}

export function mapLegendCaption({ reference, scenarios = [], showDifference = false } = {}) {
  if (showDifference && scenarios.length === 2) {
    const first = scenarioName(scenarios[0]);
    const second = scenarioName(scenarios[1]);
    if (first && second) return `${second} − ${first}`;
  }
  const value = text(reference);
  if (!value) return undefined;
  if (isAbsoluteReference(value)) return 'Absolute values';
  if (/^(?:relative|compared)\s+to\b/i.test(value)) {
    return value[0].toUpperCase() + value.slice(1);
  }
  return `Relative to ${value}`;
}

export function timingDescription({ indicator, geography, reference, time, spatial } = {}) {
  const indicatorLabel = text(indicator);
  const refValue = text(reference);
  if (!indicatorLabel || !refValue) return '';
  const geographyLabel = text(geography);
  const place = geographyLabel ? ` for ${geographyLabel}` : '';
  const facets = ['5th–95th percentile range and median', text(time), text(spatial)].filter(Boolean).join(', ');
  const subject = projectedSubject(indicatorLabel, refValue);

  if (isAbsoluteReference(refValue)) {
    return `${subject}${place} — absolute values, ${facets}.`;
  }
  return `${subject}${place}, ${formatReferenceClause(refValue)} — ${facets}.`;
}
