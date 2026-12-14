'use strict';

const UID = 'api::feature-flag.feature-flag';
const ALT_TEXT_SEED_STORE = { type: 'core', name: 'feature-flags', key: 'alt-text-defaults-v1' };

const DEFAULT_ALT_TEXT = Object.freeze({
  homeHeroTextWhenOff: 'Compare scenarios, explore climate risks, and export evidence for your reports.',
  homeProjectIntroWhenOff:
    'This platform brings together research from **PROVIDE**, a Horizon Europe consortium developing faster ways to project climate impacts and analyse overshoot pathways, alongside contributing research projects adding further models, scenarios, and sectors. Together, these projects contribute the datasets, methods, and documentation that power the charts and maps you see here.',
  aboutSparccleTextWhenOff:
    'Additional partner projects and regional climate risk datasets are being integrated into the dashboard.',
  sparccleHeroTextWhenOff:
    'Explore climate risk projections across Europe and compare how different scenarios shape future impacts across regions and timeframes.',
});

const DEFAULT_FEATURE_FLAGS = Object.freeze({
  euScoreboard: false,
  ...DEFAULT_ALT_TEXT,
});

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
 * Ensure the feature-flag single type exists with default values and is
 * readable by the Public role. Never overwrites editor choices on later boots.
 */
async function seedFeatureFlags(strapi, log = () => {}) {
  await grantPublicRead(strapi, log);

  const store = typeof strapi.store === 'function' ? strapi.store(ALT_TEXT_SEED_STORE) : null;
  const existing = await strapi.documents(UID).findFirst();

  if (!existing) {
    await strapi.documents(UID).create({ data: { ...DEFAULT_FEATURE_FLAGS } });
    if (store) await store.set({ value: true });
    log('seeded default feature flags (euScoreboard=false)');
    return;
  }

  if (store && (await store.get())) return;

  const patch = {};
  for (const [key, defaultValue] of Object.entries(DEFAULT_ALT_TEXT)) {
    const current = existing[key];
    if (typeof current !== 'string' || !current.trim()) {
      patch[key] = defaultValue;
    }
  }

  if (Object.keys(patch).length > 0) {
    await strapi.documents(UID).update({ documentId: existing.documentId, data: patch });
    log(`populated missing default alt-text fields: ${Object.keys(patch).join(', ')}`);
  }

  if (store) await store.set({ value: true });
}

module.exports = { UID, ALT_TEXT_SEED_STORE, DEFAULT_ALT_TEXT, DEFAULT_FEATURE_FLAGS, grantPublicRead, seedFeatureFlags };
