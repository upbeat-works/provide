'use strict';

async function grantPublicRead(strapi, uid, log) {
  const action = `${uid}.find`;
  const role = await strapi.db.query('plugin::users-permissions.role').findOne({ where: { type: 'public' } });
  if (!role) return;

  const permissions = strapi.db.query('plugin::users-permissions.permission');
  const existing = await permissions.findOne({ where: { role: role.id, action } });
  if (existing) return;

  await permissions.create({ data: { action, role: role.id } });
  log(`granted public read for ${uid}`);
}

function forcePublishedUnlessApiToken(ctx) {
  if (ctx.state?.auth?.strategy?.name === 'content-api-token') return;
  const query = { ...(ctx.query ?? {}), status: 'published' };
  delete query.publicationState;
  delete query.publicationFilter;
  delete query.hasPublishedVersion;
  ctx.query = query;
}

module.exports = { grantPublicRead, forcePublishedUnlessApiToken };
