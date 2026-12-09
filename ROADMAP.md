# Roadmap

This roadmap tracks feature milestones for **NH Reader** by **HELIX Origin**. Version numbers are assigned only at release time.

## Milestone 1 — Research & Core API v2 Engine (Complete)

- [x] Full `nhentai API v2.0.0` OpenAPI research & CDN mirror architecture (`i1..i4`, `t1..t4`, exact relative paths).
- [x] Two-layer Hard-Filter engine (server-side query shaping + complete client-side DOM removal).
- [x] Official Personal API Key authentication with OS-encrypted `safeStorage` vault and Cloudflare verification flow.
- [x] AdShield (`@ghostery/adblocker-electron` + first-party `/api/v2/zones*` & adult popunder blocking).

## Milestone 2 — Doujin Reader, Library, Offline CBZ & Hand-Rolled i18n (Complete)

- [x] Multi-mode Doujin Reader (Single, Double Spread, Webtoon, RTL/LTR, zoom fit modes, lookahead preloader, scrubber, resume history).
- [x] Account Favorites sync, Local Favorites, Reading History, and Offline `.cbz`/folder downloads.
- [x] Hand-rolled zero-dependency i18n covering all 12 `nhentai.net` locales (with RTL support for Arabic & Hebrew).
- [x] Privacy suite: SFW Cover Blur, Global Boss Key, PBKDF2 Launch PIN Lock.

## Milestone 3 — Verification, Brand Kit, Packaging & Documentation (Complete)

- [x] Unit test suite (`tests/core.test.mjs`) verifying CDN mirror rotation, hard-filtering rules, and CBZ archive writing.
- [x] Complete `.github/branding/` kit + desktop app icons (Windows/macOS/Linux).
- [x] Signed Windows/macOS/Linux GitHub Actions release workflow, CI workflow, cleanup-runs workflow, and modular mdBook docs (`nh-reader.helix-origin.club`).

## Milestone 4 — Power Reader Enhancements (Complete)

- [x] Built-in offline `.cbz` direct streaming reader (read downloaded `.cbz` archives directly inside NH Reader without extracting).
- [x] Named Filter Profiles (quickly switch between custom tag-exclusion presets).
- [x] Custom Collections manager UI with drag-and-drop organization and JSON export/import.
- [x] Gallery download queue drawer with bandwidth throttling and automatic retry scheduling.
