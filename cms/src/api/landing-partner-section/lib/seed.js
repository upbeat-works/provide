'use strict';

const { CMS_LOCALE } = require('../../../lib/english-locale');

const UID = 'api::landing-partner-section.landing-partner-section';
const SEED_STORE = { type: 'core', name: 'landing-partner-sections', key: 'initial-content' };

const DEFAULT_LABELS = {
  Eyebrow: 'CONSORTIUM',
  CoordinatorLabel: 'COORDINATOR',
  MobileInitialCount: 5,
  ShowAllLabel: 'Show all {count} partners',
  ShowFewerLabel: 'Show fewer partners',
};

const LANDING_PARTNER_SECTIONS = [
  {
    Slug: 'provide',
    Title: 'PROVIDE',
    Block: {
      ...DEFAULT_LABELS,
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
    Block: {
      ...DEFAULT_LABELS,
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
    Block: {
      ...DEFAULT_LABELS,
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
 * Seed per-project partners blocks once and ensure Public read access.
 * Leaves existing entries untouched so admin edits survive CMS restarts.
 */
async function seedLandingPartnerSections(strapi, locales = [CMS_LOCALE], log = () => {}) {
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

  for (const section of LANDING_PARTNER_SECTIONS) {
    const entries = await Promise.all(
      locales.map((locale) =>
        strapi.documents(UID).findFirst({
          locale,
          status: 'draft',
          filters: { Slug: section.Slug },
        })
      )
    );
    let documentId = entries.find(Boolean)?.documentId;
    for (const [index, locale] of locales.entries()) {
      if (entries[index]) continue;
      const options = { locale, status: 'published', data: structuredClone(section) };
      let entry;
      if (documentId) entry = await strapi.documents(UID).update({ documentId, ...options });
      else entry = await strapi.documents(UID).create(options);
      documentId = entry.documentId;
      log(`${locale}: seeded ${section.Slug}`);
    }
  }

  await store.set({ value: true });
}

module.exports = { UID, SEED_STORE, LANDING_PARTNER_SECTIONS, grantPublicRead, seedLandingPartnerSections };
