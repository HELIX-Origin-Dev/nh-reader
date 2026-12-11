import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { IS_WIN, log, ROOT_DIR } from '../_common.mjs';

const SOURCE_PNG = path.join(ROOT_DIR, '.github', 'branding', 'logo', 'nh-reader-master.png');
const BRAND_LOGO_DIR = path.join(ROOT_DIR, '.github', 'branding', 'logo');
const SOURCE_SVG = path.join(ROOT_DIR, '.github', 'branding', 'logo', 'nh-reader-logo.svg');
const BUILD_ICONS_DIR = path.join(ROOT_DIR, 'build', 'icons');
const PNG_OUT_DIR = path.join(BUILD_ICONS_DIR, 'png');
const PUBLIC_ICONS_DIR = path.join(ROOT_DIR, 'public', 'icons');
const DOCS_THEME_DIR = path.join(ROOT_DIR, 'theme');

const ALL_SIZES = [16, 24, 32, 48, 64, 96, 128, 180, 192, 256, 384, 512, 1024];
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

// Modern Apple ICNS OSType chunks (PNG-encoded payloads supported on macOS 10.7–15+)
const ICNS_ENTRIES = [
  { type: 'icp4', size: 16 },   // 16x16
  { type: 'ic11', size: 32 },   // 16x16@2x
  { type: 'icp5', size: 32 },   // 32x32
  { type: 'ic12', size: 64 },   // 32x32@2x
  { type: 'icp6', size: 64 },   // 64x64
  { type: 'ic07', size: 128 },  // 128x128
  { type: 'ic13', size: 256 },  // 128x128@2x
  { type: 'ic08', size: 256 },  // 256x256
  { type: 'ic14', size: 512 },  // 256x256@2x
  { type: 'ic09', size: 512 },  // 512x512
  { type: 'ic10', size: 1024 }, // 512x512@2x
];

/**
 * Resizes the 1024x1024 master brand PNG into every target square dimension
 * using native OS high-quality imaging:
 * - Windows: .NET System.Drawing HighQualityBicubic
 * - macOS: sips
 * - Linux: ImageMagick (magick / convert)
 */
function resizePngBatch(srcPath, outDir, sizes) {
  fs.mkdirSync(outDir, { recursive: true });

  if (IS_WIN) {
    const sizeList = sizes.join(',');
    const psScript = `
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
$src = [System.Drawing.Image]::FromFile('${srcPath.replace(/'/g, "''")}')
try {
  foreach ($s in @(${sizeList})) {
    $bmp = New-Object System.Drawing.Bitmap($s, $s, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $g.DrawImage($src, 0, 0, $s, $s)
    $outFile = Join-Path '${outDir.replace(/'/g, "''")}' ("{0}x{0}.png" -f $s)
    $bmp.Save($outFile, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose()
    $bmp.Dispose()
  }
} finally {
  $src.Dispose()
}
`;
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
      stdio: 'inherit',
    });
    return;
  }

  for (const s of sizes) {
    const outFile = path.join(outDir, `${s}x${s}.png`);
    if (process.platform === 'darwin') {
      execFileSync('sips', ['-z', String(s), String(s), srcPath, '--out', outFile], {
        stdio: 'ignore',
      });
    } else {
      execFileSync('convert', [srcPath, '-resize', `${s}x${s}`, outFile], { stdio: 'ignore' });
    }
  }
}

/**
 * Packs PNG frames into a standard multi-resolution Windows `.ico` container.
 */
function buildIcoBuffer(pngEntries) {
  const count = pngEntries.length;
  const headerSize = 6;
  const dirEntrySize = 16;
  let offset = headerSize + count * dirEntrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = ICO
  header.writeUInt16LE(count, 4);

  const dirBuffers = [];
  const dataBuffers = [];

  for (const { size, data } of pngEntries) {
    const entry = Buffer.alloc(dirEntrySize);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    dirBuffers.push(entry);
    dataBuffers.push(data);
  }

  return Buffer.concat([header, ...dirBuffers, ...dataBuffers]);
}

/**
 * Packs PNG frames into a standard Apple macOS `.icns` container.
 */
function buildIcnsBuffer(entries) {
  const chunks = [];
  let totalSize = 8; // 'icns' magic (4) + uint32BE totalSize (4)

  for (const { type, data } of entries) {
    const chunkHeader = Buffer.alloc(8);
    chunkHeader.write(type, 0, 4, 'ascii');
    chunkHeader.writeUInt32BE(8 + data.length, 4);
    chunks.push(chunkHeader, data);
    totalSize += 8 + data.length;
  }

  const fileHeader = Buffer.alloc(8);
  fileHeader.write('icns', 0, 4, 'ascii');
  fileHeader.writeUInt32BE(totalSize, 4);

  return Buffer.concat([fileHeader, ...chunks]);
}

async function main() {
  if (!fs.existsSync(SOURCE_PNG)) {
    throw new Error(`Master brand icon not found at ${SOURCE_PNG}`);
  }

  log.info('assets::icons', `Resizing ${path.relative(ROOT_DIR, SOURCE_PNG)} to ${ALL_SIZES.length} PNG sizes...`);
  resizePngBatch(SOURCE_PNG, PNG_OUT_DIR, ALL_SIZES);
  log.ok('assets::icons', `Generated build/icons/png/ (${ALL_SIZES.join(', ')} px)`);

  // Primary 512x512 icon.png (Linux/Electron fallback)
  fs.copyFileSync(path.join(PNG_OUT_DIR, '512x512.png'), path.join(BUILD_ICONS_DIR, 'icon.png'));
  log.ok('assets::icons', 'Wrote build/icons/icon.png (512x512)');

  // Multi-frame Windows .ico
  const icoFrames = ICO_SIZES.map((size) => ({
    size,
    data: fs.readFileSync(path.join(PNG_OUT_DIR, `${size}x${size}.png`)),
  }));
  const icoBuf = buildIcoBuffer(icoFrames);
  fs.writeFileSync(path.join(BUILD_ICONS_DIR, 'icon.ico'), icoBuf);
  log.ok('assets::icons', `Wrote build/icons/icon.ico (${(icoBuf.length / 1024).toFixed(1)} KB, ${ICO_SIZES.length} frames)`);

  // Sync the branding kit (logo/png sizes + ICOs) from the standardized master
  const brandPngDir = path.join(BRAND_LOGO_DIR, 'png');
  fs.mkdirSync(brandPngDir, { recursive: true });
  for (const s of [16, 24, 32, 48, 64, 128, 180, 192, 256, 512, 1024]) {
    fs.copyFileSync(
      path.join(PNG_OUT_DIR, `${s}x${s}.png`),
      path.join(brandPngDir, `nh-reader-${s}x${s}.png`)
    );
  }
  fs.writeFileSync(path.join(BRAND_LOGO_DIR, 'nh-reader.ico'), icoBuf);
  fs.writeFileSync(path.join(BRAND_LOGO_DIR, 'favicon.ico'), icoBuf);
  log.ok('assets::icons', 'Synced .github/branding/logo/png/ sizes and branding ICOs');

  // Multi-frame macOS .icns
  const icnsFrames = ICNS_ENTRIES.map(({ type, size }) => ({
    type,
    data: fs.readFileSync(path.join(PNG_OUT_DIR, `${size}x${size}.png`)),
  }));
  const icnsBuf = buildIcnsBuffer(icnsFrames);
  fs.writeFileSync(path.join(BUILD_ICONS_DIR, 'icon.icns'), icnsBuf);
  log.ok('assets::icons', `Wrote build/icons/icon.icns (${(icnsBuf.length / 1024).toFixed(1)} KB, ${ICNS_ENTRIES.length} chunks)`);

  // Public renderer & web icons (bundled by Vite into dist/icons/)
  fs.mkdirSync(PUBLIC_ICONS_DIR, { recursive: true });
  const publicCopies = [
    ['16x16.png', 'favicon-16x16.png'],
    ['32x32.png', 'favicon-32x32.png'],
    ['48x48.png', 'icon-48x48.png'],
    ['64x64.png', 'icon-64x64.png'],
    ['128x128.png', 'icon-128x128.png'],
    ['180x180.png', 'apple-touch-icon.png'],
    ['192x192.png', 'icon-192x192.png'],
    ['256x256.png', 'icon-256x256.png'],
    ['512x512.png', 'icon-512x512.png'],
  ];
  for (const [srcName, dstName] of publicCopies) {
    fs.copyFileSync(path.join(PNG_OUT_DIR, srcName), path.join(PUBLIC_ICONS_DIR, dstName));
  }
  fs.writeFileSync(path.join(PUBLIC_ICONS_DIR, 'favicon.ico'), icoBuf);
  if (fs.existsSync(SOURCE_SVG)) {
    fs.copyFileSync(SOURCE_SVG, path.join(PUBLIC_ICONS_DIR, 'icon.svg'));
  }
  log.ok('assets::icons', 'Wrote web & UI icon set to public/icons/');

  // mdBook docs favicon (automatically picked up by mdBook from theme/)
  fs.mkdirSync(DOCS_THEME_DIR, { recursive: true });
  fs.copyFileSync(path.join(PNG_OUT_DIR, '32x32.png'), path.join(DOCS_THEME_DIR, 'favicon.png'));
  if (fs.existsSync(SOURCE_SVG)) {
    fs.copyFileSync(SOURCE_SVG, path.join(DOCS_THEME_DIR, 'favicon.svg'));
  }
  log.ok('assets::icons', 'Wrote mdBook docs favicons to theme/');
}

main().catch((err) => {
  log.error('assets::icons', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
