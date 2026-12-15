<script>
  import { onMount } from 'svelte';
  import ContentUnavailable from '$lib/components/ui/ContentUnavailable.svelte';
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

  let mounted = false;
  let catalogRunning = false;
  let catalogRunToken = 0;

  $: showEuScoreboard = data?.featureFlags?.euScoreboard === true;
  $: projectPage = applyProjectPageFeatureFlags(data?.projectPage, { euScoreboard: showEuScoreboard });
  $: hasExplorer = Boolean(projectPage?.explorer);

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

  $: if (mounted) {
    if (hasExplorer) void startCatalog();
    else stopCatalog();
  }

  onMount(() => {
    mounted = true;
    return () => {
      mounted = false;
      stopCatalog();
    };
  });

  async function startCatalog() {
    if (catalogRunning) return;
    catalogRunning = true;
    const token = ++catalogRunToken;
    try {
      await catalogFlow.start();
      if (token !== catalogRunToken) return;
      if (!mounted || !hasExplorer) {
        stopCatalog();
        return;
      }
      const indicator = $RUNTIME_CATALOG_SELECTION.indicator;
      if (indicator) await catalogFlow.chooseIndicator(indicator);
    } catch {
      if (token === catalogRunToken) {
        catalogRunning = false;
      }
    }
  }

  function stopCatalog() {
    catalogRunToken += 1;
    if (!catalogRunning) return;
    catalogRunning = false;
    catalogFlow.stop();
  }
</script>

{#if data?.contentUnavailable}
  <section class="border-b border-contour-weakest bg-grass-25 py-16">
    <div class="mx-auto max-w-[1224px] px-6 lg:px-0">
      <h1 class="mb-2 text-3xl font-normal text-theme-800 md:text-4xl">Project page temporarily unavailable</h1>
      <ContentUnavailable />
    </div>
  </section>
{:else if projectPage}
  {#key projectPage.slug}
    {#if projectPage.hero}
      <ProjectHero {...projectPage.hero} />
    {:else if projectPage.title}
      <header class={`relative overflow-hidden ${projectPage.theme?.heroBg ?? 'bg-sky-700'}`}>
        <div class="mx-auto max-w-[1400px] px-6 py-12 md:py-16 lg:px-[192px]">
          <h1 class="text-3xl font-normal leading-[1.15] text-white md:text-4xl lg:text-[52px] lg:leading-[1.2]">
            {projectPage.title}
          </h1>
        </div>
      </header>
    {/if}

    {#if projectPage.learnAbout}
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

    {#if projectPage.partners?.partners?.length}
      <ProjectPartners {...projectPage.partners} />
    {/if}
  {/key}
{/if}
