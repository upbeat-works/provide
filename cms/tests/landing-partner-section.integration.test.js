'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createStrapi } = require('@strapi/strapi');
const { UID } = require('../src/api/landing-partner-section/lib/seed');

test('landing-partner-section seeds provide, sparccle, and rescue with public read and preserves edits across restarts', async () => {
  const appDir = await fs.mkdtemp(path.join(os.tmpdir(), 'landing-partners-'));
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

    const populate = {
      Block: {
        populate: {
          Coordinator: { populate: ['Logo'] },
          Partners: { populate: ['Logo'] },
        },
      },
    };
    const entries = await strapi.documents(UID).findMany({ locale: 'en-EU', status: 'published', populate });
    assert.equal(entries.length, 3);
    assert.deepEqual(entries.map((entry) => entry.Slug).sort(), ['provide', 'rescue', 'sparccle']);

    const provide = entries.find((entry) => entry.Slug === 'provide');
    assert.equal(provide.Block.Coordinator.Name, 'HU Berlin');
    assert.equal(provide.Block.Partners.length, 16);
    assert.equal(provide.Block.MobileInitialCount, 5);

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
      'populate[Block][populate][Coordinator][populate][Logo]': 'true',
      'populate[Block][populate][Partners][populate][Logo]': 'true',
    });
    const response = await fetch(`${base}/api/landing-partner-sections?${query}`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.data.length, 1);
    assert.equal(body.data[0].Block.Coordinator.Name, 'HU Berlin');
    assert.equal(body.data[0].Block.Partners.length, 16);

    const provideDraft = await strapi.documents(UID).findFirst({
      locale: 'en-EU',
      status: 'draft',
      filters: { Slug: 'provide' },
      populate,
    });
    await strapi.documents(UID).update({
      documentId: provideDraft.documentId,
      locale: 'en-EU',
      status: 'published',
      data: {
        Block: {
          ...provideDraft.Block,
          Heading: 'Edited PROVIDE partners',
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
      populate,
    });
    assert.equal(afterRestart.Block.Heading, 'Edited PROVIDE partners');
    assert.equal(afterRestart.Block.MobileInitialCount, 3);
    assert.equal(afterRestart.Block.Coordinator.Name, 'HU Berlin');
    assert.equal(afterRestart.Block.Partners.length, 16);

    const permissionsCount = await strapi.db.query('plugin::users-permissions.permission').count({
      where: { role: publicRole.id, action: `${UID}.find` },
    });
    assert.equal(permissionsCount, 1);
  } finally {
    if (strapi) await strapi.destroy();
    await fs.rm(appDir, { recursive: true, force: true });
  }
});
