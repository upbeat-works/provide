'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EU_SCOREBOARD_PAGE } = require('./seed');
const schema = require('../content-types/eu-scoreboard-page/schema.json');

function assertEditableFields(content, model, path) {
  for (const [name, value] of Object.entries(content)) {
    const field = model.attributes[name];
    const label = `${path}.${name}`;
    assert.ok(field, `Missing ${label}`);
    if (typeof value === 'string') {
      assert.ok(['string', 'text'].includes(field.type), `${label} must be plain text`);
      continue;
    }
    assert.equal(field.type, 'component', label);
    assert.equal(field.repeatable, false, label);
    const component = require(`../../../components/${field.component.replace('.', '/')}.json`);
    assertEditableFields(value, component, label);
  }
}

test('editors can change every part of the seeded scoreboard in one localized draft', () => {
  assert.equal(schema.kind, 'singleType');
  assert.equal(schema.options.draftAndPublish, true);
  assert.equal(schema.pluginOptions.i18n.localized, true);
  assertEditableFields(EU_SCOREBOARD_PAGE, schema, 'EU Scoreboard');
  for (const section of Object.values(schema.attributes)) {
    assert.equal(section.pluginOptions.i18n.localized, true);
  }
});
