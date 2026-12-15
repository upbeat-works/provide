'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createStrapi } = require('@strapi/strapi');
const { UID } = require('../src/api/feature-flag/lib/seed');

test('feature-flag single type seeds false by default, grants public read, and survives restarts', async () => {
  const appDir = await fs.mkdtemp(path.join(os.tmpdir(), 'feature-flags-'));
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

    // Bootstrap created the entry with euScoreboard=false and granted public read.
    const initial = await strapi.documents(UID).findFirst();
    assert.equal(initial.euScoreboard, false);

    const publicRole = await strapi.db.query('plugin::users-permissions.role').findOne({ where: { type: 'public' } });
    const permission = await strapi.db.query('plugin::users-permissions.permission').findOne({
      where: { role: publicRole.id, action: `${UID}.find` },
    });
    assert.ok(permission);

    const listenHttp = async (instance) => {
      await new Promise((resolve) => instance.server.listen(0, '127.0.0.1', resolve));
      return `http://127.0.0.1:${instance.server.httpServer.address().port}`;
    };

    const fetchFlag = async (base) => {
      const response = await fetch(`${base}/api/feature-flag`);
      const body = await response.json();
      assert.equal(response.status, 200, JSON.stringify(body));
      return body.data;
    };

    let base = await listenHttp(strapi);
    assert.equal((await fetchFlag(base)).euScoreboard, false);

    // Toggle the flag to true as an admin would and verify public REST API + restart persistence.
    await strapi.documents(UID).update({
      documentId: initial.documentId,
      data: { euScoreboard: true },
    });

    assert.equal((await fetchFlag(base)).euScoreboard, true);

    await strapi.destroy();
    strapi = createStrapi({ appDir, distDir: appDir });
    await strapi.load();

    base = await listenHttp(strapi);
    assert.equal((await fetchFlag(base)).euScoreboard, true);

    const permissionsCount = await strapi.db.query('plugin::users-permissions.permission').count({
      where: { role: publicRole.id, action: `${UID}.find` },
    });
    assert.equal(permissionsCount, 1);
  } finally {
    if (strapi) await strapi.destroy();
    await fs.rm(appDir, { recursive: true, force: true });
  }
});
