// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test } from 'vitest';
import { DEFAULT_ALT_TEXT } from './feature-flags.js';
import Fixture from './feature-flags-ui.test.fixture.svelte';

afterEach(cleanup);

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
];

test('keeps home hero EU wording unchanged and replaces SPARCCLE copy when flag is off', () => {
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
  expect(screen.getByText(DEFAULT_ALT_TEXT.aboutSparccleTextWhenOff)).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'SPARCCLE' })).toBeNull();
  expect(screen.getByRole('heading', { name: 'PROVIDE' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'PROVIDE' }).getAttribute('href')).toBe('/projects/provide');
});

test('uses custom Strapi SPARCCLE alternative copy when configured and flag is off', () => {
  render(Fixture, {
    data: {
      featureFlags: {
        euScoreboard: false,
        homeProjectIntroWhenOff: 'Custom project intro from Strapi.',
        aboutSparccleTextWhenOff: 'Custom about note from Strapi.',
      },
    },
    showHero: true,
    projectSection,
    aboutBlocks,
  });

  expect(screen.getByText('Compare scenarios, explore EU risks, and export evidence for your reports.')).toBeTruthy();
  expect(screen.getByText('Custom project intro from Strapi.')).toBeTruthy();
  expect(screen.getByText('Custom about note from Strapi.')).toBeTruthy();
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
