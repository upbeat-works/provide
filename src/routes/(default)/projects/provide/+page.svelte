<script>
  import { onMount } from 'svelte';
  import ProjectHero from '../components/ProjectHero.svelte';
  import ProjectLearnAbout from '../components/ProjectLearnAbout.svelte';
  import ProjectScenarios from '../components/ProjectScenarios.svelte';
  import ProjectPartners from '../components/ProjectPartners.svelte';
  import SectionExplore from '../../landing-page/sections/SectionExplore.svelte';
  import SectionAnalysis from '../../landing-page/sections/SectionAnalysis.svelte';
  import SectionCaseStudies from '../../landing-page/sections/SectionCaseStudies.svelte';
  import { PROVIDE_PROJECT } from '../project-data.js';
  import { resolvePartnersSection } from '$lib/content/landing-partners.js';
  import { PATH_IMPACT, PATH_AVOID } from '$config';
  import { catalogFlow } from '$stores/catalog-flow.js';
  import { RUNTIME_GEOGRAPHIES } from '$stores/meta.js';
  import { RUNTIME_CATALOG_SELECTION } from '$stores/state.js';

  export let data;

  const avoidCard = {
    path: `/${PATH_IMPACT}/${PATH_AVOID}`,
    image: '/img/emission-scenarios.png',
    imageAlt: 'Chart showing compatible scenarios and impact levels',
    logo: '/img/provide-logo.png',
    logoAlt: 'PROVIDE',
    description: 'Avoiding future impacts explores which scenarios minimise the risk from certain impacts in cities and their rural surroundings.',
    project: 'Provide',
    geography: 'Cities',
    dataSource: 'CMIP6',
  };

  $: cmsCaseStudies = (data.caseStudies ?? []).map((study) => {
    const geography = $RUNTIME_GEOGRAPHIES.geographies.find((entry) => entry.geoId === study.city.uid || entry.id === study.city.uid);
    if (!geography) return { ...study, preserveTitleCase: true };
    return { ...study, city: { ...study.city, label: geography.label }, preserveTitleCase: true };
  });

  $: caseStudies = cmsCaseStudies.length ? cmsCaseStudies : PROVIDE_PROJECT.caseStudiesSection.fallbackCards;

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
  $: partnersSection = resolvePartnersSection(data?.partnersSection, PROVIDE_PROJECT.partnersSection);
</script>

<ProjectHero {...PROVIDE_PROJECT.hero} />
<ProjectLearnAbout {...PROVIDE_PROJECT.learnAbout} />

<div class="mx-auto max-w-[1224px] px-6 lg:px-0">
  <div class="border-x border-dashed border-contour-weakest">
    <ProjectScenarios {...PROVIDE_PROJECT.scenarios} />
    <SectionExplore borderTop={false} heading={PROVIDE_PROJECT.exploreHeading} />
    <SectionAnalysis customCards={[avoidCard]} customHeading="Explore the tools developed under PROVIDE" headingClass="text-theme-500" />
  </div>
</div>

<div class="border-y border-contour-weakest bg-grass-25 py-24">
  <div class="mx-auto max-w-[1224px] px-6 lg:px-0">
    <SectionCaseStudies
      {caseStudies}
      heading={PROVIDE_PROJECT.caseStudiesSection.heading}
      description={PROVIDE_PROJECT.caseStudiesSection.description}
      viewAllLabel={PROVIDE_PROJECT.caseStudiesSection.viewAllLabel}
    />
  </div>
</div>

<ProjectPartners {...partnersSection} />
