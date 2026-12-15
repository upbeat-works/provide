// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import { SPARCCLE_HERO_DESCRIPTION_WHEN_OFF } from '$lib/content/feature-flags.js';
import Page from './+page.svelte';

vi.mock('../../landing-page/sections/SectionExplore.svelte', () => import('../../impacts/eu-scoreboard/components/Empty.test.fixture.svelte'));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('renders the SPARCCLE page on direct visit with hardcoded alternative hero copy and hidden Scoreboard card by default', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, { data: { caseStudies: [], projectSection: null } });

  expect(screen.getByRole('heading', { level: 1, name: /SPARCCLE/ })).toBeTruthy();
  expect(screen.getByText(SPARCCLE_HERO_DESCRIPTION_WHEN_OFF)).toBeTruthy();
  expect(screen.queryByText(/The EU Scoreboard brings together/)).toBeNull();
  expect(screen.queryByRole('link', { name: /EU Scoreboard/ })).toBeNull();
  expect(screen.queryByRole('heading', { name: /Explore the tools developed under SPARCCLE/ })).toBeNull();
});

test('hides the Scoreboard card and EU Scoreboard hero mention when flag is false', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, {
    data: {
      caseStudies: [],
      projectSection: null,
      featureFlags: { euScoreboard: false },
    },
  });

  expect(screen.getByRole('heading', { level: 1, name: /SPARCCLE/ })).toBeTruthy();
  expect(screen.getByText(SPARCCLE_HERO_DESCRIPTION_WHEN_OFF)).toBeTruthy();
  expect(screen.queryByText(/The EU Scoreboard brings together/)).toBeNull();
  expect(screen.queryByRole('link', { name: /EU Scoreboard/ })).toBeNull();
  expect(screen.queryByRole('heading', { name: /Explore the tools developed under SPARCCLE/ })).toBeNull();
});

test('shows original hero copy and EU Scoreboard card on SPARCCLE page when enabled', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, { data: { caseStudies: [], projectSection: null, featureFlags: { euScoreboard: true } } });

  expect(screen.getByRole('heading', { level: 1, name: /SPARCCLE/ })).toBeTruthy();
  expect(screen.getByText(/The EU Scoreboard brings together maps, rankings and charts/)).toBeTruthy();
  expect(screen.getByRole('link', { name: /EU Scoreboard/ }).getAttribute('href')).toBe('/impacts/eu-scoreboard');
});
