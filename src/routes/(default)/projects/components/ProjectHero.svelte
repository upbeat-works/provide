<script>
  import HeroGrain from '$lib/components/ui/HeroGrain.svelte';

  export let bgClass;
  export let grainId;
  export let logoSrc;
  export let logoAlt;
  export let logoClass = 'h-8 w-auto';
  export let title;
  export let paragraphs = [];
</script>

<header class={`relative overflow-hidden ${bgClass}`}>
  <HeroGrain id={grainId} baseFrequency={0.75} numOctaves={3} opacity={0.18} />

  <div class="relative z-10 mx-auto max-w-[1400px] px-6 py-16 md:py-20 lg:px-[192px] lg:pb-[104px] lg:pt-[95px]">
    <img src={logoSrc} alt={logoAlt} class={`mb-10 lg:mb-[94px] ${logoClass}`} />
    <div class="max-w-[808px] text-white">
      <h1 class="mb-6 text-3xl font-normal leading-[1.15] md:text-4xl lg:text-[52px] lg:leading-[1.2]">
        {title}
      </h1>
      <div class="space-y-6 text-base font-normal leading-[1.5] md:text-lg">
        {#each paragraphs as segments}
          <p>
            {#each segments as segment}
              {#if segment.href}
                <a href={segment.href} target="_blank" rel="noopener noreferrer" class="underline decoration-from-font underline-offset-2 hover:opacity-85 transition-opacity">
                  {segment.text}
                </a>
              {:else}
                {segment.text}
              {/if}
            {/each}
          </p>
        {/each}
      </div>
    </div>
  </div>
</header>
