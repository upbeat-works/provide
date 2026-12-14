<script>
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';

  onMount(() =>
    page.subscribe(({ url }) => {
      if (!url.hash.startsWith('#preview') || url.pathname.replace(/\/$/, '').endsWith('/indicators')) return;
      const target = new URL(url);
      target.pathname = `${base}/indicators`;
      void goto(target, { replaceState: true, noScroll: true });
    })
  );
  import PageHero from '$lib/components/layouts/PageHero.svelte';
  import ViewTabs from './components/ViewTabs.svelte';
  import { CLASS_SCOREBOARD_BG, LABEL_EU_SCOREBOARD, PATH_EU_SCOREBOARD, PATH_IMPACT, PATH_PROJECTS, PATH_SPARCCLE } from '$config';

  // The scoreboard is two views over the same subject, so the hero and the tab
  // switch live here: navigating between them swaps only the body below.
  const base = `/${PATH_IMPACT}/${PATH_EU_SCOREBOARD}`;
  const views = [
    { href: base, label: 'Scoreboard ranking' },
    { href: `${base}/indicators`, label: 'Explore indicators' },
  ];
  $: showEuScoreboard = $page.data?.featureFlags?.euScoreboard === true;
</script>

<PageHero
  className={CLASS_SCOREBOARD_BG}
  title={LABEL_EU_SCOREBOARD}
  description="Explore how different scenarios change climate risk across European countries and regions. See where impacts are most likely to exceed key thresholds, and compare outcomes over time to identify hotspots and more resilient pathways."
>
  <svelte:fragment slot="label">
    {#if showEuScoreboard}
      <a href={`/${PATH_PROJECTS}/${PATH_SPARCCLE}`} aria-label="About SPARCCLE">
        <img src="/img/sparccle-logo-white.svg" alt="" class="h-8 w-auto" />
      </a>
    {:else}
      <img src="/img/sparccle-logo-white.svg" alt="SPARCCLE" class="h-8 w-auto" />
    {/if}
  </svelte:fragment>
  <ViewTabs items={views} />
</PageHero>

<slot />
