'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createTestApp } = require('./helpers/strapi');
const { UID, EU_SCOREBOARD_PAGE, SEED_STORE, seedEuScoreboardPage } = require('../src/api/eu-scoreboard-page/lib/seed');

const locale = 'en-EU';

async function publicPage(strapi, params = {}) {
  const query = new URLSearchParams({
    locale,
    'populate[Overview]': 'true',
    'populate[Method]': 'true',
    'populate[Scenarios][populate]': '*',
    'populate[MoreData]': 'true',
    ...params,
  });
  const port = strapi.server.httpServer.address().port;
  const response = await fetch(`http://127.0.0.1:${port}/api/eu-scoreboard-page?${query}`);
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  return body.data;
}

test('concurrent initial seeds on SQLite leave one scoreboard whose edits reach the public API',
  (t) => checkConcurrentSeeds(t, 'sqlite'));

test('concurrent initial seeds on PostgreSQL leave one scoreboard whose edits reach the public API',
  { skip: !process.env.CMS_TEST_DATABASE }, (t) => checkConcurrentSeeds(t, 'postgres'));

async function checkConcurrentSeeds(t, client) {
  const boot = await createTestApp(t, 'eu-scoreboard-concurrent', { client });
  const strapi = await boot();
  try {
    const pages = strapi.documents(UID);
    const role = await strapi.db.query('plugin::users-permissions.role').findOne({ where: { type: 'public' } });
    const permissions = strapi.db.query('plugin::users-permissions.permission');
    const where = { role: role.id, action: `${UID}.find` };
    const initial = await pages.findFirst({ locale });
    await pages.delete({ documentId: initial.documentId, locale });
    await permissions.deleteMany({ where });
    await strapi.store(SEED_STORE).delete();

    await Promise.all([seedEuScoreboardPage(strapi), seedEuScoreboardPage(strapi)]);

    const drafts = await pages.findMany({ locale, status: 'draft' });
    const published = await pages.findMany({ locale, status: 'published' });
    assert.deepEqual(
      { drafts: drafts.length, published: published.length, publicReads: await permissions.count({ where }) },
      { drafts: 1, published: 1, publicReads: 1 },
    );
    const { documentId } = drafts[0];
    assert.ok(documentId);
    assert.equal(published[0].documentId, documentId);

    await pages.update({ documentId, locale, data: { Method: { Description: 'Edited score explanation' } } });
    await pages.publish({ documentId, locale });
    await new Promise((resolve) => strapi.server.listen(0, '127.0.0.1', resolve));
    const page = await publicPage(strapi);
    assert.equal(page.documentId, documentId);
    assert.equal(page.Method.Description, 'Edited score explanation');
  } finally {
    await strapi.destroy();
  }
}

test('the public scoreboard serves published English copy and preserves edits, drafts and deletions', async (t) => {
  const boot = await createTestApp(t, 'eu-scoreboard-page');
  let strapi = await boot();
  try {
    await new Promise((resolve) => strapi.server.listen(0, '127.0.0.1', resolve));
    const page = await publicPage(strapi);
    assert.partialDeepStrictEqual(page, { locale, ...EU_SCOREBOARD_PAGE });
    assert.match(page.Method.Description, /0 to 100/);

    const { documentId } = page;
    const pages = strapi.documents(UID);
    await pages.update({ documentId, locale, status: 'published', data: { Method: { Description: 'Published explanation' } } });
    await pages.update({ documentId, locale, status: 'draft', data: { Method: { Description: 'Private edit' } } });
    const publicResult = await publicPage(strapi, { status: 'draft', publicationFilter: 'modified', hasPublishedVersion: 'false' });
    assert.equal(publicResult.Method.Description, 'Published explanation');

    await strapi.destroy();
    strapi = await boot();
    const restarted = strapi.documents(UID);
    const published = await restarted.findMany({ locale, status: 'published', populate: ['Method'] });
    assert.deepEqual(published.map((entry) => entry.Method.Description), ['Published explanation']);
    const draft = await restarted.findFirst({ locale, status: 'draft', populate: ['Method'] });
    assert.equal(draft.Method.Description, 'Private edit');

    const role = await strapi.db.query('plugin::users-permissions.role').findOne({ where: { type: 'public' } });
    const permissions = strapi.db.query('plugin::users-permissions.permission');
    const where = { role: role.id, action: { $startsWith: `${UID}.` } };
    const grants = await permissions.findMany({ where });
    assert.deepEqual(grants.map(({ action }) => action), [`${UID}.find`]);

    await restarted.delete({ documentId, locale });
    await permissions.delete({ where: { id: grants[0].id } });
    await seedEuScoreboardPage(strapi);
    assert.equal(await restarted.findFirst({ locale }), null);
    assert.equal(await permissions.count({ where }), 1);
  } finally {
    await strapi.destroy();
  }
});

test('retrying an interrupted seed leaves an existing unpublished scoreboard alone', async (t) => {
  const boot = await createTestApp(t, 'eu-scoreboard-draft');
  const strapi = await boot();
  try {
    const pages = strapi.documents(UID);
    const entry = await pages.findFirst({ locale });
    assert.ok(entry);
    await pages.unpublish({ documentId: entry.documentId, locale });
    await strapi.store(SEED_STORE).set({ value: false });
    await seedEuScoreboardPage(strapi);
    assert.equal(await pages.findFirst({ locale, status: 'published' }), null);
    assert.equal(await pages.count({ locale, status: 'draft' }), 1);
  } finally {
    await strapi.destroy();
  }
});
