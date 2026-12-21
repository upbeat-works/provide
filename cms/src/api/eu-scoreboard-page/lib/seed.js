'use strict';

const { CMS_LOCALE } = require('../../../lib/english-locale');
const { grantPublicRead } = require('../../../lib/public-read');

const UID = 'api::eu-scoreboard-page.eu-scoreboard-page';
const SEED_STORE = { type: 'core', name: 'eu-scoreboard-page', key: 'initial-content' };
const EU_SCOREBOARD_PAGE = require('./defaults.json');

async function seedEuScoreboardPage(strapi, log = () => {}) {
  return strapi.db.transaction(async ({ trx }) => {
    const { client } = strapi.db.getInfo();
    if (client === 'postgres') {
      await trx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?, 0))', [UID]);
    } else if (client === 'sqlite') {
      // SQLite starts a deferred transaction. Reserve the write lock before either process reads.
      await trx.raw('UPDATE ?? SET id = id WHERE 0', [strapi.db.metadata.get(UID).tableName]);
    }

    await grantPublicRead(strapi, UID, log);

    const store = strapi.store(SEED_STORE);
    if (await store.get()) return;

    const pages = strapi.documents(UID);
    const existing = await pages.findFirst({ locale: CMS_LOCALE, status: 'draft' });
    if (!existing) {
      await pages.create({ locale: CMS_LOCALE, status: 'published', data: structuredClone(EU_SCOREBOARD_PAGE) });
      log(`${CMS_LOCALE}: seeded EU Scoreboard`);
    }

    await store.set({ value: true });
  });
}

module.exports = { UID, SEED_STORE, EU_SCOREBOARD_PAGE, seedEuScoreboardPage };
