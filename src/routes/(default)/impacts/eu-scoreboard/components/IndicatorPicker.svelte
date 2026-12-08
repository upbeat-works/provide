<script>
  import { createEventDispatcher } from 'svelte';
  import { RadioGroup, RadioGroupOption } from '@rgossiaux/svelte-headlessui';
  import Fuse from 'fuse.js';
  import SelectionModal from '$lib/components/controls/components/SelectionModal.svelte';
  import SelectionPanel from '$lib/components/controls/components/SelectionPanel.svelte';
  import CollapsibleHeading from '$lib/components/controls/components/CollapsibleHeading.svelte';
  import InteractiveListItem from '$lib/components/ui/InteractiveListItem.svelte';
  import SearchInput from '$lib/components/ui/SearchInput.svelte';
  import Button from '$lib/components/ui/Button.svelte';
  import { layerInfo } from './layer-info.js';

  export let label = 'Indicator';
  export let topics = [];
  export let topic = undefined;
  export let selected = undefined;
  export let wrapperClass = 'min-w-[10rem]';
  export let buttonClass = 'mt-1 text-sm';
  export let labelClass = '';

  const dispatch = createEventDispatcher();

  // Topics nest their indicators the way Explore's geography list nests
  // countries under continents: a collapsible heading per topic, the radio rows
  // beneath it. One radio group spans every topic, so an indicator's value
  // carries its topic — topic uids are slugs, so the separator cannot occur in
  // one. A topic with no map indicator (charts only) is chosen as itself.
  const SEP = '\u0000';
  const keyFor = (topicUid, name) => (name ? `${topicUid}${SEP}${name}` : topicUid);
  const splitKey = (key) => {
    const [topicUid, name] = String(key ?? '').split(SEP);
    return { topicUid: topicUid || undefined, name };
  };

  let isOpen = false;
  let stagedKey;
  let collapsed = {};
  let hoveredKey = null;
  let lastHovered = null;
  $: if (!isOpen) {
    stagedKey = keyFor(topic?.uid, selected?.uid);
    hoveredKey = lastHovered = null;
    term = '';
    collapsed = Object.fromEntries(topics.map(({ uid }) => [uid, uid !== topic?.uid]));
  }
  // Keep the last row previewed so the panel does not blank as the pointer
  // crosses the gap between rows, as Explore's picker does.
  $: if (hoveredKey) lastHovered = hoveredKey;

  $: ({ topicUid: stagedTopicUid, name: staged } = splitKey(stagedKey));
  $: stagedTopic = topics.find(({ uid }) => uid === stagedTopicUid);
  // The staged choice's topic stays open, wherever the choice was made.
  $: openTopic(stagedTopicUid);
  function openTopic(uid) {
    if (uid && collapsed[uid]) collapsed = { ...collapsed, [uid]: false };
  }
  const toggle = (uid) => (collapsed = { ...collapsed, [uid]: !collapsed[uid] });

  let term = '';
  let listBox;
  // The sidebar owns the scroll container.
  $: if (listBox?.parentElement) (term, (listBox.parentElement.scrollTop = 0));

  const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);

  function highlight(text, matches) {
    const match = matches?.find((m) => m.key === 'label');
    if (!match) return escapeHtml(text);
    let marked = '';
    for (let i = 0; i < match.indices.length; i++) {
      const [start, end] = match.indices[i];
      if (i === 0 && start !== 0) marked += escapeHtml(text.substring(0, start));
      marked += `<mark>${escapeHtml(text.substring(start, end + 1))}</mark>`;
      const nextStart = match.indices[i + 1]?.[0] ?? text.length;
      if (end !== text.length - 1) marked += escapeHtml(text.substring(end + 1, nextStart));
    }
    return marked;
  }

  const rowsOf = (item) =>
    item.indicators.length
      ? item.indicators.map(({ name }) => ({ key: keyFor(item.uid, name), label: name, text: name, html: escapeHtml(name) }))
      : [{ key: item.uid, label: `${item.label} charts`, text: 'Charts only', html: 'Charts only' }];

  $: searching = term.trim().length > 0;
  $: entries = topics.flatMap((item) => rowsOf(item).map((row) => ({ ...row, topicUid: item.uid })));
  $: indicatorFuse = new Fuse(entries.filter(({ key }) => key.includes(SEP)), { keys: ['label'], includeMatches: true, threshold: 0.3 });
  $: topicFuse = new Fuse(topics, { keys: ['label'], includeMatches: true, threshold: 0.3 });

  // The list as drawn. A search runs across every topic: a topic whose name
  // matches keeps all its rows, any other keeps only the indicators that match,
  // and every topic left is open so its matches are in view.
  $: tree = buildTree(topics, searching ? term : '', indicatorFuse, topicFuse);
  function buildTree(topics, query, indicatorFuse, topicFuse) {
    if (!query) return topics.map((item) => ({ ...item, rows: rowsOf(item) }));
    const topicHits = new Map(topicFuse.search(query).map(({ item, matches }) => [item.uid, highlight(item.label, matches)]));
    const indicatorHits = indicatorFuse.search(query);
    return topics.flatMap((item) => {
      const own = indicatorHits.filter(({ item: hit }) => hit.topicUid === item.uid).map(({ item: hit, matches }) => ({ ...hit, html: highlight(hit.label, matches) }));
      if (topicHits.has(item.uid)) return [{ ...item, html: topicHits.get(item.uid), rows: own.length ? own : rowsOf(item) }];
      return own.length ? [{ ...item, rows: own }] : [];
    });
  }

  $: visibleKeys = new Set(tree.flatMap((item) => (searching || !collapsed[item.uid] ? item.rows.map(({ key }) => key) : [])));
  $: if (hoveredKey && !visibleKeys.has(hoveredKey)) hoveredKey = null;
  $: if (lastHovered && !visibleKeys.has(lastHovered)) lastHovered = null;
  $: stagedIndicator = stagedTopic?.indicators.find(({ name }) => name === staged);
  $: stagedOption = stagedIndicator ? { uid: stagedIndicator.name, label: stagedIndicator.name } : undefined;
  $: details = detailsFor(hoveredKey ?? lastHovered, topics) ?? detailsFor(stagedKey, topics);
  function detailsFor(key, topics) {
    const { topicUid, name } = splitKey(key);
    const owner = topics.find(({ uid }) => uid === topicUid);
    if (!owner) return undefined;
    if (!name) return owner.indicators.length ? undefined : { label: owner.label, note: 'This topic has charts but no map indicator.', rows: [] };
    const definition = owner.indicators.find((indicator) => indicator.name === name);
    // A key from another topic list (the dialog reopened after the topic
    // changed) names nothing here, and must not blank the panel.
    if (!definition) return undefined;
    return { label: name, rows: layerInfo({ definition }).rows };
  }
  $: changed = isOpen && stagedTopic && (stagedTopicUid !== topic?.uid || staged !== selected?.uid);
  $: canApply = changed && (stagedOption || !stagedTopic.indicators.length);

  function apply() {
    if (!canApply) return;
    const choice = { topic: { uid: stagedTopic.uid, label: stagedTopic.label }, indicator: stagedOption };
    isOpen = false;
    term = '';
    dispatch('change', choice);
  }
</script>

<SelectionModal
  label={selected ? topic?.label ?? label : 'Topic'}
  buttonLabel={selected?.label ?? topic?.label ?? 'No data'}
  buttonAriaLabel="{label}: {selected?.label ?? topic?.label ?? 'none'}"
  {wrapperClass}
  {buttonClass}
  {labelClass}
  bind:isOpen
>
  <SelectionPanel>
    <svelte:fragment slot="header">
      <SearchInput bind:value={term} placeholder="Search topics and indicators" />
    </svelte:fragment>
    <svelte:fragment slot="sidebar">
      <div bind:this={listBox} class="pb-4">
        <RadioGroup bind:value={stagedKey}>
          {#each tree as item (item.uid)}
            {@const open = searching || !collapsed[item.uid]}
            <CollapsibleHeading label={item.label} html={item.html} count={item.indicators.length} {open} disabled={searching} on:toggle={() => toggle(item.uid)} />
            {#if open}
              {#each item.rows as row (row.key)}
                <RadioGroupOption
                  value={row.key}
                  aria-label={row.label}
                  let:checked
                  class="block focus:bg-surface-weaker focus:outline-none"
                  on:focus={() => (hoveredKey = row.key)}
                  on:blur={() => { if (hoveredKey === row.key) hoveredKey = null; }}
                >
                  <InteractiveListItem uid={row.key} label={row.text} html={row.html} selected={checked} focusable={false} bind:hovered={hoveredKey} />
                </RadioGroupOption>
              {/each}
            {/if}
          {:else}
            <span class="text-xs py-4 px-5 block text-text-weaker" role="status">No topics or indicators found.</span>
          {/each}
        </RadioGroup>
      </div>
    </svelte:fragment>
    <svelte:fragment slot="content">
      {#if details}
        <div class="p-8 min-w-0 w-full">
          <h3 class="font-bold mb-2 text-lg text-theme-stronger break-words">{details.label}</h3>
          {#if details.note}
            <p class="text-sm text-theme-base">{details.note}</p>
          {/if}
          {#if details.rows.length}
            <dl class="mt-4 grid grid-cols-1 gap-x-8 lg:grid-cols-2">
              {#each details.rows as { label, value }}
                <div class="border-t border-contour-weakest py-3">
                  <dt class="text-sm text-text-weaker">{label}</dt>
                  <dd class="mt-0.5 text-sm font-semibold text-theme-stronger break-words">{value}</dd>
                </div>
              {/each}
            </dl>
          {/if}
        </div>
      {/if}
    </svelte:fragment>
  </SelectionPanel>

  <div class="flex items-center justify-between gap-3 border-t border-contour-weakest bg-surface-base px-4 py-3">
    <p class="min-w-0 truncate text-sm text-text-weaker">
      {#if stagedOption}
        <span class="font-medium text-theme-base">{stagedTopic.label} · {stagedOption.label}</span> selected
      {:else if stagedTopic}
        <span class="font-medium text-theme-base">{stagedTopic.label}</span> selected
      {:else}
        No indicator selected yet
      {/if}
    </p>
    {#if canApply}
      <Button variant="primary" class="shrink-0" on:click={apply}>Apply</Button>
    {/if}
  </div>
</SelectionModal>
