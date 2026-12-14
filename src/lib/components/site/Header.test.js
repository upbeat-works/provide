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
