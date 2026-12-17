import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_MOBILE_INITIAL_COUNT, toPartnersSection } from './landing-partners.js';

const CMS_URL = 'https://cms.example.test';

const entry = {
  id: 1,
  Slug: 'provide',
  Block: {
    Eyebrow: 'CONSORTIUM',
    Heading: 'The PROVIDE partners',
    Summary: '17 research institutions.',
    LinkLabel: 'More on provide-h2020.eu ↗',
    LinkUrl: 'https://www.provide-h2020.eu/',
    CoordinatorLabel: 'LEAD',
    MobileInitialCount: 3,
    ShowAllLabel: 'Expand all {count}',
    ShowFewerLabel: 'Collapse list',
    Coordinator: {
      Name: 'HU Berlin',
      FullName: 'Humboldt-Universität zu Berlin',
      Country: 'GERMANY',
      Logo: { url: '/uploads/hu-berlin.svg', alternativeText: 'HU Berlin crest' },
      LinkUrl: 'https://www.hu-berlin.de',
      Order: 0,
    },
    Partners: [
      { Name: 'VITO', FullName: 'Vlaamse Instelling', Country: 'BELGIUM', Order: 2 },
      {
        Name: 'Climate Analytics',
        FullName: 'Climate Analytics',
        Country: 'GERMANY',
        Logo: { url: '/uploads/ca.png' },
        LinkUrl: 'javascript:alert(1)',
        Order: 1,
      },
      { Name: '   ', FullName: 'Blank name ignored', Country: 'NOWHERE', Order: 0 },
    ],
  },
};

describe('toPartnersSection', () => {
  test('maps coordinator first, sorts partners by Order, resolves logo URLs, and sanitizes links', () => {
    const mapped = toPartnersSection(entry, CMS_URL);
    assert.equal(mapped.eyebrow, 'CONSORTIUM');
    assert.equal(mapped.heading, 'The PROVIDE partners');
    assert.equal(mapped.coordinatorLabel, 'LEAD');
    assert.equal(mapped.mobileInitialCount, 3);
    assert.equal(mapped.showAllLabel, 'Expand all {count}');
    assert.equal(mapped.showFewerLabel, 'Collapse list');
    assert.equal(mapped.linkLabel, 'More on provide-h2020.eu ↗');
    assert.equal(mapped.linkHref, 'https://www.provide-h2020.eu/');

    assert.equal(mapped.partners.length, 3);
    assert.deepEqual(
      mapped.partners.map((partner) => partner.name),
      ['HU Berlin', 'Climate Analytics', 'VITO']
    );
    assert.equal(mapped.partners[0].coordinator, true);
    assert.equal(mapped.partners[0].logo, 'https://cms.example.test/uploads/hu-berlin.svg');
    assert.equal(mapped.partners[0].logoAlt, 'HU Berlin crest');
    assert.equal(mapped.partners[0].linkUrl, 'https://www.hu-berlin.de');
    assert.equal(mapped.partners[1].coordinator, false);
    assert.equal(mapped.partners[1].logo, 'https://cms.example.test/uploads/ca.png');
    assert.equal(mapped.partners[1].logoAlt, 'Climate Analytics');
    assert.equal(mapped.partners[1].linkUrl, null);
  });

  test('maps the direct Partners component shape used by landing-project-page callers', () => {
    const mapped = toPartnersSection(entry.Block, CMS_URL);
    assert.equal(mapped.eyebrow, 'CONSORTIUM');
    assert.equal(mapped.heading, 'The PROVIDE partners');
    assert.equal(mapped.coordinatorLabel, 'LEAD');
    assert.equal(mapped.mobileInitialCount, 3);
    assert.equal(mapped.linkHref, 'https://www.provide-h2020.eu/');
    assert.deepEqual(
      mapped.partners.map((partner) => partner.name),
      ['HU Berlin', 'Climate Analytics', 'VITO']
    );
    assert.equal(mapped.partners[0].coordinator, true);
    assert.equal(mapped.partners[0].logo, 'https://cms.example.test/uploads/hu-berlin.svg');
    assert.equal(mapped.partners[1].linkUrl, null);
  });

  test('drops header link when label or safe URL is missing and falls back invalid MobileInitialCount to default', () => {
    const partial = {
      Block: {
        Heading: 'Partners',
        LinkLabel: 'Only label',
        LinkUrl: 'javascript:void(0)',
        MobileInitialCount: 0,
        Partners: [
          { Name: 'Partner A', LinkUrl: '//evil.example/a', Logo: { url: 'javascript:alert(1)' }, Order: 1 },
          { Name: 'Partner B', LinkUrl: '/\\evil.example/b', Logo: { url: '//evil.example/b.png' }, Order: 2 },
        ],
      },
    };
    const mapped = toPartnersSection(partial, CMS_URL);
    assert.equal(mapped.linkLabel, '');
    assert.equal(mapped.linkHref, '');
    assert.equal(mapped.mobileInitialCount, DEFAULT_MOBILE_INITIAL_COUNT);
    assert.equal(mapped.partners[0].linkUrl, null);
    assert.equal(mapped.partners[0].logo, null);
    assert.equal(mapped.partners[1].linkUrl, null);
    assert.equal(mapped.partners[1].logo, null);
  });

  test('returns null for absent, empty, or partnerless entries', () => {
    assert.equal(toPartnersSection(null, CMS_URL), null);
    assert.equal(toPartnersSection(undefined, CMS_URL), null);
    assert.equal(toPartnersSection({}, CMS_URL), null);
    assert.equal(toPartnersSection({ Block: { Heading: 'Empty', Partners: [] } }, CMS_URL), null);
    assert.equal(toPartnersSection({ Block: { Heading: 'Blank', Partners: [{ Name: '   ' }] } }, CMS_URL), null);
  });
});
