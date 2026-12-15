<script>
  import SectionHero from './landing-page/sections/SectionHero.svelte';
  import SectionExplore from './landing-page/sections/SectionExplore.svelte';
  import SectionAnalysis from './landing-page/sections/SectionAnalysis.svelte';
  import SectionCaseStudies from './landing-page/sections/SectionCaseStudies.svelte';
  import SectionProject from './landing-page/sections/SectionProject.svelte';
  import { onMount } from 'svelte';
  import { catalogFlow } from '$stores/catalog-flow.js';
  import { RUNTIME_GEOGRAPHIES } from '$stores/meta.js';
  import { RUNTIME_CATALOG_SELECTION } from '$stores/state.js';
  import { filterScoreboardAnalysisCards } from '$lib/content/feature-flags.js';

  export let data;
  $: ({ projectSection } = data);
  $: showEuScoreboard = data?.featureFlags?.euScoreboard === true;
  $: analysisCards = filterScoreboardAnalysisCards(data.analysisCards, showEuScoreboard);
  $: caseStudies = data.caseStudies.map((study) => {
    const geography = $RUNTIME_GEOGRAPHIES.geographies.find((entry) => entry.geoId === study.city.uid || entry.id === study.city.uid);
    if (!geography) return study;
    return { ...study, city: { ...study.city, label: geography.label } };
  });

  onMount(() => {
    let active = true;
    void initializeCatalog(() => active);
    return () => {
      active = false;
      catalogFlow.stop();
    };
  });

  async function initializeCatalog(isActive) {
    await catalogFlow.start();
    if (!isActive()) return;
    const indicator = $RUNTIME_CATALOG_SELECTION.indicator;
    if (indicator) await catalogFlow.chooseIndicator(indicator);
  }
</script>

<SectionHero />
<div class="mx-auto max-w-7xl lg:px-6">
  <div class="border-x border-dashed border-contour-weakest">
    <SectionExplore />
    {#if analysisCards.length > 0}
      <SectionAnalysis customCards={analysisCards} />
    {/if}
  </div>
</div>
{#if caseStudies.length || projectSection}
  <div class="bg-gold-50 border-t border-contour-weakest py-24">
    <div class="mx-auto max-w-7xl px-6">
      {#if caseStudies.length}
        <SectionCaseStudies {caseStudies} />
      {/if}
      <SectionProject content={projectSection} />
    </div>
  </div>
{/if}
