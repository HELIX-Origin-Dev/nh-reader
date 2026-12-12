import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { filterGalleries } from '@shared/filterEngine';
import type { NhGallerySummary } from '@shared/types';
import { GalleryCard } from '@/components/GalleryCard';
import { useRouteScrollRestoration } from '@/components/useRouteScrollRestoration';
import { useReader } from '@/context/ReaderContext';
import styles from './Pages.module.scss';

export const DiscoverPage: React.FC = () => {
  const { navigate, settings, auth, verifyCloudflare, t, routeUid, getViewState, setViewState } = useReader();
  const saved = getViewState(routeUid);
  const [popular, setPopular] = useState<NhGallerySummary[]>([]);
  const [latest, setLatest] = useState<NhGallerySummary[]>([]);
  const [page, setPage] = useState<number>(
    typeof saved.page === 'number' && saved.page > 0 ? saved.page : 1
  );
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setViewState({ page });
  }, [page, setViewState]);

  useRouteScrollRestoration(!loading);

  const loadData = useCallback(async (targetPage: number) => {
    setLoading(true);
    setError('');
    try {
      const [pop, lat] = await Promise.all([
        targetPage === 1 ? window.nh.api.getPopular() : Promise.resolve(null),
        window.nh.api.getLatest(targetPage),
      ]);
      if (pop) setPopular(pop);
      setLatest(lat.result || []);
      setTotalPages(lat.num_pages || 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(page);
  }, [loadData, page]);

  const popFiltered = useMemo(
    () => filterGalleries(popular, settings.filters, auth.accountBlacklistIds),
    [popular, settings.filters, auth.accountBlacklistIds]
  );
  const latestFiltered = useMemo(
    () => filterGalleries(latest, settings.filters, auth.accountBlacklistIds),
    [latest, settings.filters, auth.accountBlacklistIds]
  );
  const totalHidden = popFiltered.hiddenCount + latestFiltered.hiddenCount;

  return (
    <div className={styles.page}>
      {auth.cloudflareRequired && (
        <div className={`${styles.banner} ${styles.bannerWarn}`}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <ShieldAlert size={16} />
            {t('common.cloudflarePrompt')}
          </span>
          <button
            type="button"
            className={`${styles.btnPrimary} ${styles.btnSm}`}
            onClick={async () => {
              const ok = await verifyCloudflare();
              if (ok) void loadData(page);
            }}
          >
            {t('topbar.cloudflareNeeded')}
          </button>
        </div>
      )}

      {totalHidden > 0 && (
        <div className={`${styles.banner} ${styles.bannerInfo}`}>
          <span>{t('common.hiddenBanner', { count: totalHidden })}</span>
          <button type="button" className={`${styles.btn} ${styles.btnSm}`} onClick={() => navigate({ view: 'filters' })}>
            {t('common.manageFilters')}
          </button>
        </div>
      )}

      {error && (
        <div className={`${styles.banner} ${styles.bannerWarn}`}>
          <span>{error}</span>
          <button type="button" className={`${styles.btn} ${styles.btnSm}`} onClick={() => void loadData(page)}>
            {t('common.retry')}
          </button>
        </div>
      )}

      {page === 1 && popFiltered.visible.length > 0 && (
        <section>
          <div className={styles.sectionHeader} style={{ marginBottom: 14 }}>
            <h2 className={styles.heading}>{t('discover.popularTitle')}</h2>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSm}`}
              onClick={() => navigate({ view: 'search', query: '' })}
            >
              {t('discover.viewAll')}
            </button>
          </div>
          <div className={styles.grid}>
            {popFiltered.visible.map((g) => (
              <GalleryCard key={`pop-${g.id}`} gallery={g} onOpen={(id) => navigate({ view: 'detail', galleryId: id })} />
            ))}
          </div>
        </section>
      )}

      <section>
        <div className={styles.sectionHeader} style={{ marginBottom: 14 }}>
          <h2 className={styles.heading}>{t('discover.latestTitle')}</h2>
          <button type="button" className={`${styles.btn} ${styles.btnSm}`} onClick={() => void loadData(page)}>
            <RefreshCw size={13} />
            {t('common.refresh')}
          </button>
        </div>

        {loading ? (
          <div className={styles.empty}>{t('common.loading')}</div>
        ) : latestFiltered.visible.length === 0 ? (
          <div className={styles.empty}>{t('common.noResults')}</div>
        ) : (
          <div className={styles.grid}>
            {latestFiltered.visible.map((g) => (
              <GalleryCard key={`lat-${g.id}`} gallery={g} onOpen={(id) => navigate({ view: 'detail', galleryId: id })} />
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
      </section>
    </div>
  );
};
