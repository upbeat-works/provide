// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import Page from './+page.svelte';

vi.mock('../../landing-page/sections/SectionExplore.svelte', () => import('../../impacts/eu-scoreboard/components/Empty.test.fixture.svelte'));
vi.mock('$stores/catalog-flow.js', () => ({ catalogFlow: { start: vi.fn(async () => {}), chooseIndicator: vi.fn(async () => {}), stop: vi.fn() } }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('opens the EU Scoreboard tool and renders SPARCCLE placeholder case studies and 13 partners', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  // Even when Strapi returns PROVIDE city case studies, SPARCCLE shows its own placeholder cards.
  render(Page, {
    data: {
      caseStudies: [{ city: { uid: 'nassau', label: 'Nassau' }, abstract: 'Heat', category: 'Adaptation', image: null }],
      projectSection: null,
    },
  });

  expect(screen.getByRole('heading', { level: 1, name: /Sparccle/i })).toBeTruthy();
  expect(screen.getByRole('link', { name: /EU Scoreboard/ }).getAttribute('href')).toBe('/impacts/eu-scoreboard');

  expect(screen.queryByText('Nassau')).toBeNull();
  expect(screen.getByText('[Stress-test scenario 1]')).toBeTruthy();
  expect(screen.getByText('[Stress-test scenario 2]')).toBeTruthy();
  expect(screen.getByText('[Stress-test scenario 3]')).toBeTruthy();

  expect(screen.getByRole('heading', { level: 2, name: 'The SPARCCLE partners' })).toBeTruthy();
  expect(screen.getByText('IIASA')).toBeTruthy();
  expect(screen.getByText('COORDINATOR')).toBeTruthy();
  expect(screen.getByText('IOŚ-PIB / CAKE-KOBiZE')).toBeTruthy();
});
