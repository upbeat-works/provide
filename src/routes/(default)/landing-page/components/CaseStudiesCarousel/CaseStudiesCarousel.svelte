<script>
  import { onMount, tick } from 'svelte';
  import CaseStudyCard from './CaseStudyCard.svelte';
  import CarouselNavigation from './CarouselNavigation.svelte';
  import { computePageOffsets, getCardsPerView, getNavigationState } from './carousel-math.js';

  export let caseStudies = [];

  let scrollContainer;
  let cardElements = [];
  let cardsPerView = 3;
  let pageOffsets = [0];
  let maxScroll = 0;
  let currentIndex = 0;
  let canGoPrev = false;
  let canGoNext = false;
  let mounted = false;

  $: totalDots = pageOffsets.length;
  $: if (mounted && caseStudies) {
    cardElements = cardElements.slice(0, caseStudies.length);
    void tick().then(measureAndSync);
  }

  function getScrollBehavior() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'smooth';
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }

  function measureAndSync() {
    if (!scrollContainer) return;
    if (typeof window !== 'undefined') {
      cardsPerView = getCardsPerView(window.innerWidth);
    }

    const activeCards = cardElements.filter(Boolean);
    const cardOffsets = activeCards.map((el) => el.offsetLeft);
    maxScroll = Math.max(0, Math.round(scrollContainer.scrollWidth - scrollContainer.clientWidth));
    pageOffsets = computePageOffsets(cardOffsets, maxScroll, cardsPerView);

    syncFromScroll();
  }

  function syncFromScroll() {
    if (!scrollContainer) return;
    const state = getNavigationState(scrollContainer.scrollLeft, pageOffsets, maxScroll);
    currentIndex = state.currentIndex;
    canGoPrev = state.canGoPrev;
    canGoNext = state.canGoNext;
  }

  function scrollToPage(index) {
    if (!scrollContainer || pageOffsets.length <= 1) return;
    const clampedIndex = Math.max(0, Math.min(pageOffsets.length - 1, index));
    const target = pageOffsets[clampedIndex] ?? 0;

    if (typeof scrollContainer.scrollTo === 'function') {
      scrollContainer.scrollTo({ left: target, behavior: getScrollBehavior() });
    } else {
      scrollContainer.scrollLeft = target;
    }

    const state = getNavigationState(target, pageOffsets, maxScroll);
    currentIndex = state.currentIndex;
    canGoPrev = state.canGoPrev;
    canGoNext = state.canGoNext;
  }

  function handlePrev() {
    if (canGoPrev) {
      scrollToPage(currentIndex - 1);
    }
  }

  function handleNext() {
    if (canGoNext) {
      scrollToPage(currentIndex + 1);
    }
  }

  function handleDot(event) {
    scrollToPage(event.detail.index);
  }

  onMount(() => {
    mounted = true;
    measureAndSync();

    const handleResize = () => measureAndSync();
    window.addEventListener('resize', handleResize);

    let resizeObserver;
    if (typeof ResizeObserver !== 'undefined' && scrollContainer) {
      resizeObserver = new ResizeObserver(() => measureAndSync());
      resizeObserver.observe(scrollContainer);
    }

    const handleScrollEnd = () => syncFromScroll();
    scrollContainer?.addEventListener('scrollend', handleScrollEnd);

    return () => {
      mounted = false;
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      scrollContainer?.removeEventListener('scrollend', handleScrollEnd);
    };
  });
</script>

<div role="region" aria-roledescription="carousel" aria-label="Case studies">
  <div class="overflow-hidden">
    <div bind:this={scrollContainer} on:scroll={syncFromScroll} class="flex gap-6 overflow-x-auto scroll-snap-x scrollbar-hide pb-2" style="scroll-snap-type: x mandatory;">
      {#each caseStudies as study, i (study.city?.uid || i)}
        <div bind:this={cardElements[i]} class="flex-shrink-0 w-full md:w-[calc((100%-1.5rem)/2)] lg:w-[calc((100%-3rem)/3)]" style="scroll-snap-align: start;">
          <CaseStudyCard {study} />
        </div>
      {/each}
    </div>
  </div>

  {#if totalDots > 1}
    <CarouselNavigation {currentIndex} {totalDots} {canGoPrev} {canGoNext} on:prev={handlePrev} on:next={handleNext} on:dot={handleDot} />
  {/if}
</div>
