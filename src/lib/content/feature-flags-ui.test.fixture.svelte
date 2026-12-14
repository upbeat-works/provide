<script>
  import { setContext } from 'svelte';
  import { readable } from 'svelte/store';
  import HtmlContent from '$lib/components/ui/HtmlContent.svelte';
  import SectionProject from '$routes/(default)/landing-page/sections/SectionProject.svelte';

  export let data = {};
  export let html = '';
  export let projectSection = null;

  setContext('__svelte__', {
    page: readable({ url: new URL('http://localhost/'), data }),
    navigating: readable(null),
    updated: readable(false),
  });
</script>

{#if html}
  <HtmlContent content={html} />
{/if}
{#if projectSection}
  <SectionProject content={projectSection} />
{/if}
