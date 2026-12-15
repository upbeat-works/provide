<script>
  import { onMount } from 'svelte';
  import AnalysisTools from '$lib/components/icons/AnalysisTools.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import LinkArrow from '$lib/components/icons/LinkArrow.svelte';
  import { externalLinkAttrs } from '$lib/content/safe-url.js';

  export let customCards = null;
  export let customHeading = null;
  export let headingClass = '';

  $: cards = customCards ?? [];

  let scrollContainer;
  let currentIndex = 0;

  $: canGoPrev = currentIndex > 0;
  $: canGoNext = currentIndex < cards.length - 1;
  $: showNav = cards.length > 1;

  function scrollToCard(index) {
    if (!scrollContainer || !cards.length) return;
    const cardWidth = scrollContainer.scrollWidth / cards.length;
    if (!cardWidth) return;
    scrollContainer.scrollTo({ left: index * cardWidth, behavior: 'smooth' });
  }

  function handleScroll() {
    if (!scrollContainer || !cards.length) return;
    const cardWidth = scrollContainer.scrollWidth / cards.length;
    if (!cardWidth) return;
    currentIndex = Math.round(scrollContainer.scrollLeft / cardWidth);
  }

  function handlePrev() {
    if (canGoPrev) scrollToCard(currentIndex - 1);
  }

  function handleNext() {
    if (canGoNext) scrollToCard(currentIndex + 1);
  }

  const AUTOPLAY_INTERVAL = 10000;
  let autoplayTimer;
  let isPaused = false;

  function advance() {
    if (!cards.length) return;
    const next = currentIndex >= cards.length - 1 ? 0 : currentIndex + 1;
    scrollToCard(next);
  }

  function startAutoplay() {
    stopAutoplay();
    if (cards.length <= 1) return;
    autoplayTimer = setInterval(() => {
      if (!isPaused) advance();
    }, AUTOPLAY_INTERVAL);
  }

  function stopAutoplay() {
    if (autoplayTimer) {
      clearInterval(autoplayTimer);
      autoplayTimer = undefined;
    }
  }

  function pauseAutoplay() {
    isPaused = true;
  }

  function resumeAutoplay() {
    isPaused = false;
  }

  onMount(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReducedMotion) startAutoplay();
    return stopAutoplay;
  });
</script>

<section class="max-w-7xl mx-auto">
  <div class="pl-6 py-12 grid md:grid-cols-[1fr_1px_2fr] gap-x-24 md:gap-x-12 items-start">
    <!-- Left: heading + nav -->
    <div class="flex flex-col gap-8">
      <div class="w-14 h-14">
        <AnalysisTools class="w-full h-full" />
      </div>
      <h2 class={`text-2xl md:text-3xl leading-snug ${headingClass || 'text-theme-800'}`}>
        {#if customHeading}
          {customHeading}
        {:else}
          <span class="text-theme-base">Go deeper</span> with our tools for advanced analysis
        {/if}
      </h2>
      {#if showNav}
        <div class="flex gap-2" on:pointerenter={pauseAutoplay} on:pointerleave={resumeAutoplay} on:focusin={pauseAutoplay} on:focusout={resumeAutoplay}>
          <Button variant="secondary" on:click={handlePrev} disabled={!canGoPrev} class="w-8 h-8 p-0 justify-center" aria-label="Previous card">
            <span class="rotate-180"><LinkArrow /></span>
          </Button>
          <Button variant="secondary" on:click={handleNext} disabled={!canGoNext} class="w-8 h-8 p-0 justify-center" aria-label="Next card">
            <span><LinkArrow /></span>
          </Button>
        </div>
      {/if}
    </div>

    <!-- Vertical separator -->
    <div class="hidden md:block border-l border-dashed border-contour-weakest self-stretch"></div>

    <!-- Right: carousel -->
    <div class="py-2 md:py-4 min-w-0 -ml-4 md:pl-0" role="group" on:pointerenter={pauseAutoplay} on:pointerleave={resumeAutoplay} on:focusin={pauseAutoplay} on:focusout={resumeAutoplay}>
      <div bind:this={scrollContainer} on:scroll={handleScroll} class="flex gap-6 overflow-x-auto scrollbar-hide" style="scroll-snap-type: x mandatory; -webkit-overflow-scrolling: touch;">
        {#each cards as card}
          <a
            href={card.path}
            {...externalLinkAttrs(card.path)}
            class="flex-shrink-0 {cards.length === 1
              ? 'w-full max-w-[600px]'
              : 'w-[85%] lg:w-[600px]'} bg-white hover:bg-surface-weaker focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-base transition-colors group"
            style="scroll-snap-align: start;"
          >
            <div class="p-4">
              {#if card.image || card.logo}
                <figure class="relative m-0 mb-8 overflow-hidden bg-grass-50 border border-grass-200 rounded-[2px] {!card.image ? 'aspect-video' : ''}">
                  {#if card.image}
                    <img
                      src={card.image}
                      alt={card.imageAlt}
                      loading="lazy"
                      class="w-full aspect-video {card.imageFit === 'cover' ? 'object-cover' : 'object-contain'} group-hover:scale-[1.02] transition-transform duration-300"
                    />
                  {/if}
                  {#if card.logo}
                    <img src={card.logo} alt={card.logoAlt ?? ''} loading="lazy" class="pointer-events-none absolute right-4 top-4 h-5 w-auto" />
                  {/if}
                </figure>
              {/if}
              <p class="text-xl font-normal text-theme-800 leading-snug mb-8 lg:max-w-[80%]">{card.description}</p>
              {#if card.project || card.geography || card.dataSource}
                <hr class="border-theme-200 mb-4" />
                <dl class="grid grid-cols-3 gap-4 text-sm mb-8">
                  {#if card.project}
                    <div>
                      <dt class="uppercase text-xs tracking-[0.84px] text-theme-800 font-semibold mb-1">Project</dt>
                      <dd class="text-theme-base text-base font-semibold">{card.project}</dd>
                    </div>
                  {/if}
                  {#if card.geography}
                    <div>
                      <dt class="uppercase text-xs tracking-[0.84px] text-theme-800 font-semibold mb-1">Geography</dt>
                      <dd class="text-theme-base text-base font-semibold">{card.geography}</dd>
                    </div>
                  {/if}
                  {#if card.dataSource}
                    <div>
                      <dt class="uppercase text-xs tracking-[0.84px] text-theme-800 font-semibold mb-1">Data source</dt>
                      <dd class="text-theme-base text-base font-semibold">{card.dataSource}</dd>
                    </div>
                  {/if}
                </dl>
              {/if}
            </div>
          </a>
        {/each}
      </div>
    </div>
  </div>
</section>
