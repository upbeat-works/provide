'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_FEATURE_FLAGS, UID, seedFeatureFlags } = require('./seed');
const schema = require('../content-types/feature-flag/schema.json');

test('feature-flag schema is a non-localized singleType with only euScoreboard', () => {
  assert.equal(schema.kind, 'singleType');
  assert.equal(schema.options.draftAndPublish, false);
  assert.deepEqual(schema.pluginOptions, {});
  assert.deepEqual(Object.keys(schema.attributes), ['euScoreboard']);
  assert.equal(schema.attributes.euScoreboard.type, 'boolean');
  assert.equal(schema.attributes.euScoreboard.default, false);
  assert.equal(DEFAULT_FEATURE_FLAGS.euScoreboard, false);
});

function makeStrapi(initialEntry = null) {
  const state = {
    entry: initialEntry,
    permissions: [],
    permissionCreates: [],
    creates: [],
  };

  const strapi = {
    db: {
      query(uid) {
        if (uid === 'plugin::users-permissions.role') {
          return { findOne: async () => ({ id: 1 }) };
        }
        assert.equal(uid, 'plugin::users-permissions.permission');
        return {
          findOne: async ({ where }) => state.permissions.find((p) => p.role === where.role && p.action === where.action) ?? null,
          create: async ({ data }) => {
            state.permissionCreates.push(data);
            state.permissions.push(data);
          },
        };
      },
    },
    documents(uid) {
      assert.equal(uid, UID);
      return {
        findFirst: async () => state.entry,
        create: async ({ data }) => {
          state.entry = { id: 1, documentId: 'feature-flags-doc', ...data };
          state.creates.push(state.entry);
          return state.entry;
        },
      };
    },
  };

  return { strapi, state };
}

test('seeds euScoreboard=false and grants public read on first boot', async () => {
  const { strapi, state } = makeStrapi();
  await seedFeatureFlags(strapi);

  assert.equal(state.creates.length, 1);
  assert.deepEqual(state.creates[0], { id: 1, documentId: 'feature-flags-doc', euScoreboard: false });
  assert.deepEqual(state.permissionCreates, [{ action: 'api::feature-flag.feature-flag.find', role: 1 }]);
});

test('is idempotent and preserves an admin toggle across restarts', async () => {
  const { strapi, state } = makeStrapi({ id: 1, documentId: 'feature-flags-doc', euScoreboard: true });
  await seedFeatureFlags(strapi);
  await seedFeatureFlags(strapi);

  assert.equal(state.creates.length, 0);
  assert.equal(state.entry.euScoreboard, true);
  assert.equal(state.permissionCreates.length, 1);
});
