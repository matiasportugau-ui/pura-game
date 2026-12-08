import {
  LOCALE_AUTONYMS,
  LOCALE_CODES,
  type DialogueGroupId,
  type LocaleCode
} from '../../shared/src/types.ts';

export const DEFAULT_LOCALE: LocaleCode = 'es-UY';

export type TranslationDict = Record<string, string>;
export type DialogueLocaleBank = Record<DialogueGroupId, readonly string[]>;

export interface I18nManagerOptions {
  initialLocale?: LocaleCode;
  allowDevFallback?: boolean;
  onMissingKey?: (locale: LocaleCode, key: string) => void;
}

export function isSupportedLocale(value: string): value is LocaleCode {
  return (LOCALE_CODES as readonly string[]).includes(value);
}

/**
 * Pure localization manager for PURA GAME.
 * Defaults strictly to `es-UY` and never auto-detects device language on first load.
 */
export class I18nManager {
  private locale: LocaleCode;
  private readonly allowDevFallback: boolean;
  private readonly onMissingKey?: (locale: LocaleCode, key: string) => void;
  private readonly dictionaries: Map<LocaleCode, TranslationDict> = new Map();
  private readonly dialogueBanks: Map<LocaleCode, DialogueLocaleBank> = new Map();

  constructor(options?: I18nManagerOptions) {
    const requested = options?.initialLocale ?? DEFAULT_LOCALE;
    this.locale = isSupportedLocale(requested) ? requested : DEFAULT_LOCALE;
    this.allowDevFallback = options?.allowDevFallback ?? false;
    this.onMissingKey = options?.onMissingKey;
  }

  registerLocaleDictionary(locale: LocaleCode, entries: TranslationDict): void {
    const existing = this.dictionaries.get(locale) ?? {};
    this.dictionaries.set(locale, { ...existing, ...entries });
  }

  registerDialogueBank(locale: LocaleCode, bank: DialogueLocaleBank): void {
    this.dialogueBanks.set(locale, bank);
  }

  getLocale(): LocaleCode {
    return this.locale;
  }

  setLocale(locale: LocaleCode): void {
    if (!isSupportedLocale(locale)) {
      throw new Error(`Unsupported locale: ${locale}`);
    }
    this.locale = locale;
  }

  getSupportedLocales(): readonly LocaleCode[] {
    return LOCALE_CODES;
  }

  getAutonyms(): Record<LocaleCode, string> {
    return { ...LOCALE_AUTONYMS };
  }

  getAutonym(locale: LocaleCode): string {
    return LOCALE_AUTONYMS[locale];
  }

  hasKey(key: string, locale: LocaleCode = this.locale): boolean {
    const dict = this.dictionaries.get(locale);
    return dict !== undefined && Object.prototype.hasOwnProperty.call(dict, key);
  }

  t(key: string, params?: Record<string, string | number>): string {
    const dict = this.dictionaries.get(this.locale);
    let template = dict?.[key];

    if (template === undefined) {
      if (this.onMissingKey) {
        this.onMissingKey(this.locale, key);
      }
      if (this.allowDevFallback && this.locale !== DEFAULT_LOCALE) {
        template = this.dictionaries.get(DEFAULT_LOCALE)?.[key];
      }
    }

    if (template === undefined) {
      return `[missing:${key}]`;
    }

    if (!params) {
      return template;
    }

    let formatted = template;
    for (const [paramKey, paramValue] of Object.entries(params)) {
      formatted = formatted.split(`{${paramKey}}`).join(String(paramValue));
    }
    return formatted;
  }

  getDialogueBank(locale: LocaleCode = this.locale): DialogueLocaleBank | null {
    return this.dialogueBanks.get(locale) ?? null;
  }

  formatNumber(value: number): string {
    try {
      return new Intl.NumberFormat(this.locale).format(value);
    } catch {
      return String(value);
    }
  }
}
