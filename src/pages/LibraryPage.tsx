import React, { useEffect, useState } from 'react';
import { FolderOpen, Trash2 } from 'lucide-react';
import type { NhGallerySummary } from '@shared/types';
import { GalleryCard } from '@/components/GalleryCard';
import { useReader } from '@/context/ReaderContext';
import styles from './Pages.module.scss';

type LibTab = 'accountFavs' | 'localFavs' | 'history' | 'downloads';

export const LibraryPage: React.FC<{ initialTab?: LibTab }> = ({ initialTab = 'localFavs' }) => {
  const { navigate, auth, library, refreshLibrary, removeDownload, t } = useReader();
  const [tab, setTab] = useState<LibTab>(initialTab);
  const [accountFavs, setAccountFavs] = useState<NhGallerySummary[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (tab !== 'accountFavs' || !auth.isAuthenticated) return;
    setLoading(true);
    void window.nh.auth
      .getFavorites(page)
      .then((res) => {
        setAccountFavs(res.result || []);
        setTotalPages(res.num_pages || 1);
      })
      .catch(() => setAccountFavs([]))
      .finally(() => setLoading(false));
  }, [auth.isAuthenticated, page, tab]);

  return (
    <div className={styles.page}>
      <div className={styles.tabs}>
        <button
          type="button"
          className={`${styles.tabBtn} ${tab === 'accountFavs' ? styles.tabActive : ''}`}
          onClick={() => setTab('accountFavs')}
        >
          {t('library.tab.accountFavs')}
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${tab === 'localFavs' ? styles.tabActive : ''}`}
          onClick={() => setTab('localFavs')}
        >
          {t('library.tab.localFavs')} ({library.localFavorites.length})
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${tab === 'history' ? styles.tabActive : ''}`}
          onClick={() => setTab('history')}
        >
          {t('library.tab.history')} ({library.history.length})
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${tab === 'downloads' ? styles.tabActive : ''}`}
          onClick={() => setTab('downloads')}
        >
          {t('library.tab.downloads')} ({library.downloads.length})
        </button>
      </div>

      {tab === 'accountFavs' && (
        !auth.isAuthenticated ? (
          <div className={styles.empty}>
            <p>{t('library.signInPrompt')}</p>
            <button type="button" className={styles.btnPrimary} onClick={() => navigate({ view: 'settings' })}>
              {t('settings.loginApiKeyBtn')}
            </button>
          </div>
        ) : loading ? (
          <div className={styles.empty}>{t('common.loading')}</div>
        ) : accountFavs.length === 0 ? (
          <div className={styles.empty}>{t('common.noResults')}</div>
        ) : (
          <>
            <div className={styles.grid}>
              {accountFavs.map((g) => (
                <GalleryCard key={g.id} gallery={g} onOpen={(id) => navigate({ view: 'detail', galleryId: id })} />
              ))}
            </div>
            <div className={styles.pagination}>
              <button type="button" className={styles.btn} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                {t('common.prev')}
              </button>
              <span style={{ color: '#a5b1c8' }}>{t('common.pageOf', { page, total: totalPages })}</span>
              <button type="button" className={styles.btn} disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                {t('common.next')}
              </button>
            </div>
          </>
        )
      )}

      {tab === 'localFavs' && (
        library.localFavorites.length === 0 ? (
          <div className={styles.empty}>{t('library.emptyLocalFavs')}</div>
        ) : (
          <div className={styles.grid}>
            {library.localFavorites.map((f) => (
              <GalleryCard
                key={f.galleryId}
                gallery={{
                  id: f.galleryId,
                  media_id: '',
                  english_title: f.title,
                  japanese_title: null,
                  thumbnail: f.thumbnailUrl,
                  thumbnail_width: 250,
                  thumbnail_height: 350,
                  num_pages: f.numPages,
                  num_favorites: 0,
                  tag_ids: [],
                }}
                onOpen={(id) => navigate({ view: 'detail', galleryId: id })}
              />
            ))}
          </div>
        )
      )}

      {tab === 'history' && (
        <>
          {library.history.length > 0 && (
            <div className={styles.sectionHeader}>
              <span />
              <button
                type="button"
                className={`${styles.btn} ${styles.btnSm}`}
                onClick={async () => {
                  await window.nh.library.clearHistory();
                  await refreshLibrary();
                }}
              >
                <Trash2 size={13} />
                {t('library.clearHistory')}
              </button>
            </div>
          )}
          {library.history.length === 0 ? (
            <div className={styles.empty}>{t('library.emptyHistory')}</div>
          ) : (
            <div className={styles.grid}>
              {library.history.map((h) => (
                <GalleryCard
                  key={h.galleryId}
                  gallery={{
                    id: h.galleryId,
                    media_id: '',
                    english_title: h.title,
                    japanese_title: null,
                    thumbnail: h.thumbnailUrl,
                    thumbnail_width: 250,
                    thumbnail_height: 350,
                    num_pages: h.numPages,
                    num_favorites: 0,
                    tag_ids: [],
                  }}
                  onOpen={(id) => navigate({ view: 'detail', galleryId: id })}
                />
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'downloads' && (
        library.downloads.length === 0 ? (
          <div className={styles.empty}>{t('library.emptyDownloads')}</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {library.downloads.map((d) => (
              <div key={d.galleryId} className={styles.panel}>
                <div className={styles.rowBetween}>
                  <div>
                    <strong>{d.title}</strong>
                    <div style={{ fontSize: '0.8rem', color: '#a5b1c8' }}>
                      #{d.galleryId} • {d.format.toUpperCase()} • {t('common.pagesCount', { count: d.numPages })} •{' '}
                      {(d.sizeBytes / (1024 * 1024)).toFixed(1)} MB
                    </div>
                  </div>
                  <div className={styles.actionRow}>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSm}`}
                      onClick={() => navigate({ view: 'detail', galleryId: d.galleryId })}
                    >
                      {t('detail.readNow')}
                    </button>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSm}`}
                      onClick={() => void window.nh.downloads.openFolder(d.galleryId)}
                    >
                      <FolderOpen size={13} />
                      {t('library.openFolder')}
                    </button>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSm}`}
                      onClick={() => void removeDownload(d.galleryId)}
                    >
                      <Trash2 size={13} />
                      {t('common.delete')}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
};
