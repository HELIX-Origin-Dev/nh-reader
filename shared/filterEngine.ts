import type { FilterSettings, LanguageFilter, NhGallerySummary } from './types';

/** Official nhentai language tag IDs */
export const NH_LANGUAGE_TAG_IDS: Record<Exclude<LanguageFilter, 'all'>, number> = {
  english: 12227,
  japanese: 6346,
  chinese: 29963,
};

export const DEFAULT_FILTER_SETTINGS: FilterSettings = {
  hardHideBlacklisted: true,
  syncWithAccountBlacklist: true,
  excludedTags: [],
  requiredLanguage: 'all',
  excludedLanguages: [],
  minPages: 0,
  maxPages: 0,
  mutedKeywords: [],
};

export interface FilterResult {
  visible: NhGallerySummary[];
  hiddenCount: number;
  hiddenByReason: {
    blacklistedFlag: number;
    excludedTag: number;
    language: number;
    pageCount: number;
    keyword: number;
  };
}

function quoteTerm(name: string): string {
  const clean = name.trim().replace(/"/g, '');
  return /\s/.test(clean) ? `"${clean}"` : clean;
}

/**
 * Shapes a server-side `/api/v2/search?query=...` query string by appending
 * the user's language preference and `-tag:...` exclusions so returned pages
 * remain dense rather than half-empty after client-side hard filtering.
 */
export function buildSearchQuery(rawQuery: string, filters: FilterSettings): string {
  const parts: string[] = [];
  const trimmed = (rawQuery || '').trim();
  if (trimmed) {
    parts.push(trimmed);
  }

  if (filters.requiredLanguage && filters.requiredLanguage !== 'all') {
    const langClause = `language:${filters.requiredLanguage}`;
    if (!trimmed.toLowerCase().includes(langClause)) {
      parts.push(langClause);
    }
  }

  for (const exLang of filters.excludedLanguages || []) {
    if (exLang === filters.requiredLanguage) continue;
    const neg = `-language:${exLang}`;
    if (!trimmed.toLowerCase().includes(neg)) {
      parts.push(neg);
    }
  }

  // Append up to 15 server-side tag exclusions to keep URL length safe;
  // all remaining exclusions are still enforced 100% client-side by filterGalleries().
  for (const tag of (filters.excludedTags || []).slice(0, 15)) {
    const typePrefix = tag.type && tag.type !== 'tag' ? tag.type : 'tag';
    const token = `-${typePrefix}:${quoteTerm(tag.name)}`;
    if (!trimmed.toLowerCase().includes(token.toLowerCase())) {
      parts.push(token);
    }
  }

  if (filters.minPages > 0 && !/pages:/i.test(trimmed)) {
    parts.push(`pages:>=${filters.minPages}`);
  }
  if (filters.maxPages > 0 && !/pages:<=/i.test(trimmed)) {
    parts.push(`pages:<=${filters.maxPages}`);
  }

  return parts.join(' ').trim();
}

/**
 * Evaluates a single gallery against NH Reader's hard-hide filter rules.
 * Returns null if the gallery should be shown, or the rejection reason key.
 */
export function getGalleryHideReason(
  gallery: NhGallerySummary,
  filters: FilterSettings,
  accountBlacklistIds: number[] = []
): keyof FilterResult['hiddenByReason'] | null {
  if (!filters.hardHideBlacklisted) {
    return null;
  }

  if (gallery.blacklisted) {
    return 'blacklistedFlag';
  }

  const blockedIds = new Set<number>();
  for (const t of filters.excludedTags || []) {
    if (typeof t.id === 'number' && t.id > 0) blockedIds.add(t.id);
  }
  if (filters.syncWithAccountBlacklist) {
    for (const id of accountBlacklistIds) {
      if (typeof id === 'number' && id > 0) blockedIds.add(id);
    }
  }

  const tagIds = Array.isArray(gallery.tag_ids) ? gallery.tag_ids : [];
  if (blockedIds.size > 0 && tagIds.some((id) => blockedIds.has(id))) {
    return 'excludedTag';
  }

  if (filters.requiredLanguage && filters.requiredLanguage !== 'all') {
    const reqId = NH_LANGUAGE_TAG_IDS[filters.requiredLanguage];
    if (reqId && tagIds.length > 0 && !tagIds.includes(reqId)) {
      return 'language';
    }
  }

  for (const exLang of filters.excludedLanguages || []) {
    const exId = NH_LANGUAGE_TAG_IDS[exLang];
    if (exId && tagIds.includes(exId)) {
      return 'language';
    }
  }

  if (filters.minPages > 0 && gallery.num_pages < filters.minPages) {
    return 'pageCount';
  }
  if (filters.maxPages > 0 && gallery.num_pages > filters.maxPages) {
    return 'pageCount';
  }

  if (filters.mutedKeywords && filters.mutedKeywords.length > 0) {
    const haystack = `${gallery.english_title || ''} ${gallery.japanese_title || ''}`.toLowerCase();
    for (const kw of filters.mutedKeywords) {
      const clean = kw.trim().toLowerCase();
      if (clean && haystack.includes(clean)) {
        return 'keyword';
      }
    }
  }

  return null;
}

/**
 * Hard-filters a gallery list—completely removing matching galleries rather than greying them out.
 */
export function filterGalleries(
  galleries: NhGallerySummary[],
  filters: FilterSettings,
  accountBlacklistIds: number[] = []
): FilterResult {
  const visible: NhGallerySummary[] = [];
  const hiddenByReason: FilterResult['hiddenByReason'] = {
    blacklistedFlag: 0,
    excludedTag: 0,
    language: 0,
    pageCount: 0,
    keyword: 0,
  };

  for (const g of galleries) {
    const reason = getGalleryHideReason(g, filters, accountBlacklistIds);
    if (reason) {
      hiddenByReason[reason]++;
    } else {
      visible.push(g);
    }
  }

  return {
    visible,
    hiddenCount: galleries.length - visible.length,
    hiddenByReason,
  };
}
