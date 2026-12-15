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

test('hides the SPARCCLE logo, link, and empty label wrapper when the flag is off', () => {
  page.set({ url: new URL('http://localhost/impacts/eu-scoreboard'), data: { featureFlags: { euScoreboard: false } } });
  const { container } = render(Layout);

  expect(screen.queryByRole('link', { name: 'About SPARCCLE' })).toBeNull();
  expect(screen.queryByRole('img')).toBeNull();
  expect(container.querySelector('.mb-3')).toBeNull();
});

test('links the SPARCCLE logo to /projects/sparccle when the flag is on', () => {
  page.set({ url: new URL('http://localhost/impacts/eu-scoreboard'), data: { featureFlags: { euScoreboard: true } } });
  const { container } = render(Layout);

  expect(screen.getByRole('link', { name: 'About SPARCCLE' }).getAttribute('href')).toBe('/projects/sparccle');
  expect(container.querySelector('.mb-3')).not.toBeNull();
});
