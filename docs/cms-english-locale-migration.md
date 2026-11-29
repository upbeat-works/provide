# One English locale in Strapi

The CMS uses **English (`en-EU`)** as its default locale. The dashboard and content exports use the same code.

[The migration](../cms/src/lib/english-locale.js) runs during CMS startup, before content is seeded. It moves entries found only in `en` to `en-EU`, then removes `en`. Drafts stay drafts. Published text, page sections, images, and links stay attached to their stored versions. Editor permissions for `en` move to `en-EU`.

Entries match by document ID first, then by their content key: UID, slug, card key, glossary title, FAQ question, or preset title and timeframe. Single pages, such as About, match by content type. When both locales have the same draft or published version, **the existing `en-EU` version wins**. A missing version is moved from `en`; this does not publish an existing private draft. If a match is unclear, the whole database change is rolled back.

The migration saves all source entries, including nested page sections and media links, in Strapi's core store under `core_english-locale-merge_backups`. This keeps older text available for review. It does not copy image files. Repeated starts leave the backup and content unchanged. Seed scripts use only `en-EU`.

Applied to the local database on **24 November 2026**, after a trial on a separate copy. Nine entries were moved and 34 were merged into existing entries. Existing `en-EU` text was checked and stayed unchanged. The full local database-schema backup is `cms/dumps/before-english-merge-20261124.dump` (not tracked in Git).

Production has not been changed in this session. Its migration will run when this code is deployed and the CMS starts. The locale merge does not change `legacyUid` or solve the [indicator mapping gaps](indicator-description-gaps.md).

Tests cover drafts, published text, nested sections, media, links, editor permissions, rollback, and repeated starts. The PostgreSQL trial and two local CMS restarts also passed.

| Published content | `en-EU` before | After the local merge |
| --- | ---: | ---: |
| Indicators | 56 | 59 |
| Glossary terms | 15 | 20 |
| FAQs | 2 | 3 |
| Other content types | No change | No change |
