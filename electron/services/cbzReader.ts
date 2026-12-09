import fsp from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const inflateRawAsync = promisify(zlib.inflateRaw);

export interface CbzEntryInfo {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

interface CachedIndex {
  mtimeMs: number;
  size: number;
  entries: CbzEntryInfo[];
}

const IMAGE_EXT_RE = /\.(webp|jpe?g|png|gif|avif)$/i;
const indexCache = new Map<string, CachedIndex>();

function mimeFromName(name: string): string {
  const ext = path.extname(name).toLowerCase();
  if (ext === '.webp') return 'image/webp';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.avif') return 'image/avif';
  return 'application/octet-stream';
}

function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * Parses a ZIP/CBZ Central Directory using async random-access file reads.
 * Never loads the entire archive into RAM — reads only the EOCD tail and central directory table.
 */
async function readZipIndex(cbzPath: string): Promise<CbzEntryInfo[]> {
  const stat = await fsp.stat(cbzPath);
  const cached = indexCache.get(cbzPath);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached.entries;
  }

  const fh = await fsp.open(cbzPath, 'r');
  try {
    const fileSize = stat.size;
    if (fileSize < 22) throw new Error('Invalid CBZ archive (too small).');

    // End of Central Directory (EOCD) is within the last 65,557 bytes
    const tailLen = Math.min(fileSize, 65_557);
    const tailBuf = Buffer.alloc(tailLen);
    await fh.read(tailBuf, 0, tailLen, fileSize - tailLen);

    let eocdPos = -1;
    for (let i = tailLen - 22; i >= 0; i--) {
      if (tailBuf.readUInt32LE(i) === 0x06054b50) {
        eocdPos = i;
        break;
      }
    }
    if (eocdPos < 0) throw new Error('Invalid CBZ archive (missing ZIP End of Central Directory).');

    const totalEntries = tailBuf.readUInt16LE(eocdPos + 10);
    const cdSize = tailBuf.readUInt32LE(eocdPos + 12);
    const cdOffset = tailBuf.readUInt32LE(eocdPos + 16);

    if (cdOffset + cdSize > fileSize) {
      throw new Error('Corrupted CBZ central directory bounds.');
    }

    const cdBuf = Buffer.alloc(cdSize);
    await fh.read(cdBuf, 0, cdSize, cdOffset);

    const entries: CbzEntryInfo[] = [];
    let pos = 0;
    for (let i = 0; i < totalEntries && pos + 46 <= cdBuf.length; i++) {
      if (cdBuf.readUInt32LE(pos) !== 0x02014b50) break;
      const compressionMethod = cdBuf.readUInt16LE(pos + 10);
      const compressedSize = cdBuf.readUInt32LE(pos + 20);
      const uncompressedSize = cdBuf.readUInt32LE(pos + 24);
      const nameLen = cdBuf.readUInt16LE(pos + 28);
      const extraLen = cdBuf.readUInt16LE(pos + 30);
      const commentLen = cdBuf.readUInt16LE(pos + 32);
      const localHeaderOffset = cdBuf.readUInt32LE(pos + 42);

      const rawName = cdBuf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8').replace(/\\/g, '/');
      pos += 46 + nameLen + extraLen + commentLen;

      // Reject path traversal or macOS __MACOSX resource forks
      if (!rawName || rawName.endsWith('/') || rawName.includes('..') || rawName.startsWith('__MACOSX/')) {
        continue;
      }

      entries.push({
        name: rawName,
        compressionMethod,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
      });
    }

    if (indexCache.size > 40) {
      const oldest = indexCache.keys().next().value;
      if (oldest) indexCache.delete(oldest);
    }
    indexCache.set(cbzPath, { mtimeMs: stat.mtimeMs, size: stat.size, entries });
    return entries;
  } finally {
    await fh.close();
  }
}

export async function listCbzImageEntries(cbzPath: string): Promise<string[]> {
  const entries = await readZipIndex(cbzPath);
  return entries
    .map((e) => e.name)
    .filter((name) => IMAGE_EXT_RE.test(name))
    .sort(naturalCompare);
}

/**
 * Streams a single entry out of a `.cbz` archive without extracting anything to disk.
 * Supports both STORE (method 0) and DEFLATE (method 8).
 */
export async function readCbzEntry(
  cbzPath: string,
  entryName: string
): Promise<{ data: Buffer; mimeType: string } | null> {
  const normalized = entryName.replace(/\\/g, '/');
  if (!normalized || normalized.includes('..')) return null;

  const entries = await readZipIndex(cbzPath);
  const target = entries.find((e) => e.name === normalized);
  if (!target) return null;

  const fh = await fsp.open(cbzPath, 'r');
  try {
    const lfh = Buffer.alloc(30);
    await fh.read(lfh, 0, 30, target.localHeaderOffset);
    if (lfh.readUInt32LE(0) !== 0x04034b50) {
      throw new Error('Corrupted ZIP local file header.');
    }
    const nameLen = lfh.readUInt16LE(26);
    const extraLen = lfh.readUInt16LE(28);
    const dataOffset = target.localHeaderOffset + 30 + nameLen + extraLen;

    const raw = Buffer.alloc(target.compressedSize);
    await fh.read(raw, 0, target.compressedSize, dataOffset);

    let data: Buffer;
    if (target.compressionMethod === 0) {
      data = raw;
    } else if (target.compressionMethod === 8) {
      data = await inflateRawAsync(raw);
    } else {
      throw new Error(`Unsupported ZIP compression method: ${target.compressionMethod}`);
    }

    return { data, mimeType: mimeFromName(target.name) };
  } finally {
    await fh.close();
  }
}
