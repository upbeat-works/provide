<script>
  import { externalLinkAttrs } from '$lib/content/safe-url.js';

  export let eyebrow = 'PATHWAYS';
  export let heading = 'Scenarios explained';
  export let description = '';
  export let link = null;
  export let imageSrc = null;
  export let imageAlt = '';
  export let showPlaceholder = false;

  $: hasMediaColumn = Boolean(imageSrc) || showPlaceholder;
</script>

{#if heading || description}
  <section class="px-6 py-12 lg:px-[42px] lg:py-16">
    <div class="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
      <div class={`space-y-3.5 ${hasMediaColumn ? 'lg:col-span-6' : 'lg:col-span-8'}`}>
        <div class="space-y-2 text-theme-800">
          {#if eyebrow}
            <p class="text-xs font-medium uppercase tracking-[0.84px]">{eyebrow}</p>
          {/if}
          {#if heading}
            <h2 class="text-2xl font-normal tracking-[-0.24px]">{heading}</h2>
          {/if}
        </div>
        {#if description}
          <p class="text-sm leading-[1.5] text-theme-800">{description}</p>
        {/if}
        {#if link}
          <a
            href={link.href}
            {...externalLinkAttrs(link.href)}
            class="inline-block pt-1 text-base font-semibold leading-[1.5] text-theme-base underline decoration-from-font underline-offset-2 transition-colors hover:text-theme-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-base"
          >
            {link.label}
          </a>
        {/if}
      </div>

      {#if hasMediaColumn}
        <div class={`lg:col-span-6 ${imageSrc ? 'lg:mt-10' : ''}`}>
          {#if imageSrc}
            <img src={imageSrc} alt={imageAlt} class="h-auto w-full" loading="lazy" />
          {:else}
            <div class="aspect-[531/303] w-full rounded-[2px] bg-[#efefef]" aria-hidden="true" />
          {/if}
        </div>
      {/if}
    </div>
  </section>
{/if}
