import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  net,
  protocol,
  session,
  shell,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { IPC } from '../shared/ipc';
import type { AppSettings, NhGalleryDetail, NhSortOrder, NhTagType } from '../shared/types';
import { AdShieldService } from './services/adblocker';
import { AuthService, NH_API_KEYS_URL } from './services/authService';
import { readCbzEntry } from './services/cbzReader';
import { DownloadService } from './services/downloadService';
import { PersistentCache } from './services/apiCache';
import { NhentaiClient } from './services/nhentaiClient';
import { LocalStore } from './services/store';

// Register custom scheme for safe local offline page & cover loading
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'nh-local',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
]);

let mainWindow: BrowserWindow | null = null;
let store: LocalStore;
let adShield: AdShieldService;
let auth: AuthService;
let client: NhentaiClient;
let downloader: DownloadService;
let apiCache: PersistentCache;

function sendToRenderer(channel: string, payload?: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function registerBossKey(shortcut: string): void {
  globalShortcut.unregisterAll();
  const clean = (shortcut || '').trim();
  if (!clean) return;
  try {
    globalShortcut.register(clean, () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (mainWindow.isVisible()) {
        mainWindow.hide();
      } else {
        mainWindow.show();
        mainWindow.focus();
      }
      sendToRenderer(IPC.EVT_BOSS_KEY);
    });
  } catch {
    // invalid accelerator string; ignore
  }
}

function resolveAppIcon(): string | undefined {
  const appPath = app.getAppPath();
  const unpackedBase = path.join(process.resourcesPath || '', 'app.asar.unpacked', 'build', 'icons');
  const devBase = path.join(appPath, 'build', 'icons');

  const relCandidates =
    process.platform === 'win32'
      ? ['icon.ico', 'png/256x256.png', 'icon.png']
      : process.platform === 'darwin'
        ? ['png/512x512.png', 'icon.png', 'icon.icns']
        : ['png/256x256.png', 'icon.png', 'png/512x512.png'];

  const candidates: string[] = [];
  for (const rel of relCandidates) {
    candidates.push(path.join(devBase, rel));
    candidates.push(path.join(unpackedBase, rel));
  }
  return candidates.find((p) => p && fs.existsSync(p));
}

function createMainWindow(): void {
  const isMac = process.platform === 'darwin';
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 960,
    minHeight: 640,
    show: false,
    frame: false,
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    backgroundColor: '#0c0d14',
    icon: resolveAppIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  // Show smoothly as soon as first paint is ready in-memory (fallback timer ensures window always shows)
  let shown = false;
  const reveal = () => {
    if (!shown && mainWindow && !mainWindow.isDestroyed()) {
      shown = true;
      mainWindow.show();
    }
  };
  mainWindow.once('ready-to-show', reveal);
  setTimeout(reveal, 1500);

  // Surface renderer load/runtime diagnostics in dev mode
  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error(`[NH Reader] did-fail-load (${code}): ${desc} -> ${url}`);
  });
  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    console.error(`[NH Reader] render-process-gone: ${details.reason}`);
  });
  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.webContents.on('console-message', (_e, level, message) => {
      if (level >= 2) console.error(`[Renderer] ${message}`);
    });
  }

  // Strict pop-under & external navigation kill
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && !adShield.isUrlBlocked(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    if (devUrl && url.startsWith(devUrl)) return;
    if (url.startsWith('file://')) return;
    event.preventDefault();
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  // Window controls
  ipcMain.handle(IPC.WIN_MINIMIZE, () => mainWindow?.minimize());
  ipcMain.handle(IPC.WIN_MAXIMIZE, () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.handle(IPC.WIN_CLOSE, () => mainWindow?.close());

  // Catalog & API v2
  ipcMain.handle(IPC.API_CDN, () => client.getCdn());
  ipcMain.handle(IPC.API_CACHE_STATS, async () => {
    await apiCache.init().catch(() => {});
    return apiCache.stats();
  });
  ipcMain.handle(IPC.API_POPULAR, () => client.getPopular());
  ipcMain.handle(IPC.API_LATEST, (_e, page?: number) => client.getLatest(page));
  ipcMain.handle(IPC.API_SEARCH, (_e, query: string, sort?: NhSortOrder, page?: number) =>
    client.search(query, sort, page)
  );
  ipcMain.handle(IPC.API_TAGGED, (_e, tagId: number, sort?: NhSortOrder, page?: number) =>
    client.getTagged(tagId, sort, page)
  );
  ipcMain.handle(IPC.API_GALLERY, (_e, id: number) => client.getGallery(id));
  ipcMain.handle(IPC.API_RELATED, (_e, id: number) => client.getRelated(id));
  ipcMain.handle(IPC.API_COMMENTS, (_e, id: number, page?: number) => client.getComments(id, page));
  ipcMain.handle(IPC.API_RANDOM, () => client.getRandom());
  ipcMain.handle(IPC.API_TAGS_AUTOCOMPLETE, (_e, q: string, type?: NhTagType | null, limit?: number) =>
    client.autocompleteTags(q, type, limit)
  );
  ipcMain.handle(IPC.API_TAGS_BY_TYPE, (_e, tagType: NhTagType, sort?: 'popular' | 'name', page?: number) =>
    client.getTagsByType(tagType, sort, page)
  );
  ipcMain.handle(IPC.API_TAGS_BY_IDS, (_e, ids: number[]) => client.getTagsByIds(ids));

  // Auth, Account Sync & Cloudflare
  ipcMain.handle(IPC.AUTH_STATE, () => auth.getState());
  ipcMain.handle(IPC.AUTH_LOGIN_APIKEY, async (_e, apiKey: string) => {
    const state = await auth.loginWithApiKey(apiKey, () => client.getCurrentUser());
    if (state.isAuthenticated) {
      await client.getAccountBlacklistIds();
      client.clearCache();
    }
    return auth.getState();
  });
  ipcMain.handle(IPC.AUTH_OPEN_APIKEYS_PAGE, async () => {
    await shell.openExternal(NH_API_KEYS_URL);
  });
  ipcMain.handle(IPC.AUTH_LOGOUT, async () => {
    const state = await auth.logout();
    client.clearCache();
    return state;
  });
  ipcMain.handle(IPC.AUTH_FAVORITES_LIST, (_e, page?: number, q?: string) => client.getAccountFavorites(page, q));
  ipcMain.handle(IPC.AUTH_FAVORITE_TOGGLE, (_e, galleryId: number, favorite: boolean) =>
    client.toggleAccountFavorite(galleryId, favorite)
  );
  ipcMain.handle(IPC.AUTH_BLACKLIST_SYNC, () => client.getAccountBlacklistTags());
  ipcMain.handle(IPC.AUTH_BLACKLIST_UPDATE, (_e, added: number[], removed: number[]) =>
    client.updateAccountBlacklist(added, removed)
  );
  ipcMain.handle(IPC.CF_VERIFY_WINDOW, () => auth.openCloudflareVerifyWindow(mainWindow));

  // Settings & Privacy
  ipcMain.handle(IPC.SETTINGS_GET, () => store.getSettings());
  ipcMain.handle(IPC.SETTINGS_UPDATE, (_e, patch: Partial<AppSettings>) => {
    const updated = store.updateSettings(patch);
    if (typeof patch.bossKey === 'string') {
      registerBossKey(updated.bossKey);
    }
    return updated;
  });
  ipcMain.handle(IPC.SETTINGS_PICK_DOWNLOAD_DIR, async () => {
    const res = await dialog.showOpenDialog(mainWindow || undefined!, {
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: store.getSettings().downloadDir,
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const picked = res.filePaths[0];
    store.updateSettings({ downloadDir: picked });
    return picked;
  });
  ipcMain.handle(IPC.FILTER_PROFILE_SAVE, (_e, name: string, profileId?: string) =>
    store.saveFilterProfile(name, profileId)
  );
  ipcMain.handle(IPC.FILTER_PROFILE_APPLY, (_e, profileId: string) => store.applyFilterProfile(profileId));
  ipcMain.handle(IPC.FILTER_PROFILE_RENAME, (_e, profileId: string, newName: string) =>
    store.renameFilterProfile(profileId, newName)
  );
  ipcMain.handle(IPC.FILTER_PROFILE_DELETE, (_e, profileId: string) => store.deleteFilterProfile(profileId));
  ipcMain.handle(IPC.PRIVACY_SET_PIN, (_e, pin: string) => store.setPin(pin));
  ipcMain.handle(IPC.PRIVACY_VERIFY_PIN, (_e, pin: string) => store.verifyPin(pin));
  ipcMain.handle(IPC.PRIVACY_CLEAR_PIN, () => store.clearPin());

  // Library
  ipcMain.handle(IPC.LIBRARY_GET, () => store.getLibrary());
  ipcMain.handle(IPC.LIBRARY_TOGGLE_LOCAL_FAV, (_e, item) => store.toggleLocalFavorite(item));
  ipcMain.handle(IPC.LIBRARY_RECORD_HISTORY, (_e, item) => store.recordHistory(item));
  ipcMain.handle(IPC.LIBRARY_CLEAR_HISTORY, () => store.clearHistory());
  ipcMain.handle(IPC.LIBRARY_CREATE_COLLECTION, (_e, name: string) => store.createCollection(name));
  ipcMain.handle(IPC.LIBRARY_RENAME_COLLECTION, (_e, id: string, name: string) => store.renameCollection(id, name));
  ipcMain.handle(IPC.LIBRARY_DELETE_COLLECTION, (_e, id: string) => store.deleteCollection(id));
  ipcMain.handle(IPC.LIBRARY_TOGGLE_COLLECTION_ITEM, (_e, collectionId: string, item) =>
    store.toggleCollectionItem(collectionId, item)
  );
  ipcMain.handle(IPC.LIBRARY_REORDER_COLLECTION, (_e, collectionId: string, orderedIds: number[]) =>
    store.reorderCollection(collectionId, orderedIds)
  );
  ipcMain.handle(IPC.LIBRARY_EXPORT_COLLECTIONS, async () => {
    const cols = store.getLibrary().collections;
    const res = await dialog.showSaveDialog(mainWindow || undefined!, {
      title: 'Export NH Reader Collections',
      defaultPath: 'nh-reader-collections.json',
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return { exported: false, count: 0 };
    const payload = {
      schema: 'nh-reader-collections/v1',
      exportedAt: new Date().toISOString(),
      collections: cols,
    };
    await fs.promises.writeFile(res.filePath, JSON.stringify(payload, null, 2), 'utf8');
    return { exported: true, count: cols.length, path: res.filePath };
  });
  ipcMain.handle(IPC.LIBRARY_IMPORT_COLLECTIONS, async () => {
    const res = await dialog.showOpenDialog(mainWindow || undefined!, {
      title: 'Import NH Reader Collections',
      properties: ['openFile'],
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return { imported: false, count: 0 };
    const raw = await fs.promises.readFile(res.filePaths[0], 'utf8');
    const parsed = JSON.parse(raw) as { collections?: unknown } | unknown[];
    const list = Array.isArray(parsed) ? parsed : parsed?.collections;
    const count = store.mergeImportedCollections(list);
    return { imported: true, count, library: store.getLibrary() };
  });

  // Offline Downloads & Queue
  ipcMain.handle(IPC.DOWNLOAD_START, (_e, gallery: NhGalleryDetail, format?: 'folder' | 'cbz') => {
    void downloader.startDownload(gallery, format);
  });
  ipcMain.handle(IPC.DOWNLOAD_CANCEL, (_e, galleryId: number) => downloader.cancel(galleryId));
  ipcMain.handle(IPC.DOWNLOAD_RETRY, (_e, galleryId: number) => downloader.retry(galleryId));
  ipcMain.handle(IPC.DOWNLOAD_CLEAR_FINISHED, () => downloader.clearFinished());
  ipcMain.handle(IPC.DOWNLOAD_REMOVE, async (_e, galleryId: number) => {
    const dl = store.getLibrary().downloads.find((d) => d.galleryId === galleryId);
    if (dl && dl.outputPath && fs.existsSync(dl.outputPath)) {
      try {
        await fs.promises.rm(dl.outputPath, { recursive: true, force: true });
      } catch {
        // ignore fs removal lock
      }
    }
    return store.removeDownload(galleryId);
  });
  ipcMain.handle(IPC.DOWNLOAD_OPEN_FOLDER, (_e, galleryId: number) => {
    const dl = store.getLibrary().downloads.find((d) => d.galleryId === galleryId);
    if (dl && dl.outputPath && fs.existsSync(dl.outputPath)) {
      shell.showItemInFolder(dl.outputPath);
    } else {
      void shell.openPath(store.getSettings().downloadDir);
    }
  });
  ipcMain.handle(IPC.DOWNLOAD_LIST_PAGES, (_e, galleryId: number) => downloader.listOfflinePages(galleryId));
  ipcMain.handle(IPC.DOWNLOAD_OPEN_OFFLINE, (_e, galleryId: number) => downloader.openOfflineGallery(galleryId));
  ipcMain.handle(IPC.DOWNLOAD_ACTIVE, () => downloader.getActive());

  // AdShield
  ipcMain.handle(IPC.ADSHIELD_STATS, () => adShield.getStats());
  ipcMain.handle(IPC.ADSHIELD_TOGGLE, (_e, enabled: boolean) => adShield.setEnabled(enabled));
}

app.whenReady().then(async () => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.helixorigin.nh-reader');
  }
  const appIcon = resolveAppIcon();
  if (process.platform === 'darwin' && appIcon && app.dock) {
    try {
      app.dock.setIcon(appIcon);
    } catch {
      // ignore unsupported dock icon format
    }
  }

  store = new LocalStore();
  await store.init();
  adShield = new AdShieldService((stats) => sendToRenderer(IPC.EVT_ADSHIELD_UPDATED, stats));
  auth = new AuthService(store.dirs.vaultFile, adShield, appIcon, (state) => sendToRenderer(IPC.EVT_AUTH_CHANGED, state));
  apiCache = new PersistentCache(store.dirs.cacheDir);
  void apiCache.init().catch(() => {});
  client = new NhentaiClient(auth, () => sendToRenderer(IPC.EVT_CLOUDFLARE_REQUIRED), apiCache);
  downloader = new DownloadService(auth, client, store, (p) => sendToRenderer(IPC.EVT_DOWNLOAD_PROGRESS, p));

  // Attach fast in-memory AdShield rules synchronously (EasyList fetches asynchronously in background)
  adShield.attachToSession(session.defaultSession);
  adShield.attachToSession(auth.getSession());

  // Deny-by-default hardware/browser permission guards across Windows, macOS, and Linux
  for (const sess of [session.defaultSession, auth.getSession()]) {
    sess.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    sess.setPermissionCheckHandler(() => false);
  }

  // Enforce hardened production CSP (no localhost or unsafe-eval outside dev mode)
  if (!process.env.VITE_DEV_SERVER_URL) {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      if (details.url.startsWith('file://')) {
        callback({
          responseHeaders: {
            ...details.responseHeaders,
            'Content-Security-Policy': [
              "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https://*.nhentai.net data: blob: nh-local:; connect-src 'self'; object-src 'none'; base-uri 'self';",
            ],
          },
        });
        return;
      }
      callback({ responseHeaders: details.responseHeaders });
    });
  }

  // Secure custom protocol for reading local downloaded pages, covers, and direct `.cbz` streams
  protocol.handle('nh-local', async (request) => {
    const url = new URL(request.url);
    const decoded = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
    const resolved = path.resolve(decoded);
    const allowedRoots = [path.resolve(store.dirs.dataDir), path.resolve(store.getSettings().downloadDir)];
    const isAllowed = allowedRoots.some((root) => resolved.toLowerCase().startsWith(root.toLowerCase()));
    if (!isAllowed || !fs.existsSync(resolved)) {
      return new Response('Forbidden', { status: 403 });
    }

    if (url.hostname === 'cbz') {
      const entry = url.searchParams.get('entry') || '';
      if (!resolved.toLowerCase().endsWith('.cbz') || !entry) {
        return new Response('Bad Request', { status: 400 });
      }
      try {
        const res = await readCbzEntry(resolved, entry);
        if (!res) return new Response('Not Found', { status: 404 });
        return new Response(new Uint8Array(res.data), {
          status: 200,
          headers: {
            'Content-Type': res.mimeType,
            'Cache-Control': 'private, max-age=3600',
          },
        });
      } catch {
        return new Response('CBZ Read Error', { status: 500 });
      }
    }

    return net.fetch(pathToFileURL(resolved).toString());
  });

  registerIpcHandlers();
  registerBossKey(store.getSettings().bossKey);
  createMainWindow();

  // Hydrate authenticated user profile & account blacklist in background on startup
  if (auth.getAuthorizationHeader()) {
    void (async () => {
      const user = await client.getCurrentUser();
      if (user) {
        auth.setUserProfile(user);
        await client.getAccountBlacklistIds();
      }
    })();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  void store?.flushAll();
  void apiCache?.flush().catch(() => {});
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
