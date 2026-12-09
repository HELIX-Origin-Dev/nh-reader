import type {
  AdShieldStats,
  AppSettings,
  AuthState,
  DownloadProgress,
  LibraryState,
  NhCdnConfig,
  NhComment,
  NhGalleryDetail,
  NhGalleryListResponse,
  NhGallerySummary,
  NhSortOrder,
  NhTag,
  NhTagType,
} from './types';

export const IPC = {
  // Window chrome
  WIN_MINIMIZE: 'win:minimize',
  WIN_MAXIMIZE: 'win:maximize',
  WIN_CLOSE: 'win:close',

  // Catalog & API v2
  API_CDN: 'api:cdn',
  API_POPULAR: 'api:popular',
  API_LATEST: 'api:latest',
  API_SEARCH: 'api:search',
  API_TAGGED: 'api:tagged',
  API_GALLERY: 'api:gallery',
  API_RELATED: 'api:related',
  API_COMMENTS: 'api:comments',
  API_RANDOM: 'api:random',
  API_TAGS_AUTOCOMPLETE: 'api:tags:autocomplete',
  API_TAGS_BY_TYPE: 'api:tags:byType',
  API_TAGS_BY_IDS: 'api:tags:byIds',

  // Auth, Account Sync & Cloudflare
  AUTH_STATE: 'auth:state',
  AUTH_LOGIN_APIKEY: 'auth:loginApiKey',
  AUTH_OPEN_APIKEYS_PAGE: 'auth:openApiKeysPage',
  AUTH_LOGOUT: 'auth:logout',
  AUTH_FAVORITES_LIST: 'auth:favorites:list',
  AUTH_FAVORITE_TOGGLE: 'auth:favorite:toggle',
  AUTH_BLACKLIST_SYNC: 'auth:blacklist:sync',
  AUTH_BLACKLIST_UPDATE: 'auth:blacklist:update',
  CF_VERIFY_WINDOW: 'cf:verifyWindow',

  // Library, Settings & Privacy
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_PICK_DOWNLOAD_DIR: 'settings:pickDownloadDir',
  PRIVACY_SET_PIN: 'privacy:setPin',
  PRIVACY_VERIFY_PIN: 'privacy:verifyPin',
  PRIVACY_CLEAR_PIN: 'privacy:clearPin',
  LIBRARY_GET: 'library:get',
  LIBRARY_TOGGLE_LOCAL_FAV: 'library:toggleLocalFav',
  LIBRARY_RECORD_HISTORY: 'library:recordHistory',
  LIBRARY_CLEAR_HISTORY: 'library:clearHistory',
  LIBRARY_CREATE_COLLECTION: 'library:createCollection',
  LIBRARY_DELETE_COLLECTION: 'library:deleteCollection',
  LIBRARY_TOGGLE_COLLECTION_ITEM: 'library:toggleCollectionItem',

  // Offline Downloader (Folder & CBZ)
  DOWNLOAD_START: 'download:start',
  DOWNLOAD_CANCEL: 'download:cancel',
  DOWNLOAD_REMOVE: 'download:remove',
  DOWNLOAD_OPEN_FOLDER: 'download:openFolder',
  DOWNLOAD_LIST_PAGES: 'download:listPages',
  DOWNLOAD_ACTIVE: 'download:active',

  // AdShield
  ADSHIELD_STATS: 'adshield:stats',
  ADSHIELD_TOGGLE: 'adshield:toggle',

  // Events (Main -> Renderer)
  EVT_DOWNLOAD_PROGRESS: 'evt:download:progress',
  EVT_AUTH_CHANGED: 'evt:auth:changed',
  EVT_CLOUDFLARE_REQUIRED: 'evt:cloudflare:required',
  EVT_ADSHIELD_UPDATED: 'evt:adshield:updated',
  EVT_BOSS_KEY: 'evt:bossKey',
} as const;

export interface NhDesktopBridge {
  window: {
    minimize: () => Promise<void>;
    maximize: () => Promise<void>;
    close: () => Promise<void>;
  };
  api: {
    getCdn: () => Promise<NhCdnConfig>;
    getPopular: () => Promise<NhGallerySummary[]>;
    getLatest: (page?: number) => Promise<NhGalleryListResponse>;
    search: (query: string, sort?: NhSortOrder, page?: number) => Promise<NhGalleryListResponse>;
    getTagged: (tagId: number, sort?: NhSortOrder, page?: number) => Promise<NhGalleryListResponse>;
    getGallery: (id: number) => Promise<NhGalleryDetail>;
    getRelated: (id: number) => Promise<NhGallerySummary[]>;
    getComments: (id: number, page?: number) => Promise<NhComment[]>;
    getRandom: () => Promise<NhGalleryDetail>;
    autocompleteTags: (query: string, type?: NhTagType | null, limit?: number) => Promise<NhTag[]>;
    getTagsByType: (tagType: NhTagType, sort?: 'popular' | 'name', page?: number) => Promise<NhTag[]>;
    getTagsByIds: (ids: number[]) => Promise<NhTag[]>;
  };
  auth: {
    getState: () => Promise<AuthState>;
    loginWithApiKey: (apiKey: string) => Promise<AuthState>;
    openApiKeysPage: () => Promise<void>;
    logout: () => Promise<AuthState>;
    getFavorites: (page?: number, query?: string) => Promise<NhGalleryListResponse>;
    toggleFavorite: (galleryId: number, favorite: boolean) => Promise<boolean>;
    syncBlacklist: () => Promise<NhTag[]>;
    updateAccountBlacklist: (added: number[], removed: number[]) => Promise<number[]>;
    openCloudflareVerify: () => Promise<{ verified: boolean }>;
  };
  settings: {
    get: () => Promise<AppSettings>;
    update: (patch: Partial<AppSettings>) => Promise<AppSettings>;
    pickDownloadDir: () => Promise<string | null>;
    setPin: (pin: string) => Promise<boolean>;
    verifyPin: (pin: string) => Promise<boolean>;
    clearPin: () => Promise<boolean>;
  };
  library: {
    get: () => Promise<LibraryState>;
    toggleLocalFavorite: (item: {
      galleryId: number;
      title: string;
      thumbnailUrl: string;
      numPages: number;
    }) => Promise<LibraryState>;
    recordHistory: (item: {
      galleryId: number;
      title: string;
      thumbnailUrl: string;
      numPages: number;
      lastPage: number;
    }) => Promise<LibraryState>;
    clearHistory: () => Promise<LibraryState>;
    createCollection: (name: string) => Promise<LibraryState>;
    deleteCollection: (id: string) => Promise<LibraryState>;
    toggleCollectionItem: (collectionId: string, galleryId: number) => Promise<LibraryState>;
  };
  downloads: {
    start: (gallery: NhGalleryDetail, format?: 'folder' | 'cbz') => Promise<void>;
    cancel: (galleryId: number) => Promise<void>;
    remove: (galleryId: number) => Promise<LibraryState>;
    openFolder: (galleryId: number) => Promise<void>;
    listOfflinePages: (galleryId: number) => Promise<string[]>;
    getActive: () => Promise<DownloadProgress[]>;
  };
  adshield: {
    getStats: () => Promise<AdShieldStats>;
    toggle: (enabled: boolean) => Promise<AdShieldStats>;
  };
  on: {
    downloadProgress: (cb: (p: DownloadProgress) => void) => () => void;
    authChanged: (cb: (state: AuthState) => void) => () => void;
    cloudflareRequired: (cb: () => void) => () => void;
    adshieldUpdated: (cb: (stats: AdShieldStats) => void) => () => void;
    bossKey: (cb: () => void) => () => void;
  };
}
