import { expect, test } from 'vitest';
import {
  filterGatedFacetGroups,
  filterGatedTags,
  filterScoreboardAnalysisCards,
  isGatedScoreboardPath,
  mentionsGatedBrand,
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
    '//climate-risk-dashboard.org/projects/sparccle',
    '/impacts/eu-scoreboard',
    '/impacts/eu-scoreboard/indicators?sector=heat-stress',
  ]) {
    expect(isGatedScoreboardPath(url)).toBe(true);
  }

  for (const url of ['/projects/provide', '/projects/sparccle-other', '/impacts/explore', '#anchor', 'mailto:test@example.org', '', null]) {
    expect(isGatedScoreboardPath(url)).toBe(false);
  }
});

test('detects gated brand variants including hyphenated and nbsp forms', () => {
  expect(mentionsGatedBrand('SPARCCLE')).toBe(true);
  expect(mentionsGatedBrand('EU Scoreboard')).toBe(true);
  expect(mentionsGatedBrand('EU-Scoreboard')).toBe(true);
  expect(mentionsGatedBrand('EU&nbsp;Scoreboard')).toBe(true);
  expect(mentionsGatedBrand('EU focused indicators')).toBe(false);
});

test('unwraps gated links across attribute forms without matching data-href', () => {
  const html = [
    '<p>',
    'Read about <a href="/projects/sparccle" class="link"><strong>SPARCCLE</strong></a>, ',
    "<a title='x > 0' HREF='/impacts/eu-scoreboard/indicators'>EU Scoreboard</a>, ",
    '<a href=/projects/sparccle>Short</a>, ',
    'and <a data-href="/projects/sparccle" href="/projects/provide">PROVIDE</a>.',
    '</p>',
  ].join('');

  expect(stripGatedScoreboardLinks(html)).toBe('<p>Read about <strong>SPARCCLE</strong>, EU Scoreboard, Short, and <a data-href="/projects/sparccle" href="/projects/provide">PROVIDE</a>.</p>');
});

test('filters EU Scoreboard and SPARCCLE analysis cards when disabled while keeping plain EU cards', () => {
  const cards = [
    { path: '/impacts/avoid', project: 'PROVIDE', dataSource: 'CMIP6', description: 'Avoid EU city risks' },
    { path: '/impacts/eu-scoreboard', project: 'SPARCCLE', dataSource: 'SPARCCLE', description: 'Scoreboard' },
    { path: '/projects/sparccle', project: 'PROVIDE', dataSource: 'CMIP6', description: 'SPARCCLE' },
    { path: '/impacts/custom', project: 'PROVIDE', dataSource: 'CMIP6', description: 'Explore the EU-Scoreboard maps' },
    { path: '/impacts/explore', project: 'PROVIDE', dataSource: 'CMIP6', description: 'Explore EU climate projections' },
  ];

  expect(filterScoreboardAnalysisCards(cards, false).map((card) => card.path)).toEqual(['/impacts/avoid', '/impacts/explore']);
  expect(filterScoreboardAnalysisCards(cards, true)).toEqual(cards);
});

test('filters gated facet options and indicator tags when disabled', () => {
  const groups = [
    {
      key: 'project',
      label: 'Project',
      options: [
        { value: 'PROVIDE', count: 10 },
        { value: 'SPARCCLE', count: 5 },
      ],
    },
    { key: 'sector', label: 'Sector', options: [{ value: 'Health', count: 4 }] },
    { key: 'dataSource', label: 'Data Source', options: [] },
  ];
  expect(filterGatedFacetGroups(groups, false)).toEqual([
    { key: 'project', label: 'Project', options: [{ value: 'PROVIDE', count: 10 }] },
    { key: 'sector', label: 'Sector', options: [{ value: 'Health', count: 4 }] },
    { key: 'dataSource', label: 'Data Source', options: [] },
  ]);
  expect(filterGatedFacetGroups([{ key: 'project', label: 'Project', options: [{ value: 'SPARCCLE', count: 5 }] }], false)).toEqual([]);
  expect(filterGatedFacetGroups(groups, true)).toEqual(groups);

  expect(filterGatedTags(['Health', 'SPARCCLE', 'EU Scoreboard', 'CMIP6'], false)).toEqual(['Health', 'CMIP6']);
  expect(filterGatedTags(['Health', 'SPARCCLE'], true)).toEqual(['Health', 'SPARCCLE']);
});

test('replaces home project intro and strips gated items and link labels when disabled', () => {
  const section = {
    titleLines: ['About'],
    intro: {
      text: '<p><a href="/projects/sparccle">SPARCCLE</a> and <a href="/projects/provide">PROVIDE</a></p>',
      items: [],
      link: { label: 'Explore SPARCCLE', url: '/projects/sparccle' },
    },
    highlights: {
      text: '<p><a href="/impacts/eu-scoreboard">Scoreboard</a> overview</p>',
      items: [
        { title: 'EU-Scoreboard', description: 'Country and region ranking' },
        { title: 'EU projections', description: 'Scenarios for <a href="/projects/provide">PROVIDE</a>' },
      ],
      link: { label: 'Open EU Scoreboard', url: '#' },
    },
  };

  const off = sanitizeProjectSection(section, false);
  expect(off.intro.text).toContain('<strong>PROVIDE</strong>');
  expect(off.intro.text).toContain('EU focused indicators');
  expect(off.intro.text).not.toMatch(/sparccle|eu(?:[\s-]|&nbsp;)+scoreboard/i);
  expect(off.intro.link).toBeNull();
  expect(off.highlights).toEqual({
    text: '<p>Scoreboard overview</p>',
    items: [{ title: 'EU projections', description: 'Scenarios for <a href="/projects/provide">PROVIDE</a>' }],
    link: null,
  });

  expect(sanitizeProjectSection(section, true)).toBe(section);
});

test('omits About SPARCCLE and EU Scoreboard subsections and now-empty blocks while preserving EU-only headings', () => {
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
  expect(offHtml).not.toMatch(/sparccle|eu(?:[\s-]|&nbsp;)+scoreboard|<h4>Overview<\/h4>|being integrated/i);

  const fundingWithStandaloneMention = '<p>PROVIDE Horizon 2020 grant.</p><p>SPARCCLE Horizon Europe grant.</p>';
  expect(sanitizeAboutHtml(fundingWithStandaloneMention, false)).toBe('<p>PROVIDE Horizon 2020 grant.</p>');

  expect(sanitizeAboutHtml(projectsHtml, true)).toBe(projectsHtml);

  const blocks = [
    { status: 'ready', data: { title: 'Projects', slug: 'projects', content: projectsHtml } },
    { status: 'ready', data: { title: 'SPARCCLE', slug: 'sparccle', content: '<p>Standalone section</p>' } },
    { status: 'ready', data: { title: 'EU Scoreboard', slug: 'eu-scoreboard', content: '<p>Scoreboard section</p>' } },
    { status: 'ready', data: { title: 'Regional Focus', slug: 'regional-focus', content: '<h3>EU&nbsp;Scoreboard</h3><p>Details</p>' } },
    { status: 'unavailable' },
  ];

  const sanitizedBlocks = sanitizeAboutBlocks(blocks, false);
  expect(sanitizedBlocks).toHaveLength(2);
  expect(sanitizedBlocks[0].data.content).not.toMatch(/sparccle|eu(?:[\s-]|&nbsp;)+scoreboard/i);
  expect(sanitizedBlocks[1]).toEqual({ status: 'unavailable' });
  expect(sanitizeAboutBlocks(blocks, true)).toBe(blocks);
});
