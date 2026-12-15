'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createStrapi } = require('@strapi/strapi');
const { DEFAULT_ALT_TEXT, UID } = require('../src/api/feature-flag/lib/seed');

test('feature-flag single type seeds false + default alt texts, grants public read, and survives restarts', async () => {
  const appDir = await fs.mkdtemp(path.join(os.tmpdir(), 'feature-flags-'));
  let strapi;
  try {
    await fs.mkdir(path.join(appDir, 'config'));
    await fs.mkdir(path.join(appDir, 'public/uploads'), { recursive: true });
    await fs.copyFile(path.join(__dirname, '../package.json'), path.join(appDir, 'package.json'));
    await fs.symlink(path.join(__dirname, '../node_modules'), path.join(appDir, 'node_modules'));
    await fs.cp(path.join(__dirname, '../src'), path.join(appDir, 'src'), { recursive: true });
    await fs.writeFile(
      path.join(appDir, 'config/database.js'),
      "module.exports = { connection: { client: 'sqlite', connection: { filename: __dirname + '/../test.db' }, useNullAsDefault: true } };"
    );
    await fs.writeFile(path.join(appDir, 'config/server.js'), "module.exports = { app: { keys: ['test-key'] } };");
    await fs.writeFile(
      path.join(appDir, 'config/admin.js'),
      "module.exports = { auth: { secret: 'test-secret' }, apiToken: { salt: 'test-salt' }, transfer: { token: { salt: 'test-transfer' } } };"
    );
    await fs.writeFile(
      path.join(appDir, 'config/plugins.js'),
      "module.exports = { 'users-permissions': { config: { jwtSecret: 'test-jwt' } } };"
    );

    strapi = createStrapi({ appDir, distDir: appDir });
    await strapi.load();

    // Bootstrap created the entry with euScoreboard=false, default alt texts, and public read.
    const initial = await strapi.documents(UID).findFirst();
    assert.equal(initial.euScoreboard, false);
    for (const [key, value] of Object.entries(DEFAULT_ALT_TEXT)) {
      assert.equal(initial[key], value);
    }

    const publicRole = await strapi.db.query('plugin::users-permissions.role').findOne({ where: { type: 'public' } });
    const permission = await strapi.db.query('plugin::users-permissions.permission').findOne({
      where: { role: publicRole.id, action: `${UID}.find` },
    });
    assert.ok(permission);

    // Toggle the flag and customize alt text as an editor would, then verify restart persistence.
    await strapi.documents(UID).update({
      documentId: initial.documentId,
      data: { euScoreboard: true, homeProjectIntroWhenOff: 'Custom editor intro', aboutSparccleTextWhenOff: '' },
    });

    const queriedLikeFrontend = await strapi.documents(UID).findFirst({ locale: 'en-EU', populate: '*' });
    assert.equal(queriedLikeFrontend.euScoreboard, true);
    assert.equal(queriedLikeFrontend.homeProjectIntroWhenOff, 'Custom editor intro');

    await strapi.destroy();
    strapi = createStrapi({ appDir, distDir: appDir });
    await strapi.load();

    const afterRestart = await strapi.documents(UID).findFirst();
    assert.equal(afterRestart.euScoreboard, true);
    assert.equal(afterRestart.homeProjectIntroWhenOff, 'Custom editor intro');
    assert.equal(afterRestart.aboutSparccleTextWhenOff, '');

    const permissionsCount = await strapi.db.query('plugin::users-permissions.permission').count({
      where: { role: publicRole.id, action: `${UID}.find` },
    });
    assert.equal(permissionsCount, 1);
  } finally {
    if (strapi) await strapi.destroy();
    await fs.rm(appDir, { recursive: true, force: true });
  }
});
