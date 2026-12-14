import { expect, test } from 'vitest';
import { filterScoreboardAnalysisCards, isGatedScoreboardPath, sanitizeProjectSection, stripGatedScoreboardLinks } from './feature-flags.js';

test('detects gated SPARCCLE and EU Scoreboard URLs across forms', () => {
  for (const url of [
    '/projects/sparccle',
    '/projects/sparccle/',
    '/projects/sparccle?preview=1#section',
    'https://climate-risk-dashboard.org/projects/sparccle',
    '/impacts/eu-scoreboard',
    '/impacts/eu-scoreboard/indicators?sector=heat-stress',
  ]) {
    expect(isGatedScoreboardPath(url)).toBe(true);
  }

  for (const url of ['/projects/provide', '/projects/sparccle-other', '/impacts/explore', '#anchor', 'mailto:test@example.org', '', null]) {
    expect(isGatedScoreboardPath(url)).toBe(false);
  }
});

test('unwraps gated links in HTML while preserving text and unrelated links', () => {
  const html =
    '<p>Read about <a href="/projects/sparccle" class="link"><strong>SPARCCLE</strong></a>, the <a href="/impacts/eu-scoreboard/indicators">EU Scoreboard</a>, and <a href="/projects/provide">PROVIDE</a>.</p>';

  expect(stripGatedScoreboardLinks(html)).toBe('<p>Read about <strong>SPARCCLE</strong>, the EU Scoreboard, and <a href="/projects/provide">PROVIDE</a>.</p>');
});

test('filters EU Scoreboard and SPARCCLE analysis cards only when disabled', () => {
  const cards = [
    { path: '/impacts/avoid', description: 'Avoid' },
    { path: '/impacts/eu-scoreboard', description: 'Scoreboard' },
    { path: '/projects/sparccle', description: 'SPARCCLE' },
    { path: '/impacts/explore', description: 'Explore' },
  ];

  expect(filterScoreboardAnalysisCards(cards, false).map((card) => card.path)).toEqual(['/impacts/avoid', '/impacts/explore']);
  expect(filterScoreboardAnalysisCards(cards, true)).toEqual(cards);
});

test('sanitizes gated links inside landing project cards when disabled', () => {
  const section = {
    titleLines: ['About'],
    intro: {
      text: '<p><a href="/projects/sparccle">SPARCCLE</a> and <a href="/projects/provide">PROVIDE</a></p>',
      items: [],
      link: { label: 'Explore SPARCCLE', url: '/projects/sparccle' },
    },
    highlights: {
      text: '<p><a href="/impacts/eu-scoreboard">Scoreboard</a></p>',
      items: [],
      link: { label: 'Methodology', url: '/methodology' },
    },
  };

  expect(sanitizeProjectSection(section, false)).toEqual({
    titleLines: ['About'],
    intro: {
      text: '<p>SPARCCLE and <a href="/projects/provide">PROVIDE</a></p>',
      items: [],
      link: null,
    },
    highlights: {
      text: '<p>Scoreboard</p>',
      items: [],
      link: { label: 'Methodology', url: '/methodology' },
    },
  });

  expect(sanitizeProjectSection(section, true)).toBe(section);
});
