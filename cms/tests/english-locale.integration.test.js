'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createStrapi } = require('@strapi/strapi');
const { BACKUP_STORE, mergeEnglishLocales } = require('../src/lib/english-locale');

const INDICATOR = 'api::indicator.indicator';
const SCENARIO = 'api::scenario.scenario';
const PRESET = 'api::scenario-preset.scenario-preset';
const ABOUT = 'api::about.about';

async function createApp(t) {
  const appDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cms-english-'));
  await fs.mkdir(path.join(appDir, 'config'));
  await fs.mkdir(path.join(appDir, 'public/uploads'), { recursive: true });
  await fs.copyFile(path.join(__dirname, '../package.json'), path.join(appDir, 'package.json'));
  await fs.symlink(path.join(__dirname, '../node_modules'), path.join(appDir, 'node_modules'));
  await fs.cp(path.join(__dirname, '../src'), path.join(appDir, 'src'), { recursive: true });
  await fs.writeFile(path.join(appDir, 'src/index.js'), 'module.exports = {};\n');
  await fs.writeFile(path.join(appDir, 'config/database.js'), "module.exports = { connection: { client: 'sqlite', connection: { filename: __dirname + '/../test.db' }, useNullAsDefault: true } };\n");
  await fs.writeFile(path.join(appDir, 'config/server.js'), "module.exports = { app: { keys: ['test-key'] } };\n");
  await fs.writeFile(path.join(appDir, 'config/admin.js'), "module.exports = { auth: { secret: 'test-secret' }, apiToken: { salt: 'test-salt' }, transfer: { token: { salt: 'test-transfer' } } };\n");
  await fs.writeFile(path.join(appDir, 'config/plugins.js'), "module.exports = { 'users-permissions': { config: { jwtSecret: 'test-jwt' } } };\n");
  const strapi = createStrapi({ appDir, distDir: appDir });
  await strapi.load();
  await strapi.plugin('i18n').service('locales').create({ code: 'en-EU', name: 'English EU' });
  t.after(async () => {
    await strapi.destroy();
    await fs.rm(appDir, { recursive: true, force: true });
  });
  return { strapi, appDir };
}

test('merges English content, keeps drafts and relations, and removes en', async (t) => {
  const { strapi } = await createApp(t);
  const indicators = strapi.documents(INDICATOR);
  const unique = await indicators.create({ locale: 'en', status: 'published', data: { UID: 'unique', Description: 'Published English text' } });
  await indicators.update({ documentId: unique.documentId, locale: 'en', data: { Description: 'Unpublished edit' } });
  const privateEntry = await indicators.create({ locale: 'en', data: { UID: 'private', Description: 'Private draft' } });
  const old = await indicators.create({ locale: 'en', status: 'published', data: { UID: 'shared', Description: 'Older English text' } });
  const current = await indicators.create({ locale: 'en-EU', status: 'published', data: { UID: 'shared', Description: 'Current text' } });
  await indicators.update({ documentId: current.documentId, locale: 'en-EU', data: { Description: 'Current private edit' } });
  const scenarios = strapi.documents(SCENARIO);
  const oldScenario = await scenarios.create({ locale: 'en', status: 'published', data: { UID: 'policies', Description: 'Old scenario' } });
  const currentScenario = await scenarios.create({ locale: 'en-EU', status: 'published', data: { UID: 'policies', Description: 'Current scenario' } });
  const preset = await strapi.documents(PRESET).create({ locale: 'en', status: 'published', data: { Title: 'Only in en', Timeframe: 'T2100', scenarios: [oldScenario.documentId] } });
  await strapi.documents(ABOUT).create({ locale: 'en', status: 'published', data: { Section: [{ Title: 'About', Text: 'Older page' }] } });
  const about = await strapi.documents(ABOUT).create({ locale: 'en-EU', status: 'published', data: { Section: [{ Title: 'About', Text: 'Current page' }] } });
  const glossary = strapi.documents('api::glossary.glossary');
  await glossary.create({ locale: 'en', status: 'published', data: { Title: 'Annual maximum temperature' } });
  const term = await glossary.create({ locale: 'en-EU', status: 'published', data: { UID: '0', Title: 'Annual maximum temperature' } });
  const [permission] = await strapi.service('admin::permission').createMany([{
    action: 'plugin::content-manager.explorer.read', subject: INDICATOR, conditions: [],
    properties: { fields: ['UID', 'Description'], locales: ['en'] },
  }]);

  await mergeEnglishLocales(strapi);

  const locales = strapi.plugin('i18n').service('locales');
  assert.deepEqual((await locales.find()).map(({ code }) => code), ['en-EU']);
  assert.equal(await locales.getDefaultLocale(), 'en-EU');
  const access = await strapi.db.query('admin::permission').findOne({ where: { id: permission.id } });
  assert.deepEqual(access.properties, { fields: ['UID', 'Description'], locales: ['en-EU'] });
  assert.equal((await indicators.findOne({ documentId: unique.documentId, locale: 'en-EU', status: 'published' })).Description, 'Published English text');
  assert.equal((await indicators.findOne({ documentId: unique.documentId, locale: 'en-EU', status: 'draft' })).Description, 'Unpublished edit');
  assert.equal((await indicators.findOne({ documentId: privateEntry.documentId, locale: 'en-EU', status: 'draft' })).Description, 'Private draft');
  assert.equal(await indicators.findOne({ documentId: privateEntry.documentId, locale: 'en-EU', status: 'published' }), null);
  assert.equal((await indicators.findOne({ documentId: current.documentId, locale: 'en-EU', status: 'published' })).Description, 'Current text');
  assert.equal((await indicators.findOne({ documentId: current.documentId, locale: 'en-EU', status: 'draft' })).Description, 'Current private edit');
  assert.equal(await indicators.findOne({ documentId: old.documentId, locale: 'en' }), null);
  for (const status of ['draft', 'published']) {
    const moved = await strapi.documents(PRESET).findOne({ documentId: preset.documentId, locale: 'en-EU', status, populate: ['scenarios'] });
    assert.deepEqual(moved.scenarios.map(({ documentId }) => documentId), [currentScenario.documentId]);
  }
  const pages = await strapi.db.query(ABOUT).findMany({ where: { locale: 'en-EU', publishedAt: { $notNull: true } }, populate: ['Section'] });
  assert.equal(pages.length, 1);
  assert.equal(pages[0].documentId, about.documentId);
  assert.equal(pages[0].Section[0].Text, 'Current page');
  const terms = await glossary.findMany({ locale: 'en-EU', status: 'published' });
  assert.equal(terms.length, 1);
  assert.equal(terms[0].documentId, term.documentId);
  const backup = await strapi.store(BACKUP_STORE).get();
  assert.match(JSON.stringify(backup), /Older English text/);
  assert.match(JSON.stringify(backup), /Older page/);
  await mergeEnglishLocales(strapi);
  assert.deepEqual(await strapi.store(BACKUP_STORE).get(), backup);
});

test('moves components and missing publication variants without publishing a draft', async (t) => {
  const { strapi } = await createApp(t);
  const about = await strapi.documents(ABOUT).create({ locale: 'en', status: 'published', data: { Section: [{ Title: 'Unique', Text: 'Keep this section' }] } });
  const scenarios = strapi.documents(SCENARIO);
  const old = await scenarios.create({ locale: 'en', status: 'published', data: { UID: 'policies', Description: 'Public source', ScenarioCharacteristics: [{ Year: '2050', Description: 'Source component' }] } });
  const target = await scenarios.update({ documentId: old.documentId, locale: 'en-EU', data: { UID: 'policies', Description: 'Private target draft' } });
  const filepath = path.join(__dirname, '../src/api/landing-analysis-card/assets/impacts.png');
  const { size } = await fs.stat(filepath);
  const [media] = await strapi.plugin('upload').service('upload').upload({
    data: { fileInfo: { name: 'test.png' } },
    files: { filepath, originalFilename: 'test.png', mimetype: 'image/png', size },
  });
  const cases = strapi.documents('api::case-study-dynamic.case-study-dynamic');
  const study = await cases.create({ locale: 'en', status: 'published', data: {
    Slug: 'unique-study', CoverImage: media.id,
    MainContent: [{ __component: 'image-slider.image-slider', ImageSliderPair: [{ Image1: media.id, Image2: media.id }] }],
  } });

  await mergeEnglishLocales(strapi);

  const page = await strapi.documents(ABOUT).findOne({ documentId: about.documentId, locale: 'en-EU', status: 'published', populate: ['Section'] });
  assert.equal(page.Section[0].Text, 'Keep this section');
  const published = await scenarios.findOne({ documentId: target.documentId, locale: 'en-EU', status: 'published', populate: ['ScenarioCharacteristics'] });
  assert.equal(published.Description, 'Public source');
  assert.equal(published.ScenarioCharacteristics[0].Description, 'Source component');
  assert.equal((await scenarios.findOne({ documentId: target.documentId, locale: 'en-EU', status: 'draft' })).Description, 'Private target draft');
  const populate = { CoverImage: true, MainContent: { on: { 'image-slider.image-slider': { populate: { ImageSliderPair: { populate: ['Image1', 'Image2'] } } } } } };
  const movedStudy = await cases.findOne({ documentId: study.documentId, locale: 'en-EU', status: 'published', populate });
  assert.equal(movedStudy.CoverImage.url, media.url);
  assert.equal(movedStudy.MainContent[0].ImageSliderPair[0].Image1.url, media.url);
  const [backup] = await strapi.store(BACKUP_STORE).get();
  const savedStudy = backup.sources['api::case-study-dynamic.case-study-dynamic'].find((entry) => entry.publishedAt);
  assert.equal(savedStudy.MainContent[0].ImageSliderPair[0].Image2.url, media.url);
});

test('rolls back the whole merge when a source has more than one matching target', async (t) => {
  const { strapi } = await createApp(t);
  const page = await strapi.documents(ABOUT).create({ locale: 'en', data: { Section: [{ Text: 'Keep the source' }] } });
  const indicators = strapi.documents(INDICATOR);
  await indicators.create({ locale: 'en', data: { UID: 'shared' } });
  await indicators.create({ locale: 'en-EU', data: { UID: 'shared', Description: 'First match' } });
  await indicators.create({ locale: 'en-EU', data: { UID: 'shared', Description: 'Second match' } });

  await assert.rejects(mergeEnglishLocales(strapi), /Ambiguous en-EU match/);

  assert.ok(await strapi.documents(ABOUT).findOne({ documentId: page.documentId, locale: 'en' }));
  assert.equal(await strapi.documents(ABOUT).findOne({ documentId: page.documentId, locale: 'en-EU' }), null);
  assert.equal(await strapi.plugin('i18n').service('locales').getDefaultLocale(), 'en');
  assert.ok(await strapi.plugin('i18n').service('locales').findByCode('en'));
  assert.equal(await strapi.store(BACKUP_STORE).get(), null);
});
