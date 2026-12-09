import type { SupportedLocale } from '@shared/types';
import { COMMUNITY_LOCALES } from './locales/community';
import { en, type TranslationKey, type TranslationMap } from './locales/en';
import { ja } from './locales/ja';
import { zhCN } from './locales/zh-CN';
import { zhTW } from './locales/zh-TW';

export type { TranslationKey, TranslationMap };

export interface LocaleMeta {
  code: SupportedLocale;
  nativeName: string;
  englishName: string;
  dir: 'ltr' | 'rtl';
  primaryCatalog?: boolean;
}

export const LOCALE_CATALOG: LocaleMeta[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', dir: 'ltr', primaryCatalog: true },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', dir: 'ltr', primaryCatalog: true },
  { code: 'zh-CN', nativeName: '简体中文', englishName: 'Chinese (Simplified)', dir: 'ltr', primaryCatalog: true },
  { code: 'zh-TW', nativeName: '繁體中文', englishName: 'Chinese (Traditional)', dir: 'ltr', primaryCatalog: true },
  { code: 'uk', nativeName: 'Українська', englishName: 'Ukrainian', dir: 'ltr' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', dir: 'rtl' },
  { code: 'he', nativeName: 'עברית', englishName: 'Hebrew', dir: 'rtl' },
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', dir: 'ltr' },
  { code: 'cs', nativeName: 'Čeština', englishName: 'Czech', dir: 'ltr' },
  { code: 'el', nativeName: 'Ελληνικά', englishName: 'Greek', dir: 'ltr' },
  { code: 'ro', nativeName: 'Română', englishName: 'Romanian', dir: 'ltr' },
  { code: 'km', nativeName: 'ភាសាខ្មែរ', englishName: 'Khmer', dir: 'ltr' },
];

const DICTIONARIES: Record<SupportedLocale, TranslationMap> = {
  en,
  ja,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  ...COMMUNITY_LOCALES,
};

export function getLocaleMeta(code: SupportedLocale): LocaleMeta {
  return LOCALE_CATALOG.find((l) => l.code === code) || LOCALE_CATALOG[0];
}

export function detectSystemLocale(): SupportedLocale {
  if (typeof navigator === 'undefined') return 'en';
  const raw = (navigator.language || 'en').toLowerCase();
  if (raw.startsWith('zh-tw') || raw.startsWith('zh-hk') || raw.startsWith('zh-hant')) return 'zh-TW';
  if (raw.startsWith('zh')) return 'zh-CN';
  const base = raw.split('-')[0];
  const hit = LOCALE_CATALOG.find((l) => l.code.toLowerCase() === base);
  return hit ? hit.code : 'en';
}

export function translate(
  locale: SupportedLocale,
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  const dict = DICTIONARIES[locale] || en;
  let str = dict[key] ?? en[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return str;
}
