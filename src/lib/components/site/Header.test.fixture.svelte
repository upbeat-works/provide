<script>
  import { setContext } from 'svelte';
  import { readable, writable } from 'svelte/store';
  import Header from './Header.svelte';

  export let url = new URL('http://localhost/impacts/eu-scoreboard');
  export let data = {};

  const pageStore = writable({ url, data });
  $: pageStore.set({ url, data });

  setContext('__svelte__', {
    page: pageStore,
    navigating: readable(null),
    updated: readable(false),
  });
</script>

<Header />
