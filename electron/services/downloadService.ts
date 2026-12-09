import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { getImageMirrorUrls, getThumbMirrorUrls } from '../../shared/cdn';
import type { DownloadedGallery, DownloadProgress, NhGalleryDetail } from '../../shared/types';
import type { AuthService } from './authService';
import type { CbzEntry } from './cbzWriter';
import type { NhentaiClient } from './nhentaiClient';
import type { LocalStore } from './store';

function sanitizeFileName(input: string): string {
  return input
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
}

function getExtFromPath(relPath: string): string {
  const clean = relPath.split('?')[0];
  const m = clean.match(/\.(webp|jpg|jpeg|png|gif)$/i);
  return m ? m[1].toLowerCase() : 'webp';
}

function packCbzInWorker(outputPath: string, entries: CbzEntry[]): Promise<number> {
  return new Promise((resolve, reject) => {
    const workerPath = path.join(__dirname, '..', 'workers', 'cbzWorker.js');
    const worker = new Worker(workerPath, {
      workerData: {
        outputPath,
        entries: entries.map((e) => ({ name: e.name, data: e.data })),
      },
    });
    worker.on('message', (msg: { ok: boolean; bytes?: number; error?: string }) => {
      if (msg.ok) resolve(msg.bytes || 0);
      else reject(new Error(msg.error || 'CBZ worker packing failed'));
    });
    worker.on('error', reject);
    worker.on('exit', (code) => {
      if (code !== 0) reject(new Error(`CBZ worker exited with code ${code}`));
    });
  });
}

export class DownloadService {
  private auth: AuthService;
  private client: NhentaiClient;
  private store: LocalStore;
  private active = new Map<number, { progress: DownloadProgress; cancelled: boolean }>();
  private onProgress?: (p: DownloadProgress) => void;

  constructor(
    auth: AuthService,
    client: NhentaiClient,
    store: LocalStore,
    onProgress?: (p: DownloadProgress) => void
  ) {
    this.auth = auth;
    this.client = client;
    this.store = store;
    this.onProgress = onProgress;
  }

  getActive(): DownloadProgress[] {
    return Array.from(this.active.values()).map((v) => v.progress);
  }

  cancel(galleryId: number): void {
    const entry = this.active.get(galleryId);
    if (entry) {
      entry.cancelled = true;
      entry.progress.status = 'cancelled';
      this.onProgress?.({ ...entry.progress });
    }
  }

  private async fetchWithMirrors(urls: string[]): Promise<Buffer> {
    const sess = this.auth.getSession();
    let lastErr: unknown = new Error('No mirror URLs provided');
    for (const url of urls) {
      try {
        const res = await sess.fetch(url, {
          headers: { Referer: 'https://nhentai.net/' },
        });
        if (res.ok) {
          const ab = await res.arrayBuffer();
          return Buffer.from(ab);
        }
        lastErr = new Error(`HTTP ${res.status} from ${url}`);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr;
  }

  async startDownload(gallery: NhGalleryDetail, requestedFormat?: 'folder' | 'cbz'): Promise<void> {
    if (this.active.has(gallery.id)) return;

    const settings = this.store.getSettings();
    const format = requestedFormat || settings.downloadFormat || 'cbz';
    const baseDir = settings.downloadDir || this.store.dirs.downloadsDir;
    await fsp.mkdir(baseDir, { recursive: true });

    const title = gallery.title.pretty || gallery.title.english || `Gallery ${gallery.id}`;
    const safeTitle = sanitizeFileName(title) || `gallery-${gallery.id}`;
    const folderName = `[${gallery.id}] ${safeTitle}`;
    const targetFolder = path.join(baseDir, folderName);

    const progress: DownloadProgress = {
      galleryId: gallery.id,
      title,
      totalPages: gallery.pages.length,
      completedPages: 0,
      status: 'downloading',
      format,
    };

    const state = { progress, cancelled: false };
    this.active.set(gallery.id, state);
    this.onProgress?.({ ...progress });

    try {
      const cdn = await this.client.getCdn();
      let totalSize = 0;

      if (format === 'folder') {
        await fsp.mkdir(targetFolder, { recursive: true });
      }

      const coversDir = path.join(this.store.dirs.dataDir, 'Covers');
      await fsp.mkdir(coversDir, { recursive: true });
      const coverExt = getExtFromPath(gallery.thumbnail.path);
      const coverFile = path.join(coversDir, `${gallery.id}.${coverExt}`);
      try {
        const coverBuf = await this.fetchWithMirrors(getThumbMirrorUrls(gallery.thumbnail.path, gallery.id, cdn));
        await fsp.writeFile(coverFile, coverBuf);
      } catch {
        // non-fatal cover download failure
      }

      const concurrency = 3;
      const pages = [...gallery.pages];
      const results = new Array<CbzEntry>(pages.length);
      let cursor = 0;

      const worker = async () => {
        while (cursor < pages.length) {
          if (state.cancelled) return;
          const idx = cursor++;
          const page = pages[idx];
          const ext = getExtFromPath(page.path);
          const padded = String(page.number).padStart(4, '0');
          const fileName = `${padded}.${ext}`;
          const buf = await this.fetchWithMirrors(getImageMirrorUrls(page.path, gallery.id, cdn));

          if (state.cancelled) return;

          if (format === 'folder') {
            await fsp.writeFile(path.join(targetFolder, fileName), buf);
          } else {
            results[idx] = { name: fileName, data: buf };
          }
          totalSize += buf.length;
          progress.completedPages++;
          this.onProgress?.({ ...progress });
        }
      };

      await Promise.all(Array.from({ length: Math.min(concurrency, pages.length) }, () => worker()));

      if (state.cancelled) {
        this.active.delete(gallery.id);
        return;
      }

      let outputPath = targetFolder;
      if (format === 'cbz') {
        progress.status = 'packing';
        this.onProgress?.({ ...progress });
        outputPath = path.join(baseDir, `${folderName}.cbz`);
        const entries = results.filter((r): r is CbzEntry => Boolean(r));
        // Offload CRC32 + archive write to dedicated background Worker thread (never blocks UI/main loop)
        totalSize = await packCbzInWorker(outputPath, entries);
      } else {
        await fsp.writeFile(
          path.join(targetFolder, 'metadata.json'),
          JSON.stringify(
            {
              id: gallery.id,
              title: gallery.title,
              num_pages: gallery.num_pages,
              tags: gallery.tags,
              downloadedAt: new Date().toISOString(),
            },
            null,
            2
          ),
          'utf8'
        );
      }

      const record: DownloadedGallery = {
        galleryId: gallery.id,
        title,
        numPages: gallery.pages.length,
        format,
        outputPath,
        coverPath: coverFile,
        downloadedAt: Date.now(),
        sizeBytes: totalSize,
      };
      this.store.upsertDownload(record);

      progress.status = 'completed';
      progress.outputPath = outputPath;
      this.onProgress?.({ ...progress });
    } catch (err) {
      progress.status = 'error';
      progress.error = err instanceof Error ? err.message : String(err);
      this.onProgress?.({ ...progress });
    } finally {
      setTimeout(() => {
        this.active.delete(gallery.id);
      }, 4000);
    }
  }

  async listOfflineFolderPages(galleryId: number): Promise<string[]> {
    const dl = this.store.getLibrary().downloads.find((d) => d.galleryId === galleryId);
    if (!dl || dl.format !== 'folder' || !fs.existsSync(dl.outputPath)) return [];
    const files = (await fsp.readdir(dl.outputPath))
      .filter((f) => /\.(webp|jpg|jpeg|png|gif)$/i.test(f))
      .sort();
    return files.map((f) => `nh-local://page/${encodeURIComponent(path.join(dl.outputPath, f))}`);
  }
}
