'use strict';

const { CMS_LOCALE } = require('../../../lib/english-locale');

const UID = 'api::landing-project-page.landing-project-page';
const PARTNER_SECTION_UID = 'api::landing-partner-section.landing-partner-section';
const SEED_STORE = { type: 'core', name: 'landing-project-pages', key: 'initial-content' };

const DEFAULT_PARTNER_LABELS = {
  Eyebrow: 'CONSORTIUM',
  CoordinatorLabel: 'COORDINATOR',
  MobileInitialCount: 5,
  ShowAllLabel: 'Show all {count} partners',
  ShowFewerLabel: 'Show fewer partners',
};

const LANDING_PROJECT_PAGES = [
  {
    Slug: 'provide',
    Title: 'PROVIDE',
    ThemePreset: 'provide',
    HeroLogoUrl: '/img/provide-logo-white.png',
    LogoUrl: '/img/provide-logo.png',
    Hero: {
      Title: 'PROVIDE’s contribution to the Climate Risk Dashboard',
      Intro: [
        'The [PROVIDE](https://www.provide-h2020.eu/) project aimed to better understand and illustrate the potential environmental and economic impacts that would result from overshooting the 1.5°C temperature goal set out in the Paris Agreement, to better equip researchers and adaptation practitioners.',
        'Moving beyond a limited set of climate scenarios, the PROVIDE approach allows users to make impact thresholds the starting point for analysis and adaptation planning.',
      ].join('\n\n'),
      LogoAlt: 'PROVIDE',
      LogoSize: 'sm',
    },
    LearnAbout: {
      Heading: 'Learn about',
      LogoAlt: 'PROVIDE',
      Intro: {
        Text: [
          '[PROVIDE](https://www.provide-h2020.eu/) delivers innovative, integrative climate services on the impacts of overshoot scenarios, from global to regional levels, to inform adaptation.',
          'The Climate Risk Dashboard grew out of PROVIDE. It lets users assess the risk of crossing systemic thresholds, such as glacier melt, from local to global scales.',
        ].join('\n\n'),
        LinkLabel: 'About PROVIDE on the dashboard',
        LinkUrl: '/about#projects',
      },
      Highlights: {
        Text: '',
        Items: [
          {
            Title: 'Overshoot information for adaptation',
            Description: 'Scenarios of overshoot and their impacts, made available for adaptation planning through an online tool.',
          },
          {
            Title: 'Thresholds first',
            Description: 'Abrupt or irreversible shifts and the limits of adaptation as the starting point for analysis.',
          },
          {
            Title: 'Overshoot-proofed adaptation',
            Description: 'An assessment of the need for overshoot-proofed adaptation strategies at EU level and in four iconic regions.',
          },
        ],
        LinkLabel: 'View methodology',
        LinkUrl: '/methodology',
      },
    },
    Scenarios: {
      Eyebrow: 'PATHWAYS',
      Heading: 'Scenarios explained',
      Description:
        'PROVIDE uses a set of 10 emission scenarios that cover a wide range of near-term warming, peak warming and overshoot outcomes. They draw on the IPCC AR6 Illustrative Mitigation Pathways and on SSP-based scenarios, including the high-overshoot SSP5-3.4-OS, plus a stylised pathway in which warming is held at 1.5 °C. Together they span outcomes from current policies to pathways consistent with the Paris Agreement. To assess long-term and overshoot impacts, they are extended to 2300, either stabilising warming or bringing it back down to 1.5 °C, 1 °C or close to pre-industrial levels.',
      LinkLabel: 'Learn more about the PROVIDE scenarios',
      LinkUrl: '/methodology/key-terms#scenarios',
      ImageUrl: '/img/projects/provide-scenarios-chart.svg',
      ImageAlt: 'Global mean temperature in °C across PROVIDE emission scenarios from 2030 to 2090',
      ShowPlaceholder: false,
    },
    Explorer: {
      Enabled: true,
      Heading: 'Explore climate impacts through the PROVIDE project variables',
      Subheading: 'See how different levels of climate action will lead to different climate impacts for countries, cities, and more.',
    },
    Tools: {
      Heading: 'Explore the tools developed under PROVIDE',
      Cards: [
        {
          Key: 'avoid',
          Path: '/impacts/avoid',
          ImageUrl: '/img/emission-scenarios.png',
          ImageAlt: 'Chart showing compatible scenarios and impact levels',
          ImageFit: 'contain',
          LogoUrl: '/img/provide-logo.png',
          LogoAlt: 'PROVIDE',
          Description: 'Avoiding future impacts explores which scenarios minimise the risk from certain impacts in cities and their rural surroundings.',
          Project: 'Provide',
          Geography: 'Cities',
          DataSource: 'CMIP6',
        },
      ],
    },
    CaseStudies: {
      Heading: 'PROVIDE case studies',
      Description: 'Learn how to use climate data for overshoot-risk-informed adaptation in three cities.',
      ViewAllLabel: 'View all ↗',
      UseCmsCaseStudies: true,
      ProjectFilter: '',
      Cards: [
        {
          Uid: 'nassau',
          Title: 'Nassau',
          Category: 'Adaptation',
          Abstract: 'Potential and limits of nature-based solutions to adapt to heat.',
          ImageUrl: '/img/projects/case-study-nassau.jpg',
          Href: '/case-studies/nassau',
          PreserveTitleCase: true,
        },
        {
          Uid: 'lisbon',
          Title: 'Lisbon',
          Category: 'Adaptation',
          Abstract: 'Potential and limits of greening for adaptation.',
          ImageUrl: '/img/projects/case-study-lisbon.jpg',
          Href: '/case-studies/lisbon',
          PreserveTitleCase: true,
        },
        {
          Uid: 'islamabad',
          Title: 'Islamabad',
          Category: 'Adaptation',
          Abstract: 'Adaptation needs, and the effectiveness of nature-based solutions.',
          ImageUrl: '/img/projects/case-study-islamabad.jpg',
          Href: '/case-studies/islamabad',
          PreserveTitleCase: true,
        },
      ],
    },
    Partners: {
      ...DEFAULT_PARTNER_LABELS,
      Heading: 'The PROVIDE partners',
      Summary: '17 research institutions and climate-service providers, coordinated by Humboldt-Universität zu Berlin.',
      LinkLabel: 'More on provide-h2020.eu ↗',
      LinkUrl: 'https://www.provide-h2020.eu/',
      Coordinator: { Name: 'HU Berlin', FullName: 'Humboldt-Universität zu Berlin', Country: 'GERMANY', Order: 0 },
      Partners: [
        { Name: 'Climate Analytics', FullName: 'Climate Analytics', Country: 'GERMANY', Order: 1 },
        { Name: 'VITO', FullName: 'Vlaamse Instelling voor Technologisch Onderzoek', Country: 'BELGIUM', Order: 2 },
        { Name: 'BUUR', FullName: 'BUUR, part of Sweco', Country: 'BELGIUM', Order: 3 },
        { Name: 'CICERO', FullName: 'Center for International Climate Research', Country: 'NORWAY', Order: 4 },
        { Name: 'CEA-LSCE', FullName: 'Laboratoire des Sciences du Climat et de l’Environnement', Country: 'FRANCE', Order: 5 },
        { Name: 'FCiências.ID', FullName: 'Associação para a Investigação e Desenvolvimento de Ciências', Country: 'PORTUGAL', Order: 6 },
        { Name: 'WCS', FullName: 'Weather and Climate Services Limited', Country: 'PAKISTAN', Order: 7 },
        { Name: 'ETH Zürich', FullName: 'Eidgenössische Technische Hochschule Zürich', Country: 'SWITZERLAND', Order: 8 },
        { Name: 'Uni Bern', FullName: 'Universität Bern', Country: 'SWITZERLAND', Order: 9 },
        { Name: 'Imperial', FullName: 'Imperial College London', Country: 'UNITED KINGDOM', Order: 10 },
        { Name: 'Uni Innsbruck', FullName: 'Universität Innsbruck', Country: 'AUSTRIA', Order: 11 },
        { Name: 'UEA', FullName: 'University of East Anglia', Country: 'UNITED KINGDOM', Order: 12 },
        { Name: 'ARTTIC', FullName: 'ARTTIC Innovation', Country: 'GERMANY', Order: 13 },
        { Name: 'Nordlandsforskning', FullName: 'Nordland Research Institute', Country: 'NORWAY', Order: 14 },
        { Name: 'UBC', FullName: 'University of British Columbia', Country: 'CANADA', Order: 15 },
        { Name: 'Uni Hamburg', FullName: 'Universität Hamburg', Country: 'GERMANY', Order: 16 },
      ],
    },
  },
  {
    Slug: 'sparccle',
    Title: 'SPARCCLE',
    ThemePreset: 'sparccle',
    HeroLogoUrl: '/img/sparccle-logo-white.svg',
    LogoUrl: '/img/projects/sparccle-logo.svg',
    Hero: {
      Title: 'Sparccle’s contribution to the Climate Risk Dashboard',
      Intro: 'Explore stress-test scenarios, compare EU-wide risk indicators and find evidence co-developed with policymakers, scientists and civil society.',
      LogoAlt: 'SPARCCLE',
      LogoSize: 'lg',
    },
    LearnAbout: {
      Heading: 'Learn about',
      LogoAlt: 'SPARCCLE',
      Intro: {
        Text: [
          '[SPARCCLE](https://sparccle.eu/) is a Horizon Europe project that co-develops climate modelling tools with policymakers, scientists and civil society to reduce risks and build resilience in Europe.',
          'It extends stress-testing from finance to other sectors and improves models such as PRIMES, GEM-E3, GLOBIOM-G4M and IMAGE to cover climate impacts, vulnerabilities, monetised damages and adaptation.',
        ].join('\n\n'),
        LinkLabel: 'About SPARCCLE on the dashboard',
        LinkUrl: '/about#projects',
      },
      Highlights: {
        Text: '',
        Items: [
          {
            Title: 'Overshoot information for adaptation',
            Description: 'Scenarios of overshoot and their impacts, made available for adaptation planning through an online tool.',
          },
          {
            Title: 'Thresholds first',
            Description: 'Abrupt or irreversible shifts and the limits of adaptation as the starting point for analysis.',
          },
          {
            Title: 'Overshoot-proofed adaptation',
            Description: 'An assessment of the need for overshoot-proofed adaptation strategies at EU level and in four iconic regions.',
          },
        ],
        LinkLabel: 'View methodology',
        LinkUrl: '/methodology',
      },
    },
    Scenarios: {
      Eyebrow: 'PATHWAYS',
      Heading: 'Scenarios explained',
      Description:
        'SPARCCLE uses stress-test scenarios that combine extreme but plausible climate and socio-economic shocks, developed together with policymakers and sectoral experts. They all start from an SSP3 world, with an ageing population and rising inequality. On top of that they place compound events: extreme heat and drought, multi-year drought followed by flooding, and geopolitical fragmentation that threatens energy security and climate mitigation. Each scenario combines a narrative storyline with modelling from global down to regional EU scale, to assess impacts on health, the economy, public finances and society, and to test how resilient European systems are.',
      LinkLabel: 'Learn more about the SPARCCLE scenarios',
      LinkUrl: '/methodology/key-terms#scenarios',
      ImageUrl: null,
      ImageAlt: '',
      ShowPlaceholder: true,
    },
    Explorer: {
      Enabled: true,
      Heading: 'Explore climate impacts through the PROVIDE project variables',
      Subheading: 'See how different levels of climate action will lead to different climate impacts for countries, cities, and more.',
    },
    Tools: {
      Heading: 'Go deeper with the EU Scoreboard',
      Cards: [
        {
          Key: 'eu-scoreboard',
          Path: '/impacts/eu-scoreboard',
          ImageUrl: '/img/projects/sparccle-scoreboard-map.jpg',
          ImageAlt: 'European climate risk map from the EU Scoreboard',
          ImageFit: 'cover',
          LogoUrl: '/img/projects/sparccle-logo.svg',
          LogoAlt: 'SPARCCLE',
          Description: 'The EU Scoreboard compares climate risk across European countries, developed by SPARCCLE with Radical Insight.',
          Project: 'SPARCCLE',
          Geography: 'EU',
          DataSource: 'Radical Insight',
        },
      ],
    },
    CaseStudies: {
      Heading: 'SPARCCLE case studies',
      Description: 'SPARCCLE is co-developing three climate stress-test scenarios with sectoral experts.',
      ViewAllLabel: 'View all ↗',
      UseCmsCaseStudies: false,
      ProjectFilter: '',
      Cards: [
        {
          Uid: 'stress-test-1',
          Title: '[Stress-test scenario 1]',
          Category: 'Stress test 1',
          Abstract: '[One-line summary]',
          ImageUrl: '/img/projects/case-study-nassau.jpg',
          Href: '/case-studies',
          PreserveTitleCase: true,
        },
        {
          Uid: 'stress-test-2',
          Title: '[Stress-test scenario 2]',
          Category: 'Stress test 2',
          Abstract: '[One-line summary]',
          ImageUrl: '/img/projects/case-study-lisbon.jpg',
          Href: '/case-studies',
          PreserveTitleCase: true,
        },
        {
          Uid: 'stress-test-3',
          Title: '[Stress-test scenario 3]',
          Category: 'Stress test 3',
          Abstract: '[One-line summary]',
          ImageUrl: '/img/projects/case-study-islamabad.jpg',
          Href: '/case-studies',
          PreserveTitleCase: true,
        },
      ],
    },
    Partners: {
      ...DEFAULT_PARTNER_LABELS,
      Heading: 'The SPARCCLE partners',
      Summary: '13 research and policy organisations, coordinated by IIASA.',
      LinkLabel: 'Meet the partners on sparccle.eu ↗',
      LinkUrl: 'https://sparccle.eu/',
      Coordinator: { Name: 'IIASA', FullName: 'International Institute for Applied Systems Analysis', Country: 'AUSTRIA', Order: 0 },
      Partners: [
        { Name: 'PIK', FullName: 'Potsdam Institute for Climate Impact Research', Country: 'GERMANY', Order: 1 },
        { Name: 'Climate Analytics', FullName: 'Climate Analytics', Country: 'GERMANY', Order: 2 },
        { Name: 'CMCC', FullName: 'Fondazione Centro Euro-Mediterraneo sui Cambiamenti Climatici', Country: 'ITALY', Order: 3 },
        { Name: 'VUB', FullName: 'Vrije Universiteit Brussel', Country: 'BELGIUM', Order: 4 },
        { Name: 'E3M', FullName: 'E3-Modelling', Country: 'GREECE', Order: 5 },
        { Name: 'IOŚ-PIB / CAKE-KOBiZE', FullName: 'Instytut Ochrony Środowiska – Państwowy Instytut Badawczy', Country: 'POLAND', Order: 6 },
        { Name: 'PBL', FullName: 'PBL Netherlands Environmental Assessment Agency', Country: 'NETHERLANDS', Order: 7 },
        { Name: 'UNIFI', FullName: 'Università degli Studi di Firenze', Country: 'ITALY', Order: 8 },
        { Name: 'ETH Zürich', FullName: 'Eidgenössische Technische Hochschule Zürich', Country: 'SWITZERLAND', Order: 9 },
        { Name: 'JRC', FullName: 'Joint Research Centre, European Commission', Country: 'EU', Order: 10 },
        { Name: 'Imperial', FullName: 'Imperial College of Science, Technology and Medicine', Country: 'UNITED KINGDOM', Order: 11 },
        { Name: 'HU Berlin', FullName: 'Humboldt-Universität zu Berlin', Country: 'GERMANY', Order: 12 },
      ],
    },
  },
  {
    Slug: 'rescue',
    Title: 'RESCUE',
    ThemePreset: 'rescue',
    HeroLogoUrl: '/img/projects/rescue-logo-white.svg',
    LogoUrl: '/img/projects/rescue-logo.svg',
    Hero: {
      Title: 'Rescue’s contribution to the Climate Risk Dashboard',
      Intro: [
        '[RESCUE](https://rescue-climate.eu/) investigates the potential response of the Earth system to implementing carbon dioxide removal (CDR) technologies, and designs new climate projection scenarios with representation of CDR portfolios.',
        'It covers land- and ocean-based CDR methods and builds on the Horizon 2020 projects LANDMARC and OceanNETs.',
      ].join('\n\n'),
      LogoAlt: 'RESCUE',
      LogoSize: 'md',
    },
    LearnAbout: {
      Heading: 'Learn about',
      LogoAlt: 'RESCUE',
      Intro: {
        Text: [
          '[RESCUE](https://rescue-climate.eu/) investigates the potential response of the Earth system to implementing carbon dioxide removal (CDR) technologies, and designs new climate projection scenarios with representation of CDR portfolios.',
          'It covers land- and ocean-based CDR methods and builds on the Horizon 2020 projects LANDMARC and OceanNETs.',
        ].join('\n\n'),
        LinkLabel: 'About RESCUE on the dashboard',
        LinkUrl: '/about#projects',
      },
      Highlights: {
        Text: '',
        Items: [
          {
            Title: 'CDR scenarios to 2100 and beyond',
            Description: 'A set of scenarios that show how the climate and Earth system respond to global temperature stabilisation.',
          },
          {
            Title: 'Effectiveness and side effects',
            Description: 'How far CDR could reduce net greenhouse gas emissions, with its environmental impacts and possible co-benefits.',
          },
          {
            Title: 'The role of land and ocean CDR',
            Description: 'Clarity on how land- and ocean-based methods fit into future mitigation scenarios.',
          },
          {
            Title: 'Less uncertainty',
            Description: 'Reduced uncertainty about the effectiveness and impacts of large-scale CDR.',
          },
        ],
        LinkLabel: 'View methodology',
        LinkUrl: '/methodology',
      },
    },
    Scenarios: {
      Eyebrow: 'PATHWAYS',
      Heading: 'Scenarios explained',
      Description:
        'PLACEHOLDER TEXT uses a set of 10 emission scenarios that cover a wide range of near-term warming, peak warming and overshoot outcomes. They draw on the IPCC AR6 Illustrative Mitigation Pathways and on SSP-based scenarios, including the high-overshoot SSP5-3.4-OS, plus a stylised pathway in which warming is held at 1.5 °C. Together they span outcomes from current policies to pathways consistent with the Paris Agreement. To assess long-term and overshoot impacts, they are extended to 2300, either stabilising warming or bringing it back down to 1.5 °C, 1 °C or close to pre-industrial levels.',
      LinkLabel: 'Learn more about the SPARCCLE scenarios',
      LinkUrl: '/methodology/key-terms#scenarios',
      ImageUrl: null,
      ImageAlt: '',
      ShowPlaceholder: true,
    },
    Explorer: null,
    Tools: null,
    CaseStudies: {
      Heading: 'Case studies',
      Description: 'Case studies showing how RESCUE scenarios and Earth-system results are used in practice.',
      ViewAllLabel: 'View all ↗',
      UseCmsCaseStudies: false,
      ProjectFilter: '',
      Cards: [
        {
          Uid: 'net-zero-pathways',
          Title: 'NET-ZERO PATHWAYS',
          Category: 'Scenarios',
          Abstract: 'How CDR portfolios reach and hold net-zero emissions.',
          ImageUrl: '/img/projects/case-study-nassau.jpg',
          Href: '/case-studies',
          PreserveTitleCase: false,
        },
        {
          Uid: 'land-based-cdr',
          Title: 'LAND-BASED CDR',
          Category: 'Land CDR',
          Abstract: 'Afforestation and soil carbon: effectiveness and side effects.',
          ImageUrl: '/img/projects/case-study-lisbon.jpg',
          Href: '/case-studies',
          PreserveTitleCase: false,
        },
        {
          Uid: 'ocean-based-cdr',
          Title: 'OCEAN-BASED CDR',
          Category: 'Ocean CDR',
          Abstract: 'Ocean alkalinity and biological methods, and their limits.',
          ImageUrl: '/img/projects/case-study-islamabad.jpg',
          Href: '/case-studies',
          PreserveTitleCase: false,
        },
      ],
    },
    Partners: {
      ...DEFAULT_PARTNER_LABELS,
      Heading: 'The RESCUE partners',
      Summary: '17 partners from nine countries, coordinated by the Barcelona Supercomputing Center.',
      LinkLabel: 'Meet the consortium on rescue-climate.eu ↗',
      LinkUrl: 'https://rescue-climate.eu/',
      Coordinator: { Name: 'BSC', FullName: 'Barcelona Supercomputing Center', Country: 'SPAIN', Order: 0 },
      Partners: [
        { Name: 'GEOMAR', FullName: 'Helmholtz Zentrum für Ozeanforschung Kiel', Country: 'GERMANY', Order: 1 },
        { Name: 'JIN', FullName: 'Stichting Joint Implementation Network', Country: 'NETHERLANDS', Order: 2 },
        { Name: 'CMCC', FullName: 'Fondazione Centro Euro-Mediterraneo sui Cambiamenti Climatici', Country: 'ITALY', Order: 3 },
        { Name: 'NTNU', FullName: 'Norges Teknisk-Naturvitenskapelige Universitet', Country: 'NORWAY', Order: 4 },
        { Name: 'CEA', FullName: "Commissariat à l'Énergie Atomique et aux Énergies Alternatives", Country: 'FRANCE', Order: 5 },
        { Name: 'UPSaclay', FullName: 'Université Paris-Saclay', Country: 'FRANCE', Order: 6 },
        { Name: 'NORCE', FullName: 'NORCE Norwegian Research Centre', Country: 'NORWAY', Order: 7 },
        { Name: 'ULUND', FullName: 'Lunds Universitet', Country: 'SWEDEN', Order: 8 },
        { Name: 'UCT', FullName: 'University of Cape Town', Country: 'SOUTH AFRICA', Order: 9 },
        { Name: 'IIASA', FullName: 'International Institute for Applied Systems Analysis', Country: 'AUSTRIA', Order: 10 },
        { Name: 'PIK', FullName: 'Potsdam-Institut für Klimafolgenforschung', Country: 'GERMANY', Order: 11 },
        { Name: 'CA', FullName: 'Climate Analytics', Country: 'GERMANY', Order: 12 },
        { Name: 'LMU', FullName: 'Ludwig-Maximilians-Universität München', Country: 'GERMANY', Order: 13 },
        { Name: 'DMI', FullName: 'Danmarks Meteorologiske Institut', Country: 'DENMARK', Order: 14 },
        { Name: 'AWI', FullName: 'Alfred-Wegener-Institut, Helmholtz-Zentrum für Polar- und Meeresforschung', Country: 'GERMANY', Order: 15 },
        { Name: 'ETH', FullName: 'Eidgenössische Technische Hochschule Zürich', Country: 'SWITZERLAND', Order: 16 },
      ],
    },
  },
];

function stripPartnerIds(partner) {
  if (!partner || typeof partner !== 'object') return null;
  const { id: _id, Logo, ...rest } = partner;
  return {
    ...rest,
    ...(Logo && typeof Logo === 'object' && Logo.id ? { Logo: Logo.id } : Logo ? { Logo } : {}),
  };
}

function stripPartnersBlockIds(block) {
  if (!block || typeof block !== 'object') return null;
  const { id: _id, Coordinator, Partners, ...rest } = block;
  return {
    ...rest,
    Coordinator: stripPartnerIds(Coordinator),
    Partners: Array.isArray(Partners) ? Partners.map(stripPartnerIds).filter(Boolean) : [],
  };
}

/**
 * If an older deployment already had `api::landing-partner-section.landing-partner-section`
 * (from PR #128), copy its editor-customized `Block` into the new page entry once.
 */
async function readLegacyPartnersBlock(strapi, slug, locale) {
  if (!strapi.contentTypes?.[PARTNER_SECTION_UID]) return null;
  const populate = {
    Block: {
      populate: {
        Coordinator: { populate: ['Logo'] },
        Partners: { populate: ['Logo'] },
      },
    },
  };
  try {
    const published = await strapi.documents(PARTNER_SECTION_UID).findFirst({
      locale,
      status: 'published',
      filters: { Slug: slug },
      populate,
    });
    const entry =
      published ??
      (await strapi.documents(PARTNER_SECTION_UID).findFirst({
        locale,
        status: 'draft',
        filters: { Slug: slug },
        populate,
      }));
    return stripPartnersBlockIds(entry?.Block);
  } catch {
    return null;
  }
}

async function grantPublicRead(strapi, log = () => {}) {
  const action = `${UID}.find`;
  const role = await strapi.db.query('plugin::users-permissions.role').findOne({ where: { type: 'public' } });
  if (!role) return;

  const existing = await strapi.db.query('plugin::users-permissions.permission').findOne({
    where: { role: role.id, action },
  });
  if (existing) return;

  await strapi.db.query('plugin::users-permissions.permission').create({ data: { action, role: role.id } });
  log(`granted public read for ${UID}`);
}

/**
 * Seed the three project landing pages (`provide`, `sparccle`, `rescue`) once
 * and ensure Public read access on every boot.
 * Never overwrites existing entries or re-creates deleted entries after seeding completes.
 */
async function seedLandingProjectPages(strapi, locales = [CMS_LOCALE], log = () => {}) {
  await grantPublicRead(strapi, log);

  const store = strapi.store(SEED_STORE);
  if (await store.get()) return;

  const localeService = strapi.plugin('i18n').service('locales');
  const existingLocales = await localeService.find();
  for (const code of locales) {
    if (!existingLocales.some((locale) => locale.code === code)) {
      await localeService.create({ code, name: code });
    }
  }

  for (const page of LANDING_PROJECT_PAGES) {
    const entries = await Promise.all(
      locales.map((locale) =>
        strapi.documents(UID).findFirst({
          locale,
          status: 'draft',
          filters: { Slug: page.Slug },
        })
      )
    );
    let documentId = entries.find(Boolean)?.documentId;
    for (const [index, locale] of locales.entries()) {
      if (entries[index]) continue;
      const data = structuredClone(page);
      const migratedPartners = await readLegacyPartnersBlock(strapi, page.Slug, locale);
      if (migratedPartners) {
        data.Partners = migratedPartners;
        log(`${locale}: migrated partners block from ${PARTNER_SECTION_UID} for ${page.Slug}`);
      }
      const options = { locale, status: 'published', data };
      let entry;
      if (documentId) entry = await strapi.documents(UID).update({ documentId, ...options });
      else entry = await strapi.documents(UID).create(options);
      documentId = entry.documentId;
      log(`${locale}: seeded ${page.Slug}`);
    }
  }

  await store.set({ value: true });
}

module.exports = {
  UID,
  PARTNER_SECTION_UID,
  SEED_STORE,
  LANDING_PROJECT_PAGES,
  grantPublicRead,
  seedLandingProjectPages,
};
