<script>
  import HeroGrain from '$lib/components/ui/HeroGrain.svelte';

  export let bgClass = 'bg-sky-700';
  export let grainId = 'project-hero-grain';
  export let logoSrc = null;
  export let logoAlt = '';
  export let logoClass = 'h-8 w-auto';
  export let title = '';
  export let introHtml = '';
</script>

{#if title || introHtml}
  <header class={`relative overflow-hidden ${bgClass}`}>
    <HeroGrain id={grainId} baseFrequency={0.75} numOctaves={3} opacity={0.18} />

    <div class="relative z-10 mx-auto max-w-[1400px] px-6 py-16 md:py-20 lg:px-[192px] lg:pb-[104px] lg:pt-[95px]">
      {#if logoSrc}
        <img src={logoSrc} alt={logoAlt} class={`mb-10 lg:mb-[94px] ${logoClass}`} />
      {/if}
      <div class="max-w-[808px] text-white">
        {#if title}
          <h1 class="mb-6 text-3xl font-normal leading-[1.15] md:text-4xl lg:text-[52px] lg:leading-[1.2]">
            {title}
          </h1>
        {/if}
        {#if introHtml}
          <div class="project-hero-text space-y-6 text-base font-normal leading-[1.5] md:text-lg">
            {@html introHtml}
          </div>
        {/if}
      </div>
    </div>
  </header>
{/if}

<style>
  :global(.project-hero-text a) {
    @apply underline decoration-from-font underline-offset-2 transition-opacity hover:opacity-85 focus-visible:rounded-[1px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white;
  }
</style>
