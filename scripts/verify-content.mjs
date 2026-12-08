import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const i18nOnly = process.argv.includes('--i18n-only');

const LOCALES = ['es-UY', 'en', 'pt-BR', 'fr', 'it', 'de', 'ru', 'zh-Hans', 'uk'];
const DIALOGUE_GROUPS = [
  'streak.3',
  'streak.5',
  'streak.10',
  'streak.15',
  'streak.20',
  'capture.correct',
  'capture.error',
  'avoid.gluten',
  'aura.low',
  'aura.recovered',
  'food.pura',
  'food.uncertain',
  'verify.correct',
  'verify.incorrect',
  'power.pura',
  'martin.trip',
  'caroina.warning',
  'caroina.call',
  'diego.rescue',
  'emma.miracle',
  'delivery.start',
  'delivery.end',
  'round.new_record',
  'round.complete',
  'round.end_aura',
  'progress.unlock',
  'session.return'
];

const FORBIDDEN_TERMS = [
  'vitalidad',
  'carolina',
  "you're on fire",
  'masa madre',
  'campeón',
  'campeona'
];

function readJson(relPath, errors) {
  const full = path.join(rootDir, relPath);
  if (!fs.existsSync(full)) {
    errors.push(`Missing required file: ${relPath}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (err) {
    errors.push(`Invalid JSON in ${relPath}: ${String(err)}`);
    return null;
  }
}

function checkForbidden(text, context, errors) {
  const lower = text.toLowerCase();
  for (const term of FORBIDDEN_TERMS) {
    if (lower.includes(term)) {
      errors.push(`Forbidden term "${term}" found in ${context}`);
    }
  }
}

function checkKeyParity(domain, dirRel, errors) {
  const loaded = new Map();
  for (const locale of LOCALES) {
    const data = readJson(path.join(dirRel, `${locale}.json`), errors);
    if (data && typeof data === 'object') {
      loaded.set(locale, data);
    }
  }

  const base = loaded.get('es-UY');
  if (!base) return loaded;

  const baseKeys = Object.keys(base).sort();
  for (const locale of LOCALES) {
    const dict = loaded.get(locale);
    if (!dict) continue;
    for (const key of baseKeys) {
      if (!Object.prototype.hasOwnProperty.call(dict, key)) {
        errors.push(`${domain}[${locale}]: missing key "${key}"`);
      }
    }
    for (const key of Object.keys(dict)) {
      if (!Object.prototype.hasOwnProperty.call(base, key)) {
        errors.push(`${domain}[${locale}]: unexpected key "${key}" not present in es-UY`);
      }
      const val = dict[key];
      if (typeof val !== 'string' || val.trim().length === 0) {
        errors.push(`${domain}[${locale}].${key}: must be a non-empty string`);
      } else {
        checkForbidden(val, `${domain}[${locale}].${key}`, errors);
      }
    }
  }
  return loaded;
}

function checkDialogue(errors) {
  for (const locale of LOCALES) {
    const rel = path.join('content', 'i18n', 'dialogue', `${locale}.json`);
    const doc = readJson(rel, errors);
    if (!doc) continue;
    if (doc.locale !== locale) {
      errors.push(`${rel}: locale field "${doc.locale}" does not match "${locale}"`);
    }
    const groups = doc.groups;
    if (!groups || typeof groups !== 'object') {
      errors.push(`${rel}: missing groups object`);
      continue;
    }

    for (const groupId of DIALOGUE_GROUPS) {
      const variants = groups[groupId];
      if (!Array.isArray(variants)) {
        errors.push(`${rel}: missing dialogue group "${groupId}"`);
        continue;
      }
      if (variants.length < 3 || variants.length > 6) {
        errors.push(`${rel}: group "${groupId}" must have 3-6 variants (got ${variants.length})`);
      }
      const unique = new Set();
      for (const variant of variants) {
        if (typeof variant !== 'string' || variant.trim().length === 0) {
          errors.push(`${rel}: group "${groupId}" contains empty variant`);
        } else {
          if (unique.has(variant)) {
            errors.push(`${rel}: group "${groupId}" has duplicate variant "${variant}"`);
          }
          unique.add(variant);
          checkForbidden(variant, `${rel}#${groupId}`, errors);
        }
      }
    }

    for (const extraGroup of Object.keys(groups)) {
      if (!DIALOGUE_GROUPS.includes(extraGroup)) {
        errors.push(`${rel}: unexpected dialogue group "${extraGroup}"`);
      }
    }

    if (locale === 'es-UY') {
      const streak10 = groups['streak.10'];
      if (!Array.isArray(streak10) || !streak10.includes('¡Farmeando aura a lo grande!')) {
        errors.push(`${rel}: streak.10 must include "¡Farmeando aura a lo grande!"`);
      }
    }
  }
}

function checkFoodAndManifest(errors) {
  const entitiesDoc = readJson('content/food/food-entities.json', errors);
  const casesDoc = readJson('content/food/food-cases.json', errors);
  const sourcesDoc = readJson('content/food/sources.json', errors);
  const manifestDoc = readJson('assets/manifest.json', errors);

  const entities = Array.isArray(entitiesDoc) ? entitiesDoc : entitiesDoc?.entities;
  const cases = Array.isArray(casesDoc) ? casesDoc : casesDoc?.cases;
  const sources = Array.isArray(sourcesDoc) ? sourcesDoc : sourcesDoc?.sources;
  const assets = manifestDoc?.entries;

  const foodI18n = checkKeyParity('food-i18n', path.join('content', 'i18n', 'food'), errors);
  const esFoodDict = foodI18n.get('es-UY');

  if (!Array.isArray(entities) || !Array.isArray(cases) || !Array.isArray(sources)) {
    errors.push('Food JSON files must contain arrays (either top-level array or .entities/.cases/.sources)');
    return;
  }

  const sourceIds = new Set(sources.map((s) => s.id));
  const entityIds = new Set();
  const assetIds = new Set(Array.isArray(assets) ? assets.map((a) => a.id) : []);

  for (const e of entities) {
    if (entityIds.has(e.id)) errors.push(`Duplicate FoodEntity.id: ${e.id}`);
    entityIds.add(e.id);
    for (const sid of e.sourceIds ?? []) {
      if (!sourceIds.has(sid)) errors.push(`FoodEntity ${e.id}: unknown sourceId ${sid}`);
    }
    if (esFoodDict && !Object.prototype.hasOwnProperty.call(esFoodDict, e.nameKey)) {
      errors.push(`FoodEntity ${e.id}: missing food i18n key ${e.nameKey}`);
    }
    if (assetIds.size > 0 && !assetIds.has(e.imageAssetId)) {
      errors.push(`FoodEntity ${e.id}: missing imageAssetId ${e.imageAssetId} in assets/manifest.json`);
    }
  }

  const caseIds = new Set();
  for (const c of cases) {
    if (caseIds.has(c.id)) errors.push(`Duplicate FoodCase.id: ${c.id}`);
    caseIds.add(c.id);
    if (!entityIds.has(c.foodId)) {
      errors.push(`FoodCase ${c.id}: unknown foodId ${c.foodId}`);
    }
    if (c.status === 'published' || c.status === 'reviewed') {
      if (!c.reviewer || !c.reviewedAt) {
        errors.push(`FoodCase ${c.id}: fake "${c.status}" status without reviewer and reviewedAt`);
      }
    }
    if (c.class === 'safe_in_scenario' && c.correctAction !== 'collect') {
      errors.push(`FoodCase ${c.id}: safe_in_scenario must have correctAction="collect"`);
    }
    if (c.class === 'contains_gluten' && c.correctAction !== 'avoid') {
      errors.push(`FoodCase ${c.id}: contains_gluten must have correctAction="avoid"`);
    }
    if (c.class === 'insufficient_info' && c.correctAction !== 'verify') {
      errors.push(`FoodCase ${c.id}: insufficient_info must have correctAction="verify"`);
    }
    for (const sid of c.sourceIds ?? []) {
      if (!sourceIds.has(sid)) errors.push(`FoodCase ${c.id}: unknown sourceId ${sid}`);
    }
    if (esFoodDict) {
      for (const k of [c.nameKey, c.ingredientsKey, c.preparationKey, c.clueKey, c.explanationKey]) {
        if (!Object.prototype.hasOwnProperty.call(esFoodDict, k)) {
          errors.push(`FoodCase ${c.id}: missing food i18n key ${k}`);
        }
      }
    }
    if (assetIds.size > 0 && !assetIds.has(c.imageAssetId)) {
      errors.push(`FoodCase ${c.id}: missing imageAssetId ${c.imageAssetId} in assets/manifest.json`);
    }
  }
}

function main() {
  const errors = [];
  checkKeyParity('ui', path.join('content', 'i18n', 'ui'), errors);
  checkDialogue(errors);

  if (!i18nOnly) {
    checkFoodAndManifest(errors);
  }

  if (errors.length > 0) {
    console.error(`[verify-content] FAILED (${errors.length} error(s)):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `[verify-content] OK — 9 locales, 27 dialogue groups${i18nOnly ? ' (i18n-only mode)' : ', food catalog & asset manifest'} verified.`
  );
}

main();
