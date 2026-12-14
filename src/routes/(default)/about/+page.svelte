<script>
  import { LABEL_ABOUT } from '$config';
  import { sanitizeAboutBlocks } from '$lib/content/feature-flags.js';
  import TextBlock from '$lib/components/layouts/TextBlock.svelte';
  import ContentPageLayout from '$lib/components/layouts/ContentPageLayout.svelte';
  export let data;

  $: showEuScoreboard = data?.featureFlags?.euScoreboard === true;
  $: sections = sanitizeAboutBlocks(data.content, showEuScoreboard, data?.featureFlags).map((block) => ({
    component: TextBlock,
    props: { block },
    content: true,
  }));
</script>

<ContentPageLayout
  unavailable={data.contentUnavailable}
  {sections}
  label={LABEL_ABOUT}
  title="Behind the dashboard"
  intro="The people and partners behind the platform, the projects contributing data, and the terms for reuse and citation."
/>
