'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { LANDING_PARTNER_SECTIONS, UID, seedLandingPartnerSections } = require('./seed');
const collectionSchema = require('../content-types/landing-partner-section/schema.json');
const sectionSchema = require('../../../components/landing/partners-section.json');
const itemSchema = require('../../../components/landing/partner-item.json');

test('Strapi collection and components declare every field used by the seeded partner blocks', () => {
  assert.equal(collectionSchema.kind, 'collectionType');
  assert.equal(collectionSchema.pluginOptions.i18n.localized, true);
  assert.equal(collectionSchema.attributes.Block.component, 'landing.partners-section');
  assert.equal(sectionSchema.attributes.Coordinator.component, 'landing.partner-item');
  assert.equal(sectionSchema.attributes.Partners.component, 'landing.partner-item');
  assert.equal(sectionSchema.attributes.MobileInitialCount.type, 'integer');
  assert.equal(itemSchema.attributes.Logo.type, 'media');
  assert.equal(itemSchema.attributes.Logo.multiple, false);
  assert.deepEqual(itemSchema.attributes.Logo.allowedTypes, ['images']);

  for (const entry of LANDING_PARTNER_SECTIONS) {
    for (const field of Object.keys(entry)) {
      assert.ok(collectionSchema.attributes[field], `collection schema is missing ${field}`);
    }
    for (const field of Object.keys(entry.Block)) {
      assert.ok(sectionSchema.attributes[field], `partners-section schema is missing ${field}`);
    }
    for (const partner of [entry.Block.Coordinator, ...entry.Block.Partners]) {
      for (const field of Object.keys(partner)) {
        assert.ok(itemSchema.attributes[field], `partner-item schema is missing ${field}`);
      }
    }
  }
});

test('seeded blocks match expected partner counts for provide, sparccle, and rescue', () => {
  const bySlug = Object.fromEntries(LANDING_PARTNER_SECTIONS.map((entry) => [entry.Slug, entry]));
  assert.equal(1 + bySlug.provide.Block.Partners.length, 17);
  assert.equal(1 + bySlug.sparccle.Block.Partners.length, 13);
  assert.equal(1 + bySlug.rescue.Block.Partners.length, 17);
});

function makeStrapi(existing = []) {
  const state = { entries: [...existing], permissions: [], creates: [], permissionCreates: [], locales: ['en-EU'], completed: false };
  const strapi = {
    store: () => ({
      get: async () => state.completed,
      set: async ({ value }) => {
        state.completed = value;
      },
    }),
    plugin: () => ({
      service: () => ({
        find: async () => state.locales.map((code) => ({ code })),
        create: async ({ code }) => {
          state.locales.push(code);
        },
      }),
    }),
    db: {
      query(uid) {
        if (uid === 'plugin::users-permissions.role') return { findOne: async () => ({ id: 1 }) };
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
    documents: () => ({
      findFirst: async ({ locale, filters }) => state.entries.find((entry) => entry.locale === locale && entry.Slug === filters.Slug),
      create: async ({ locale, status, data }) => {
        assert.ok(state.locales.includes(locale));
        assert.equal(status, 'published');
        const entry = { id: state.entries.length + 1, documentId: `partners-${state.entries.length + 1}`, locale, publishedAt: new Date(), ...data };
        state.creates.push(entry);
        state.entries.push(entry);
        return entry;
      },
      update: async ({ documentId, locale, status, data }) => {
        assert.equal(status, 'published');
        const entry = { id: state.entries.length + 1, documentId, locale, publishedAt: new Date(), ...data };
        state.creates.push(entry);
        state.entries.push(entry);
        return entry;
      },
    }),
  };
  return { strapi, state };
}

test('seeds all three project partner sections published and grants public read once', async () => {
  const { strapi, state } = makeStrapi();
  await seedLandingPartnerSections(strapi, ['en-EU']);

  assert.deepEqual(
    state.creates.map((entry) => entry.Slug),
    ['provide', 'sparccle', 'rescue']
  );
  assert.equal(
    state.creates.every((entry) => entry.publishedAt instanceof Date),
    true
  );
  assert.deepEqual(state.permissionCreates, [{ action: `${UID}.find`, role: 1 }]);
});

test('is idempotent and preserves editor changes and deletions after the initial seed', async () => {
  const { strapi, state } = makeStrapi();
  await seedLandingPartnerSections(strapi, ['en-EU']);
  state.entries.splice(0, 1);
  state.entries[0].Block.Heading = 'Editor custom heading';
  const snapshot = structuredClone(state.entries);

  await seedLandingPartnerSections(strapi, ['en-EU']);
  assert.deepEqual(state.entries, snapshot);
  assert.equal(state.permissionCreates.length, 1);

  // Even when store flag is already set, missing public permission is still restored.
  state.permissions = [];
  await seedLandingPartnerSections(strapi, ['en-EU']);
  assert.equal(state.permissionCreates.length, 2);
});

test('recovers from partial failure without duplicating already-created entries', async () => {
  const { strapi, state } = makeStrapi();
  const documents = strapi.documents();
  const originalCreate = documents.create;
  let calls = 0;
  strapi.documents = () => ({
    ...documents,
    create: async (args) => {
      calls += 1;
      if (calls === 2) throw new Error('disk full');
      return originalCreate(args);
    },
  });

  await assert.rejects(seedLandingPartnerSections(strapi, ['en-EU']), /disk full/);
  assert.equal(state.completed, false);
  assert.equal(state.entries.length, 1);

  strapi.documents = () => documents;
  await seedLandingPartnerSections(strapi, ['en-EU']);
  assert.equal(state.completed, true);
  assert.deepEqual(
    state.entries.map((entry) => entry.Slug),
    ['provide', 'sparccle', 'rescue']
  );
});
