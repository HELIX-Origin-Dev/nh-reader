import { DEFAULT_CDN_CONFIG, enrichDetailUrls, enrichSummaryUrls } from '../../shared/cdn';
import type {
  NhCdnConfig,
  NhComment,
  NhGalleryDetail,
  NhGalleryListResponse,
  NhGallerySummary,
  NhSortOrder,
  NhTag,
  NhTagType,
  NhUserProfile,
} from '../../shared/types';
import type { AuthService } from './authService';

const BASE_API = 'https://nhentai.net/api/v2';

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

export class CloudflareChallengeError extends Error {
  constructor() {
    super('Cloudflare verification required. Click "Verify Cloudflare" to complete the browser check.');
    this.name = 'CloudflareChallengeError';
  }
}

export class NhentaiClient {
  private auth: AuthService;
  private cdn: NhCdnConfig = DEFAULT_CDN_CONFIG;
  private cdnFetchedAt = 0;
  private cache = new Map<string, CacheEntry<unknown>>();
  private onCloudflareRequired?: () => void;

  constructor(auth: AuthService, onCloudflareRequired?: () => void) {
    this.auth = auth;
    this.onCloudflareRequired = onCloudflareRequired;
  }

  private getCached<T>(key: string): T | null {
    const hit = this.cache.get(key);
    if (!hit) return null;
    if (Date.now() > hit.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return hit.value as T;
  }

  private setCached<T>(key: string, value: T, ttlMs: number): T {
    this.cache.set(key, { value, expiresAt: Date.now() + ttlMs });
    if (this.cache.size > 300) {
      const oldest = this.cache.keys().next().value;
      if (oldest) this.cache.delete(oldest);
    }
    return value;
  }

  clearCache(): void {
    this.cache.clear();
  }

  private async requestJson<T>(endpoint: string, init: RequestInit = {}, retryRate = true): Promise<T> {
    const sess = this.auth.getSession();
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Referer: 'https://nhentai.net/',
      'User-Agent': 'NH-Reader/0.1.0 (https://nh-reader.helix-origin.club/)',
      ...((init.headers as Record<string, string>) || {}),
    };
    const authHeader = this.auth.getAuthorizationHeader();
    if (authHeader) {
      headers['Authorization'] = authHeader;
    }

    const res = await sess.fetch(`${BASE_API}${endpoint}`, {
      ...init,
      headers,
    });

    const cfMitigated = res.headers.get('cf-mitigated') || '';
    const ct = res.headers.get('content-type') || '';

    if ((res.status === 403 || res.status === 503) && (cfMitigated.includes('challenge') || ct.includes('text/html'))) {
      this.auth.setCloudflareRequired(true);
      this.onCloudflareRequired?.();
      throw new CloudflareChallengeError();
    }

    if (res.status === 429 && retryRate) {
      const retryAfterSec = Math.min(8, Math.max(1, Number(res.headers.get('retry-after') || 2)));
      await new Promise((r) => setTimeout(r, retryAfterSec * 1000));
      return this.requestJson<T>(endpoint, init, false);
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`nhentai API ${res.status}: ${text.slice(0, 200) || res.statusText}`);
    }

    this.auth.setCloudflareRequired(false);
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  async getCdn(): Promise<NhCdnConfig> {
    if (Date.now() - this.cdnFetchedAt < 6 * 3600 * 1000 && this.cdn.image_servers.length > 0) {
      return this.cdn;
    }
    try {
      const fresh = await this.requestJson<NhCdnConfig>('/cdn');
      if (Array.isArray(fresh.image_servers) && fresh.image_servers.length > 0) {
        this.cdn = fresh;
        this.cdnFetchedAt = Date.now();
      }
    } catch {
      // keep default mirrors
    }
    return this.cdn;
  }

  async getPopular(): Promise<NhGallerySummary[]> {
    const key = 'popular';
    const cached = this.getCached<NhGallerySummary[]>(key);
    if (cached) return cached;
    const cdn = await this.getCdn();
    const list = await this.requestJson<NhGallerySummary[]>('/galleries/popular');
    const enriched = (Array.isArray(list) ? list : []).map((g) => enrichSummaryUrls(g, cdn));
    return this.setCached(key, enriched, 2 * 60 * 1000);
  }

  async getLatest(page = 1): Promise<NhGalleryListResponse> {
    const key = `latest:${page}`;
    const cached = this.getCached<NhGalleryListResponse>(key);
    if (cached) return cached;
    const cdn = await this.getCdn();
    const data = await this.requestJson<NhGalleryListResponse>(`/galleries?page=${Math.max(1, page)}`);
    const out: NhGalleryListResponse = {
      ...data,
      result: (data.result || []).map((g) => enrichSummaryUrls(g, cdn)),
    };
    return this.setCached(key, out, 60 * 1000);
  }

  async search(query: string, sort: NhSortOrder = 'date', page = 1): Promise<NhGalleryListResponse> {
    const clean = query.trim();
    if (!clean) return this.getLatest(page);
    const key = `search:${clean}:${sort}:${page}`;
    const cached = this.getCached<NhGalleryListResponse>(key);
    if (cached) return cached;

    const cdn = await this.getCdn();
    const qs = new URLSearchParams({
      query: clean,
      sort,
      page: String(Math.max(1, page)),
    });
    const data = await this.requestJson<NhGalleryListResponse>(`/search?${qs.toString()}`);
    const out: NhGalleryListResponse = {
      ...data,
      result: (data.result || []).map((g) => enrichSummaryUrls(g, cdn)),
    };
    return this.setCached(key, out, 60 * 1000);
  }

  async getTagged(tagId: number, sort: NhSortOrder = 'date', page = 1): Promise<NhGalleryListResponse> {
    const key = `tagged:${tagId}:${sort}:${page}`;
    const cached = this.getCached<NhGalleryListResponse>(key);
    if (cached) return cached;
    const cdn = await this.getCdn();
    const qs = new URLSearchParams({
      tag_id: String(tagId),
      sort,
      page: String(Math.max(1, page)),
    });
    const data = await this.requestJson<NhGalleryListResponse>(`/galleries/tagged?${qs.toString()}`);
    const out: NhGalleryListResponse = {
      ...data,
      result: (data.result || []).map((g) => enrichSummaryUrls(g, cdn)),
    };
    return this.setCached(key, out, 60 * 1000);
  }

  async getGallery(id: number): Promise<NhGalleryDetail> {
    const key = `gallery:${id}`;
    const cached = this.getCached<NhGalleryDetail>(key);
    if (cached) return cached;
    const cdn = await this.getCdn();
    const [raw, favStatus] = await Promise.all([
      this.requestJson<NhGalleryDetail>(`/galleries/${id}`),
      this.auth.getAuthorizationHeader()
        ? this.requestJson<{ favorited?: boolean }>(`/galleries/${id}/favorite`).catch(() => null)
        : Promise.resolve(null),
    ]);
    const enriched = enrichDetailUrls(
      {
        ...raw,
        is_favorited: favStatus ? Boolean(favStatus.favorited) : raw.is_favorited,
      },
      cdn
    );
    return this.setCached(key, enriched, 5 * 60 * 1000);
  }

  async getRelated(id: number): Promise<NhGallerySummary[]> {
    const key = `related:${id}`;
    const cached = this.getCached<NhGallerySummary[]>(key);
    if (cached) return cached;
    const cdn = await this.getCdn();
    const raw = await this.requestJson<{ result?: NhGallerySummary[] } | NhGallerySummary[]>(`/galleries/${id}/related`);
    const list = Array.isArray(raw) ? raw : raw.result || [];
    const enriched = list.map((g) => enrichSummaryUrls(g, cdn));
    return this.setCached(key, enriched, 5 * 60 * 1000);
  }

  async getComments(id: number, page = 1): Promise<NhComment[]> {
    const raw = await this.requestJson<{ result?: NhComment[] } | NhComment[]>(
      `/galleries/${id}/comments?page=${Math.max(1, page)}&per_page=30`
    );
    return Array.isArray(raw) ? raw : raw.result || [];
  }

  async getRandom(): Promise<NhGalleryDetail> {
    const cdn = await this.getCdn();
    const raw = await this.requestJson<NhGalleryDetail | { id: number }>('/galleries/random');
    if ('pages' in raw && Array.isArray(raw.pages)) {
      return enrichDetailUrls(raw, cdn);
    }
    return this.getGallery(raw.id);
  }

  async autocompleteTags(query: string, type: NhTagType | null = null, limit = 15): Promise<NhTag[]> {
    const raw = await this.requestJson<{ result?: NhTag[] } | NhTag[]>('/tags/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: type || null,
        query: query.trim() || null,
        limit: Math.min(50, Math.max(1, limit)),
      }),
    });
    return Array.isArray(raw) ? raw : raw.result || [];
  }

  async getTagsByType(tagType: NhTagType, sort: 'popular' | 'name' = 'popular', page = 1): Promise<NhTag[]> {
    const key = `tags:${tagType}:${sort}:${page}`;
    const cached = this.getCached<NhTag[]>(key);
    if (cached) return cached;
    const raw = await this.requestJson<{ result?: NhTag[] } | NhTag[]>(
      `/tags/${tagType}?sort=${sort}&page=${Math.max(1, page)}&per_page=50`
    );
    const list = Array.isArray(raw) ? raw : raw.result || [];
    return this.setCached(key, list, 10 * 60 * 1000);
  }

  async getTagsByIds(ids: number[]): Promise<NhTag[]> {
    const clean = Array.from(new Set(ids.filter((n) => n > 0))).slice(0, 100);
    if (clean.length === 0) return [];
    const raw = await this.requestJson<{ result?: NhTag[] } | NhTag[]>(`/tags/ids?ids=${clean.join(',')}`);
    return Array.isArray(raw) ? raw : raw.result || [];
  }

  async getCurrentUser(): Promise<NhUserProfile | null> {
    try {
      return await this.requestJson<NhUserProfile>('/user');
    } catch {
      return null;
    }
  }

  async getAccountFavorites(page = 1, query = ''): Promise<NhGalleryListResponse> {
    const cdn = await this.getCdn();
    const qs = new URLSearchParams({ page: String(Math.max(1, page)) });
    if (query.trim()) qs.set('q', query.trim());
    const data = await this.requestJson<NhGalleryListResponse>(`/favorites?${qs.toString()}`);
    return {
      ...data,
      result: (data.result || []).map((g) => enrichSummaryUrls(g, cdn)),
    };
  }

  async toggleAccountFavorite(galleryId: number, favorite: boolean): Promise<boolean> {
    await this.requestJson(`/galleries/${galleryId}/favorite`, {
      method: favorite ? 'POST' : 'DELETE',
    });
    this.cache.delete(`gallery:${galleryId}`);
    return favorite;
  }

  async getAccountBlacklistIds(): Promise<number[]> {
    try {
      const raw = await this.requestJson<{ ids?: number[] } | number[]>('/blacklist/ids');
      const ids = Array.isArray(raw) ? raw : raw.ids || [];
      this.auth.setAccountBlacklistIds(ids);
      return ids;
    } catch {
      return [];
    }
  }

  async getAccountBlacklistTags(): Promise<NhTag[]> {
    const raw = await this.requestJson<{ tags?: NhTag[]; result?: NhTag[] } | NhTag[]>('/blacklist');
    const tags = Array.isArray(raw) ? raw : raw.tags || raw.result || [];
    this.auth.setAccountBlacklistIds(tags.map((t) => t.id));
    return tags;
  }

  async updateAccountBlacklist(added: number[], removed: number[]): Promise<number[]> {
    await this.requestJson('/blacklist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ added, removed }),
    });
    return this.getAccountBlacklistIds();
  }
}
