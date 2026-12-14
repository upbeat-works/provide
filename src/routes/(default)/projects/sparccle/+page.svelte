<script>
  import { onMount } from 'svelte';
  import ProjectHero from '../components/ProjectHero.svelte';
  import ProjectLearnAbout from '../components/ProjectLearnAbout.svelte';
  import ProjectScenarios from '../components/ProjectScenarios.svelte';
  import ProjectPartners from '../components/ProjectPartners.svelte';
  import SectionExplore from '../../landing-page/sections/SectionExplore.svelte';
  import SectionAnalysis from '../../landing-page/sections/SectionAnalysis.svelte';
  import SectionCaseStudies from '../../landing-page/sections/SectionCaseStudies.svelte';
  import { SPARCCLE_PROJECT } from '../project-data.js';
  import { resolvePartnersSection } from '$lib/content/landing-partners.js';
  import { PATH_EU_SCOREBOARD, PATH_IMPACT } from '$config';
  import { catalogFlow } from '$stores/catalog-flow.js';
  import { RUNTIME_CATALOG_SELECTION } from '$stores/state.js';

  export let data = undefined;
  $: partnersSection = resolvePartnersSection(data?.partnersSection, SPARCCLE_PROJECT.partnersSection);

  // Kept in a dedicated array + conditional block so PR #127's
  // `isEuScoreboardEnabled()` gate can wrap `analysisCards` without touching layout.
  const scoreboardCard = {
    path: `/${PATH_IMPACT}/${PATH_EU_SCOREBOARD}`,
    image: '/img/projects/sparccle-scoreboard-map.jpg',
    imageAlt: 'European climate risk map from the EU Scoreboard',
    imageFit: 'cover',
    logo: '/img/projects/sparccle-logo.svg',
    logoAlt: 'SPARCCLE',
    description: 'The EU Scoreboard compares climate risk across European countries, developed by SPARCCLE with Radical Insight.',
    project: 'SPARCCLE',
    geography: 'EU',
    dataSource: 'Radical Insight',
  };

  $: analysisCards = [scoreboardCard];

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

<ProjectHero {...SPARCCLE_PROJECT.hero} />
<ProjectLearnAbout {...SPARCCLE_PROJECT.learnAbout} />

<div class="mx-auto max-w-[1224px] px-6 lg:px-0">
  <div class="border-x border-dashed border-contour-weakest">
    <ProjectScenarios {...SPARCCLE_PROJECT.scenarios} />
    <SectionExplore borderTop={false} heading={SPARCCLE_PROJECT.exploreHeading} />
    {#if analysisCards.length}
      <SectionAnalysis customCards={analysisCards} customHeading="Go deeper with the EU Scoreboard" headingClass="text-theme-500" />
    {/if}
  </div>
</div>

<div class="border-y border-contour-weakest bg-grass-25 py-24">
  <div class="mx-auto max-w-[1224px] px-6 lg:px-0">
    <SectionCaseStudies
      caseStudies={SPARCCLE_PROJECT.caseStudiesSection.cards}
      heading={SPARCCLE_PROJECT.caseStudiesSection.heading}
      description={SPARCCLE_PROJECT.caseStudiesSection.description}
      viewAllLabel={SPARCCLE_PROJECT.caseStudiesSection.viewAllLabel}
    />
  </div>
</div>

<ProjectPartners {...partnersSection} />
