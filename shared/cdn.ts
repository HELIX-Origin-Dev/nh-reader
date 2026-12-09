import type { NhCdnConfig, NhGalleryDetail, NhGallerySummary } from './types';

export const DEFAULT_CDN_CONFIG: NhCdnConfig = {
  image_servers: [
    'https://i1.nhentai.net',
    'https://i2.nhentai.net',
    'https://i3.nhentai.net',
    'https://i4.nhentai.net',
  ],
  thumb_servers: [
    'https://t1.nhentai.net',
    'https://t2.nhentai.net',
    'https://t3.nhentai.net',
    'https://t4.nhentai.net',
  ],
};

function joinServerPath(server: string, relPath: string): string {
  if (!relPath) return '';
  if (/^https?:\/\//i.test(relPath)) return relPath;
  const cleanServer = server.replace(/\/+$/, '');
  const cleanPath = relPath.replace(/^\/+/, '');
  return `${cleanServer}/${cleanPath}`;
}

export function resolveThumbUrl(
  relPath: string,
  galleryId: number,
  cdn: NhCdnConfig = DEFAULT_CDN_CONFIG,
  attempt = 0
): string {
  const servers = cdn.thumb_servers.length > 0 ? cdn.thumb_servers : DEFAULT_CDN_CONFIG.thumb_servers;
  const idx = (Math.abs(galleryId) + attempt) % servers.length;
  return joinServerPath(servers[idx], relPath);
}

export function resolveImageUrl(
  relPath: string,
  galleryId: number,
  cdn: NhCdnConfig = DEFAULT_CDN_CONFIG,
  attempt = 0
): string {
  const servers = cdn.image_servers.length > 0 ? cdn.image_servers : DEFAULT_CDN_CONFIG.image_servers;
  const idx = (Math.abs(galleryId) + attempt) % servers.length;
  return joinServerPath(servers[idx], relPath);
}

export function getImageMirrorUrls(
  relPath: string,
  galleryId: number,
  cdn: NhCdnConfig = DEFAULT_CDN_CONFIG
): string[] {
  const servers = cdn.image_servers.length > 0 ? cdn.image_servers : DEFAULT_CDN_CONFIG.image_servers;
  const out: string[] = [];
  for (let i = 0; i < servers.length; i++) {
    out.push(resolveImageUrl(relPath, galleryId, cdn, i));
  }
  return out;
}

export function getThumbMirrorUrls(
  relPath: string,
  galleryId: number,
  cdn: NhCdnConfig = DEFAULT_CDN_CONFIG
): string[] {
  const servers = cdn.thumb_servers.length > 0 ? cdn.thumb_servers : DEFAULT_CDN_CONFIG.thumb_servers;
  const out: string[] = [];
  for (let i = 0; i < servers.length; i++) {
    out.push(resolveThumbUrl(relPath, galleryId, cdn, i));
  }
  return out;
}

export function enrichSummaryUrls(summary: NhGallerySummary, cdn: NhCdnConfig = DEFAULT_CDN_CONFIG): NhGallerySummary {
  return {
    ...summary,
    thumbnailUrl: resolveThumbUrl(summary.thumbnail, summary.id, cdn, 0),
  };
}

export function enrichDetailUrls(detail: NhGalleryDetail, cdn: NhCdnConfig = DEFAULT_CDN_CONFIG): NhGalleryDetail {
  return {
    ...detail,
    coverUrl: resolveThumbUrl(detail.cover.path, detail.id, cdn, 0),
    thumbnailUrl: resolveThumbUrl(detail.thumbnail.path, detail.id, cdn, 0),
    pages: (detail.pages || []).map((p) => ({
      ...p,
      imageUrl: resolveImageUrl(p.path, detail.id, cdn, 0),
      thumbUrl: resolveThumbUrl(p.thumbnail, detail.id, cdn, 0),
    })),
  };
}
