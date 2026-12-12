import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { DEFAULT_FILTER_SETTINGS } from '../../shared/filterEngine';
import type {
  AppSettings,
  CollectionGalleryItem,
  CustomCollection,
  DownloadedGallery,
  FilterProfile,
  LibraryState,
  LocalFavoriteItem,
  ReadingHistoryItem,
} from '../../shared/types';

const pbkdf2Async = promisify(crypto.pbkdf2);

export interface AppDirectories {
  configDir: string;
  dataDir: string;
  downloadsDir: string;
  cacheDir: string;
  settingsFile: string;
  libraryFile: string;
  vaultFile: string;
}

export function getAppDirectories(): AppDirectories {
  let configDir: string;
  let dataDir: string;
  let cacheDir: string;

  if (process.platform === 'win32') {
    const roaming = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    configDir = path.join(roaming, 'HELIX Origin', 'NH Reader');
    dataDir = path.join(local, 'HELIX Origin', 'NH Reader');
    cacheDir = path.join(local, 'HELIX Origin', 'NH Reader', 'Cache');
  } else if (process.platform === 'darwin') {
    const appSupport = path.join(os.homedir(), 'Library', 'Application Support', 'HELIX Origin', 'NH Reader');
    configDir = appSupport;
    dataDir = appSupport;
    cacheDir = path.join(os.homedir(), 'Library', 'Caches', 'HELIX Origin', 'NH Reader', 'Cache');
  } else {
    const xdgConfig = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
    const xdgData = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
    const xdgCache = process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache');
    configDir = path.join(xdgConfig, 'HELIX Origin', 'NH Reader');
    dataDir = path.join(xdgData, 'HELIX Origin', 'NH Reader');
    cacheDir = path.join(xdgCache, 'HELIX Origin', 'NH Reader', 'Cache');
  }

  const downloadsDir = path.join(dataDir, 'Downloads');
  return {
    configDir,
    dataDir,
    downloadsDir,
    cacheDir,
    settingsFile: path.join(configDir, 'settings.json'),
    libraryFile: path.join(configDir, 'library.json'),
    vaultFile: path.join(configDir, 'auth.vault.json'),
  };
}

interface StoredSettings extends AppSettings {
  pinSalt?: string;
  pinDerived?: string;
}

function defaultSettings(dirs: AppDirectories): StoredSettings {
  return {
    locale: 'en',
    sfwBlur: false,
    bossKey: 'CommandOrControl+Shift+H',
    pinEnabled: false,
    downloadFormat: 'cbz',
    downloadDir: dirs.downloadsDir,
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
}

function defaultLibrary(): LibraryState {
  return {
    localFavorites: [],
    history: [],
    collections: [],
    downloads: [],
  };
}

async function readJsonSafeAsync<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fsp.readFile(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class LocalStore {
  readonly dirs: AppDirectories;
  private settings: StoredSettings;
  private library: LibraryState;
  private writeQueues = new Map<string, Promise<void>>();

  constructor() {
    this.dirs = getAppDirectories();
    // Instant in-memory defaults — zero sync disk blocking before first paint!
    this.settings = defaultSettings(this.dirs);
    this.library = defaultLibrary();
  }

  async init(): Promise<void> {
    await Promise.all([
      fsp.mkdir(this.dirs.configDir, { recursive: true }),
      fsp.mkdir(this.dirs.dataDir, { recursive: true }),
      fsp.mkdir(this.dirs.downloadsDir, { recursive: true }),
    ]);

    const defS = defaultSettings(this.dirs);
    const [loadedS, loadedL] = await Promise.all([
      readJsonSafeAsync<Partial<StoredSettings>>(this.dirs.settingsFile, {}),
      readJsonSafeAsync<Partial<LibraryState>>(this.dirs.libraryFile, {}),
    ]);

    this.settings = {
      ...defS,
      ...loadedS,
      downloadQueue: { ...defS.downloadQueue, ...(loadedS.downloadQueue || {}) },
      reader: { ...defS.reader, ...(loadedS.reader || {}) },
      filters: { ...defS.filters, ...(loadedS.filters || {}) },
      filterProfiles: Array.isArray(loadedS.filterProfiles) ? loadedS.filterProfiles : [],
      activeFilterProfileId: typeof loadedS.activeFilterProfileId === 'string' ? loadedS.activeFilterProfileId : null,
    };

    this.library = {
      localFavorites: Array.isArray(loadedL.localFavorites) ? loadedL.localFavorites : [],
      history: Array.isArray(loadedL.history) ? loadedL.history : [],
      collections: Array.isArray(loadedL.collections) ? loadedL.collections : [],
      downloads: Array.isArray(loadedL.downloads) ? loadedL.downloads : [],
    };
  }

  /** Serialized non-blocking background atomic file writer */
  private scheduleWrite(filePath: string, snapshot: string): void {
    const prev = this.writeQueues.get(filePath) || Promise.resolve();
    const next = prev
      .catch(() => undefined)
      .then(async () => {
        const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
        await fsp.writeFile(tmp, snapshot, 'utf8');
        await fsp.rename(tmp, filePath);
      })
      .catch(() => {
        // non-fatal background flush error
      });
    this.writeQueues.set(filePath, next);
  }

  getSettings(): AppSettings {
    const { pinSalt: _s, pinDerived: _d, ...pub } = this.settings;
    return pub;
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.settings = {
      ...this.settings,
      ...patch,
      downloadQueue: patch.downloadQueue
        ? { ...this.settings.downloadQueue, ...patch.downloadQueue }
        : this.settings.downloadQueue,
      reader: patch.reader ? { ...this.settings.reader, ...patch.reader } : this.settings.reader,
      filters: patch.filters ? { ...this.settings.filters, ...patch.filters } : this.settings.filters,
    };
    this.scheduleWrite(this.dirs.settingsFile, JSON.stringify(this.settings, null, 2));
    return this.getSettings();
  }

  saveFilterProfile(name: string, profileId?: string): AppSettings {
    const trimmed = name.trim();
    if (!trimmed) return this.getSettings();
    const snapshot = JSON.parse(JSON.stringify(this.settings.filters));
    if (profileId) {
      const existing = this.settings.filterProfiles.find((p) => p.id === profileId);
      if (existing) {
        existing.name = trimmed;
        existing.filters = snapshot;
        existing.updatedAt = Date.now();
        this.settings.activeFilterProfileId = existing.id;
        this.scheduleWrite(this.dirs.settingsFile, JSON.stringify(this.settings, null, 2));
        return this.getSettings();
      }
    }
    const created: FilterProfile = {
      id: crypto.randomUUID(),
      name: trimmed,
      filters: snapshot,
      updatedAt: Date.now(),
    };
    this.settings.filterProfiles.push(created);
    this.settings.activeFilterProfileId = created.id;
    this.scheduleWrite(this.dirs.settingsFile, JSON.stringify(this.settings, null, 2));
    return this.getSettings();
  }

  applyFilterProfile(profileId: string): AppSettings {
    const profile = this.settings.filterProfiles.find((p) => p.id === profileId);
    if (!profile) return this.getSettings();
    this.settings.filters = JSON.parse(JSON.stringify(profile.filters));
    this.settings.activeFilterProfileId = profile.id;
    this.scheduleWrite(this.dirs.settingsFile, JSON.stringify(this.settings, null, 2));
    return this.getSettings();
  }

  renameFilterProfile(profileId: string, newName: string): AppSettings {
    const trimmed = newName.trim();
    const profile = this.settings.filterProfiles.find((p) => p.id === profileId);
    if (!profile || !trimmed) return this.getSettings();
    profile.name = trimmed;
    profile.updatedAt = Date.now();
    this.scheduleWrite(this.dirs.settingsFile, JSON.stringify(this.settings, null, 2));
    return this.getSettings();
  }

  deleteFilterProfile(profileId: string): AppSettings {
    this.settings.filterProfiles = this.settings.filterProfiles.filter((p) => p.id !== profileId);
    if (this.settings.activeFilterProfileId === profileId) {
      this.settings.activeFilterProfileId = null;
    }
    this.scheduleWrite(this.dirs.settingsFile, JSON.stringify(this.settings, null, 2));
    return this.getSettings();
  }

  async setPin(pin: string): Promise<boolean> {
    const clean = pin.trim();
    if (clean.length < 4) return false;
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = (await pbkdf2Async(clean, salt, 120_000, 32, 'sha256')).toString('hex');
    this.settings.pinSalt = salt;
    this.settings.pinDerived = derived;
    this.settings.pinEnabled = true;
    this.scheduleWrite(this.dirs.settingsFile, JSON.stringify(this.settings, null, 2));
    return true;
  }

  async verifyPin(pin: string): Promise<boolean> {
    if (!this.settings.pinEnabled || !this.settings.pinSalt || !this.settings.pinDerived) return true;
    const attempt = await pbkdf2Async(pin.trim(), this.settings.pinSalt, 120_000, 32, 'sha256');
    const expected = Buffer.from(this.settings.pinDerived, 'hex');
    if (attempt.length !== expected.length) return false;
    return crypto.timingSafeEqual(attempt, expected);
  }

  clearPin(): boolean {
    this.settings.pinEnabled = false;
    delete this.settings.pinSalt;
    delete this.settings.pinDerived;
    this.scheduleWrite(this.dirs.settingsFile, JSON.stringify(this.settings, null, 2));
    return true;
  }

  getLibrary(): LibraryState {
    return this.library;
  }

  toggleLocalFavorite(item: Omit<LocalFavoriteItem, 'addedAt'>): LibraryState {
    const idx = this.library.localFavorites.findIndex((f) => f.galleryId === item.galleryId);
    if (idx >= 0) {
      this.library.localFavorites.splice(idx, 1);
    } else {
      this.library.localFavorites.unshift({ ...item, addedAt: Date.now() });
    }
    this.scheduleWrite(this.dirs.libraryFile, JSON.stringify(this.library, null, 2));
    return this.library;
  }

  recordHistory(item: Omit<ReadingHistoryItem, 'lastReadAt'>): LibraryState {
    const filtered = this.library.history.filter((h) => h.galleryId !== item.galleryId);
    filtered.unshift({ ...item, lastReadAt: Date.now() });
    this.library.history = filtered.slice(0, 250);
    this.scheduleWrite(this.dirs.libraryFile, JSON.stringify(this.library, null, 2));
    return this.library;
  }

  clearHistory(): LibraryState {
    this.library.history = [];
    this.scheduleWrite(this.dirs.libraryFile, JSON.stringify(this.library, null, 2));
    return this.library;
  }

  createCollection(name: string): LibraryState {
    const trimmed = name.trim();
    if (!trimmed) return this.library;
    const col: CustomCollection = {
      id: crypto.randomUUID(),
      name: trimmed,
      galleryIds: [],
      items: [],
      createdAt: Date.now(),
    };
    this.library.collections.push(col);
    this.scheduleWrite(this.dirs.libraryFile, JSON.stringify(this.library, null, 2));
    return this.library;
  }

  renameCollection(id: string, name: string): LibraryState {
    const trimmed = name.trim();
    const col = this.library.collections.find((c) => c.id === id);
    if (!col || !trimmed) return this.library;
    col.name = trimmed;
    this.scheduleWrite(this.dirs.libraryFile, JSON.stringify(this.library, null, 2));
    return this.library;
  }

  deleteCollection(id: string): LibraryState {
    this.library.collections = this.library.collections.filter((c) => c.id !== id);
    this.scheduleWrite(this.dirs.libraryFile, JSON.stringify(this.library, null, 2));
    return this.library;
  }

  toggleCollectionItem(
    collectionId: string,
    item: { galleryId: number; title?: string; thumbnailUrl?: string; numPages?: number }
  ): LibraryState {
    const col = this.library.collections.find((c) => c.id === collectionId);
    if (!col) return this.library;
    if (!Array.isArray(col.items)) col.items = [];
    const idx = col.galleryIds.indexOf(item.galleryId);
    if (idx >= 0) {
      col.galleryIds.splice(idx, 1);
      col.items = col.items.filter((x) => x.galleryId !== item.galleryId);
    } else {
      col.galleryIds.unshift(item.galleryId);
      const entry: CollectionGalleryItem = {
        galleryId: item.galleryId,
        title: item.title || `#${item.galleryId}`,
        thumbnailUrl: item.thumbnailUrl || '',
        numPages: item.numPages || 0,
        addedAt: Date.now(),
      };
      col.items = [entry, ...col.items.filter((x) => x.galleryId !== item.galleryId)];
    }
    this.scheduleWrite(this.dirs.libraryFile, JSON.stringify(this.library, null, 2));
    return this.library;
  }

  reorderCollection(collectionId: string, orderedGalleryIds: number[]): LibraryState {
    const col = this.library.collections.find((c) => c.id === collectionId);
    if (!col) return this.library;
    const allowed = new Set(col.galleryIds);
    const cleaned = orderedGalleryIds.filter((id) => allowed.has(id));
    for (const id of col.galleryIds) {
      if (!cleaned.includes(id)) cleaned.push(id);
    }
    col.galleryIds = cleaned;
    if (Array.isArray(col.items)) {
      const byId = new Map(col.items.map((x) => [x.galleryId, x]));
      col.items = cleaned.map((id) => byId.get(id)).filter((x): x is CollectionGalleryItem => Boolean(x));
    }
    this.scheduleWrite(this.dirs.libraryFile, JSON.stringify(this.library, null, 2));
    return this.library;
  }

  mergeImportedCollections(incoming: unknown): number {
    if (!Array.isArray(incoming)) return 0;
    let addedCount = 0;
    for (const raw of incoming) {
      if (!raw || typeof raw !== 'object') continue;
      const rec = raw as Partial<CustomCollection>;
      const name = typeof rec.name === 'string' ? rec.name.trim() : '';
      if (!name) continue;
      const galleryIds = Array.isArray(rec.galleryIds)
        ? Array.from(new Set(rec.galleryIds.filter((n): n is number => typeof n === 'number' && n > 0)))
        : [];
      const items: CollectionGalleryItem[] = Array.isArray(rec.items)
        ? rec.items
            .filter((x): x is CollectionGalleryItem => Boolean(x && typeof x.galleryId === 'number' && x.galleryId > 0))
            .map((x) => ({
              galleryId: x.galleryId,
              title: typeof x.title === 'string' ? x.title : `#${x.galleryId}`,
              thumbnailUrl: typeof x.thumbnailUrl === 'string' ? x.thumbnailUrl : '',
              numPages: typeof x.numPages === 'number' ? x.numPages : 0,
              addedAt: typeof x.addedAt === 'number' ? x.addedAt : Date.now(),
            }))
        : [];

      const existing = this.library.collections.find((c) => c.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        const mergedIds = Array.from(new Set([...existing.galleryIds, ...galleryIds]));
        existing.galleryIds = mergedIds;
        const itemMap = new Map((existing.items || []).map((x) => [x.galleryId, x]));
        for (const it of items) {
          if (!itemMap.has(it.galleryId)) itemMap.set(it.galleryId, it);
        }
        existing.items = mergedIds.map((id) => itemMap.get(id)).filter((x): x is CollectionGalleryItem => Boolean(x));
      } else {
        this.library.collections.push({
          id: crypto.randomUUID(),
          name,
          galleryIds,
          items,
          createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : Date.now(),
        });
        addedCount++;
      }
    }
    this.scheduleWrite(this.dirs.libraryFile, JSON.stringify(this.library, null, 2));
    return addedCount;
  }

  upsertDownload(record: DownloadedGallery): LibraryState {
    const others = this.library.downloads.filter((d) => d.galleryId !== record.galleryId);
    others.unshift(record);
    this.library.downloads = others;
    this.scheduleWrite(this.dirs.libraryFile, JSON.stringify(this.library, null, 2));
    return this.library;
  }

  removeDownload(galleryId: number): LibraryState {
    this.library.downloads = this.library.downloads.filter((d) => d.galleryId !== galleryId);
    this.scheduleWrite(this.dirs.libraryFile, JSON.stringify(this.library, null, 2));
    return this.library;
  }

  async flushAll(): Promise<void> {
    await Promise.all(this.writeQueues.values());
  }

  /** Sync existence check helper only used by protocol guard */
  fileExists(p: string): boolean {
    return fs.existsSync(p);
  }
}
