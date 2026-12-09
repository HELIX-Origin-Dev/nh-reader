import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { DEFAULT_FILTER_SETTINGS } from '../../shared/filterEngine';
import type {
  AppSettings,
  CustomCollection,
  DownloadedGallery,
  LibraryState,
  LocalFavoriteItem,
  ReadingHistoryItem,
} from '../../shared/types';

const pbkdf2Async = promisify(crypto.pbkdf2);

export interface AppDirectories {
  configDir: string;
  dataDir: string;
  downloadsDir: string;
  settingsFile: string;
  libraryFile: string;
  vaultFile: string;
}

export function getAppDirectories(): AppDirectories {
  let configDir: string;
  let dataDir: string;

  if (process.platform === 'win32') {
    const roaming = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    configDir = path.join(roaming, 'HELIX Origin', 'NH Reader');
    dataDir = path.join(local, 'HELIX Origin', 'NH Reader');
  } else if (process.platform === 'darwin') {
    const appSupport = path.join(os.homedir(), 'Library', 'Application Support', 'HELIX Origin', 'NH Reader');
    configDir = appSupport;
    dataDir = appSupport;
  } else {
    const xdgConfig = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
    const xdgData = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
    configDir = path.join(xdgConfig, 'HELIX Origin', 'NH Reader');
    dataDir = path.join(xdgData, 'HELIX Origin', 'NH Reader');
  }

  const downloadsDir = path.join(dataDir, 'Downloads');
  return {
    configDir,
    dataDir,
    downloadsDir,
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
    reader: {
      mode: 'single',
      direction: 'rtl',
      fit: 'height',
      preloadPages: 4,
      showPageNumbers: true,
      backgroundColor: 'obsidian',
    },
    filters: { ...DEFAULT_FILTER_SETTINGS },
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
      reader: { ...defS.reader, ...(loadedS.reader || {}) },
      filters: { ...defS.filters, ...(loadedS.filters || {}) },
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
      reader: patch.reader ? { ...this.settings.reader, ...patch.reader } : this.settings.reader,
      filters: patch.filters ? { ...this.settings.filters, ...patch.filters } : this.settings.filters,
    };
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
      createdAt: Date.now(),
    };
    this.library.collections.push(col);
    this.scheduleWrite(this.dirs.libraryFile, JSON.stringify(this.library, null, 2));
    return this.library;
  }

  deleteCollection(id: string): LibraryState {
    this.library.collections = this.library.collections.filter((c) => c.id !== id);
    this.scheduleWrite(this.dirs.libraryFile, JSON.stringify(this.library, null, 2));
    return this.library;
  }

  toggleCollectionItem(collectionId: string, galleryId: number): LibraryState {
    const col = this.library.collections.find((c) => c.id === collectionId);
    if (!col) return this.library;
    const idx = col.galleryIds.indexOf(galleryId);
    if (idx >= 0) col.galleryIds.splice(idx, 1);
    else col.galleryIds.unshift(galleryId);
    this.scheduleWrite(this.dirs.libraryFile, JSON.stringify(this.library, null, 2));
    return this.library;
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
