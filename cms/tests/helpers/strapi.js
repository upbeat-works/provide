'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { Client } = require('pg');
const { createStrapi } = require('@strapi/strapi');

async function postgresConnection(t) {
  const schema = 'cms_test_' + randomUUID().replaceAll('-', '');
  const connection = {
    host: process.env.DATABASE_HOST ?? 'localhost',
    port: Number(process.env.DATABASE_PORT ?? 5432),
    database: process.env.CMS_TEST_DATABASE,
    user: process.env.DATABASE_USERNAME ?? 'postgres',
    password: process.env.DATABASE_PASSWORD ?? 'postgres',
    schema,
  };
  const client = new Client(connection);
  await client.connect();
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
  } catch (error) {
    await client.end();
    throw error;
  }
  t.after(async () => {
    try {
      await client.query(`DROP SCHEMA "${schema}" CASCADE`);
    } finally {
      await client.end();
    }
  });
  return { client: 'postgres', searchPath: [schema], connection };
}

async function createTestApp(t, name, { client = 'sqlite' } = {}) {
  const appDir = await fs.mkdtemp(path.join(os.tmpdir(), `${name}-`));
  t.after(() => fs.rm(appDir, { recursive: true, force: true }));
  await fs.mkdir(path.join(appDir, 'config'));
  await fs.mkdir(path.join(appDir, 'public/uploads'), { recursive: true });
  await fs.copyFile(path.join(__dirname, '../../package.json'), path.join(appDir, 'package.json'));
  await fs.symlink(path.join(__dirname, '../../node_modules'), path.join(appDir, 'node_modules'));
  await fs.cp(path.join(__dirname, '../../src'), path.join(appDir, 'src'), { recursive: true });
  await fs.writeFile(path.join(appDir, 'config/server.js'), "module.exports = { app: { keys: ['test-key'] } };");
  await fs.writeFile(path.join(appDir, 'config/admin.js'), `module.exports = {
    secrets: { encryptionKey: 'test-key'.repeat(4) },
    auth: { secret: 'test-secret' },
    apiToken: { salt: 'test-salt' },
    transfer: { token: { salt: 'test-transfer' } },
  };`);
  await fs.writeFile(path.join(appDir, 'config/plugins.js'), "module.exports = { 'users-permissions': { config: { jwtSecret: 'test-jwt' } } };");

  const database = client === 'postgres'
    ? await postgresConnection(t)
    : { client, connection: { filename: path.join(appDir, 'test.db') }, useNullAsDefault: true };
  return () => {
    const app = createStrapi({ appDir, distDir: appDir });
    app.config.set('database.connection', database);
    return app.load();
  };
}

module.exports = { createTestApp };
