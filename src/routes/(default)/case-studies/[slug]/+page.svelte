<script>
  import ContentUnavailable from '$lib/components/ui/ContentUnavailable.svelte';
  import ContentPageLayout from '$lib/components/layouts/ContentPageLayout.svelte';
  import SectionContent from '$src/lib/components/layouts/SectionContent.svelte';
  import Outro from '../sections/Outro.svelte';
  import AvoidingImpacts from './sections/AvoidingImpacts.svelte';
  import FutureImpacts from './sections/FutureImpacts.svelte';
  import ImageSlider from './sections/ImageSlider.svelte';
  import LiveChart from './sections/LiveChart.svelte';
  import SidebarMetadata from './sections/SidebarMetadata.svelte';
  import CaseStudyCard from '../../landing-page/components/CaseStudiesCarousel/CaseStudyCard.svelte';
  import { PATH_ADAPTATION } from '$src/config.js';
  import { getStrapiImageAtSize } from '$lib/utils/utils';
  import Arrow from '$lib/components/icons/Arrow.svelte';
  import LinkArrow from '$lib/components/icons/LinkArrow.svelte';
  import CopyLink from '$lib/components/ui/CopyLink.svelte';

  export let data;

  $: caseStudy = data.caseStudy;
  $: backgroundImage = caseStudy?.coverImage ? getStrapiImageAtSize(caseStudy.coverImage) : undefined;

  $: relatedCaseStudies = caseStudy?.project ? data.caseStudies.filter((s) => s.project?.id === caseStudy.project.id && s.city?.uid !== caseStudy.city.uid).slice(0, 3) : [];

  $: publicationLabel = caseStudy?.publicationDate ? new Date(caseStudy.publicationDate).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : null;

  const components = {
    'image-slider': { component: ImageSlider },
    'avoiding-impacts': { component: AvoidingImpacts, omitBorder: true },
    'future-impacts': { component: FutureImpacts },
    'live-chart': { component: LiveChart },
    section: { component: SectionContent },
    unavailable: { component: SectionContent },
  };

  $: sections = (caseStudy?.mainContent ?? []).map((section) => {
    return { ...components[section.type], title: section.title, props: { ...section, content: section.text, unavailable: section.type === 'unavailable' } };
  });
</script>

{#if caseStudy}
  <ContentPageLayout {sections} {backgroundImage} label="Case study" title={caseStudy.title || caseStudy.city.label} intro={caseStudy.abstract}>
    <!-- Sidebar extra content -->
    <svelte:fragment slot="sidebar-extra">
      <div class="mt-2 pt-6 mr-12 border-t border-contour-weakest">
        <CopyLink />
      </div>
      <SidebarMetadata city={caseStudy.city} geography={caseStudy.geography} topics={caseStudy.topics} scenarios={caseStudy.scenarios} project={caseStudy.project} />
    </svelte:fragment>

    <!-- Content header slot (back link + publication date) -->
    <svelte:fragment slot="content-header">
      <div class="flex items-center justify-between pt-2 text-sm">
        <a href="/{PATH_ADAPTATION}" class="flex items-center gap-1.5 text-theme-base hover:text-theme-700 transition-colors font-medium">
          <span class="scale-x-[-1] inline-flex"><Arrow /></span>
          Back to Case Studies
        </a>
        {#if publicationLabel}
          <span class="font-bold text-text-weaker">Published on {publicationLabel}</span>
        {/if}
      </div>
    </svelte:fragment>

    <!-- Contributors block (rendered after the main content) -->
    {#if caseStudy.authors}
      <section class="html-content mt-16 pt-10 flex items-baseline gap-4 border-t border-contour-weakest">
        <h4>Contributors</h4>
        <p class="text-text-weaker">{caseStudy.authors}</p>
      </section>
    {/if}

    <!-- Shared outro / call-to-action (case-study-outro single-type) -->
    {#if data.caseStudyOutro?.unavailable}
      <ContentUnavailable />
    {:else if data.caseStudyOutro?.title}
      <Outro {...data.caseStudyOutro} />
    {/if}
  </ContentPageLayout>

  {#if relatedCaseStudies.length}
    <div class="bg-grass-25 border-t border-contour-weakest py-16">
      <div class="max-w-7xl mx-auto px-6">
        <div class="flex items-center justify-between mb-8">
          <h2 class="text-3xl font-normal text-theme-stronger">More case studies from {caseStudy.project.Title}</h2>
          <a href="/{PATH_ADAPTATION}" class="flex items-center gap-1.5 text-theme-base font-bold hover:underline whitespace-nowrap">
            View all
            <LinkArrow />
          </a>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {#each relatedCaseStudies as study}
            <CaseStudyCard {study} />
          {/each}
        </div>
      </div>
    </div>
  {/if}
{:else}
  <ContentPageLayout sections={[]} label="Case study" title="Case study" unavailable={data.contentUnavailable} />
{/if}
