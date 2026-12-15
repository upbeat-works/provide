// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import Fixture from './Header.test.fixture.svelte';

vi.mock('$stores/state.js', async () => {
  const { writable } = await import('svelte/store');
  return { HEADER_CLASS: writable('') };
});
vi.mock('$utils/url.js', () => ({ checkCurrentLink: (href, page) => page?.url?.pathname?.startsWith(href) }));

afterEach(() => {
  cleanup();
  document.body.style.overflow = '';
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

test('mobile menu toggles aria-expanded/aria-controls, moves focus, locks body scroll, and closes on Escape', async () => {
  render(Fixture, { url: new URL('http://localhost/projects/provide'), data: { featureFlags: { euScoreboard: false } } });

  const trigger = screen.getByRole('button', { name: 'Open navigation menu' });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(trigger.getAttribute('aria-controls')).toBe('mobile-site-menu');
  expect(screen.queryByRole('dialog', { name: 'Site navigation' })).toBeNull();
  expect(document.body.style.overflow).toBe('');

  await fireEvent.click(trigger);

  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  const dialog = screen.getByRole('dialog', { name: 'Site navigation' });
  expect(dialog.id).toBe('mobile-site-menu');
  expect(document.body.style.overflow).toBe('hidden');

  const closeBtn = within(dialog).getByRole('button', { name: 'Close navigation menu' });
  expect(document.activeElement).toBe(closeBtn);

  // Expand Tools inside the mobile menu
  const toolsBtn = within(dialog).getByRole('button', { name: 'Tools' });
  expect(toolsBtn.getAttribute('aria-expanded')).toBe('false');
  await fireEvent.click(toolsBtn);
  expect(toolsBtn.getAttribute('aria-expanded')).toBe('true');
  expect(within(dialog).getByRole('link', { name: 'Avoid future impacts' }).getAttribute('href')).toBe('/impacts/avoid');
  expect(within(dialog).queryByRole('link', { name: 'EU Scoreboard' })).toBeNull();

  // Escape closes and returns focus to trigger
  await fireEvent.keyDown(window, { key: 'Escape' });

  expect(screen.queryByRole('dialog', { name: 'Site navigation' })).toBeNull();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(document.body.style.overflow).toBe('');
  expect(document.activeElement).toBe(trigger);
});

test('mobile menu closes on link click and on route navigation, and shows EU Scoreboard in Tools when enabled', async () => {
  const { rerender } = render(Fixture, {
    url: new URL('http://localhost/projects/sparccle'),
    data: { featureFlags: { euScoreboard: true } },
  });

  const trigger = screen.getByRole('button', { name: 'Open navigation menu' });
  await fireEvent.click(trigger);

  const dialog = screen.getByRole('dialog', { name: 'Site navigation' });
  const toolsBtn = within(dialog).getByRole('button', { name: 'Tools' });
  await fireEvent.click(toolsBtn);
  expect(within(dialog).getByRole('link', { name: 'EU Scoreboard' }).getAttribute('href')).toBe('/impacts/eu-scoreboard');

  // Clicking a link closes the menu and unlocks body scroll
  await fireEvent.click(within(dialog).getByRole('link', { name: 'About' }));
  expect(screen.queryByRole('dialog', { name: 'Site navigation' })).toBeNull();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(document.body.style.overflow).toBe('');

  // Re-open and simulate programmatic navigation via $page URL update
  await fireEvent.click(trigger);
  expect(screen.getByRole('dialog', { name: 'Site navigation' })).toBeTruthy();

  await rerender({
    url: new URL('http://localhost/about'),
    data: { featureFlags: { euScoreboard: true } },
  });

  expect(screen.queryByRole('dialog', { name: 'Site navigation' })).toBeNull();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(document.body.style.overflow).toBe('');
});
