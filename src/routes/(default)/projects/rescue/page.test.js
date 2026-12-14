// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import Page from './+page.svelte';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('renders RESCUE project page with 4 highlights, 3 case studies, 17 partners, and no Explorer/Tools sections', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(Page);

  expect(screen.getByRole('heading', { level: 1, name: /Rescue’s contribution to the Climate Risk Dashboard/ })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Scenarios explained' })).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/explaines/i);
  expect(screen.getByText('04')).toBeTruthy();
  expect(screen.getByText('Less uncertainty')).toBeTruthy();

  expect(screen.getByText('NET-ZERO PATHWAYS')).toBeTruthy();
  expect(screen.getByText('LAND-BASED CDR')).toBeTruthy();
  expect(screen.getByText('OCEAN-BASED CDR')).toBeTruthy();

  expect(screen.getByRole('heading', { level: 2, name: 'The RESCUE partners' })).toBeTruthy();
  expect(screen.getByText('BSC')).toBeTruthy();
  expect(screen.getByText('COORDINATOR')).toBeTruthy();
  expect(screen.getByText('ETH')).toBeTruthy();

  const toggle = screen.getByRole('button', { name: 'Show all 17 partners' });
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  await fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');

  expect(screen.queryByText(/View results/)).toBeNull();
  expect(screen.queryByText(/Go deeper/)).toBeNull();
});
