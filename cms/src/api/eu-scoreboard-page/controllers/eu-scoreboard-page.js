'use strict';

const { createCoreController } = require('@strapi/strapi').factories;
const { forcePublishedUnlessApiToken } = require('../../../lib/public-read');

module.exports = createCoreController('api::eu-scoreboard-page.eu-scoreboard-page', () => ({
  async find(ctx) {
    forcePublishedUnlessApiToken(ctx);
    return super.find(ctx);
  },
}));
