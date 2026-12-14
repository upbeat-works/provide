// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import Page from './+page.svelte';

vi.mock('../../landing-page/sections/SectionExplore.svelte', () => import('../../impacts/eu-scoreboard/components/Empty.test.fixture.svelte'));
vi.mock('$stores/catalog-flow.js', () => ({ catalogFlow: { start: vi.fn(async () => {}), chooseIndicator: vi.fn(async () => {}), stop: vi.fn() } }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('opens the EU Scoreboard tool and renders SPARCCLE placeholder case studies and 13 partners', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  // Even when Strapi returns PROVIDE city case studies, SPARCCLE shows its own placeholder cards.
  render(Page, {
    data: {
      caseStudies: [{ city: { uid: 'nassau', label: 'Nassau' }, abstract: 'Heat', category: 'Adaptation', image: null }],
      projectSection: null,
    },
  });

  expect(screen.getByRole('heading', { level: 1, name: /Sparccle/i })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Scenarios explained' })).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/explaines/i);
  expect(screen.getByRole('link', { name: /EU Scoreboard/ }).getAttribute('href')).toBe('/impacts/eu-scoreboard');

  expect(screen.queryByText('Nassau')).toBeNull();
  expect(screen.getByText('[Stress-test scenario 1]')).toBeTruthy();
  expect(screen.getByText('[Stress-test scenario 2]')).toBeTruthy();
  expect(screen.getByText('[Stress-test scenario 3]')).toBeTruthy();

  expect(screen.getByRole('heading', { level: 2, name: 'The SPARCCLE partners' })).toBeTruthy();
  expect(screen.getByText('IIASA')).toBeTruthy();
  expect(screen.getByText('COORDINATOR')).toBeTruthy();
  expect(screen.getByText('IOŚ-PIB / CAKE-KOBiZE')).toBeTruthy();

  const toggle = screen.getByRole('button', { name: 'Show all 13 partners' });
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  await fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
});

test('uses Strapi partnersSection on SPARCCLE when provided', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, {
    data: {
      caseStudies: [],
      projectSection: null,
      partnersSection: {
        eyebrow: 'CONSORTIUM',
        heading: 'Strapi SPARCCLE partners',
        summary: 'From Strapi.',
        linkLabel: '',
        linkHref: '',
        coordinatorLabel: 'COORDINATOR',
        mobileInitialCount: 2,
        partners: [{ name: 'Strapi IIASA', fullName: 'IIASA', country: 'AUSTRIA', coordinator: true }],
      },
    },
  });

  expect(screen.getByRole('heading', { level: 2, name: 'Strapi SPARCCLE partners' })).toBeTruthy();
  expect(screen.getByText('Strapi IIASA')).toBeTruthy();
  expect(screen.queryByText('E3M')).toBeNull();
});
