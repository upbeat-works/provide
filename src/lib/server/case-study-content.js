import { toCaseStudyLink } from '$lib/catalog/case-study-link.js';
import { loadContentBlock, loadContentValue } from '$lib/server/content-block.js';
import { loadCuration, loadFromStrapi, loadGeographies, loadIndicatorIndex, loadMethodologyScenarios } from '$utils/apis.js';
import { parse } from 'marked';
import { loadCaseStudyAvoidingTables } from '$lib/server/case-study-avoiding.js';
import { safeCaseStudyExplorerUrl } from '$lib/catalog/case-study-explorer-url.js';
import { safeCaseStudyEmbedUrl } from '$lib/catalog/case-study-embed-url.js';

export const loadCaseStudyPage = async ({ fetch, slug, signal }) => {
  const [geographies, indicatorData, caseStudyContent, caseStudyOutro] = await Promise.all([
    loadContentValue('case-study places', () => loadGeographies(fetch), { cities: [] }),
    loadContentValue('case-study indicators', () => loadIndicatorIndex(fetch), null),
    loadContentBlock('case studies', async () => {
      const studies = await loadFromStrapi(
        'case-study-dynamics',
        fetch,
        [
          `populate[CoverImage]=true`,
          `populate[MainContent][on][future-impacts.future-impacts][populate][ImpactTimeSnapshot][populate]=Image`,
          `populate[MainContent][on][future-impacts.future-impacts][populate][ImpactGeoSnapshot][populate]=Image`,
          `populate[MainContent][on][image-slider.image-slider][populate][ImageSliderPair][populate][Image1]=true`,
          `populate[MainContent][on][image-slider.image-slider][populate][ImageSliderPair][populate][Image2]=true`,
          `populate[MainContent][on][avoiding-impacts.avoiding-impacts][populate]=*`,
          `populate[MainContent][on][section.section][populate]=*`,
          `populate[MainContent][on][live-chart.live-chart][populate]=*`,
          `populate[Topics]=true`,
          `populate[Project]=true`,
          `populate[Geography]=true`,
          `populate[Scenarios]=true`,
        ].join('&')
      );
      if (!Array.isArray(studies)) throw new Error('Case studies are missing');
      return studies;
    }),
    loadContentValue(
      'case-study outro',
      async () => {
        const outro = await loadFromStrapi('case-study-outro', fetch);
        return { title: outro?.Title, text: outro?.Text ? parse(outro.Text) : null };
      },
      { unavailable: true }
    ),
  ]);
  if (caseStudyContent.status === 'unavailable') return caseStudyContent;
  const caseStudiesRaw = caseStudyContent.data;
  const indicatorIndex = indicatorData ?? { indicators: [] };
  const cities = geographies.cities ?? [];
  const indicatorIndexIncomplete = !indicatorData || Boolean(indicatorIndex.failedInstances?.length);

  const caseStudyRaw = caseStudiesRaw.find((d) => d?.Slug === slug);
  if (!caseStudyRaw) return { status: 'not-found' };

  return loadContentBlock('case-study content', async () => {
    const mainContent = caseStudyRaw.MainContent ?? [];
    const hasAvoidingImpacts = mainContent.some((content) => content?.__component === 'avoiding-impacts.avoiding-impacts');
    let avoidingResources;
    if (hasAvoidingImpacts && !indicatorIndexIncomplete) {
      avoidingResources = await loadContentValue(
        'case-study scenarios',
        async () => {
          const [curation, scenarios] = await Promise.all([loadCuration(fetch), loadMethodologyScenarios(fetch)]);
          return { curation, scenarios };
        },
        null
      );
    }

    const cityGeo = cities.find((c) => c.geoId === caseStudyRaw.Slug);
    const city = cityGeo ? { ...cityGeo, uid: caseStudyRaw.Slug } : { uid: caseStudyRaw.Slug, label: caseStudyRaw.Title ?? caseStudyRaw.Slug };

    const caseStudy = {
      city,
      title: caseStudyRaw.Title,
      abstract: caseStudyRaw.Abstract,
      authors: caseStudyRaw.Authors,
      coverImage: caseStudyRaw.CoverImage ?? null,
      publicationDate: caseStudyRaw.PublicationDate ?? null,
      topics: caseStudyRaw.Topics ?? [],
      project: caseStudyRaw.Project ?? null,
      geography: caseStudyRaw.Geography ?? null,
      scenarios: (caseStudyRaw.Scenarios ?? []).map((d) => ({
        id: d.id,
        uid: d.UID,
        label: d.Label ?? d.UID,
      })),
      mainContent: (
        await Promise.all(
          mainContent.map((c) =>
            loadContentValue(`case-study section: ${c?.__component}`, () => buildCaseStudySection(c, { indicatorIndex, indicatorIndexIncomplete, avoidingResources, fetch, slug, signal }), {
              type: 'unavailable',
              title: typeof c?.Title === 'string' ? c.Title : undefined,
            })
          )
        )
      ).filter(Boolean),
    };

    const caseStudies = await loadContentValue(
      'related case studies',
      () =>
        caseStudiesRaw.map((study) => {
          const attrs = study;
          const topics = attrs.Topics ?? [];
          return {
            id: study.id,
            title: attrs.Title,
            city: cities.find((c) => c.geoId === attrs.Slug) ?? { uid: attrs.Slug, label: attrs.Title ?? attrs.Slug },
            abstract: attrs.Abstract,
            category: topics[0]?.Title,
            image: attrs.CoverImage ?? null,
            project: attrs.Project ?? null,
          };
        }),
      []
    );

    return {
      caseStudy,
      caseStudies,
      caseStudyOutro,
      author: caseStudy.authors,
      description: caseStudy.abstract,
    };
  });
};

async function buildCaseStudySection(c, { indicatorIndex, indicatorIndexIncomplete, avoidingResources, fetch, slug, signal }) {
  const type = c.__component.split('.')[1];
  switch (type) {
    case 'avoiding-impacts':
      if (indicatorIndexIncomplete || !avoidingResources) return { type: 'unavailable', title: c.Title };
      return {
        type,
        title: c.Title,
        description: c.Description,
        explorerUrl: safeCaseStudyExplorerUrl(c.ExplorerUrl, indicatorIndex),
        data: await loadCaseStudyAvoidingTables({
          ...avoidingResources,
          dataApiUrl: import.meta.env.VITE_DATA_API_URL,
          fetch,
          geographyId: slug,
          indicatorIndex,
          section: c,
          signal,
        }),
      };
    case 'future-impacts': {
      if (indicatorIndexIncomplete) {
        return { type: 'unavailable', title: c.Title };
      }
      const resolveSnapshot = (snpsht, extra) => {
        const matches = indicatorIndex.indicators.filter((indicator) => indicator.uid === snpsht.Indicator && indicator.instance === snpsht.Instance);
        const indicator = matches.length === 1 ? matches[0] : undefined;
        return indicator ? { indicator, image: snpsht.Image, ...extra } : null;
      };
      const impactGeoSnapshots = c.ImpactGeoSnapshot.map((s) => resolveSnapshot(s, { year: s.Year })).filter(Boolean);
      const impactTimeSnapshots = c.ImpactTimeSnapshot.map((s) => resolveSnapshot(s, {})).filter(Boolean);
      if (!impactGeoSnapshots.length || !impactTimeSnapshots.length) return null;
      return {
        type,
        explorerUrl: safeCaseStudyExplorerUrl(c.ExplorerUrl, indicatorIndex),
        impactGeoDescription: c.ImpactGeoDescription,
        impactTimeDescription: c.ImpactTimeDescription,
        impactGeoSnapshots,
        impactTimeSnapshots,
      };
    }
    case 'live-chart': {
      const embedUrl = safeCaseStudyEmbedUrl(c.EmbedUrl);
      if (!embedUrl) return null;
      return {
        type,
        title: c.Title,
        description: c.Description ? parse(c.Description) : undefined,
        embedUrl,
        explorerUrl: safeCaseStudyExplorerUrl(c.ExplorerUrl, indicatorIndex),
      };
    }
    case 'image-slider':
      if (c.ImageSliderPair.some((pair) => !pair.Image1?.url || !pair.Image2?.url)) {
        return { type: 'unavailable', title: c.Title };
      }
      return {
        type,
        explorerUrl: safeCaseStudyExplorerUrl(c.ExplorerUrl, indicatorIndex),
        attributeLabel: c.AttributeLabel,
        groupingLabel: c.GroupingLabel,
        allowImageSelection: c.AllowImageSelection,
        showThumbnails: c.ShowThumbnails,
        imagePairs: c.ImageSliderPair.map((img) => ({
          image1: img.Image1,
          image2: img.Image2,
          description: img.Description?.trim(),
          attribute: { uid: img.AttributeValue?.trim(), label: img.AttributeValue?.trim() },
          group: { uid: img.GroupValue?.trim(), label: img.GroupValue?.trim() },
        })),
      };
    case 'section':
      return {
        type,
        title: c.Title,
        text: parse(c.Text ?? ''),
      };
    default:
      return { type: 'unavailable', title: c.Title };
  }
}

export const loadCaseStudyList = ({ fetch }) =>
  loadContentValue(
    'case-study list',
    async () => {
      const [geographies, caseStudies] = await Promise.all([
        loadContentValue('case-study places', () => loadGeographies(fetch), { cities: [] }),
        loadFromStrapi(
          'case-study-dynamics',
          fetch,
          ['populate[CoverImage]=true', 'populate[Topics]=true', 'populate[Project]=true', 'populate[Geography]=true', 'populate[Scenarios]=true'].join('&')
        ),
      ]);
      const cities = geographies.cities ?? [];

      return {
        caseStudies: caseStudies.map((study) => {
          const attrs = study;
          const cityGeo = cities.find((c) => c.geoId === attrs.Slug);
          const city = { uid: attrs.Slug, label: cityGeo?.label ?? attrs.Slug };
          const topics = attrs.Topics ?? [];
          return {
            city,
            abstract: attrs.Abstract,
            category: topics[0]?.Title,
            topics,
            project: attrs.Project ?? null,
            geography: attrs.Geography ?? null,
            scenarios: (attrs.Scenarios ?? []).map((d) => ({
              id: d.id,
              uid: d.UID,
              label: d.Label ?? d.UID,
            })),
            image: attrs.CoverImage ?? null,
          };
        }),
      };
    },
    { caseStudies: [], contentUnavailable: true }
  );

export function loadCaseStudyLinks(fetch) {
  return loadContentValue(
    'case-study links',
    async () => {
      const studies = await loadFromStrapi('case-study-dynamics', fetch, 'populate[CoverImage]=true&populate[Covers]=true');
      return studies.map(toCaseStudyLink);
    },
    []
  );
}
