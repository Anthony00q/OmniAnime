import { ProviderReadCache } from '../ProviderReadCache';
import {
  AnimeSearchResult,
  AnimeDetails,
  DownloadLink,
  HomeEpisode,
  CatalogFilters,
  CatalogFiltersData,
  ScheduleData,
  AnimeLanguage,
  EpisodeAvailability,
} from '../../../types/anime';
import { AnimeProvider, type ProviderModule, type ProviderReadOptions } from '../AnimeProvider';
import { isEpisodeNumber } from '../../../utils/episodeNumber';
import { noopScopedLogger, type ScopedLogger } from '../../logging/AppLogger';
import type { OutboundClient } from '../../../utils/security/outboundPolicy';
import {
  AV1_BASE_URL,
  av1CatalogPageUrl,
  av1CatalogUrl,
  av1EpisodeUrl,
  av1MediaUrl,
  av1ScheduleUrl,
  av1SearchUrl,
  createAv1Client,
} from './client';
import {
  extractResultsContent,
  parseAv1Details,
  parseAv1Filters,
  parseAv1HomeRaw,
  parseAv1LinkEntries,
  parseAv1AvailabilityEntries,
  parseAv1ResultBlocks,
  parseAv1Schedule,
  parseCatalogFallback,
  parseCategoryDict,
} from './parser';
import { mapAv1Details, mapAv1DownloadLinks, mapAv1FiltersData, mapAv1HomeEpisode, mapAv1SearchResult } from './mapper';
import { normalizeServerName, SERVER_CANDIDATES_ANIMEAV1 } from '../../../utils/serverUtils';
import { errorDetailForLog } from '../../../utils/logging/redactLog';
import { isProviderCancellation, ProviderRequestError, ProviderRequestGuard } from '../ProviderRequestGuard';

const unreadable = () => new ProviderRequestError({ provider: 'animeav1', kind: 'unreadable' });
type AvailabilityResult = EpisodeAvailability | ProviderRequestError;

export class AnimeAV1Provider implements AnimeProvider {
  private readonly logger: ScopedLogger;
  constructor(options?: { logger?: ScopedLogger }) {
    this.logger = options?.logger ?? noopScopedLogger;
  }
  get id() {
    return 'animeav1';
  }
  get name() {
    return 'AnimeAV1';
  }

  private readonly guard = new ProviderRequestGuard('animeav1');
  private client: OutboundClient = createAv1Client(this.guard);

  getCooldown() {
    return this.guard.cooldown;
  }
  private homeRequest = 0;
  private scheduleRequest = 0;
  private readonly availabilityCache = new Map<string, { state: EpisodeAvailability; expires: number }>();
  private readonly availabilityRequests = new Map<
    string,
    {
      controller: AbortController;
      promise: Promise<AvailabilityResult>;
      consumers: number;
    }
  >();

  private cache: {
    home: { data: HomeEpisode[]; timestamp: number } | null;
    schedule: { data: ScheduleData; timestamp: number } | null;
  } = {
    home: null,
    schedule: null,
  };
  private readonly catalogCache = new ProviderReadCache<AnimeSearchResult[]>(
    5 * 60_000,
    20,
    (results) => results.length > 0,
  );
  private readonly filtersCache = new ProviderReadCache<CatalogFiltersData>(
    60 * 60_000,
    1,
    (data) => data.categories.length > 0 || data.genres.length > 0,
  );
  private readonly directoryRead = new ProviderReadCache<string>(0, 0, () => false);

  private readonly CACHE_TTL = {
    home: 2 * 60 * 1000, // 2m
    schedule: 30 * 60 * 1000, // 30m
  };

  async getHome(force = false, signal?: AbortSignal): Promise<HomeEpisode[]> {
    const now = Date.now();
    if (!force && this.cache.home && now - this.cache.home.timestamp < this.CACHE_TTL.home) {
      return this.cache.home.data;
    }

    const request = ++this.homeRequest;
    try {
      const r = await this.client.get(AV1_BASE_URL, { signal });
      const rows = parseAv1HomeRaw(r.data);
      if (rows === null) throw unreadable();
      const eps: HomeEpisode[] = [];
      const seen = new Set<string>();
      for (const raw of rows) {
        const key = `${raw.slug}-${raw.episode}`;
        if (seen.has(key)) continue;
        seen.add(key);
        eps.push(mapAv1HomeEpisode(raw));
        if (eps.length >= 24) break;
      }

      if (request === this.homeRequest) {
        this.cache.home = { data: eps, timestamp: Date.now() };
      }
      return eps;
    } catch (e) {
      this.logger.error('animeav1 home: ' + errorDetailForLog(e));
      throw e;
    }
  }

  async getSchedule(force = false, options?: ProviderReadOptions): Promise<ScheduleData | null> {
    const now = Date.now();
    if (!force && this.cache.schedule && now - this.cache.schedule.timestamp < this.CACHE_TTL.schedule) {
      return this.cache.schedule.data;
    }
    const request = ++this.scheduleRequest;
    try {
      const r = await this.client.get(av1ScheduleUrl());
      const data = parseAv1Schedule(r.data);
      if (!data) throw unreadable();
      if (data && request === this.scheduleRequest) this.cache.schedule = { data, timestamp: Date.now() };
      return data;
    } catch (e) {
      this.logger.error('animeav1 schedule: ' + errorDetailForLog(e));
      if (options?.strict) throw e;
      return null;
    }
  }

  private readDirectory(force: boolean): Promise<string> {
    const url = av1CatalogPageUrl();
    return this.directoryRead.read(url, force, async () => (await this.client.get<string>(url)).data);
  }

  async getFiltersData(force = false, options?: ProviderReadOptions): Promise<CatalogFiltersData> {
    try {
      return await this.filtersCache.read('directory', force, async () => {
        const filters = mapAv1FiltersData(parseAv1Filters(await this.readDirectory(force)));
        if (!filters.categories.length && !filters.genres.length && !filters.years.length) {
          throw unreadable();
        }
        return filters;
      });
    } catch (e) {
      this.logger.error('animeav1 filters: ' + errorDetailForLog(e));
      if (options?.strict) throw e;
      return { categories: [], genres: [], years: [] };
    }
  }

  async getCatalog(
    filters: CatalogFilters = {},
    force = false,
    options?: ProviderReadOptions,
  ): Promise<AnimeSearchResult[]> {
    try {
      const url = av1CatalogUrl(filters);
      return await this.catalogCache.read(url, force, async () => {
        const html =
          url === av1CatalogPageUrl() ? await this.readDirectory(force) : (await this.client.get<string>(url)).data;
        let results: AnimeSearchResult[] = [];
        const content = extractResultsContent(html);
        if (content !== null) {
          try {
            const catDict = parseCategoryDict(html);
            results = parseAv1ResultBlocks(content).map((raw) => mapAv1SearchResult(raw, catDict));
          } catch (e) {
            this.logger.error('animeav1 parse svelte: ' + errorDetailForLog(e));
          }
        }
        if (results.length || content?.trim() === '') return results;
        const fallback = parseCatalogFallback(html, this.logger);
        if (!fallback.length) throw unreadable();
        return fallback;
      });
    } catch (e) {
      this.logger.error('animeav1 catalog: ' + errorDetailForLog(e));
      if (options?.strict) throw e;
      return [];
    }
  }

  async search(query: string, options?: { strict?: boolean; signal?: AbortSignal }): Promise<AnimeSearchResult[]> {
    try {
      const r = await this.client.get(av1SearchUrl(query), { signal: options?.signal });
      const html = r.data;
      const content = extractResultsContent(html);
      if (content === null) {
        const fallback = parseCatalogFallback(html, this.logger);
        if (fallback.length || !options?.strict) return fallback;
        throw unreadable();
      }
      const results = parseAv1ResultBlocks(content);
      if (!results.length && content.trim() && options?.strict) {
        const fallback = parseCatalogFallback(html, this.logger);
        if (fallback.length) return fallback;
        throw unreadable();
      }
      return results.map((raw) => mapAv1SearchResult(raw, {}));
    } catch (error: unknown) {
      if (isProviderCancellation(error)) return [];
      this.logger.error('animeav1 search: ' + errorDetailForLog(error));
      if (options?.strict) throw error;
      return [];
    }
  }

  async getDetails(slug: string, options?: ProviderReadOptions): Promise<AnimeDetails | null> {
    if (!/^[a-z0-9_-]+$/i.test(slug)) return null;
    try {
      const response = await this.client.get(av1MediaUrl(slug));
      const raw = parseAv1Details(response.data, slug);
      if (!raw) throw unreadable();
      return mapAv1Details(raw, slug);
    } catch (error) {
      this.logger.error('animeav1 details: ' + errorDetailForLog(error));
      if (options?.strict) throw error;
      return null;
    }
  }

  async getLinks(
    slug: string,
    ep: number,
    lang: 'SUB' | 'DUB' = 'SUB',
    signal?: AbortSignal,
    options?: ProviderReadOptions,
  ): Promise<DownloadLink[]> {
    if (!/^[a-z0-9][a-z0-9-]*$/i.test(slug) || !isEpisodeNumber(ep) || ep <= 0 || (lang !== 'SUB' && lang !== 'DUB'))
      return [];
    try {
      const r = await this.client.get(av1EpisodeUrl(slug, ep), { signal });
      if (options?.strict) {
        const raw = parseAv1AvailabilityEntries(r.data, lang);
        if (!raw) throw unreadable();
        return mapAv1DownloadLinks(raw, lang);
      }
      return mapAv1DownloadLinks(parseAv1LinkEntries(r.data, lang), lang);
    } catch (error) {
      if (isProviderCancellation(error)) return [];
      this.logger.error('animeav1 links: ' + errorDetailForLog(error));
      if (options?.strict) throw error;
      return [];
    }
  }

  async getEpisodeAvailability(
    slug: string,
    ep: number,
    lang: AnimeLanguage,
    signal?: AbortSignal,
    options?: ProviderReadOptions,
  ): Promise<EpisodeAvailability> {
    if (signal?.aborted || !/^[a-z0-9][a-z0-9-]*$/i.test(slug) || !isEpisodeNumber(ep) || ep <= 0) return 'error';
    const key = `${slug}|${ep}|${lang}`;
    const cached = this.availabilityCache.get(key);
    if (cached && cached.expires > Date.now()) return cached.state;
    let request = this.availabilityRequests.get(key);
    if (request?.controller.signal.aborted) request = undefined;
    if (!request) {
      const controller = new AbortController();
      const entry = { controller, consumers: 0, promise: Promise.resolve<AvailabilityResult>('error') };
      entry.promise = (async (): Promise<AvailabilityResult> => {
        try {
          const { data: html } = await this.client.get(av1EpisodeUrl(slug, ep), { signal: controller.signal });
          if (controller.signal.aborted) return 'error';
          if (typeof html !== 'string') return unreadable();
          const raw = parseAv1AvailabilityEntries(html, lang);
          if (raw === null) return unreadable();
          const links = mapAv1DownloadLinks(raw, lang);
          const supported = links.some((link) =>
            (SERVER_CANDIDATES_ANIMEAV1 as readonly string[]).includes(normalizeServerName(link.server)),
          );
          const state: EpisodeAvailability = supported
            ? 'available'
            : raw.some((link) => !!link.url)
              ? 'unsupported'
              : 'unavailable';
          this.availabilityCache.delete(key);
          this.availabilityCache.set(key, { state, expires: Date.now() + (state === 'available' ? 30 : 5) * 60_000 });
          if (this.availabilityCache.size > 512)
            this.availabilityCache.delete(this.availabilityCache.keys().next().value!);
          return state;
        } catch (error) {
          return error instanceof ProviderRequestError ? error : 'error';
        } finally {
          if (this.availabilityRequests.get(key) === entry) this.availabilityRequests.delete(key);
        }
      })();
      this.availabilityRequests.set(key, entry);
      request = entry;
    }
    const shared = request;
    shared.consumers++;
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (state: AvailabilityResult) => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener('abort', abort);
        if (--shared.consumers === 0) shared.controller.abort();
        if (state instanceof ProviderRequestError && options?.strict) reject(state);
        else resolve(typeof state === 'string' ? state : 'error');
      };
      const abort = () => finish('error');
      signal?.addEventListener('abort', abort, { once: true });
      void shared.promise.then(finish);
      if (signal?.aborted) abort();
    });
  }
}

export { buildAv1EpisodeThumbUrl } from './mapper';
export { extractAkaTitles, extractMediaMalId, parseAv1Schedule } from './parser';

export const animeav1Provider: ProviderModule = {
  id: 'animeav1',
  label: 'AnimeAV1',
  icon: 'animeav1',
  capabilities: { search: true, homeFeed: true, schedule: true, episodeLinks: true },
  create: (options) => new AnimeAV1Provider(options),
};
