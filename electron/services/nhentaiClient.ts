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
import { PersistentCache, hashCacheKeyPart, type CacheTtl } from './apiCache';

const BASE_API = 'https://nhentai.net/api/v2';

/**
 * Per-resource TTLs: short memory windows for list churn, longer disk
 * windows so pages survive restarts. Gallery detail and tags are
 * near-immutable; latest/search churn quickly on disk too.
 */
const TTL_POPULAR: CacheTtl = { memoryTtlMs: 2 * 60_000, diskTtlMs: 60 * 60_000 };
const TTL_LIST: CacheTtl = { memoryTtlMs: 60_000, diskTtlMs: 30 * 60_000 };
const TTL_GALLERY: CacheTtl = { memoryTtlMs: 5 * 60_000, diskTtlMs: 24 * 60 * 60_000 };
const TTL_RELATED: CacheTtl = { memoryTtlMs: 5 * 60_000, diskTtlMs: 6 * 60 * 60_000 };
const TTL_TAGS: CacheTtl = { memoryTtlMs: 10 * 60_000, diskTtlMs: 24 * 60 * 60_000 };
const TTL_COMMENTS: CacheTtl = { memoryTtlMs: 2 * 60_000, diskTtlMs: 30 * 60_000 };
const TTL_AUTOCOMPLETE: CacheTtl = { memoryTtlMs: 2 * 60_000, diskTtlMs: 60 * 60_000 };
const TTL_ACCOUNT: CacheTtl = { memoryTtlMs: 2 * 60_000, diskTtlMs: 15 * 60_000 };
const TTL_CDN: CacheTtl = { memoryTtlMs: 6 * 60 * 60_000, diskTtlMs: 24 * 60 * 60_000 };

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
  private cache: PersistentCache | null;
  private inflight = new Map<string, Promise<unknown>>();
  private onCloudflareRequired?: () => void;

  constructor(auth: AuthService, onCloudflareRequired?: () => void, cache?: PersistentCache | null) {
    this.auth = auth;
    this.onCloudflareRequired = onCloudflareRequired;
    this.cache = cache ?? null;
  }

  /** Short hash scoping account-dependent entries to the signed-in user. */
  private scopeKey(): string {
    return hashCacheKeyPart(String(this.auth.getState().user?.id || 0));
  }

  private async cachedCall<T>(
    key: string,
    ttl: CacheTtl,
    producer: () => Promise<T>,
    shouldCache: (result: T) => boolean = () => true
  ): Promise<T> {
    if (this.cache) {
      const hit = this.cache.get<T>(key);
      if (hit !== null) return hit;
    }
    const pending = this.inflight.get(key);
    if (pending) return pending as Promise<T>;
    const promise = (async () => {
      const result = await producer();
      if (this.cache && shouldCache(result)) {
        this.cache.set(key, result, ttl);
      }
      return result;
    })().finally(() => {
      this.inflight.delete(key);
    });
    this.inflight.set(key, promise as Promise<unknown>);
    return promise;
  }

  clearCache(): void {
    this.cache?.clear();
    this.inflight.clear();
  }

  getCacheStats(): { entries: number; bytes: number } {
    return this.cache?.stats() ?? { entries: 0, bytes: 0 };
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
    const persisted = this.cache?.get<NhCdnConfig>('cdn');
    if (persisted && Array.isArray(persisted.image_servers) && persisted.image_servers.length > 0) {
      this.cdn = persisted;
      this.cdnFetchedAt = Date.now();
      return persisted;
    }
    try {
      const fresh = await this.requestJson<NhCdnConfig>('/cdn');
      if (Array.isArray(fresh.image_servers) && fresh.image_servers.length > 0) {
        this.cdn = fresh;
        this.cdnFetchedAt = Date.now();
        this.cache?.set('cdn', fresh, TTL_CDN);
      }
    } catch {
      // keep default mirrors
    }
    return this.cdn;
  }

  async getPopular(): Promise<NhGallerySummary[]> {
    return this.cachedCall('popular', TTL_POPULAR, async () => {
      const cdn = await this.getCdn();
      const list = await this.requestJson<NhGallerySummary[]>('/galleries/popular');
      return (Array.isArray(list) ? list : []).map((g) => enrichSummaryUrls(g, cdn));
    });
  }

  async getLatest(page = 1): Promise<NhGalleryListResponse> {
    return this.cachedCall(`latest:${page}`, TTL_LIST, async () => {
      const cdn = await this.getCdn();
      const data = await this.requestJson<NhGalleryListResponse>(`/galleries?page=${Math.max(1, page)}`);
      return {
        ...data,
        result: (data.result || []).map((g) => enrichSummaryUrls(g, cdn)),
      };
    });
  }

  async search(query: string, sort: NhSortOrder = 'date', page = 1): Promise<NhGalleryListResponse> {
    const clean = query.trim();
    if (!clean) return this.getLatest(page);
    return this.cachedCall(`search:${clean}:${sort}:${page}`, TTL_LIST, async () => {
      const cdn = await this.getCdn();
      const qs = new URLSearchParams({
        query: clean,
        sort,
        page: String(Math.max(1, page)),
      });
      const data = await this.requestJson<NhGalleryListResponse>(`/search?${qs.toString()}`);
      return {
        ...data,
        result: (data.result || []).map((g) => enrichSummaryUrls(g, cdn)),
      };
    });
  }

  async getTagged(tagId: number, sort: NhSortOrder = 'date', page = 1): Promise<NhGalleryListResponse> {
    return this.cachedCall(`tagged:${tagId}:${sort}:${page}`, TTL_LIST, async () => {
      const cdn = await this.getCdn();
      const qs = new URLSearchParams({
        tag_id: String(tagId),
        sort,
        page: String(Math.max(1, page)),
      });
      const data = await this.requestJson<NhGalleryListResponse>(`/galleries/tagged?${qs.toString()}`);
      return {
        ...data,
        result: (data.result || []).map((g) => enrichSummaryUrls(g, cdn)),
      };
    });
  }

  async getGallery(id: number): Promise<NhGalleryDetail> {
    // Scoped by user: is_favorited/subscription state differs per account.
    return this.cachedCall(`gallery:${id}:${this.scopeKey()}`, TTL_GALLERY, async () => {
      const cdn = await this.getCdn();
      const [raw, favStatus] = await Promise.all([
        this.requestJson<NhGalleryDetail>(`/galleries/${id}`),
        this.auth.getAuthorizationHeader()
          ? this.requestJson<{ favorited?: boolean }>(`/galleries/${id}/favorite`).catch(() => null)
          : Promise.resolve(null),
      ]);
      return enrichDetailUrls(
        {
          ...raw,
          is_favorited: favStatus ? Boolean(favStatus.favorited) : raw.is_favorited,
        },
        cdn
      );
    });
  }

  async getRelated(id: number): Promise<NhGallerySummary[]> {
    return this.cachedCall(`related:${id}`, TTL_RELATED, async () => {
      const cdn = await this.getCdn();
      const raw = await this.requestJson<{ result?: NhGallerySummary[] } | NhGallerySummary[]>(`/galleries/${id}/related`);
      const list = Array.isArray(raw) ? raw : raw.result || [];
      return list.map((g) => enrichSummaryUrls(g, cdn));
    });
  }

  async getComments(id: number, page = 1): Promise<NhComment[]> {
    return this.cachedCall(`comments:${id}:${page}`, TTL_COMMENTS, async () => {
      const raw = await this.requestJson<{ result?: NhComment[] } | NhComment[]>(
        `/galleries/${id}/comments?page=${Math.max(1, page)}&per_page=30`
      );
      return Array.isArray(raw) ? raw : raw.result || [];
    });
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
    const cleanQuery = query.trim();
    const cleanLimit = Math.min(50, Math.max(1, limit));
    return this.cachedCall(`tags-ac:${type || ''}:${cleanQuery.toLowerCase()}:${cleanLimit}`, TTL_AUTOCOMPLETE, async () => {
      const raw = await this.requestJson<{ result?: NhTag[] } | NhTag[]>('/tags/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: type || null,
          query: cleanQuery || null,
          limit: cleanLimit,
        }),
      });
      return Array.isArray(raw) ? raw : raw.result || [];
    });
  }

  async getTagsByType(tagType: NhTagType, sort: 'popular' | 'name' = 'popular', page = 1): Promise<NhTag[]> {
    return this.cachedCall(`tags:${tagType}:${sort}:${page}`, TTL_TAGS, async () => {
      const raw = await this.requestJson<{ result?: NhTag[] } | NhTag[]>(
        `/tags/${tagType}?sort=${sort}&page=${Math.max(1, page)}&per_page=50`
      );
      return Array.isArray(raw) ? raw : raw.result || [];
    });
  }

  async getTagsByIds(ids: number[]): Promise<NhTag[]> {
    const clean = Array.from(new Set(ids.filter((n) => n > 0))).slice(0, 100);
    if (clean.length === 0) return [];
    return this.cachedCall(`tags-ids:${clean.join(',')}`, TTL_TAGS, async () => {
      const raw = await this.requestJson<{ result?: NhTag[] } | NhTag[]>(`/tags/ids?ids=${clean.join(',')}`);
      return Array.isArray(raw) ? raw : raw.result || [];
    });
  }

  async getCurrentUser(): Promise<NhUserProfile | null> {
    try {
      return await this.requestJson<NhUserProfile>('/user');
    } catch {
      return null;
    }
  }

  async getAccountFavorites(page = 1, query = ''): Promise<NhGalleryListResponse> {
    const cleanQuery = query.trim();
    return this.cachedCall(`favs:${this.scopeKey()}:${page}:${cleanQuery}`, TTL_ACCOUNT, async () => {
      const cdn = await this.getCdn();
      const qs = new URLSearchParams({ page: String(Math.max(1, page)) });
      if (cleanQuery) qs.set('q', cleanQuery);
      const data = await this.requestJson<NhGalleryListResponse>(`/favorites?${qs.toString()}`);
      return {
        ...data,
        result: (data.result || []).map((g) => enrichSummaryUrls(g, cdn)),
      };
    });
  }

  async toggleAccountFavorite(galleryId: number, favorite: boolean): Promise<boolean> {
    await this.requestJson(`/galleries/${galleryId}/favorite`, {
      method: favorite ? 'POST' : 'DELETE',
    });
    this.cache?.delete(`gallery:${galleryId}:${this.scopeKey()}`);
    this.cache?.deleteByPrefix(`favs:${this.scopeKey()}:`);
    return favorite;
  }

  async getAccountBlacklistIds(): Promise<number[]> {
    try {
      const ids = await this.cachedCall(`blacklist-ids:${this.scopeKey()}`, TTL_ACCOUNT, async () => {
        const raw = await this.requestJson<{ ids?: number[] } | number[]>('/blacklist/ids');
        return Array.isArray(raw) ? raw : raw.ids || [];
      });
      this.auth.setAccountBlacklistIds(ids);
      return ids;
    } catch {
      return [];
    }
  }

  async getAccountBlacklistTags(): Promise<NhTag[]> {
    const tags = await this.cachedCall(`blacklist-tags:${this.scopeKey()}`, TTL_ACCOUNT, async () => {
      const raw = await this.requestJson<{ tags?: NhTag[]; result?: NhTag[] } | NhTag[]>('/blacklist');
      return Array.isArray(raw) ? raw : raw.tags || raw.result || [];
    });
    this.auth.setAccountBlacklistIds(tags.map((t) => t.id));
    return tags;
  }

  async updateAccountBlacklist(added: number[], removed: number[]): Promise<number[]> {
    await this.requestJson('/blacklist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ added, removed }),
    });
    this.cache?.delete(`blacklist-ids:${this.scopeKey()}`);
    this.cache?.delete(`blacklist-tags:${this.scopeKey()}`);
    return this.getAccountBlacklistIds();
  }
}
