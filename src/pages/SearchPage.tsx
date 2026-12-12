import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildSearchQuery, filterGalleries } from '@shared/filterEngine';
import type { NhGallerySummary, NhSortOrder, NhTag } from '@shared/types';
import { GalleryCard } from '@/components/GalleryCard';
import { useRouteScrollRestoration } from '@/components/useRouteScrollRestoration';
import { useReader } from '@/context/ReaderContext';
import styles from './Pages.module.scss';

interface SearchPageProps {
  initialQuery?: string;
  initialTagId?: number;
  initialTagLabel?: string;
}

export const SearchPage: React.FC<SearchPageProps> = ({ initialQuery = '', initialTagId, initialTagLabel }) => {
  const { navigate, settings, auth, t, routeUid, getViewState, setViewState } = useReader();
  const saved = getViewState(routeUid);
  const [query, setQuery] = useState<string>(typeof saved.query === 'string' ? saved.query : initialQuery);
  const [activeQuery, setActiveQuery] = useState<string>(
    typeof saved.activeQuery === 'string' ? saved.activeQuery : initialQuery
  );
  const [tagId, setTagId] = useState<number | undefined>(initialTagId);
  const [sort, setSort] = useState<NhSortOrder>(
    typeof saved.sort === 'string' ? (saved.sort as NhSortOrder) : 'date'
  );
  const [page, setPage] = useState<number>(typeof saved.page === 'number' && saved.page > 0 ? saved.page : 1);
  const [totalPages, setTotalPages] = useState(1);
  const [items, setItems] = useState<NhGallerySummary[]>([]);
  const [suggestions, setSuggestions] = useState<NhTag[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setViewState({ page, sort, query, activeQuery });
  }, [page, sort, query, activeQuery, setViewState]);

  useRouteScrollRestoration(!loading && items.length > 0);

  // Reset only when the route props genuinely change after mount
  // (keyed remount per history entry handles fresh-entry defaults).
  const propsRef = useRef({ initialQuery, initialTagId });
  useEffect(() => {
    if (propsRef.current.initialQuery !== initialQuery || propsRef.current.initialTagId !== initialTagId) {
      propsRef.current = { initialQuery, initialTagId };
      setQuery(initialQuery);
      setActiveQuery(initialQuery);
      setTagId(initialTagId);
      setPage(1);
    }
  }, [initialQuery, initialTagId]);

  const executeSearch = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = tagId
        ? await window.nh.api.getTagged(tagId, sort, page)
        : await (() => {
            const shaped = buildSearchQuery(activeQuery, settings.filters);
            return shaped ? window.nh.api.search(shaped, sort, page) : window.nh.api.getLatest(page);
          })();
      setItems(data.result || []);
      setTotalPages(data.num_pages || 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [activeQuery, page, settings.filters, sort, tagId]);

  useEffect(() => {
    void executeSearch();
  }, [executeSearch]);

  // Live tag autocomplete on last typed word
  useEffect(() => {
    const tokens = query.trim().split(/\s+/);
    const last = tokens[tokens.length - 1] || '';
    if (last.length < 2 || last.includes(':')) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      void window.nh.api
        .autocompleteTags(last.replace(/^-/, ''), null, 8)
        .then(setSuggestions)
        .catch(() => setSuggestions([]));
    }, 240);
    return () => clearTimeout(timer);
  }, [query]);

  const filtered = useMemo(
    () => filterGalleries(items, settings.filters, auth.accountBlacklistIds),
    [items, settings.filters, auth.accountBlacklistIds]
  );

  const applySuggestion = (tag: NhTag) => {
    const tokens = query.trim().split(/\s+/);
    const last = tokens.pop() || '';
    const isNeg = last.startsWith('-');
    const prefix = tag.type && tag.type !== 'tag' ? `${tag.type}:` : 'tag:';
    const quoted = /\s/.test(tag.name) ? `"${tag.name}"` : tag.name;
    tokens.push(`${isNeg ? '-' : ''}${prefix}${quoted}`);
    const next = tokens.join(' ') + ' ';
    setQuery(next);
    setSuggestions([]);
  };

  return (
    <div className={styles.page}>
      <div className={styles.sectionHeader}>
        <div>
          <h2 className={styles.heading}>
            {initialTagLabel && tagId ? `#${initialTagLabel}` : t('search.title')}
          </h2>
          <p className={styles.subtext}>
            {t('search.activeExclusions', {
              count: settings.filters.excludedTags.length + auth.accountBlacklistIds.length,
            })}
          </p>
        </div>
      </div>

      <form
        className={styles.toolbar}
        onSubmit={(e) => {
          e.preventDefault();
          setTagId(undefined);
          setActiveQuery(query);
          setPage(1);
          setSuggestions([]);
        }}
      >
        <div className={styles.autocompleteWrap}>
          <input
            type="text"
            className={`${styles.input} ${styles.inputGrow}`}
            style={{ width: '100%' }}
            placeholder={t('topbar.searchPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {suggestions.length > 0 && (
            <div className={styles.autocompleteMenu}>
              {suggestions.map((s) => (
                <button
                  key={`${s.type}-${s.id}`}
                  type="button"
                  className={styles.autocompleteItem}
                  onClick={() => applySuggestion(s)}
                >
                  <span>
                    <strong style={{ color: '#38bdf8', marginInlineEnd: 6 }}>{s.type}:</strong>
                    {s.name}
                  </span>
                  <span style={{ color: '#6c7a96' }}>{s.count?.toLocaleString()}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <select
          className={styles.select}
          value={sort}
          onChange={(e) => {
            setSort(e.target.value as NhSortOrder);
            setPage(1);
          }}
        >
          <option value="date">{t('search.sort.date')}</option>
          <option value="popular-today">{t('search.sort.popular-today')}</option>
          <option value="popular-week">{t('search.sort.popular-week')}</option>
          <option value="popular-month">{t('search.sort.popular-month')}</option>
          <option value="popular">{t('search.sort.popular')}</option>
        </select>

        <button type="submit" className={styles.btnPrimary}>
          {t('search.button')}
        </button>
      </form>

      {filtered.hiddenCount > 0 && (
        <div className={`${styles.banner} ${styles.bannerInfo}`}>
          <span>{t('common.hiddenBanner', { count: filtered.hiddenCount })}</span>
          <button type="button" className={`${styles.btn} ${styles.btnSm}`} onClick={() => navigate({ view: 'filters' })}>
            {t('common.manageFilters')}
          </button>
        </div>
      )}

      {error && <div className={`${styles.banner} ${styles.bannerWarn}`}>{error}</div>}

      {loading ? (
        <div className={styles.empty}>{t('common.loading')}</div>
      ) : filtered.visible.length === 0 ? (
        <div className={styles.empty}>{t('common.noResults')}</div>
      ) : (
        <div className={styles.grid}>
          {filtered.visible.map((g) => (
            <GalleryCard key={g.id} gallery={g} onOpen={(id) => navigate({ view: 'detail', galleryId: id })} />
          ))}
        </div>
      )}

      <div className={styles.pagination}>
        <button type="button" className={styles.btn} disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
          {t('common.prev')}
        </button>
        <span style={{ color: '#a5b1c8' }}>{t('common.pageOf', { page, total: totalPages })}</span>
        <button
          type="button"
          className={styles.btn}
          disabled={page >= totalPages || loading}
          onClick={() => setPage((p) => p + 1)}
        >
          {t('common.next')}
        </button>
      </div>
    </div>
  );
};
