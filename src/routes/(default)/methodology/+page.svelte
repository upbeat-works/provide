<script>
  import SectionContent from '$src/lib/components/layouts/SectionContent.svelte';
  import ContentPageLayout from '$lib/components/layouts/ContentPageLayout.svelte';
  import { LABEL_DOCUMENTATION } from '$config';
  import { tabItems } from './tabs.js';

  export let data;

  $: sections = [
    ...data.methodology.map(({ title, slug, models, simulation, processing }) => {
      return {
        props: {
          slug,
          title,
        },
        component: SectionContent,
        content: true,
        sections: [
          {
            props: {
              slug: `${slug}-models`,
              title: models.length > 1 ? 'Models' : 'Model',
              as: 'h3'
            },
            component: SectionContent,
            sections: [...models.map(({ slug: modelSlug, title: modelTitle, description, unavailable }) => ({
              component: SectionContent,
              props: {
                slug: modelSlug,
                title: modelTitle,
                unavailable,
                content: description,
                as: 'h4',
              },
            }))],
          },
          {
            component: SectionContent,
            props: {
              slug: `${slug}-simulation`,
              title: simulation.length > 1 ? 'Model simulations' : 'Model simulation',
              as: 'h3',
            },
            sections: [...simulation.map(({ slug: simulationSlug, title: simulationTitle, description, unavailable }) => ({
              component: SectionContent,
              props: {
                slug: simulationSlug,
                title: simulationTitle,
                unavailable,
                content: description,
                as: 'h4',
              },
            }))],
          },
          {
            component: SectionContent,
            props: {
              slug: `${slug}-processing`,
              title: 'Data processing',
              as: 'h3',
            },
            sections: [...processing.map(({ slug: processingSlug, title: processingTitle, description, unavailable }) => ({
              component: SectionContent,
              props: {
                slug: processingSlug,
                title: processingTitle,
                unavailable,
                content: description,
                as: 'h4',
              },
            }))],
          },
        ],
      };
    }),
  ];
</script>

<ContentPageLayout unavailable={data.contentUnavailable} {sections} {tabItems} label={LABEL_DOCUMENTATION} title="How our data is built" intro="From models to impact definitions and processing, this section shows how the dashboard is built and how to read it." />
