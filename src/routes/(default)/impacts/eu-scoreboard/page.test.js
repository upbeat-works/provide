// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import Page from './page.test.fixture.svelte';
import { getTestScoreboard as getScoreboard } from '../../../../../test/fixtures/scoreboard.js';
import defaults from '../../../../../cms/src/api/eu-scoreboard-page/lib/defaults.json';
import { toEuScoreboardPage } from '$lib/content/eu-scoreboard-page.js';
import { load } from './+layout.js';

const { goto, invalidate } = vi.hoisted(() => ({ goto: vi.fn(), invalidate: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto, invalidate }));
vi.mock('./components/ScoreboardMap.svelte', () => import('./page-map.test.fixture.svelte'));

const sampleValues = [
  { region: 'Cyprus', value: 83.21 },
  { region: 'France', value: 57.38 },
  { region: 'Spain', value: 40.38 },
  { region: 'Greece', value: 36.44 },
  { region: 'Portugal', value: 35.04 },
  { region: 'Austria', value: 4.43 },
  { region: 'Estonia', value: 1.39 },
  { region: 'Albania', value: 99 },
  { region: 'Turkey', value: 98 },
  { region: 'Ukraine', value: 97 },
  { region: 'Moldova', value: 96 },
];

const rankingResult = (overrides = {}) => ({
  definition: getScoreboard('heat-stress').map.ranking,
  status: 'ready',
  values: sampleValues,
  metadata: {
    variable: getScoreboard('heat-stress').map.ranking.variable,
    model: 'RIME-X v1.0.0',
    unit: 'days/yr',
  },
  ...overrides,
});

beforeEach(() => {
  goto.mockClear();
  invalidate.mockClear();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    }
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const option = (uid, label = uid) => ({ uid, label });
const dataFor = (status = 'empty', ranking = rankingResult()) => {
  const data = {
    scoreboard: getScoreboard(status === 'empty' ? 'heat-stress' : 'testing'),
    scoreboardPage: toEuScoreboardPage(),
    indicators: [option('Maximum Air Temperature'), option('Mean Air Temperature')],
    scenarios: [option('CurrentPolicies')],
    regions: [option('Austria')],
    years: [option('2050')],
    selection: { indicator: option('Maximum Air Temperature'), scenario: option('CurrentPolicies'), region: option('Austria'), year: option('2050') },
    ranking,
    charts: [],
  };
  if (status === 'empty') return data;
  if (status === 'adapter-empty') {
    data.charts = [{ definition: getScoreboard('testing').charts[0], status: 'ready', data: [{ line: [{ year: 2050, value: null }] }] }];
    return data;
  }
  data.charts = [{ definition: getScoreboard('testing').charts[0], status, data: [], error: 'failed' }];
  return data;
};

test('lists the configured map indicators without loading their values', () => {
  const data = dataFor('empty');
  data.scoreboard = getScoreboard('testing');
  render(Page, { data });
  for (const definition of data.scoreboard.map.indicators) {
    expect(screen.getByText(definition.name)).toBeTruthy();
  }
});

// The filter bar is popover pickers, not native selects: open the field, then
// choose from the list it shows.
const openFilter = (field) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${field}:`) }));
const filterButton = (field) => screen.queryByRole('button', { name: new RegExp(`^${field}:`) });
const chooseOption = (label) => fireEvent.click(screen.getByRole('button', { name: label }));

const rankingRows = () => [...screen.getByRole('heading', { name: 'EU Scoreboard' }).closest('div').parentElement.querySelectorAll('ol li')];

test('shows a five-country ranking from API values and passes configured bin classes to the map', () => {
  render(Page, { data: dataFor('empty') });
  const map = screen.getByRole('img', { name: 'Mock country map' });
  const values = JSON.parse(map.dataset.values);
  const classes = JSON.parse(map.dataset.classes);
  expect(Number(map.dataset.classCount)).toBe(4);
  expect(classes.map(({ range }) => range)).toEqual(['≤2', '2–6', '6–23', '>23']);
  expect(screen.getByText('Heat stress (days/yr)')).toBeTruthy();
  expect(screen.getByText('≤2')).toBeTruthy();
  expect(screen.getByText('>23')).toBeTruthy();
  const rows = rankingRows();
  expect(rows).toHaveLength(5);
  expect(rows.map((row) => row.querySelector('a').textContent)).toEqual(['Cyprus', 'France', 'Spain', 'Greece', 'Portugal']);
  expect(rows[0].textContent).toContain('83.2');
  for (const row of rows) {
    const link = row.querySelector('a');
    const value = values.find(({ label }) => label === link.textContent);
    expect(value).toBeTruthy();
    const url = new URL(link.href);
    expect(url.searchParams.get('region')).toBe(value.label);
    expect(url.searchParams.get('indicator')).toBe('High Heat Risk');
    expect(url.searchParams.get('sector')).toBe('heat-stress');
    expect(url.searchParams.get('scenario')).toBe('CurrentPolicies');
    expect(url.searchParams.get('year')).toBe('2050');
  }
});

test('loads real ranking data from the same-origin endpoint and retries on failure', async () => {
  const fetcher = vi.fn()
    .mockRejectedValueOnce(new Error('network'))
    .mockResolvedValueOnce(Response.json(rankingResult()));
  vi.stubGlobal('fetch', fetcher);

  const data = { ...dataFor('empty'), ranking: undefined };
  data.selection.year = option('2075');
  render(Page, { data });

  expect(screen.getByRole('status').textContent).toContain('Loading ranking data');
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Ranking data could not be loaded.'));
  expect(fetcher).toHaveBeenCalledWith(
    '/app/scoreboard/ranking?sector=heat-stress&scenario=CurrentPolicies&year=2075',
    { signal: expect.any(AbortSignal) }
  );

  await fireEvent.click(screen.getByRole('button', { name: 'Retry ranking' }));
  await waitFor(() => expect(rankingRows()).toHaveLength(5));
  expect(rankingRows()[0].querySelector('a').textContent).toBe('Cyprus');
});

test('shows an empty message when the selection has no ranking rows', () => {
  render(Page, { data: dataFor('empty', rankingResult({ status: 'empty', values: [], metadata: null })) });
  expect(screen.getByRole('status').textContent).toContain('No ranking data for this selection.');
  expect(JSON.parse(screen.getByRole('img', { name: 'Mock country map' }).dataset.values)).toEqual([]);
});

test('shows unavailable without fetching when the sector omits map.ranking', () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  const data = { ...dataFor('empty'), ranking: undefined };
  const { ranking: _omitted, ...mapWithoutRanking } = data.scoreboard.map;
  data.scoreboard = { ...data.scoreboard, map: mapWithoutRanking };

  render(Page, { data });
  expect(screen.getByRole('status').textContent).toContain('Ranking data is not available for this sector.');
  expect(fetcher).not.toHaveBeenCalled();
});

test('prefers fresh topic definition bins over stale bins carried on a cached ranking payload', () => {
  const data = dataFor('empty', rankingResult({ definition: { ...getScoreboard('heat-stress').map.ranking, bins: [1, 5, 10] } }));
  data.scoreboard = {
    ...data.scoreboard,
    map: { ...data.scoreboard.map, ranking: { ...data.scoreboard.map.ranking, bins: [2, 6, 23] } },
  };

  render(Page, { data });
  const classes = JSON.parse(screen.getByRole('img', { name: 'Mock country map' }).dataset.classes);
  expect(classes.map(({ range }) => range)).toEqual(['≤2', '2–6', '6–23', '>23']);
});

test('ignores a stale ranking response when filters change while a request is in flight', async () => {
  let resolveFirst;
  let resolveSecond;
  const fetcher = vi.fn((url) => {
    if (url.includes('year=2030')) return new Promise((resolve) => { resolveFirst = resolve; });
    if (url.includes('year=2100')) return new Promise((resolve) => { resolveSecond = resolve; });
    return Promise.reject(new Error(`Unexpected url ${url}`));
  });
  vi.stubGlobal('fetch', fetcher);

  const initial = { ...dataFor('empty'), ranking: undefined };
  initial.selection = { ...initial.selection, year: option('2030') };
  const { rerender } = render(Page, { data: initial });

  await waitFor(() => expect(resolveFirst).toBeTypeOf('function'));

  const updated = { ...dataFor('empty'), ranking: undefined };
  updated.selection = { ...updated.selection, year: option('2100') };
  await rerender({ data: updated });
  await waitFor(() => expect(resolveSecond).toBeTypeOf('function'));

  resolveSecond(Response.json(rankingResult({ values: [{ region: 'Spain', value: 75 }] })));
  await waitFor(() => expect(rankingRows().map((row) => row.querySelector('a').textContent)).toEqual(['Spain']));

  resolveFirst(Response.json(rankingResult({ values: [{ region: 'Finland', value: 1 }] })));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(rankingRows().map((row) => row.querySelector('a').textContent)).toEqual(['Spain']);
});

test('refetches once without rendering stale data when a cached ranking payload came from a different variable or unit', async () => {
  const freshDefinition = {
    variable: 'Updated Ranking Variable',
    unit: 'days/yr',
    bins: [2, 6, 23],
  };
  let resolveRetry;
  const fetcher = vi.fn()
    .mockResolvedValueOnce(
      Response.json(
        rankingResult({
          definition: { variable: 'Stale Ranking Variable', unit: '°C', bins: [10, 20, 30] },
          values: [{ region: 'Finland', value: 12 }],
          metadata: { variable: 'Stale Ranking Variable', model: 'RIME-X', unit: '°C' },
        })
      )
    )
    .mockImplementationOnce(() => new Promise((resolve) => { resolveRetry = resolve; }));
  vi.stubGlobal('fetch', fetcher);

  const data = { ...dataFor('empty'), ranking: undefined };
  data.selection = { ...data.selection, year: option('2040') };
  data.scoreboard = {
    ...data.scoreboard,
    map: { ...data.scoreboard.map, ranking: freshDefinition },
  };
  const { rerender } = render(Page, { data });

  await waitFor(() => expect(resolveRetry).toBeTypeOf('function'));
  expect(screen.getByRole('status').textContent).toContain('Loading ranking data');
  expect(screen.queryByRole('link', { name: 'Finland' })).toBeNull();
  expect(screen.queryByText('Heat stress (°C)')).toBeNull();

  resolveRetry(
    Response.json(
      rankingResult({
        definition: freshDefinition,
        values: [{ region: 'Spain', value: 45 }],
        metadata: { variable: freshDefinition.variable, model: 'RIME-X', unit: 'days/yr' },
      })
    )
  );
  await waitFor(() => expect(rankingRows().map((row) => row.querySelector('a').textContent)).toEqual(['Spain']));
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(screen.getByText('Heat stress (days/yr)')).toBeTruthy();

  // A new rankingDefinition object with identical variable/unit/model (e.g. bins-only update)
  // updates the legend classes reactively without re-fetching.
  const cloned = {
    ...data,
    scoreboard: {
      ...data.scoreboard,
      map: { ...data.scoreboard.map, ranking: { ...freshDefinition, bins: [5, 15, 30] } },
    },
  };
  await rerender({ data: cloned });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(JSON.parse(screen.getByRole('img', { name: 'Mock country map' }).dataset.classes).map(({ range }) => range)).toEqual([
    '≤5', '5–15', '15–30', '>30',
  ]);
});

test('pages through the whole ranking from the arrows at its foot', async () => {
  render(Page, { data: dataFor('empty') });
  const first = rankingRows().map((row) => row.querySelector('a').textContent);
  expect(first).toHaveLength(5);
  const previous = screen.getByRole('button', { name: 'Previous countries' });
  const next = screen.getByRole('button', { name: 'Next countries' });
  // Nowhere to go back to on the first page.
  expect(previous.disabled).toBe(true);
  expect(next.disabled).toBe(false);

  await fireEvent.click(next);
  const second = rankingRows().map((row) => row.querySelector('a').textContent);
  expect(second).not.toEqual(first);
  expect(previous.disabled).toBe(false);
  // Seven valid countries with pageSize 5 clamps the second page offset to 2 (ranks 3..7).
  expect(rankingRows()[0].textContent).toContain('3');

  await fireEvent.click(previous);
  expect(rankingRows().map((row) => row.querySelector('a').textContent)).toEqual(first);
});

test('stops at the end of the ranking rather than paging past it', async () => {
  render(Page, { data: dataFor('empty') });
  const next = screen.getByRole('button', { name: 'Next countries' });
  for (let i = 0; i < 20 && !next.disabled; i++) await fireEvent.click(next);
  expect(next.disabled).toBe(true);
  expect(rankingRows().length).toBeGreaterThan(0);
  expect(rankingRows().length).toBeLessThanOrEqual(5);
});

test('ranks only countries covered by the shared boundary list', async () => {
  render(Page, { data: dataFor('empty') });
  const labels = [];
  const next = screen.getByRole('button', { name: 'Next countries' });
  while (true) {
    labels.push(...rankingRows().map((row) => row.querySelector('a').textContent));
    if (next.disabled) break;
    await fireEvent.click(next);
  }

  expect(labels).toContain('Austria');
  expect(labels).not.toContain('Albania');
  expect(labels).not.toContain('Turkey');
  expect(labels).not.toContain('Ukraine');
  expect(labels).not.toContain('Moldova');
});

test('reverses the ranking from the sort control, keeping each country its rank', async () => {
  render(Page, { data: dataFor('empty') });
  const sort = screen.getByRole('button', { name: 'Highest risk countries' });
  const highest = rankingRows().map((row) => row.querySelector('a').textContent);
  const topRank = rankingRows()[0].textContent.trim().split(/\s+/)[0];

  await fireEvent.click(sort);
  expect(screen.getByRole('button', { name: 'Lowest ranked countries' })).toBeTruthy();
  const lowest = rankingRows().map((row) => row.querySelector('a').textContent);
  expect(lowest).not.toEqual(highest);
  // The other end of the same order, so the ranks are the ranking's last ones.
  expect(rankingRows()[0].textContent.trim().split(/\s+/)[0]).not.toBe(topRank);
  // And it starts at that end's top rather than part-way down.
  expect(screen.getByRole('button', { name: 'Previous countries' }).disabled).toBe(true);

  await fireEvent.click(screen.getByRole('button', { name: 'Lowest ranked countries' }));
  expect(rankingRows().map((row) => row.querySelector('a').textContent)).toEqual(highest);
});

test('leaves the ranking card clickable under the full-width button laid over the map', () => {
  render(Page, { data: dataFor('empty') });
  // The strip that centres "How to read this scoreboard" spans the map, and sits
  // over the card's controls; only the button itself may take clicks.
  const strip = screen.getByRole('link', { name: /How to read this scoreboard/ }).parentElement;
  expect(strip.className).toContain('pointer-events-none');
  expect(screen.getByRole('link', { name: /How to read this scoreboard/ }).className).toContain('pointer-events-auto');
});

test('selection changes keep the sector and request new API-backed data', async () => {
  render(Page, { data: dataFor('empty'), url: new URL('http://localhost/impacts/eu-scoreboard?sector=heat-stress') });
  await openFilter('Scenario');
  await chooseOption('CurrentPolicies');
  const url = goto.mock.calls[0][0];
  expect(url.searchParams.get('sector')).toBe('heat-stress');
  expect(url.searchParams.get('scenario')).toBe('CurrentPolicies');
});

test('indicator links carry the resolved selection', () => {
  render(Page, { data: dataFor('empty') });
  const link = screen.getByRole('link', { name: /Explore Heat stress indicators/ });
  const url = new URL(link.href);
  expect(url.searchParams.get('sector')).toBe('heat-stress');
  expect(url.searchParams.get('region')).toBe('Austria');
  expect(url.searchParams.get('indicator')).toBe('Maximum Air Temperature');
  expect(url.searchParams.get('year')).toBe('2050');
});

test.each(['Indicators', /Explore Heat stress indicators/])('links follow changed filters: %s', async (name) => {
  const data = dataFor('empty');
  const { rerender } = render(Page, { data });
  await rerender({
    data: { ...data, years: [option('2060')], selection: { ...data.selection, year: option('2060') } },
    url: new URL('http://localhost/impacts/eu-scoreboard?sector=heat-stress&scenario=CurrentPolicies&region=AT11&year=2060'),
  });
  expect(new URL(screen.getByRole('link', { name }).href).searchParams.get('year')).toBe('2060');
});

test('the overview index links to each explanatory section', () => {
  const { container } = render(Page, { data: dataFor('empty') });
  const index = screen.getByText('Index').closest('nav');
  const links = [...index.querySelectorAll('a')];

  expect(links).toHaveLength(4);
  for (const link of links) {
    const target = new URL(link.href).hash.slice(1);
    expect(container.querySelector(`#${target}`)).toBeTruthy();
  }
});

describe('scoreboard explanations', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_CMS_URL', 'https://cms.example.test');
    vi.stubEnv('VITE_CMS_URL_INTERNAL', 'http://cms.internal.test');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  async function loadPage(fetch) {
    const { load } = await import('./+page.server.js');
    const { scoreboardPage } = await load({ fetch });
    return { ...dataFor(), scoreboardPage };
  }

  test('links edited headings to stable anchors and keeps the selected topic in the indicator link', async () => {
    const entry = {
      Overview: { Eyebrow: 'Overview', Heading: 'Compare countries', Description: 'Choose a country.' },
      Method: { Heading: 'Scoring', NoteTitle: 'Units', NoteText: 'Compare like with like.' },
      Scenarios: {
        Heading: 'Emissions',
        Description: 'Choose a pathway.',
        Reference: { Tag: 'Baseline', Title: 'Policies' },
        Low: { Title: 'Lower emissions' },
        Mid: { Title: 'Medium emissions' },
        High: { Title: 'Higher emissions', Description: 'Upper range.' },
      },
      MoreData: { IndexLabel: 'Details', Heading: 'More on {hazard}', LinkLabel: 'See {hazard}', Hint: 'Choose a row.' },
    };
    const data = await loadPage(async () => Response.json({ data: entry }));
    const { rerender } = render(Page, { data });
    for (const [label, slug, heading = label] of [
      ['Compare countries', 'what-the-scoreboard-shows'],
      ['Scoring', 'how-the-score-is-built'],
      ['Emissions', 'scenarios-explained'],
      ['Details', 'indicators', 'More on Heat stress'],
    ]) {
      expect(screen.getByRole('link', { name: label }).hash).toBe(`#${slug}`);
      expect(screen.getByRole('heading', { name: heading }).closest('section').id).toBe(slug);
    }
    for (const text of ['Overview', 'Choose a country.', 'Units', 'Compare like with like.', 'Choose a pathway.', 'Baseline', 'Upper range.', 'Choose a row.']) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getAllByRole('heading', { level: 3 }).map((node) => node.textContent)).toEqual([
      'Policies', 'Lower emissions', 'Medium emissions', 'Higher emissions',
    ]);
    const link = screen.getByRole('link', { name: 'See Heat stress' });
    expect(new URL(link.href).searchParams.get('sector')).toBe('heat-stress');
    await rerender({ data: { ...data, scoreboard: { ...data.scoreboard, sector: { uid: 'flood', label: 'Flood risk' } } } });
    expect(screen.getByRole('heading', { name: 'More on Flood risk' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See Flood risk' })).toBeTruthy();
  });

  test('fills in missing fields and cards independently and displays editor input as plain text', async () => {
    const text = '<img src=x onerror=alert(1)> & [more](javascript:alert(1))';
    const entry = {
      Overview: { Heading: '   ', Description: text },
      Method: { Description: 'A different scale', NoteTitle: null },
      Scenarios: { Low: { Tag: 'Lower', Description: [] }, High: { Title: 'Upper estimate' } },
      MoreData: { Heading: {}, LinkLabel: '' },
    };
    const data = await loadPage(async () => Response.json({ data: entry }));
    render(Page, { data });
    expect(screen.getByText(text).children).toHaveLength(0);
    for (const value of ['A different scale', defaults.Method.NoteTitle, defaults.Method.NoteText, 'Lower', defaults.Scenarios.Low.Description]) {
      expect(screen.getByText(value)).toBeTruthy();
    }
    for (const name of [
      defaults.Overview.Heading,
      defaults.Scenarios.Reference.Title,
      defaults.Scenarios.Low.Title,
      defaults.Scenarios.Mid.Title,
      'Upper estimate',
      'Heat stress indicators for Europe and individual countries',
    ]) {
      expect(screen.getByRole('heading', { name })).toBeTruthy();
    }
    expect(screen.getByRole('link', { name: 'Explore Heat stress indicators' })).toBeTruthy();
  });

  test.each([
    ['is offline', () => Promise.reject(new TypeError('offline'))],
    ['times out', () => Promise.reject(new DOMException('Timed out', 'TimeoutError'))],
    ['returns an error', async () => new Response(null, { status: 503 })],
    ['returns no page', async () => Response.json({ data: null })],
    ['returns an empty page', async () => Response.json({ data: {} })],
  ])('keeps the explanations and indicator link when Strapi %s', async (_label, respond) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetch = vi.fn(respond);
    render(Page, { data: await loadPage(fetch) });
    expect(fetch).toHaveBeenCalledOnce();
    for (const section of Object.values(defaults)) {
      expect(screen.getByText(section.Description)).toBeTruthy();
    }
    expect(screen.getByText(defaults.Method.NoteText)).toBeTruthy();
    for (const key of ['Reference', 'Low', 'Mid', 'High']) {
      expect(screen.getByRole('heading', { name: defaults.Scenarios[key].Title })).toBeTruthy();
    }
    expect(screen.getByRole('link', { name: defaults.MoreData.IndexLabel }).hash).toBe('#indicators');
    expect(screen.getByRole('link', { name: 'Explore Heat stress indicators' })).toBeTruthy();
  });
});

test('view tabs add the resolved default country and keep the indicator', () => {
  render(Page, { data: dataFor('error'), url: new URL('http://localhost/impacts/eu-scoreboard?sector=testing') });
  const indicators = screen.getByRole('link', { name: 'Indicators' });
  const url = new URL(indicators.href);
  expect(url.searchParams.get('scenario')).toBe('CurrentPolicies');
  expect(url.searchParams.get('region')).toBe('Austria');
  expect(url.searchParams.get('indicator')).toBe('Maximum Air Temperature');
  expect(url.searchParams.get('year')).toBe('2050');
});

test('view tabs retain a valid country', () => {
  const data = dataFor('empty');
  data.selection.region = option('France');
  render(Page, {
    data,
    url: new URL(
      'http://localhost/impacts/eu-scoreboard?sector=heat-stress&indicator=Maximum%20Air%20Temperature&scenario=CurrentPolicies&region=France&year=2050'
    ),
  });

  expect(new URL(screen.getByRole('link', { name: 'Indicators' }).href).searchParams.get('region')).toBe('France');
});

test('sector choices come from server-loaded scoreboard data', async () => {
  const data = dataFor('empty');
  data.scoreboard = {
    ...data.scoreboard,
    sector: { uid: 'custom', label: 'Custom' },
    sectors: [{ uid: 'custom', label: 'Custom' }],
  };
  render(Page, { data });
  expect(filterButton('Topic').textContent).toContain('Custom');
  await openFilter('Topic');
  expect(screen.getAllByRole('button', { name: 'Custom' })).toHaveLength(1);
});

test('puts Geography before Topic, Scenario and Year', () => {
  render(Page, { data: dataFor('empty') });
  const fields = screen.getAllByRole('button', { name: /^(Geography|Topic|Scenario|Year):/ });
  expect(fields.map((button) => button.getAttribute('aria-label'))).toEqual([
    'Geography: Europe', 'Topic: Heat stress', 'Scenario: CurrentPolicies', 'Year: 2050',
  ]);
});

test('opens an unscored country polygon using the shared country list', async () => {
  render(Page, { data: dataFor('empty') });

  await fireEvent.click(screen.getByRole('button', { name: 'Select Malta' }));

  expect(goto).toHaveBeenCalledOnce();
  expect(new URL(goto.mock.calls[0][0], 'http://localhost').searchParams.get('region')).toBe('Malta');
});

test('country navigation from ranking resets a previously selected indicator', async () => {
  const scoreboard = getScoreboard('testing', 'Mean Air Temperature');
  const data = {
    ...load({
      data: { scoreboard },
      url: new URL('http://localhost/impacts/eu-scoreboard?sector=testing&indicator=Mean%20Air%20Temperature&scenario=1.5C&region=Austria&year=2100'),
    }),
    scoreboardPage: toEuScoreboardPage(),
    ranking: rankingResult({ definition: scoreboard.map.ranking }),
  };
  render(Page, { data });

  await fireEvent.click(screen.getByRole('button', { name: 'Select Malta' }));

  const mapUrl = new URL(goto.mock.calls[0][0], 'http://localhost');
  const rankingLink = rankingRows()[0].querySelector('a');
  for (const [url, country] of [[mapUrl, 'Malta'], [new URL(rankingLink.href), rankingLink.textContent]]) {
    const destination = load({ data: { scoreboard }, url });
    expect(destination.selection.indicator.uid).toBe('Maximum Air Temperature');
    expect(destination.selection.region.uid).toBe(country);
    expect(destination.selection.scenario.uid).toBe('1.5C');
    expect(destination.selection.year.uid).toBe('2100');
    expect(url.searchParams.get('sector')).toBe('testing');
  }
});

test('opens indicators from the geography selector', async () => {
  render(Page, { data: dataFor('empty'), url: new URL('http://localhost/impacts/eu-scoreboard?sector=heat-stress&scenario=CurrentPolicies&year=2050') });
  await openFilter('Geography');
  await chooseOption('Austria');
  const url = goto.mock.calls[0][0];
  expect(url.pathname).toBe('/impacts/eu-scoreboard/indicators');
  expect(url.searchParams.get('region')).toBe('Austria');
  expect(url.searchParams.get('year')).toBe('2050');
});

test('lists Europe once in the geography selector without extra section headers', async () => {
  render(Page, { data: dataFor('empty') });
  await openFilter('Geography');
  expect(screen.getAllByRole('button', { name: 'Europe' })).toHaveLength(1);
  expect(screen.queryByRole('button', { name: /All countries/i })).toBeNull();
  expect(screen.queryByText(/^View (scoreboard ranking|all countries)$/i)).toBeNull();
  expect(screen.queryByText(/^Explore indicators$/i)).toBeNull();
  expect(screen.queryByText(/Adds the Indicator filter/i)).toBeNull();

  const search = screen.getByPlaceholderText('Search geography');
  const europe = screen.getByRole('button', { name: 'Europe' });
  expect(search.compareDocumentPosition(europe) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(europe.closest('ul').querySelectorAll('button')[0]).toBe(europe);
});

test.each(['', '#preview=draft'])('ranking navigation resets geography and keeps the other choices: %s', (hash) => {
  const data = dataFor('empty');
  data.selection.region = option('France');
  render(Page, { data, url: new URL(`http://localhost/impacts/eu-scoreboard/indicators?sector=heat-stress&region=France${hash}`) });
  const url = new URL(screen.getByRole('link', { name: 'Ranking' }).href);
  const result = load({ data, url });
  expect(result.selection.region).toEqual({ uid: 'all', label: 'Europe' });
  expect(url.searchParams.has('region')).toBe(false);
  expect(url.searchParams.get('sector')).toBe('heat-stress');
  expect(url.searchParams.get('scenario')).toBe('CurrentPolicies');
  expect(url.searchParams.get('year')).toBe('2050');
  expect(url.hash).toBe('');
});

test.each([
  ['all', ['Normal chart', 'Europe-only chart'], ['Country-only chart']],
  ['Austria', ['Normal chart', 'Country-only chart'], ['Europe-only chart']],
])('filters overview chart anchor links for region %s so no dead anchors are listed', (region, visibleTitles, hiddenTitles) => {
  const base = getScoreboard('testing').charts[0];
  const charts = [
    { ...base, chartId: 'normal-chart', title: 'Normal chart' },
    { ...base, chartId: 'country-only-chart', title: 'Country-only chart', hideInEuropeView: true },
    { ...base, chartId: 'europe-only-chart', title: 'Europe-only chart', showOnlyInEuropeView: true },
  ];
  const data = dataFor('empty');
  data.scoreboard = { ...data.scoreboard, charts };
  data.selection.region = option(region, region === 'all' ? 'Europe' : region);
  render(Page, {
    data,
    url: new URL(`http://localhost/impacts/eu-scoreboard?sector=heat-stress&region=${region}`),
  });
  for (const title of visibleTitles) {
    expect(screen.getByRole('link', { name: title })).toBeTruthy();
  }
  for (const title of hiddenTitles) {
    expect(screen.queryByRole('link', { name: title })).toBeNull();
  }
});
