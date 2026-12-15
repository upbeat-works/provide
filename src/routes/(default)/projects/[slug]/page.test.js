// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import { LANDING_PROJECT_PAGES } from '../../../../../cms/src/api/landing-project-page/lib/seed.js';
import { SPARCCLE_HERO_DESCRIPTION_WHEN_OFF } from '$lib/content/feature-flags.js';
import { toProjectPage } from '$lib/content/landing-project-page.js';
import { catalogFlow } from '$stores/catalog-flow.js';
import Page from './+page.svelte';

vi.mock('../../landing-page/sections/SectionExplore.svelte', () => import('../../impacts/eu-scoreboard/components/Empty.test.fixture.svelte'));
vi.mock('$stores/catalog-flow.js', () => ({ catalogFlow: { start: vi.fn(async () => {}), chooseIndicator: vi.fn(async () => {}), stop: vi.fn() } }));

const seededBySlug = Object.fromEntries(LANDING_PROJECT_PAGES.map((entry) => [entry.Slug, toProjectPage(entry, 'http://cms.example.test')]));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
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
  expect(screen.getByRole('heading', { level: 2, name: /Learn about PROVIDE/i })).toBeTruthy();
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

  expect(screen.getByRole('heading', { level: 1, name: 'SPARCCLE’s contribution to the Climate Risk Dashboard' })).toBeTruthy();
  expect(screen.getByText(SPARCCLE_HERO_DESCRIPTION_WHEN_OFF)).toBeTruthy();
  expect(screen.queryByText(/Explore stress-test scenarios, compare EU-wide risk indicators/)).toBeNull();
  expect(screen.queryByRole('link', { name: /EU Scoreboard/ })).toBeNull();
  expect(screen.queryByRole('heading', { name: /Go deeper with the EU Scoreboard/ })).toBeNull();
  expect(screen.queryByRole('heading', { name: 'SPARCCLE case studies' })).toBeNull();
  expect(screen.queryByText(/\[Stress-test scenario/i)).toBeNull();
  expect(screen.getByRole('heading', { level: 2, name: 'The SPARCCLE partners' })).toBeTruthy();
  expect(screen.getByRole('link', { name: /Meet the partners on sparccle\.eu/ }).getAttribute('href')).toBe('https://sparccle.eu/');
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
  expect(screen.queryByRole('heading', { name: 'SPARCCLE case studies' })).toBeNull();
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

  expect(screen.getByRole('heading', { level: 1, name: 'RESCUE’s contribution to the Climate Risk Dashboard' })).toBeTruthy();
  expect(screen.getByText('04')).toBeTruthy();
  expect(screen.getByText('Less uncertainty')).toBeTruthy();
  expect(screen.getByText('NET-ZERO PATHWAYS')).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'The RESCUE partners' })).toBeTruthy();
  expect(screen.queryByRole('heading', { level: 2, name: 'Scenarios explained' })).toBeNull();
  expect(screen.getByText('BSC')).toBeTruthy();
  expect(container.querySelectorAll('section')).toHaveLength(3);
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

test('starts and stops catalogFlow and resets section state on client-side slug navigation', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const { rerender } = render(Page, {
    data: {
      projectPage: seededBySlug.rescue,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });

  expect(catalogFlow.start).not.toHaveBeenCalled();

  const rescueToggle = screen.getByRole('button', { name: 'Show all 17 partners' });
  await fireEvent.click(rescueToggle);
  expect(rescueToggle.getAttribute('aria-expanded')).toBe('true');

  await rerender({
    data: {
      projectPage: seededBySlug.provide,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });

  expect(catalogFlow.start).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Show all 17 partners' }).getAttribute('aria-expanded')).toBe('false');

  await rerender({
    data: {
      projectPage: seededBySlug.rescue,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });

  expect(catalogFlow.stop).toHaveBeenCalledTimes(1);
});

test('renders unavailable shell and fallback h1 when Hero is null', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, {
    data: {
      projectPage: null,
      caseStudies: [],
      contentUnavailable: true,
      featureFlags: { euScoreboard: false },
    },
  });

  expect(screen.getByRole('heading', { level: 1, name: 'Project page temporarily unavailable' })).toBeTruthy();
  expect(screen.getByRole('alert')).toBeTruthy();

  cleanup();

  const heroNullPage = toProjectPage({
    Slug: 'headless',
    Title: 'Headless Project',
    ThemePreset: 'default',
    Hero: null,
    CaseStudies: {
      Heading: 'Studies',
      UseCmsCaseStudies: false,
      Cards: [{ Title: 'Study One', Image: { url: '/uploads/s.jpg', alternativeText: 'Coastal flood defense' } }],
    },
  });

  render(Page, {
    data: {
      projectPage: heroNullPage,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });

  expect(screen.getByRole('heading', { level: 1, name: 'Headless Project' })).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Coastal flood defense' })).toBeTruthy();
});

test('does not stop a newer startCatalog session on stale async completion and recovers from rejection', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));

  let resolveFirst;
  catalogFlow.start
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        })
    )
    .mockImplementationOnce(async () => {});

  const { rerender } = render(Page, {
    data: {
      projectPage: seededBySlug.provide,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });

  await rerender({
    data: {
      projectPage: seededBySlug.rescue,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });

  await rerender({
    data: {
      projectPage: seededBySlug.provide,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });

  resolveFirst();
  await Promise.resolve();
  await Promise.resolve();

  expect(catalogFlow.start).toHaveBeenCalledTimes(2);
  expect(catalogFlow.stop).toHaveBeenCalledTimes(1);
  cleanup();
  vi.clearAllMocks();

  catalogFlow.start.mockRejectedValueOnce(new Error('network glitch')).mockResolvedValueOnce(undefined);
  const view = render(Page, {
    data: {
      projectPage: seededBySlug.provide,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });
  await new Promise((resolve) => setTimeout(resolve, 0));

  await view.rerender({
    data: {
      projectPage: seededBySlug.rescue,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });
  await view.rerender({
    data: {
      projectPage: seededBySlug.sparccle,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });
  expect(catalogFlow.start).toHaveBeenCalledTimes(2);
});

test('avoids duplicating project name inside LearnAbout h2 sr-only text when heading already includes it', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const withoutDuplicate = toProjectPage({
    Slug: 'horizon',
    Title: 'Horizon',
    LearnAbout: {
      Heading: 'Learn about Horizon',
      LogoAlt: 'Horizon',
      Intro: { Text: 'Summary.' },
    },
  });

  render(Page, {
    data: {
      projectPage: withoutDuplicate,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });
  expect(screen.getByRole('heading', { level: 2 }).textContent.trim()).toBe('Learn about Horizon');

  cleanup();
  const withFallback = toProjectPage({
    Slug: 'horizon',
    Title: 'Horizon',
    LearnAbout: {
      Heading: 'Learn about',
      LogoAlt: 'Horizon',
      Intro: { Text: 'Summary.' },
    },
  });

  render(Page, {
    data: {
      projectPage: withFallback,
      caseStudies: [],
      featureFlags: { euScoreboard: false },
    },
  });
  expect(screen.getByRole('heading', { level: 2 }).textContent.trim()).toBe('Learn about Horizon');
});
