import type { Session } from 'electron';
import { ElectronBlocker, Request } from '@ghostery/adblocker-electron';
import type { AdShieldStats } from '../../shared/types';

const BLOCKED_HOST_PATTERNS: RegExp[] = [
  /(^|\.)exoclick\.com$/i,
  /(^|\.)exosrv\.com$/i,
  /(^|\.)juicyads\.com$/i,
  /(^|\.)trafficjunky\.net$/i,
  /(^|\.)trafficjunky\.com$/i,
  /(^|\.)trafficstars\.com$/i,
  /(^|\.)popads\.net$/i,
  /(^|\.)popcash\.net$/i,
  /(^|\.)propellerads\.com$/i,
  /(^|\.)hilltopads\.net$/i,
  /(^|\.)clickadu\.com$/i,
  /(^|\.)adspyglass\.com$/i,
  /(^|\.)a-ads\.com$/i,
  /(^|\.)doubleclick\.net$/i,
  /(^|\.)googlesyndication\.com$/i,
  /(^|\.)google-analytics\.com$/i,
  /(^|\.)googletagmanager\.com$/i,
  /(^|\.)tsyndicate\.com$/i,
  /(^|\.)realsrv\.com$/i,
  /(^|\.)magsrv\.com$/i,
  /(^|\.)pemsrv\.com$/i,
  /(^|\.)chaturbate\.com$/i,
  /(^|\.)stripchat\.com$/i,
  /(^|\.)bongacams\.com$/i,
];

const FIRST_PARTY_AD_URL_PATTERN = /^https?:\/\/(?:www\.)?nhentai\.net\/api\/v2\/zones(?:\/|\?|$)/i;

export class AdShieldService {
  private enabled = true;
  private blockedCount = 0;
  private recentDomains: string[] = [];
  private blocker: ElectronBlocker | null = null;
  private blockerLoading = false;
  private attachedSessions = new Set<Session>();
  private onUpdate?: (stats: AdShieldStats) => void;

  constructor(onUpdate?: (stats: AdShieldStats) => void) {
    this.onUpdate = onUpdate;
  }

  private recordBlock(url: string): void {
    this.blockedCount++;
    try {
      const host = new URL(url).hostname;
      const entry = FIRST_PARTY_AD_URL_PATTERN.test(url) ? `${host}/api/v2/zones` : host;
      this.recentDomains = [entry, ...this.recentDomains.filter((d) => d !== entry)].slice(0, 12);
    } catch {
      // ignore malformed URL
    }
    this.onUpdate?.(this.getStats());
  }

  isUrlBlocked(url: string): boolean {
    if (!this.enabled) return false;
    if (url.startsWith('http://localhost:') || url.startsWith('http://127.0.0.1:')) return false;
    if (FIRST_PARTY_AD_URL_PATTERN.test(url)) return true;
    try {
      const host = new URL(url).hostname;
      return BLOCKED_HOST_PATTERNS.some((rx) => rx.test(host));
    } catch {
      return false;
    }
  }

  /**
   * Attaches a single unified non-blocking `onBeforeRequest` listener (so EasyList NEVER overwrites
   * our first-party `/api/v2/zones*` hard-block rules!) plus Referer injection for nhentai CDNs.
   * EasyList + EasyPrivacy loads asynchronously in the background without blocking startup.
   */
  attachToSession(sess: Session): void {
    if (this.attachedSessions.has(sess)) return;
    this.attachedSessions.add(sess);

    sess.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (details, callback) => {
      if (!this.enabled) {
        callback({ cancel: false });
        return;
      }
      if (details.url.startsWith('http://localhost:') || details.url.startsWith('http://127.0.0.1:')) {
        callback({ cancel: false });
        return;
      }

      // 1. Custom first-party nhentai /api/v2/zones* & adult popunder hard blocks
      if (this.isUrlBlocked(details.url)) {
        this.recordBlock(details.url);
        callback({ cancel: true });
        return;
      }

      // 2. Ghostery EasyList + EasyPrivacy match (once background-loaded)
      if (this.blocker) {
        try {
          const req = Request.fromRawDetails({
            url: details.url,
            sourceUrl: details.referrer || '',
            type: details.resourceType,
          });
          if (this.blocker.match(req).match) {
            this.recordBlock(details.url);
            callback({ cancel: true });
            return;
          }
        } catch {
          // ignore parse edge case
        }
      }

      callback({ cancel: false });
    });

    sess.webRequest.onBeforeSendHeaders(
      { urls: ['https://*.nhentai.net/*', 'https://nhentai.net/*'] },
      (details, callback) => {
        const headers = { ...details.requestHeaders };
        if (!headers['Referer'] && !headers['referer']) {
          headers['Referer'] = 'https://nhentai.net/';
        }
        callback({ requestHeaders: headers });
      }
    );

    if (!this.blocker && !this.blockerLoading) {
      this.blockerLoading = true;
      void ElectronBlocker.fromPrebuiltAdsAndTracking(fetch)
        .then((engine) => {
          this.blocker = engine;
        })
        .catch(() => {
          // Offline fallback: custom hard-block rules remain active
        })
        .finally(() => {
          this.blockerLoading = false;
        });
    }
  }

  setEnabled(enabled: boolean): AdShieldStats {
    this.enabled = enabled;
    const stats = this.getStats();
    this.onUpdate?.(stats);
    return stats;
  }

  getStats(): AdShieldStats {
    return {
      enabled: this.enabled,
      blockedCount: this.blockedCount,
      recentBlockedDomains: [...this.recentDomains],
    };
  }
}
