<script>
  import { PATH_ADAPTATION } from '$config';
  import CaseStudiesCarousel from '../components/CaseStudiesCarousel/CaseStudiesCarousel.svelte';

  export let caseStudies = [];
  export let heading = 'Case studies';
  export let description = 'Grab report-ready visuals and data, and learn from case studies that show how insights are used in practice.';
  export let viewAllLabel = 'View all';
</script>

{#if caseStudies.length}
  <section>
    <div class="flex flex-col md:flex-row md:items-start md:justify-between gap-4 mb-8">
      <h2 class="text-heading-lg text-theme-800 font-normal">{heading}</h2>
      <div class="flex flex-col md:flex-row md:items-center gap-2 md:gap-4 md:text-left">
        <p class="text-theme-800 text-base font-normal leading-normal max-w-md">
          {description}
          <a
            href="/{PATH_ADAPTATION}"
            class="text-theme-base font-bold hover:underline whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-base"
          >
            {viewAllLabel}
          </a>
        </p>
      </div>
    </div>

    <CaseStudiesCarousel {caseStudies} />
  </section>
{/if}
