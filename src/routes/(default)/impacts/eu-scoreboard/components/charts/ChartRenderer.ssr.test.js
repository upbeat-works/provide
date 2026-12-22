import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createServer } from 'vite';

let vite;
beforeAll(async () => {
  vite = await createServer({ appType: 'custom', logLevel: 'silent', server: { hmr: false, middlewareMode: true } });
});
afterAll(async () => vite.close());

const definition = {
  chartId: 'temperature',
  title: 'Temperature',
  description: 'Values over time.',
  chartType: 'line',
  data: { variables: ['Temperature|Mean'] },
};

describe('chart renderer', () => {
  test('renders scatter points without a bubble-size legend', async () => {
    const fixture = await vite.ssrLoadModule('/src/routes/(default)/impacts/eu-scoreboard/components/charts/ChartRenderer.test.fixture.svelte');
    const result = {
      status: 'ready',
      definition: { chartId: 'education', chartType: 'scatter', data: { variables: ['Low', 'High'], x: 'Low', y: 'High' } },
      series: [{ x: { variable: 'Low', model: 'Model', unit: 'people' }, y: { variable: 'High', model: 'Model', unit: 'people' } }],
      data: [{ x: 20, y: 30 }],
    };
    const { html } = fixture.default.render({ result });
    expect(html).toMatch(/<figure\b/);
    expect(html).toContain('Low (people)');
    expect(html).toContain('High (people)');
    expect(html).not.toMatch(/role="alert"/);
  });
  test('renders a box plot with its range and median in the legend', async () => {
    const fixture = await vite.ssrLoadModule('/src/routes/(default)/impacts/eu-scoreboard/components/charts/ChartRenderer.test.fixture.svelte');
    const variable = (n) => `Temperature|Absolute Values (No Change)|Annual|Area|${n} Percentile`;
    const ref = (n) => ({ variable: variable(n), model: 'Model', unit: '°C', label: `${n} Percentile` });
    const result = {
      status: 'ready',
      definition: { chartId: 'spread', chartType: 'box_plot', data: { variables: ['5th', '50th', '95th'].map(variable), bars: ['Temperature'], value: '50th Percentile', whiskerLow: '5th Percentile', whiskerHigh: '95th Percentile' } },
      series: [{ value: ref('50th'), whiskerLow: ref('5th'), whiskerHigh: ref('95th') }],
      data: [{ value: 30, whiskerLow: 28, whiskerHigh: 33 }],
    };
    const { html } = fixture.default.render({ result });
    expect(html).toMatch(/<figure\b/);
    expect(html).toContain('5th Percentile – 95th Percentile');
    expect(html).toContain('50th Percentile');
    expect(html).toContain('°C');
    expect(html).not.toMatch(/role="alert"/);
  });
  test('renders ready results through the chart component', async () => {
    const fixture = await vite.ssrLoadModule('/src/routes/(default)/impacts/eu-scoreboard/components/charts/ChartRenderer.test.fixture.svelte');
    const result = { definition, status: 'ready', series: [{ line: { variable: 'Temperature|Mean', model: 'Source model', unit: 'K' } }], data: [{ line: [{ year: 2030, value: 2 }] }] };
    const { html } = fixture.default.render({ result });
    expect(html).toMatch(/<figure\b/);
    expect(html).toContain('About the data');
    expect(html).not.toMatch(/role="(status|alert)"/);
  });

  test('shows result-level empty and error states', async () => {
    const fixture = await vite.ssrLoadModule('/src/routes/(default)/impacts/eu-scoreboard/components/charts/ChartRenderer.test.fixture.svelte');
    const empty = fixture.default.render({ result: { definition, status: 'empty', data: [] } }).html;
    expect(empty).not.toContain('<figure>');
    expect(empty).not.toMatch(/role="alert"/);
    const error = fixture.default.render({ result: { definition, status: 'error', data: [], error: 'Service unavailable' } }).html;
    expect(error).toMatch(/role="alert"/);
    expect(error).toContain('Service unavailable');
  });

  test('breaks a range area around a missing bound', async () => {
    const fixture = await vite.ssrLoadModule('/src/lib/components/charts/layers/MultipleAreaLayer.test.fixture.svelte');
    const { html } = fixture.default.render();
    expect(html).toContain('<path');
    expect(html).not.toContain('NaN');
    expect(html.match(/M/g)).toHaveLength(2);
  });

  test.each([
    { status: 'empty', data: [] },
    { status: 'ready', data: [{ line: [{ year: 2050, value: null }] }] },
  ])('explains when an embedded chart has no values: $status', async (result) => {
    const fixture = await vite.ssrLoadModule('/src/routes/(default)/impacts/eu-scoreboard/indicators/embed.ssr.fixture.svelte');
    const { html } = fixture.default.render({ result: { definition, ...result } });
    expect(html).toMatch(/role="status"/);
    expect(html).toContain('No data is available for this selection.');
    expect(html).not.toMatch(/<figure\b/);
    expect(html).not.toMatch(/role="alert"/);
  });

  test('reports an incomplete embed URL', async () => {
    const fixture = await vite.ssrLoadModule('/src/routes/(default)/impacts/eu-scoreboard/indicators/embed.ssr.fixture.svelte');
    const incomplete = fixture.default.render({ result: undefined }).html;
    expect(incomplete).toMatch(/role="alert"/);
  });
});
