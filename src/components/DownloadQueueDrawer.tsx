import React, { useEffect, useState } from 'react';
import { BookOpen, FolderOpen, Gauge, RefreshCw, Trash2, X, XCircle } from 'lucide-react';
import { useReader } from '@/context/ReaderContext';
import styles from './DownloadQueueDrawer.module.scss';

function formatSpeed(bps?: number): string {
  if (!bps || bps <= 0) return '';
  if (bps >= 1024 * 1024) return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`;
  return `${Math.round(bps / 1024)} KB/s`;
}

export const DownloadQueueDrawer: React.FC = () => {
  const {
    queueDrawerOpen,
    setQueueDrawerOpen,
    downloads,
    settings,
    updateSettings,
    cancelDownload,
    retryDownload,
    clearFinishedDownloads,
    openOfflineGallery,
  } = useReader();

  const [now, setNow] = useState(Date.now());
  const jobs = Object.values(downloads);
  const hasRetrying = jobs.some((j) => j.status === 'retrying');

  useEffect(() => {
    if (!queueDrawerOpen || !hasRetrying) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [queueDrawerOpen, hasRetrying]);

  if (!queueDrawerOpen) return null;

  const qCfg = settings.downloadQueue || {
    maxConcurrency: 2,
    throttleKbps: 0,
    maxRetries: 3,
    retryBaseDelaySec: 5,
  };

  const hasFinished = jobs.some(
    (j) => j.status === 'completed' || j.status === 'cancelled' || j.status === 'error'
  );

  return (
    <div className={styles.backdrop} onClick={() => setQueueDrawerOpen(false)}>
      <aside className={styles.drawer} onClick={(e) => e.stopPropagation()}>
        <header className={styles.header}>
          <div className={styles.titleRow}>
            <h3>Download Queue</h3>
            <span className={styles.countBadge}>{jobs.length}</span>
          </div>
          <div className={styles.headerActions}>
            {hasFinished && (
              <button type="button" className={styles.smallBtn} onClick={() => void clearFinishedDownloads()}>
                <Trash2 size={13} />
                Clear Done
              </button>
            )}
            <button type="button" className={styles.closeBtn} onClick={() => setQueueDrawerOpen(false)}>
              <X size={16} />
            </button>
          </div>
        </header>

        <section className={styles.controls}>
          <label className={styles.controlField}>
            <span>
              <Gauge size={13} /> Speed Limit
            </span>
            <select
              className={styles.select}
              value={qCfg.throttleKbps}
              onChange={(e) =>
                void updateSettings({
                  downloadQueue: { ...qCfg, throttleKbps: Number(e.target.value) || 0 },
                })
              }
            >
              <option value={0}>Unlimited</option>
              <option value={256}>256 KB/s</option>
              <option value={512}>512 KB/s</option>
              <option value={1024}>1 MB/s</option>
              <option value={2048}>2 MB/s</option>
              <option value={5120}>5 MB/s</option>
            </select>
          </label>

          <label className={styles.controlField}>
            <span>Concurrent</span>
            <select
              className={styles.select}
              value={qCfg.maxConcurrency}
              onChange={(e) =>
                void updateSettings({
                  downloadQueue: { ...qCfg, maxConcurrency: Math.max(1, Number(e.target.value) || 2) },
                })
              }
            >
              <option value={1}>1 gallery</option>
              <option value={2}>2 galleries</option>
              <option value={3}>3 galleries</option>
              <option value={4}>4 galleries</option>
            </select>
          </label>

          <label className={styles.controlField}>
            <span>Auto-Retries</span>
            <select
              className={styles.select}
              value={qCfg.maxRetries}
              onChange={(e) =>
                void updateSettings({
                  downloadQueue: { ...qCfg, maxRetries: Math.max(0, Number(e.target.value)) },
                })
              }
            >
              <option value={0}>Off</option>
              <option value={1}>1 retry</option>
              <option value={3}>3 retries</option>
              <option value={5}>5 retries</option>
            </select>
          </label>
        </section>

        <div className={styles.list}>
          {jobs.length === 0 ? (
            <div className={styles.empty}>
              No downloads in the queue. Download any gallery as `.cbz` or folder from its detail page.
            </div>
          ) : (
            jobs.map((job) => {
              const pct =
                job.totalPages > 0 ? Math.min(100, Math.round((job.completedPages / job.totalPages) * 100)) : 0;
              const retrySec =
                job.status === 'retrying' && job.nextRetryAt
                  ? Math.max(1, Math.ceil((job.nextRetryAt - now) / 1000))
                  : null;
              const speedLabel = formatSpeed(job.speedBps);

              return (
                <div key={job.galleryId} className={styles.jobCard}>
                  <div className={styles.jobTop}>
                    <strong className={styles.jobTitle} title={job.title}>
                      {job.title}
                    </strong>
                    <span className={`${styles.statusPill} ${styles[`status_${job.status}`] || ''}`}>
                      {job.status === 'retrying' && retrySec !== null
                        ? `retrying in ${retrySec}s (${job.retryCount}/${job.maxRetries})`
                        : job.status}
                    </span>
                  </div>

                  <div className={styles.progressTrack}>
                    <div
                      className={`${styles.progressFill} ${job.status === 'completed' ? styles.fillDone : ''} ${
                        job.status === 'error' ? styles.fillError : ''
                      }`}
                      style={{ width: `${job.status === 'completed' ? 100 : pct}%` }}
                    />
                  </div>

                  <div className={styles.jobMeta}>
                    <span>
                      #{job.galleryId} • {job.format.toUpperCase()} • {job.completedPages}/{job.totalPages}p
                      {speedLabel ? ` • ${speedLabel}` : ''}
                    </span>
                    <div className={styles.jobActions}>
                      {(job.status === 'queued' ||
                        job.status === 'downloading' ||
                        job.status === 'retrying') && (
                        <button
                          type="button"
                          className={styles.tinyBtn}
                          onClick={() => void cancelDownload(job.galleryId)}
                          title="Cancel"
                        >
                          <XCircle size={13} />
                        </button>
                      )}
                      {(job.status === 'error' || job.status === 'cancelled' || job.status === 'retrying') && (
                        <button
                          type="button"
                          className={styles.tinyBtn}
                          onClick={() => void retryDownload(job.galleryId)}
                          title="Retry Now"
                        >
                          <RefreshCw size={13} />
                        </button>
                      )}
                      {job.status === 'completed' && (
                        <>
                          <button
                            type="button"
                            className={styles.tinyBtn}
                            onClick={async () => {
                              const ok = await openOfflineGallery(job.galleryId);
                              if (ok) setQueueDrawerOpen(false);
                            }}
                            title="Read Offline"
                          >
                            <BookOpen size={13} />
                          </button>
                          <button
                            type="button"
                            className={styles.tinyBtn}
                            onClick={() => void window.nh.downloads.openFolder(job.galleryId)}
                            title="Show in Folder"
                          >
                            <FolderOpen size={13} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {job.error && <div className={styles.jobError}>{job.error}</div>}
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
