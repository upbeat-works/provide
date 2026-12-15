<script>
  import { externalLinkAttrs } from '$lib/content/safe-url.js';

  export let eyebrow = 'CONSORTIUM';
  export let heading = '';
  export let summary = '';
  export let linkLabel = '';
  export let linkHref = '';
  export let coordinatorLabel = 'COORDINATOR';
  export let mobileInitialCount = 5;
  export let showAllLabel = 'Show all {count} partners';
  export let showFewerLabel = 'Show fewer partners';
  export let partners = [];

  let showAllMobile = false;

  $: visibleMobileCount = Number.isInteger(mobileInitialCount) && mobileInitialCount >= 1 ? mobileInitialCount : 5;
  $: hasMoreMobile = partners.length > visibleMobileCount;
  $: showAllText = (showAllLabel || 'Show all {count} partners').replace(/\{count\}/g, String(partners.length));
  $: showFewerText = showFewerLabel || 'Show fewer partners';
  $: listSlug = (heading || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  $: listId = `${listSlug || 'consortium'}-partners`;
</script>

{#if partners?.length}
  <section class="bg-white py-16 lg:py-[72px]">
    <div class="mx-auto max-w-[1224px] px-6 lg:px-[21px]">
      <p class="mb-3 text-xs font-semibold uppercase tracking-[0.72px] text-theme-700">{eyebrow}</p>

      <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-8">
        <h2 class="text-[28px] font-normal leading-[1.2] text-theme-800 md:text-[34px] lg:col-span-6">
          {heading}
        </h2>
        {#if summary || (linkHref && linkLabel)}
          <p class="text-base leading-6 text-theme-800 lg:col-span-6">
            {summary}
            {#if linkHref && linkLabel}
              {#if summary}<br />{/if}
              <a
                href={linkHref}
                {...externalLinkAttrs(linkHref)}
                class="font-semibold underline decoration-from-font underline-offset-2 transition-colors hover:text-theme-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-base"
              >
                {linkLabel}
              </a>
            {/if}
          </p>
        {/if}
      </div>

      <ul id={listId} class="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-6">
        {#each partners as partner, i}
          <li
            class={`${hasMoreMobile && !showAllMobile && i >= visibleMobileCount ? 'hidden sm:flex' : 'flex'} min-h-[104px] flex-col justify-between border px-3 py-3 sm:px-3.5 sm:pb-3 sm:pt-3.5 ${
              partner.coordinator ? 'col-span-2 border-[#602483] bg-[#faf7fc] sm:col-span-1' : 'border-[#d9e3ea] bg-white'
            }`}
          >
            <div class="space-y-1.5">
              {#if partner.logo}
                <img src={partner.logo} alt={partner.logoAlt || partner.name} class="mb-2 h-6 w-auto max-w-[112px] object-contain object-left" loading="lazy" />
              {/if}
              <div class="flex items-center justify-between gap-2">
                <p class="text-[13px] font-semibold leading-normal text-theme-800">
                  {#if partner.linkUrl}
                    <a
                      href={partner.linkUrl}
                      {...externalLinkAttrs(partner.linkUrl)}
                      class="underline decoration-theme-200 underline-offset-2 transition-colors hover:text-theme-base hover:decoration-theme-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-base"
                    >
                      {partner.name}
                    </a>
                  {:else}
                    {partner.name}
                  {/if}
                </p>
                {#if partner.coordinator && coordinatorLabel}
                  <span class="shrink-0 rounded-full bg-[#602483] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.54px] text-white"> {coordinatorLabel} </span>
                {/if}
              </div>
              {#if partner.fullName}
                <p class="text-[11px] leading-[15px] text-[#5b7384]">{partner.fullName}</p>
              {/if}
            </div>
            {#if partner.country}
              <p class="mt-2 text-[10px] font-semibold uppercase tracking-[0.7px] text-[#5b7384]">
                {partner.country}
              </p>
            {/if}
          </li>
        {/each}
      </ul>

      {#if hasMoreMobile}
        <button
          type="button"
          aria-expanded={showAllMobile}
          aria-controls={listId}
          on:click={() => (showAllMobile = !showAllMobile)}
          class="mt-4 flex w-full items-center justify-center gap-2 border border-theme-200 bg-white px-4 py-2.5 text-sm font-semibold text-theme-800 transition-colors hover:bg-surface-weaker focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-base sm:hidden"
        >
          <span>{showAllMobile ? showFewerText : showAllText}</span>
          <svg class={`h-4 w-4 transition-transform duration-150 motion-reduce:transition-none ${showAllMobile ? 'rotate-180' : ''}`} viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      {/if}
    </div>
  </section>
{/if}
