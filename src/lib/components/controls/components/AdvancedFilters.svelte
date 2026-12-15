<script>
  import { hasContext, onDestroy } from 'svelte';
  import { readable } from 'svelte/store';
  import { browser } from '$app/environment';
  import { page } from '$app/stores';
  import { filterGatedFacetGroups } from '$lib/content/feature-flags.js';
  import Button from '$lib/components/ui/Button.svelte';
  import ExpandIcon from '$lib/components/icons/Expand.svelte';
  import FilterPill from '$lib/components/ui/FilterPill.svelte';
  import { CURRENT_GEOGRAPHY_UID, SELECTION_MODE, FACET_FILTERS, FILTER_GROUPS_REQUEST, FILTERED_INDICATORS_REQUEST } from '$stores/state.js';
  import { toggleFacetValue, clearFacetGroup, activeFacetGroupCount } from '$stores/facet-selection.js';
  import { advancedFilterControlView } from '$stores/catalog-adapters.js';
  import { catalogFlow } from '$stores/catalog-flow.js';

  let isOpen = false;

  // Written out in full so Tailwind can see the class names (it cannot resolve
  // interpolated ones). Keys match FilterPill's palette.
  const dotClasses = {
    petrol: 'bg-petrol-600',
    grass: 'bg-grass-600',
    pink: 'bg-pink-600',
    orange: 'bg-orange-700',
    sky: 'bg-sky-600',
    gray: 'bg-gray-500',
  };

  $: selectedOf = (key) => $FACET_FILTERS[key] ?? [];
  $: activeGroupCount = activeFacetGroupCount($FACET_FILTERS);
  $: region = $SELECTION_MODE === 'geography' ? $CURRENT_GEOGRAPHY_UID : undefined;
  $: if (browser && isOpen) void catalogFlow.openAdvancedFilters({ region });
  onDestroy(() => {
    if (browser && isOpen) catalogFlow.closeAdvancedFilters();
  });
  const pageStore = typeof window !== 'undefined' || hasContext('__svelte__') ? page : readable({ data: {} });
  $: showEuScoreboard = $pageStore.data?.featureFlags?.euScoreboard === true;
  $: view = advancedFilterControlView({
    request: $FILTER_GROUPS_REQUEST,
    filteredRequest: $FILTERED_INDICATORS_REQUEST,
    filters: $FACET_FILTERS,
    region,
  });
  $: visibleGroups = filterGatedFacetGroups(view.items, showEuScoreboard);

  function togglePanel() {
    isOpen = !isOpen;
    if (!isOpen) catalogFlow.closeAdvancedFilters();
  }

  const toggle = (key, value) => FACET_FILTERS.update(($f) => toggleFacetValue($f, key, value));
  const clearGroup = (key) => FACET_FILTERS.update(($f) => clearFacetGroup($f, key));
</script>

<div class="mt-3 border-t border-contour-weakest pt-3">
  <Button variant="secondary" class="!px-2 !py-0.5 text-sm font-medium bg-petrol-100" on:click={togglePanel}>
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="8" y1="12" x2="16" y2="12" />
      <line x1="11" y1="18" x2="13" y2="18" />
    </svg>
    Advanced Filters
    {#if activeGroupCount > 0}
      <span class="inline-flex items-center justify-center w-5 h-5 rounded-full bg-theme-base text-surface-base text-xs font-medium">
        {activeGroupCount}
      </span>
    {/if}
    <ExpandIcon {isOpen} class="stroke-current stroke-[1.5]" />
  </Button>

  {#if isOpen}
    {#if view.status === 'loading'}
      <p class="mt-3 text-sm" role="status">Loading advanced filters…</p>
    {:else if view.status === 'failure'}
      <Button class="mt-3" variant="secondary" on:click={() => catalogFlow.openAdvancedFilters({ region })}>Retry advanced filters</Button>
    {:else if view.status === 'empty'}
      <p class="mt-3 text-sm text-text-weaker" role="status">No advanced filters are available.</p>
    {:else}
      <div class="mt-3 p-4 bg-surface-weaker border border-contour-weakest rounded grid grid-cols-3 gap-x-6 gap-y-5">
        {#each visibleGroups as group (group.key)}
          <div>
            <div class="flex items-center justify-between mb-2">
              <div class="flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full {dotClasses[group.color] ?? dotClasses.petrol} inline-block"></span>
                <span class="text-xs font-bold tracking-widest text-text-weaker uppercase">{group.label}</span>
              </div>
              {#if selectedOf(group.key).length}
                <button class="text-xs text-text-weaker hover:text-text-base transition-colors" on:click={() => clearGroup(group.key)}> Clear × </button>
              {/if}
            </div>
            <div class="flex flex-wrap gap-1.5">
              {#each group.options as option (option.value)}
                <FilterPill color={group.color} selected={selectedOf(group.key).includes(option.value)} count={option.count} on:click={() => toggle(group.key, option.value)}>{option.value}</FilterPill
                >
              {/each}
            </div>
          </div>
        {/each}
      </div>
    {/if}
  {/if}
</div>
