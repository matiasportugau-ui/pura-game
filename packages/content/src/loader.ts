import {
  DIALOGUE_GROUP_IDS,
  LOCALE_CODES,
  type AssetManifestEntry,
  type DialogueGroupId,
  type FoodCase,
  type FoodEntity,
  type FoodSource,
  type LocaleCode
} from '../../shared/src/types.ts';

export const FORBIDDEN_CONTENT_TERMS: readonly string[] = [
  'vitalidad',
  'carolina',
  "you're on fire",
  'masa madre',
  'campeón',
  'campeona'
];

export interface AssetManifestDocument {
  version: string;
  entries: AssetManifestEntry[];
}

export interface DialogueLocaleFile {
  locale: LocaleCode;
  version: string;
  groups: Record<DialogueGroupId, string[]>;
}

export interface ContentBundleInput {
  entities: readonly FoodEntity[];
  cases: readonly FoodCase[];
  sources: readonly FoodSource[];
  assetManifest?: AssetManifestDocument;
  uiByLocale?: Partial<Record<LocaleCode, Record<string, string>>>;
  foodI18nByLocale?: Partial<Record<LocaleCode, Record<string, string>>>;
  dialogueByLocale?: Partial<Record<LocaleCode, DialogueLocaleFile>>;
  requireAllNineLocales?: boolean;
}

export interface ContentVerificationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    entitiesCount: number;
    casesCount: number;
    sourcesCount: number;
    assetsCount: number;
    draftCasesCount: number;
    demoCasesCount: number;
  };
}

const ENTITY_ID_RE = /^food\.[a-z0-9_]+$/;
const CASE_ID_RE = /^case\.[a-z0-9_]+\.[a-z0-9_]+$/;
const ASSET_ID_RE = /^[a-z0-9_.]+$/;
const SHA256_RE = /^[a-f0-9]{64}$/;

export function validateFoodEntity(raw: unknown): string[] {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') return ['FoodEntity must be an object'];
  const e = raw as Record<string, unknown>;

  if (typeof e.id !== 'string' || !ENTITY_ID_RE.test(e.id)) {
    errors.push(`Invalid FoodEntity.id: ${String(e.id)}`);
  }
  if (!['generic', 'pura_dish', 'market_sku'].includes(String(e.kind))) {
    errors.push(`Invalid FoodEntity.kind for ${String(e.id)}`);
  }
  if (typeof e.category !== 'string' || e.category.length === 0) {
    errors.push(`Missing FoodEntity.category for ${String(e.id)}`);
  }
  if (typeof e.nameKey !== 'string' || !/^food\.[a-z0-9_]+\.name$/.test(e.nameKey)) {
    errors.push(`Invalid FoodEntity.nameKey for ${String(e.id)}`);
  }
  if (e.market !== 'UY') {
    errors.push(`Invalid FoodEntity.market for ${String(e.id)} (expected UY)`);
  }
  if (!Array.isArray(e.sourceIds) || e.sourceIds.length === 0) {
    errors.push(`Missing FoodEntity.sourceIds for ${String(e.id)}`);
  }
  if (!['confirmed', 'draft'].includes(String(e.identityStatus))) {
    errors.push(`Invalid FoodEntity.identityStatus for ${String(e.id)}`);
  }
  if (typeof e.imageAssetId !== 'string' || e.imageAssetId.length === 0) {
    errors.push(`Missing FoodEntity.imageAssetId for ${String(e.id)}`);
  }
  return errors;
}

export function validateFoodCase(raw: unknown): string[] {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') return ['FoodCase must be an object'];
  const c = raw as Record<string, unknown>;

  if (typeof c.id !== 'string' || !CASE_ID_RE.test(c.id)) {
    errors.push(`Invalid FoodCase.id: ${String(c.id)}`);
  }
  if (typeof c.foodId !== 'string' || !ENTITY_ID_RE.test(c.foodId)) {
    errors.push(`Invalid FoodCase.foodId for ${String(c.id)}`);
  }
  if (typeof c.version !== 'number' || !Number.isInteger(c.version) || c.version < 1) {
    errors.push(`Invalid FoodCase.version for ${String(c.id)}`);
  }

  const cls = String(c.class);
  const action = String(c.correctAction);
  if (!['safe_in_scenario', 'contains_gluten', 'insufficient_info'].includes(cls)) {
    errors.push(`Invalid FoodCase.class for ${String(c.id)}`);
  }
  if (!['collect', 'avoid', 'verify'].includes(action)) {
    errors.push(`Invalid FoodCase.correctAction for ${String(c.id)}`);
  }
  if (cls === 'safe_in_scenario' && action !== 'collect') {
    errors.push(`FoodCase ${String(c.id)}: safe_in_scenario must have correctAction=collect`);
  }
  if (cls === 'contains_gluten' && action !== 'avoid') {
    errors.push(`FoodCase ${String(c.id)}: contains_gluten must have correctAction=avoid`);
  }
  if (cls === 'insufficient_info' && action !== 'verify') {
    errors.push(`FoodCase ${String(c.id)}: insufficient_info must have correctAction=verify`);
  }

  if (!['falling', 'verification'].includes(String(c.mode))) {
    errors.push(`Invalid FoodCase.mode for ${String(c.id)}`);
  }
  if (![1, 2, 3, 4, 5].includes(Number(c.difficulty))) {
    errors.push(`Invalid FoodCase.difficulty for ${String(c.id)}`);
  }
  if (!['draft', 'reviewed', 'published', 'retired'].includes(String(c.status))) {
    errors.push(`Invalid FoodCase.status for ${String(c.id)}`);
  }
  if (c.status === 'published' && (!c.reviewer || !c.reviewedAt)) {
    errors.push(`FoodCase ${String(c.id)} cannot be published without reviewer and reviewedAt`);
  }
  if (c.status === 'reviewed' && (!c.reviewer || !c.reviewedAt)) {
    errors.push(`FoodCase ${String(c.id)} cannot be reviewed without reviewer and reviewedAt`);
  }
  if (!Array.isArray(c.sourceIds) || c.sourceIds.length === 0) {
    errors.push(`FoodCase ${String(c.id)} missing sourceIds`);
  }
  if (typeof c.isDemo !== 'boolean') {
    errors.push(`FoodCase ${String(c.id)} missing boolean isDemo`);
  }
  return errors;
}

export function validateFoodSource(raw: unknown): string[] {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') return ['FoodSource must be an object'];
  const s = raw as Record<string, unknown>;
  for (const field of [
    'id',
    'urlOrPrivateRef',
    'title',
    'publisher',
    'sourceType',
    'accessedAt',
    'market',
    'productVariant',
    'evidenceSummary',
    'limitations',
    'rightsStatus'
  ]) {
    if (typeof s[field] !== 'string' || (s[field] as string).length === 0) {
      errors.push(`FoodSource ${String(s.id)} missing string field ${field}`);
    }
  }
  return errors;
}

export function validateAssetManifest(raw: unknown): string[] {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') return ['AssetManifest must be an object'];
  const doc = raw as Record<string, unknown>;
  if (typeof doc.version !== 'string' || doc.version.length === 0) {
    errors.push('AssetManifest.version must be a non-empty string');
  }
  if (!Array.isArray(doc.entries)) {
    errors.push('AssetManifest.entries must be an array');
    return errors;
  }

  const seenIds = new Set<string>();
  for (const entry of doc.entries) {
    if (!entry || typeof entry !== 'object') {
      errors.push('AssetManifest entry must be an object');
      continue;
    }
    const a = entry as Record<string, unknown>;
    if (typeof a.id !== 'string' || !ASSET_ID_RE.test(a.id)) {
      errors.push(`Invalid AssetManifestEntry.id: ${String(a.id)}`);
    } else if (seenIds.has(a.id)) {
      errors.push(`Duplicate AssetManifestEntry.id: ${a.id}`);
    } else {
      seenIds.add(a.id);
    }

    if (typeof a.bytes !== 'number' || a.bytes < 1) {
      errors.push(`Invalid bytes for asset ${String(a.id)}`);
    }
    if (typeof a.sha256 !== 'string' || !SHA256_RE.test(a.sha256)) {
      errors.push(`Invalid sha256 for asset ${String(a.id)}`);
    }
    if (!['approved', 'pending', 'placeholder'].includes(String(a.rightsStatus))) {
      errors.push(`Invalid rightsStatus for asset ${String(a.id)}`);
    }
    if (!['ready', 'draft'].includes(String(a.status))) {
      errors.push(`Invalid status for asset ${String(a.id)}`);
    }
  }
  return errors;
}

export function scanForbiddenTerms(text: string): string[] {
  const lower = text.toLowerCase();
  const hits: string[] = [];
  for (const term of FORBIDDEN_CONTENT_TERMS) {
    if (lower.includes(term)) {
      hits.push(term);
    }
  }
  return hits;
}

export function verifyContentBundle(input: ContentBundleInput): ContentVerificationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const entityIds = new Set<string>();
  const sourceIds = new Set<string>();
  const assetIds = new Set<string>();

  for (const src of input.sources) {
    errors.push(...validateFoodSource(src));
    if (sourceIds.has(src.id)) {
      errors.push(`Duplicate FoodSource.id: ${src.id}`);
    }
    sourceIds.add(src.id);
  }

  for (const entity of input.entities) {
    errors.push(...validateFoodEntity(entity));
    if (entityIds.has(entity.id)) {
      errors.push(`Duplicate FoodEntity.id: ${entity.id}`);
    }
    entityIds.add(entity.id);
    for (const sid of entity.sourceIds) {
      if (!sourceIds.has(sid)) {
        errors.push(`FoodEntity ${entity.id} references unknown sourceId ${sid}`);
      }
    }
  }

  if (input.assetManifest) {
    errors.push(...validateAssetManifest(input.assetManifest));
    for (const entry of input.assetManifest.entries) {
      assetIds.add(entry.id);
    }
  }

  const caseIds = new Set<string>();
  let draftCasesCount = 0;
  let demoCasesCount = 0;

  for (const c of input.cases) {
    errors.push(...validateFoodCase(c));
    if (caseIds.has(c.id)) {
      errors.push(`Duplicate FoodCase.id: ${c.id}`);
    }
    caseIds.add(c.id);
    if (c.status === 'draft') draftCasesCount += 1;
    if (c.isDemo) demoCasesCount += 1;

    if (!entityIds.has(c.foodId)) {
      errors.push(`FoodCase ${c.id} references unknown foodId ${c.foodId}`);
    }
    for (const sid of c.sourceIds) {
      if (!sourceIds.has(sid)) {
        errors.push(`FoodCase ${c.id} references unknown sourceId ${sid}`);
      }
    }
    if (assetIds.size > 0 && !assetIds.has(c.imageAssetId)) {
      warnings.push(`FoodCase ${c.id} imageAssetId ${c.imageAssetId} not in manifest (will use fallback)`);
    }
  }

  const checkDictLocales = (
    label: string,
    byLocale: Partial<Record<LocaleCode, Record<string, string>>> | undefined
  ) => {
    if (!byLocale) return;
    const baseDict = byLocale['es-UY'];
    if (!baseDict) {
      errors.push(`${label}: missing es-UY locale`);
      return;
    }
    const baseKeys = Object.keys(baseDict).sort();
    for (const locale of LOCALE_CODES) {
      const dict = byLocale[locale];
      if (!dict) {
        if (input.requireAllNineLocales) {
          errors.push(`${label}: missing locale ${locale}`);
        }
        continue;
      }
      const keys = Object.keys(dict).sort();
      for (const k of baseKeys) {
        if (!Object.prototype.hasOwnProperty.call(dict, k)) {
          errors.push(`${label}[${locale}]: missing key ${k}`);
        }
      }
      for (const k of keys) {
        if (!Object.prototype.hasOwnProperty.call(baseDict, k)) {
          errors.push(`${label}[${locale}]: extra key ${k} absent in es-UY`);
        }
        const val = dict[k];
        if (typeof val !== 'string' || val.trim().length === 0) {
          errors.push(`${label}[${locale}].${k}: empty value`);
        } else {
          const hits = scanForbiddenTerms(val);
          if (hits.length > 0) {
            errors.push(`${label}[${locale}].${k}: forbidden term(s) [${hits.join(', ')}]`);
          }
        }
      }
    }
  };

  checkDictLocales('ui', input.uiByLocale);
  checkDictLocales('foodI18n', input.foodI18nByLocale);

  if (input.dialogueByLocale) {
    for (const locale of LOCALE_CODES) {
      const dlg = input.dialogueByLocale[locale];
      if (!dlg) {
        if (input.requireAllNineLocales) {
          errors.push(`dialogue: missing locale ${locale}`);
        }
        continue;
      }
      for (const group of DIALOGUE_GROUP_IDS) {
        const variants = dlg.groups?.[group];
        if (!Array.isArray(variants)) {
          errors.push(`dialogue[${locale}]: missing group ${group}`);
          continue;
        }
        if (variants.length < 3 || variants.length > 6) {
          errors.push(`dialogue[${locale}].${group}: must have 3-6 variants (got ${variants.length})`);
        }
        for (const variant of variants) {
          if (typeof variant !== 'string' || variant.trim().length === 0) {
            errors.push(`dialogue[${locale}].${group}: empty variant`);
          } else {
            const hits = scanForbiddenTerms(variant);
            if (hits.length > 0) {
              errors.push(`dialogue[${locale}].${group}: forbidden term(s) [${hits.join(', ')}]`);
            }
          }
        }
      }
      if (locale === 'es-UY') {
        const s10 = dlg.groups?.['streak.10'] ?? [];
        if (!s10.includes('¡Farmeando aura a lo grande!')) {
          errors.push('dialogue[es-UY].streak.10 must contain "¡Farmeando aura a lo grande!"');
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      entitiesCount: input.entities.length,
      casesCount: input.cases.length,
      sourcesCount: input.sources.length,
      assetsCount: input.assetManifest?.entries.length ?? 0,
      draftCasesCount,
      demoCasesCount
    }
  };
}

/**
 * Runtime catalog query helper (pure TypeScript).
 */
export class ContentCatalog {
  private readonly entitiesById: Map<string, FoodEntity>;
  private readonly casesById: Map<string, FoodCase>;
  private readonly sourcesById: Map<string, FoodSource>;
  private readonly assetsById: Map<string, AssetManifestEntry>;
  private readonly cases: readonly FoodCase[];

  constructor(
    entities: readonly FoodEntity[],
    cases: readonly FoodCase[],
    sources: readonly FoodSource[],
    assets: readonly AssetManifestEntry[] = []
  ) {
    this.cases = cases;
    this.entitiesById = new Map(entities.map((e) => [e.id, e]));
    this.casesById = new Map(cases.map((c) => [c.id, c]));
    this.sourcesById = new Map(sources.map((s) => [s.id, s]));
    this.assetsById = new Map(assets.map((a) => [a.id, a]));
  }

  getCaseById(id: string): FoodCase | null {
    return this.casesById.get(id) ?? null;
  }

  getEntityById(id: string): FoodEntity | null {
    return this.entitiesById.get(id) ?? null;
  }

  getSourceById(id: string): FoodSource | null {
    return this.sourcesById.get(id) ?? null;
  }

  getAssetById(id: string): AssetManifestEntry | null {
    return this.assetsById.get(id) ?? null;
  }

  getAllCases(): readonly FoodCase[] {
    return this.cases;
  }

  getPlayableCases(options: { includeDemo: boolean; includeDraft: boolean }): FoodCase[] {
    return this.cases.filter((c) => {
      if (c.status === 'retired') return false;
      if (!options.includeDemo && c.isDemo) return false;
      if (!options.includeDraft && c.status === 'draft') return false;
      return true;
    });
  }

  resolveAssetPath(assetId: string): string | null {
    const visited = new Set<string>();
    let currentId: string | undefined = assetId;
    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const entry = this.assetsById.get(currentId);
      if (!entry) return null;
      if (entry.path && entry.path.length > 0) {
        return entry.path;
      }
      currentId = entry.fallbackId;
    }
    return null;
  }
}
