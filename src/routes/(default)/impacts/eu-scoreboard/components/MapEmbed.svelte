<script>
  // The scoreboard's map on its own, as `/embed/map` serves it: the same panel
  // the indicators view draws, fed the embedded definition. The definition is
  // passed as the panel's draft topic, so a retry reloads it the way the topic
  // editor's preview does rather than looking for a saved topic.
  import MapPanel from './MapPanel.svelte';
  import { MAP_EMBED_SECTOR } from '$lib/maps/map-embed.js';

  export let embed = undefined;
</script>

{#if !embed}
  <p role="alert">The map URL is incomplete.</p>
{:else}
  <div class="relative">
    <MapPanel definition={embed.definition} result={embed.result} selection={embed.selection} sector={MAP_EMBED_SECTOR} preview={embed.topic} embeddable={false} />
  </div>
{/if}
