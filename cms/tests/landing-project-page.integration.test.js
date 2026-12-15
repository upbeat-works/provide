'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createStrapi } = require('@strapi/strapi');
const { UID } = require('../src/api/landing-project-page/lib/seed');

const POPULATE = {
  HeroLogo: true,
  Logo: true,
  Hero: true,
  LearnAbout: {
    populate: {
      Intro: true,
      Highlights: { populate: ['Items'] },
    },
  },
  Scenarios: { populate: ['Image'] },
  Explorer: true,
  Tools: {
    populate: {
      Cards: { populate: ['Image', 'Logo'] },
    },
  },
  CaseStudies: {
    populate: {
      Cards: { populate: ['Image'] },
    },
  },
  Partners: {
    populate: {
      Coordinator: { populate: ['Logo'] },
      Partners: { populate: ['Logo'] },
    },
  },
};

test('landing-project-page seeds provide, sparccle, and rescue with public read and preserves edits across restarts', async () => {
  const appDir = await fs.mkdtemp(path.join(os.tmpdir(), 'landing-project-page-'));
  let strapi;
  try {
    await fs.mkdir(path.join(appDir, 'config'));
    await fs.mkdir(path.join(appDir, 'public/uploads'), { recursive: true });
    await fs.copyFile(path.join(__dirname, '../package.json'), path.join(appDir, 'package.json'));
    await fs.symlink(path.join(__dirname, '../node_modules'), path.join(appDir, 'node_modules'));
    await fs.cp(path.join(__dirname, '../src'), path.join(appDir, 'src'), { recursive: true });
    await fs.writeFile(path.join(appDir, 'config/database.js'), "module.exports = { connection: { client: 'sqlite', connection: { filename: __dirname + '/../test.db' }, useNullAsDefault: true } };");
    await fs.writeFile(path.join(appDir, 'config/server.js'), "module.exports = { app: { keys: ['test-key'] } };");
    await fs.writeFile(path.join(appDir, 'config/admin.js'), "module.exports = { auth: { secret: 'test-secret' }, apiToken: { salt: 'test-salt' }, transfer: { token: { salt: 'test-transfer' } } };");
    await fs.writeFile(path.join(appDir, 'config/plugins.js'), "module.exports = { 'users-permissions': { config: { jwtSecret: 'test-jwt' } } };");

    strapi = createStrapi({ appDir, distDir: appDir });
    await strapi.load();

    const entries = await strapi.documents(UID).findMany({ locale: 'en-EU', status: 'published', populate: POPULATE });
    assert.equal(entries.length, 3);
    assert.deepEqual(entries.map((entry) => entry.Slug).sort(), ['provide', 'rescue', 'sparccle']);

    const provide = entries.find((entry) => entry.Slug === 'provide');
    assert.equal(provide.ThemePreset, 'provide');
    assert.equal(provide.CaseStudies.ProjectFilter, 'provide');
    assert.equal(provide.Partners.Coordinator.Name, 'HU Berlin');
    assert.equal(provide.Partners.Partners.length, 16);

    const sparccle = entries.find((entry) => entry.Slug === 'sparccle');
    assert.equal(sparccle.Hero.Title, 'SPARCCLE’s contribution to the Climate Risk Dashboard');
    assert.equal(sparccle.CaseStudies, null);

    const rescue = entries.find((entry) => entry.Slug === 'rescue');
    assert.equal(rescue.Hero.Title, 'RESCUE’s contribution to the Climate Risk Dashboard');
    assert.equal(rescue.Scenarios, null);
    assert.equal(rescue.Explorer, null);
    assert.equal(rescue.Tools, null);
    assert.equal(rescue.LearnAbout.Highlights.Items.length, 4);

    const publicRole = await strapi.db.query('plugin::users-permissions.role').findOne({ where: { type: 'public' } });
    const permission = await strapi.db.query('plugin::users-permissions.permission').findOne({
      where: { role: publicRole.id, action: `${UID}.find` },
    });
    assert.ok(permission);

    await new Promise((resolve) => strapi.server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${strapi.server.httpServer.address().port}`;
    const query = new URLSearchParams({
      locale: 'en-EU',
      'filters[Slug][$eq]': 'provide',
      'populate[HeroLogo]': 'true',
      'populate[Logo]': 'true',
      'populate[Hero]': 'true',
      'populate[LearnAbout][populate][Intro]': 'true',
      'populate[LearnAbout][populate][Highlights][populate]': '*',
      'populate[Scenarios][populate][Image]': 'true',
      'populate[Explorer]': 'true',
      'populate[Tools][populate][Cards][populate][Image]': 'true',
      'populate[Tools][populate][Cards][populate][Logo]': 'true',
      'populate[CaseStudies][populate][Cards][populate][Image]': 'true',
      'populate[Partners][populate][Coordinator][populate][Logo]': 'true',
      'populate[Partners][populate][Partners][populate][Logo]': 'true',
    });
    const response = await fetch(`${base}/api/landing-project-pages?${query}`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.data.length, 1);
    assert.equal(body.data[0].Hero.Title, 'PROVIDE’s contribution to the Climate Risk Dashboard');
    assert.equal(body.data[0].Partners.Coordinator.Name, 'HU Berlin');

    const missingResponse = await fetch(`${base}/api/landing-project-pages?locale=en-EU&filters[Slug][$eq]=unknown-project`);
    assert.equal(missingResponse.status, 200);
    const missingBody = await missingResponse.json();
    assert.deepEqual(missingBody.data, []);

    await strapi.documents(UID).create({
      locale: 'en-EU',
      status: 'draft',
      data: {
        Slug: 'secret-draft',
        Title: 'Secret Draft Project',
        ThemePreset: 'default',
        Hero: { Title: 'Secret Draft', Intro: 'Should never be public' },
      },
    });

    const { id: _draftHeroId, ...provideHeroRest } = provide.Hero;
    await strapi.documents(UID).update({
      documentId: provide.documentId,
      locale: 'en-EU',
      status: 'draft',
      data: {
        Hero: {
          ...provideHeroRest,
          Title: 'Unpublished draft PROVIDE edit',
        },
      },
    });

    for (const draftUrl of [
      `${base}/api/landing-project-pages?locale=en-EU`,
      `${base}/api/landing-project-pages?locale=en-EU&status=draft`,
      `${base}/api/landing-project-pages?locale=en-EU&publicationFilter=modified&populate[Hero]=true`,
      `${base}/api/landing-project-pages?locale=en-EU&hasPublishedVersion=false`,
      `${base}/api/landing-project-pages?locale=en-EU&status=draft&hasPublishedVersion=false`,
    ]) {
      const res = await fetch(draftUrl);
      assert.equal(res.status, 200);
      const json = await res.json();
      assert.equal(
        json.data.some((entry) => entry.Slug === 'secret-draft'),
        false,
        `Public API leaked draft entry on ${draftUrl}`
      );
      assert.deepEqual(json.data.map((entry) => entry.Slug).sort(), ['provide', 'rescue', 'sparccle']);
      const pubProvide = json.data.find((entry) => entry.Slug === 'provide');
      if (pubProvide?.Hero) {
        assert.equal(pubProvide.Hero.Title, 'PROVIDE’s contribution to the Climate Risk Dashboard');
      }
    }

    const filteredDraftRes = await fetch(`${base}/api/landing-project-pages?locale=en-EU&status=draft&filters[Slug][$eq]=secret-draft`);
    assert.equal(filteredDraftRes.status, 200);
    assert.deepEqual((await filteredDraftRes.json()).data, []);

    const authRole = await strapi.db.query('plugin::users-permissions.role').findOne({ where: { type: 'authenticated' } });
    if (authRole) {
      await strapi.db.query('plugin::users-permissions.permission').create({ data: { action: `${UID}.find`, role: authRole.id } });
      const authUser = await strapi.db.query('plugin::users-permissions.user').create({
        data: {
          username: 'reader',
          email: 'reader@example.test',
          provider: 'local',
          confirmed: true,
          blocked: false,
          role: authRole.id,
        },
      });
      const jwt = strapi.plugin('users-permissions').service('jwt').issue({ id: authUser.id });
      const authRes = await fetch(`${base}/api/landing-project-pages?locale=en-EU&status=draft&publicationFilter=modified&populate[Hero]=true`, {
        headers: { Authorization: `Bearer ${jwt}` },
      });
      assert.equal(authRes.status, 200);
      const authJson = await authRes.json();
      assert.deepEqual(authJson.data.map((entry) => entry.Slug).sort(), ['provide', 'rescue', 'sparccle']);
      assert.equal(authJson.data.find((entry) => entry.Slug === 'provide').Hero.Title, 'PROVIDE’s contribution to the Climate Risk Dashboard');
    }

    const apiToken = await strapi.admin.services['api-token-content-api'].create({
      name: 'test-preview-token',
      type: 'read-only',
      lifespan: null,
    });
    const tokenRes = await fetch(`${base}/api/landing-project-pages?locale=en-EU&status=draft&filters[Slug][$eq]=secret-draft`, {
      headers: { Authorization: `Bearer ${apiToken.accessKey}` },
    });
    assert.equal(tokenRes.status, 200);
    const tokenJson = await tokenRes.json();
    assert.equal(tokenJson.data.length, 1);
    assert.equal(tokenJson.data[0].Slug, 'secret-draft');

    await assert.rejects(
      strapi.documents(UID).create({
        locale: 'en-EU',
        status: 'published',
        data: {
          Slug: 'provide',
          Title: 'Duplicate Provide',
          ThemePreset: 'provide',
        },
      })
    );

    const provideDraft = await strapi.documents(UID).findFirst({
      locale: 'en-EU',
      status: 'draft',
      filters: { Slug: 'provide' },
      populate: POPULATE,
    });
    await strapi.documents(UID).update({
      documentId: provideDraft.documentId,
      locale: 'en-EU',
      status: 'published',
      data: {
        Hero: {
          ...provideDraft.Hero,
          Title: 'Edited PROVIDE hero',
        },
        Partners: {
          ...provideDraft.Partners,
          MobileInitialCount: 3,
        },
      },
    });

    await strapi.destroy();
    strapi = createStrapi({ appDir, distDir: appDir });
    await strapi.load();

    const afterRestart = await strapi.documents(UID).findFirst({
      locale: 'en-EU',
      status: 'published',
      filters: { Slug: 'provide' },
      populate: POPULATE,
    });
    assert.equal(afterRestart.Hero.Title, 'Edited PROVIDE hero');
    assert.equal(afterRestart.Partners.MobileInitialCount, 3);
    assert.equal(afterRestart.Partners.Coordinator.Name, 'HU Berlin');
    assert.equal(afterRestart.Partners.Partners.length, 16);

    const permissionsCount = await strapi.db.query('plugin::users-permissions.permission').count({
      where: { role: publicRole.id, action: `${UID}.find` },
    });
    assert.equal(permissionsCount, 1);
  } finally {
    if (strapi) await strapi.destroy();
    await fs.rm(appDir, { recursive: true, force: true });
  }
});
