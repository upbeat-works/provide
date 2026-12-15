<script>
  import { createEventDispatcher, tick } from 'svelte';

  export let currentIndex = 0;
  export let totalDots = 1;
  export let canGoPrev = false;
  export let canGoNext = false;

  const dispatch = createEventDispatcher();
  let dotButtons = [];
  let prevButtonEl;
  let nextButtonEl;

  function handleDotsKeydown(event, focusedIndex) {
    if (totalDots <= 1) return;
    let nextIndex = null;
    if (event.key === 'ArrowRight') nextIndex = Math.min(totalDots - 1, focusedIndex + 1);
    else if (event.key === 'ArrowLeft') nextIndex = Math.max(0, focusedIndex - 1);
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = totalDots - 1;

    if (nextIndex === null) return;
    event.preventDefault();
    if (nextIndex !== currentIndex) {
      dispatch('dot', { index: nextIndex });
    }
    dotButtons[nextIndex]?.focus();
  }

  function handlePrevClick() {
    const hadFocus = typeof document !== 'undefined' && document.activeElement === prevButtonEl;
    dispatch('prev');
    void tick().then(() => {
      if (hadFocus && !canGoPrev && canGoNext) {
        nextButtonEl?.focus();
      }
    });
  }

  function handleNextClick() {
    const hadFocus = typeof document !== 'undefined' && document.activeElement === nextButtonEl;
    dispatch('next');
    void tick().then(() => {
      if (hadFocus && !canGoNext && canGoPrev) {
        prevButtonEl?.focus();
      }
    });
  }
</script>

<nav aria-label="Case studies pagination" class="mt-6 flex items-center justify-between gap-4">
  <div class="flex items-center -ml-1.5" role="group" aria-label="Slide pages">
    {#each Array(totalDots) as _, i}
      <button
        bind:this={dotButtons[i]}
        type="button"
        tabindex={i === currentIndex ? 0 : -1}
        on:click={() => dispatch('dot', { index: i })}
        on:keydown={(event) => handleDotsKeydown(event, i)}
        aria-label="Go to page {i + 1} of {totalDots}"
        aria-current={i === currentIndex ? 'true' : undefined}
        class="group flex h-10 items-center justify-center rounded-sm px-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-base"
      >
        <span
          class={`block h-2.5 rounded-full transition-all duration-200 motion-reduce:transition-none ${i === currentIndex ? 'w-6 bg-theme-800' : 'w-2.5 bg-theme-200 group-hover:bg-theme-400'}`}
          aria-hidden="true"
        />
      </button>
    {/each}
  </div>

  <div class="flex items-center gap-2">
    <button
      bind:this={prevButtonEl}
      type="button"
      on:click={handlePrevClick}
      disabled={!canGoPrev}
      aria-disabled={!canGoPrev ? 'true' : undefined}
      class="flex h-10 w-10 items-center justify-center rounded-sm border border-theme-200 bg-white text-theme-800 transition-colors hover:border-theme-base hover:bg-theme-50 active:bg-theme-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-base disabled:cursor-not-allowed disabled:border-contour-weakest disabled:bg-surface-weaker/70 disabled:text-contour-weaker/50 disabled:hover:border-contour-weakest disabled:hover:bg-surface-weaker/70"
      aria-label="Previous case studies"
    >
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <path d="M11.25 4.5L6.75 9L11.25 13.5" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>

    <button
      bind:this={nextButtonEl}
      type="button"
      on:click={handleNextClick}
      disabled={!canGoNext}
      aria-disabled={!canGoNext ? 'true' : undefined}
      class="flex h-10 w-10 items-center justify-center rounded-sm border border-theme-200 bg-white text-theme-800 transition-colors hover:border-theme-base hover:bg-theme-50 active:bg-theme-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-base disabled:cursor-not-allowed disabled:border-contour-weakest disabled:bg-surface-weaker/70 disabled:text-contour-weaker/50 disabled:hover:border-contour-weakest disabled:hover:bg-surface-weaker/70"
      aria-label="Next case studies"
    >
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <path d="M6.75 4.5L11.25 9L6.75 13.5" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
  </div>
</nav>
