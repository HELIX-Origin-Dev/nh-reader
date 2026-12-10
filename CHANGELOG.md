# Changelog

All notable changes to **NH Reader** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-12-09

### Added

- Windows NSIS existing-installation detection (`build/installer/installer.nsh`) presenting **Update**, **Repair / Reinstall**, and **Uninstall** options while preserving favorites, offline downloads, configuration, and saved data in AppData.
- Dedicated per-OS release runner scripts (`scripts/release/package-win.bat`, `package-win.ps1`, `package-mac.sh`, `package-linux.sh`, and `_runner.mjs`) with an inline progress bar and timestamped file logging under `logs/`.

## [0.1.0] - 2026-12-09

### Added

- Modular Electron + React + TypeScript + Modular SCSS desktop architecture for **Windows**, **macOS**, and **Linux** (`shared/`, `electron/`, `src/`, `scripts/`).
- Native **nhentai API v2** client (`GET /api/v2/cdn`, `/galleries`, `/galleries/popular`, `/galleries/random`, `/galleries/tagged`, `/search`, `/galleries/{id}`, `/related`, `/comments`, `/tags/search`) with live CDN mirror failover (`i1..i4` / `t1..t4`), official `User-Agent` header, and `429` backoff.
- **Two-Layer True Hard-Filtering Engine**: shapes server-side `/api/v2/search` queries AND completely removes galleries matching synced nhentai Account Blacklist IDs, local excluded tags, `blacklisted: true`, required language, min/max page bounds, or muted keywords from every grid (instead of greying them out).
- **nhentai Account & Cloudflare Support**: Official Personal API Key login (`Authorization: Key ...`, OS-encrypted via `safeStorage`), bidirectional Favorites & Account Blacklist sync, and sanctioned In-App Cloudflare Verification window.
- **AdShield**: `@ghostery/adblocker-electron` (EasyList + EasyPrivacy) + hard blocks on nhentai first-party `/api/v2/zones*` ad/popunder endpoints and adult popunder networks.
- **Dedicated Doujin Reader**: Single Page, Double-Page Spread, and Vertical Webtoon Strip modes, RTL/LTR toggle, Fit Height/Width/Original zoom, keyboard & click navigation, N-page lookahead preloader, page scrubber, automatic Reading History resume, and direct **offline `.cbz` streaming reader** (reads `.cbz` archives without extracting via `nh-local://cbz/`).
- **Named Filter Profiles**: Save, switch, update, rename, and delete custom Hard-Filter presets.
- **Custom Collections Manager**: Create, rename, delete, drag-and-drop reorder/copy galleries across collections, quick-add from Gallery Detail, and export/import collections as JSON.
- **Offline Downloader & Queue Drawer**: Zero-dependency STORE-mode `.cbz` comic archive builder (background `worker_threads`) and extracted folder downloader with managed concurrent queue drawer, live bandwidth throttling (`KB/s`), and exponential-backoff automatic retry scheduling.
- **Hand-Rolled i18n Localization**: Zero-dependency typed i18n engine supporting all 12 languages present on `nhentai.net` (`en`, `ja`, `zh-CN`, `zh-TW`, `uk`, `ar`, `he`, `tr`, `cs`, `el`, `ro`, `km`) including automatic RTL UI mirroring for Arabic and Hebrew.
- **Privacy Suite**: SFW Cover Blur, Global Boss Key shortcut, and PBKDF2-salted Launch PIN Lock.
- Complete `.github/branding/` kit, automated unit tests (`tests/core.test.mjs`), CI/Release/Cleanup/Pages GitHub Actions workflows, and modular mdBook documentation (`nh-reader.helix-origin.club`).

### Fixed

- CLI flag parser (`scripts/_common.mjs`) now supports space-separated `--signing-env <path>`, `--signing-env=<path>`, and `npm_config_signing_env` fallback for local signed Windows packaging.

[Unreleased]: https://github.com/HELIX-Origin-Dev/nh-reader/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/HELIX-Origin-Dev/nh-reader/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/HELIX-Origin-Dev/nh-reader/releases/tag/v0.1.0
