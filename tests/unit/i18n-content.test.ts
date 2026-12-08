import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  LOCALE_AUTONYMS,
  LOCALE_CODES,
  type FoodCase,
  type FoodEntity,
  type FoodSource,
  type LocaleCode
} from '../../packages/shared/src/types.ts';
import { DEFAULT_LOCALE, I18nManager } from '../../packages/i18n/src/index.ts';
import {
  type AssetManifestDocument,
  type DialogueLocaleFile,
  verifyContentBundle
} from '../../packages/content/src/index.ts';

function readJson<T>(relPath: string): T {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), relPath), 'utf8')) as T;
}

test('A05 & A14: Content bundle, 9 locales, zero gender/forbidden terms, and manifest SHA-256 integrity pass', () => {
  const entities = readJson<FoodEntity[]>('content/food/food-entities.json');
  const cases = readJson<FoodCase[]>('content/food/food-cases.json');
  const sources = readJson<FoodSource[]>('content/food/sources.json');
  const assetManifest = readJson<AssetManifestDocument>('assets/manifest.json');

  const uiByLocale: Partial<Record<LocaleCode, Record<string, string>>> = {};
  const foodI18nByLocale: Partial<Record<LocaleCode, Record<string, string>>> = {};
  const dialogueByLocale: Partial<Record<LocaleCode, DialogueLocaleFile>> = {};

  for (const locale of LOCALE_CODES) {
    uiByLocale[locale] = readJson<Record<string, string>>(`content/i18n/ui/${locale}.json`);
    foodI18nByLocale[locale] = readJson<Record<string, string>>(`content/i18n/food/${locale}.json`);
    dialogueByLocale[locale] = readJson<DialogueLocaleFile>(`content/i18n/dialogue/${locale}.json`);
  }

  const verification = verifyContentBundle({
    entities,
    cases,
    sources,
    assetManifest,
    uiByLocale,
    foodI18nByLocale,
    dialogueByLocale,
    requireAllNineLocales: true
  });

  assert.equal(verification.valid, true, `Content errors: ${verification.errors.join(' | ')}`);
  assert.equal(verification.stats.entitiesCount, 18);
  assert.equal(verification.stats.casesCount, 18);
  assert.equal(verification.stats.draftCasesCount, 18, 'All E1 demo cases must remain draft');
  assert.equal(verification.stats.demoCasesCount, 18, 'All E1 demo cases must be flagged isDemo=true');

  // Verify every asset file exists and matches exact bytes & SHA-256
  for (const entry of assetManifest.entries) {
    const abs = path.join(process.cwd(), entry.path);
    assert.equal(fs.existsSync(abs), true, `Missing asset on disk: ${entry.path}`);
    const data = fs.readFileSync(abs);
    assert.equal(data.byteLength, entry.bytes, `Byte size mismatch for ${entry.path}`);
    const sha = crypto.createHash('sha256').update(data).digest('hex');
    assert.equal(sha, entry.sha256, `SHA-256 mismatch for ${entry.path}`);
  }

  // Verify I18nManager behavior across all 9 locales
  const i18n = new I18nManager();
  assert.equal(i18n.getLocale(), DEFAULT_LOCALE);
  assert.equal(DEFAULT_LOCALE, 'es-UY');
  assert.equal(LOCALE_CODES.length, 9);

  for (const locale of LOCALE_CODES) {
    i18n.registerLocaleDictionary(locale, {
      ...uiByLocale[locale],
      ...foodI18nByLocale[locale]
    });
    i18n.setLocale(locale);
    assert.equal(i18n.getAutonym(locale), LOCALE_AUTONYMS[locale]);
    const playLabel = i18n.t('home.play');
    assert.equal(playLabel.startsWith('[missing:'), false, `Missing home.play in ${locale}`);
  }
});
