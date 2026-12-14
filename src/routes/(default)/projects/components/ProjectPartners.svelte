<script>
  export let eyebrow = 'CONSORTIUM';
  export let heading = '';
  export let summary = '';
  export let linkLabel = '';
  export let linkHref = '';
  export let partners = [];
</script>

<section class="bg-white py-16 lg:py-[72px]">
  <div class="mx-auto max-w-[1224px] px-6 lg:px-[21px]">
    <p class="mb-3 text-xs font-semibold uppercase tracking-[0.72px] text-theme-700">{eyebrow}</p>

    <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-8">
      <h2 class="text-[28px] font-normal leading-[1.2] text-theme-800 md:text-[34px] lg:col-span-6">
        {heading}
      </h2>
      <p class="text-base leading-6 text-theme-800 lg:col-span-6">
        {summary}
        {#if linkHref && linkLabel}
          <br />
          <a href={linkHref} target="_blank" rel="noopener noreferrer" class="font-semibold underline decoration-from-font underline-offset-2 hover:text-theme-base transition-colors">
            {linkLabel}
          </a>
        {/if}
      </p>
    </div>

    <ul class="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
      {#each partners as partner}
        <li class={`flex min-h-[104px] flex-col justify-between border px-3.5 pb-3 pt-3.5 ${partner.coordinator ? 'border-[#602483] bg-[#faf7fc]' : 'border-[#d9e3ea] bg-white'}`}>
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <p class="text-[13px] font-semibold leading-normal text-theme-800">{partner.name}</p>
              {#if partner.coordinator}
                <span class="shrink-0 rounded-full bg-[#602483] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.54px] text-white"> COORDINATOR </span>
              {/if}
            </div>
            <p class="text-[11px] leading-[15px] text-[#5b7384]">{partner.fullName}</p>
          </div>
          <p class="mt-2 text-[10px] font-semibold uppercase tracking-[0.7px] text-[#7a96a8]">
            {partner.country}
          </p>
        </li>
      {/each}
    </ul>
  </div>
</section>
