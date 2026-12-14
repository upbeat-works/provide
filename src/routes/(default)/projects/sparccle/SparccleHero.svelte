<script>
  import { hasContext } from 'svelte';
  import { readable } from 'svelte/store';
  import { page } from '$app/stores';
  import HeroGrain from '$lib/components/ui/HeroGrain.svelte';
  import { CLASS_SCOREBOARD_BG } from '$config';
  import { DEFAULT_ALT_TEXT, resolveAltText } from '$lib/content/feature-flags.js';

  export let featureFlags = undefined;

  const pageStore = typeof window !== 'undefined' || hasContext('__svelte__') ? page : readable({ data: {} });
  $: flags = featureFlags ?? $pageStore.data?.featureFlags;
  $: showEuScoreboard = flags?.euScoreboard === true;
  $: description = showEuScoreboard
    ? 'Explore climate risk across Europe. The EU Scoreboard brings together maps, rankings and charts so you can compare places, scenarios and years.'
    : resolveAltText(flags?.sparccleHeroTextWhenOff, DEFAULT_ALT_TEXT.sparccleHeroTextWhenOff);
</script>

<header class={`relative overflow-hidden ${CLASS_SCOREBOARD_BG}`}>
  <HeroGrain id="sparccle-hero-grain" />
  <div class="relative z-10 mx-auto max-w-6xl px-6 py-14 md:py-20 lg:py-28">
    <div class="max-w-2xl text-white">
      <img src="/img/sparccle-logo-white.svg" alt="SPARCCLE" class="mb-8 h-8 w-auto" />
      <h1 class="mb-8 text-3xl font-normal leading-[1.1] md:text-4xl lg:text-5xl">SPARCCLE's contribution to the Climate Risk Dashboard</h1>
      <p class="max-w-2xl font-light leading-relaxed text-white">
        {description}
      </p>
    </div>
  </div>
</header>
