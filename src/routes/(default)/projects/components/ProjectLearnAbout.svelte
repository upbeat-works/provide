<script>
  import { onMount, tick } from 'svelte';
  import { DEFAULT_LOGO_HEIGHT_EM, measureLogoElement } from '$lib/content/logo-optical-metrics.js';
  import { externalLinkAttrs } from '$lib/content/safe-url.js';

  export let heading = 'Learn about';
  export let logoSrc = null;
  export let logoAlt = '';
  export let highlightNumberColor = 'text-[#1B2F5E]';
  export let intro = null;
  export let highlights = null;

  let headingEl;
  let headingTextEl;
  let logoSlotEl;
  let logoEl;
  let opticalStyle = null;
  let isLogoWrapped = false;
  let measureToken = 0;
  let mounted = false;

  $: hasContent = Boolean(intro || highlights);
  $: gridCols = intro && highlights ? 'lg:grid-cols-2' : 'lg:grid-cols-1';
  $: showSrOnlyLogoAlt = Boolean(!logoSrc && logoAlt && !heading.toLowerCase().includes(logoAlt.toLowerCase()));

  $: logoHeightEm = opticalStyle?.heightEm ?? DEFAULT_LOGO_HEIGHT_EM;
  $: rawOffsetYEm = opticalStyle?.offsetYEm ?? 0;
  $: logoOffsetYEm = isLogoWrapped ? Math.max(0, rawOffsetYEm) : rawOffsetYEm;
  $: logoInlineStyle = `height: ${logoHeightEm}em; transform: translateY(${logoOffsetYEm}em);`;

  let lastTrackedSrc = undefined;

  // Only react to actual `logoSrc` prop changes (calling a helper avoids
  // Svelte tracking `mounted`, `logoEl`, or `measureToken` as dependencies).
  function onLogoSrcChange(nextSrc) {
    if (nextSrc === lastTrackedSrc) return;
    lastTrackedSrc = nextSrc;
    opticalStyle = null;
    measureToken += 1;
    if (mounted && nextSrc) {
      const token = measureToken;
      void tick().then(() => {
        if (token !== measureToken || nextSrc !== logoSrc) return;
        updateWrapState();
        if (logoEl?.complete && logoEl.naturalWidth > 0 && isMatchingImgSrc(logoEl, nextSrc)) {
          void updateLogoMetrics(logoEl, nextSrc, token);
        }
      });
    }
  }

  $: onLogoSrcChange(logoSrc);

  function isMatchingImgSrc(el, expectedSrc) {
    if (!el || !expectedSrc) return false;
    const attrSrc = el.getAttribute('src');
    if (attrSrc === expectedSrc) {
      const loadedSrc = el.currentSrc || el.src;
      if (!loadedSrc) return true;
      try {
        const base = typeof document !== 'undefined' ? document.baseURI : 'http://localhost/';
        return new URL(loadedSrc, base).href === new URL(expectedSrc, base).href;
      } catch {
        return true;
      }
    }
    return false;
  }

  function updateWrapState() {
    if (!headingTextEl || !logoSlotEl) {
      isLogoWrapped = false;
      return;
    }
    isLogoWrapped = logoSlotEl.offsetTop > headingTextEl.offsetTop + 4;
  }

  async function updateLogoMetrics(el, src, token = ++measureToken) {
    if (!el || !src || !isMatchingImgSrc(el, src)) return;
    const measured = await measureLogoElement(el, src);
    if (token === measureToken && src === logoSrc && measured) {
      opticalStyle = measured;
      updateWrapState();
    }
  }

  function handleLogoLoad() {
    if (logoEl && logoSrc && isMatchingImgSrc(logoEl, logoSrc)) {
      void updateLogoMetrics(logoEl, logoSrc);
    }
  }

  onMount(() => {
    mounted = true;
    updateWrapState();
    if (logoEl?.complete && logoEl.naturalWidth > 0 && logoSrc && isMatchingImgSrc(logoEl, logoSrc)) {
      void updateLogoMetrics(logoEl, logoSrc);
    }

    const handleResize = () => updateWrapState();
    window.addEventListener('resize', handleResize);

    let resizeObserver;
    if (typeof ResizeObserver !== 'undefined' && headingEl) {
      resizeObserver = new ResizeObserver(() => updateWrapState());
      resizeObserver.observe(headingEl);
    }

    return () => {
      mounted = false;
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
    };
  });
</script>

{#if hasContent}
  <section class="border-b border-contour-weakest bg-grass-25">
    <div class="mx-auto max-w-[1224px] px-6 pt-16 lg:px-0">
      <h2 bind:this={headingEl} class="mb-8 flex flex-wrap items-center gap-x-3.5 gap-y-4 text-[28px] font-normal leading-[1.2] text-theme-800 md:text-[34px]">
        <span bind:this={headingTextEl}>{heading}</span>
        {#if logoSrc}
          <span bind:this={logoSlotEl} class="inline-flex h-[1.3em] shrink-0 items-center overflow-visible">
            <img
              bind:this={logoEl}
              src={logoSrc}
              alt={logoAlt}
              on:load={handleLogoLoad}
              style={logoInlineStyle}
              class={`block w-auto max-w-full shrink-0 object-contain ${opticalStyle?.isWhiteBg ? 'mix-blend-multiply' : ''}`}
            />
          </span>
        {:else if showSrOnlyLogoAlt}
          <span class="sr-only"> {logoAlt}</span>
        {/if}
      </h2>

      <div class={`grid grid-cols-1 gap-6 ${gridCols}`}>
        {#if intro}
          <div class="flex flex-col">
            <div class="hidden h-6 border-x border-dashed border-contour-weakest lg:block" />
            <div class="flex flex-grow flex-col justify-between border border-theme-200 p-6 md:p-[42px] lg:min-h-[416px]">
              {#if intro.html}
                <div class="project-learn-text space-y-6 text-base leading-6 text-theme-800">
                  {@html intro.html}
                </div>
              {/if}

              {#if intro.link}
                <a
                  href={intro.link.href}
                  {...externalLinkAttrs(intro.link.href)}
                  class="mt-8 block w-fit text-base font-semibold leading-6 text-theme-base underline decoration-from-font underline-offset-2 transition-colors hover:text-theme-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-base"
                >
                  {intro.link.label}
                </a>
              {/if}
            </div>
            <div class="hidden h-[72px] border-x border-dashed border-contour-weakest lg:block" />
          </div>
        {/if}

        {#if highlights}
          <div class="flex flex-col">
            <div class="hidden h-6 border-x border-dashed border-contour-weakest lg:block" />
            <div class="flex flex-grow flex-col justify-between border border-theme-200 p-6 md:p-[42px] lg:min-h-[416px]">
              {#if highlights.items?.length}
                <ol class="space-y-3">
                  {#each highlights.items as item}
                    <li class="flex items-start gap-4">
                      <span class={`w-5 shrink-0 pt-0.5 text-xs font-semibold leading-normal ${highlightNumberColor}`}>
                        {item.number}
                      </span>
                      <div class="min-w-0 flex-1 space-y-1 text-sm text-theme-800">
                        <h3 class="font-semibold leading-normal">{item.title}</h3>
                        <p class="leading-5">{item.description}</p>
                      </div>
                    </li>
                  {/each}
                </ol>
              {/if}

              {#if highlights.link}
                <a
                  href={highlights.link.href}
                  {...externalLinkAttrs(highlights.link.href)}
                  class="mt-8 block w-fit text-base font-semibold leading-6 text-theme-base underline decoration-from-font underline-offset-2 transition-colors hover:text-theme-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-base"
                >
                  {highlights.link.label}
                </a>
              {/if}
            </div>
            <div class="hidden h-[72px] border-x border-dashed border-contour-weakest lg:block" />
          </div>
        {/if}
      </div>
    </div>
  </section>
{/if}

<style>
  :global(.project-learn-text a) {
    @apply font-semibold underline decoration-from-font underline-offset-2 transition-colors hover:text-theme-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-base;
  }
</style>
