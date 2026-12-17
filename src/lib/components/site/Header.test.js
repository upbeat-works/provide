// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import Fixture from './Header.test.fixture.svelte';

vi.mock('$stores/state.js', async () => {
  const { writable } = await import('svelte/store');
  return { HEADER_CLASS: writable('') };
});
vi.mock('$utils/url.js', () => ({
  checkCurrentLink: (href, page) => {
    const pathname = (page?.url?.pathname || '').replace(/\/+$/, '') || '/';
    const target = (href || '').replace(/\/+$/, '') || '/';
    if (target === '/') return pathname === '/';
    return pathname === target || pathname.startsWith(`${target}/`);
  },
}));

function preventAnchorNavigation(anchor) {
  anchor.addEventListener('click', (event) => event.preventDefault(), { once: true });
}

afterEach(() => {
  cleanup();
  document.body.style.overflow = '';
  document.querySelectorAll('[data-layout-scroll]').forEach((el) => el.remove());
});

test('hides the EU Scoreboard from Tools by default', async () => {
  render(Fixture);
  await fireEvent.click(screen.getByRole('button', { name: 'Tools' }));

  expect((await screen.findByRole('menuitem', { name: 'Avoid future impacts' })).getAttribute('href')).toBe('/impacts/avoid');
  expect(screen.queryByRole('menuitem', { name: 'EU Scoreboard' })).toBeNull();
});

test('hides the EU Scoreboard from Tools when the flag is false', async () => {
  render(Fixture, { data: { featureFlags: { euScoreboard: false } } });
  await fireEvent.click(screen.getByRole('button', { name: 'Tools' }));

  expect((await screen.findByRole('menuitem', { name: 'Avoid future impacts' })).getAttribute('href')).toBe('/impacts/avoid');
  expect(screen.queryByRole('menuitem', { name: 'EU Scoreboard' })).toBeNull();
});

test('opens the EU Scoreboard from Tools when enabled', async () => {
  render(Fixture, { data: { featureFlags: { euScoreboard: true } } });
  await fireEvent.click(screen.getByRole('button', { name: 'Tools' }));

  expect((await screen.findByRole('menuitem', { name: 'Avoid future impacts' })).getAttribute('href')).toBe('/impacts/avoid');
  expect((await screen.findByRole('menuitem', { name: 'EU Scoreboard' })).getAttribute('href')).toBe('/impacts/eu-scoreboard');
});

test('applies Strapi-driven headerTheme from page data for custom /projects/[slug] routes', () => {
  const { container } = render(Fixture, {
    url: new URL('http://localhost/projects/horizon-new'),
    data: {
      featureFlags: { euScoreboard: false },
      headerTheme: { bg: 'bg-[#205B4E]', border: 'border-white/40', menuText: 'text-[#205B4E]' },
    },
  });

  const nav = container.querySelector('nav');
  expect(nav.className).toContain('bg-[#205B4E]');
  expect(nav.className).toContain('border-white/40');
});

test('matches exact project path segments without falsely theming typo 404 slugs', () => {
  const provide = render(Fixture, { url: new URL('http://localhost/projects/provide') });
  expect(provide.container.querySelector('nav').className).toContain('bg-sky-800');
  cleanup();

  const typo = render(Fixture, { url: new URL('http://localhost/projects/provide-typo') });
  const typoNav = typo.container.querySelector('nav');
  expect(typoNav.className).toContain('bg-sky-700');
  expect(typoNav.className).not.toContain('bg-sky-800');
  cleanup();

  const rescue = render(Fixture, { url: new URL('http://localhost/projects/rescue/') });
  expect(rescue.container.querySelector('nav').className).toContain('bg-[#205B4E]');
});

test('mobile menu toggles aria state, renders outside primary nav, locks body and layout scroll, traps Tab, and closes on Escape', async () => {
  const layoutScroll = document.createElement('div');
  layoutScroll.setAttribute('data-layout-scroll', '');
  layoutScroll.style.overflow = 'auto';
  document.body.appendChild(layoutScroll);

  const { container } = render(Fixture, {
    url: new URL('http://localhost/projects/provide'),
    data: { featureFlags: { euScoreboard: false } },
  });

  const primaryNav = container.querySelector('nav[aria-label="Primary"]');
  const trigger = screen.getByRole('button', { name: 'Open navigation menu' });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(trigger.getAttribute('aria-controls')).toBe('mobile-site-menu');
  expect(screen.queryByRole('dialog', { name: 'Site navigation' })).toBeNull();
  expect(document.body.style.overflow).toBe('');
  expect(layoutScroll.style.overflow).toBe('auto');

  await fireEvent.click(trigger);

  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  const dialog = screen.getByRole('dialog', { name: 'Site navigation' });
  expect(dialog.id).toBe('mobile-site-menu');
  // Modal dialog is a sibling of primary <nav>, not nested inside it
  expect(primaryNav.contains(dialog)).toBe(false);
  // Backdrop prevents touch bleed-through
  expect(dialog.previousElementSibling.className).toContain('touch-none');
  expect(document.body.style.overflow).toBe('hidden');
  expect(layoutScroll.style.overflow).toBe('hidden');

  // Home link inside drawer does NOT set aria-current="page" on non-root routes
  const homeLink = within(dialog).getByRole('link', { name: 'CLIMATE RISK DASHBOARD' });
  expect(homeLink.getAttribute('aria-current')).toBeNull();

  const closeBtn = within(dialog).getByRole('button', { name: 'Close navigation menu' });
  expect(document.activeElement).toBe(closeBtn);

  // Focus trap: Shift+Tab from first wraps to last; Tab from last wraps to first
  const contactLink = within(dialog).getByRole('link', { name: 'Contact' });
  homeLink.focus();
  await fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(contactLink);

  await fireEvent.keyDown(window, { key: 'Tab' });
  expect(document.activeElement).toBe(homeLink);

  // Focus trap recaptures Tab when activeElement is outside the panel
  trigger.focus();
  await fireEvent.keyDown(window, { key: 'Tab' });
  expect(document.activeElement).toBe(homeLink);

  trigger.focus();
  await fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(contactLink);

  // Expand Tools inside the mobile menu
  const toolsBtn = within(dialog).getByRole('button', { name: 'Tools' });
  expect(toolsBtn.getAttribute('aria-expanded')).toBe('false');
  await fireEvent.click(toolsBtn);
  expect(toolsBtn.getAttribute('aria-expanded')).toBe('true');
  expect(within(dialog).getByRole('link', { name: 'Avoid future impacts' }).getAttribute('href')).toBe('/impacts/avoid');
  expect(within(dialog).queryByRole('link', { name: 'EU Scoreboard' })).toBeNull();

  // Escape closes, unlocks both body and [data-layout-scroll], and returns focus to trigger
  await fireEvent.keyDown(window, { key: 'Escape' });

  expect(screen.queryByRole('dialog', { name: 'Site navigation' })).toBeNull();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(document.body.style.overflow).toBe('');
  expect(layoutScroll.style.overflow).toBe('auto');
  expect(document.activeElement).toBe(trigger);
});

test('mobile menu handles link clicks, current-route focus restore, modified clicks, home aria-current, and route navigation', async () => {
  const { rerender } = render(Fixture, {
    url: new URL('http://localhost/about'),
    data: { featureFlags: { euScoreboard: true } },
  });

  const trigger = screen.getByRole('button', { name: 'Open navigation menu' });
  await fireEvent.click(trigger);

  const dialog = screen.getByRole('dialog', { name: 'Site navigation' });
  const toolsBtn = within(dialog).getByRole('button', { name: 'Tools' });
  await fireEvent.click(toolsBtn);
  expect(within(dialog).getByRole('link', { name: 'EU Scoreboard' }).getAttribute('href')).toBe('/impacts/eu-scoreboard');

  // Modified Ctrl/Cmd+click keeps drawer open so new-tab navigation works smoothly
  const contactLink = within(dialog).getByRole('link', { name: 'Contact' });
  preventAnchorNavigation(contactLink);
  await fireEvent.click(contactLink, { metaKey: true });
  expect(screen.getByRole('dialog', { name: 'Site navigation' })).toBeTruthy();

  // Clicking the already-active route link closes the drawer and restores focus to trigger
  const activeAboutLink = within(dialog).getByRole('link', { name: 'About' });
  expect(activeAboutLink.getAttribute('aria-current')).toBe('page');
  preventAnchorNavigation(activeAboutLink);
  await fireEvent.click(activeAboutLink);
  expect(screen.queryByRole('dialog', { name: 'Site navigation' })).toBeNull();
  expect(document.activeElement).toBe(trigger);

  // Clicking a different-route link closes without hijacking focus
  await fireEvent.click(trigger);
  const nextDialog = screen.getByRole('dialog', { name: 'Site navigation' });
  const nextContactLink = within(nextDialog).getByRole('link', { name: 'Contact' });
  preventAnchorNavigation(nextContactLink);
  await fireEvent.click(nextContactLink);
  expect(screen.queryByRole('dialog', { name: 'Site navigation' })).toBeNull();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(document.body.style.overflow).toBe('');

  // Re-open on root route `/` -> Home link has aria-current="page", and route change closes drawer
  await rerender({
    url: new URL('http://localhost/'),
    data: { featureFlags: { euScoreboard: true } },
  });
  await fireEvent.click(trigger);
  const homeDialog = screen.getByRole('dialog', { name: 'Site navigation' });
  expect(within(homeDialog).getByRole('link', { name: 'CLIMATE RISK DASHBOARD' }).getAttribute('aria-current')).toBe('page');

  await rerender({
    url: new URL('http://localhost/contact'),
    data: { featureFlags: { euScoreboard: true } },
  });

  expect(screen.queryByRole('dialog', { name: 'Site navigation' })).toBeNull();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(document.body.style.overflow).toBe('');
});
