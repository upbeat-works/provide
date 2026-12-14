'use strict';

const { seedLandingAnalysisCards } = require('./api/landing-analysis-card/lib/seed');
const { seedLandingAnalysisImages } = require('./api/landing-analysis-card/lib/images');
const { seedLandingPartnerSections } = require('./api/landing-partner-section/lib/seed');
const { CMS_LOCALE, mergeEnglishLocales } = require('./lib/english-locale');

module.exports = {
  async bootstrap({ strapi }) {
    await mergeEnglishLocales(strapi);
    await seedLandingAnalysisCards(strapi, [CMS_LOCALE], (message) => strapi.log.info(`[landing-analysis-card] ${message}`));
    await seedLandingAnalysisImages(strapi);
    await seedLandingPartnerSections(strapi, [CMS_LOCALE], (message) => strapi.log.info(`[landing-partner-section] ${message}`));
  },
};
