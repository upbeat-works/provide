<script>
  import { onMount } from 'svelte';
  import ProjectHero from '../components/ProjectHero.svelte';
  import ProjectLearnAbout from '../components/ProjectLearnAbout.svelte';
  import ProjectScenarios from '../components/ProjectScenarios.svelte';
  import ProjectPartners from '../components/ProjectPartners.svelte';
  import SectionExplore from '../../landing-page/sections/SectionExplore.svelte';
  import SectionAnalysis from '../../landing-page/sections/SectionAnalysis.svelte';
  import SectionCaseStudies from '../../landing-page/sections/SectionCaseStudies.svelte';
  import { applyProjectPageFeatureFlags } from '$lib/content/project-page-flags.js';
  import { catalogFlow } from '$stores/catalog-flow.js';
  import { RUNTIME_GEOGRAPHIES } from '$stores/meta.js';
  import { RUNTIME_CATALOG_SELECTION } from '$stores/state.js';

  export let data;

  $: showEuScoreboard = data?.featureFlags?.euScoreboard === true;
  $: projectPage = applyProjectPageFeatureFlags(data?.projectPage, { euScoreboard: showEuScoreboard });

  $: cmsCaseStudies = projectPage?.caseStudies?.useCmsCaseStudies
    ? (data?.caseStudies ?? []).map((study) => {
        const geography = $RUNTIME_GEOGRAPHIES.geographies.find((entry) => entry.geoId === study.city.uid || entry.id === study.city.uid);
        if (!geography) return { ...study, preserveTitleCase: true };
        return { ...study, city: { ...study.city, label: geography.label }, preserveTitleCase: true };
      })
    : [];

  $: resolvedCaseStudies = cmsCaseStudies.length ? cmsCaseStudies : projectPage?.caseStudies?.cards ?? [];
  $: hasMiddleBand = Boolean(projectPage?.scenarios || projectPage?.explorer || projectPage?.tools);
  $: hasCaseStudiesBand = Boolean(projectPage?.caseStudies && resolvedCaseStudies.length);

  onMount(() => {
    if (!projectPage?.explorer) return;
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

{#if projectPage?.hero}
  <ProjectHero {...projectPage.hero} />
{/if}

{#if projectPage?.learnAbout}
  <ProjectLearnAbout {...projectPage.learnAbout} />
{/if}

{#if hasMiddleBand}
  <div class="mx-auto max-w-[1224px] px-6 lg:px-0">
    <div class="border-x border-dashed border-contour-weakest">
      {#if projectPage.scenarios}
        <ProjectScenarios {...projectPage.scenarios} />
      {/if}
      {#if projectPage.explorer}
        <SectionExplore borderTop={false} heading={projectPage.explorer.heading} subheading={projectPage.explorer.subheading} />
      {/if}
      {#if projectPage.tools}
        <SectionAnalysis customCards={projectPage.tools.cards} customHeading={projectPage.tools.heading} headingClass="text-theme-500" />
      {/if}
    </div>
  </div>
{/if}

{#if hasCaseStudiesBand}
  <div class="border-y border-contour-weakest bg-grass-25 py-24">
    <div class="mx-auto max-w-[1224px] px-6 lg:px-0">
      <SectionCaseStudies
        caseStudies={resolvedCaseStudies}
        heading={projectPage.caseStudies.heading}
        description={projectPage.caseStudies.description}
        viewAllLabel={projectPage.caseStudies.viewAllLabel}
      />
    </div>
  </div>
{/if}

{#if projectPage?.partners?.partners?.length}
  <ProjectPartners {...projectPage.partners} />
{/if}
