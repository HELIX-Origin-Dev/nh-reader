import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { IS_WIN, log, ROOT_DIR } from '../_common.mjs';

const ICON_PNG = path.join(ROOT_DIR, 'build', 'icons', 'icon.png');
const PREVIEW_JPG = path.join(ROOT_DIR, 'docs', 'images', 'preview-discover-sfw.jpg');
const GH_SOCIAL_PNG = path.join(ROOT_DIR, '.github', 'social-preview.png');
const BRAND_SOCIAL_DIR = path.join(ROOT_DIR, '.github', 'branding', 'social');

function generateSocialCards() {
  if (!IS_WIN) {
    throw new Error('Social preview generator requires Windows (.NET System.Drawing).');
  }
  if (!fs.existsSync(ICON_PNG)) {
    throw new Error(`Missing icon at ${ICON_PNG}. Run "npm run assets::icons" first.`);
  }
  if (!fs.existsSync(PREVIEW_JPG)) {
    throw new Error(`Missing preview screenshot at ${PREVIEW_JPG}`);
  }

  fs.mkdirSync(path.dirname(GH_SOCIAL_PNG), { recursive: true });
  fs.mkdirSync(BRAND_SOCIAL_DIR, { recursive: true });

  const targets = [
    { out: path.join(BRAND_SOCIAL_DIR, 'github-social-preview-1280x640.png'), w: 1280, h: 640 },
    { out: path.join(BRAND_SOCIAL_DIR, 'og-card-1200x630.png'), w: 1200, h: 630 },
    { out: path.join(BRAND_SOCIAL_DIR, 'twitter-card-1200x675.png'), w: 1200, h: 675 },
  ];

  const renderBlocks = targets
    .map(
      ({ out, w, h }) =>
        `Render-SocialCard $icon $shot '${out.replace(/'/g, "''")}' ${w} ${h}`
    )
    .join('\n');

  const psScript = `
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

function New-RoundedRectPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

function Render-SocialCard($icon, $shot, [string]$outPath, [int]$W, [int]$H) {
  $sx = [float]($W / 1280.0)
  $sy = [float]($H / 640.0)
  $s  = [float][Math]::Min($sx, $sy)

  $bmp = New-Object System.Drawing.Bitmap($W, $H, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

  try {
    # Deep obsidian-crimson backdrop
    $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
      (New-Object System.Drawing.Rectangle(0, 0, $W, $H)),
      [System.Drawing.Color]::FromArgb(11, 12, 18),
      [System.Drawing.Color]::FromArgb(21, 14, 28),
      25
    )
    $g.FillRectangle($bgBrush, 0, 0, $W, $H)
    $bgBrush.Dispose()

    # Radial ambient glows (Crimson-Rose left, Electric Cyan right)
    $glowPath1 = New-Object System.Drawing.Drawing2D.GraphicsPath
    $glowPath1.AddEllipse([float](-120 * $sx), [float](-100 * $sy), [float](680 * $s), [float](680 * $s))
    $pgb1 = New-Object System.Drawing.Drawing2D.PathGradientBrush($glowPath1)
    $pgb1.CenterColor = [System.Drawing.Color]::FromArgb(52, 237, 37, 83)
    $pgb1.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 237, 37, 83))
    $g.FillPath($pgb1, $glowPath1)
    $pgb1.Dispose(); $glowPath1.Dispose()

    $glowPath2 = New-Object System.Drawing.Drawing2D.GraphicsPath
    $glowPath2.AddEllipse([float](720 * $sx), [float](-140 * $sy), [float](680 * $s), [float](620 * $s))
    $pgb2 = New-Object System.Drawing.Drawing2D.PathGradientBrush($glowPath2)
    $pgb2.CenterColor = [System.Drawing.Color]::FromArgb(34, 56, 189, 248)
    $pgb2.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 56, 189, 248))
    $g.FillPath($pgb2, $glowPath2)
    $pgb2.Dispose(); $glowPath2.Dispose()

    # Subtle dot grid texture
    $dotBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(18, 255, 255, 255))
    for ($gx = 36; $gx -lt $W; $gx += 32) {
      for ($gy = 36; $gy -lt $H; $gy += 32) {
        $g.FillRectangle($dotBrush, $gx, $gy, 1.5, 1.5)
      }
    }
    $dotBrush.Dispose()

    # Top accent bar
    $topLine = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
      (New-Object System.Drawing.Rectangle(0, 0, $W, 5)),
      [System.Drawing.Color]::FromArgb(237, 37, 83),
      [System.Drawing.Color]::FromArgb(56, 189, 248),
      0
    )
    $g.FillRectangle($topLine, 0, 0, $W, 5)
    $topLine.Dispose()

    # Left column header: icon + HELIX ORIGIN pill
    $leftX = [float](64 * $sx)
    $iconSz = [float](64 * $s)
    $iconY = [float](68 * $sy)
    $g.DrawImage($icon, $leftX, $iconY, $iconSz, $iconSz)

    $pillX = $leftX + $iconSz + [float](16 * $s)
    $pillY = $iconY + [float](15 * $s)
    $pillW = [float](158 * $s)
    $pillH = [float](34 * $s)
    $orgPillPath = New-RoundedRectPath $pillX $pillY $pillW $pillH ([float](17 * $s))
    $orgPillFill = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(36, 237, 37, 83))
    $orgPillPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(130, 237, 37, 83), 1.2)
    $g.FillPath($orgPillFill, $orgPillPath)
    $g.DrawPath($orgPillPen, $orgPillPath)
    $orgPillFill.Dispose(); $orgPillPen.Dispose(); $orgPillPath.Dispose()

    $orgFont = New-Object System.Drawing.Font('Segoe UI', [float](11 * $s), [System.Drawing.FontStyle]::Bold)
    $roseBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(253, 164, 175))
    $sfCenter = New-Object System.Drawing.StringFormat
    $sfCenter.Alignment = [System.Drawing.StringAlignment]::Center
    $sfCenter.LineAlignment = [System.Drawing.StringAlignment]::Center
    $g.DrawString('HELIX ORIGIN', $orgFont, $roseBrush, (New-Object System.Drawing.RectangleF($pillX, $pillY, $pillW, $pillH)), $sfCenter)

    # Title
    $titleFont = New-Object System.Drawing.Font('Segoe UI', [float](46 * $s), [System.Drawing.FontStyle]::Bold)
    $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(248, 250, 252))
    $accentBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(237, 37, 83))
    $g.DrawString('NH', $titleFont, $whiteBrush, [float]($leftX - 4), [float](168 * $sy))
    $g.DrawString('Reader', $titleFont, $accentBrush, [float]($leftX + (104 * $s)), [float](168 * $sy))

    # Subtitle
    $subFont = New-Object System.Drawing.Font('Segoe UI', [float](15.5 * $s), [System.Drawing.FontStyle]::Regular)
    $mutedBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(182, 190, 206))
    $nl = [Environment]::NewLine
    $subText = "Clean desktop doujin reader for nhentai.net" + $nl + "with true hard-hide filters, AdShield," + $nl + "API key sync & direct offline CBZ reader."
    $g.DrawString($subText, $subFont, $mutedBrush, (New-Object System.Drawing.RectangleF($leftX, [float](258 * $sy), [float](450 * $sx), [float](120 * $s))))

    # Platform pills
    $platforms = @('Windows', 'macOS', 'Linux', '12 Locales')
    $pillFont = New-Object System.Drawing.Font('Segoe UI', [float](10.5 * $s), [System.Drawing.FontStyle]::Bold)
    $pillBg = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 22, 25, 38))
    $pillBorder = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(85, 148, 163, 184), 1.1)
    $pillText = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(226, 232, 240))

    $px = $leftX
    $py = [float](420 * $sy)
    foreach ($label in $platforms) {
      $pw = [float]($(if ($label.Length -ge 8) { 104 } else { 88 }) * $s)
      $ph = [float](34 * $s)
      $pp = New-RoundedRectPath $px $py $pw $ph ([float](10 * $s))
      $g.FillPath($pillBg, $pp)
      $g.DrawPath($pillBorder, $pp)
      $g.DrawString($label, $pillFont, $pillText, (New-Object System.Drawing.RectangleF($px, $py, $pw, $ph)), $sfCenter)
      $pp.Dispose()
      $px += ($pw + [float](10 * $s))
    }

    # Footer domain
    $footFont = New-Object System.Drawing.Font('Segoe UI', [float](12 * $s), [System.Drawing.FontStyle]::Bold)
    $cyanBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(56, 189, 248))
    $g.DrawString('nh-reader.helix-origin.club', $footFont, $cyanBrush, $leftX, [float](532 * $sy))

    # Right column: Framed SFW app screenshot card matching exact aspect ratio (zero cropping)
    $cardW = [int][Math]::Round(656 * $sx)
    $cardH = [int][Math]::Round($cardW * ([double]$shot.Height / [double]$shot.Width))
    $cardX = [int][Math]::Round(564 * $sx)
    $cardY = [int][Math]::Round((($H - 135 * $sy) - $cardH) / 2.0) + [int][Math]::Round(36 * $sy)

    for ($step = 3; $step -ge 1; $step--) {
      $sp = New-RoundedRectPath ($cardX - $step * 3) ($cardY + $step * 6) ($cardW + $step * 6) ($cardH + $step * 4) 18
      $sb = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb((26 * (4 - $step)), 0, 0, 0))
      $g.FillPath($sb, $sp)
      $sb.Dispose(); $sp.Dispose()
    }

    $cardClip = New-RoundedRectPath $cardX $cardY $cardW $cardH 16
    $state = $g.Save()
    $g.SetClip($cardClip)
    $g.DrawImage($shot, $cardX, $cardY, $cardW, $cardH)
    $g.Restore($state)

    $framePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(150, 237, 37, 83), 2.0)
    $g.DrawPath($framePen, $cardClip)
    $framePen.Dispose(); $cardClip.Dispose()

    $featFont = New-Object System.Drawing.Font('Segoe UI', [float](10.5 * $s), [System.Drawing.FontStyle]::Bold)
    $greenBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(134, 239, 172))
    $g.DrawString('AdShield Active   •   Hard Filters   •   Direct CBZ Reader   •   Open Source', $featFont, $greenBrush, (New-Object System.Drawing.RectangleF($cardX, ($cardY + $cardH + [int][Math]::Round(24 * $sy)), $cardW, 30)), $sfCenter)

    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)

    $orgFont.Dispose(); $titleFont.Dispose(); $subFont.Dispose(); $pillFont.Dispose(); $footFont.Dispose(); $featFont.Dispose()
    $roseBrush.Dispose(); $whiteBrush.Dispose(); $accentBrush.Dispose(); $mutedBrush.Dispose()
    $pillBg.Dispose(); $pillBorder.Dispose(); $pillText.Dispose(); $cyanBrush.Dispose(); $greenBrush.Dispose(); $sfCenter.Dispose()
  } finally {
    $g.Dispose()
    $bmp.Dispose()
  }
}

$icon = [System.Drawing.Image]::FromFile('${ICON_PNG.replace(/'/g, "''")}')
$shot = [System.Drawing.Image]::FromFile('${PREVIEW_JPG.replace(/'/g, "''")}')
try {
${renderBlocks}
} finally {
  $icon.Dispose()
  $shot.Dispose()
}
`;

  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
    stdio: 'inherit',
  });

  const ghCard = path.join(BRAND_SOCIAL_DIR, 'github-social-preview-1280x640.png');
  fs.copyFileSync(ghCard, GH_SOCIAL_PNG);

  for (const t of targets) {
    log.ok('assets::social', `Wrote ${path.relative(ROOT_DIR, t.out)} (${t.w}x${t.h}, ${fs.statSync(t.out).size} bytes)`);
  }
  log.ok('assets::social', `Synced .github/social-preview.png (${fs.statSync(GH_SOCIAL_PNG).size} bytes)`);
}

try {
  generateSocialCards();
} catch (err) {
  log.error('assets::social', err instanceof Error ? err.message : String(err));
  process.exit(1);
}
