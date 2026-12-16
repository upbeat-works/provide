<script>
  import { onDestroy } from 'svelte';
  import { browser } from '$app/environment';
  import ScoreboardLayout from '$lib/components/layouts/ScoreboardLayout.svelte';
  import ScoreboardSection from '$lib/components/layouts/ScoreboardSection.svelte';
  import ScoreboardMap from './components/ScoreboardMap.svelte';
  import RankingPanel from './components/RankingPanel.svelte';
  import ScoreboardFilters from './components/ScoreboardFilters.svelte';
  import SectionIndex from './components/SectionIndex.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import CopyLink from '$lib/components/ui/CopyLink.svelte';
  import LinkArrow from '$lib/components/icons/LinkArrow.svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { PATH_DOCUMENTATION, PATH_EU_SCOREBOARD, PATH_IMPACT } from '$config';
  import { rankCountryValues, rankingClasses } from './components/choropleth.js';
  import { rankingResourceKey, startResource } from './components/resource.js';
  import { chartsForRegion } from '../../../../../api/scoreboard/choices.js';
  import { resolveScoreboardChoices, SCOREBOARD_COUNTRIES } from './controller.js';

  export let data;

  const europeBounds = [-24, 34, 42, 68];
  const sections = [
    { slug: 'what-the-scoreboard-shows', title: 'What the scoreboard shows' },
    { slug: 'how-the-score-is-built', title: 'How the score is built' },
    { slug: 'scenarios-explained', title: 'Scenarios explained' },
    { slug: 'indicators', title: 'More data available' },
  ];
  const scenarios = [
    {
      tag: 'Reference',
      tagClass: 'bg-grass-100 text-grass-800',
      title: '2020 climate policies',
      description: 'Where the climate policies in force in 2020 lead if nothing further changes. The comparison case for every other pathway.',
    },
    {
      tag: 'Low',
      tagClass: 'bg-sky-200 text-sky-800',
      title: 'SSP1-2.6',
      description: 'Strong, early mitigation. Emissions fall quickly from the 2020s and warming is held close to the Paris range.',
    },
    {
      tag: 'Mid',
      tagClass: 'bg-orange-200 text-orange-800',
      title: 'SSP2-4.5',
      description: 'Middle of the road. Emissions peak around mid-century, then decline slowly. Current trends extended.',
    },
    {
      tag: 'High',
      tagClass: 'bg-[#F7DAD9] text-[#C91C1C]',
      title: 'SSP5-8.5',
      description: 'Fossil-fuelled development. The highest pathway, used as an upper bound rather than a likely future.',
    },
  ];
  const countriesByIso3 = new Map(SCOREBOARD_COUNTRIES.map((country) => [country.iso3, country]));
  const loading = () => ({ status: 'loading', values: [], metadata: null });
  const failed = () => ({ status: 'error', values: [], metadata: null, error: 'Ranking data could not be loaded.' });
  const unavailable = () => ({ status: 'unavailable', values: [], metadata: null });

  let contentRef;
  let own = { key: undefined, input: undefined, request: undefined, ranking: loading() };

  onDestroy(() => {
    own.request?.lease?.release();
    own = { ...own, request: undefined };
  });

  $: hazard = data.scoreboard.sector.label;
  $: sector = data.scoreboard.sector.uid;
  $: rankingDefinition = data.scoreboard.map?.ranking;
  $: rankingKey = rankingDefinition ? rankingResourceKey(sector, data.selection) : undefined;
  $: syncRanking(rankingKey, data.ranking, rankingDefinition, sector, data.selection);

  $: ranking = own.ranking;
  $: classes = rankingClasses(rankingDefinition?.bins ?? ranking.definition?.bins);
  $: unit = ranking.metadata?.unit || ranking.definition?.unit || rankingDefinition?.unit || undefined;
  $: rankedCountries = ranking.status === 'ready' ? rankCountryValues(ranking.values, SCOREBOARD_COUNTRIES) : [];
  $: mapValues = rankedCountries;
  $: rankingEntries = rankedCountries.map((entry) => ({ ...entry, href: countryHref(data, entry.label) }));

  $: chartDefinitions = chartsForRegion(data.scoreboard.charts, data.selection?.region?.uid);
  $: indicators = data.scoreboard.map.indicators.map(({ name }) => name);
  $: indicatorsHref = `/${PATH_IMPACT}/${PATH_EU_SCOREBOARD}/indicators${$page.url.search}`;

  function sameRankingQuery(a, b) {
    if (!a || !b) return a === b;
    return a.variable === b.variable && (a.unit ?? '') === (b.unit ?? '') && (a.model ?? '') === (b.model ?? '');
  }

  function matchesRankingDefinition(result, definition) {
    if (!result || !definition || result.status === 'error') return true;
    if (result.status === 'unavailable') return false;
    if (!result.definition) return true;
    return sameRankingQuery(result.definition, definition);
  }

  function syncRanking(key, input, definition, nextSector, selected) {
    if (!definition) {
      own.request?.lease?.release();
      own = { key: undefined, input, definition: undefined, request: undefined, ranking: unavailable() };
      return;
    }
    if (own.key === key && own.input === input && sameRankingQuery(own.definition, definition)) return;
    if (input && input.status !== 'loading') {
      observeRanking(key, input, input, { definition });
      return;
    }
    if (browser) {
      observeRanking(key, input, startResource('ranking', nextSector, selected, fetch, { onError: failed }), {
        definition,
        sector: nextSector,
        selected,
      });
      return;
    }
    own.request?.lease?.release();
    own = { key, input, definition, request: undefined, ranking: loading() };
  }

  function observeRanking(key, input, request, context = {}) {
    const previous = own.request;
    const lease = request?.lease;
    const entry = { key, input, definition: context.definition, request, ranking: loading() };
    own = entry;
    if (previous !== request) previous?.lease?.release();
    if (typeof request?.then !== 'function') {
      own = { ...entry, ranking: request ?? loading() };
      return;
    }
    let retried = Boolean(context.retried);
    function publish(result) {
      if (own.request !== request || own.key !== key) return;
      if (!retried && context.definition && !matchesRankingDefinition(result, context.definition)) {
        retried = true;
        observeRanking(key, input, startResource('ranking', context.sector, context.selected, fetch, { retry: true, onError: failed }), {
          ...context,
          retried: true,
        });
        return;
      }
      own = { ...own, ranking: result };
    }
    if (!context.retried && lease?.success !== undefined) publish(lease.success);
    lease?.subscribe(publish);
    request.then(publish, () => publish(failed()));
  }

  function retryRanking() {
    if (!rankingDefinition || !browser) return;
    observeRanking(rankingKey, own.input, startResource('ranking', sector, data.selection, fetch, { retry: true, onError: failed }), {
      definition: rankingDefinition,
      sector,
      selected: data.selection,
      retried: true,
    });
  }

  function selectionParams(currentData, region) {
    const params = new URLSearchParams({ sector: currentData.scoreboard.sector.uid });
    const defaultIndicator = resolveScoreboardChoices(currentData.scoreboard).indicator;
    for (const key of ['indicator', 'scenario', 'region', 'year']) {
      let value = currentData.selection?.[key]?.uid;
      if (key === 'indicator') value = defaultIndicator;
      if (key === 'region' && region) value = region;
      if (value !== undefined && value !== null) params.set(key, value);
    }
    return params;
  }

  const countryHref = (currentData, label) => `/${PATH_IMPACT}/${PATH_EU_SCOREBOARD}/indicators?${selectionParams(currentData, label)}`;

  function selectCountry(uid) {
    const country = countriesByIso3.get(uid);
    if (country) void goto(countryHref(data, country.name));
  }
</script>

<ScoreboardLayout>
  <svelte:fragment slot="filters">
    <ScoreboardFilters {data} filters={['region', 'sector', 'scenario', 'year']} />
  </svelte:fragment>

  <svelte:fragment slot="visual">
    <ScoreboardMap bounds={europeBounds} height="h-[560px]" values={mapValues} {classes} selectable={true} on:select={({ detail }) => selectCountry(detail.uid)} />
    <div class="pointer-events-none absolute inset-0 mx-auto max-w-7xl px-6">
      <div class="pointer-events-auto absolute bottom-6 left-6">
        <RankingPanel
          {hazard}
          {unit}
          {classes}
          entries={rankingEntries}
          status={ranking.status}
          error={ranking.error}
          on:retry={retryRanking}
        />
      </div>
    </div>
    <!-- A full-width strip laid over the map to centre one button. Without
         `pointer-events-none` the empty rest of it sits on top of the ranking
         card and swallows clicks meant for the controls at the card's foot. -->
    <div class="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center">
      <Button class="pointer-events-auto" href={`#${sections[0].slug}`}>
        How to read this scoreboard
        <span class="inline-flex rotate-90"><LinkArrow /></span>
      </Button>
    </div>
  </svelte:fragment>

  <svelte:fragment slot="sidebar">
    <SectionIndex {sections} {contentRef} />
    <div class="mt-8 flex flex-col items-start gap-5">
      <CopyLink />
      <Button href={`/${PATH_DOCUMENTATION}`} variant="secondary" class="w-full justify-between text-left">
        Learn more about the methodology
        <LinkArrow />
      </Button>
    </div>
  </svelte:fragment>

  <div bind:this={contentRef}>
    <ScoreboardSection
      eyebrow="Scoreboard"
      slug="what-the-scoreboard-shows"
      title="What the scoreboard shows"
      description="A single, comparable picture of climate risk across Europe. Countries are ranked for the hazard, scenario and year you select, so the view answers one question: where is risk highest?"
    />

    <ScoreboardSection
      eyebrow="Method"
      slug="how-the-score-is-built"
      title="How the score is built"
      description="Each country receives a composite score from 0 to 100 for the selected hazard. The score combines that hazard's underlying indicators into one number so countries can be placed on the same scale."
    >
      <div class="max-w-3xl rounded bg-theme-50 px-5 py-4">
        <p class="text-sm font-semibold text-theme-stronger">Scores and indicator values are different scales</p>
        <p class="mt-1 text-sm text-text-weaker">The 0–100 score only exists here. Under Explore indicators you see raw values in each indicator's own unit. The two are not directly comparable.</p>
      </div>
    </ScoreboardSection>

    <ScoreboardSection
      eyebrow="Pathways"
      slug="scenarios-explained"
      title="Scenarios explained"
      description="Every view is tied to one scenario. Switching scenario changes the assumptions about future emissions, not the way the score is calculated."
    >
      <div class="grid max-w-3xl gap-4 sm:grid-cols-2">
        {#each scenarios as { tag, tagClass, title, description }}
          <div class="flex flex-col gap-2 rounded border border-contour-weakest p-5">
            <span class="self-start rounded-sm px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide {tagClass}">{tag}</span>
            <h3 class="text-lg leading-tight text-theme-stronger">{title}</h3>
            <p class="text-sm leading-relaxed text-text-weaker">{description}</p>
          </div>
        {/each}
      </div>
    </ScoreboardSection>

    <ScoreboardSection
      eyebrow="Indicators"
      slug="indicators"
      title={`${hazard} indicators for Europe and individual countries`}
      description="The scoreboard compares countries on one score. To see the indicators behind that score, and how each one changes over time, switch to Explore indicators and choose a country."
      divider={false}
    >
      <ul class="flex max-w-3xl flex-wrap gap-2">
        {#each indicators as indicator}
          <li class="flex items-center gap-2 rounded-full bg-surface-weaker px-3 py-1.5 text-sm text-text-weaker">
            <span class="h-1.5 w-1.5 rounded-full bg-contour-weaker" />
            {indicator}
          </li>
        {/each}
      </ul>

      {#if chartDefinitions.length}
        <ul class="mt-6 flex max-w-3xl flex-col gap-3">
          {#each chartDefinitions as definition (definition.chartId)}
            <li>
              <a class="font-semibold text-theme-base" href={`${indicatorsHref}#${definition.chartId}`}>{definition.title}</a>
            </li>
          {/each}
        </ul>
      {/if}

      <div class="mt-4 flex flex-wrap items-center gap-4">
        <Button href={indicatorsHref}>Explore {hazard} indicators <LinkArrow /></Button>
        <p class="text-sm text-text-weaker">or select any country in the ranking to open it directly</p>
      </div>
    </ScoreboardSection>
  </div>
</ScoreboardLayout>
