// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/svelte';
import { afterEach, expect, test, vi } from 'vitest';
import Fixture from './feature-flags-ui.test.fixture.svelte';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const html = '<p>Explore <a href="/projects/sparccle">SPARCCLE</a> and <a href="/projects/provide">PROVIDE</a>.</p>';
const projectSection = {
  titleLines: ['About'],
  intro: {
    text: '<p>Research from <strong>PROVIDE</strong> and <strong>SPARCCLE</strong> (<a href="/impacts/eu-scoreboard">EU Scoreboard</a>).</p>',
    items: [],
    link: { label: 'Visit SPARCCLE', url: '/projects/sparccle' },
  },
  highlights: null,
};
const aboutBlocks = [
  {
    status: 'ready',
    data: {
      title: 'Projects',
      slug: 'projects',
      content: '<h3>PROVIDE</h3><p>PROVIDE text.</p><h3>SPARCCLE</h3><p>SPARCCLE text.</p>',
    },
  },
  {
    status: 'ready',
    data: {
      title: 'Funding sources',
      slug: 'funding-sources',
      content: '<p>Funded by the European Union Horizon research and innovation programme.</p>',
    },
  },
];

test('keeps home hero EU wording unchanged and omits About SPARCCLE subsection when flag is off', () => {
  render(Fixture, {
    data: { featureFlags: { euScoreboard: false } },
    showHero: true,
    html,
    projectSection,
    aboutBlocks,
  });

  expect(screen.getByText('Compare scenarios, explore EU risks, and export evidence for your reports.')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'EU Scoreboard' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Visit SPARCCLE' })).toBeNull();
  expect(screen.getByText(/EU focused indicators/)).toBeTruthy();
  expect(screen.queryByText(/being integrated/i)).toBeNull();
  expect(screen.queryByText('SPARCCLE text.')).toBeNull();
  expect(screen.queryByRole('heading', { name: 'SPARCCLE' })).toBeNull();
  expect(screen.getByRole('heading', { name: 'PROVIDE' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'PROVIDE' }).getAttribute('href')).toBe('/projects/provide');
});

test('keeps original text and SPARCCLE / EU Scoreboard links when flag is on', () => {
  render(Fixture, {
    data: { featureFlags: { euScoreboard: true } },
    showHero: true,
    html,
    projectSection,
    aboutBlocks,
  });

  expect(screen.getByText('Compare scenarios, explore EU risks, and export evidence for your reports.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'SPARCCLE' }).getAttribute('href')).toBe('/projects/sparccle');
  expect(screen.getByRole('link', { name: 'EU Scoreboard' }).getAttribute('href')).toBe('/impacts/eu-scoreboard');
  expect(screen.getByRole('link', { name: 'Visit SPARCCLE' }).getAttribute('href')).toBe('/projects/sparccle');
  expect(screen.getByRole('heading', { name: 'SPARCCLE' })).toBeTruthy();
});

test('renders real About page and sidebar TOC without SPARCCLE or empty sections when flag is off, and restores them when on', () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
  HTMLElement.prototype.scrollTo = vi.fn();

  render(Fixture, {
    aboutPageData: {
      featureFlags: { euScoreboard: false },
      contentUnavailable: false,
      content: aboutBlocks,
    },
  });

  const nav = screen.getByRole('navigation');
  expect(within(nav).queryByText('SPARCCLE')).toBeNull();
  expect(within(nav).getByText('PROVIDE')).toBeTruthy();
  expect(within(nav).getByText('Funding sources')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'SPARCCLE' })).toBeNull();
  expect(screen.queryByText('SPARCCLE text.')).toBeNull();

  cleanup();

  render(Fixture, {
    aboutPageData: {
      featureFlags: { euScoreboard: true },
      contentUnavailable: false,
      content: aboutBlocks,
    },
  });

  const navOn = screen.getByRole('navigation');
  expect(within(navOn).getByText('SPARCCLE')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'SPARCCLE' })).toBeTruthy();
});
