<script>
  import HtmlContent from '$lib/components/ui/HtmlContent.svelte';
  import ContentUnavailable from '$lib/components/ui/ContentUnavailable.svelte';
  export let title;
  export let content;
  export let slug;
  export let footnote;
  export let abbreviation;
  export let category;
  export let unavailable = false;
</script>

<header class="flex gap-x-2 items-end scroll-mt-4 mb-2 mt-4 first-of-type:mt-0" id={slug} name={slug} data-category={category}>
  <h3 class="font-semibold text-xl">{title}</h3>
  {#if abbreviation}<abbr {title}>{abbreviation}</abbr>{/if}
</header>
{#if unavailable}
  <ContentUnavailable />
{:else}
  <HtmlContent {content} />
{/if}
{#if footnote}
  <footer>
    <a href={footnote} class="underline decoration-theme-weaker hover:decoration-theme-stronger mt-3 text-sm inline-block">More information about {title}</a>
  </footer>
{/if}
