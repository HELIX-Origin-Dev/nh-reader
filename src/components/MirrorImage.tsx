import React, { useEffect, useState } from 'react';
import { getImageMirrorUrls, getThumbMirrorUrls } from '@shared/cdn';
import { useReader } from '@/context/ReaderContext';

interface MirrorImageProps {
  relPath: string;
  galleryId: number;
  kind: 'thumb' | 'image';
  alt: string;
  className?: string;
  blurred?: boolean;
  loading?: 'lazy' | 'eager';
  onLoad?: () => void;
}

export const MirrorImage: React.FC<MirrorImageProps> = ({
  relPath,
  galleryId,
  kind,
  alt,
  className = '',
  blurred = false,
  loading = 'lazy',
  onLoad,
}) => {
  const { cdn } = useReader();
  const [attempt, setAttempt] = useState(0);

  const isDirect = /^https?:\/\/|^nh-local:|^data:/i.test(relPath);
  const mirrors = isDirect
    ? [relPath]
    : kind === 'image'
      ? getImageMirrorUrls(relPath, galleryId, cdn)
      : getThumbMirrorUrls(relPath, galleryId, cdn);

  useEffect(() => {
    setAttempt(0);
  }, [relPath, galleryId]);

  const src = mirrors[Math.min(attempt, mirrors.length - 1)] || '';

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      className={className}
      style={blurred ? { filter: 'blur(18px)', transform: 'scale(1.08)' } : undefined}
      onLoad={onLoad}
      onError={() => {
        if (attempt < mirrors.length - 1) {
          setAttempt((a) => a + 1);
        }
      }}
    />
  );
};
