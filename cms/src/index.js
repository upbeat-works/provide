'use strict';

const { seedLandingAnalysisCards } = require('./api/landing-analysis-card/lib/seed');
const { seedLandingAnalysisImages } = require('./api/landing-analysis-card/lib/images');
const { seedFeatureFlags } = require('./api/feature-flag/lib/seed');
const { seedLandingProjectPages } = require('./api/landing-project-page/lib/seed');
const { seedEuScoreboardPage } = require('./api/eu-scoreboard-page/lib/seed');
const { CMS_LOCALE, mergeEnglishLocales } = require('./lib/english-locale');

module.exports = {
  async bootstrap({ strapi }) {
    await mergeEnglishLocales(strapi);
    await seedLandingAnalysisCards(strapi, [CMS_LOCALE], (message) => strapi.log.info(`[landing-analysis-card] ${message}`));
    await seedLandingAnalysisImages(strapi);
    await seedFeatureFlags(strapi, (message) => strapi.log.info(`[feature-flag] ${message}`));
    await seedLandingProjectPages(strapi, [CMS_LOCALE], (message) => strapi.log.info(`[landing-project-page] ${message}`));
    await seedEuScoreboardPage(strapi, (message) => strapi.log.info(`[eu-scoreboard-page] ${message}`));
  },
};
