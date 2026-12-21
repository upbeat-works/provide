'use strict';

const { createCoreController } = require('@strapi/strapi').factories;
const { forcePublishedUnlessApiToken } = require('../../../lib/public-read');

module.exports = createCoreController('api::landing-project-page.landing-project-page', () => ({
  async find(ctx) {
    forcePublishedUnlessApiToken(ctx);
    return super.find(ctx);
  },

  async findOne(ctx) {
    forcePublishedUnlessApiToken(ctx);
    return super.findOne(ctx);
  },
}));
