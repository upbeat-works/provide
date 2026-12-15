import { expect, test } from 'vitest';
import {
  DEFAULT_ALT_TEXT,
  filterScoreboardAnalysisCards,
  isGatedScoreboardPath,
  resolveAltText,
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

test('resolveAltText returns trimmed Strapi text or falls back to default', () => {
  expect(resolveAltText('  Custom wording  ', 'Fallback')).toBe('Custom wording');
  expect(resolveAltText('', 'Fallback')).toBe('Fallback');
  expect(resolveAltText('   ', 'Fallback')).toBe('Fallback');
  expect(resolveAltText(null, 'Fallback')).toBe('Fallback');
});

test('unwraps gated links in HTML while preserving text and unrelated links', () => {
  const html =
    '<p>Read about <a href="/projects/sparccle" class="link"><strong>SPARCCLE</strong></a>, the <a href="/impacts/eu-scoreboard/indicators">EU Scoreboard</a>, and <a href="/projects/provide">PROVIDE</a>.</p>';

  expect(stripGatedScoreboardLinks(html)).toBe('<p>Read about <strong>SPARCCLE</strong>, the EU Scoreboard, and <a href="/projects/provide">PROVIDE</a>.</p>');
});

test('filters Scoreboard/SPARCCLE analysis cards when disabled without dropping EU-only cards', () => {
  const cards = [
    { path: '/impacts/avoid', project: 'PROVIDE', dataSource: 'CMIP6', description: 'Avoid EU city risks' },
    { path: '/impacts/eu-scoreboard', project: 'SPARCCLE', dataSource: 'SPARCCLE', description: 'Scoreboard' },
    { path: '/projects/sparccle', project: 'PROVIDE', dataSource: 'CMIP6', description: 'SPARCCLE' },
    { path: '/impacts/custom', project: 'SPARCCLE', dataSource: 'CMIP6', description: 'Custom tool' },
    { path: '/impacts/explore', project: 'PROVIDE', dataSource: 'CMIP6', description: 'Explore European climate projections' },
  ];

  expect(filterScoreboardAnalysisCards(cards, false).map((card) => card.path)).toEqual(['/impacts/avoid', '/impacts/explore']);
  expect(filterScoreboardAnalysisCards(cards, true)).toEqual(cards);
});

test('replaces home project intro SPARCCLE copy while keeping EU focused indicators wording when disabled', () => {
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

  const offDefault = sanitizeProjectSection(section, false);
  expect(offDefault.intro.text).toContain('<strong>PROVIDE</strong>');
  expect(offDefault.intro.text).toContain('EU focused indicators');
  expect(offDefault.intro.text).not.toMatch(/sparccle/i);
  expect(offDefault.intro.link).toBeNull();
  expect(offDefault.highlights).toEqual({
    text: '<p>Scoreboard</p>',
    items: [],
    link: { label: 'Methodology', url: '/methodology' },
  });

  const offCustom = sanitizeProjectSection(section, false, {
    homeProjectIntroWhenOff: 'Custom intro with **PROVIDE** and [more](/about).',
  });
  expect(offCustom.intro.text).toContain('Custom intro with <strong>PROVIDE</strong> and <a href="/about">more</a>.');

  expect(sanitizeProjectSection(section, true)).toBe(section);
});

test('replaces About SPARCCLE subsections while preserving EU-only headings when disabled', () => {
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
  expect(offHtml).toContain(DEFAULT_ALT_TEXT.aboutSparccleTextWhenOff);
  expect(offHtml).not.toMatch(/sparccle|<h4>Overview<\/h4>/i);

  const customOffHtml = sanitizeAboutHtml(projectsHtml, false, {
    aboutSparccleTextWhenOff: 'Custom **partner** update.',
  });
  expect(customOffHtml).toContain('<p>Custom <strong>partner</strong> update.</p>');

  expect(sanitizeAboutHtml(projectsHtml, true)).toBe(projectsHtml);

  const blocks = [
    { status: 'ready', data: { title: 'Projects', slug: 'projects', content: projectsHtml } },
    { status: 'ready', data: { title: 'SPARCCLE', slug: 'sparccle', content: '<p>Standalone section</p>' } },
    { status: 'unavailable' },
  ];

  const sanitizedBlocks = sanitizeAboutBlocks(blocks, false);
  expect(sanitizedBlocks).toHaveLength(2);
  expect(sanitizedBlocks[0].data.content).not.toMatch(/sparccle/i);
  expect(sanitizedBlocks[1]).toEqual({ status: 'unavailable' });
  expect(sanitizeAboutBlocks(blocks, true)).toBe(blocks);
});
