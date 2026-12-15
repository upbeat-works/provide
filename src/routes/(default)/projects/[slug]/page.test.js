// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import { LANDING_PROJECT_PAGES } from '../../../../../cms/src/api/landing-project-page/lib/seed.js';
import { SPARCCLE_HERO_DESCRIPTION_WHEN_OFF } from '$lib/content/feature-flags.js';
import { toProjectPage } from '$lib/content/landing-project-page.js';
import Page from './+page.svelte';

vi.mock('../../landing-page/sections/SectionExplore.svelte', () => import('../../impacts/eu-scoreboard/components/Empty.test.fixture.svelte'));
vi.mock('$stores/catalog-flow.js', () => ({ catalogFlow: { start: vi.fn(async () => {}), chooseIndicator: vi.fn(async () => {}), stop: vi.fn() } }));

const seededBySlug = Object.fromEntries(LANDING_PROJECT_PAGES.map((entry) => [entry.Slug, toProjectPage(entry, 'http://cms.example.test')]));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('renders seeded PROVIDE page from Strapi data with Avoid link, fallback case studies, and 17 partners', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, {
    data: {
      projectPage: seededBySlug.provide,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });

  const h1 = screen.getByRole('heading', { level: 1 });
  expect(h1.textContent).toContain('PROVIDE’s contribution to the Climate Risk Dashboard');
  expect(h1.textContent).not.toMatch(/Provider/i);
  expect(screen.getByRole('heading', { level: 2, name: 'Scenarios explained' })).toBeTruthy();

  expect(screen.getByRole('link', { name: /Avoiding future impacts/ }).getAttribute('href')).toBe('/impacts/avoid');
  expect(screen.getByText('Nassau')).toBeTruthy();
  expect(screen.getByText('Lisbon')).toBeTruthy();
  expect(screen.getByText('Islamabad')).toBeTruthy();

  expect(screen.getByRole('heading', { level: 2, name: 'The PROVIDE partners' })).toBeTruthy();
  expect(screen.getByText('HU Berlin')).toBeTruthy();
  expect(screen.getByText('COORDINATOR')).toBeTruthy();

  const toggle = screen.getByRole('button', { name: 'Show all 17 partners' });
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  await fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
});

test('hides EU Scoreboard tool, Tools heading, and replaces hero text on SPARCCLE when euScoreboard is off', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, {
    data: {
      projectPage: seededBySlug.sparccle,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });

  expect(screen.getByRole('heading', { level: 1, name: /Sparccle/i })).toBeTruthy();
  expect(screen.getByText(SPARCCLE_HERO_DESCRIPTION_WHEN_OFF)).toBeTruthy();
  expect(screen.queryByText(/Explore stress-test scenarios, compare EU-wide risk indicators/)).toBeNull();
  expect(screen.queryByRole('link', { name: /EU Scoreboard/ })).toBeNull();
  expect(screen.queryByRole('heading', { name: /Go deeper with the EU Scoreboard/ })).toBeNull();
  expect(screen.getByRole('heading', { level: 2, name: 'The SPARCCLE partners' })).toBeTruthy();
});

test('shows original SPARCCLE hero copy, EU Scoreboard tool card, and 13 partners when euScoreboard is enabled', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, {
    data: {
      projectPage: seededBySlug.sparccle,
      caseStudies: [],
      featureFlags: { euScoreboard: true },
    },
  });

  expect(screen.getByText(/Explore stress-test scenarios, compare EU-wide risk indicators/)).toBeTruthy();
  expect(screen.getByRole('link', { name: /EU Scoreboard/ }).getAttribute('href')).toBe('/impacts/eu-scoreboard');
  expect(screen.getByRole('heading', { level: 2, name: 'The SPARCCLE partners' })).toBeTruthy();

  const toggle = screen.getByRole('button', { name: 'Show all 13 partners' });
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  await fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
});

test('renders seeded RESCUE page with 4 highlights, 3 case studies, 17 partners, and no Explorer or Tools sections', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const { container } = render(Page, {
    data: {
      projectPage: seededBySlug.rescue,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });

  expect(screen.getByRole('heading', { level: 1, name: /Rescue’s contribution to the Climate Risk Dashboard/ })).toBeTruthy();
  expect(screen.getByText('04')).toBeTruthy();
  expect(screen.getByText('Less uncertainty')).toBeTruthy();
  expect(screen.getByText('NET-ZERO PATHWAYS')).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'The RESCUE partners' })).toBeTruthy();
  expect(screen.getByText('BSC')).toBeTruthy();
  expect(container.querySelectorAll('section')).toHaveLength(4);
});

test('hides every empty or null section completely without empty headings or wrapper gaps', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const minimalPage = toProjectPage({
    Slug: 'custom-project',
    Title: 'Custom Project',
    ThemePreset: 'default',
    Hero: { Title: 'Custom Project Title', Intro: 'Only hero and partners are published.' },
    LearnAbout: null,
    Scenarios: null,
    Explorer: null,
    Tools: null,
    CaseStudies: null,
    Partners: null,
  });

  const { container } = render(Page, {
    data: {
      projectPage: minimalPage,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });

  expect(screen.getByRole('heading', { level: 1, name: 'Custom Project Title' })).toBeTruthy();
  expect(container.querySelectorAll('section')).toHaveLength(0);
  expect(container.querySelector('.border-dashed')).toBeNull();
  expect(container.querySelector('.bg-grass-25')).toBeNull();
  expect(screen.queryByText('CONSORTIUM')).toBeNull();
});
