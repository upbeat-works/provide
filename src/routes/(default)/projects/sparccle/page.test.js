// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import { DEFAULT_ALT_TEXT } from '$lib/content/feature-flags.js';
import Page from './+page.svelte';

vi.mock('../../landing-page/sections/SectionExplore.svelte', () => import('../../impacts/eu-scoreboard/components/Empty.test.fixture.svelte'));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('renders the SPARCCLE page on direct visit with default alt hero text and hidden card when flag is absent', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, { data: { caseStudies: [], projectSection: null } });

  expect(screen.getByRole('heading', { level: 1, name: /SPARCCLE/ })).toBeTruthy();
  expect(screen.getByText(DEFAULT_ALT_TEXT.sparccleHeroTextWhenOff)).toBeTruthy();
  expect(screen.queryByText(/The EU Scoreboard brings together/)).toBeNull();
  expect(screen.queryByRole('link', { name: /EU Scoreboard/ })).toBeNull();
  expect(screen.queryByRole('heading', { name: /Explore the tools developed under SPARCCLE/ })).toBeNull();
});

test('uses custom Strapi hero alternative text and hides Scoreboard card when flag is false', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, {
    data: {
      caseStudies: [],
      projectSection: null,
      featureFlags: { euScoreboard: false, sparccleHeroTextWhenOff: 'Custom European risk overview.' },
    },
  });

  expect(screen.getByRole('heading', { level: 1, name: /SPARCCLE/ })).toBeTruthy();
  expect(screen.getByText('Custom European risk overview.')).toBeTruthy();
  expect(screen.queryByText(/The EU Scoreboard brings together/)).toBeNull();
  expect(screen.queryByRole('link', { name: /EU Scoreboard/ })).toBeNull();
});

test('shows original hero copy and EU Scoreboard card on SPARCCLE page when enabled', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, { data: { caseStudies: [], projectSection: null, featureFlags: { euScoreboard: true } } });

  expect(screen.getByRole('heading', { level: 1, name: /SPARCCLE/ })).toBeTruthy();
  expect(screen.getByText(/The EU Scoreboard brings together maps, rankings and charts/)).toBeTruthy();
  expect(screen.getByRole('link', { name: /EU Scoreboard/ }).getAttribute('href')).toBe('/impacts/eu-scoreboard');
});
