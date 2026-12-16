<script>
  import { onMount, tick } from 'svelte';
  import CaseStudyCard from './CaseStudyCard.svelte';
  import CarouselNavigation from './CarouselNavigation.svelte';
  import { computePageOffsets, getCardsPerView, getNavigationState } from './carousel-math.js';

  const PENDING_SCROLL_SETTLE_MS = 650;
  const ARRIVAL_TOLERANCE_PX = 2;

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

  let pendingTargetIndex = null;
  let pendingTargetLeft = null;
  let pendingSettleTimer;

  $: totalDots = pageOffsets.length;
  $: if (mounted && caseStudies) {
    cardElements = cardElements.slice(0, caseStudies.length);
    void tick().then(measureAndSync);
  }

  function clearPendingScroll() {
    pendingTargetIndex = null;
    pendingTargetLeft = null;
    if (pendingSettleTimer) {
      clearTimeout(pendingSettleTimer);
      pendingSettleTimer = undefined;
    }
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

    clearPendingScroll();
    syncFromScroll();
  }

  function syncFromScroll() {
    if (!scrollContainer) return;

    if (pendingTargetLeft !== null) {
      if (Math.abs(scrollContainer.scrollLeft - pendingTargetLeft) <= ARRIVAL_TOLERANCE_PX) {
        clearPendingScroll();
      } else {
        // Ignore intermediate smooth-scroll frames until arrival, scrollend, timeout, or user input.
        return;
      }
    }

    const state = getNavigationState(scrollContainer.scrollLeft, pageOffsets, maxScroll);
    currentIndex = state.currentIndex;
    canGoPrev = state.canGoPrev;
    canGoNext = state.canGoNext;
  }

  function handleScrollEnd() {
    clearPendingScroll();
    syncFromScroll();
  }

  function handleUserScrollInterrupt() {
    if (pendingTargetLeft !== null) {
      clearPendingScroll();
    }
  }

  function scrollToPage(index) {
    if (!scrollContainer || pageOffsets.length <= 1) return;
    const clampedIndex = Math.max(0, Math.min(pageOffsets.length - 1, index));
    const target = pageOffsets[clampedIndex] ?? 0;

    clearPendingScroll();
    pendingTargetIndex = clampedIndex;
    pendingTargetLeft = target;

    const state = getNavigationState(target, pageOffsets, maxScroll);
    currentIndex = state.currentIndex;
    canGoPrev = state.canGoPrev;
    canGoNext = state.canGoNext;

    if (typeof scrollContainer.scrollTo === 'function') {
      scrollContainer.scrollTo({ left: target, behavior: getScrollBehavior() });
    } else {
      scrollContainer.scrollLeft = target;
    }

    if (Math.abs(scrollContainer.scrollLeft - target) <= ARRIVAL_TOLERANCE_PX) {
      clearPendingScroll();
    } else {
      pendingSettleTimer = setTimeout(() => {
        clearPendingScroll();
        syncFromScroll();
      }, PENDING_SCROLL_SETTLE_MS);
    }
  }

  function handlePrev() {
    const baseIndex = pendingTargetIndex ?? currentIndex;
    if (baseIndex > 0) {
      scrollToPage(baseIndex - 1);
    }
  }

  function handleNext() {
    const baseIndex = pendingTargetIndex ?? currentIndex;
    if (baseIndex < pageOffsets.length - 1) {
      scrollToPage(baseIndex + 1);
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

    scrollContainer?.addEventListener('scrollend', handleScrollEnd);
    scrollContainer?.addEventListener('pointerdown', handleUserScrollInterrupt, { passive: true });
    scrollContainer?.addEventListener('touchstart', handleUserScrollInterrupt, { passive: true });
    scrollContainer?.addEventListener('wheel', handleUserScrollInterrupt, { passive: true });

    return () => {
      mounted = false;
      clearPendingScroll();
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      scrollContainer?.removeEventListener('scrollend', handleScrollEnd);
      scrollContainer?.removeEventListener('pointerdown', handleUserScrollInterrupt);
      scrollContainer?.removeEventListener('touchstart', handleUserScrollInterrupt);
      scrollContainer?.removeEventListener('wheel', handleUserScrollInterrupt);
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
