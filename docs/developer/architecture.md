# Architecture & API v2

NH Reader uses a modular three-layer Electron architecture sharing types, CDN resolution, and hard-filtering logic under `shared/`.

```mermaid
flowchart LR
    UI["React + Modular SCSS (src/)"] -- "window.nh (contextBridge)" --> Main["Electron Main (electron/main.ts)"]
    Main --> Client["NhentaiClient (API v2)"]
    Main --> Auth["AuthService (safeStorage + persist:nhentai)"]
    Main --> AdShield["AdShieldService (EasyList + /api/v2/zones*)"]
    Main --> DL["DownloadService + CbzWriter"]
    Main --> Store["LocalStore (AppData JSON)"]
    UI --> Shared["shared/ (types, cdn, filterEngine, ipc)"]
    Main --> Shared
```

## API v2 & CDN Discipline

- Fetches live mirror arrays from `GET /api/v2/cdn` (`i1..i4.nhentai.net` and `t1..t4.nhentai.net`).
- Always uses the exact relative `path` / `thumbnail` strings returned by API v2 (preserving transcoded paths such as `cover.webp.webp` and `2t.webp.webp`).
- Sends the official descriptive `User-Agent: NH-Reader/0.1.0 (https://nh-reader.helix-origin.club/)` and backs off cleanly on HTTP `429`.
