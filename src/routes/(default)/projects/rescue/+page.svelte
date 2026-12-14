<script>
  import ProjectHero from '../components/ProjectHero.svelte';
  import ProjectLearnAbout from '../components/ProjectLearnAbout.svelte';
  import ProjectScenarios from '../components/ProjectScenarios.svelte';
  import ProjectPartners from '../components/ProjectPartners.svelte';
  import SectionCaseStudies from '../../landing-page/sections/SectionCaseStudies.svelte';
  import { RESCUE_PROJECT } from '../project-data.js';
  import { resolvePartnersSection } from '$lib/content/landing-partners.js';

  export let data = undefined;

  $: partnersSection = resolvePartnersSection(data?.partnersSection, RESCUE_PROJECT.partnersSection);
</script>

<ProjectHero {...RESCUE_PROJECT.hero} />
<ProjectLearnAbout {...RESCUE_PROJECT.learnAbout} />

<div class="mx-auto max-w-[1224px] px-6 lg:px-0">
  <div class="border-x border-dashed border-contour-weakest">
    <ProjectScenarios {...RESCUE_PROJECT.scenarios} />
  </div>
</div>

<div class="border-y border-contour-weakest bg-grass-25 py-24">
  <div class="mx-auto max-w-[1224px] px-6 lg:px-0">
    <SectionCaseStudies
      caseStudies={RESCUE_PROJECT.caseStudiesSection.cards}
      heading={RESCUE_PROJECT.caseStudiesSection.heading}
      description={RESCUE_PROJECT.caseStudiesSection.description}
      viewAllLabel={RESCUE_PROJECT.caseStudiesSection.viewAllLabel}
    />
  </div>
</div>

<ProjectPartners {...partnersSection} />
