<script>
  export let shape;
  export let values = [];
  export let classes = [];
  export let highlight;
  export let selectable = false;
</script>

<div data-testid="country-outline" data-highlight={highlight} data-values={JSON.stringify(values)} data-countries={JSON.stringify((shape?.features ?? []).map(({ properties }) => properties?.geoId))}></div>
