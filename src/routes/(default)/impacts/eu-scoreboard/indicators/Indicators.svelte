<script>
  import ScoreboardLayout from '$lib/components/layouts/ScoreboardLayout.svelte';
  import ScoreboardFilters from '../components/ScoreboardFilters.svelte';
  import CompareMenu from '../components/CompareMenu.svelte';
  import ChartPanel from '../components/ChartPanel.svelte';
  import MapPanel from '../components/MapPanel.svelte';
  import SectionIndex from '../components/SectionIndex.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import CopyLink from '$lib/components/ui/CopyLink.svelte';
  import LinkArrow from '$lib/components/icons/LinkArrow.svelte';
  import { seedComparison } from '../components/comparison.js';
  import { PATH_DOCUMENTATION } from '$config';
  import { chartsForRegion } from '../../../../../../api/scoreboard/choices.js';

  export let data;
  export let preview = undefined;

  // A comparison lifts one dimension out of the filter bar and gives each map
  // its own selector for it; everything else stays shared. The dimensions are
  // the three the scoreboard's data is actually keyed on.
  const dimensions = [
    { uid: 'scenario', label: 'Scenario' },
    { uid: 'region', label: 'Geography' },
    { uid: 'year', label: 'Year' },
  ];
  let compareBy;
  // The compared dimension's value per map. Two entries; only read while
  // comparing.
  let sides = [];

  $: if (!data.scoreboard.indicator && compareBy) compareBy = undefined;

  const optionsFor = (uid) => ({ scenario: data.scenarios, region: data.regions, year: data.years })[uid] ?? [];

  // Seed only when the compared dimension changes. `sides` must not be read
  // here: this statement would then depend on it, and choosing a value on a map
  // would re-seed the pair straight back to what it opened with.
  let seededFor;
  $: if (compareBy?.uid !== seededFor) {
    seededFor = compareBy?.uid;
    sides = compareBy ? seedComparison(optionsFor(compareBy.uid), data.selection?.[compareBy.uid]) : [];
  }

  $: availableFilters = data.scoreboard.indicator ? ['region', 'sector', 'indicator', 'scenario', 'year'] : ['region', 'sector', 'scenario', 'year'];
  $: filters = availableFilters.filter((uid) => uid !== compareBy?.uid && (!preview || uid !== 'sector'));

  // The article column's index, and what the "view charts" button jumps to.
  $: visibleCharts = chartsForRegion(data.scoreboard.charts, data.selection.region?.uid);
  $: sections = visibleCharts.map(({ chartId, title }) => ({ slug: chartId, title }));
  $: charts = (data.charts ?? []).filter(({ definition }) => visibleCharts.some(({ chartId }) => chartId === definition.chartId));

  let contentRef;
</script>

<ScoreboardLayout showSidebar={sections.length > 0}>
  <svelte:fragment slot="filters"><ScoreboardFilters {data} {filters} /></svelte:fragment>

  <svelte:fragment slot="actions">
    {#if data.scoreboard.indicator}
      <CompareMenu {dimensions} bind:selected={compareBy} />
    {/if}
  </svelte:fragment>

  <svelte:fragment slot="visual">
    <MapPanel {preview} scenarios={data.scoreboard.map.scenarios} definition={data.scoreboard.indicator} result={data.map} selection={data.selection} sector={data.scoreboard.sector.uid} {compareBy} bind:sides {optionsFor} />
    {#if !compareBy && sections.length}
      <!-- A full-width strip laid over the map to centre one button, so it must
           not take clicks meant for the legend card underneath it. -->
      <div class="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center">
        <Button class="pointer-events-auto" href="#{sections[0].slug}">
          View {data.scoreboard.sector.label} charts
          <LinkArrow />
        </Button>
      </div>
    {/if}
  </svelte:fragment>

  <svelte:fragment slot="sidebar">
    <SectionIndex {sections} {contentRef} />
    <div class="mt-8 flex flex-col items-start gap-5">
      <CopyLink />
      <Button href="/{PATH_DOCUMENTATION}" variant="secondary" class="w-full justify-between text-left">
        Learn more about the methodology
        <LinkArrow />
      </Button>
    </div>
  </svelte:fragment>

  <div bind:this={contentRef}>
    {#each charts as chart (chart.definition.chartId)}
      <ChartPanel {preview} {...chart} selection={data.selection} sector={data.scoreboard.sector.uid} comparing={Boolean(compareBy)} />
    {/each}
  </div>
</ScoreboardLayout>
