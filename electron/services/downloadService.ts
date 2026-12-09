import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { getImageMirrorUrls, getThumbMirrorUrls } from '../../shared/cdn';
import type { DownloadedGallery, DownloadProgress, NhGalleryDetail } from '../../shared/types';
import type { AuthService } from './authService';
import { listCbzImageEntries } from './cbzReader';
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

interface DownloadJob {
  gallery: NhGalleryDetail;
  format: 'folder' | 'cbz';
  progress: DownloadProgress;
  cancelled: boolean;
  retryTimer?: NodeJS.Timeout;
}

export class DownloadService {
  private auth: AuthService;
  private client: NhentaiClient;
  private store: LocalStore;
  private jobs = new Map<number, DownloadJob>();
  private pendingQueue: number[] = [];
  private runningIds = new Set<number>();
  private onProgress?: (p: DownloadProgress) => void;

  // Shared non-blocking token-bucket pacing state across active download workers
  private nextSlotAt = 0;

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
    return Array.from(this.jobs.values()).map((v) => ({ ...v.progress }));
  }

  clearFinished(): DownloadProgress[] {
    for (const [id, job] of this.jobs.entries()) {
      if (job.progress.status === 'completed' || job.progress.status === 'cancelled' || job.progress.status === 'error') {
        if (job.retryTimer) clearTimeout(job.retryTimer);
        this.jobs.delete(id);
      }
    }
    return this.getActive();
  }

  cancel(galleryId: number): void {
    const job = this.jobs.get(galleryId);
    if (!job) return;
    job.cancelled = true;
    if (job.retryTimer) {
      clearTimeout(job.retryTimer);
      job.retryTimer = undefined;
    }
    this.pendingQueue = this.pendingQueue.filter((id) => id !== galleryId);
    job.progress.status = 'cancelled';
    job.progress.speedBps = 0;
    job.progress.nextRetryAt = undefined;
    this.onProgress?.({ ...job.progress });
    this.pumpQueue();
  }

  retry(galleryId: number): void {
    const job = this.jobs.get(galleryId);
    if (!job) return;
    if (job.retryTimer) {
      clearTimeout(job.retryTimer);
      job.retryTimer = undefined;
    }
    if (this.runningIds.has(galleryId)) return;
    job.cancelled = false;
    job.progress.status = 'queued';
    job.progress.error = undefined;
    job.progress.nextRetryAt = undefined;
    job.progress.completedPages = 0;
    this.onProgress?.({ ...job.progress });
    if (!this.pendingQueue.includes(galleryId)) {
      this.pendingQueue.push(galleryId);
    }
    this.pumpQueue();
  }

  private async applyThrottle(bytesTransferred: number): Promise<void> {
    const kbps = this.store.getSettings().downloadQueue?.throttleKbps || 0;
    if (kbps <= 0 || bytesTransferred <= 0) return;
    const bps = kbps * 1024;
    const costMs = (bytesTransferred / bps) * 1000;
    const now = Date.now();
    const waitUntil = Math.max(now, this.nextSlotAt) + costMs;
    this.nextSlotAt = waitUntil;
    const delay = waitUntil - now;
    if (delay > 15) {
      await new Promise((r) => setTimeout(r, Math.min(delay, 10_000)));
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
          const buf = Buffer.from(ab);
          await this.applyThrottle(buf.length);
          return buf;
        }
        lastErr = new Error(`HTTP ${res.status} from ${url}`);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr;
  }

  async startDownload(gallery: NhGalleryDetail, requestedFormat?: 'folder' | 'cbz'): Promise<void> {
    const existing = this.jobs.get(gallery.id);
    if (
      existing &&
      (existing.progress.status === 'queued' ||
        existing.progress.status === 'downloading' ||
        existing.progress.status === 'packing' ||
        existing.progress.status === 'retrying')
    ) {
      return;
    }

    const settings = this.store.getSettings();
    const format = requestedFormat || settings.downloadFormat || 'cbz';
    const maxRetries = settings.downloadQueue?.maxRetries ?? 3;
    const title = gallery.title.pretty || gallery.title.english || `Gallery ${gallery.id}`;

    const job: DownloadJob = {
      gallery,
      format,
      cancelled: false,
      progress: {
        galleryId: gallery.id,
        title,
        totalPages: gallery.pages.length,
        completedPages: 0,
        status: 'queued',
        format,
        speedBps: 0,
        retryCount: 0,
        maxRetries,
      },
    };

    this.jobs.set(gallery.id, job);
    this.onProgress?.({ ...job.progress });
    if (!this.pendingQueue.includes(gallery.id)) {
      this.pendingQueue.push(gallery.id);
    }
    this.pumpQueue();
  }

  private pumpQueue(): void {
    const maxConc = Math.max(1, Math.min(4, this.store.getSettings().downloadQueue?.maxConcurrency || 2));
    while (this.runningIds.size < maxConc && this.pendingQueue.length > 0) {
      const nextId = this.pendingQueue.shift()!;
      const job = this.jobs.get(nextId);
      if (!job || job.cancelled) continue;
      this.runningIds.add(nextId);
      void this.executeJob(job).finally(() => {
        this.runningIds.delete(nextId);
        this.pumpQueue();
      });
    }
  }

  private async executeJob(job: DownloadJob): Promise<void> {
    const { gallery, format, progress } = job;
    const settings = this.store.getSettings();
    const baseDir = settings.downloadDir || this.store.dirs.downloadsDir;
    await fsp.mkdir(baseDir, { recursive: true });

    const safeTitle = sanitizeFileName(progress.title) || `gallery-${gallery.id}`;
    const folderName = `[${gallery.id}] ${safeTitle}`;
    const targetFolder = path.join(baseDir, folderName);

    progress.status = 'downloading';
    progress.completedPages = 0;
    progress.error = undefined;
    progress.nextRetryAt = undefined;
    this.onProgress?.({ ...progress });

    const startedAt = Date.now();
    let totalSize = 0;

    try {
      const cdn = await this.client.getCdn();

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
          if (job.cancelled) return;
          const idx = cursor++;
          const page = pages[idx];
          const ext = getExtFromPath(page.path);
          const padded = String(page.number).padStart(4, '0');
          const fileName = `${padded}.${ext}`;
          const buf = await this.fetchWithMirrors(getImageMirrorUrls(page.path, gallery.id, cdn));

          if (job.cancelled) return;

          if (format === 'folder') {
            await fsp.writeFile(path.join(targetFolder, fileName), buf);
          } else {
            results[idx] = { name: fileName, data: buf };
          }
          totalSize += buf.length;
          progress.completedPages++;
          const elapsedSec = Math.max(0.2, (Date.now() - startedAt) / 1000);
          progress.speedBps = Math.round(totalSize / elapsedSec);
          this.onProgress?.({ ...progress });
        }
      };

      await Promise.all(Array.from({ length: Math.min(concurrency, pages.length) }, () => worker()));

      if (job.cancelled) return;

      let outputPath = targetFolder;
      if (format === 'cbz') {
        progress.status = 'packing';
        progress.speedBps = 0;
        this.onProgress?.({ ...progress });
        outputPath = path.join(baseDir, `${folderName}.cbz`);
        const entries = results.filter((r): r is CbzEntry => Boolean(r));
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
        title: progress.title,
        numPages: gallery.pages.length,
        format,
        outputPath,
        coverPath: coverFile,
        downloadedAt: Date.now(),
        sizeBytes: totalSize,
      };
      this.store.upsertDownload(record);

      progress.status = 'completed';
      progress.speedBps = 0;
      progress.outputPath = outputPath;
      this.onProgress?.({ ...progress });
    } catch (err) {
      if (job.cancelled) return;
      const errMsg = err instanceof Error ? err.message : String(err);
      const qCfg = this.store.getSettings().downloadQueue;
      const maxRetries = qCfg?.maxRetries ?? 3;
      const baseDelaySec = Math.max(2, qCfg?.retryBaseDelaySec ?? 5);
      const nextAttempt = (progress.retryCount || 0) + 1;

      if (nextAttempt <= maxRetries) {
        const delayMs = baseDelaySec * Math.pow(2, nextAttempt - 1) * 1000;
        progress.retryCount = nextAttempt;
        progress.maxRetries = maxRetries;
        progress.status = 'retrying';
        progress.speedBps = 0;
        progress.error = errMsg;
        progress.nextRetryAt = Date.now() + delayMs;
        this.onProgress?.({ ...progress });

        job.retryTimer = setTimeout(() => {
          job.retryTimer = undefined;
          if (job.cancelled) return;
          progress.status = 'queued';
          progress.nextRetryAt = undefined;
          this.onProgress?.({ ...progress });
          if (!this.pendingQueue.includes(gallery.id)) {
            this.pendingQueue.push(gallery.id);
          }
          this.pumpQueue();
        }, delayMs);
      } else {
        progress.status = 'error';
        progress.speedBps = 0;
        progress.error = errMsg;
        progress.nextRetryAt = undefined;
        this.onProgress?.({ ...progress });
      }
    }
  }

  /**
   * Lists locally playable `nh-local://` URLs for BOTH extracted folders AND `.cbz` archives
   * (direct streaming without extraction).
   */
  async listOfflinePages(galleryId: number): Promise<string[]> {
    const dl = this.store.getLibrary().downloads.find((d) => d.galleryId === galleryId);
    if (!dl || !fs.existsSync(dl.outputPath)) return [];

    if (dl.format === 'cbz') {
      const entries = await listCbzImageEntries(dl.outputPath);
      const encodedArchive = encodeURIComponent(dl.outputPath);
      return entries.map((entry) => `nh-local://cbz/${encodedArchive}?entry=${encodeURIComponent(entry)}`);
    }

    const files = (await fsp.readdir(dl.outputPath))
      .filter((f) => /\.(webp|jpg|jpeg|png|gif|avif)$/i.test(f))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
    return files.map((f) => `nh-local://page/${encodeURIComponent(path.join(dl.outputPath, f))}`);
  }

  /**
   * Synthesizes a complete offline `NhGalleryDetail` object so ReaderPage can open any
   * downloaded `.cbz` archive or folder instantaneously without internet access.
   */
  async openOfflineGallery(galleryId: number): Promise<NhGalleryDetail | null> {
    const dl = this.store.getLibrary().downloads.find((d) => d.galleryId === galleryId);
    if (!dl || !fs.existsSync(dl.outputPath)) return null;

    const pageUrls = await this.listOfflinePages(galleryId);
    if (pageUrls.length === 0) return null;

    const coverUrl =
      dl.coverPath && fs.existsSync(dl.coverPath)
        ? `nh-local://page/${encodeURIComponent(dl.coverPath)}`
        : pageUrls[0];

    return {
      id: dl.galleryId,
      media_id: String(dl.galleryId),
      title: {
        english: dl.title,
        japanese: null,
        pretty: dl.title,
      },
      cover: { path: coverUrl, width: 350, height: 500 },
      thumbnail: { path: coverUrl, width: 250, height: 350 },
      scanlator: dl.format === 'cbz' ? 'Offline CBZ' : 'Offline Folder',
      upload_date: Math.floor(dl.downloadedAt / 1000),
      tags: [],
      num_pages: pageUrls.length,
      num_favorites: 0,
      pages: pageUrls.map((url, i) => ({
        number: i + 1,
        path: url,
        width: 1200,
        height: 1700,
        thumbnail: url,
        thumbnail_width: 250,
        thumbnail_height: 350,
        imageUrl: url,
        thumbUrl: url,
      })),
      coverUrl,
      thumbnailUrl: coverUrl,
    };
  }
}
