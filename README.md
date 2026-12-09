<p align="center">
  <img src=".github/branding/banners/readme-banner-1280x320.png" alt="NH Reader Banner" width="100%" />
</p>

# NH Reader

[![CI](https://github.com/HELIX-Origin-Dev/nh-reader/actions/workflows/ci.yml/badge.svg)](https://github.com/HELIX-Origin-Dev/nh-reader/actions/workflows/ci.yml)
[![Docs](https://github.com/HELIX-Origin-Dev/nh-reader/actions/workflows/pages.yml/badge.svg)](https://nh-reader.helix-origin.club/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A clean, modern desktop doujin reader, hard-filtering catalog browser, and offline `.cbz` library for **nhentai.net** built by **HELIX Origin** for **Windows**, **macOS**, and **Linux**.

NH Reader connects directly to **nhentai API v2** while solving the site's biggest pain points: **true hard-filtering** (completely removing blacklisted & excluded galleries instead of greying them out), **built-in AdShield** blocking first-party `/api/v2/zones*` ads and third-party adult popunders, **account login + Cloudflare session support**, a **dedicated multi-mode doujin reader**, and **hand-rolled i18n** covering all 12 locales present on `nhentai.net`.

- **Documentation:** [nh-reader.helix-origin.club](https://nh-reader.helix-origin.club/)
- **HELIX Origin Portal:** [www.helix-origin.club](https://www.helix-origin.club/)
- **Brand Kit:** [.github/branding/README.md](.github/branding/README.md)

---

## Key Features

- **True Two-Layer Hard Filtering:** Shapes server-side `/api/v2/search` queries *and* completely removes galleries matching your synced nhentai Account Blacklist, local excluded tags, required language, page count bounds, or muted keywords from every grid (no more greyed-out clutter).
- **Dedicated Doujin Reader:** Single Page, Double-Page Spread, and Vertical Webtoon Strip modes; RTL (Manga) & LTR reading directions; Fit Height / Fit Width / Original zoom; keyboard & click navigation; smart N-page ahead CDN preloading; bottom scrubber; and automatic Reading History resume.
- **nhentai.net Account & Cloudflare Support:**
  - Sign in using nhentai's official **Personal API Key** method (`Authorization: Key ...`), encrypted at rest with Electron `safeStorage` (`DPAPI` / Keychain / `libsecret`).
  - Sync **Account Favorites** and **Account Blacklist** directly with your nhentai account.
  - Sanctioned **In-App Cloudflare Verification Window** whenever Cloudflare requests a browser check.
- **Built-In AdShield:** `@ghostery/adblocker-electron` (EasyList + EasyPrivacy) + first-party `/api/v2/zones*` ad/popunder blocking + adult popunder network blocklist + hard popup kill (`setWindowOpenHandler -> deny`).
- **Offline `.cbz` & Folder Downloads:** Built-in zero-dependency STORE-mode `.cbz` packer and extracted folder saver with automatic CDN mirror failover (`i1..i4.nhentai.net`).
- **Hand-Rolled i18n (12 Locales):** Native zero-dependency localization for English, Japanese (`日本語`), Simplified Chinese (`简体中文`), Traditional Chinese (`繁體中文`), Ukrainian, Arabic (RTL), Hebrew (RTL), Turkish, Czech, Greek, Romanian, and Khmer.
- **Privacy Suite:** 1-click SFW Cover Blur, Global Boss Key shortcut, and PBKDF2-salted Launch PIN Lock.

---

## Development & Scripts

```bash
npm install
npm run dev::start          # Build Electron + launch Vite (5174) & Electron
npm run check::type         # Type-check renderer & Electron main/shared
npm run build::all          # Build production Electron + renderer bundles
npm run test::unit          # Run core CDN, Hard Filter & CBZ unit tests
npm run assets::icons       # Regenerate multi-OS icons (.ico, .icns, PNG, web favicons)
npm run assets::installer   # Regenerate Windows NSIS & macOS DMG installer art
npm run build::package::win # Package Windows NSIS + Portable builds
npm run build::package::mac # Package macOS DMG + ZIP builds
npm run build::package::linux # Package Linux AppImage + DEB builds
```

---

## License

MIT License — Copyright © 2026 **HELIX Origin**. See [LICENSE](LICENSE).
