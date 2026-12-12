import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Database,
  Download,
  FolderHeart,
  Heart,
  History,
  LayoutDashboard,
  Shield,
} from 'lucide-react';
import type { CacheStats } from '@shared/types';
import { useReader } from '@/context/ReaderContext';
import { useRouteScrollRestoration } from '@/components/useRouteScrollRestoration';
import pageStyles from './Pages.module.scss';
import styles from './DashboardPage.module.scss';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const ACTIVE_DOWNLOAD_STATUSES = new Set(['queued', 'downloading', 'retrying', 'packing']);

export const DashboardPage: React.FC = () => {
  const { navigate, library, downloads, adshield, auth, settings, openOfflineGallery, t } = useReader();
  const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);

  useRouteScrollRestoration(true);

  useEffect(() => {
    let alive = true;
    void window.nh.api
      .getCacheStats()
      .then((s) => alive && setCacheStats(s))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const activeDownloads = useMemo(
    () => Object.values(downloads).filter((d) => ACTIVE_DOWNLOAD_STATUSES.has(d.status)),
    [downloads]
  );
  const offlineTotalBytes = useMemo(
    () => library.downloads.reduce((sum, d) => sum + (d.sizeBytes || 0), 0),
    [library.downloads]
  );
  const blur = settings.sfwBlur;
  const thumbStyle = blur ? { filter: 'blur(10px)' } : undefined;

  const openHistoryItem = async (galleryId: number, lastPage: number) => {
    const ok = await openOfflineGallery(galleryId, lastPage);
    if (!ok) navigate({ view: 'detail', galleryId });
  };

  return (
    <div className={pageStyles.page}>
      <div className={pageStyles.sectionHeader}>
        <div>
          <h1 className={pageStyles.heading}>
            {t('nav.dashboard')}{' '}
            <LayoutDashboard size={18} style={{ verticalAlign: -2, color: '#ed2553' }} />
          </h1>
          <p className={pageStyles.subtext}>{t('dashboard.subtitle')}</p>
        </div>
        <button type="button" className={pageStyles.btnPrimary} onClick={() => navigate({ view: 'discover' })}>
          {t('nav.discover')} <ArrowRight size={14} />
        </button>
      </div>

      <section className={styles.stats}>
        <button
          type="button"
          className={styles.statCard}
          onClick={() => navigate({ view: 'library', tab: 'localFavs' })}
        >
          <span className={styles.statIcon}>
            <Heart size={18} />
          </span>
          <span className={styles.statBody}>
            <strong>{library.localFavorites.length}</strong>
            <span>{t('nav.favorites')}</span>
          </span>
        </button>
        <button
          type="button"
          className={styles.statCard}
          onClick={() => navigate({ view: 'library', tab: 'collections' })}
        >
          <span className={styles.statIcon}>
            <FolderHeart size={18} />
          </span>
          <span className={styles.statBody}>
            <strong>{library.collections.length}</strong>
            <span>{t('dashboard.collections')}</span>
          </span>
        </button>
        <button
          type="button"
          className={styles.statCard}
          onClick={() => navigate({ view: 'library', tab: 'history' })}
        >
          <span className={styles.statIcon}>
            <History size={18} />
          </span>
          <span className={styles.statBody}>
            <strong>{library.history.length}</strong>
            <span>{t('nav.history')}</span>
          </span>
        </button>
        <button
          type="button"
          className={styles.statCard}
          onClick={() => navigate({ view: 'library', tab: 'downloads' })}
        >
          <span className={styles.statIcon}>
            <Download size={18} />
          </span>
          <span className={styles.statBody}>
            <strong>{library.downloads.length}</strong>
            <span>
              {t('nav.downloads')} · {formatBytes(offlineTotalBytes)}
            </span>
          </span>
        </button>
        <button type="button" className={styles.statCard} onClick={() => navigate({ view: 'settings' })}>
          <span className={styles.statIcon}>
            <Shield size={18} />
          </span>
          <span className={styles.statBody}>
            <strong>{adshield.blockedCount}</strong>
            <span>AdShield</span>
          </span>
        </button>
        <button type="button" className={styles.statCard} onClick={() => navigate({ view: 'settings' })}>
          <span className={styles.statIcon}>
            <Database size={18} />
          </span>
          <span className={styles.statBody}>
            <strong>{cacheStats ? cacheStats.entries : '—'}</strong>
            <span>{t('dashboard.cache')}{cacheStats ? ` · ${formatBytes(cacheStats.bytes)}` : ''}</span>
          </span>
        </button>
      </section>

      <div className={styles.split}>
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2>
              <BookOpen size={16} /> {t('dashboard.continueReading')}
            </h2>
            <button type="button" className={pageStyles.btn} onClick={() => navigate({ view: 'library', tab: 'history' })}>
              {t('nav.history')} <ArrowRight size={13} />
            </button>
          </div>
          {library.history.length === 0 ? (
            <div className={pageStyles.empty}>{t('dashboard.continueEmpty')}</div>
          ) : (
            <div className={styles.rows}>
              {library.history.slice(0, 6).map((h) => {
                const pct = h.numPages > 0 ? Math.min(100, Math.round(((h.lastPage - 1) / h.numPages) * 100)) : 0;
                return (
                  <button
                    key={h.galleryId}
                    type="button"
                    className={styles.row}
                    onClick={() => void openHistoryItem(h.galleryId, h.lastPage)}
                  >
                    {h.thumbnailUrl ? (
                      <img src={h.thumbnailUrl} alt="" loading="lazy" className={styles.thumb} style={thumbStyle} />
                    ) : (
                      <span className={styles.thumbFallback}>
                        <BookOpen size={16} />
                      </span>
                    )}
                    <span className={styles.rowMeta}>
                      <strong>{h.title}</strong>
                      <span>{t('dashboard.progress', { last: h.lastPage, total: h.numPages })}</span>
                      <span className={styles.progressTrack}>
                        <span className={styles.progressBar} style={{ width: `${pct}%` }} />
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2>
              <Download size={16} /> {activeDownloads.length > 0 ? t('dashboard.downloadingNow') : t('dashboard.recentDownloads')}
            </h2>
            <button type="button" className={pageStyles.btn} onClick={() => navigate({ view: 'library', tab: 'downloads' })}>
              {t('nav.downloads')} <ArrowRight size={13} />
            </button>
          </div>
          {activeDownloads.length > 0 ? (
            <div className={styles.rows}>
              {activeDownloads.slice(0, 6).map((d) => {
                const pct = d.totalPages > 0 ? Math.min(100, Math.round((d.completedPages / d.totalPages) * 100)) : 0;
                return (
                  <button
                    key={d.galleryId}
                    type="button"
                    className={styles.row}
                    onClick={() => navigate({ view: 'library', tab: 'downloads' })}
                  >
                    <span className={styles.thumbFallback}>
                      <Download size={16} />
                    </span>
                    <span className={styles.rowMeta}>
                      <strong>{d.title}</strong>
                      <span>
                        {d.completedPages} / {d.totalPages} · {d.status}
                      </span>
                      <span className={styles.progressTrack}>
                        <span className={styles.progressBar} style={{ width: `${pct}%` }} />
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : library.downloads.length === 0 ? (
            <div className={pageStyles.empty}>{t('dashboard.downloadsEmpty')}</div>
          ) : (
            <div className={styles.rows}>
              {library.downloads.slice(0, 6).map((d) => (
                <button
                  key={d.galleryId}
                  type="button"
                  className={styles.row}
                  onClick={() => void openHistoryItem(d.galleryId, 1)}
                >
                  {d.coverPath ? (
                    <img src={d.coverPath} alt="" loading="lazy" className={styles.thumb} style={thumbStyle} />
                  ) : (
                    <span className={styles.thumbFallback}>
                      <Download size={16} />
                    </span>
                  )}
                  <span className={styles.rowMeta}>
                    <strong>{d.title}</strong>
                    <span>
                      {d.format.toUpperCase()} · {formatBytes(d.sizeBytes)} · {t('common.pagesCount', { count: d.numPages })}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2>
              <Heart size={16} /> {t('dashboard.recentFavorites')}
            </h2>
            <button
              type="button"
              className={pageStyles.btn}
              onClick={() =>
                navigate({ view: 'library', tab: auth.isAuthenticated ? 'accountFavs' : 'localFavs' })
              }
            >
              {t('nav.favorites')} <ArrowRight size={13} />
            </button>
          </div>
          {library.localFavorites.length === 0 ? (
            <div className={pageStyles.empty}>{t('dashboard.favoritesEmpty')}</div>
          ) : (
            <div className={styles.rows}>
              {library.localFavorites.slice(0, 6).map((f) => (
                <button
                  key={f.galleryId}
                  type="button"
                  className={styles.row}
                  onClick={() => navigate({ view: 'detail', galleryId: f.galleryId })}
                >
                  {f.thumbnailUrl ? (
                    <img src={f.thumbnailUrl} alt="" loading="lazy" className={styles.thumb} style={thumbStyle} />
                  ) : (
                    <span className={styles.thumbFallback}>
                      <Heart size={16} />
                    </span>
                  )}
                  <span className={styles.rowMeta}>
                    <strong>{f.title}</strong>
                    <span>{t('common.pagesCount', { count: f.numPages })}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
