export type NhSortOrder = 'date' | 'popular' | 'popular-today' | 'popular-week' | 'popular-month';

export type NhTagType =
  | 'tag'
  | 'artist'
  | 'character'
  | 'parody'
  | 'group'
  | 'language'
  | 'category';

export interface NhTag {
  id: number;
  type: NhTagType | string;
  name: string;
  slug: string;
  url?: string;
  count?: number;
  description?: string;
}

export interface NhTagRef {
  id: number;
  type: string;
  name: string;
  slug?: string;
}

export interface NhGallerySummary {
  id: number;
  media_id: string;
  english_title: string;
  japanese_title: string | null;
  thumbnail: string;
  thumbnail_width: number;
  thumbnail_height: number;
  num_pages: number;
  num_favorites: number;
  tag_ids: number[];
  blacklisted?: boolean;
  /** Enriched client-side resolved cover URL */
  thumbnailUrl?: string;
}

export interface NhGalleryPage {
  number: number;
  path: string;
  width: number;
  height: number;
  thumbnail: string;
  thumbnail_width: number;
  thumbnail_height: number;
  imageUrl?: string;
  thumbUrl?: string;
}

export interface NhGalleryDetail {
  id: number;
  media_id: string;
  title: {
    english: string;
    japanese: string | null;
    pretty: string;
  };
  cover: {
    path: string;
    width: number;
    height: number;
  };
  thumbnail: {
    path: string;
    width: number;
    height: number;
  };
  scanlator: string;
  upload_date: number;
  tags: NhTag[];
  num_pages: number;
  num_favorites: number;
  pages: NhGalleryPage[];
  is_favorited?: boolean;
  coverUrl?: string;
  thumbnailUrl?: string;
}

export interface NhGalleryListResponse {
  result: NhGallerySummary[];
  num_pages: number;
  per_page: number;
  total_hidden?: number;
}

export interface NhComment {
  id: number;
  gallery_id: number;
  poster: {
    id: number;
    username: string;
    slug: string;
    avatar_url?: string;
  };
  post_date: number;
  body: string;
}

export interface NhCdnConfig {
  image_servers: string[];
  thumb_servers: string[];
}

export interface NhUserProfile {
  id: number;
  username: string;
  slug: string;
  avatar_url?: string;
  date_joined?: number;
  about?: string;
}

export interface AuthState {
  isAuthenticated: boolean;
  method: 'none' | 'apikey';
  user: NhUserProfile | null;
  accountBlacklistIds: number[];
  cloudflareRequired: boolean;
}

export type LanguageFilter = 'all' | 'english' | 'japanese' | 'chinese';

export interface FilterSettings {
  /** Completely hide galleries flagged blacklisted or matching excluded tags (instead of greying out) */
  hardHideBlacklisted: boolean;
  syncWithAccountBlacklist: boolean;
  excludedTags: NhTagRef[];
  requiredLanguage: LanguageFilter;
  excludedLanguages: Array<'english' | 'japanese' | 'chinese'>;
  minPages: number;
  maxPages: number;
  mutedKeywords: string[];
}

export type ReaderMode = 'single' | 'double' | 'webtoon';
export type ReadingDirection = 'rtl' | 'ltr';
export type ReaderFit = 'width' | 'height' | 'original';

export interface ReaderSettings {
  mode: ReaderMode;
  direction: ReadingDirection;
  fit: ReaderFit;
  preloadPages: number;
  showPageNumbers: boolean;
  backgroundColor: 'obsidian' | 'black' | 'slate';
}

export type SupportedLocale =
  | 'en'
  | 'ja'
  | 'zh-CN'
  | 'zh-TW'
  | 'uk'
  | 'ar'
  | 'he'
  | 'tr'
  | 'cs'
  | 'el'
  | 'ro'
  | 'km';

export interface FilterProfile {
  id: string;
  name: string;
  filters: FilterSettings;
  updatedAt: number;
}

export interface DownloadQueueSettings {
  maxConcurrency: number;
  /** 0 = unlimited; otherwise max download speed in KB/s */
  throttleKbps: number;
  maxRetries: number;
  retryBaseDelaySec: number;
}

export interface AppSettings {
  locale: SupportedLocale;
  sfwBlur: boolean;
  bossKey: string;
  pinEnabled: boolean;
  downloadFormat: 'folder' | 'cbz';
  downloadDir: string;
  downloadQueue: DownloadQueueSettings;
  reader: ReaderSettings;
  filters: FilterSettings;
  filterProfiles: FilterProfile[];
  activeFilterProfileId: string | null;
}

export interface ReadingHistoryItem {
  galleryId: number;
  title: string;
  thumbnailUrl: string;
  numPages: number;
  lastPage: number;
  lastReadAt: number;
}

export interface LocalFavoriteItem {
  galleryId: number;
  title: string;
  thumbnailUrl: string;
  numPages: number;
  addedAt: number;
}

export interface CollectionGalleryItem {
  galleryId: number;
  title: string;
  thumbnailUrl: string;
  numPages: number;
  addedAt: number;
}

export interface CustomCollection {
  id: string;
  name: string;
  galleryIds: number[];
  items?: CollectionGalleryItem[];
  createdAt: number;
}

export interface DownloadedGallery {
  galleryId: number;
  title: string;
  numPages: number;
  format: 'folder' | 'cbz';
  outputPath: string;
  coverPath: string;
  downloadedAt: number;
  sizeBytes: number;
}

export interface DownloadProgress {
  galleryId: number;
  title: string;
  totalPages: number;
  completedPages: number;
  status: 'queued' | 'downloading' | 'retrying' | 'packing' | 'completed' | 'error' | 'cancelled';
  format: 'folder' | 'cbz';
  speedBps?: number;
  retryCount?: number;
  maxRetries?: number;
  nextRetryAt?: number;
  outputPath?: string;
  error?: string;
}

export interface LibraryState {
  localFavorites: LocalFavoriteItem[];
  history: ReadingHistoryItem[];
  collections: CustomCollection[];
  downloads: DownloadedGallery[];
}

export interface CacheStats {
  entries: number;
  bytes: number;
}

export interface AdShieldStats {
  enabled: boolean;
  blockedCount: number;
  recentBlockedDomains: string[];
}
