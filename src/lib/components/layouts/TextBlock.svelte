<script>
  import SectionContent from './SectionContent.svelte';
  import ContentUnavailable from '$lib/components/ui/ContentUnavailable.svelte';

  export let block;
</script>

{#if block.status === 'ready'}
  <SectionContent {...block.data} />
{:else}
  <ContentUnavailable />
{/if}
