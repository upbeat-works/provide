<script>
  import { setContext } from 'svelte';
  import { readable } from 'svelte/store';
  import HtmlContent from '$lib/components/ui/HtmlContent.svelte';
  import SectionHero from '$routes/(default)/landing-page/sections/SectionHero.svelte';
  import SectionProject from '$routes/(default)/landing-page/sections/SectionProject.svelte';
  import TextBlock from '$lib/components/layouts/TextBlock.svelte';
  import { sanitizeAboutBlocks } from '$lib/content/feature-flags.js';

  export let data = {};
  export let showHero = false;
  export let html = '';
  export let projectSection = null;
  export let aboutBlocks = [];

  setContext('__svelte__', {
    page: readable({ url: new URL('http://localhost/'), data }),
    navigating: readable(null),
    updated: readable(false),
  });

  $: showEuScoreboard = data?.featureFlags?.euScoreboard === true;
  $: visibleAbout = sanitizeAboutBlocks(aboutBlocks, showEuScoreboard, data?.featureFlags);
</script>

{#if showHero}
  <SectionHero />
{/if}
{#if html}
  <HtmlContent content={html} />
{/if}
{#if projectSection}
  <SectionProject content={projectSection} />
{/if}
{#each visibleAbout as block}
  <TextBlock {block} />
{/each}
