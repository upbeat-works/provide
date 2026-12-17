import { describe, expect, test } from 'vitest';
import { applyProjectPageFeatureFlags } from './project-page-flags.js';
import { SPARCCLE_HERO_DESCRIPTION_WHEN_OFF } from './feature-flags.js';
import { toProjectPage } from './landing-project-page.js';

describe('applyProjectPageFeatureFlags', () => {
  const rawPage = toProjectPage({
    Slug: 'sparccle',
    Title: 'SPARCCLE',
    ThemePreset: 'sparccle',
    Hero: {
      Title: 'SPARCCLE’s contribution',
      Intro: 'See the [EU Scoreboard](/impacts/eu-scoreboard) and [home](/).',
    },
    LearnAbout: {
      Intro: {
        Text: 'Read [more about SPARCCLE](/projects/sparccle) and [PROVIDE](/projects/provide).',
        LinkLabel: 'Open EU Scoreboard',
        LinkUrl: '/impacts/eu-scoreboard',
      },
      Highlights: {
        Items: [
          { Title: 'Kept item', Description: 'Normal description' },
          { Title: 'SPARCCLE indicator highlights', Description: 'Removed when flag is off' },
        ],
        LinkLabel: 'View methodology',
        LinkUrl: '/methodology',
      },
    },
    Scenarios: {
      Heading: 'Scenarios explained',
      Description: 'Scenario copy',
      LinkLabel: 'Explore SPARCCLE dashboard',
      LinkUrl: '/projects/sparccle',
    },
    Tools: {
      Heading: 'Tools',
      Cards: [
        { Path: '/impacts/eu-scoreboard', Description: 'Scoreboard', Project: 'SPARCCLE' },
        { Path: '/impacts/avoid', Description: 'Avoid impacts', Project: 'PROVIDE' },
      ],
    },
  });

  test('returns the page unchanged when euScoreboard is true', () => {
    const result = applyProjectPageFeatureFlags(rawPage, { euScoreboard: true });
    expect(result).toBe(rawPage);
    expect(result.tools.cards).toHaveLength(2);
  });

  test('replaces SPARCCLE hero copy, unwraps gated links, and filters gated tools when euScoreboard is false', () => {
    const result = applyProjectPageFeatureFlags(rawPage, { euScoreboard: false });
    expect(result.hero.introHtml).toBe(`<p>${SPARCCLE_HERO_DESCRIPTION_WHEN_OFF}</p>`);
    expect(result.learnAbout.intro.html).not.toContain('href="/projects/sparccle"');
    expect(result.learnAbout.intro.html).toContain('more about SPARCCLE');
    expect(result.learnAbout.intro.html).toContain('href="/projects/provide"');
    expect(result.learnAbout.intro.link).toBeNull();
    expect(result.learnAbout.highlights.items.map((item) => item.title)).toEqual(['Kept item']);
    expect(result.learnAbout.highlights.link).toEqual({ label: 'View methodology', href: '/methodology' });
    expect(result.scenarios.link).toBeNull();
    expect(result.tools.cards).toHaveLength(1);
    expect(result.tools.cards[0].path).toBe('/impacts/avoid');
  });

  test('collapses empty LearnAbout subcards and filters gated links in CaseStudies and Partners when euScoreboard is false', () => {
    const pageWithGatedEverything = toProjectPage({
      Slug: 'custom',
      Title: 'Custom',
      Hero: { Title: 'Custom', Intro: 'Plain text.' },
      LearnAbout: {
        Intro: { Text: '', LinkLabel: 'EU Scoreboard', LinkUrl: '/impacts/eu-scoreboard' },
        Highlights: {
          Items: [{ Title: 'SPARCCLE item', Description: 'Removed' }],
          LinkLabel: 'Open SPARCCLE',
          LinkUrl: '/projects/sparccle',
        },
      },
      CaseStudies: {
        Heading: 'Case studies',
        UseCmsCaseStudies: false,
        Cards: [{ Title: 'Gated Study', Href: '/projects/sparccle' }],
      },
      Partners: {
        Heading: 'Partners',
        LinkLabel: 'SPARCCLE website',
        LinkUrl: '/projects/sparccle',
        Coordinator: { Name: 'Coord', LinkUrl: '/impacts/eu-scoreboard', Order: 0 },
        Partners: [{ Name: 'Keep', LinkUrl: 'https://example.org', Order: 1 }],
      },
    });

    const filtered = applyProjectPageFeatureFlags(pageWithGatedEverything, { euScoreboard: false });
    expect(filtered.learnAbout).toBeNull();
    expect(filtered.caseStudies).toBeNull();
    expect(filtered.partners.linkHref).toBe('');
    expect(filtered.partners.linkLabel).toBe('');
    expect(filtered.partners.partners[0].linkUrl).toBeNull();
    expect(filtered.partners.partners[1].linkUrl).toBe('https://example.org');
  });

  test('preserves external project consortium links such as https://sparccle.eu/ when euScoreboard is false', () => {
    const sparcclePage = toProjectPage({
      Slug: 'sparccle',
      Title: 'SPARCCLE',
      Partners: {
        Heading: 'The SPARCCLE partners',
        LinkLabel: 'Meet the partners on sparccle.eu ↗',
        LinkUrl: 'https://sparccle.eu/',
        Coordinator: { Name: 'IIASA', Order: 0 },
      },
    });

    const filtered = applyProjectPageFeatureFlags(sparcclePage, { euScoreboard: false });
    expect(filtered.partners.linkHref).toBe('https://sparccle.eu/');
    expect(filtered.partners.linkLabel).toBe('Meet the partners on sparccle.eu ↗');
  });
});
