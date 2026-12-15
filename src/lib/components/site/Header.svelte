<script>
  import { onDestroy, onMount, tick } from 'svelte';
  import {
    LABEL_EXPLORE,
    PATH_EXPLORE,
    PATH_IMPACT,
    PATH_AVOID,
    LABEL_DOCUMENTATION,
    LABEL_CONTACT,
    LABEL_ABOUT,
    PATH_ABOUT,
    PATH_CONTACT,
    PATH_DOCUMENTATION,
    PATH_ADAPTATION,
    LABEL_ADAPTATION,
    LABEL_TOOLS,
    LABEL_AVOID_IMPACTS_NAV,
    PATH_PROJECTS,
    PATH_PROVIDE,
    PATH_SPARCCLE,
    PATH_RESCUE,
    PATH_EU_SCOREBOARD,
    LABEL_EU_SCOREBOARD,
  } from '$config';
  import { PROJECT_THEMES } from '$lib/content/project-themes.js';
  import NavLink from '$lib/components/navigation/NavLink.svelte';
  import NavDropdown from '$lib/components/navigation/NavDropdown.svelte';
  import Chevron from '$lib/components/icons/Chevron.svelte';
  import Logo from './Logo.svelte';
  import { HEADER_CLASS } from '$stores/state';
  import { checkCurrentLink } from '$utils/url.js';
  import { page } from '$app/stores';

  const MOBILE_MENU_ID = 'mobile-site-menu';
  const MOBILE_TOOLS_ID = 'mobile-tools-submenu';
  const DESKTOP_MEDIA_QUERY = '(min-width: 1024px)';
  const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

  // Per-route header themes. Derived from the current route (or from page data on
  // CMS-backed /projects/[slug] pages) so the correct colors are already present
  // during SSR and the first client render without flashing.
  const HEADER_THEME_TOOL = { bg: 'bg-[#1C4157]', border: 'border-petrol-400', menuText: 'text-[#1C4157]' };

  function normalizePath(pathname = '') {
    return (pathname || '').replace(/\/+$/, '') || '/';
  }

  function matchesPath(pathname, prefix) {
    const normalized = normalizePath(pathname);
    const normalizedPrefix = normalizePath(prefix);
    if (normalizedPrefix === '/') return normalized === '/';
    return normalized === normalizedPrefix || normalized.startsWith(`${normalizedPrefix}/`);
  }

  function getHeaderTheme(pathname = '') {
    if (matchesPath(pathname, `/${PATH_IMPACT}/${PATH_AVOID}`)) return HEADER_THEME_TOOL;
    if (matchesPath(pathname, `/${PATH_PROJECTS}/${PATH_PROVIDE}`)) return PROJECT_THEMES.provide.header;
    if (matchesPath(pathname, `/${PATH_PROJECTS}/${PATH_RESCUE}`)) return PROJECT_THEMES.rescue.header;
    if (matchesPath(pathname, `/${PATH_PROJECTS}/${PATH_SPARCCLE}`)) return PROJECT_THEMES.sparccle.header;
    if (matchesPath(pathname, `/${PATH_IMPACT}/${PATH_EU_SCOREBOARD}`)) return PROJECT_THEMES.sparccle.header;
    return PROJECT_THEMES.default.header;
  }

  $: currentPathname = $page.url?.pathname ?? '';
  $: isHomeRoute = normalizePath(currentPathname) === '/';
  $: theme = $page.data?.headerTheme ?? getHeaderTheme(currentPathname);
  // `$HEADER_CLASS` stays available as an explicit override; otherwise fall back
  // to the route-derived theme.
  $: headerClass = $HEADER_CLASS || `${theme.bg} ${theme.border}`;

  $: showEuScoreboard = $page.data?.featureFlags?.euScoreboard === true;

  $: items = [
    { href: `/${PATH_IMPACT}/${PATH_EXPLORE}`, label: LABEL_EXPLORE },
    {
      label: LABEL_TOOLS,
      submenu: [
        { href: `/${PATH_IMPACT}/${PATH_AVOID}`, label: LABEL_AVOID_IMPACTS_NAV },
        ...(showEuScoreboard ? [{ href: `/${PATH_IMPACT}/${PATH_EU_SCOREBOARD}`, label: LABEL_EU_SCOREBOARD }] : []),
      ],
    },
    { href: `/${PATH_ADAPTATION}`, label: LABEL_ADAPTATION },
    { href: `/${PATH_DOCUMENTATION}`, label: LABEL_DOCUMENTATION },
    { href: `/${PATH_ABOUT}`, label: LABEL_ABOUT },
    { href: `/${PATH_CONTACT}`, label: LABEL_CONTACT },
  ];

  let mobileMenuOpen = false;
  let mobileToolsOpen = false;
  let menuTriggerEl;
  let mobilePanelEl;
  let closeButtonEl;
  let lastPathname;
  let savedBodyOverflow = null;
  let lockedScrollEl = null;
  let savedScrollElOverflow = null;

  function lockScroll() {
    if (typeof document === 'undefined') return;
    if (savedBodyOverflow === null) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    if (!lockedScrollEl) {
      const layoutScroll = document.querySelector('[data-layout-scroll]');
      if (layoutScroll) {
        lockedScrollEl = layoutScroll;
        savedScrollElOverflow = layoutScroll.style.overflow;
        layoutScroll.style.overflow = 'hidden';
      }
    }
  }

  function unlockScroll() {
    if (typeof document === 'undefined') return;
    if (savedBodyOverflow !== null) {
      document.body.style.overflow = savedBodyOverflow;
      savedBodyOverflow = null;
    }
    if (lockedScrollEl) {
      lockedScrollEl.style.overflow = savedScrollElOverflow ?? '';
      lockedScrollEl = null;
      savedScrollElOverflow = null;
    }
  }

  async function openMobileMenu() {
    const toolsItem = items.find((item) => item.submenu);
    mobileToolsOpen = Boolean(toolsItem?.submenu?.some(({ href }) => checkCurrentLink(href, $page)));
    mobileMenuOpen = true;
    lockScroll();
    await tick();
    closeButtonEl?.focus();
  }

  function closeMobileMenu({ restoreFocus = true } = {}) {
    if (!mobileMenuOpen) return;
    mobileMenuOpen = false;
    unlockScroll();
    if (restoreFocus) {
      menuTriggerEl?.focus();
    }
  }

  function toggleMobileMenu() {
    if (mobileMenuOpen) {
      closeMobileMenu({ restoreFocus: true });
    } else {
      void openMobileMenu();
    }
  }

  function handleWindowKeydown(event) {
    if (!mobileMenuOpen) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeMobileMenu({ restoreFocus: true });
      return;
    }

    if (event.key === 'Tab' && mobilePanelEl) {
      const focusables = Array.from(mobilePanelEl.querySelectorAll(FOCUSABLE_SELECTOR));
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!mobilePanelEl.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  function handleMobileLinkClick(event, href) {
    if (event?.metaKey || event?.ctrlKey || event?.shiftKey || event?.altKey || event?.button > 0) {
      return;
    }
    const isCurrentRoute = normalizePath(href) === normalizePath(currentPathname);
    closeMobileMenu({ restoreFocus: isCurrentRoute });
  }

  $: {
    if (lastPathname !== undefined && currentPathname !== lastPathname && mobileMenuOpen) {
      closeMobileMenu({ restoreFocus: false });
    }
    lastPathname = currentPathname;
  }

  onMount(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(DESKTOP_MEDIA_QUERY);
    const handleChange = (event) => {
      if (event.matches && mobileMenuOpen) {
        closeMobileMenu({ restoreFocus: false });
      }
    };
    media.addEventListener?.('change', handleChange);
    return () => media.removeEventListener?.('change', handleChange);
  });

  onDestroy(() => {
    unlockScroll();
  });
</script>

<svelte:window on:keydown={handleWindowKeydown} />

<nav aria-label="Primary" class={`relative z-50 border-b border-dashed py-3 lg:py-4 ${headerClass}`}>
  <div class="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6">
    <NavLink href="/" class="shrink-0 rounded-sm transition-colors hover:text-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
      <Logo />
    </NavLink>

    <!-- Desktop navigation (unchanged wherever all links fit cleanly on one row: lg >= 1024px) -->
    <ul class="hidden items-center gap-x-8 lg:flex">
      {#each items as { label, href, submenu }}
        {#if submenu}
          <li class="flex items-center">
            <NavDropdown {label} items={submenu} textClass={theme.menuText} />
          </li>
        {:else}
          <li>
            <NavLink
              activeClass="text-white font-medium"
              class="rounded-sm text-[14px] font-semibold leading-[150%] text-white transition-colors hover:text-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              {href}
            >
              {label}
            </NavLink>
          </li>
        {/if}
      {/each}
    </ul>

    <!-- Mobile & tablet menu trigger (< 1024px) -->
    <button
      bind:this={menuTriggerEl}
      type="button"
      on:click={toggleMobileMenu}
      aria-expanded={mobileMenuOpen}
      aria-controls={MOBILE_MENU_ID}
      aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
      class="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border border-white/25 text-white transition-colors hover:border-white/50 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white lg:hidden"
    >
      {#if mobileMenuOpen}
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M5 5L15 15M15 5L5 15" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
        </svg>
      {:else}
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M3 5.5H17M3 10H17M3 14.5H17" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
        </svg>
      {/if}
    </button>
  </div>
</nav>

{#if mobileMenuOpen}
  <div class="fixed inset-0 z-50 flex justify-end lg:hidden">
    <!-- Backdrop -->
    <div class="fixed inset-0 touch-none bg-black/45" aria-hidden="true" on:click={() => closeMobileMenu({ restoreFocus: true })} />

    <!-- Drawer panel (sibling of primary <nav> for clean modal landmark semantics) -->
    <div
      bind:this={mobilePanelEl}
      id={MOBILE_MENU_ID}
      role="dialog"
      aria-modal="true"
      aria-label="Site navigation"
      class={`relative z-10 flex h-full w-full flex-col overflow-y-auto overscroll-contain shadow-xl sm:max-w-[360px] sm:border-l sm:border-dashed ${headerClass}`}
    >
      <div class={`flex items-center justify-between border-b border-dashed px-6 py-3 ${theme.border}`}>
        <a
          href="/"
          on:click={(event) => handleMobileLinkClick(event, '/')}
          aria-current={isHomeRoute ? 'page' : undefined}
          class="shrink-0 rounded-sm transition-colors hover:text-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Logo />
        </a>

        <button
          bind:this={closeButtonEl}
          type="button"
          on:click={() => closeMobileMenu({ restoreFocus: true })}
          aria-label="Close navigation menu"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border border-white/25 text-white transition-colors hover:border-white/50 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M5 5L15 15M15 5L5 15" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
          </svg>
        </button>
      </div>

      <nav aria-label="Mobile navigation">
        <ul class="flex flex-col divide-y divide-dashed divide-white/20 px-6 py-2">
          {#each items as { label, href, submenu }}
            {#if submenu}
              {@const toolsActive = submenu.some((sub) => checkCurrentLink(sub.href, $page))}
              <li class="py-1">
                <button
                  type="button"
                  on:click={() => (mobileToolsOpen = !mobileToolsOpen)}
                  aria-expanded={mobileToolsOpen}
                  aria-controls={MOBILE_TOOLS_ID}
                  class={`flex min-h-[48px] w-full items-center justify-between rounded-sm py-3 text-left text-base font-semibold text-white transition-colors hover:text-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                    toolsActive ? 'text-white' : ''
                  }`}
                >
                  <span>{label}</span>
                  <span class="flex transition-transform duration-150 motion-reduce:transition-none" class:rotate-180={mobileToolsOpen}>
                    <Chevron class="stroke-current" />
                  </span>
                </button>

                {#if mobileToolsOpen}
                  <ul id={MOBILE_TOOLS_ID} class="mb-3 ml-1 space-y-1 border-l border-dashed border-white/35 pl-4">
                    {#each submenu as subitem}
                      {@const subActive = checkCurrentLink(subitem.href, $page)}
                      <li>
                        <a
                          href={subitem.href}
                          on:click={(event) => handleMobileLinkClick(event, subitem.href)}
                          aria-current={subActive ? 'page' : undefined}
                          class={`block rounded-sm py-2.5 text-[15px] leading-snug transition-colors hover:text-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                            subActive ? 'font-semibold text-white underline underline-offset-4' : 'font-normal text-white/90'
                          }`}
                        >
                          {subitem.label}
                        </a>
                      </li>
                    {/each}
                  </ul>
                {/if}
              </li>
            {:else}
              {@const linkActive = checkCurrentLink(href, $page)}
              <li class="py-1">
                <a
                  {href}
                  on:click={(event) => handleMobileLinkClick(event, href)}
                  aria-current={linkActive ? 'page' : undefined}
                  class={`flex min-h-[48px] items-center rounded-sm py-3 text-base transition-colors hover:text-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                    linkActive ? 'font-semibold text-white underline underline-offset-4' : 'font-semibold text-white/95'
                  }`}
                >
                  {label}
                </a>
              </li>
            {/if}
          {/each}
        </ul>
      </nav>
    </div>
  </div>
{/if}
