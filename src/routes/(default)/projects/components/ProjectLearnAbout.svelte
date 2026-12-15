<script>
  import { onMount } from 'svelte';
  import { DEFAULT_LOGO_HEIGHT_EM, measureLogoElement } from '$lib/content/logo-optical-metrics.js';
  import { externalLinkAttrs } from '$lib/content/safe-url.js';

  export let heading = 'Learn about';
  export let logoSrc = null;
  export let logoAlt = '';
  export let highlightNumberColor = 'text-[#1B2F5E]';
  export let intro = null;
  export let highlights = null;

  let logoEl;
  let opticalStyle = null;
  let measureToken = 0;

  $: hasContent = Boolean(intro || highlights);
  $: gridCols = intro && highlights ? 'lg:grid-cols-2' : 'lg:grid-cols-1';
  $: showSrOnlyLogoAlt = Boolean(!logoSrc && logoAlt && !heading.toLowerCase().includes(logoAlt.toLowerCase()));

  $: logoHeightEm = opticalStyle?.heightEm ?? DEFAULT_LOGO_HEIGHT_EM;
  $: logoOffsetYEm = opticalStyle?.offsetYEm ?? 0;
  $: logoInlineStyle = `height: ${logoHeightEm}em; transform: translateY(${logoOffsetYEm}em);`;

  $: if (logoSrc) {
    opticalStyle = null;
    if (logoEl?.complete && logoEl?.naturalWidth > 0) {
      void updateLogoMetrics(logoEl, logoSrc);
    }
  } else {
    opticalStyle = null;
  }

  async function updateLogoMetrics(el, src) {
    if (!el || !src) return;
    const token = ++measureToken;
    const measured = await measureLogoElement(el, src);
    if (token === measureToken && src === logoSrc && measured) {
      opticalStyle = measured;
    }
  }

  function handleLogoLoad() {
    if (logoEl && logoSrc) {
      void updateLogoMetrics(logoEl, logoSrc);
    }
  }

  onMount(() => {
    if (logoEl?.complete && logoEl?.naturalWidth > 0 && logoSrc) {
      void updateLogoMetrics(logoEl, logoSrc);
    }
  });
</script>

{#if hasContent}
  <section class="border-b border-contour-weakest bg-grass-25">
    <div class="mx-auto max-w-[1224px] px-6 pt-16 lg:px-0">
      <h2 class="mb-8 flex flex-wrap items-center gap-x-3.5 gap-y-2 text-[28px] font-normal leading-[1.2] text-theme-800 md:text-[34px]">
        <span>{heading}</span>
        {#if logoSrc}
          <img
            bind:this={logoEl}
            src={logoSrc}
            alt={logoAlt}
            on:load={handleLogoLoad}
            style={logoInlineStyle}
            class={`block w-auto max-w-full shrink-0 object-contain ${opticalStyle?.isWhiteBg ? 'mix-blend-multiply' : ''}`}
          />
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
