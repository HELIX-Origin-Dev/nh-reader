import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { IS_WIN, log, ROOT_DIR } from '../_common.mjs';

const SOURCE_PNG = path.join(ROOT_DIR, '.github', 'branding', 'logo', 'nh-reader-master.png');
const OUT_DIR = path.join(ROOT_DIR, 'build', 'installer');

function generateInstallerArtwork() {
  if (!fs.existsSync(SOURCE_PNG)) {
    throw new Error(`Missing master brand icon at ${SOURCE_PNG}`);
  }
  if (!IS_WIN) {
    throw new Error('Installer bitmap generator requires Windows (.NET System.Drawing).');
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const sidebarPath = path.join(OUT_DIR, 'sidebar.bmp');
  const headerPath = path.join(OUT_DIR, 'header.bmp');
  const dmgBgPath = path.join(OUT_DIR, 'dmg-background.png');

  const psScript = `
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$src = [System.Drawing.Image]::FromFile('${SOURCE_PNG.replace(/'/g, "''")}')
try {
  # 1. NSIS Welcome/Finish Sidebar (164 x 314, 24bpp RGB BMP)
  $sb = New-Object System.Drawing.Bitmap(164, 314, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($sb)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

  $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Rectangle(0, 0, 164, 314)),
    [System.Drawing.Color]::FromArgb(12, 13, 20),
    [System.Drawing.Color]::FromArgb(26, 13, 22),
    90
  )
  $g.FillRectangle($bgBrush, 0, 0, 164, 314)
  $bgBrush.Dispose()

  # Crimson top accent bar
  $accentBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(237, 37, 83))
  $g.FillRectangle($accentBrush, 0, 0, 164, 4)
  $accentBrush.Dispose()

  # Soft crimson glow behind emblem
  $glowBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(34, 237, 37, 83))
  $g.FillEllipse($glowBrush, 24, 42, 116, 116)
  $glowBrush.Dispose()

  # Centered NH Reader emblem
  $g.DrawImage($src, 38, 56, 88, 88)

  # Typography
  $sf = New-Object System.Drawing.StringFormat
  $sf.Alignment = [System.Drawing.StringAlignment]::Center
  $titleFont = New-Object System.Drawing.Font('Segoe UI', 12, [System.Drawing.FontStyle]::Bold)
  $subFont = New-Object System.Drawing.Font('Segoe UI', 8.5, [System.Drawing.FontStyle]::Regular)
  $tagFont = New-Object System.Drawing.Font('Segoe UI', 7.5, [System.Drawing.FontStyle]::Bold)
  $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(244, 245, 248))
  $mutedBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(165, 177, 200))
  $roseBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(237, 37, 83))

  $g.DrawString('NH READER', $titleFont, $whiteBrush, (New-Object System.Drawing.RectangleF(8, 160, 148, 24)), $sf)
  $g.DrawString('DESKTOP READER', $tagFont, $roseBrush, (New-Object System.Drawing.RectangleF(8, 182, 148, 18)), $sf)
  $nl = [Environment]::NewLine
  $g.DrawString("True Hard Filters" + $nl + "Built-In AdShield" + $nl + "Offline CBZ Library", $subFont, $mutedBrush, (New-Object System.Drawing.RectangleF(10, 214, 144, 58)), $sf)
  $g.DrawString('HELIX Origin', $tagFont, $mutedBrush, (New-Object System.Drawing.RectangleF(8, 286, 148, 18)), $sf)

  $sb.Save('${sidebarPath.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Bmp)
  $g.Dispose(); $sb.Dispose()

  # 2. NSIS Header Banner (150 x 57, 24bpp RGB BMP)
  $hd = New-Object System.Drawing.Bitmap(150, 57, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $gh = [System.Drawing.Graphics]::FromImage($hd)
  $gh.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $gh.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $gh.Clear([System.Drawing.Color]::FromArgb(12, 13, 20))
  $accentBrush2 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(237, 37, 83))
  $gh.FillRectangle($accentBrush2, 0, 54, 150, 3)
  $accentBrush2.Dispose()
  $gh.DrawImage($src, 102, 8, 38, 38)
  $hd.Save('${headerPath.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Bmp)
  $gh.Dispose(); $hd.Dispose()

  # 3. macOS DMG Drag-to-Applications Backdrop (540 x 380 PNG)
  $dmg = New-Object System.Drawing.Bitmap(540, 380, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $gd = [System.Drawing.Graphics]::FromImage($dmg)
  $gd.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $gd.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

  $dmgBg = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Rectangle(0, 0, 540, 380)),
    [System.Drawing.Color]::FromArgb(12, 13, 20),
    [System.Drawing.Color]::FromArgb(24, 13, 24),
    135
  )
  $gd.FillRectangle($dmgBg, 0, 0, 540, 380)
  $dmgBg.Dispose()

  $accentBrush3 = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(237, 37, 83))
  $gd.FillRectangle($accentBrush3, 0, 0, 540, 4)
  $accentBrush3.Dispose()

  $dmgTitleFont = New-Object System.Drawing.Font('Segoe UI', 15, [System.Drawing.FontStyle]::Bold)
  $dmgSubFont = New-Object System.Drawing.Font('Segoe UI', 10, [System.Drawing.FontStyle]::Regular)
  $gd.DrawString('NH Reader', $dmgTitleFont, $whiteBrush, (New-Object System.Drawing.RectangleF(0, 34, 540, 30)), $sf)
  $gd.DrawString('Drag NH Reader into Applications to install', $dmgSubFont, $mutedBrush, (New-Object System.Drawing.RectangleF(0, 66, 540, 24)), $sf)

  $arrowPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(215, 237, 37, 83), 3)
  $arrowPen.EndCap = [System.Drawing.Drawing2D.LineCap]::ArrowAnchor
  $gd.DrawLine($arrowPen, 232, 190, 308, 190)
  $arrowPen.Dispose()

  $gd.DrawString('HELIX Origin  •  nh-reader.helix-origin.club', $subFont, $mutedBrush, (New-Object System.Drawing.RectangleF(0, 336, 540, 22)), $sf)

  $dmg.Save('${dmgBgPath.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png)
  $gd.Dispose(); $dmg.Dispose()

  $titleFont.Dispose(); $subFont.Dispose(); $tagFont.Dispose()
  $dmgTitleFont.Dispose(); $dmgSubFont.Dispose()
  $whiteBrush.Dispose(); $mutedBrush.Dispose(); $roseBrush.Dispose(); $sf.Dispose()
} finally {
  $src.Dispose()
}
`;

  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
    stdio: 'inherit',
  });

  log.ok('assets::installer', `Generated build/installer/sidebar.bmp (${fs.statSync(sidebarPath).size} bytes)`);
  log.ok('assets::installer', `Generated build/installer/header.bmp (${fs.statSync(headerPath).size} bytes)`);
  log.ok('assets::installer', `Generated build/installer/dmg-background.png (${fs.statSync(dmgBgPath).size} bytes)`);
}

try {
  generateInstallerArtwork();
} catch (err) {
  log.error('assets::installer', err instanceof Error ? err.message : String(err));
  process.exit(1);
}
