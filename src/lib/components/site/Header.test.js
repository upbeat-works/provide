// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import Fixture from './Header.test.fixture.svelte';

vi.mock('$stores/state.js', async () => {
  const { writable } = await import('svelte/store');
  return { HEADER_CLASS: writable('') };
});
vi.mock('$utils/url.js', () => ({ checkCurrentLink: (href, page) => page?.url?.pathname?.startsWith(href) }));

afterEach(cleanup);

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
