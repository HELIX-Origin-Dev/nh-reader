# Offline Downloads & Privacy

## Offline Downloads (CBZ & Folder)

From any Gallery Detail page, choose **Download CBZ** (packs a standard STORE-mode `.cbz` comic archive compatible with every comic reader) or **Download Folder** (saves numbered page images plus `metadata.json`). Downloads run concurrently with automatic failover across `i1..i4.nhentai.net` mirrors.

## AdShield & Privacy Controls

- **AdShield:** Combines EasyList + EasyPrivacy (`@ghostery/adblocker-electron`) with hard blocks on nhentai's first-party `/api/v2/zones*` ad/popunder routes, adult popunder networks, and `setWindowOpenHandler -> deny`.
- **SFW Cover Blur:** Blur all cover and page thumbnails with one click in the top bar.
- **Global Boss Key:** Instantly hide/show the application window from anywhere using a customizable global shortcut (default: `Ctrl+Shift+H` / `Cmd+Shift+H`).
- **Launch PIN Lock:** Protect application startup with a PBKDF2-salted (`120,000` iterations, SHA-256) PIN lock.
