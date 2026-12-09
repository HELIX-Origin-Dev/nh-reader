import { BrowserWindow, safeStorage, session } from 'electron';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import type { AuthState, NhUserProfile } from '../../shared/types';
import type { AdShieldService } from './adblocker';

export const NH_PARTITION = 'persist:nhentai';
export const NH_API_KEYS_URL = 'https://nhentai.net/user/settings#apikeys';

interface VaultPayload {
  method: 'none' | 'apikey';
  apiKey?: string;
}

interface EncryptedVaultFile {
  encrypted: boolean;
  data: string;
}

export class AuthService {
  private vaultFile: string;
  private adShield: AdShieldService;
  private appIcon?: string;
  private vault: VaultPayload = { method: 'none' };
  private user: NhUserProfile | null = null;
  private accountBlacklistIds: number[] = [];
  private cloudflareRequired = false;
  private onStateChanged?: (state: AuthState) => void;

  constructor(
    vaultFile: string,
    adShield: AdShieldService,
    appIcon?: string,
    onStateChanged?: (state: AuthState) => void
  ) {
    this.vaultFile = vaultFile;
    this.adShield = adShield;
    this.appIcon = appIcon;
    this.onStateChanged = onStateChanged;
    this.loadVault();
  }

  getSession() {
    return session.fromPartition(NH_PARTITION);
  }

  private loadVault(): void {
    try {
      if (!fs.existsSync(this.vaultFile)) return;
      const parsed = JSON.parse(fs.readFileSync(this.vaultFile, 'utf8')) as EncryptedVaultFile;
      let rawJson: string;
      if (parsed.encrypted && safeStorage.isEncryptionAvailable()) {
        rawJson = safeStorage.decryptString(Buffer.from(parsed.data, 'base64'));
      } else {
        rawJson = Buffer.from(parsed.data, 'base64').toString('utf8');
      }
      const candidate = JSON.parse(rawJson) as { method?: string; apiKey?: string };
      if (candidate.method === 'apikey' && candidate.apiKey) {
        this.vault = { method: 'apikey', apiKey: candidate.apiKey };
      } else {
        this.vault = { method: 'none' };
      }
    } catch {
      this.vault = { method: 'none' };
    }
  }

  private saveVault(): void {
    const json = JSON.stringify(this.vault);
    let payload: EncryptedVaultFile;
    if (safeStorage.isEncryptionAvailable()) {
      payload = { encrypted: true, data: safeStorage.encryptString(json).toString('base64') };
    } else {
      payload = { encrypted: false, data: Buffer.from(json, 'utf8').toString('base64') };
    }
    void fsp.writeFile(this.vaultFile, JSON.stringify(payload, null, 2), 'utf8').catch(() => {});
  }

  getAuthorizationHeader(): string | null {
    if (this.vault.method === 'apikey' && this.vault.apiKey) {
      return `Key ${this.vault.apiKey}`;
    }
    return null;
  }

  setCloudflareRequired(required: boolean): void {
    if (this.cloudflareRequired !== required) {
      this.cloudflareRequired = required;
      this.emitState();
    }
  }

  setUserProfile(user: NhUserProfile | null): void {
    this.user = user;
    this.emitState();
  }

  setAccountBlacklistIds(ids: number[]): void {
    this.accountBlacklistIds = Array.from(new Set(ids.filter((n) => typeof n === 'number' && n > 0)));
    this.emitState();
  }

  getState(): AuthState {
    return {
      isAuthenticated: Boolean(this.getAuthorizationHeader() && this.user),
      method: this.vault.method,
      user: this.user,
      accountBlacklistIds: [...this.accountBlacklistIds],
      cloudflareRequired: this.cloudflareRequired,
    };
  }

  private emitState(): void {
    this.onStateChanged?.(this.getState());
  }

  async loginWithApiKey(apiKey: string, fetchProfile: () => Promise<NhUserProfile | null>): Promise<AuthState> {
    const clean = apiKey.trim().replace(/^Key\s+/i, '');
    if (!clean) throw new Error('API key cannot be empty.');
    const prev = { ...this.vault };
    this.vault = { method: 'apikey', apiKey: clean };
    const profile = await fetchProfile();
    if (!profile) {
      this.vault = prev;
      throw new Error('Could not verify API key against nhentai.net/api/v2/user.');
    }
    this.saveVault();
    this.user = profile;
    this.emitState();
    return this.getState();
  }

  /**
   * Opens a clean, ad-blocked Cloudflare verification window to https://nhentai.net/
   * so the user can pass Cloudflare Turnstile/JS challenge manually. Auto-closes once verified.
   */
  async openCloudflareVerifyWindow(parent: BrowserWindow | null): Promise<{ verified: boolean }> {
    const sess = this.getSession();
    this.adShield.attachToSession(sess);

    return new Promise((resolve) => {
      const win = new BrowserWindow({
        width: 580,
        height: 680,
        parent: parent || undefined,
        modal: Boolean(parent),
        title: 'Cloudflare Verification — NH Reader',
        icon: this.appIcon,
        autoHideMenuBar: true,
        backgroundColor: '#0e1018',
        webPreferences: {
          session: sess,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });

      let settled = false;
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

      const checkReady = async () => {
        if (settled || win.isDestroyed()) return;
        try {
          const res = await sess.fetch('https://nhentai.net/api/v2/cdn', {
            headers: { Accept: 'application/json' },
          });
          if (res.ok) {
            settled = true;
            this.cloudflareRequired = false;
            this.emitState();
            if (!win.isDestroyed()) win.close();
            resolve({ verified: true });
          }
        } catch {
          // waiting for user to finish challenge
        }
      };

      const timer = setInterval(() => {
        void checkReady();
      }, 1500);

      win.on('closed', () => {
        clearInterval(timer);
        if (!settled) {
          settled = true;
          resolve({ verified: !this.cloudflareRequired });
        }
      });

      void win.loadURL('https://nhentai.net/');
    });
  }

  async logout(): Promise<AuthState> {
    this.vault = { method: 'none' };
    this.user = null;
    this.accountBlacklistIds = [];
    try {
      await fsp.rm(this.vaultFile, { force: true });
    } catch {
      // ignore missing file
    }
    this.emitState();
    return this.getState();
  }
}
