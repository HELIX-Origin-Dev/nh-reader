import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Columns2, Maximize, Rows3, Square } from 'lucide-react';
import { resolveImageUrl } from '@shared/cdn';
import type { NhGalleryDetail, ReaderFit, ReaderMode } from '@shared/types';
import { MirrorImage } from '@/components/MirrorImage';
import { useReader } from '@/context/ReaderContext';
import styles from './ReaderPage.module.scss';

interface ReaderPageProps {
  gallery: NhGalleryDetail;
  startPage?: number;
}

export const ReaderPage: React.FC<ReaderPageProps> = ({ gallery, startPage = 1 }) => {
  const { goBack, settings, updateSettings, recordReadPage, cdn, t } = useReader();
  const total = gallery.pages.length;
  const [pageIndex, setPageIndex] = useState(Math.max(0, Math.min(total - 1, startPage - 1)));
  const readerCfg = settings.reader;
  const step = readerCfg.mode === 'double' ? 2 : 1;

  const goPrev = useCallback(() => {
    setPageIndex((i) => Math.max(0, i - step));
  }, [step]);

  const goNext = useCallback(() => {
    setPageIndex((i) => Math.min(total - 1, i + step));
  }, [step, total]);

  // Persist reading progress automatically
  useEffect(() => {
    const title = gallery.title.pretty || gallery.title.english || `#${gallery.id}`;
    void recordReadPage({
      galleryId: gallery.id,
      title,
      thumbnailUrl: gallery.thumbnail.path,
      numPages: total,
      lastPage: pageIndex + 1,
    });
  }, [gallery.id, gallery.thumbnail.path, gallery.title.english, gallery.title.pretty, pageIndex, recordReadPage, total]);

  // Smart lookahead image preloader (handles both online CDN mirrors and offline nh-local:// CBZ/folder streams)
  useEffect(() => {
    const count = Math.max(1, Math.min(8, readerCfg.preloadPages || 4));
    for (let offset = 1; offset <= count; offset++) {
      const target = gallery.pages[pageIndex + offset];
      if (!target) break;
      const img = new Image();
      const isDirect = /^https?:\/\/|^nh-local:|^data:/i.test(target.path);
      img.src = isDirect ? target.path : resolveImageUrl(target.path, gallery.id, cdn, 0);
    }
  }, [cdn, gallery.id, gallery.pages, pageIndex, readerCfg.preloadPages]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        goBack();
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
        if (readerCfg.direction === 'rtl') goPrev();
        else goNext();
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
        if (readerCfg.direction === 'rtl') goNext();
        else goPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        goNext();
      } else if (e.key === '1') {
        void updateSettings({ reader: { ...readerCfg, mode: 'single' } });
      } else if (e.key === '2') {
        void updateSettings({ reader: { ...readerCfg, mode: 'double' } });
      } else if (e.key === '3') {
        void updateSettings({ reader: { ...readerCfg, mode: 'webtoon' } });
      } else if (e.key.toLowerCase() === 'f') {
        if (!document.fullscreenElement) void document.documentElement.requestFullscreen();
        else void document.exitFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goBack, goNext, goPrev, readerCfg, updateSettings]);

  const setMode = (mode: ReaderMode) => void updateSettings({ reader: { ...readerCfg, mode } });
  const setFit = (fit: ReaderFit) => void updateSettings({ reader: { ...readerCfg, fit } });
  const toggleDir = () =>
    void updateSettings({ reader: { ...readerCfg, direction: readerCfg.direction === 'rtl' ? 'ltr' : 'rtl' } });

  const fitClass =
    readerCfg.fit === 'width' ? styles.fitWidth : readerCfg.fit === 'original' ? styles.fitOriginal : styles.fitHeight;
  const bgClass =
    readerCfg.backgroundColor === 'black'
      ? styles.bgBlack
      : readerCfg.backgroundColor === 'slate'
        ? styles.bgSlate
        : '';

  const currentPage = gallery.pages[pageIndex];
  const secondPage = readerCfg.mode === 'double' ? gallery.pages[pageIndex + 1] : undefined;

  return (
    <div className={`${styles.readerRoot} ${bgClass}`}>
      <header className={styles.hudTop}>
        <div className={styles.hudGroup}>
          <button type="button" className={styles.hudBtn} onClick={goBack}>
            <ArrowLeft size={14} />
            {t('reader.exit')}
          </button>
          <span className={styles.hudTitle} title={gallery.title.english}>
            {gallery.title.pretty || gallery.title.english}
          </span>
        </div>

        <div className={styles.hudGroup}>
          <button
            type="button"
            className={`${styles.hudBtn} ${readerCfg.mode === 'single' ? styles.hudBtnActive : ''}`}
            onClick={() => setMode('single')}
          >
            <Square size={12} />
            {t('reader.mode.single')}
          </button>
          <button
            type="button"
            className={`${styles.hudBtn} ${readerCfg.mode === 'double' ? styles.hudBtnActive : ''}`}
            onClick={() => setMode('double')}
          >
            <Columns2 size={13} />
            {t('reader.mode.double')}
          </button>
          <button
            type="button"
            className={`${styles.hudBtn} ${readerCfg.mode === 'webtoon' ? styles.hudBtnActive : ''}`}
            onClick={() => setMode('webtoon')}
          >
            <Rows3 size={13} />
            {t('reader.mode.webtoon')}
          </button>
          <button type="button" className={styles.hudBtn} onClick={toggleDir}>
            {readerCfg.direction === 'rtl' ? t('reader.dir.rtl') : t('reader.dir.ltr')}
          </button>
          <select
            className={styles.hudBtn}
            value={readerCfg.fit}
            onChange={(e) => setFit(e.target.value as ReaderFit)}
          >
            <option value="height">{t('reader.fit.height')}</option>
            <option value="width">{t('reader.fit.width')}</option>
            <option value="original">{t('reader.fit.original')}</option>
          </select>
          <button
            type="button"
            className={styles.hudBtn}
            onClick={() => {
              if (!document.fullscreenElement) void document.documentElement.requestFullscreen();
              else void document.exitFullscreen();
            }}
          >
            <Maximize size={13} />
          </button>
        </div>
      </header>

      <div className={`${styles.stage} ${readerCfg.mode === 'webtoon' ? styles.stageWebtoon : ''}`}>
        {readerCfg.mode === 'webtoon' ? (
          <div className={styles.webtoonStrip}>
            {gallery.pages.map((p) => (
              <MirrorImage
                key={p.number}
                relPath={p.path}
                galleryId={gallery.id}
                kind="image"
                alt={`Page ${p.number}`}
                className={styles.webtoonImg}
                loading="lazy"
              />
            ))}
          </div>
        ) : readerCfg.mode === 'double' && currentPage ? (
          <div
            className={`${styles.spreadRow} ${readerCfg.direction === 'rtl' ? styles.spreadRtl : ''}`}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const clickedRight = e.clientX - rect.left > rect.width / 2;
              if (readerCfg.direction === 'rtl') {
                if (clickedRight) goPrev();
                else goNext();
              } else {
                if (clickedRight) goNext();
                else goPrev();
              }
            }}
          >
            <MirrorImage
              relPath={currentPage.path}
              galleryId={gallery.id}
              kind="image"
              alt={`Page ${currentPage.number}`}
              className={styles.spreadImg}
              loading="eager"
            />
            {secondPage && (
              <MirrorImage
                relPath={secondPage.path}
                galleryId={gallery.id}
                kind="image"
                alt={`Page ${secondPage.number}`}
                className={styles.spreadImg}
                loading="eager"
              />
            )}
          </div>
        ) : currentPage ? (
          <div
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const clickedRight = e.clientX - rect.left > rect.width / 2;
              if (readerCfg.direction === 'rtl') {
                if (clickedRight) goPrev();
                else goNext();
              } else {
                if (clickedRight) goNext();
                else goPrev();
              }
            }}
          >
            <MirrorImage
              relPath={currentPage.path}
              galleryId={gallery.id}
              kind="image"
              alt={`Page ${currentPage.number}`}
              className={`${styles.singleImg} ${fitClass}`}
              loading="eager"
            />
          </div>
        ) : null}
      </div>

      {readerCfg.mode !== 'webtoon' && (
        <footer className={styles.hudBottom}>
          <button type="button" className={styles.hudBtn} onClick={goPrev} disabled={pageIndex <= 0}>
            <ChevronLeft size={14} />
          </button>
          <input
            type="range"
            className={styles.scrubber}
            min={0}
            max={Math.max(0, total - 1)}
            value={pageIndex}
            onChange={(e) => setPageIndex(Number(e.target.value))}
          />
          <span className={styles.pageLabel}>
            {pageIndex + 1} / {total}
          </span>
          <button type="button" className={styles.hudBtn} onClick={goNext} disabled={pageIndex >= total - 1}>
            <ChevronRight size={14} />
          </button>
        </footer>
      )}
    </div>
  );
};
