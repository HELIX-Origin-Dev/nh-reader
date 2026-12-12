import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Download,
  FolderOpen,
  FolderPlus,
  GripVertical,
  Pencil,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CollectionGalleryItem, NhGallerySummary } from '@shared/types';
import { GalleryCard } from '@/components/GalleryCard';
import { useRouteScrollRestoration } from '@/components/useRouteScrollRestoration';
import { useReader } from '@/context/ReaderContext';
import styles from './Pages.module.scss';

type LibTab = 'accountFavs' | 'localFavs' | 'collections' | 'history' | 'downloads';

export const LibraryPage: React.FC<{ initialTab?: LibTab }> = ({ initialTab = 'localFavs' }) => {
  const {
    navigate,
    auth,
    library,
    refreshLibrary,
    createCollection,
    renameCollection,
    deleteCollection,
    toggleCollectionItem,
    reorderCollection,
    removeDownload,
    openOfflineGallery,
    t,
    routeUid,
    getViewState,
    setViewState,
  } = useReader();

  const saved = getViewState(routeUid);
  const [tab, setTab] = useState<LibTab>(initialTab);
  const [accountFavs, setAccountFavs] = useState<NhGallerySummary[]>([]);
  const [page, setPage] = useState<number>(typeof saved.page === 'number' && saved.page > 0 ? saved.page : 1);

  useEffect(() => {
    setViewState({ page });
  }, [page, setViewState]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  useRouteScrollRestoration(!loading && (tab !== 'accountFavs' || accountFavs.length > 0));

  // Collections UI state
  const [selectedColId, setSelectedColId] = useState<string>('');
  const [newColName, setNewColName] = useState('');
  const [renamingColId, setRenamingColId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [colStatus, setColStatus] = useState('');
  const [dragGalleryId, setDragGalleryId] = useState<number | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (library.collections.length > 0 && !library.collections.some((c) => c.id === selectedColId)) {
      setSelectedColId(library.collections[0].id);
    }
  }, [library.collections, selectedColId]);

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

  const activeCollection = library.collections.find((c) => c.id === selectedColId) || null;

  const resolveCollectionItems = (col: NonNullable<typeof activeCollection>): CollectionGalleryItem[] => {
    const byId = new Map((col.items || []).map((it) => [it.galleryId, it]));
    const favById = new Map(library.localFavorites.map((f) => [f.galleryId, f]));
    const histById = new Map(library.history.map((h) => [h.galleryId, h]));
    return col.galleryIds.map((gid) => {
      const snap = byId.get(gid);
      if (snap) return snap;
      const fav = favById.get(gid);
      if (fav) return fav;
      const hist = histById.get(gid);
      if (hist) {
        return {
          galleryId: gid,
          title: hist.title,
          thumbnailUrl: hist.thumbnailUrl,
          numPages: hist.numPages,
          addedAt: hist.lastReadAt,
        };
      }
      return { galleryId: gid, title: `Gallery #${gid}`, thumbnailUrl: '', numPages: 0, addedAt: col.createdAt };
    });
  };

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
          className={`${styles.tabBtn} ${tab === 'collections' ? styles.tabActive : ''}`}
          onClick={() => setTab('collections')}
        >
          Collections ({library.collections.length})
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
              <button
                type="button"
                className={styles.btn}
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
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

      {tab === 'collections' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className={styles.panel}>
            <div className={styles.rowBetween}>
              <form
                className={styles.toolbar}
                style={{ flex: 1 }}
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
                  placeholder="Create new collection (e.g. Top Picks, Wholesome, Re-read)..."
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                />
                <button type="submit" className={styles.btnPrimary}>
                  <FolderPlus size={14} />
                  Create
                </button>
              </form>

              <div className={styles.actionRow}>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSm}`}
                  onClick={async () => {
                    const res = await window.nh.library.exportCollections();
                    if (res.exported) setColStatus(`Exported ${res.count} collection(s) to JSON.`);
                  }}
                >
                  <Download size={13} />
                  Export JSON
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSm}`}
                  onClick={async () => {
                    try {
                      const res = await window.nh.library.importCollections();
                      if (res.imported) {
                        await refreshLibrary();
                        setColStatus(`Imported collections cleanly (${res.count} new).`);
                      }
                    } catch (err) {
                      setColStatus(err instanceof Error ? err.message : 'Import failed.');
                    }
                  }}
                >
                  <Upload size={13} />
                  Import JSON
                </button>
              </div>
            </div>
            {colStatus && <div style={{ fontSize: '0.8rem', color: '#38bdf8' }}>{colStatus}</div>}

            {library.collections.length > 0 && (
              <div className={styles.tagList}>
                {library.collections.map((col) => {
                  const isSel = col.id === selectedColId;
                  if (renamingColId === col.id) {
                    return (
                      <form
                        key={col.id}
                        className={styles.toolbar}
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (renameText.trim()) await renameCollection(col.id, renameText.trim());
                          setRenamingColId(null);
                        }}
                      >
                        <input
                          type="text"
                          className={styles.input}
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          autoFocus
                        />
                        <button type="submit" className={`${styles.btn} ${styles.btnSm}`}>
                          <Check size={12} />
                        </button>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnSm}`}
                          onClick={() => setRenamingColId(null)}
                        >
                          <X size={12} />
                        </button>
                      </form>
                    );
                  }
                  return (
                    <span
                      key={col.id}
                      className={styles.tagChip}
                      style={isSel ? { borderColor: '#ed2553', background: 'rgba(237, 37, 83, 0.16)' } : undefined}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={async () => {
                        if (!dragGalleryId || !activeCollection || col.id === activeCollection.id) return;
                        const dragged = resolveCollectionItems(activeCollection).find(
                          (x) => x.galleryId === dragGalleryId
                        );
                        if (!dragged) return;
                        if (!col.galleryIds.includes(dragGalleryId)) {
                          await toggleCollectionItem(col.id, dragged);
                        }
                        setDragGalleryId(null);
                        setColStatus(`Added #${dragGalleryId} to "${col.name}".`);
                      }}
                    >
                      <button
                        type="button"
                        className={styles.tagChipBtn}
                        onClick={() => setSelectedColId(col.id)}
                      >
                        {col.name} ({col.galleryIds.length})
                      </button>
                      <button
                        type="button"
                        className={styles.tagExcludeBtn}
                        title="Rename collection"
                        onClick={() => {
                          setRenamingColId(col.id);
                          setRenameText(col.name);
                        }}
                      >
                        <Pencil size={11} />
                      </button>
                      <button
                        type="button"
                        className={styles.tagExcludeBtn}
                        title="Delete collection"
                        onClick={() => void deleteCollection(col.id)}
                      >
                        <Trash2 size={11} />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {!activeCollection ? (
            <div className={styles.empty}>
              Create your first collection above, then add galleries from any detail page or import a JSON backup.
            </div>
          ) : activeCollection.galleryIds.length === 0 ? (
            <div className={styles.empty}>
              &ldquo;{activeCollection.name}&rdquo; is empty. Open any gallery and click <strong>Collections</strong> to
              add it here.
            </div>
          ) : (
            <>
              <div style={{ fontSize: '0.78rem', color: '#6c7a96' }}>
                Tip: Drag cards to reorder inside &ldquo;{activeCollection.name}&rdquo;, or drop a card onto another
                collection pill above to copy it there.
              </div>
              <div className={styles.grid}>
                {resolveCollectionItems(activeCollection).map((item) => (
                  <div
                    key={item.galleryId}
                    draggable
                    onDragStart={() => setDragGalleryId(item.galleryId)}
                    onDragEnd={() => setDragGalleryId(null)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={async () => {
                      if (!dragGalleryId || dragGalleryId === item.galleryId) return;
                      const current = [...activeCollection.galleryIds];
                      const from = current.indexOf(dragGalleryId);
                      const to = current.indexOf(item.galleryId);
                      if (from < 0 || to < 0) return;
                      current.splice(from, 1);
                      current.splice(to, 0, dragGalleryId);
                      await reorderCollection(activeCollection.id, current);
                      setDragGalleryId(null);
                    }}
                    style={{ position: 'relative' }}
                  >
                    <GalleryCard
                      gallery={{
                        id: item.galleryId,
                        media_id: '',
                        english_title: item.title,
                        japanese_title: null,
                        thumbnail: item.thumbnailUrl,
                        thumbnail_width: 250,
                        thumbnail_height: 350,
                        num_pages: item.numPages,
                        num_favorites: 0,
                        tag_ids: [],
                      }}
                      onOpen={(id) => navigate({ view: 'detail', galleryId: id })}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        top: 8,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        display: 'inline-flex',
                        gap: 4,
                        background: 'rgba(12, 13, 20, 0.84)',
                        padding: '2px 6px',
                        borderRadius: 999,
                        alignItems: 'center',
                      }}
                    >
                      <GripVertical size={12} color="#a5b1c8" />
                      <button
                        type="button"
                        style={{ background: 'transparent', border: 'none', color: '#fb7185', cursor: 'pointer', padding: 0 }}
                        title="Remove from collection"
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggleCollectionItem(activeCollection.id, { galleryId: item.galleryId });
                        }}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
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
            {library.downloads.map((d) => {
              const hist = library.history.find((h) => h.galleryId === d.galleryId);
              return (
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
                        className={`${styles.btnPrimary} ${styles.btnSm}`}
                        onClick={() => void openOfflineGallery(d.galleryId, hist ? hist.lastPage : 1)}
                      >
                        <BookOpen size={13} />
                        Read Offline
                      </button>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSm}`}
                        onClick={() => navigate({ view: 'detail', galleryId: d.galleryId })}
                      >
                        Details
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
              );
            })}
          </div>
        )
      )}
    </div>
  );
};
