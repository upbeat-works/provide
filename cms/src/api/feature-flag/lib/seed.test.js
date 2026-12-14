'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_ALT_TEXT, DEFAULT_FEATURE_FLAGS, UID, seedFeatureFlags } = require('./seed');
const schema = require('../content-types/feature-flag/schema.json');

test('feature-flag schema declares euScoreboard and optional alt-text fields', () => {
  assert.equal(schema.kind, 'singleType');
  assert.equal(schema.options.draftAndPublish, false);
  assert.deepEqual(schema.pluginOptions, {});
  assert.equal(schema.attributes.euScoreboard.type, 'boolean');
  assert.equal(schema.attributes.euScoreboard.default, false);
  assert.equal(schema.attributes.homeHeroTextWhenOff.type, 'text');
  assert.equal(schema.attributes.homeProjectIntroWhenOff.type, 'richtext');
  assert.equal(schema.attributes.aboutSparccleTextWhenOff.type, 'richtext');
  assert.equal(schema.attributes.sparccleHeroTextWhenOff.type, 'text');
  assert.equal(DEFAULT_FEATURE_FLAGS.euScoreboard, false);
  for (const key of Object.keys(DEFAULT_ALT_TEXT)) {
    assert.ok(schema.attributes[key], `schema is missing ${key}`);
  }
});

function makeStrapi(initialEntry = null, { altTextSeeded = false } = {}) {
  const state = {
    entry: initialEntry,
    permissions: [],
    permissionCreates: [],
    creates: [],
    updates: [],
    altTextSeeded,
  };

  const strapi = {
    store: () => ({
      get: async () => state.altTextSeeded,
      set: async ({ value }) => {
        state.altTextSeeded = value;
      },
    }),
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
        update: async ({ documentId, data }) => {
          assert.equal(documentId, state.entry.documentId);
          state.entry = { ...state.entry, ...data };
          state.updates.push(data);
          return state.entry;
        },
      };
    },
  };

  return { strapi, state };
}

test('seeds euScoreboard=false, default alt texts, and grants public read on first boot', async () => {
  const { strapi, state } = makeStrapi();
  await seedFeatureFlags(strapi);

  assert.equal(state.creates.length, 1);
  assert.deepEqual(state.creates[0], { id: 1, documentId: 'feature-flags-doc', ...DEFAULT_FEATURE_FLAGS });
  assert.equal(state.altTextSeeded, true);
  assert.deepEqual(state.permissionCreates, [{ action: 'api::feature-flag.feature-flag.find', role: 1 }]);
});

test('fills missing alt-text defaults once on upgrade without overwriting euScoreboard or editor text', async () => {
  const { strapi, state } = makeStrapi({
    id: 1,
    documentId: 'feature-flags-doc',
    euScoreboard: true,
    homeHeroTextWhenOff: 'Custom editor subtitle',
    homeProjectIntroWhenOff: null,
  });

  await seedFeatureFlags(strapi);

  assert.equal(state.creates.length, 0);
  assert.equal(state.updates.length, 1);
  assert.equal(state.entry.euScoreboard, true);
  assert.equal(state.entry.homeHeroTextWhenOff, 'Custom editor subtitle');
  assert.equal(state.entry.homeProjectIntroWhenOff, DEFAULT_ALT_TEXT.homeProjectIntroWhenOff);
  assert.equal(state.entry.aboutSparccleTextWhenOff, DEFAULT_ALT_TEXT.aboutSparccleTextWhenOff);
  assert.equal(state.entry.sparccleHeroTextWhenOff, DEFAULT_ALT_TEXT.sparccleHeroTextWhenOff);

  // Subsequent restarts preserve editor edits and even intentionally cleared fields.
  state.entry.homeHeroTextWhenOff = '';
  await seedFeatureFlags(strapi);
  assert.equal(state.updates.length, 1);
  assert.equal(state.entry.homeHeroTextWhenOff, '');
});
