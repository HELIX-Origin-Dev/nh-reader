# NH Reader — Brand Kit

Official branding assets for **NH Reader** by **HELIX Origin**.

![NH Reader Banner](banners/readme-banner-1280x320.png)

## Color Palette

| Role | Hex | Usage |
| --- | --- | --- |
| Deep Obsidian | `#0B0C12` | Primary dark backdrop |
| Crimson Rose | `#ED2553` | Primary brand highlight & left wing glow |
| Electric Cyan | `#38BDF8` | Secondary accent & right wing glow |
| AdShield Mint | `#22C55E` | Protection & active status badges |
| Light Ink | `#F8FAFC` | Primary headings & foreground text |

## Asset Inventory

- **`logo/`:** `nh-reader-logo.svg`, `nh-reader-master.png` (`1024x1024`), `nh-reader.ico` & `favicon.ico`, and 11 rounded-square PNG icons (`16`–`1024` px).
- **`banners/`:** `readme-banner-1280x320.png`, `twitter-x-header-1500x500.png`, `linkedin-banner-1584x396.png`, `discord-banner-960x540.png`, `youtube-banner-2560x1440.png`.
- **`social/`:** `github-social-preview-1280x640.png` *(copied to `.github/social-preview.png`)*, `og-card-1200x630.png`, `twitter-card-1200x675.png`, `avatar-512x512.png`, `avatar-1024x1024.png`.

## Regeneration (brand-only)

Social cards and banners contain no UI screenshots, version numbers, or account claims, so they never go stale. Regenerate from the repo root:

```powershell
node scripts/assets/generate-social-preview.mjs
node scripts/assets/generate-banners.mjs
```

The same generators are available as `npm run assets::social` and `npm run assets::banners`. Both require Windows (.NET System.Drawing).
