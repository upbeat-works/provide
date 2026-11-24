import { loadContentValue } from '$lib/server/content-block.js';
import { CMS_TIMEOUT_MS } from '$lib/requests/index.js';
import { loadFromStrapi, loadMethodologyScenarios } from '$utils/apis.js';
import { generatePageTitle } from '$utils/meta.js';
import { groupBy, kebabCase } from 'lodash-es';
import { parse } from 'marked';
import { LABEL_KEY_CONCEPTS, KEY_SCENARIOPRESET_UID } from '$config';

const selectableTimeframes = [
  { uid: 2100, label: '2100' },
  { uid: 2300, label: '2300' },
];

async function loadScenarios(fetch) {
  const [technicalScenarios, descriptions] = await Promise.all([
    loadMethodologyScenarios(fetch),
    loadContentValue(
      'scenario descriptions',
      async () => {
        const rows = await loadFromStrapi('scenarios', fetch, 'fields[0]=UID&fields[1]=Description', undefined, { timeoutMs: CMS_TIMEOUT_MS });
        return new Map(rows.filter((row) => typeof row?.UID === 'string' && typeof row?.Description === 'string').map((row) => [row.UID.toLowerCase(), row.Description]));
      },
      new Map()
    ),
  ]);
  return technicalScenarios.map((scenario) => {
    const description = descriptions.get(String(scenario.uid).toLowerCase());
    if (!description) return scenario;
    return { ...scenario, description };
  });
}

function filterUniqueObjects(value, index, array) {
  return array.indexOf(value) === index;
}

function processScenarioPresets(list) {
  return list.map((preset) => {
    const { Description, scenarios, Timeframe, Title } = preset;

    const scenarioList = scenarios ?? [];
    if (scenarioList.length === 0) {
      console.warn(`No scenarios for preset ${Title}.`);
    }

    return {
      [KEY_SCENARIOPRESET_UID]: kebabCase(Title),
      description: Description ?? '',
      scenarios: scenarioList.map((scenario) => scenario.UID).filter(filterUniqueObjects),
      timeframe: parseInt(Timeframe.slice(1)), // Note: this needs to be the same variable type as the selectable timeframe uids.
      title: Title,
    };
  });
}

const loadExplainer = async ({ fetch, methodologyScenarios }) => {
  const [scenarios, presets] = await Promise.all([
    methodologyScenarios,
    loadContentValue(
      'scenario presets',
      async () => {
        const entries = await loadFromStrapi('scenario-presets', fetch);
        return { scenarioPresets: processScenarioPresets(entries) };
      },
      { scenarioPresets: [], presetsUnavailable: true }
    ),
  ]);

  return {
    entries: [],
    categories: [],
    scenarios,
    selectableTimeframes,
    defaultTimeframe: 2100,
    ...presets,
  };
};

const loadGlossary = async ({ fetch }) => {
  const data = await loadFromStrapi('glossaries', fetch, undefined, 'sort[0]=createdAt');
  const entries = await Promise.all(
    data.map((d) =>
      loadContentValue(
        'glossary definition',
        () => {
          const { Title, Category, Link, UID, Description, Abbreviation } = d;
          return {
            title: Title,
            category: Category,
            footnote: Link,
            slug: UID || kebabCase(Title),
            content: parse(Description ?? ''),
            abbreviation: Abbreviation,
          };
        },
        { unavailable: true, title: d?.Title, category: d?.Category }
      )
    )
  );

  const content = Object.entries(groupBy(entries, 'category')).map(([label, sections]) => {
    return {
      title: label,
      slug: kebabCase(label),
      sections,
    };
  });

  return {
    entries: [],
    categories: [],
    content,
    raw: entries,
  };
};

export const loadKeyTermsPage = async ({ fetch, setHeaders }) => {
  setHeaders({ 'X-Accel-Buffering': 'no' });
  const methodologyScenarios = loadScenarios(fetch);
  const glossary = loadContentValue('glossary', () => loadGlossary({ fetch }), { content: [], unavailable: true });
  const explainer = loadExplainer({ fetch, methodologyScenarios });
  glossary.catch(() => {});
  explainer.catch(() => {});
  const title = generatePageTitle(LABEL_KEY_CONCEPTS);

  return {
    entries: [],
    categories: [],
    title,
    glossary,
    explainer,
  };
};
