import { ANCHOR_EXPLAINER_SCENARIOS, CLASS_SCOREBOARD_BG, PATH_ABOUT, PATH_ADAPTATION, PATH_DOCUMENTATION, PATH_KEY_CONCEPTS } from '$config';

const ABOUT_PROJECTS_HREF = `/${PATH_ABOUT}#projects`;
const METHODOLOGY_HREF = `/${PATH_DOCUMENTATION}`;
const SCENARIOS_HREF = `/${PATH_DOCUMENTATION}/${PATH_KEY_CONCEPTS}#${ANCHOR_EXPLAINER_SCENARIOS}`;
const CASE_STUDIES_HREF = `/${PATH_ADAPTATION}`;

export const PROVIDE_PROJECT = {
  slug: 'provide',
  title: 'PROVIDE',
  hero: {
    bgClass: 'bg-sky-800',
    grainId: 'provide-hero-grain',
    logoSrc: '/img/provide-logo-white.png',
    logoAlt: 'PROVIDE',
    logoClass: 'h-[26px] w-auto',
    title: 'PROVIDE’s contribution to the Climate Risk Dashboard',
    paragraphs: [
      [
        { text: 'The ' },
        { text: 'PROVIDE', href: 'https://www.provide-h2020.eu/' },
        {
          text: ' project aimed to better understand and illustrate the potential environmental and economic impacts that would result from overshooting the 1.5°C temperature goal set out in the Paris Agreement, to better equip researchers and adaptation practitioners.',
        },
      ],
      [
        {
          text: 'Moving beyond a limited set of climate scenarios, the PROVIDE approach allows users to make impact thresholds the starting point for analysis and adaptation planning.',
        },
      ],
    ],
  },
  learnAbout: {
    logoSrc: '/img/provide-logo.png',
    logoAlt: 'PROVIDE',
    introParagraphs: [
      [
        { text: 'PROVIDE', href: 'https://www.provide-h2020.eu/' },
        {
          text: ' delivers innovative, integrative climate services on the impacts of overshoot scenarios, from global to regional levels, to inform adaptation.',
        },
      ],
      [
        {
          text: 'The Climate Risk Dashboard grew out of PROVIDE. It lets users assess the risk of crossing systemic thresholds, such as glacier melt, from local to global scales.',
        },
      ],
    ],
    introLink: { label: 'About PROVIDE on the dashboard', href: ABOUT_PROJECTS_HREF },
    highlightNumberColor: 'text-[#1B2F5E]',
    highlights: [
      {
        number: '01',
        title: 'Overshoot information for adaptation',
        description: 'Scenarios of overshoot and their impacts, made available for adaptation planning through an online tool.',
      },
      {
        number: '02',
        title: 'Thresholds first',
        description: 'Abrupt or irreversible shifts and the limits of adaptation as the starting point for analysis.',
      },
      {
        number: '03',
        title: 'Overshoot-proofed adaptation',
        description: 'An assessment of the need for overshoot-proofed adaptation strategies at EU level and in four iconic regions.',
      },
    ],
    highlightsLink: { label: 'View methodology', href: METHODOLOGY_HREF },
  },
  scenarios: {
    eyebrow: 'PATHWAYS',
    heading: 'Scenarios explained',
    description:
      'PROVIDE uses a set of 10 emission scenarios that cover a wide range of near-term warming, peak warming and overshoot outcomes. They draw on the IPCC AR6 Illustrative Mitigation Pathways and on SSP-based scenarios, including the high-overshoot SSP5-3.4-OS, plus a stylised pathway in which warming is held at 1.5 °C. Together they span outcomes from current policies to pathways consistent with the Paris Agreement. To assess long-term and overshoot impacts, they are extended to 2300, either stabilising warming or bringing it back down to 1.5 °C, 1 °C or close to pre-industrial levels.',
    link: { label: 'Learn more about the PROVIDE scenarios', href: SCENARIOS_HREF },
    imageSrc: '/img/projects/provide-scenarios-chart.svg',
    imageAlt: 'Global mean temperature in °C across PROVIDE emission scenarios from 2030 to 2090',
  },
  exploreHeading: 'Explore climate impacts through the PROVIDE project variables',
  caseStudiesSection: {
    heading: 'PROVIDE case studies',
    description: 'Learn how to use climate data for overshoot-risk-informed adaptation in three cities.',
    viewAllLabel: 'View all ↗',
    fallbackCards: [
      {
        city: { uid: 'nassau', label: 'Nassau' },
        category: 'Adaptation',
        abstract: 'Potential and limits of nature-based solutions to adapt to heat.',
        imageUrl: '/img/projects/case-study-nassau.jpg',
        href: `${CASE_STUDIES_HREF}/nassau`,
        preserveTitleCase: true,
      },
      {
        city: { uid: 'lisbon', label: 'Lisbon' },
        category: 'Adaptation',
        abstract: 'Potential and limits of greening for adaptation.',
        imageUrl: '/img/projects/case-study-lisbon.jpg',
        href: `${CASE_STUDIES_HREF}/lisbon`,
        preserveTitleCase: true,
      },
      {
        city: { uid: 'islamabad', label: 'Islamabad' },
        category: 'Adaptation',
        abstract: 'Adaptation needs, and the effectiveness of nature-based solutions.',
        imageUrl: '/img/projects/case-study-islamabad.jpg',
        href: `${CASE_STUDIES_HREF}/islamabad`,
        preserveTitleCase: true,
      },
    ],
  },
};

export const SPARCCLE_PROJECT = {
  slug: 'sparccle',
  title: 'SPARCCLE',
  hero: {
    bgClass: CLASS_SCOREBOARD_BG,
    grainId: 'sparccle-hero-grain',
    logoSrc: '/img/sparccle-logo-white.svg',
    logoAlt: 'SPARCCLE',
    logoClass: 'h-[35px] w-auto',
    title: 'Sparccle’s contribution to the Climate Risk Dashboard',
    paragraphs: [
      [
        {
          text: 'Explore stress-test scenarios, compare EU-wide risk indicators and find evidence co-developed with policymakers, scientists and civil society.',
        },
      ],
    ],
  },
  learnAbout: {
    logoSrc: '/img/projects/sparccle-logo.svg',
    logoAlt: 'SPARCCLE',
    introParagraphs: [
      [
        { text: 'SPARCCLE', href: 'https://sparccle.eu/' },
        {
          text: ' is a Horizon Europe project that co-develops climate modelling tools with policymakers, scientists and civil society to reduce risks and build resilience in Europe.',
        },
      ],
      [
        {
          text: 'It extends stress-testing from finance to other sectors and improves models such as PRIMES, GEM-E3, GLOBIOM-G4M and IMAGE to cover climate impacts, vulnerabilities, monetised damages and adaptation.',
        },
      ],
    ],
    introLink: { label: 'About SPARCCLE on the dashboard', href: ABOUT_PROJECTS_HREF },
    highlightNumberColor: 'text-[#1B2F5E]',
    highlights: [
      {
        number: '01',
        title: 'Overshoot information for adaptation',
        description: 'Scenarios of overshoot and their impacts, made available for adaptation planning through an online tool.',
      },
      {
        number: '02',
        title: 'Thresholds first',
        description: 'Abrupt or irreversible shifts and the limits of adaptation as the starting point for analysis.',
      },
      {
        number: '03',
        title: 'Overshoot-proofed adaptation',
        description: 'An assessment of the need for overshoot-proofed adaptation strategies at EU level and in four iconic regions.',
      },
    ],
    highlightsLink: { label: 'View methodology', href: METHODOLOGY_HREF },
  },
  scenarios: {
    eyebrow: 'PATHWAYS',
    heading: 'Scenarios explained',
    description:
      'SPARCCLE uses stress-test scenarios that combine extreme but plausible climate and socio-economic shocks, developed together with policymakers and sectoral experts. They all start from an SSP3 world, with an ageing population and rising inequality. On top of that they place compound events: extreme heat and drought, multi-year drought followed by flooding, and geopolitical fragmentation that threatens energy security and climate mitigation. Each scenario combines a narrative storyline with modelling from global down to regional EU scale, to assess impacts on health, the economy, public finances and society, and to test how resilient European systems are.',
    link: { label: 'Learn more about the SPARCCLE scenarios', href: SCENARIOS_HREF },
    imageSrc: null,
    imageAlt: '',
  },
  exploreHeading: 'Explore climate impacts through the PROVIDE project variables',
  caseStudiesSection: {
    heading: 'SPARCCLE case studies',
    description: 'SPARCCLE is co-developing three climate stress-test scenarios with sectoral experts.',
    viewAllLabel: 'View all ↗',
    cards: [
      {
        city: { uid: 'stress-test-1', label: '[Stress-test scenario 1]' },
        category: 'Stress test 1',
        abstract: '[One-line summary]',
        imageUrl: '/img/projects/case-study-nassau.jpg',
        href: CASE_STUDIES_HREF,
        preserveTitleCase: true,
      },
      {
        city: { uid: 'stress-test-2', label: '[Stress-test scenario 2]' },
        category: 'Stress test 2',
        abstract: '[One-line summary]',
        imageUrl: '/img/projects/case-study-lisbon.jpg',
        href: CASE_STUDIES_HREF,
        preserveTitleCase: true,
      },
      {
        city: { uid: 'stress-test-3', label: '[Stress-test scenario 3]' },
        category: 'Stress test 3',
        abstract: '[One-line summary]',
        imageUrl: '/img/projects/case-study-islamabad.jpg',
        href: CASE_STUDIES_HREF,
        preserveTitleCase: true,
      },
    ],
  },
};

export const RESCUE_PROJECT = {
  slug: 'rescue',
  title: 'RESCUE',
  hero: {
    bgClass: 'bg-[#205B4E]',
    grainId: 'rescue-hero-grain',
    logoSrc: '/img/projects/rescue-logo-white.svg',
    logoAlt: 'RESCUE',
    logoClass: 'h-[30px] w-auto',
    title: 'Rescue’s contribution to the Climate Risk Dashboard',
    paragraphs: [
      [
        { text: 'RESCUE', href: 'https://rescue-climate.eu/' },
        {
          text: ' investigates the potential response of the Earth system to implementing carbon dioxide removal (CDR) technologies, and designs new climate projection scenarios with representation of CDR portfolios.',
        },
      ],
      [
        {
          text: 'It covers land- and ocean-based CDR methods and builds on the Horizon 2020 projects LANDMARC and OceanNETs.',
        },
      ],
    ],
  },
  learnAbout: {
    logoSrc: '/img/projects/rescue-logo.svg',
    logoAlt: 'RESCUE',
    introParagraphs: [
      [
        { text: 'RESCUE', href: 'https://rescue-climate.eu/' },
        {
          text: ' investigates the potential response of the Earth system to implementing carbon dioxide removal (CDR) technologies, and designs new climate projection scenarios with representation of CDR portfolios.',
        },
      ],
      [
        {
          text: 'It covers land- and ocean-based CDR methods and builds on the Horizon 2020 projects LANDMARC and OceanNETs.',
        },
      ],
    ],
    introLink: { label: 'About RESCUE on the dashboard', href: ABOUT_PROJECTS_HREF },
    highlightNumberColor: 'text-[#164A39]',
    highlights: [
      {
        number: '01',
        title: 'CDR scenarios to 2100 and beyond',
        description: 'A set of scenarios that show how the climate and Earth system respond to global temperature stabilisation.',
      },
      {
        number: '02',
        title: 'Effectiveness and side effects',
        description: 'How far CDR could reduce net greenhouse gas emissions, with its environmental impacts and possible co-benefits.',
      },
      {
        number: '03',
        title: 'The role of land and ocean CDR',
        description: 'Clarity on how land- and ocean-based methods fit into future mitigation scenarios.',
      },
      {
        number: '04',
        title: 'Less uncertainty',
        description: 'Reduced uncertainty about the effectiveness and impacts of large-scale CDR.',
      },
    ],
    highlightsLink: { label: 'View methodology', href: METHODOLOGY_HREF },
  },
  scenarios: {
    eyebrow: 'PATHWAYS',
    heading: 'Scenarios explained',
    description:
      'PLACEHOLDER TEXT uses a set of 10 emission scenarios that cover a wide range of near-term warming, peak warming and overshoot outcomes. They draw on the IPCC AR6 Illustrative Mitigation Pathways and on SSP-based scenarios, including the high-overshoot SSP5-3.4-OS, plus a stylised pathway in which warming is held at 1.5 °C. Together they span outcomes from current policies to pathways consistent with the Paris Agreement. To assess long-term and overshoot impacts, they are extended to 2300, either stabilising warming or bringing it back down to 1.5 °C, 1 °C or close to pre-industrial levels.',
    link: { label: 'Learn more about the SPARCCLE scenarios', href: SCENARIOS_HREF },
    imageSrc: null,
    imageAlt: '',
  },
  caseStudiesSection: {
    heading: 'Case studies',
    description: 'Case studies showing how RESCUE scenarios and Earth-system results are used in practice.',
    viewAllLabel: 'View all ↗',
    cards: [
      {
        city: { uid: 'net-zero-pathways', label: 'NET-ZERO PATHWAYS' },
        category: 'Scenarios',
        abstract: 'How CDR portfolios reach and hold net-zero emissions.',
        imageUrl: '/img/projects/case-study-nassau.jpg',
        href: CASE_STUDIES_HREF,
      },
      {
        city: { uid: 'land-based-cdr', label: 'LAND-BASED CDR' },
        category: 'Land CDR',
        abstract: 'Afforestation and soil carbon: effectiveness and side effects.',
        imageUrl: '/img/projects/case-study-lisbon.jpg',
        href: CASE_STUDIES_HREF,
      },
      {
        city: { uid: 'ocean-based-cdr', label: 'OCEAN-BASED CDR' },
        category: 'Ocean CDR',
        abstract: 'Ocean alkalinity and biological methods, and their limits.',
        imageUrl: '/img/projects/case-study-islamabad.jpg',
        href: CASE_STUDIES_HREF,
      },
    ],
  },
};
