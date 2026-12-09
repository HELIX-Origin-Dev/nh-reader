import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const distElectron = path.resolve(process.cwd(), 'dist-electron');

const { DEFAULT_CDN_CONFIG, resolveImageUrl, resolveThumbUrl, getImageMirrorUrls } = require(
  path.join(distElectron, 'shared', 'cdn.js')
);
const { DEFAULT_FILTER_SETTINGS, buildSearchQuery, filterGalleries } = require(
  path.join(distElectron, 'shared', 'filterEngine.js')
);
const { writeCbzArchive } = require(path.join(distElectron, 'electron', 'services', 'cbzWriter.js'));
const { listCbzImageEntries, readCbzEntry } = require(
  path.join(distElectron, 'electron', 'services', 'cbzReader.js')
);

test('CDN resolver preserves exact double-extension v2 paths and rotates mirrors', () => {
  const u0 = resolveThumbUrl('galleries/4391125/cover.webp.webp', 704394, DEFAULT_CDN_CONFIG, 0);
  const u1 = resolveThumbUrl('galleries/4391125/cover.webp.webp', 704394, DEFAULT_CDN_CONFIG, 1);
  assert.ok(u0.endsWith('/galleries/4391125/cover.webp.webp'));
  assert.notEqual(u0, u1);

  const mirrors = getImageMirrorUrls('galleries/4391125/1.webp', 704394, DEFAULT_CDN_CONFIG);
  assert.equal(mirrors.length, 4);
  assert.equal(new Set(mirrors).size, 4);
  assert.ok(resolveImageUrl('galleries/4391125/1.webp', 1).startsWith('https://i'));
});

test('buildSearchQuery injects language, page bounds, and server-side tag exclusions', () => {
  const q = buildSearchQuery('schoolgirl', {
    ...DEFAULT_FILTER_SETTINGS,
    requiredLanguage: 'english',
    excludedTags: [
      { id: 10, type: 'tag', name: 'dark skin' },
      { id: 20, type: 'artist', name: 'badartist' },
    ],
    minPages: 20,
    maxPages: 120,
  });
  assert.ok(q.includes('schoolgirl'));
  assert.ok(q.includes('language:english'));
  assert.ok(q.includes('-tag:"dark skin"'));
  assert.ok(q.includes('-artist:badartist'));
  assert.ok(q.includes('pages:>=20'));
  assert.ok(q.includes('pages:<=120'));
});

test('filterGalleries hard-hides blacklisted flags, excluded tags, account blacklist, language, page count, and keywords', () => {
  const sample = [
    {
      id: 1,
      media_id: '101',
      english_title: 'Clean English Story',
      japanese_title: null,
      thumbnail: 'galleries/101/thumb.webp',
      thumbnail_width: 250,
      thumbnail_height: 350,
      num_pages: 32,
      num_favorites: 50,
      tag_ids: [12227, 2937],
      blacklisted: false,
    },
    {
      id: 2,
      media_id: '102',
      english_title: 'Site Blacklisted Flagged',
      japanese_title: null,
      thumbnail: 'galleries/102/thumb.webp',
      thumbnail_width: 250,
      thumbnail_height: 350,
      num_pages: 32,
      num_favorites: 10,
      tag_ids: [12227],
      blacklisted: true,
    },
    {
      id: 3,
      media_id: '103',
      english_title: 'Has Account Blacklisted Tag',
      japanese_title: null,
      thumbnail: 'galleries/103/thumb.webp',
      thumbnail_width: 250,
      thumbnail_height: 350,
      num_pages: 40,
      num_favorites: 12,
      tag_ids: [12227, 99999],
      blacklisted: false,
    },
    {
      id: 4,
      media_id: '104',
      english_title: 'Sample Preview Only',
      japanese_title: null,
      thumbnail: 'galleries/104/thumb.webp',
      thumbnail_width: 250,
      thumbnail_height: 350,
      num_pages: 28,
      num_favorites: 5,
      tag_ids: [12227],
      blacklisted: false,
    },
  ];

  const res = filterGalleries(
    sample,
    {
      ...DEFAULT_FILTER_SETTINGS,
      hardHideBlacklisted: true,
      syncWithAccountBlacklist: true,
      requiredLanguage: 'english',
      mutedKeywords: ['preview'],
    },
    [99999]
  );

  assert.equal(res.visible.length, 1);
  assert.equal(res.visible[0].id, 1);
  assert.equal(res.hiddenCount, 3);
  assert.equal(res.hiddenByReason.blacklistedFlag, 1);
  assert.equal(res.hiddenByReason.excludedTag, 1);
  assert.equal(res.hiddenByReason.keyword, 1);
});

test('writeCbzArchive + cbzReader streams pages directly from a .cbz archive without extracting', async () => {
  const tmpFile = path.join(os.tmpdir(), `nh-reader-cbz-test-${Date.now()}.cbz`);
  try {
    const p1 = Buffer.from('FAKE_WEBP_PAGE_1');
    const p2 = Buffer.from('FAKE_PNG_PAGE_2');
    const bytes = writeCbzArchive(tmpFile, [
      { name: '0002.png', data: p2 },
      { name: 'metadata.json', data: Buffer.from('{"id":123}') },
      { name: '0001.webp', data: p1 },
    ]);
    assert.ok(bytes > 100);
    const buf = fs.readFileSync(tmpFile);
    assert.equal(buf.readUInt32LE(0), 0x04034b50);
    assert.ok(buf.includes(Buffer.from([0x50, 0x4b, 0x05, 0x06])));

    // Direct streaming reader filters non-images, naturally sorts pages, and returns exact bytes + MIME
    const entries = await listCbzImageEntries(tmpFile);
    assert.deepEqual(entries, ['0001.webp', '0002.png']);

    const first = await readCbzEntry(tmpFile, '0001.webp');
    assert.ok(first);
    assert.equal(first.mimeType, 'image/webp');
    assert.deepEqual(first.data, p1);

    const second = await readCbzEntry(tmpFile, '0002.png');
    assert.ok(second);
    assert.equal(second.mimeType, 'image/png');
    assert.deepEqual(second.data, p2);

    // Rejects path traversal safely
    assert.equal(await readCbzEntry(tmpFile, '../secret.txt'), null);
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
});
