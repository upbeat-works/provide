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

test('renders PROVIDE project page without the Provider typo and with tool, fallback case studies, and 17 partners', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, { data: { caseStudies: [], projectSection: null } });

  const h1 = screen.getByRole('heading', { level: 1 });
  expect(h1.textContent).toContain('PROVIDE’s contribution to the Climate Risk Dashboard');
  expect(h1.textContent).not.toMatch(/Provider/i);
  expect(screen.getByRole('heading', { level: 2, name: 'Scenarios explained' })).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/explaines/i);

  expect(screen.getByRole('link', { name: /Avoiding future impacts/ }).getAttribute('href')).toBe('/impacts/avoid');
  expect(screen.getByText('Nassau')).toBeTruthy();
  expect(screen.getByText('Lisbon')).toBeTruthy();
  expect(screen.getByText('Islamabad')).toBeTruthy();

  expect(screen.getByRole('heading', { level: 2, name: 'The PROVIDE partners' })).toBeTruthy();
  expect(screen.getByText('HU Berlin')).toBeTruthy();
  expect(screen.getByText('COORDINATOR')).toBeTruthy();
  expect(screen.getByText('Uni Hamburg')).toBeTruthy();

  const toggle = screen.getByRole('button', { name: 'Show all 17 partners' });
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  await fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(toggle.textContent).toContain('Show fewer partners');
});

test('uses Strapi partnersSection when provided and falls back when null', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, {
    data: {
      caseStudies: [],
      projectSection: null,
      partnersSection: {
        eyebrow: 'CMS CONSORTIUM',
        heading: 'Strapi PROVIDE partners',
        summary: 'Loaded from Strapi.',
        linkLabel: '',
        linkHref: '',
        coordinatorLabel: 'HOST',
        mobileInitialCount: 1,
        partners: [
          { name: 'Strapi Lead', fullName: 'Strapi Lead Org', country: 'AUSTRIA', coordinator: true },
          { name: 'Strapi Member', fullName: 'Strapi Member Org', country: 'GERMANY', coordinator: false },
        ],
      },
    },
  });

  expect(screen.getByRole('heading', { level: 2, name: 'Strapi PROVIDE partners' })).toBeTruthy();
  expect(screen.getByText('HOST')).toBeTruthy();
  expect(screen.getByText('Strapi Lead')).toBeTruthy();
  expect(screen.queryByText('HU Berlin')).toBeNull();
  expect(screen.getByRole('button', { name: 'Show all 2 partners' })).toBeTruthy();
});
