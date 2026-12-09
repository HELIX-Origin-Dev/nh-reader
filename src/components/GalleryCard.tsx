import React from 'react';
import { Heart } from 'lucide-react';
import { NH_LANGUAGE_TAG_IDS } from '@shared/filterEngine';
import type { NhGallerySummary } from '@shared/types';
import { useReader } from '@/context/ReaderContext';
import { MirrorImage } from './MirrorImage';
import styles from './GalleryCard.module.scss';

interface GalleryCardProps {
  gallery: NhGallerySummary;
  onOpen: (id: number) => void;
}

export const GalleryCard: React.FC<GalleryCardProps> = ({ gallery, onOpen }) => {
  const { settings, library } = useReader();
  const title = gallery.english_title || gallery.japanese_title || `#${gallery.id}`;
  const tagIds = gallery.tag_ids || [];

  let langLabel = '';
  let langClass = '';
  if (tagIds.includes(NH_LANGUAGE_TAG_IDS.english)) {
    langLabel = 'EN';
    langClass = styles.langEn;
  } else if (tagIds.includes(NH_LANGUAGE_TAG_IDS.chinese)) {
    langLabel = 'ZH';
    langClass = styles.langZh;
  } else if (tagIds.includes(NH_LANGUAGE_TAG_IDS.japanese)) {
    langLabel = 'JP';
    langClass = styles.langJp;
  }

  const hist = library.history.find((h) => h.galleryId === gallery.id);
  const pct = hist && gallery.num_pages > 0 ? Math.min(100, Math.round((hist.lastPage / gallery.num_pages) * 100)) : 0;

  return (
    <article
      className={styles.card}
      onClick={() => onOpen(gallery.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(gallery.id);
        }
      }}
    >
      <div className={styles.coverWrap}>
        <MirrorImage
          relPath={gallery.thumbnail}
          galleryId={gallery.id}
          kind="thumb"
          alt={title}
          className={styles.coverImg}
          blurred={settings.sfwBlur}
        />
        <div className={styles.topBadges}>
          {langLabel ? <span className={`${styles.langBadge} ${langClass}`}>{langLabel}</span> : <span />}
          <span className={styles.pageBadge}>{gallery.num_pages}p</span>
        </div>
        {pct > 0 && (
          <div className={styles.progressTrack}>
            <div className={styles.progressFill} style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
      <div className={styles.body}>
        <div className={styles.title} title={title}>
          {title}
        </div>
        <div className={styles.metaRow}>
          <span>#{gallery.id}</span>
          <span className={styles.favStat}>
            <Heart size={12} />
            {gallery.num_favorites.toLocaleString()}
          </span>
        </div>
      </div>
    </article>
  );
};
