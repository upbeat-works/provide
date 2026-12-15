// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import Page from './+page.svelte';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('renders RESCUE project page with 4 highlights, 3 case studies, no Explorer/Tools sections, and hides partners when Strapi returns null', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, { data: { partnersSection: null } });

  expect(screen.getByRole('heading', { level: 1, name: /Rescue’s contribution to the Climate Risk Dashboard/ })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Scenarios explained' })).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/explaines/i);
  expect(screen.getByText('04')).toBeTruthy();
  expect(screen.getByText('Less uncertainty')).toBeTruthy();

  expect(screen.getByText('NET-ZERO PATHWAYS')).toBeTruthy();
  expect(screen.getByText('LAND-BASED CDR')).toBeTruthy();
  expect(screen.getByText('OCEAN-BASED CDR')).toBeTruthy();

  expect(screen.queryByText('CONSORTIUM')).toBeNull();
  expect(screen.queryByRole('heading', { name: /partners/i })).toBeNull();

  expect(screen.queryByText(/View results/)).toBeNull();
  expect(screen.queryByText(/Go deeper/)).toBeNull();
});

test('renders Strapi partnersSection on RESCUE with coordinator highlight and mobile expand toggle', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page, {
    data: {
      partnersSection: {
        eyebrow: 'CONSORTIUM',
        heading: 'Strapi RESCUE partners',
        summary: 'From Strapi.',
        linkLabel: '',
        linkHref: '',
        coordinatorLabel: 'LEAD',
        mobileInitialCount: 2,
        partners: [
          { name: 'Strapi BSC', fullName: 'Barcelona Supercomputing Center', country: 'SPAIN', coordinator: true },
          { name: 'Strapi GEOMAR', fullName: 'GEOMAR', country: 'GERMANY', coordinator: false },
          { name: 'Strapi ETH', fullName: 'ETH', country: 'SWITZERLAND', coordinator: false },
        ],
      },
    },
  });

  expect(screen.getByRole('heading', { level: 2, name: 'Strapi RESCUE partners' })).toBeTruthy();
  expect(screen.getByText('LEAD')).toBeTruthy();
  expect(screen.getByText('Strapi BSC')).toBeTruthy();

  const toggle = screen.getByRole('button', { name: 'Show all 3 partners' });
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  await fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
});
