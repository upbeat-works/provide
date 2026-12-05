<script>
  import TextBlock from '$lib/components/layouts/TextBlock.svelte';
  import ContentPageLayout from '$lib/components/layouts/ContentPageLayout.svelte';
  export let data;

  $: sections = data.issues.map((block) => ({ component: TextBlock, props: { block }, content: true }));
</script>

<ContentPageLayout unavailable={data.contentUnavailable} {sections} title="Issues" />
