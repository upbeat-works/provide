'use strict';

const CMS_LOCALE = 'en-EU';
const BACKUP_STORE = { type: 'core', name: 'english-locale-merge', key: 'backups' };

function contentKey(model, entry) {
  if (model.kind === 'singleType') return 'single';
  const fields = model.uid === 'api::glossary.glossary' ? ['Title', 'UID'] : ['UID', 'Slug', 'Key', 'Title', 'question'];
  for (const field of fields) {
    const value = entry[field]?.trim();
    if (value) return JSON.stringify([field, value, entry.Timeframe ?? null]);
  }
  return null;
}

function backupPopulate(strapi, model) {
  const populate = {};
  for (const [name, attribute] of Object.entries(model.attributes)) {
    if (attribute.type === 'component') {
      populate[name] = { populate: backupPopulate(strapi, strapi.components[attribute.component]) };
    } else if (attribute.type === 'dynamiczone') {
      populate[name] = { on: Object.fromEntries(attribute.components.map((uid) => [
        uid, { populate: backupPopulate(strapi, strapi.components[uid]) },
      ])) };
    } else if (attribute.type === 'relation' || attribute.type === 'media') {
      populate[name] = true;
    }
  }
  return populate;
}

async function redirectRelations(strapi, replacements) {
  for (const model of [...Object.values(strapi.contentTypes), ...Object.values(strapi.components)]) {
    for (const [name, attribute] of Object.entries(model.attributes)) {
      if (attribute.type !== 'relation') continue;
      const ids = replacements.get(attribute.target);
      if (!ids?.size) continue;
      const query = strapi.db.query(model.uid);
      const owners = await query.findMany({ where: { [name]: { id: { $in: [...ids.keys()] } } }, populate: [name] });
      for (const owner of owners) {
        const relation = owner[name];
        let value;
        if (Array.isArray(relation)) {
          value = [...new Set(relation.map(({ id }) => ids.get(id) ?? id))];
        } else {
          value = ids.get(relation.id);
        }
        await query.update({ where: { id: owner.id }, data: { [name]: value } });
      }
    }
  }
}

async function mergeEnglishLocales(strapi) {
  return strapi.db.transaction(async () => {
    const locales = strapi.plugin('i18n').service('locales');
    let targetLocale = await locales.findByCode(CMS_LOCALE);
    if (!targetLocale) targetLocale = await locales.create({ code: CMS_LOCALE, name: 'English' });
    if (targetLocale.name !== 'English') await locales.update({ id: targetLocale.id }, { name: 'English' });
    await locales.setDefaultLocale({ code: CMS_LOCALE });
    const sourceLocale = await locales.findByCode('en');
    const counts = { moved: 0, merged: 0 };
    if (!sourceLocale) return counts;

    const models = Object.values(strapi.contentTypes).filter((model) => model.pluginOptions?.i18n?.localized);
    const sources = {};
    for (const model of models) {
      sources[model.uid] = await strapi.db.query(model.uid).findMany({
        where: { locale: 'en' }, populate: backupPopulate(strapi, model),
      });
    }
    const permissions = await strapi.db.query('admin::permission').findMany();
    const changedPermissions = permissions.filter((permission) => permission.properties?.locales?.includes('en'));
    const store = strapi.store(BACKUP_STORE);
    const backups = await store.get() ?? [];
    await store.set({ value: [...backups, { date: new Date().toISOString(), sources, permissions: changedPermissions }] });

    const replacements = new Map();
    const deletions = [];
    for (const model of models) {
      const query = strapi.db.query(model.uid);
      const targets = await query.findMany({ where: { locale: CMS_LOCALE } });
      const documents = Map.groupBy(sources[model.uid], (entry) => entry.documentId);
      const ids = new Map();
      replacements.set(model.uid, ids);
      for (const [documentId, entries] of documents) {
        let matches = targets.filter((entry) => entry.documentId === documentId);
        if (!matches.length) {
          const keys = new Set(entries.map((entry) => contentKey(model, entry)).filter(Boolean));
          matches = targets.filter((entry) => keys.has(contentKey(model, entry)));
        }
        const targetIds = new Set(matches.map((entry) => entry.documentId));
        if (targetIds.size > 1) throw new Error(`Ambiguous en-EU match for ${model.uid} ${documentId}`);
        const targetDocumentId = matches[0]?.documentId ?? documentId;
        for (const entry of entries) {
          const target = matches.find((candidate) => Boolean(candidate.publishedAt) === Boolean(entry.publishedAt));
          if (target) {
            ids.set(entry.id, target.id);
            counts.merged++;
          } else {
            // Keep row IDs so components, media and relations stay attached to each version.
            const moved = await query.update({ where: { id: entry.id }, data: { locale: CMS_LOCALE, documentId: targetDocumentId } });
            targets.push(moved);
            matches.push(moved);
            counts.moved++;
          }
        }
        deletions.push({ uid: model.uid, documentId });
      }
    }

    await redirectRelations(strapi, replacements);
    for (const { uid, documentId } of deletions) {
      await strapi.documents(uid).delete({ documentId, locale: 'en' });
    }
    for (const permission of changedPermissions) {
      const codes = permission.properties.locales.map((code) => code === 'en' ? CMS_LOCALE : code);
      await strapi.db.query('admin::permission').update({ where: { id: permission.id }, data: {
        properties: { ...permission.properties, locales: [...new Set(codes)] },
      } });
    }
    for (const model of models) {
      if (await strapi.db.query(model.uid).count({ where: { locale: 'en' } })) {
        throw new Error(`English content remains in ${model.uid}`);
      }
    }
    await locales.delete({ id: sourceLocale.id });
    strapi.log.info(`[english-locale] moved ${counts.moved} versions, merged ${counts.merged} versions into ${CMS_LOCALE}`);
    return counts;
  });
}

module.exports = { CMS_LOCALE, BACKUP_STORE, mergeEnglishLocales };
