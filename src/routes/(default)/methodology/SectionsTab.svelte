<script>
  import TextBlock from '$lib/components/layouts/TextBlock.svelte';
  import ContentPageLayout from '$lib/components/layouts/ContentPageLayout.svelte';
  import { LABEL_DOCUMENTATION } from '$config';
  import { tabItems } from './tabs.js';

  export let data;

  $: sections = data.sections.map((block) => ({ component: TextBlock, props: { block }, content: true }));
</script>

<ContentPageLayout
  unavailable={data.contentUnavailable}
  {sections}
  {tabItems}
  label={LABEL_DOCUMENTATION}
  title="How our data is built"
  intro="From models to impact definitions and processing, this section shows how the dashboard is built and how to read it."
/>
