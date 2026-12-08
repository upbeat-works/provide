<script>
  import { page } from '$app/stores';
  import { getContext } from 'svelte';
  import { embedChartContext, parseEmbedParams } from '$lib/charts/embed-context.js';
  import ImpactTime from '$routes/(default)/impacts/explore/components/ImpactTime/ImpactTime.svelte';
  import ImpactGeo from '$routes/(default)/impacts/explore/components/ImpactGeo/ImpactGeo.svelte';
  import UnavoidableRisk from '$routes/(default)/impacts/components/UnavoidableRisk/UnavoidableRisk.svelte';
  import ChartEmbed from '$routes/(default)/impacts/eu-scoreboard/components/charts/ChartEmbed.svelte';
  import MapEmbed from '$routes/(default)/impacts/eu-scoreboard/components/MapEmbed.svelte';
  import { EMBED_UID } from '$lib/charts/chart-embed.js';
  import { MAP_EMBED_UID } from '$lib/maps/map-embed.js';
  import { LABEL_DASHBOARD } from '$config';

  export let data = {};

  const embeds = {
    'impact-time': ImpactTime,
    'impact-geo': ImpactGeo,
    'unavoidable-risk': UnavoidableRisk,
    [EMBED_UID]: ChartEmbed,
    [MAP_EMBED_UID]: MapEmbed,
  };
  // These embeds carry their own definition and load server-side, so they do
  // not wait on the explorer's chart context.
  const SELF_CONTAINED = [EMBED_UID, MAP_EMBED_UID];

  const theme = getContext('theme');
  function contextForEmbed(embed, context) {
    if (embed === 'impact-geo') return { ...context, view: context.mapView };
    if (embed === 'unavoidable-risk') return { ...context, view: context.warmingView, unitUid: context.indicatorUnit?.uid };
    return context;
  }
  function paramsForEmbed(embed, params, context) {
    if (embed === MAP_EMBED_UID) return { embed: data.map };
    if (embed === EMBED_UID) {
      return {
        result: data.chart,
        instance: data.instance,
        selection: data.selection,
        staticMode: params.static,
      };
    }
    if (embed === 'impact-geo') return { chartContext: context, year: params.year, displayOption: params.displayOption, showSatellite: params.showSatellite };
    if (embed === 'unavoidable-risk') return { chartContext: context, threshold: params.threshold };
    return { chartContext: context };
  }
  $: urlParams = parseEmbedParams($page.url);
  // Set by case-study live-chart blocks: the chart sits inside a PROVIDE page, so skip the branding footer.
  $: inline = $page.url.searchParams.get('inline') === 'true';
  $: baseContext = embedChartContext(urlParams, $theme.color.category);
  $: chartContext = contextForEmbed($page.params.embed, baseContext);
  $: componentParams = paramsForEmbed($page.params.embed, urlParams, chartContext);
  $: component = embeds[$page.params.embed];

  function generateUrl() {
    const url = import.meta.env.VITE_APP_URL;
    if (url) {
      try {
        const host = new URL(url).hostname;
        return {
          url,
          host,
        };
      } catch (error) {
        console.error(error);
        return null;
      }
    }
    console.warn(`APP URL was not set. Will not display link.`);
    return null;
  }

  const url = generateUrl();
</script>

<!-- flow-root keeps the chart's trailing margins inside .embed, which a case study's frame measures to size itself. -->
<div class="embed" class:p-6={!inline} class:pb-0={!inline} class:flow-root={inline}>
  {#if component && (chartContext.view.status === 'ready' || SELF_CONTAINED.includes($page.params.embed))}
    <svelte:component this={component} {...componentParams} />
  {:else}
    <p role="alert">The chart URL is incomplete.</p>
  {/if}
  {#if !inline}
    <div class="flex justify-between text-sm text-contour-weak border-t border-contour-weak pt-3 pb-4">
      <span>{LABEL_DASHBOARD}</span>
      {#if url}
        <div>
          Visit <a class="text-theme-base" href={url.url}>{url.host}</a> for more information
        </div>
      {/if}
    </div>
  {/if}
</div>
