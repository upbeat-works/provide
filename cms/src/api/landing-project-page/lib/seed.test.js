'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { LANDING_PROJECT_PAGES, PARTNER_SECTION_UID, UID, seedLandingProjectPages } = require('./seed');
const collectionSchema = require('../content-types/landing-project-page/schema.json');
const heroSchema = require('../../../components/landing/project-hero.json');
const learnAboutSchema = require('../../../components/landing/project-learn-about.json');
const introSchema = require('../../../components/landing/project-intro.json');
const highlightsSchema = require('../../../components/landing/project-highlights.json');
const highlightSchema = require('../../../components/landing/project-highlight.json');
const scenariosSchema = require('../../../components/landing/project-scenarios.json');
const explorerSchema = require('../../../components/landing/project-explorer.json');
const toolsSchema = require('../../../components/landing/project-tools.json');
const toolCardSchema = require('../../../components/landing/project-tool-card.json');
const caseStudiesSchema = require('../../../components/landing/project-case-studies.json');
const caseStudyCardSchema = require('../../../components/landing/project-case-study-card.json');
const partnersSectionSchema = require('../../../components/landing/partners-section.json');
const partnerItemSchema = require('../../../components/landing/partner-item.json');

function assertFieldsPresent(object, schema, label) {
  for (const field of Object.keys(object)) {
    assert.ok(schema.attributes[field], `${label} schema is missing attribute "${field}"`);
  }
}

test('Strapi collection and all section components declare every field used by seeded pages', () => {
  assert.equal(collectionSchema.kind, 'collectionType');
  assert.equal(collectionSchema.pluginOptions.i18n.localized, true);
  assert.equal(collectionSchema.attributes.Slug.unique, true);
  assert.equal(collectionSchema.attributes.Slug.regex, '^[a-z0-9]+(?:-[a-z0-9]+)*$');

  for (const page of LANDING_PROJECT_PAGES) {
    assertFieldsPresent(page, collectionSchema, 'landing-project-page');
    assert.ok(collectionSchema.attributes.ThemePreset.enum.includes(page.ThemePreset));

    if (page.Hero) assertFieldsPresent(page.Hero, heroSchema, 'project-hero');
    if (page.LearnAbout) {
      assertFieldsPresent(page.LearnAbout, learnAboutSchema, 'project-learn-about');
      if (page.LearnAbout.Intro) assertFieldsPresent(page.LearnAbout.Intro, introSchema, 'project-intro');
      if (page.LearnAbout.Highlights) {
        assertFieldsPresent(page.LearnAbout.Highlights, highlightsSchema, 'project-highlights');
        for (const item of page.LearnAbout.Highlights.Items ?? []) {
          assertFieldsPresent(item, highlightSchema, 'project-highlight');
        }
      }
    }
    if (page.Scenarios) assertFieldsPresent(page.Scenarios, scenariosSchema, 'project-scenarios');
    if (page.Explorer) assertFieldsPresent(page.Explorer, explorerSchema, 'project-explorer');
    if (page.Tools) {
      assertFieldsPresent(page.Tools, toolsSchema, 'project-tools');
      for (const card of page.Tools.Cards ?? []) {
        assertFieldsPresent(card, toolCardSchema, 'project-tool-card');
      }
    }
    if (page.CaseStudies) {
      assertFieldsPresent(page.CaseStudies, caseStudiesSchema, 'project-case-studies');
      for (const card of page.CaseStudies.Cards ?? []) {
        assertFieldsPresent(card, caseStudyCardSchema, 'project-case-study-card');
      }
    }
    if (page.Partners) {
      assertFieldsPresent(page.Partners, partnersSectionSchema, 'partners-section');
      if (page.Partners.Coordinator) assertFieldsPresent(page.Partners.Coordinator, partnerItemSchema, 'partner-item');
      for (const partner of page.Partners.Partners ?? []) {
        assertFieldsPresent(partner, partnerItemSchema, 'partner-item');
      }
    }
  }
});

test('seeded pages match expected counts and structure for provide, sparccle, and rescue', () => {
  const bySlug = Object.fromEntries(LANDING_PROJECT_PAGES.map((page) => [page.Slug, page]));
  assert.equal(1 + bySlug.provide.Partners.Partners.length, 17);
  assert.equal(1 + bySlug.sparccle.Partners.Partners.length, 13);
  assert.equal(1 + bySlug.rescue.Partners.Partners.length, 17);
  assert.equal(bySlug.rescue.Explorer, null);
  assert.equal(bySlug.rescue.Tools, null);
  assert.equal(bySlug.provide.CaseStudies.UseCmsCaseStudies, true);
  assert.equal(bySlug.sparccle.CaseStudies.UseCmsCaseStudies, false);
  assert.equal(bySlug.sparccle.LearnAbout.Highlights, null);
  assert.ok(!/PROVIDE/i.test(bySlug.sparccle.Explorer.Heading));
  assert.equal(bySlug.rescue.Scenarios.Description, '');
  assert.equal(bySlug.rescue.Scenarios.LinkLabel, '');
  for (const page of LANDING_PROJECT_PAGES) {
    assert.ok(!JSON.stringify(page).includes('PLACEHOLDER TEXT'));
  }
});

function makeStrapi({ existing = [], contentTypes = {}, legacyPartnerSections = [] } = {}) {
  const state = { entries: [...existing], permissions: [], creates: [], permissionCreates: [], locales: ['en-EU'], completed: false };
  const strapi = {
    contentTypes,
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
    documents(uid) {
      if (uid === PARTNER_SECTION_UID) {
        return {
          findFirst: async ({ locale, status, filters }) =>
            legacyPartnerSections.find((entry) => entry.locale === locale && entry.Slug === filters.Slug && (!status || status === entry.status)) ?? null,
        };
      }
      assert.equal(uid, UID);
      return {
        findFirst: async ({ locale, filters }) => state.entries.find((entry) => entry.locale === locale && entry.Slug === filters.Slug),
        create: async ({ locale, status, data }) => {
          assert.ok(state.locales.includes(locale));
          assert.equal(status, 'published');
          const entry = { id: state.entries.length + 1, documentId: `page-${state.entries.length + 1}`, locale, publishedAt: new Date(), ...data };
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
      };
    },
  };
  return { strapi, state };
}

test('seeds all three project landing pages published and grants public read once', async () => {
  const { strapi, state } = makeStrapi();
  await seedLandingProjectPages(strapi, ['en-EU']);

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

test('is idempotent and preserves editor changes and deletions across restarts', async () => {
  const { strapi, state } = makeStrapi();
  await seedLandingProjectPages(strapi, ['en-EU']);
  state.entries.splice(1, 1);
  state.entries[0].Hero.Title = 'Editor custom hero';
  const snapshot = structuredClone(state.entries);

  await seedLandingProjectPages(strapi, ['en-EU']);
  assert.deepEqual(state.entries, snapshot);
  assert.equal(state.permissionCreates.length, 1);

  state.permissions = [];
  await seedLandingProjectPages(strapi, ['en-EU']);
  assert.equal(state.permissionCreates.length, 2);
});

test('migrates existing landing-partner-section edits into newly seeded project page when legacy type exists', async () => {
  const { strapi, state } = makeStrapi({
    contentTypes: { [PARTNER_SECTION_UID]: {} },
    legacyPartnerSections: [
      {
        Slug: 'provide',
        locale: 'en-EU',
        status: 'published',
        Block: {
          id: 99,
          Eyebrow: 'CUSTOM',
          Heading: 'Editor custom partners heading',
          Coordinator: { id: 101, Name: 'Custom Lead', FullName: 'Custom Lead Org', Country: 'AT', Logo: { id: 77, url: '/uploads/lead.png' }, Order: 0 },
          Partners: [{ id: 102, Name: 'Custom Member', FullName: 'Custom Member Org', Country: 'DE', Order: 1 }],
        },
      },
    ],
  });

  await seedLandingProjectPages(strapi, ['en-EU']);
  const provide = state.entries.find((entry) => entry.Slug === 'provide');
  assert.equal(provide.Partners.Heading, 'Editor custom partners heading');
  assert.equal(provide.Partners.id, undefined);
  assert.equal(provide.Partners.Coordinator.Logo, 77);
  assert.equal(provide.Partners.Partners.length, 1);
});

test('does not publish draft-only legacy partner sections and logs errors instead of swallowing silently', async () => {
  const logs = [];
  const { strapi, state } = makeStrapi({
    contentTypes: { [PARTNER_SECTION_UID]: {} },
    legacyPartnerSections: [
      {
        Slug: 'provide',
        locale: 'en-EU',
        status: 'draft',
        Block: {
          Heading: 'Draft-only partners heading',
          Coordinator: { Name: 'Draft Lead', Order: 0 },
          Partners: [],
        },
      },
    ],
  });

  const origDocuments = strapi.documents.bind(strapi);
  strapi.documents = (uid) => {
    const api = origDocuments(uid);
    if (uid !== PARTNER_SECTION_UID) return api;
    return {
      findFirst: async ({ filters, status }) => {
        if (filters.Slug === 'sparccle') throw new Error('legacy read failure');
        return api.findFirst({ locale: 'en-EU', status, filters });
      },
    };
  };

  await seedLandingProjectPages(strapi, ['en-EU'], (msg) => logs.push(msg));
  const provide = state.entries.find((entry) => entry.Slug === 'provide');
  assert.equal(provide.Partners.Heading, 'The PROVIDE partners');
  assert.ok(logs.some((msg) => msg.includes('failed to read legacy') && msg.includes('legacy read failure')));
});

test('recovers from partial seed failure without duplicating pages', async () => {
  const { strapi, state } = makeStrapi();
  const docs = strapi.documents(UID);
  const originalCreate = docs.create;
  let calls = 0;
  strapi.documents = () => ({
    ...docs,
    create: async (args) => {
      calls += 1;
      if (calls === 2) throw new Error('disk full');
      return originalCreate(args);
    },
  });

  await assert.rejects(seedLandingProjectPages(strapi, ['en-EU']), /disk full/);
  assert.equal(state.completed, false);
  assert.equal(state.entries.length, 1);

  strapi.documents = () => docs;
  await seedLandingProjectPages(strapi, ['en-EU']);
  assert.equal(state.completed, true);
  assert.deepEqual(
    state.entries.map((entry) => entry.Slug),
    ['provide', 'sparccle', 'rescue']
  );
});
