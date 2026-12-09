import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, Download, FolderDown, FolderPlus, Heart, Plus } from 'lucide-react';
import { filterGalleries } from '@shared/filterEngine';
import type { NhComment, NhGalleryDetail, NhGallerySummary, NhTag } from '@shared/types';
import { GalleryCard } from '@/components/GalleryCard';
import { MirrorImage } from '@/components/MirrorImage';
import { useReader } from '@/context/ReaderContext';
import styles from './Pages.module.scss';

export const GalleryDetailPage: React.FC<{ galleryId: number }> = ({ galleryId }) => {
  const {
    navigate,
    settings,
    auth,
    library,
    toggleLocalFavorite,
    createCollection,
    toggleCollectionItem,
    excludeTagHard,
    downloads,
    startDownload,
    openOfflineGallery,
    t,
  } = useReader();

  const [gallery, setGallery] = useState<NhGalleryDetail | null>(null);
  const [related, setRelated] = useState<NhGallerySummary[]>([]);
  const [comments, setComments] = useState<NhComment[]>([]);
  const [accountFav, setAccountFav] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showColPicker, setShowColPicker] = useState(false);
  const [newColName, setNewColName] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void (async () => {
      try {
        const [g, rel, com] = await Promise.all([
          window.nh.api.getGallery(galleryId),
          window.nh.api.getRelated(galleryId).catch(() => []),
          window.nh.api.getComments(galleryId, 1).catch(() => []),
        ]);
        if (!active) return;
        setGallery(g);
        setAccountFav(Boolean(g.is_favorited));
        setRelated(rel);
        setComments(com);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [galleryId]);

  const groupedTags = useMemo(() => {
    if (!gallery) return [] as Array<[string, NhTag[]]>;
    const map = new Map<string, NhTag[]>();
    for (const tag of gallery.tags || []) {
      const k = tag.type || 'tag';
      const arr = map.get(k) || [];
      arr.push(tag);
      map.set(k, arr);
    }
    return Array.from(map.entries());
  }, [gallery]);

  const filteredRelated = useMemo(
    () => filterGalleries(related, settings.filters, auth.accountBlacklistIds).visible,
    [related, settings.filters, auth.accountBlacklistIds]
  );

  if (loading) return <div className={styles.empty}>{t('common.loading')}</div>;
  if (error || !gallery) return <div className={styles.empty}>{error || t('common.noResults')}</div>;

  const isLocalFav = library.localFavorites.some((f) => f.galleryId === gallery.id);
  const isOfflineReady = library.downloads.some((d) => d.galleryId === gallery.id);
  const hist = library.history.find((h) => h.galleryId === gallery.id);
  const activeDl = downloads[gallery.id];
  const title = gallery.title.pretty || gallery.title.english || `#${gallery.id}`;
  const inCollectionCount = library.collections.filter((c) => c.galleryIds.includes(gallery.id)).length;

  return (
    <div className={styles.page}>
      <div className={styles.detailHero}>
        <div className={styles.detailCoverWrap}>
          <MirrorImage
            relPath={gallery.cover.path}
            galleryId={gallery.id}
            kind="thumb"
            alt={title}
            className={styles.detailCover}
            blurred={settings.sfwBlur}
            loading="eager"
          />
        </div>

        <div className={styles.detailInfo}>
          <div>
            <div style={{ color: '#6c7a96', fontSize: '0.8rem', fontWeight: 700 }}>
              #{gallery.id} • {t('common.pagesCount', { count: gallery.num_pages })} •{' '}
              {t('common.favoritesCount', { count: gallery.num_favorites.toLocaleString() })}
            </div>
            <h1 className={styles.detailTitle}>{gallery.title.english || gallery.title.pretty}</h1>
            {gallery.title.japanese && <p className={styles.detailSubTitle}>{gallery.title.japanese}</p>}
          </div>

          <div className={styles.actionRow}>
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => navigate({ view: 'reader', gallery, startPage: hist ? hist.lastPage : 1 })}
            >
              <BookOpen size={15} />
              {hist && hist.lastPage > 1 ? t('detail.continueReading', { page: hist.lastPage }) : t('detail.readNow')}
            </button>

            <button
              type="button"
              className={styles.btn}
              onClick={() =>
                void toggleLocalFavorite({
                  galleryId: gallery.id,
                  title,
                  thumbnailUrl: gallery.thumbnail.path,
                  numPages: gallery.num_pages,
                })
              }
            >
              <Heart size={14} fill={isLocalFav ? '#ed2553' : 'none'} color={isLocalFav ? '#ed2553' : 'currentColor'} />
              {t('detail.favoriteLocal')}
            </button>

            {auth.isAuthenticated && (
              <button
                type="button"
                className={styles.btn}
                onClick={async () => {
                  const next = await window.nh.auth.toggleFavorite(gallery.id, !accountFav);
                  setAccountFav(next);
                }}
              >
                <Heart size={14} fill={accountFav ? '#38bdf8' : 'none'} color={accountFav ? '#38bdf8' : 'currentColor'} />
                {t('detail.favoriteAccount')}
              </button>
            )}

            <button
              type="button"
              className={styles.btn}
              onClick={() => setShowColPicker((v) => !v)}
            >
              <FolderPlus size={14} />
              Collections{inCollectionCount > 0 ? ` (${inCollectionCount})` : ''}
            </button>

            {isOfflineReady && (
              <button
                type="button"
                className={styles.btn}
                onClick={() => void openOfflineGallery(gallery.id, hist ? hist.lastPage : 1)}
              >
                <BookOpen size={14} />
                Read Offline
              </button>
            )}

            <button
              type="button"
              className={styles.btn}
              disabled={Boolean(activeDl && activeDl.status === 'downloading')}
              onClick={() => void startDownload(gallery, 'cbz')}
            >
              <Download size={14} />
              {activeDl && activeDl.status === 'downloading'
                ? t('detail.downloading', { done: activeDl.completedPages, total: activeDl.totalPages })
                : t('detail.downloadCbz')}
            </button>

            <button
              type="button"
              className={styles.btn}
              disabled={Boolean(activeDl && activeDl.status === 'downloading')}
              onClick={() => void startDownload(gallery, 'folder')}
            >
              <FolderDown size={14} />
              {t('detail.downloadFolder')}
            </button>
          </div>

          {showColPicker && (
            <div className={styles.panel} style={{ padding: 12 }}>
              <div className={styles.tagList}>
                {library.collections.map((col) => {
                  const has = col.galleryIds.includes(gallery.id);
                  return (
                    <button
                      key={col.id}
                      type="button"
                      className={`${styles.btn} ${styles.btnSm}`}
                      style={has ? { borderColor: '#ed2553', color: '#fff' } : undefined}
                      onClick={() =>
                        void toggleCollectionItem(col.id, {
                          galleryId: gallery.id,
                          title,
                          thumbnailUrl: gallery.thumbnail.path,
                          numPages: gallery.num_pages,
                        })
                      }
                    >
                      {has ? <Check size={12} color="#ed2553" /> : <Plus size={12} />}
                      {col.name} ({col.galleryIds.length})
                    </button>
                  );
                })}
              </div>
              <form
                className={styles.toolbar}
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newColName.trim()) return;
                  await createCollection(newColName.trim());
                  setNewColName('');
                }}
              >
                <input
                  type="text"
                  className={`${styles.input} ${styles.inputGrow}`}
                  placeholder="New collection name..."
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                />
                <button type="submit" className={`${styles.btn} ${styles.btnSm}`}>
                  Create
                </button>
              </form>
            </div>
          )}

          <div>
            <div style={{ fontSize: '0.78rem', color: '#6c7a96', marginBottom: 8 }}>{t('detail.tagHint')}</div>
            <div className={styles.tagGroups}>
              {groupedTags.map(([type, list]) => (
                <div key={type} className={styles.tagGroupRow}>
                  <div className={styles.tagGroupLabel}>{type}</div>
                  <div className={styles.tagList}>
                    {list.map((tag) => (
                      <span key={tag.id} className={styles.tagChip}>
                        <button
                          type="button"
                          className={styles.tagChipBtn}
                          onClick={() => navigate({ view: 'search', tagId: tag.id, tagLabel: `${type}:${tag.name}` })}
                        >
                          {tag.name}
                        </button>
                        <button
                          type="button"
                          className={styles.tagExcludeBtn}
                          title={t('detail.excludeTagTooltip')}
                          onClick={() => void excludeTagHard({ id: tag.id, type: tag.type, name: tag.name, slug: tag.slug })}
                        >
                          -
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <section>
        <h2 className={styles.heading} style={{ marginBottom: 12 }}>
          {t('detail.pagesPreview', { count: gallery.pages.length })}
        </h2>
        <div className={styles.thumbGrid}>
          {gallery.pages.map((p) => (
            <button
              key={p.number}
              type="button"
              className={styles.thumbTile}
              onClick={() => navigate({ view: 'reader', gallery, startPage: p.number })}
            >
              <MirrorImage
                relPath={p.thumbnail}
                galleryId={gallery.id}
                kind="thumb"
                alt={`Page ${p.number}`}
                className={styles.detailCover}
                blurred={settings.sfwBlur}
              />
              <span className={styles.thumbNum}>{p.number}</span>
            </button>
          ))}
        </div>
      </section>

      {filteredRelated.length > 0 && (
        <section>
          <h2 className={styles.heading} style={{ marginBottom: 12 }}>
            {t('detail.related')}
          </h2>
          <div className={styles.grid}>
            {filteredRelated.map((g) => (
              <GalleryCard key={g.id} gallery={g} onOpen={(id) => navigate({ view: 'detail', galleryId: id })} />
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className={styles.heading} style={{ marginBottom: 12 }}>
          {t('detail.comments', { count: comments.length })}
        </h2>
        {comments.length === 0 ? (
          <div className={styles.empty}>{t('detail.noComments')}</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {comments.map((c) => (
              <div key={c.id} className={styles.commentCard}>
                <div className={styles.commentMeta}>
                  <strong>{c.poster.username}</strong>
                  <span>{new Date(c.post_date * 1000).toLocaleDateString()}</span>
                </div>
                <div style={{ whiteSpace: 'pre-wrap', color: '#cbd5e1' }}>{c.body}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
