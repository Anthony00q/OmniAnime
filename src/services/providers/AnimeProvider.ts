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
} from '../../types/anime';
import type { ScopedLogger } from '../logging/AppLogger';
import type { ProviderFailure } from '../../types/providerFailure';

export interface ProviderReadOptions {
  strict?: boolean;
}

export interface AnimeProvider {
  get id(): string;
  get name(): string;
  getCooldown?(): ProviderFailure | undefined;
  getHome(forceRefresh?: boolean): Promise<HomeEpisode[]>;
  // Null solo ante fallo (la vista muestra error); lista vacía es "sin programación".
  getSchedule(force?: boolean, options?: ProviderReadOptions): Promise<ScheduleData | null>;
  getCatalog(filters?: CatalogFilters, force?: boolean, options?: ProviderReadOptions): Promise<AnimeSearchResult[]>;
  search(query: string, options?: { strict?: boolean; signal?: AbortSignal }): Promise<AnimeSearchResult[]>;
  getDetails(slug: string, options?: ProviderReadOptions): Promise<AnimeDetails | null>;
  getMetadata?(slug: string, force?: boolean, options?: ProviderReadOptions): Promise<AnimeDetails | null>;
  getLinks(
    slug: string,
    episode: number,
    lang?: string,
    signal?: AbortSignal,
    options?: ProviderReadOptions,
  ): Promise<DownloadLink[]>;
  getEpisodeAvailability?(
    slug: string,
    episode: number,
    lang: AnimeLanguage,
    signal?: AbortSignal,
    options?: ProviderReadOptions,
  ): Promise<EpisodeAvailability>;
  getFiltersData(force?: boolean, options?: ProviderReadOptions): Promise<CatalogFiltersData>;
}

export interface ProviderCapabilities {
  search: boolean;
  homeFeed: boolean;
  schedule: boolean;
  episodeLinks: boolean;
}

// Contrato ampliado que exporta cada `providers/<name>/index.ts`: identidad,
// capacidades y fábrica de su AnimeProvider. Es lo que descubre el registry.
export interface ProviderModule {
  id: string;
  label: string;
  icon: string;
  capabilities: ProviderCapabilities;
  create(options?: { logger?: ScopedLogger }): AnimeProvider;
}
