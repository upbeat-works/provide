// A comparison lifts one dimension out of the filter bar and gives each map its
// own value for it; everything else stays shared. Both scoreboard views work
// this way, over different dimensions, so the rules live here.

// Entering a comparison, or switching which dimension it compares, seeds the two
// maps: the left keeps what the filter bar had, the right takes the next option
// along — so a comparison never opens as the same map twice. A `current` that is
// not in the list (or absent, e.g. "all countries") lands on the first option.
export function seedComparison(options = [], current) {
  if (!options.length) return [current, current];
  const index = options.findIndex(({ uid }) => uid === current?.uid);
  return [current, options[(index + 1) % options.length]];
}

// What each side draws: the shared selection, with the compared dimension taken
// from that side. One view, unchanged, when not comparing.
export function comparisonViews(compareBy, sides = [], shared = {}) {
  if (!compareBy) return [shared];
  return sides.map((value) => ({ ...shared, [compareBy]: value }));
}

// Both maps in a comparison have to be read against the same ramp: classes
// derived per map would give each side its own scale, and two maps coloured on
// different scales cannot be compared by eye, which is the whole point.
export function mapValues(result = {}) {
  if (Array.isArray(result.values)) return result.values;
  return (result.grid?.data ?? []).flatMap((column) =>
    column.flatMap((value) => Number.isFinite(value) ? [{ value }] : [])
  );
}

export const combinedValues = (results = []) => results.flatMap(mapValues);

function finiteExtent(values = [], compare, initial) {
  let extreme = initial;
  let found = false;
  for (const entry of values) {
    if (typeof entry?.value === 'number' && Number.isFinite(entry.value)) {
      if (!found || compare(entry.value, extreme)) {
        extreme = entry.value;
        found = true;
      }
    }
  }
  return found ? extreme : null;
}

// Combines fixed/scenario-anchored bin bounds across all ready comparison maps.
// When any ready map carries a finite min (or max), every ready map contributes
// either its own finite bound or its displayed data extent as fallback, so a map
// missing an anchor is never clipped by a narrower sibling.
export function combinedBinBounds(results = []) {
  const ready = results.filter((result) => result?.status === 'ready');
  if (!ready.length) return undefined;
  const hasMinBound = ready.some((result) => Number.isFinite(result?.binBounds?.min));
  const hasMaxBound = ready.some((result) => Number.isFinite(result?.binBounds?.max));
  if (!hasMinBound && !hasMaxBound) return undefined;

  let min = Infinity;
  let hasMin = false;
  let max = -Infinity;
  let hasMax = false;

  for (const result of ready) {
    if (hasMinBound) {
      const candidateMin = Number.isFinite(result?.binBounds?.min)
        ? result.binBounds.min
        : finiteExtent(mapValues(result), (a, b) => a < b, Infinity);
      if (Number.isFinite(candidateMin) && (!hasMin || candidateMin < min)) {
        min = candidateMin;
        hasMin = true;
      }
    }
    if (hasMaxBound) {
      const candidateMax = Number.isFinite(result?.binBounds?.max)
        ? result.binBounds.max
        : finiteExtent(mapValues(result), (a, b) => a > b, -Infinity);
      if (Number.isFinite(candidateMax) && (!hasMax || candidateMax > max)) {
        max = candidateMax;
        hasMax = true;
      }
    }
  }

  if (!hasMin && !hasMax) return undefined;
  return {
    min: hasMin ? min : null,
    max: hasMax ? max : null,
  };
}

// The eyebrow over each chart. Charts always draw the filter selection, which
// the left map opens on but does not change, so while comparing they name it in
// full: scrolled past the maps, the reader otherwise cannot tell what they show.
export function chartEyebrow(selection = {}, comparing = false) {
  if (!comparing) return selection.region?.label ?? 'No region';
  return legendParts(selection).map(({ label }) => label).join(' · ') || 'No region';
}

// The label row on a map's legend card: the whole selection, so two cards side
// by side say what makes them different, with the compared part picked out.
export function legendParts(view = {}, compared = undefined) {
  return ['region', 'scenario', 'year'].flatMap((key) => {
    const value = view[key];
    return value ? [{ label: String(value.label ?? value.uid), accent: key === compared }] : [];
  });
}
