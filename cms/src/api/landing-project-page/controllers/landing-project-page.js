'use strict';

/**
 * landing-project-page controller
 */

const { createCoreController } = require('@strapi/strapi').factories;

function forcePublishedUnlessApiToken(ctx) {
  if (ctx.state?.auth?.strategy?.name === 'content-api-token') return;
  const query = { ...(ctx.query ?? {}), status: 'published' };
  delete query.publicationState;
  delete query.publicationFilter;
  delete query.hasPublishedVersion;
  ctx.query = query;
}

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
