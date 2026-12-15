import { expect, test } from 'vitest';
import {
  ABOUT_SPARCCLE_WHEN_OFF,
  filterScoreboardAnalysisCards,
  isGatedScoreboardPath,
  sanitizeAboutBlocks,
  sanitizeAboutHtml,
  sanitizeProjectSection,
  stripGatedScoreboardLinks,
} from './feature-flags.js';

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

test('filters EU Scoreboard and SPARCCLE analysis cards when disabled while keeping plain EU cards', () => {
  const cards = [
    { path: '/impacts/avoid', project: 'PROVIDE', dataSource: 'CMIP6', description: 'Avoid EU city risks' },
    { path: '/impacts/eu-scoreboard', project: 'SPARCCLE', dataSource: 'SPARCCLE', description: 'Scoreboard' },
    { path: '/projects/sparccle', project: 'PROVIDE', dataSource: 'CMIP6', description: 'SPARCCLE' },
    { path: '/impacts/custom', project: 'PROVIDE', dataSource: 'CMIP6', description: 'Explore the EU Scoreboard maps' },
    { path: '/impacts/explore', project: 'PROVIDE', dataSource: 'CMIP6', description: 'Explore EU climate projections' },
  ];

  expect(filterScoreboardAnalysisCards(cards, false).map((card) => card.path)).toEqual(['/impacts/avoid', '/impacts/explore']);
  expect(filterScoreboardAnalysisCards(cards, true)).toEqual(cards);
});

test('replaces home project intro with hardcoded copy preserving EU focused indicators when disabled', () => {
  const section = {
    titleLines: ['About'],
    intro: {
      text: '<p><a href="/projects/sparccle">SPARCCLE</a> and <a href="/projects/provide">PROVIDE</a></p>',
      items: [],
      link: { label: 'Explore SPARCCLE', url: '/projects/sparccle' },
    },
    highlights: {
      text: '<p><a href="/impacts/eu-scoreboard">EU Scoreboard</a></p>',
      items: [],
      link: { label: 'Methodology', url: '/methodology' },
    },
  };

  const off = sanitizeProjectSection(section, false);
  expect(off.intro.text).toContain('<strong>PROVIDE</strong>');
  expect(off.intro.text).toContain('EU focused indicators');
  expect(off.intro.text).not.toMatch(/sparccle|eu\s+scoreboard/i);
  expect(off.intro.link).toBeNull();
  expect(off.highlights).toEqual({
    text: '<p>EU Scoreboard</p>',
    items: [],
    link: { label: 'Methodology', url: '/methodology' },
  });

  expect(sanitizeProjectSection(section, true)).toBe(section);
});

test('replaces About SPARCCLE and EU Scoreboard subsections while preserving EU-only headings when disabled', () => {
  const projectsHtml = [
    '<h3>PROVIDE</h3>',
    '<p>PROVIDE develops climate risk pathways.</p>',
    '<h3>SPARCCLE</h3>',
    '<h4>Overview</h4>',
    '<p>Read about <a href="/projects/sparccle">SPARCCLE</a> and the <a href="/impacts/eu-scoreboard">EU Scoreboard</a>.</p>',
    '<h3>EU funding</h3>',
    '<p>European Union Horizon grant.</p>',
  ].join('\n');

  const offHtml = sanitizeAboutHtml(projectsHtml, false);
  expect(offHtml).toContain('<h3>PROVIDE</h3>');
  expect(offHtml).toContain('<h3>EU funding</h3>');
  expect(offHtml).toContain(ABOUT_SPARCCLE_WHEN_OFF);
  expect(offHtml).not.toMatch(/sparccle|eu\s+scoreboard|<h4>Overview<\/h4>/i);

  expect(sanitizeAboutHtml(projectsHtml, true)).toBe(projectsHtml);

  const blocks = [
    { status: 'ready', data: { title: 'Projects', slug: 'projects', content: projectsHtml } },
    { status: 'ready', data: { title: 'SPARCCLE', slug: 'sparccle', content: '<p>Standalone section</p>' } },
    { status: 'ready', data: { title: 'EU Scoreboard', slug: 'eu-scoreboard', content: '<p>Scoreboard section</p>' } },
    { status: 'unavailable' },
  ];

  const sanitizedBlocks = sanitizeAboutBlocks(blocks, false);
  expect(sanitizedBlocks).toHaveLength(2);
  expect(sanitizedBlocks[0].data.content).not.toMatch(/sparccle|eu\s+scoreboard/i);
  expect(sanitizedBlocks[1]).toEqual({ status: 'unavailable' });
  expect(sanitizeAboutBlocks(blocks, true)).toBe(blocks);
});
