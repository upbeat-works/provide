'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createStrapi } = require('@strapi/strapi');
const { applyCoverage } = require('../scripts/seed-case-study-coverage');
const { UID, SEED_STORE, seedLandingAnalysisCards } = require('../src/api/landing-analysis-card/lib/seed');
const { rekeyScenarios } = require('../scripts/rekey-scenario-uids');
const { seedAdaptationCaseStudy } = require('../scripts/create-adaptation-case-study');
const { seedLandingProject, UID: PROJECT_UID } = require('../scripts/seed-landing-project');

async function listCards(strapi, status) {
  return strapi.documents(UID).findMany({ locale: 'en-EU', status, populate: ['Image'] });
}

for (const setup of ['fresh', 'upgrade']) {
  test(`${setup}: uses one English locale and preserves edits after restart`, async (t) => {
    const appDir = await fs.mkdtemp(path.join(os.tmpdir(), 'landing-cards-'));
    let strapi;
    try {
      await fs.mkdir(path.join(appDir, 'config'));
      await fs.mkdir(path.join(appDir, 'public/uploads'), { recursive: true });
      await fs.mkdir(path.join(appDir, 'src/api'), { recursive: true });
      await fs.copyFile(path.join(__dirname, '../package.json'), path.join(appDir, 'package.json'));
      await fs.symlink(path.join(__dirname, '../node_modules'), path.join(appDir, 'node_modules'));
      await fs.cp(path.join(__dirname, '../src'), path.join(appDir, 'src'), { recursive: true });
      await fs.writeFile(path.join(appDir, 'config/database.js'),
        "module.exports = { connection: { client: 'sqlite', connection: { filename: __dirname + '/../test.db' }, useNullAsDefault: true } };");
      await fs.writeFile(path.join(appDir, 'config/server.js'),
        "module.exports = { app: { keys: ['test-key'] } };");
      await fs.writeFile(path.join(appDir, 'config/admin.js'),
        "module.exports = { auth: { secret: 'test-secret' }, apiToken: { salt: 'test-salt' }, transfer: { token: { salt: 'test-transfer' } } };");
      await fs.writeFile(path.join(appDir, 'config/plugins.js'),
        "module.exports = { 'users-permissions': { config: { jwtSecret: 'test-jwt' } } };");

      if (setup === 'upgrade') {
        const schemaPath = path.join(appDir, 'src/api/landing-analysis-card/content-types/landing-analysis-card/schema.json');
        const indexPath = path.join(appDir, 'src/index.js');
        const mediaSchema = await fs.readFile(schemaPath, 'utf8');
        const bootstrap = await fs.readFile(indexPath, 'utf8');
        const oldSchema = JSON.parse(mediaSchema);
        oldSchema.attributes.Image = { type: 'string', pluginOptions: { i18n: { localized: true } } };
        await fs.writeFile(schemaPath, JSON.stringify(oldSchema));
        await fs.writeFile(indexPath, bootstrap.replace('await seedLandingAnalysisImages(strapi);', ''));
        strapi = createStrapi({ appDir, distDir: appDir });
        await strapi.load();
        const oldEntries = await strapi.documents(UID).findMany({ locale: 'en-EU', status: 'published' });
        for (const entry of oldEntries) {
          await strapi.documents(UID).update({ documentId: entry.documentId, locale: entry.locale, status: 'published',
            data: { Image: '/img/old-image.png', Description: 'Editor text to preserve' },
          });
        }
        await strapi.destroy();
        strapi = null;
        await fs.writeFile(schemaPath, mediaSchema);
        await fs.writeFile(indexPath, bootstrap);
        delete require.cache[require.resolve(schemaPath)];
        delete require.cache[require.resolve(indexPath)];
      }

      strapi = createStrapi({ appDir, distDir: appDir });
      await strapi.load();
      await seedLandingProject(strapi);
      const project = await strapi.documents(PROJECT_UID).findFirst({ locale: 'en-EU', status: 'published' });
      assert.ok(project);
      await seedAdaptationCaseStudy(strapi);
      await seedAdaptationCaseStudy(strapi);
      const studies = await strapi.documents('api::case-study-dynamic.case-study-dynamic').findMany({ locale: 'en-EU', status: 'published' });
      assert.equal(studies.length, 1);
      assert.deepEqual((await strapi.plugin('i18n').service('locales').find()).map(({ code }) => code), ['en-EU']);
      const scenarios = strapi.documents('api::scenario.scenario');
      const scenario = await scenarios.create({ locale: 'en-EU', status: 'published', data: { UID: 'curpol', Description: 'Published description' } });
      await scenarios.update({ documentId: scenario.documentId, locale: 'en-EU', data: { Description: 'Draft description' } });
      const privateScenario = await scenarios.create({ locale: 'en-EU', data: { UID: 'gs', Description: 'Private scenario' } });
      await rekeyScenarios(strapi);
      const published = await scenarios.findOne({ documentId: scenario.documentId, locale: 'en-EU', status: 'published' });
      const draft = await scenarios.findOne({ documentId: scenario.documentId, locale: 'en-EU', status: 'draft' });
      assert.equal(published.UID, '2020 Climate Policies');
      assert.equal(draft.UID, '2020 Climate Policies');
      assert.equal(published.Description, 'Published description');
      assert.equal(draft.Description, 'Draft description');
      assert.equal(await scenarios.findOne({ documentId: privateScenario.documentId, locale: 'en-EU', status: 'published' }), null);
      const entries = await listCards(strapi, 'published');
      assert.equal(entries.length, 2);
      for (const entry of entries) {
        if (setup === 'upgrade') assert.equal(entry.Description, 'Editor text to preserve');
        assert.ok(entry.Image?.id, 'card must reference a media entry');
        assert.match(entry.Image.url, /^\/uploads\//);
      }

      assert.equal(await strapi.db.query('plugin::upload.file').count(), 2);
      await strapi.documents(UID).delete({ documentId: entries[0].documentId, locale: entries[0].locale });
      await strapi.documents(UID).update({ documentId: entries[1].documentId, locale: entries[1].locale, data: { Key: 'edited-key', Image: null } });
      await strapi.documents(UID).unpublish({ documentId: entries[1].documentId, locale: entries[1].locale });
      await strapi.destroy();
      strapi = createStrapi({ appDir, distDir: appDir });
      await strapi.load();

      const remaining = await listCards(strapi, 'draft');
      assert.equal(remaining.length, 1);
      const edited = remaining.find((entry) => entry.documentId === entries[1].documentId && entry.locale === entries[1].locale);
      assert.equal(edited.Key, 'edited-key');
      assert.equal(edited.publishedAt, null);
      assert.equal(edited.Image, null);
      assert.equal(await strapi.db.query('plugin::upload.file').count(), 2);
      assert.deepEqual((await strapi.plugin('i18n').service('locales').find()).map(({ code }) => code), ['en-EU']);
      await t.test('keeps existing cards while filling missing initial content', async () => {
        for (const card of remaining) await strapi.documents(UID).delete({ documentId: card.documentId, locale: card.locale });
        await strapi.store(SEED_STORE).delete();
        const euCard = await strapi.documents(UID).create({ locale: 'en-EU', status: 'published', data: { Key: 'avoid-future-impacts', Path: '/impacts/avoid', Description: 'Keep this editor text' } });
        await seedLandingAnalysisCards(strapi);
        assert.equal((await listCards(strapi, 'published')).length, 2);
        const keptCard = await strapi.documents(UID).findOne({ documentId: euCard.documentId, locale: 'en-EU', status: 'published' });
        assert.equal(keptCard.Description, 'Keep this editor text');
      });

      await t.test('repeated seeds keep project and adaptation document IDs', async () => {
        await seedLandingProject(strapi);
        const savedProject = await strapi.documents(PROJECT_UID).findFirst({ locale: 'en-EU' });
        assert.equal(savedProject.documentId, project.documentId);
        const cases = strapi.documents('api::case-study-dynamic.case-study-dynamic');
        await seedAdaptationCaseStudy(strapi);
        const adaptation = await cases.findFirst({ locale: 'en-EU', filters: { Slug: 'adaptation' } });
        assert.equal(adaptation.documentId, studies[0].documentId);
      });

      await t.test('coverage repairs leave published content and private drafts separate', async () => {
        const caseStudies = strapi.documents('api::case-study-dynamic.case-study-dynamic');
        const publicStudy = await caseStudies.create({ locale: 'en-EU', status: 'published', data: { Slug: 'coverage-public', Title: 'Public title' } });
        await caseStudies.update({ documentId: publicStudy.documentId, locale: 'en-EU', data: { Title: 'Private title' } });
        const privateStudy = await caseStudies.create({ locale: 'en-EU', data: { Slug: 'coverage-private', Title: 'Private study' } });
        await applyCoverage(strapi, [
          { slug: 'coverage-public', covers: ['PT'], isDefault: true },
          { slug: 'coverage-private', covers: ['AT'], isDefault: false },
        ]);
        const publicAfter = await caseStudies.findOne({ documentId: publicStudy.documentId, locale: 'en-EU', status: 'published' });
        const draftAfter = await caseStudies.findOne({ documentId: publicStudy.documentId, locale: 'en-EU', populate: ['Covers'] });
        assert.equal(publicAfter.Title, 'Public title');
        assert.equal(draftAfter.Title, 'Private title');
        assert.deepEqual(draftAfter.Covers.map((entry) => entry.GeographyId), ['PT']);
        assert.equal(await caseStudies.findOne({ documentId: privateStudy.documentId, locale: 'en-EU', status: 'published' }), null);
      });
    } finally {
      if (strapi) await strapi.destroy();
      await fs.rm(appDir, { recursive: true, force: true });
    }
  });

}
