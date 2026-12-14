// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import { page } from '$app/stores';
import Layout from './+layout.svelte';

vi.mock('$app/stores', async () => {
  const { writable } = await import('svelte/store');
  return { page: writable({ url: new URL('http://localhost/impacts/eu-scoreboard'), data: {} }) };
});

afterEach(cleanup);

test('renders the SPARCCLE logo without a link when the flag is off', () => {
  page.set({ url: new URL('http://localhost/impacts/eu-scoreboard'), data: { featureFlags: { euScoreboard: false } } });
  render(Layout);

  expect(screen.queryByRole('link', { name: 'About SPARCCLE' })).toBeNull();
  expect(screen.getByRole('img', { name: 'SPARCCLE' })).toBeTruthy();
});

test('links the SPARCCLE logo to /projects/sparccle when the flag is on', () => {
  page.set({ url: new URL('http://localhost/impacts/eu-scoreboard'), data: { featureFlags: { euScoreboard: true } } });
  render(Layout);

  expect(screen.getByRole('link', { name: 'About SPARCCLE' }).getAttribute('href')).toBe('/projects/sparccle');
});
