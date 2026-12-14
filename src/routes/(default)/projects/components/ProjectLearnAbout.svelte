<script>
  export let logoSrc;
  export let logoAlt;
  export let introParagraphs = [];
  export let introLink;
  export let highlightNumberColor = 'text-[#1B2F5E]';
  export let highlights = [];
  export let highlightsLink;
</script>

<section class="border-b border-contour-weakest bg-grass-25">
  <div class="mx-auto max-w-[1224px] px-6 pt-16 lg:px-0">
    <div class="mb-8 flex flex-wrap items-center gap-4">
      <h2 class="text-[28px] font-normal leading-[1.2] text-theme-800 md:text-[34px]">Learn about</h2>
      <img src={logoSrc} alt={logoAlt} class="h-10 w-auto md:h-[50px]" />
    </div>

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div class="flex flex-col">
        <div class="hidden h-6 border-x border-dashed border-contour-weakest lg:block" />
        <div class="flex flex-grow flex-col justify-between border border-theme-200 p-6 md:p-[42px] lg:min-h-[416px]">
          <div class="space-y-6 text-base leading-6 text-theme-800">
            {#each introParagraphs as segments}
              <p>
                {#each segments as segment}
                  {#if segment.href}
                    <a href={segment.href} target="_blank" rel="noopener noreferrer" class="font-semibold underline decoration-from-font underline-offset-2 hover:text-theme-base transition-colors">
                      {segment.text}
                    </a>
                  {:else}
                    {segment.text}
                  {/if}
                {/each}
              </p>
            {/each}
          </div>

          <a href={introLink.href} class="mt-8 block text-base font-semibold leading-6 text-theme-base underline decoration-from-font underline-offset-2 hover:text-theme-800 transition-colors">
            {introLink.label}
          </a>
        </div>
        <div class="hidden h-[72px] border-x border-dashed border-contour-weakest lg:block" />
      </div>

      <div class="flex flex-col">
        <div class="hidden h-6 border-x border-dashed border-contour-weakest lg:block" />
        <div class="flex flex-grow flex-col justify-between border border-theme-200 p-6 md:p-[42px] lg:min-h-[416px]">
          <ol class="space-y-3">
            {#each highlights as item}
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

          <a href={highlightsLink.href} class="mt-8 block text-base font-semibold leading-6 text-theme-base underline decoration-from-font underline-offset-2 hover:text-theme-800 transition-colors">
            {highlightsLink.label}
          </a>
        </div>
        <div class="hidden h-[72px] border-x border-dashed border-contour-weakest lg:block" />
      </div>
    </div>
  </div>
</section>
