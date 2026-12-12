import { contextBridge, ipcRenderer } from 'electron';
import type { NhDesktopBridge } from '../shared/ipc';
import type {
  AdShieldStats,
  AppSettings,
  AuthState,
  DownloadProgress,
  NhGalleryDetail,
  NhSortOrder,
  NhTagType,
} from '../shared/types';

// NOTE: Electron sandboxed preload scripts (`sandbox: true`) cannot call relative `require(...)`.
// All imports above are erased `import type` statements except `'electron'`.

function onEvent<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const api: NhDesktopBridge = {
  window: {
    minimize: () => ipcRenderer.invoke('win:minimize'),
    maximize: () => ipcRenderer.invoke('win:maximize'),
    close: () => ipcRenderer.invoke('win:close'),
  },
  api: {
    getCdn: () => ipcRenderer.invoke('api:cdn'),
    getCacheStats: () => ipcRenderer.invoke('api:cacheStats'),
    getPopular: () => ipcRenderer.invoke('api:popular'),
    getLatest: (page = 1) => ipcRenderer.invoke('api:latest', page),
    search: (query: string, sort: NhSortOrder = 'date', page = 1) =>
      ipcRenderer.invoke('api:search', query, sort, page),
    getTagged: (tagId: number, sort: NhSortOrder = 'date', page = 1) =>
      ipcRenderer.invoke('api:tagged', tagId, sort, page),
    getGallery: (id: number) => ipcRenderer.invoke('api:gallery', id),
    getRelated: (id: number) => ipcRenderer.invoke('api:related', id),
    getComments: (id: number, page = 1) => ipcRenderer.invoke('api:comments', id, page),
    getRandom: () => ipcRenderer.invoke('api:random'),
    autocompleteTags: (query: string, type: NhTagType | null = null, limit = 15) =>
      ipcRenderer.invoke('api:tags:autocomplete', query, type, limit),
    getTagsByType: (tagType: NhTagType, sort: 'popular' | 'name' = 'popular', page = 1) =>
      ipcRenderer.invoke('api:tags:byType', tagType, sort, page),
    getTagsByIds: (ids: number[]) => ipcRenderer.invoke('api:tags:byIds', ids),
  },
  auth: {
    getState: () => ipcRenderer.invoke('auth:state'),
    loginWithApiKey: (apiKey: string) => ipcRenderer.invoke('auth:loginApiKey', apiKey),
    openApiKeysPage: () => ipcRenderer.invoke('auth:openApiKeysPage'),
    logout: () => ipcRenderer.invoke('auth:logout'),
    getFavorites: (page = 1, query = '') => ipcRenderer.invoke('auth:favorites:list', page, query),
    toggleFavorite: (galleryId: number, favorite: boolean) =>
      ipcRenderer.invoke('auth:favorite:toggle', galleryId, favorite),
    syncBlacklist: () => ipcRenderer.invoke('auth:blacklist:sync'),
    updateAccountBlacklist: (added: number[], removed: number[]) =>
      ipcRenderer.invoke('auth:blacklist:update', added, removed),
    openCloudflareVerify: () => ipcRenderer.invoke('cf:verifyWindow'),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (patch: Partial<AppSettings>) => ipcRenderer.invoke('settings:update', patch),
    pickDownloadDir: () => ipcRenderer.invoke('settings:pickDownloadDir'),
    saveFilterProfile: (name: string, profileId?: string) =>
      ipcRenderer.invoke('filters:profile:save', name, profileId),
    applyFilterProfile: (profileId: string) => ipcRenderer.invoke('filters:profile:apply', profileId),
    renameFilterProfile: (profileId: string, newName: string) =>
      ipcRenderer.invoke('filters:profile:rename', profileId, newName),
    deleteFilterProfile: (profileId: string) => ipcRenderer.invoke('filters:profile:delete', profileId),
    setPin: (pin: string) => ipcRenderer.invoke('privacy:setPin', pin),
    verifyPin: (pin: string) => ipcRenderer.invoke('privacy:verifyPin', pin),
    clearPin: () => ipcRenderer.invoke('privacy:clearPin'),
  },
  library: {
    get: () => ipcRenderer.invoke('library:get'),
    toggleLocalFavorite: (item) => ipcRenderer.invoke('library:toggleLocalFav', item),
    recordHistory: (item) => ipcRenderer.invoke('library:recordHistory', item),
    clearHistory: () => ipcRenderer.invoke('library:clearHistory'),
    createCollection: (name: string) => ipcRenderer.invoke('library:createCollection', name),
    renameCollection: (id: string, name: string) => ipcRenderer.invoke('library:renameCollection', id, name),
    deleteCollection: (id: string) => ipcRenderer.invoke('library:deleteCollection', id),
    toggleCollectionItem: (collectionId: string, item) =>
      ipcRenderer.invoke('library:toggleCollectionItem', collectionId, item),
    reorderCollection: (collectionId: string, orderedGalleryIds: number[]) =>
      ipcRenderer.invoke('library:reorderCollection', collectionId, orderedGalleryIds),
    exportCollections: () => ipcRenderer.invoke('library:exportCollections'),
    importCollections: () => ipcRenderer.invoke('library:importCollections'),
  },
  downloads: {
    start: (gallery: NhGalleryDetail, format?: 'folder' | 'cbz') =>
      ipcRenderer.invoke('download:start', gallery, format),
    cancel: (galleryId: number) => ipcRenderer.invoke('download:cancel', galleryId),
    retry: (galleryId: number) => ipcRenderer.invoke('download:retry', galleryId),
    clearFinished: () => ipcRenderer.invoke('download:clearFinished'),
    remove: (galleryId: number) => ipcRenderer.invoke('download:remove', galleryId),
    openFolder: (galleryId: number) => ipcRenderer.invoke('download:openFolder', galleryId),
    listOfflinePages: (galleryId: number) => ipcRenderer.invoke('download:listPages', galleryId),
    openOfflineGallery: (galleryId: number) => ipcRenderer.invoke('download:openOffline', galleryId),
    getActive: () => ipcRenderer.invoke('download:active'),
  },
  adshield: {
    getStats: () => ipcRenderer.invoke('adshield:stats'),
    toggle: (enabled: boolean) => ipcRenderer.invoke('adshield:toggle', enabled),
  },
  on: {
    downloadProgress: (cb: (p: DownloadProgress) => void) => onEvent('evt:download:progress', cb),
    authChanged: (cb: (state: AuthState) => void) => onEvent('evt:auth:changed', cb),
    cloudflareRequired: (cb: () => void) => onEvent('evt:cloudflare:required', cb),
    adshieldUpdated: (cb: (stats: AdShieldStats) => void) => onEvent('evt:adshield:updated', cb),
    bossKey: (cb: () => void) => onEvent('evt:bossKey', cb),
  },
};

contextBridge.exposeInMainWorld('nh', api);
