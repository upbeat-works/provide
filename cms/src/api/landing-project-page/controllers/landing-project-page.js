'use strict';

/**
 * landing-project-page controller
 */

const { createCoreController } = require('@strapi/strapi').factories;

function forcePublishedForPublic(ctx) {
  if (ctx.state?.auth?.credentials) return;
  const query = { ...(ctx.query ?? {}), status: 'published' };
  delete query.publicationState;
  ctx.query = query;
}

module.exports = createCoreController('api::landing-project-page.landing-project-page', () => ({
  async find(ctx) {
    forcePublishedForPublic(ctx);
    return super.find(ctx);
  },

  async findOne(ctx) {
    forcePublishedForPublic(ctx);
    return super.findOne(ctx);
  },
}));
