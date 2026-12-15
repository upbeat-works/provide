<script>
  import { hasContext } from 'svelte';
  import { readable } from 'svelte/store';
  import { page } from '$app/stores';
  import { stripGatedScoreboardLinks } from '$lib/content/feature-flags.js';

  export let content;

  // Bare SSR component tests render without SvelteKit's __svelte__ context.
  const pageStore = typeof window !== 'undefined' || hasContext('__svelte__') ? page : readable({ data: {} });
  $: showEuScoreboard = $pageStore.data?.featureFlags?.euScoreboard === true;
  $: renderedContent = showEuScoreboard ? content : stripGatedScoreboardLinks(content);
</script>

{#if renderedContent}
  <div class="html-content text-theme-stronger">
    {@html renderedContent}
  </div>
{/if}
