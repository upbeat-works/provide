// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, expect, test } from 'vitest';
import Fixture from './feature-flags-ui.test.fixture.svelte';

afterEach(cleanup);

const html = '<p>Explore <a href="/projects/sparccle">SPARCCLE</a> and <a href="/projects/provide">PROVIDE</a>.</p>';
const projectSection = {
  titleLines: ['About'],
  intro: {
    text: '<p><a href="/projects/sparccle">SPARCCLE</a> brings <a href="/impacts/eu-scoreboard">EU Scoreboard</a>.</p>',
    items: [],
    link: { label: 'Visit SPARCCLE', url: '/projects/sparccle' },
  },
  highlights: null,
};

test('unwraps gated links in HtmlContent and SectionProject when flag is off', () => {
  render(Fixture, { data: { featureFlags: { euScoreboard: false } }, html, projectSection });

  expect(screen.queryByRole('link', { name: 'SPARCCLE' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'EU Scoreboard' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Visit SPARCCLE' })).toBeNull();
  expect(screen.getByRole('link', { name: 'PROVIDE' }).getAttribute('href')).toBe('/projects/provide');
});

test('keeps SPARCCLE and EU Scoreboard links active when flag is on', () => {
  render(Fixture, { data: { featureFlags: { euScoreboard: true } }, html, projectSection });

  expect(screen.getAllByRole('link', { name: 'SPARCCLE' }).every((link) => link.getAttribute('href') === '/projects/sparccle')).toBe(true);
  expect(screen.getByRole('link', { name: 'EU Scoreboard' }).getAttribute('href')).toBe('/impacts/eu-scoreboard');
  expect(screen.getByRole('link', { name: 'Visit SPARCCLE' }).getAttribute('href')).toBe('/projects/sparccle');
});
