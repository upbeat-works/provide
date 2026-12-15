import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { extractMetaDescription, toProjectPage } from './landing-project-page.js';

const require = createRequire(import.meta.url);
const { LANDING_PROJECT_PAGES } = require('../../../cms/src/api/landing-project-page/lib/seed.js');

const CMS_URL = 'https://cms.example.test';

describe('toProjectPage', () => {
  test('maps all three seeded Strapi entries with expected themes, sections, and partner counts', () => {
    const bySlug = Object.fromEntries(LANDING_PROJECT_PAGES.map((entry) => [entry.Slug, toProjectPage(entry, CMS_URL)]));

    assert.equal(bySlug.provide.theme.heroBg, 'bg-sky-800');
    assert.equal(bySlug.provide.hero.logoSrc, '/img/provide-logo-white.png');
    assert.match(bySlug.provide.hero.introHtml, /target="_blank"/);
    assert.equal(bySlug.provide.learnAbout.highlights.items.length, 3);
    assert.equal(bySlug.provide.learnAbout.highlights.items[0].number, '01');
    assert.equal(bySlug.provide.tools.cards.length, 1);
    assert.equal(bySlug.provide.tools.cards[0].project, 'PROVIDE');
    assert.equal(bySlug.provide.caseStudies.useCmsCaseStudies, true);
    assert.equal(bySlug.provide.caseStudies.projectFilter, 'provide');
    assert.equal(bySlug.provide.partners.partners.length, 17);

    assert.equal(bySlug.sparccle.theme.heroBg, 'bg-[#5A0F6B]');
    assert.equal(bySlug.sparccle.hero.title, 'SPARCCLE’s contribution to the Climate Risk Dashboard');
    assert.equal(bySlug.sparccle.learnAbout.highlights, null);
    assert.doesNotMatch(bySlug.sparccle.explorer.heading, /PROVIDE/i);
    assert.equal(bySlug.sparccle.scenarios.showPlaceholder, true);
    assert.equal(bySlug.sparccle.tools.cards[0].path, '/impacts/eu-scoreboard');
    assert.equal(bySlug.sparccle.caseStudies, null);
    assert.equal(bySlug.sparccle.partners.partners.length, 13);

    assert.equal(bySlug.rescue.theme.heroBg, 'bg-[#205B4E]');
    assert.equal(bySlug.rescue.hero.title, 'RESCUE’s contribution to the Climate Risk Dashboard');
    assert.equal(bySlug.rescue.learnAbout.highlights.items.length, 4);
    assert.equal(bySlug.rescue.scenarios, null);
    assert.equal(bySlug.rescue.explorer, null);
    assert.equal(bySlug.rescue.tools, null);
    assert.equal(bySlug.rescue.partners.partners.length, 17);
  });

  test('prefers uploaded Strapi media URLs over static fallback paths and sanitizes unsafe URLs and HTML', () => {
    const entry = {
      Slug: 'new-project / unsafe!',
      Title: 'New Project',
      ThemePreset: 'rescue',
      HeroLogo: { url: '/uploads/new-hero-logo.svg', alternativeText: 'New Hero' },
      HeroLogoUrl: '/img/fallback-logo.svg',
      Hero: {
        Title: 'New Hero Title',
        Intro:
          'Visit [site](javascript:alert(1)), [data](data:text/html,<script>1</script>), [proto](//evil.example/x), [backslash](/\\evil.example/x), [docs](/methodology), or [home](https://example.org). <script>alert(1)</script><img src=x onerror=alert(1)><svg onload=alert(1)>',
      },
      LearnAbout: {
        Intro: {
          Text: 'Inline <svg onload=alert(2)> and [bad](javascript:alert(2)) and [ok](/about).',
          LinkLabel: 'Protocol relative',
          LinkUrl: '//evil.example/phish',
        },
      },
      Scenarios: {
        Heading: 'Scenarios',
        Description: 'Summary',
        LinkLabel: 'Bad link',
        LinkUrl: 'javascript:alert(1)',
        Image: { url: '/uploads/chart.png', alternativeText: 'Uploaded chart' },
        ImageUrl: '/img/old-chart.svg',
      },
      Explorer: { Enabled: true, Heading: 'Custom explore' },
      Tools: {
        Heading: 'Tools',
        Cards: [
          { Path: 'javascript:alert(1)', Description: 'Should drop' },
          { Path: '//evil.example/tool', Description: 'Should also drop' },
          { Path: '/impacts/custom', Description: 'Valid card' },
        ],
      },
      CaseStudies: {
        Heading: 'Case studies',
        Cards: [
          {
            Title: 'Custom study',
            Image: { url: '/uploads/study.jpg', alternativeText: 'Coastal flood barrier' },
            Href: '/case-studies/custom',
          },
        ],
      },
      Partners: null,
    };

    const page = toProjectPage(entry, CMS_URL);
    assert.equal(page.hero.grainId, 'new-project-unsafe-hero-grain');
    assert.equal(page.hero.logoSrc, 'https://cms.example.test/uploads/new-hero-logo.svg');
    assert.equal(page.hero.logoAlt, 'New Hero');
    assert.doesNotMatch(page.hero.introHtml, /javascript:|data:|\/\/evil\.example|<script|<img|<svg/i);
    assert.match(page.hero.introHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.match(page.hero.introHtml, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.match(page.hero.introHtml, /&lt;svg onload=alert\(1\)&gt;/);
    assert.match(page.hero.introHtml, /<a href="\/methodology">docs<\/a>/);
    assert.match(page.hero.introHtml, /<a href="https:\/\/example\.org" target="_blank" rel="noopener noreferrer">home<\/a>/);

    assert.doesNotMatch(page.learnAbout.intro.html, /javascript:|<svg/i);
    assert.match(page.learnAbout.intro.html, /&lt;svg onload=alert\(2\)&gt;/);
    assert.match(page.learnAbout.intro.html, /<a href="\/about">ok<\/a>/);
    assert.equal(page.learnAbout.intro.link, null);

    assert.equal(page.scenarios.imageSrc, 'https://cms.example.test/uploads/chart.png');
    assert.equal(page.scenarios.imageAlt, 'Uploaded chart');
    assert.equal(page.scenarios.link, null);
    assert.equal(page.tools.cards.length, 1);
    assert.equal(page.tools.cards[0].path, '/impacts/custom');
    assert.equal(page.caseStudies.cards[0].imageAlt, 'Coastal flood barrier');
    assert.equal(page.partners, null);
  });

  test('rejects unsafe media URLs both with and without cmsUrl', () => {
    const unsafe = toProjectPage(
      {
        Slug: 'media-test',
        Title: 'Media test',
        HeroLogo: { url: 'javascript:alert(1)' },
        HeroLogoUrl: '//evil.example/logo.png',
        Logo: { url: '/\\evil.example/logo.svg' },
        Scenarios: {
          Heading: 'Scenarios',
          Description: 'Desc',
          Image: { url: 'data:image/svg+xml,<svg/>' },
          ImageUrl: 'javascript:alert(1)',
        },
      },
      CMS_URL
    );

    assert.equal(unsafe.scenarios.imageSrc, null);

    const noCmsUrl = toProjectPage({
      Slug: 'no-cms-url',
      Title: 'No CMS URL',
      HeroLogo: { url: 'javascript:alert(1)' },
      Logo: { url: '//evil.example/bad.png' },
      HeroLogoUrl: '/img/valid.png',
    });

    assert.equal(noCmsUrl.hero?.logoSrc ?? null, null);
    assert.equal(noCmsUrl.learnAbout, null);
  });

  test('neutralizes HTML-entity smuggling in markdown links and images', () => {
    const smuggled = toProjectPage({
      Slug: 'entity-smuggling',
      Title: 'Entity Smuggling',
      Hero: {
        Title: 'Title',
        Intro: 'Links: [a](/&#47;evil.example) [b](/&#x2f;evil.example) [c](/&#92;evil.example) ![img](/&#47;evil.example/a.png)',
      },
    });

    assert.match(smuggled.hero.introHtml, /href="\/&amp;#47;evil\.example"/);
    assert.match(smuggled.hero.introHtml, /href="\/&amp;#x2f;evil\.example"/);
    assert.match(smuggled.hero.introHtml, /href="\/&amp;#92;evil\.example"/);
    assert.match(smuggled.hero.introHtml, /src="\/&amp;#47;evil\.example\/a\.png"/);
    assert.doesNotMatch(smuggled.hero.introHtml, /\/&#47;|\/&#x2f;|\/&#92;/i);
  });

  test('returns null sections cleanly when optional components are empty or disabled', () => {
    const emptySections = toProjectPage({
      Slug: 'minimal',
      Title: 'Minimal',
      ThemePreset: 'default',
      Hero: null,
      LearnAbout: { Intro: { Text: '' }, Highlights: { Items: [] } },
      Scenarios: { Heading: '', Description: '' },
      Explorer: { Enabled: false },
      Tools: { Heading: 'Empty Tools', Cards: [] },
      CaseStudies: { Heading: 'Empty Studies', UseCmsCaseStudies: false, Cards: [] },
      Partners: { Heading: 'Empty Partners', Partners: [] },
    });

    assert.equal(emptySections.hero, null);
    assert.equal(emptySections.learnAbout, null);
    assert.equal(emptySections.scenarios, null);
    assert.equal(emptySections.explorer, null);
    assert.equal(emptySections.tools, null);
    assert.equal(emptySections.caseStudies, null);
    assert.equal(emptySections.partners, null);
  });
});

describe('extractMetaDescription', () => {
  test('strips HTML tags and truncates cleanly at word boundary', () => {
    const longIntro = '<p><strong>PROVIDE</strong> delivers ' + 'overshoot impact analysis '.repeat(10) + 'and adaptation insights.</p>';
    const desc = extractMetaDescription({ hero: { introHtml: longIntro } }, 120);
    assert.ok(!desc.includes('<'));
    assert.ok(desc.length <= 120);
    assert.ok(desc.endsWith('…'));
  });

  test('avoids stray space before punctuation immediately after closing HTML tags', () => {
    const desc = extractMetaDescription({
      hero: { introHtml: '<p>Learn about <a href="https://provide-h2020.eu/">PROVIDE</a>, our project; and <strong>more</strong>.</p>' },
    });
    assert.equal(desc, 'Learn about PROVIDE, our project; and more.');
  });
});
