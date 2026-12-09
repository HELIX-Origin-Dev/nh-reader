# Security Policy

## Defense-in-Depth Architecture

- **Electron Process Isolation:** Main and Renderer communicate strictly over a typed `contextBridge` (`window.nh`) with `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, and strict Content Security Policy.
- **OS-Encrypted Credential Vault:** nhentai session tokens and Personal API Keys are encrypted at rest via Electron `safeStorage` (`DPAPI` on Windows, Keychain on macOS, `libsecret` on Linux).
- **AdShield & Popup Kill:** Combines `@ghostery/adblocker-electron` (EasyList + EasyPrivacy) with first-party `/api/v2/zones*` blocking, adult popunder network rules, `setWindowOpenHandler -> deny`, and strict domain allowlists on login/Cloudflare verification modals.
- **Sanctioned Cloudflare & Login Handling:** NH Reader never attempts to bypass CAPTCHAs or Cloudflare Turnstile; users complete challenges natively inside a visible, ad-blocked Electron window.
- **Local File Protocol Isolation:** The custom `nh-local://` protocol strictly validates that requested files live inside the configured application data or download directory.
- **Privacy Controls:** SFW Cover Blur, Global Boss Key shortcut, and PBKDF2-salted Launch PIN Lock.

## Reporting a Vulnerability

Please report security issues privately via [GitHub Security Advisories](https://github.com/HELIX-Origin-Dev/nh-reader/security/advisories/new).
