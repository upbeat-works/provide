'use strict';

const UID = 'api::feature-flag.feature-flag';
const DEFAULT_FEATURE_FLAGS = Object.freeze({ euScoreboard: false });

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
 * Ensure the feature-flag single type exists and is readable by the Public role.
 * Never overwrites an existing entry so admin toggles survive CMS restarts.
 */
async function seedFeatureFlags(strapi, log = () => {}) {
  await grantPublicRead(strapi, log);

  const existing = await strapi.documents(UID).findFirst();
  if (existing) return;

  await strapi.documents(UID).create({ data: { ...DEFAULT_FEATURE_FLAGS } });
  log('seeded default feature flags (euScoreboard=false)');
}

module.exports = { UID, DEFAULT_FEATURE_FLAGS, grantPublicRead, seedFeatureFlags };
