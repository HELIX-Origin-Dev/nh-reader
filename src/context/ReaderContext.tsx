import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_CDN_CONFIG } from '@shared/cdn';
import { DEFAULT_FILTER_SETTINGS } from '@shared/filterEngine';
import type {
  AdShieldStats,
  AppSettings,
  AuthState,
  DownloadProgress,
  LibraryState,
  NhCdnConfig,
  NhGalleryDetail,
  NhTagRef,
  SupportedLocale,
} from '@shared/types';
import { getLocaleMeta, translate, type TranslationKey } from '@/i18n';

export type NavRoute =
  | { view: 'dashboard' }
  | { view: 'discover' }
  | { view: 'search'; query?: string; tagId?: number; tagLabel?: string }
  | { view: 'detail'; galleryId: number }
  | { view: 'reader'; gallery: NhGalleryDetail; startPage?: number }
  | { view: 'library'; tab?: 'accountFavs' | 'localFavs' | 'collections' | 'history' | 'downloads' }
  | { view: 'filters' }
  | { view: 'settings' };

interface HistoryEntry {
  uid: number;
  route: NavRoute;
}

interface ReaderContextValue {
  route: NavRoute;
  /** Stable identity of the current history entry (drives per-entry view state). */
  routeUid: number;
  navigate: (next: NavRoute) => void;
  goBack: () => void;
  canGoBack: boolean;
  /** Per-history-entry UI state (pagination, sort, scroll) restored on Back. */
  getViewState: (uid?: number) => Record<string, unknown>;
  setViewState: (patch: Record<string, unknown>, uid?: number) => void;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  saveFilterProfile: (name: string, profileId?: string) => Promise<void>;
  applyFilterProfile: (profileId: string) => Promise<void>;
  renameFilterProfile: (profileId: string, newName: string) => Promise<void>;
  deleteFilterProfile: (profileId: string) => Promise<void>;
  auth: AuthState;
  refreshAuth: () => Promise<void>;
  loginWithApiKey: (key: string) => Promise<void>;
  openApiKeysPage: () => Promise<void>;
  logout: () => Promise<void>;
  verifyCloudflare: () => Promise<boolean>;
  library: LibraryState;
  refreshLibrary: () => Promise<void>;
  toggleLocalFavorite: (item: { galleryId: number; title: string; thumbnailUrl: string; numPages: number }) => Promise<void>;
  recordReadPage: (item: { galleryId: number; title: string; thumbnailUrl: string; numPages: number; lastPage: number }) => Promise<void>;
  createCollection: (name: string) => Promise<void>;
  renameCollection: (id: string, name: string) => Promise<void>;
  deleteCollection: (id: string) => Promise<void>;
  toggleCollectionItem: (
    collectionId: string,
    item: { galleryId: number; title?: string; thumbnailUrl?: string; numPages?: number }
  ) => Promise<void>;
  reorderCollection: (collectionId: string, orderedGalleryIds: number[]) => Promise<void>;
  excludeTagHard: (tag: NhTagRef) => Promise<void>;
  removeExcludedTag: (tagId: number) => Promise<void>;
  cdn: NhCdnConfig;
  adshield: AdShieldStats;
  toggleAdShield: (enabled: boolean) => Promise<void>;
  downloads: Record<number, DownloadProgress>;
  queueDrawerOpen: boolean;
  setQueueDrawerOpen: (open: boolean) => void;
  startDownload: (gallery: NhGalleryDetail, format?: 'folder' | 'cbz') => Promise<void>;
  cancelDownload: (galleryId: number) => Promise<void>;
  retryDownload: (galleryId: number) => Promise<void>;
  clearFinishedDownloads: () => Promise<void>;
  removeDownload: (galleryId: number) => Promise<void>;
  openOfflineGallery: (galleryId: number, startPage?: number) => Promise<boolean>;
  locked: boolean;
  unlockPin: (pin: string) => Promise<boolean>;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const DEFAULT_SETTINGS: AppSettings = {
  locale: 'en',
  sfwBlur: false,
  bossKey: 'CommandOrControl+Shift+H',
  pinEnabled: false,
  downloadFormat: 'cbz',
  downloadDir: '',
  downloadQueue: {
    maxConcurrency: 2,
    throttleKbps: 0,
    maxRetries: 3,
    retryBaseDelaySec: 5,
  },
  reader: {
    mode: 'single',
    direction: 'rtl',
    fit: 'height',
    preloadPages: 4,
    showPageNumbers: true,
    backgroundColor: 'obsidian',
  },
  filters: { ...DEFAULT_FILTER_SETTINGS },
  filterProfiles: [],
  activeFilterProfileId: null,
};

const DEFAULT_AUTH: AuthState = {
  isAuthenticated: false,
  method: 'none',
  user: null,
  accountBlacklistIds: [],
  cloudflareRequired: false,
};

const DEFAULT_LIBRARY: LibraryState = {
  localFavorites: [],
  history: [],
  collections: [],
  downloads: [],
};

const ReaderContext = createContext<ReaderContextValue | null>(null);

export const ReaderProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const uidRef = React.useRef(1);
  const viewStateRef = React.useRef(new Map<number, Record<string, unknown>>());
  const [historyStack, setHistoryStack] = useState<HistoryEntry[]>([{ uid: 1, route: { view: 'dashboard' } }]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [auth, setAuth] = useState<AuthState>(DEFAULT_AUTH);
  const [library, setLibrary] = useState<LibraryState>(DEFAULT_LIBRARY);
  const [cdn, setCdn] = useState<NhCdnConfig>(DEFAULT_CDN_CONFIG);
  const [adshield, setAdshield] = useState<AdShieldStats>({ enabled: true, blockedCount: 0, recentBlockedDomains: [] });
  const [downloads, setDownloads] = useState<Record<number, DownloadProgress>>({});
  const [queueDrawerOpen, setQueueDrawerOpen] = useState(false);
  const [locked, setLocked] = useState(false);

  const currentEntry = historyStack[historyStack.length - 1];
  const route: NavRoute = currentEntry.route;
  const routeUid = currentEntry.uid;

  const navigate = useCallback((next: NavRoute) => {
    const uid = ++uidRef.current;
    setHistoryStack((prev) => [...prev.slice(-24), { uid, route: next }]);
  }, []);

  const goBack = useCallback(() => {
    setHistoryStack((prev) => {
      if (prev.length <= 1) return prev;
      viewStateRef.current.delete(prev[prev.length - 1].uid);
      return prev.slice(0, -1);
    });
  }, []);

  const getViewState = useCallback(
    (uid?: number): Record<string, unknown> => viewStateRef.current.get(uid ?? routeUid) ?? {},
    [routeUid]
  );

  const setViewState = useCallback(
    (patch: Record<string, unknown>, uid?: number) => {
      const targetUid = uid ?? routeUid;
      const current = viewStateRef.current.get(targetUid) ?? {};
      viewStateRef.current.set(targetUid, { ...current, ...patch });
    },
    [routeUid]
  );

  // Apply locale & RTL/LTR document direction whenever settings.locale changes
  useEffect(() => {
    const meta = getLocaleMeta(settings.locale as SupportedLocale);
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
  }, [settings.locale]);

  // Initial hydration + IPC event subscriptions
  useEffect(() => {
    void (async () => {
      try {
        const [s, a, l, c, ads, activeDls] = await Promise.all([
          window.nh.settings.get(),
          window.nh.auth.getState(),
          window.nh.library.get(),
          window.nh.api.getCdn().catch(() => DEFAULT_CDN_CONFIG),
          window.nh.adshield.getStats(),
          window.nh.downloads.getActive().catch(() => []),
        ]);
        setSettings(s);
        setAuth(a);
        setLibrary(l);
        setCdn(c);
        setAdshield(ads);
        if (Array.isArray(activeDls) && activeDls.length > 0) {
          const map: Record<number, DownloadProgress> = {};
          for (const item of activeDls) map[item.galleryId] = item;
          setDownloads(map);
        }
        if (s.pinEnabled) setLocked(true);
      } catch {
        // non-fatal startup fallback
      }
    })();

    const unsubs = [
      window.nh.on.authChanged((next) => setAuth(next)),
      window.nh.on.cloudflareRequired(() => setAuth((prev) => ({ ...prev, cloudflareRequired: true }))),
      window.nh.on.adshieldUpdated((stats) => setAdshield(stats)),
      window.nh.on.downloadProgress((p) => {
        setDownloads((prev) => ({ ...prev, [p.galleryId]: p }));
        if (p.status === 'completed') {
          void window.nh.library.get().then(setLibrary);
        }
      }),
    ];
    return () => unsubs.forEach((u) => u());
  }, []);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const updated = await window.nh.settings.update(patch);
    setSettings(updated);
  }, []);

  const saveFilterProfile = useCallback(async (name: string, profileId?: string) => {
    setSettings(await window.nh.settings.saveFilterProfile(name, profileId));
  }, []);

  const applyFilterProfile = useCallback(async (profileId: string) => {
    setSettings(await window.nh.settings.applyFilterProfile(profileId));
  }, []);

  const renameFilterProfile = useCallback(async (profileId: string, newName: string) => {
    setSettings(await window.nh.settings.renameFilterProfile(profileId, newName));
  }, []);

  const deleteFilterProfile = useCallback(async (profileId: string) => {
    setSettings(await window.nh.settings.deleteFilterProfile(profileId));
  }, []);

  const refreshAuth = useCallback(async () => {
    setAuth(await window.nh.auth.getState());
  }, []);

  const loginWithApiKey = useCallback(async (key: string) => {
    const next = await window.nh.auth.loginWithApiKey(key);
    setAuth(next);
  }, []);

  const openApiKeysPage = useCallback(async () => {
    await window.nh.auth.openApiKeysPage();
  }, []);

  const logout = useCallback(async () => {
    const next = await window.nh.auth.logout();
    setAuth(next);
  }, []);

  const verifyCloudflare = useCallback(async () => {
    const res = await window.nh.auth.openCloudflareVerify();
    if (res.verified) {
      setAuth((prev) => ({ ...prev, cloudflareRequired: false }));
    }
    return res.verified;
  }, []);

  const refreshLibrary = useCallback(async () => {
    setLibrary(await window.nh.library.get());
  }, []);

  const toggleLocalFavorite = useCallback(
    async (item: { galleryId: number; title: string; thumbnailUrl: string; numPages: number }) => {
      setLibrary(await window.nh.library.toggleLocalFavorite(item));
    },
    []
  );

  const recordReadPage = useCallback(
    async (item: { galleryId: number; title: string; thumbnailUrl: string; numPages: number; lastPage: number }) => {
      setLibrary(await window.nh.library.recordHistory(item));
    },
    []
  );

  const createCollection = useCallback(async (name: string) => {
    setLibrary(await window.nh.library.createCollection(name));
  }, []);

  const renameCollection = useCallback(async (id: string, name: string) => {
    setLibrary(await window.nh.library.renameCollection(id, name));
  }, []);

  const deleteCollection = useCallback(async (id: string) => {
    setLibrary(await window.nh.library.deleteCollection(id));
  }, []);

  const toggleCollectionItem = useCallback(
    async (
      collectionId: string,
      item: { galleryId: number; title?: string; thumbnailUrl?: string; numPages?: number }
    ) => {
      setLibrary(await window.nh.library.toggleCollectionItem(collectionId, item));
    },
    []
  );

  const reorderCollection = useCallback(async (collectionId: string, orderedGalleryIds: number[]) => {
    setLibrary(await window.nh.library.reorderCollection(collectionId, orderedGalleryIds));
  }, []);

  const excludeTagHard = useCallback(
    async (tag: NhTagRef) => {
      const exists = settings.filters.excludedTags.some((t) => t.id === tag.id);
      if (exists) return;
      const nextTags = [...settings.filters.excludedTags, tag];
      await updateSettings({ filters: { ...settings.filters, excludedTags: nextTags } });
      if (auth.isAuthenticated && settings.filters.syncWithAccountBlacklist) {
        try {
          await window.nh.auth.updateAccountBlacklist([tag.id], []);
          await refreshAuth();
        } catch {
          // local hard-exclusion already saved
        }
      }
    },
    [auth.isAuthenticated, refreshAuth, settings.filters, updateSettings]
  );

  const removeExcludedTag = useCallback(
    async (tagId: number) => {
      const nextTags = settings.filters.excludedTags.filter((t) => t.id !== tagId);
      await updateSettings({ filters: { ...settings.filters, excludedTags: nextTags } });
      if (auth.isAuthenticated && settings.filters.syncWithAccountBlacklist) {
        try {
          await window.nh.auth.updateAccountBlacklist([], [tagId]);
          await refreshAuth();
        } catch {
          // ignore
        }
      }
    },
    [auth.isAuthenticated, refreshAuth, settings.filters, updateSettings]
  );

  const toggleAdShield = useCallback(async (enabled: boolean) => {
    setAdshield(await window.nh.adshield.toggle(enabled));
  }, []);

  const startDownload = useCallback(async (gallery: NhGalleryDetail, format?: 'folder' | 'cbz') => {
    await window.nh.downloads.start(gallery, format);
  }, []);

  const cancelDownload = useCallback(async (galleryId: number) => {
    await window.nh.downloads.cancel(galleryId);
  }, []);

  const retryDownload = useCallback(async (galleryId: number) => {
    await window.nh.downloads.retry(galleryId);
  }, []);

  const clearFinishedDownloads = useCallback(async () => {
    const remaining = await window.nh.downloads.clearFinished();
    const next: Record<number, DownloadProgress> = {};
    for (const item of remaining) next[item.galleryId] = item;
    setDownloads(next);
  }, []);

  const removeDownload = useCallback(async (galleryId: number) => {
    setLibrary(await window.nh.downloads.remove(galleryId));
  }, []);

  const openOfflineGallery = useCallback(
    async (galleryId: number, startPage = 1) => {
      const offline = await window.nh.downloads.openOfflineGallery(galleryId);
      if (!offline) return false;
      navigate({ view: 'reader', gallery: offline, startPage });
      return true;
    },
    [navigate]
  );

  const unlockPin = useCallback(async (pin: string) => {
    const ok = await window.nh.settings.verifyPin(pin);
    if (ok) setLocked(false);
    return ok;
  }, []);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) => translate(settings.locale, key, params),
    [settings.locale]
  );

  const value = useMemo<ReaderContextValue>(
    () => ({
      route,
      routeUid,
      navigate,
      goBack,
      canGoBack: historyStack.length > 1,
      getViewState,
      setViewState,
      settings,
      updateSettings,
      saveFilterProfile,
      applyFilterProfile,
      renameFilterProfile,
      deleteFilterProfile,
      auth,
      refreshAuth,
      loginWithApiKey,
      openApiKeysPage,
      logout,
      verifyCloudflare,
      library,
      refreshLibrary,
      toggleLocalFavorite,
      recordReadPage,
      createCollection,
      renameCollection,
      deleteCollection,
      toggleCollectionItem,
      reorderCollection,
      excludeTagHard,
      removeExcludedTag,
      cdn,
      adshield,
      toggleAdShield,
      downloads,
      queueDrawerOpen,
      setQueueDrawerOpen,
      startDownload,
      cancelDownload,
      retryDownload,
      clearFinishedDownloads,
      removeDownload,
      openOfflineGallery,
      locked,
      unlockPin,
      t,
    }),
    [
      route,
      routeUid,
      navigate,
      goBack,
      getViewState,
      setViewState,
      historyStack.length,
      settings,
      updateSettings,
      saveFilterProfile,
      applyFilterProfile,
      renameFilterProfile,
      deleteFilterProfile,
      auth,
      refreshAuth,
      loginWithApiKey,
      openApiKeysPage,
      logout,
      verifyCloudflare,
      library,
      refreshLibrary,
      toggleLocalFavorite,
      recordReadPage,
      createCollection,
      renameCollection,
      deleteCollection,
      toggleCollectionItem,
      reorderCollection,
      excludeTagHard,
      removeExcludedTag,
      cdn,
      adshield,
      toggleAdShield,
      downloads,
      queueDrawerOpen,
      startDownload,
      cancelDownload,
      retryDownload,
      clearFinishedDownloads,
      removeDownload,
      openOfflineGallery,
      locked,
      unlockPin,
      t,
    ]
  );

  return <ReaderContext.Provider value={value}>{children}</ReaderContext.Provider>;
};

export function useReader(): ReaderContextValue {
  const ctx = useContext(ReaderContext);
  if (!ctx) throw new Error('useReader must be used within ReaderProvider');
  return ctx;
}
