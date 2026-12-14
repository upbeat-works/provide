// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import Page from './+page.svelte';

vi.mock('../../landing-page/sections/SectionExplore.svelte', () => import('../../impacts/eu-scoreboard/components/Empty.test.fixture.svelte'));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test('hides the EU Scoreboard card on the SPARCCLE project page by default', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, { data: { caseStudies: [], projectSection: null } });

  expect(screen.getByRole('heading', { level: 1, name: /SPARCCLE/ })).toBeTruthy();
  expect(screen.queryByRole('link', { name: /EU Scoreboard/ })).toBeNull();
  expect(screen.queryByRole('heading', { name: /Explore the tools developed under SPARCCLE/ })).toBeNull();
});

test('hides the EU Scoreboard card on the SPARCCLE project page when the flag is false', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubEnv('VITE_ENABLE_EU_SCOREBOARD', 'false');
  render(Page, { data: { caseStudies: [], projectSection: null } });

  expect(screen.getByRole('heading', { level: 1, name: /SPARCCLE/ })).toBeTruthy();
  expect(screen.queryByRole('link', { name: /EU Scoreboard/ })).toBeNull();
  expect(screen.queryByRole('heading', { name: /Explore the tools developed under SPARCCLE/ })).toBeNull();
});

test('opens the EU Scoreboard tool from the SPARCCLE project page when enabled', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubEnv('VITE_ENABLE_EU_SCOREBOARD', 'true');
  render(Page, { data: { caseStudies: [], projectSection: null } });

  expect(screen.getByRole('heading', { level: 1, name: /SPARCCLE/ })).toBeTruthy();
  expect(screen.getByRole('link', { name: /EU Scoreboard/ }).getAttribute('href')).toBe('/impacts/eu-scoreboard');
});
