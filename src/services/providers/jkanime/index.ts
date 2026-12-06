import * as cheerio from 'cheerio';
import { isEpisodeNumber, parseEpisodeNumber } from '../../../utils/episodeNumber';
import { ProviderReadCache } from '../ProviderReadCache';
import {
  AnimeSearchResult,
  AnimeDetails,
  DownloadLink,
  HomeEpisode,
  CatalogFilters,
  CatalogFiltersData,
  ScheduleData,
} from '../../../types/anime';
import { AnimeProvider, type ProviderModule, type ProviderReadOptions } from '../AnimeProvider';
import { noopScopedLogger, type ScopedLogger } from '../../logging/AppLogger';
import { errorDetailForLog } from '../../../utils/logging/redactLog';
import { isProviderCancellation, ProviderRequestError } from '../ProviderRequestGuard';
import {
  createJkHttpClient,
  createJkRequestGuard,
  jkAnimePageUrl,
  jkDirectoryResultsUrl,
  jkDirectoryUrl,
  jkEpisodePageUrl,
  jkEpisodesAjaxUrl,
  jkHomeUrl,
  jkScheduleUrl,
  jkSearchUrl,
  setCookieHeader,
  type JkHttpClient,
} from './client';
import {
  collectJkHomeEpisodes,
  collectJkSchedule,
  extractJkAnimesEntries,
  extractJkServersArray,
  parseJkAjaxSeed,
  parseJkDetails,
  parseJkFilterOptions,
  parseJkSearchResults,
  isJkEmptySearchPage,
  type JkDetailsRaw,
} from './parser';
import {
  collectJkEpisodeThumbs,
  mapJkAnimeEntry,
  mapJkCatalogFromSearch,
  mapJkDetails,
  mapJkDownloadLinks,
  mapJkFiltersData,
  mapJkSearchResult,
} from './mapper';

// Eager topado en 12 páginas (~192); la cola va bajo demanda.
const JK_EPISODE_PAGES_MAX = 12;
const unreadable = () => new ProviderRequestError({ provider: 'jkanime', kind: 'unreadable' });

async function mapEpisodePages<T>(first: number, last: number, load: (page: number) => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  let next = first;
  const worker = async () => {
    while (next <= last) {
      const page = next++;
      results[page - first] = await load(page);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, last - first + 1) }, worker));
  return results;
}

const JK_DETAILS_TTL_MS = 30_000;
const JK_EPISODE_CONTEXT_TTL_MS = 120_000;
// Tope de episodios por petición bajo demanda: acota el canal IPC.
const JK_EPISODE_RANGE_MAX = 200;
const JK_EPISODE_THUMB_PAGES_MAX = 32;
// Tamaño de página si la primera respuesta no permite descubrirlo.
const JK_EPISODE_PAGE_FALLBACK = 16;

interface JkEpisodeAjaxContext {
  slug: string;
  token: string;
  cookieStr: string;
  animeId: string;
  img: string;
  pages: ProviderReadCache<JkEpisodePage>;
}

interface JkEpisodePage {
  episodes: number[];
  thumbnails: Record<number, string>;
  total: number | null;
  lastPage: number | null;
  pageSize: number;
}

interface JkAnimePage {
  raw: JkDetailsRaw;
  ajax: JkEpisodeAjaxContext | null;
}

export class JkAnimeProvider implements AnimeProvider {
  private readonly logger: ScopedLogger;
  constructor(options?: { logger?: ScopedLogger }) {
    this.logger = options?.logger ?? noopScopedLogger;
  }
  get id() {
    return 'jkanime';
  }
  get name() {
    return 'JkAnime';
  }

  private readonly guard = createJkRequestGuard();
  private readonly http: JkHttpClient = createJkHttpClient(this.guard);

  getCooldown() {
    return this.guard.cooldown;
  }
  private readonly catalogCache = new ProviderReadCache<AnimeSearchResult[]>(
    120_000,
    20,
    (results) => results.length > 0,
  );
  private readonly filtersCache = new ProviderReadCache<CatalogFiltersData>(
    30 * 60_000,
    1,
    (data) => data.categories.length > 0 || data.genres.length > 0,
  );
  private readonly animePages = new ProviderReadCache<JkAnimePage>(JK_EPISODE_CONTEXT_TTL_MS, 32, () => true);

  async getHome(): Promise<HomeEpisode[]> {
    try {
      const { data } = await this.http.get(jkHomeUrl());
      return collectJkHomeEpisodes(cheerio.load(data), true);
    } catch (error) {
      this.logger.error(`jkanime home: ${errorDetailForLog(error)}`);
      throw error;
    }
  }

  async getSchedule(_force?: boolean, options?: ProviderReadOptions): Promise<ScheduleData | null> {
    try {
      const { data } = await this.http.get(jkScheduleUrl());
      const schedule = collectJkSchedule(cheerio.load(data));
      if (!schedule) throw unreadable();
      return schedule;
    } catch (error) {
      this.logger.error(`jkanime schedule: ${errorDetailForLog(error)}`);
      if (options?.strict) throw error;
      return null;
    }
  }

  async getCatalog(
    filters: CatalogFilters = {},
    force = false,
    options?: ProviderReadOptions,
  ): Promise<AnimeSearchResult[]> {
    try {
      const page = filters.page || 1;

      if (filters.search && filters.search.trim()) {
        if (page > 1) return [];
        const searchResults = await this.search(filters.search, { strict: options?.strict });
        return mapJkCatalogFromSearch(searchResults);
      }

      const url = jkDirectoryResultsUrl(filters);
      return await this.catalogCache.read(url, force, async () => {
        const { data } = await this.http.get(url);
        const catalog = extractJkAnimesEntries(data, this.logger);
        if (!catalog) throw unreadable();
        const results: AnimeSearchResult[] = [];
        for (const item of catalog.entries) {
          const mapped = mapJkAnimeEntry(item);
          if (mapped) results.push(mapped);
          else if (!catalog.recovered) {
            this.logger.warn('jkanime catalog: entrada de anime descartada (slug/título ausente).');
          }
        }
        if (catalog.entries.length && !results.length) throw unreadable();
        return results;
      });
    } catch (error) {
      this.logger.error(`jkanime catalog: ${errorDetailForLog(error)}`);
      if (options?.strict) throw error;
      return [];
    }
  }

  async search(query: string, options?: { strict?: boolean; signal?: AbortSignal }): Promise<AnimeSearchResult[]> {
    try {
      const { data } = await this.http.get(jkSearchUrl(query), { signal: options?.signal });
      const $ = cheerio.load(data);
      const results = parseJkSearchResults($);
      if (!results.length && options?.strict && !isJkEmptySearchPage($)) {
        throw unreadable();
      }
      return results.map(mapJkSearchResult);
    } catch (error: unknown) {
      if (isProviderCancellation(error)) return [];
      this.logger.error(`jkanime search: ${errorDetailForLog(error)}`);
      if (options?.strict) throw error;
      return [];
    }
  }

  private readAnimePage(slug: string, force = false): Promise<JkAnimePage> {
    if (!/^[a-z0-9_-]+$/i.test(slug)) return Promise.reject(new Error('Ficha de JkAnime no válida.'));
    return this.animePages.read(slug, force, async () => {
      const response = await this.http.get(jkAnimePageUrl(slug));
      const $ = cheerio.load(response.data);
      if (!$('.anime_info h3, #guardar-anime[data-anime], .anime_pic img').length) {
        throw unreadable();
      }
      const raw = parseJkDetails($, slug);
      const { token, animeId, img } = parseJkAjaxSeed($);
      const ajax =
        token && animeId && /^\d+$/.test(animeId)
          ? {
              slug,
              token,
              animeId,
              img,
              cookieStr: setCookieHeader(response.headers ?? {}),
              pages: new ProviderReadCache<JkEpisodePage>(
                JK_DETAILS_TTL_MS,
                40,
                (page) => page.episodes.length > 0 || page.total === 0,
              ),
            }
          : null;
      return { raw, ajax };
    });
  }

  private readEpisodePage(ctx: JkEpisodeAjaxContext, page: number): Promise<JkEpisodePage> {
    return ctx.pages.read(String(page), false, async () => {
      const { data } = await this.http.post<{ data?: unknown; total?: number; last_page?: number }>(
        jkEpisodesAjaxUrl(ctx.animeId, page),
        new URLSearchParams({ _token: ctx.token, id: ctx.animeId, p: String(page) }).toString(),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'X-Requested-With': 'XMLHttpRequest',
            Cookie: ctx.cookieStr,
            Referer: jkAnimePageUrl(ctx.slug),
          },
        },
      );
      const reportedTotal = data?.total ?? -1;
      const total =
        Number.isInteger(reportedTotal) && reportedTotal >= 0 && reportedTotal <= 5000 ? reportedTotal : null;
      if (!Array.isArray(data?.data) && (page !== 1 || total === null)) {
        throw unreadable();
      }
      const items = Array.isArray(data?.data) ? data.data : [];
      const episodes: number[] = [];
      for (const item of items) {
        const episode = parseEpisodeNumber(item?.number);
        if (episode !== null && episode > 0 && episode <= 5000) episodes.push(episode);
      }
      if (items.length && !episodes.length) throw unreadable();
      const lastPage = data?.last_page ?? 0;
      return {
        episodes,
        thumbnails: collectJkEpisodeThumbs(items, ctx.img),
        total,
        lastPage:
          Array.isArray(data?.data) && Number.isInteger(lastPage) && lastPage > 0 ? Math.min(lastPage, 5000) : null,
        pageSize: items.length || JK_EPISODE_PAGE_FALLBACK,
      };
    });
  }

  private async findEpisodePage(
    load: (page: number) => Promise<JkEpisodePage | null>,
    number: number,
    first: JkEpisodePage,
  ): Promise<number> {
    let low = 1;
    let high = first.lastPage ?? 1;
    const estimatedPage = Math.max(1, Math.min(high, Math.floor((number - 1) / first.pageSize) + 1));
    let page = estimatedPage;
    // El índice estimado es una pista; el directorio pagina filas en orden de episodio.
    while (low <= high) {
      const data = await load(page);
      if (!data) return estimatedPage;
      const min = data.episodes.reduce((value, episode) => Math.min(value, episode), Infinity);
      const max = data.episodes.reduce((value, episode) => Math.max(value, episode), -Infinity);
      if (number < min) high = page - 1;
      else if (number > max) low = page + 1;
      else return page;
      page = Math.floor((low + high) / 2);
    }
    return low;
  }

  async getEpisodeThumbs(
    slug: string,
    fromEp: number,
    toEp: number,
    options?: ProviderReadOptions,
  ): Promise<Record<number, string>> {
    try {
      let from = Number(fromEp);
      let to = Number(toEp);
      if (!Number.isFinite(from) || !Number.isFinite(to) || from > 5000 || to <= 0) return {};
      from = Math.max(from, 0);
      if (to < from) return {};
      if (to - from + 1 > JK_EPISODE_RANGE_MAX) to = from + JK_EPISODE_RANGE_MAX - 1;
      const { ajax: ctx } = await this.readAnimePage(slug);
      if (!ctx) return {};
      const first = await this.readEpisodePage(ctx, 1);
      if (!first.episodes.length) return {};
      const loaded = new Map<number, Promise<JkEpisodePage | null>>();
      let failure: ProviderRequestError | undefined;
      loaded.set(1, Promise.resolve(first));
      const load = (page: number) => {
        let pending = loaded.get(page);
        if (!pending) {
          pending = this.readEpisodePage(ctx, page).catch((error: unknown) => {
            if (error instanceof ProviderRequestError && (!failure || error.failure.retryAt)) failure = error;
            return null;
          });
          loaded.set(page, pending);
        }
        return pending;
      };
      const [start, end] = await Promise.all([
        this.findEpisodePage(load, from, first),
        to === from ? null : this.findEpisodePage(load, to, first),
      ]);
      const startPage = Math.min(start, end ?? start);
      const lastPage = Math.min(
        Math.max(start, end ?? start),
        first.lastPage ?? 1,
        startPage + JK_EPISODE_THUMB_PAGES_MAX - 1,
      );
      const results = await mapEpisodePages(startPage, lastPage, load);
      const ranged: Record<number, string> = {};
      for (const page of results) {
        if (!page) continue;
        for (const [key, url] of Object.entries(page.thumbnails)) {
          const num = Number(key);
          if (num >= from && num <= to) ranged[num] = url;
        }
      }
      if (options?.strict && failure) throw failure;
      return ranged;
    } catch (error) {
      if (options?.strict) throw error;
      return {};
    }
  }

  async getMetadata(slug: string, force = false, options?: ProviderReadOptions): Promise<AnimeDetails | null> {
    try {
      const { raw } = await this.readAnimePage(slug, force);
      return mapJkDetails(raw, slug, { episodes: [], episodeThumbnails: {} });
    } catch (error) {
      this.logger.error(`jkanime metadata: ${errorDetailForLog(error)}`);
      if (options?.strict) throw error;
      return null;
    }
  }

  async getDetails(slug: string, options?: ProviderReadOptions): Promise<AnimeDetails | null> {
    try {
      const { raw, ajax } = await this.readAnimePage(slug);
      const episodeThumbnails: Record<number, string> = {};
      if (!ajax) return mapJkDetails(raw, slug, { episodes: [], episodeThumbnails });
      const first = await this.readEpisodePage(ajax, 1).catch((error: unknown) => {
        if (options?.strict) throw error;
        this.logger.warn(`jkanime details: sin conteo de episodios. ${errorDetailForLog(error)}`);
        return null;
      });
      if (!first) return mapJkDetails(raw, slug, { episodes: [], episodeThumbnails });

      const end = Math.min(first.lastPage ?? 1, JK_EPISODE_PAGES_MAX);
      let deferredError: ProviderRequestError | undefined;
      const pages = await mapEpisodePages(2, end, (page) => {
        if (deferredError) return Promise.resolve(null);
        return this.readEpisodePage(ajax, page).catch((error: unknown) => {
          if (error instanceof ProviderRequestError && error.failure.retryAt) deferredError = error;
          return null;
        });
      });
      if (options?.strict && deferredError) throw deferredError;
      const publishedEpisodes = new Set(first.episodes);
      for (const page of [first, ...pages]) {
        if (!page) continue;
        for (const episode of page.episodes) publishedEpisodes.add(episode);
        Object.assign(episodeThumbnails, page.thumbnails);
      }
      const extraCount = [...publishedEpisodes].filter((ep) => !Number.isInteger(ep)).length;
      const hasAllPages = first.lastPage === end && pages.every((page) => page !== null && page.episodes.length > 0);
      const episodes =
        !hasAllPages && first.total !== null && publishedEpisodes.size < first.total
          ? [...new Set([...Array.from({ length: first.total - extraCount }, (_, i) => i + 1), ...publishedEpisodes])]
          : [...publishedEpisodes];
      episodes.sort((a, b) => a - b);
      return mapJkDetails(raw, slug, { episodes, episodeThumbnails });
    } catch (error) {
      this.logger.error(`jkanime details: ${errorDetailForLog(error)}`);
      if (options?.strict) throw error;
      return null;
    }
  }

  async getLinks(
    slug: string,
    episode: number,
    lang = 'SUB',
    signal?: AbortSignal,
    options?: ProviderReadOptions,
  ): Promise<DownloadLink[]> {
    if (lang !== 'SUB' || !isEpisodeNumber(episode) || episode <= 0) return [];
    try {
      const { data } = await this.http.get(jkEpisodePageUrl(slug, episode), { signal });
      const servers = extractJkServersArray(data, slug, episode, this.logger);
      if (!servers) {
        if (options?.strict) throw unreadable();
        return [];
      }
      return mapJkDownloadLinks(servers, { slug, episode, logger: this.logger });
    } catch (error: unknown) {
      if (isProviderCancellation(error)) return [];
      this.logger.error(`jkanime links: ${errorDetailForLog(error)}`);
      if (options?.strict) throw error;
      return [];
    }
  }

  async getFiltersData(force = false, options?: ProviderReadOptions): Promise<CatalogFiltersData> {
    try {
      return await this.filtersCache.read('directory', force, async () => {
        const { data } = await this.http.get(jkDirectoryUrl());
        const raw = parseJkFilterOptions(cheerio.load(data), this.logger);
        if (!Object.values(raw).some((values) => values.some((option) => option.value))) {
          throw unreadable();
        }
        return mapJkFiltersData(raw);
      });
    } catch (error) {
      this.logger.error(`jkanime filters: ${errorDetailForLog(error)}`);
      if (options?.strict) throw error;
      return { genres: [], categories: [], years: [], statuses: [], orders: [] };
    }
  }
}

export { buildJkEpisodeThumbUrl, collectJkEpisodeThumbs, resolveJkSeasonFromTexts, splitJkSynonyms } from './mapper';
export { collectJkHomeEpisodes, collectJkSchedule, extractJkAlternativeTitles, extractJkMalId } from './parser';

export const jkanimeProvider: ProviderModule = {
  id: 'jkanime',
  label: 'JkAnime',
  icon: 'jkanime',
  capabilities: { search: true, homeFeed: true, schedule: true, episodeLinks: true },
  create: (options) => new JkAnimeProvider(options),
};
