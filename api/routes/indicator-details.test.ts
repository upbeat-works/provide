import { describe, expect, spyOn, test } from 'bun:test';
import { http, HttpResponse } from 'msw';
import { sql } from 'drizzle-orm';
import type { IndicatorDetailsResponse } from '../catalog/contracts';
import { buildIndicatorsSeedSql, parseIndicatorsYaml } from '../db/import/import-indicators';
import { api } from '../index';
import { createTestEnv, listEnvelope, server, tabulateEnvelope, testInstance } from '../test-helpers';

describe('GET /api/indicator-details/:id', () => {
  test('requires an instance', async () => {
    const res = await api.request('/api/indicator-details/Mean%20Temperature', {}, await createTestEnv());

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'instance is required' });
  });

  test('rejects an unknown instance without contacting IXMP4', async () => {
    const res = await api.request('/api/indicator-details/Mean%20Temperature?instance=unknown', {}, await createTestEnv());

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Unknown instance: unknown' });
  });

  test.each([
    ['Mean*Temperature', 'Mean%2ATemperature'],
    ['Mean?Temperature', 'Mean%3FTemperature'],
  ])('rejects the wildcard indicator ID %s before contacting IXMP4', async (id, encodedId) => {
    let sourceRequests = 0;
    server.use(
      http.post(`${testInstance.managerUrl}/token/obtain/`, () => {
        sourceRequests++;
        return HttpResponse.json({ access: 'fake-token' });
      }),
      http.patch(`${testInstance.url}/iamc/variables/`, () => {
        sourceRequests++;
        return HttpResponse.json(listEnvelope([]));
      })
    );

    const res = await api.request(`/api/indicator-details/${encodedId}?instance=${testInstance.slug}`, {}, await createTestEnv());

    expect(sourceRequests).toBe(0);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: `Invalid indicator id: ${id}` });
  });

  test('returns 404 when the selected instance does not contain the indicator', async () => {
    const res = await api.request(`/api/indicator-details/Missing?instance=${testInstance.slug}`, {}, await createTestEnv());

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Indicator not found: Missing' });
  });

  test.each([
    ['mapped indicator', '- id: Mean Temperature\n  legacyUid: terclim-mean-temperature', 'terclim-mean-temperature'],
    ['null mapping', '- id: Mean Temperature', null],
    ['no table row', '', null],
  ])('returns the CMS mapping for a %s while keeping the current indicator ID', async (_, seed, legacyUid) => {
    const env = await createTestEnv();
    await env.DB.execute(sql.raw(buildIndicatorsSeedSql(parseIndicatorsYaml(`- id: Other\n  legacyUid: unrelated\n${seed}`))));
    server.use(
      http.patch(`${testInstance.url}/iamc/variables/`, () => HttpResponse.json(listEnvelope([
        { id: 7, name: 'Mean Temperature|2011-2020 (Present Day)|Annual|Area|50th Percentile' },
      ]))),
      http.patch(`${testInstance.url}/units/`, () => HttpResponse.json(listEnvelope([{ id: 1, name: '°C' }]))),
    );

    const res = await api.request(`/api/indicator-details/Mean%20Temperature?instance=${testInstance.slug}`, {}, env);

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      id: 'Mean Temperature', legacyUid, project: testInstance.project,
      dataSources: [], spatialResolutions: [], temporalResolutions: [],
    });
  });

  test('returns the exact source-bound technical detail contract', async () => {
    const variables = [
      {
        id: 7,
        name: 'Mean Temperature|2011-2020 (Present Day)|Annual|Area|50th Percentile',
      },
      {
        id: 8,
        name: 'Mean Temperature|1981-2010|Seasonal|Point|95th Percentile',
      },
      {
        id: 9,
        name: 'Mean Temperature|1981-2010|Annual|Area|1.5 °C',
      },
    ];
    let variableFilter: unknown;
    let docsDimensionId: string | null = null;
    let unitFilter: unknown;
    let runFilter: unknown;
    let metaFilter: unknown;
    server.use(
      http.patch(`${testInstance.url}/iamc/variables/`, async ({ request }) => {
        variableFilter = await request.json();
        return HttpResponse.json(listEnvelope(variables));
      }),
      http.get(`${testInstance.url}/docs/iamc/variables/`, ({ request }) => {
        docsDimensionId = new URL(request.url).searchParams.get('dimension_id');
        if (docsDimensionId !== '7') {
          return HttpResponse.json(listEnvelope([{ id: 2, dimension__id: 99, description: 'Unrelated prose.' }]));
        }
        return HttpResponse.json(
          listEnvelope([
            {
              id: 1,
              dimension__id: 7,
              description: 'Temperature of the air near the surface. [°C]',
            },
          ])
        );
      }),
      http.patch(`${testInstance.url}/units/`, async ({ request }) => {
        unitFilter = await request.json();
        return HttpResponse.json(listEnvelope([{ id: 1, name: '°C' }]));
      }),
      http.patch(`${testInstance.url}/runs/`, async ({ request }) => {
        runFilter = await request.json();
        return HttpResponse.json(
          listEnvelope([
            {
              id: 11,
              model: { name: 'M1' },
              scenario: { name: 'Scenario 1' },
              version: 1,
              is_default: true,
            },
            {
              id: 12,
              model: { name: 'M2' },
              scenario: { name: 'Scenario 2' },
              version: 1,
              is_default: true,
            },
          ])
        );
      }),
      http.patch(`${testInstance.url}/meta/`, async ({ request }) => {
        metaFilter = await request.json();
        return HttpResponse.json(
          tabulateEnvelope(
            ['run__id', 'key', 'value'],
            [
              [11, 'Model Information', 'MESMER (Beusch et al., 2020)'],
              [11, 'References', 'Schwaab et al.'],
              [12, 'Model Information', 'MESMER (Beusch et al., 2020)'],
              [12, 'References', '-'],
              [11, 'Data Source', ' CMIP6 '],
              [12, 'Data Source', 'CMIP6'],
              [11, 'Spatial Resolution', '0.5°'],
              [12, 'Spatial Resolution', '1°'],
              [11, 'Temporal Resolution', 'Annual'],
              [12, 'Temporal Resolution', '-'],
              [12, 'Temporal Resolution', null],
              [12, 'Spatial Resolution', '  '],
            ]
          )
        );
      })
    );

    const res = await api.request(`/api/indicator-details/Mean%20Temperature?instance=${testInstance.slug}`, {}, await createTestEnv());
    const json = (await res.json()) as IndicatorDetailsResponse;

    expect(res.status).toBe(200);
    expect(json).toEqual({
      id: 'Mean Temperature',
      legacyUid: null,
      instance: testInstance.slug,
      project: testInstance.project,
      dataSources: ['CMIP6'],
      spatialResolutions: ['0.5°', '1°'],
      temporalResolutions: ['Annual'],
      unit: '°C',
      parameters: [
        {
          id: 'time',
          label: 'Time',
          options: [
            { id: 'Annual', label: 'Annual' },
            { id: 'Seasonal', label: 'Seasonal' },
          ],
        },
        {
          id: 'reference',
          label: 'Reference',
          options: [
            { id: '2011-2020 (Present Day)', label: '2011-2020 (Present Day)' },
            { id: '1981-2010', label: '1981-2010' },
          ],
        },
        {
          id: 'spatial',
          label: 'Spatial',
          options: [
            { id: 'Area', label: 'Area' },
            { id: 'Point', label: 'Point' },
          ],
        },
      ],
      models: ['MESMER (Beusch et al., 2020)'],
      sources: ['Schwaab et al.'],
      ixmp4Description: 'Temperature of the air near the surface.',
    });
    expect(variableFilter).toEqual({ name__ilike: 'Mean Temperature|*' });
    expect(docsDimensionId).toBe('7');
    expect(unitFilter).toEqual({
      iamc: {
        variable: {
          name__in: [variables[0].name, variables[1].name],
        },
      },
    });
    expect(runFilter).toEqual({
      default_only: true,
      iamc: { variable: { name__in: variables.map(({ name }) => name) } },
    });
    expect(metaFilter).toEqual({
      key__in: ['Model Information', 'References', 'Data Source', 'Spatial Resolution', 'Temporal Resolution'],
      run: { id__in: [11, 12] },
    });
    expect(json).not.toHaveProperty('uid');
    expect(json.parameters.every((parameter) => parameter.options.every((option) => !('uid' in option)))).toBe(true);
  });

  test('returns a safe 502 response and logs the selected source failure', async () => {
    const errorLog = spyOn(console, 'error').mockImplementation(() => {});
    try {
      server.use(http.post(`${testInstance.managerUrl}/token/obtain/`, () => HttpResponse.json({ upstream: 'private detail' }, { status: 503 })));

      const res = await api.request(`/api/indicator-details/Mean%20Temperature?instance=${testInstance.slug}`, {}, await createTestEnv());

      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({ error: 'Indicator source unavailable' });
      expect(errorLog).toHaveBeenCalledWith('Indicator source unavailable', {
        instance: testInstance.slug,
        errorType: 'Error',
      });
    } finally {
      errorLog.mockRestore();
    }
  });
});
