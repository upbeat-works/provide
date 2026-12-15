<script>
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
  import Logo from './Logo.svelte';
  import { HEADER_CLASS } from '$stores/state';
  import { page } from '$app/stores';

  // Per-route header themes. Derived from the current route (or from page data on
  // CMS-backed /projects/[slug] pages) so the correct colors are already present
  // during SSR and the first client render without flashing.
  const HEADER_THEME_TOOL = { bg: 'bg-[#1C4157]', border: 'border-petrol-400', menuText: 'text-[#1C4157]' };

  function matchesPath(pathname, prefix) {
    const normalized = (pathname || '').replace(/\/+$/, '') || '/';
    return normalized === prefix || normalized.startsWith(`${prefix}/`);
  }

  function getHeaderTheme(pathname = '') {
    if (matchesPath(pathname, `/${PATH_IMPACT}/${PATH_AVOID}`)) return HEADER_THEME_TOOL;
    if (matchesPath(pathname, `/${PATH_PROJECTS}/${PATH_PROVIDE}`)) return PROJECT_THEMES.provide.header;
    if (matchesPath(pathname, `/${PATH_PROJECTS}/${PATH_RESCUE}`)) return PROJECT_THEMES.rescue.header;
    if (matchesPath(pathname, `/${PATH_PROJECTS}/${PATH_SPARCCLE}`)) return PROJECT_THEMES.sparccle.header;
    if (matchesPath(pathname, `/${PATH_IMPACT}/${PATH_EU_SCOREBOARD}`)) return PROJECT_THEMES.sparccle.header;
    return PROJECT_THEMES.default.header;
  }

  $: theme = $page.data?.headerTheme ?? getHeaderTheme($page.url?.pathname);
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
</script>

<nav class={`relative z-50 py-4 border-b border-dashed ${headerClass}`}>
  <div class="mx-auto max-w-7xl px-6 flex justify-between items-center gap-y-4 flex-col lg:flex-row">
    <NavLink href="/" class="hover:text-sky-100 transition-colors"><Logo /></NavLink>
    <ul class="flex flex-wrap items-center gap-x-6 lg:gap-x-8">
      {#each items as { label, href, submenu }}
        {#if submenu}
          <NavDropdown {label} items={submenu} textClass={theme.menuText} />
        {:else}
          <NavLink activeClass="text-white font-medium" class="text-white hover:text-sky-100 text-[14px] font-semibold leading-[150%] transition-colors" {href}>{label}</NavLink>
        {/if}
      {/each}
    </ul>
  </div>
</nav>
