import { RefreshCcw, Clock, Loader2, Clapperboard } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAtomValue } from 'jotai';
import { useAtomCallback } from 'jotai/utils';
import { toast } from 'sonner';
import type { KeyboardEvent } from 'react';
import { activeProviderAtom } from '@/renderer/store/atoms';
import { useAppNavigation } from '@/renderer/hooks/useAppNavigation';
import { useConnectivityStatus, useHomeData, useSearchAnime, prefetchAnimeDetails } from '@/renderer/hooks/useQueries';
import { shouldShowOfflineEmpty } from '@/renderer/utils/offlineEmpty';
import { useBusySpin, useStaggerIn } from '@/renderer/utils/motion';
import { useDeferredProvider } from '@/renderer/hooks/queries/internal';
import { filterHomeBySection, homeSectionLabel, listHomeSections } from '@/renderer/utils/homeSections';
import { PosterCard } from '@/renderer/components/anime/PosterCard';
import { PosterImage } from '@/renderer/components/anime/PosterImage';
import { PosterGrid } from '@/renderer/components/anime/PosterGrid';
import { PosterGridSkeleton } from '@/renderer/components/anime/PosterGridSkeleton';
import { PageHeader } from '@/renderer/components/ui/PageHeader';
import { SearchField } from '@/renderer/components/ui/SearchField';
import { ErrorState } from '@/renderer/components/ui/ErrorState';
import { useProviderNotice } from '@/renderer/utils/providerNotice';
import type { AnimeSearchResult } from '@/types/anime';
import { providerFailureCopy, readProviderFailure } from '@/types/providerFailure';
import { EmptyState } from '@/renderer/components/ui/EmptyState';
import { AppTooltip } from '@/renderer/components/ui/AppTooltip';

const homeStaggerMemory = { snapshot: null };

function getHomeStaggerKey(item: any): string | null {
  return typeof item.slug === 'string' && item.slug.trim() ? `${item.slug}:${String(item.episode ?? '')}` : null;
}

const HomePosterItem = memo(function HomePosterItem({ item, priority }: { item: any; priority: boolean }) {
  const { openAnime } = useAppNavigation();
  const queryClient = useQueryClient();
  // Sin suscripción al átomo: cada item se re-renderizaría con cada cambio de proveedor.
  const getProviderId = useAtomCallback((get) => get(activeProviderAtom));

  return (
    <PosterCard
      title={item.title}
      poster={item.poster}
      priority={priority}
      nearViewport
      imageReveal="fade"
      meta={
        <>
          <span className="shrink-0 text-[11px] font-bold uppercase tracking-[0.08em] text-primary tabular-nums">
            Ep {item.episode || '?'}
          </span>
          <span aria-hidden="true" className="h-3 w-px shrink-0 bg-border-strong" />
          <span className="flex min-w-0 items-center gap-1 truncate text-[12px] font-medium normal-case tracking-normal text-muted-foreground tabular-nums">
            <Clock className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
            <span className="truncate">{item.timeAgo || 'Reciente'}</span>
          </span>
        </>
      }
      onClick={() => {
        prefetchAnimeDetails(queryClient, getProviderId(), item.slug);
        openAnime(item.slug);
      }}
    />
  );
});

export function HomeView({ isActive }: { isActive?: boolean }) {
  const providerId = useAtomValue(activeProviderAtom);
  const dataProvider = useDeferredProvider();
  const { openAnime, navigateToCatalog } = useAppNavigation();

  const providerName = providerId === 'jkanime' ? 'JkAnime' : 'AnimeAV1';
  const previousProviderRef = useRef(providerId);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [activeSearchSlug, setActiveSearchSlug] = useState<string | null>(null);

  const { data: items = [], isLoading, isError, error, refetch, refresh } = useHomeData();
  const notice = useProviderNotice(dataProvider, error);
  const {
    ref: refreshIconRef,
    busy: refreshBusy,
    run: runRefresh,
  } = useBusySpin(`${providerId}:${isActive !== false}`);

  // Sección elegida del home (Jkanime trae varias); se resetea al cambiar de proveedor.
  const [homeSection, setHomeSection] = useState('anime');
  const [sectionProvider, setSectionProvider] = useState(dataProvider);
  // El reset ocurre en el commit donde caen los datos nuevos: una sola entrada en cascada.
  if (sectionProvider !== dataProvider) {
    setSectionProvider(dataProvider);
    setHomeSection('anime');
  }
  const sections = useMemo(() => listHomeSections(items), [items]);
  // Si la sección elegida ya no existe, cae a la primera.
  const activeSection = sections.includes(homeSection) ? homeSection : (sections[0] ?? 'anime');
  const visibleItems = useMemo(() => filterHomeBySection(items, activeSection), [items, activeSection]);
  const staggerKeys = useMemo(() => visibleItems.map(getHomeStaggerKey), [visibleItems]);

  const gridRef = useStaggerIn<HTMLDivElement>(staggerKeys, {
    replay: `${dataProvider}:${activeSection}`,
    memory: homeStaggerMemory,
  });

  const isProviderChanging = previousProviderRef.current !== providerId;
  const searchText = searchQuery.trim();
  const isCurrentSearch = !isProviderChanging && dataProvider === providerId && debouncedQuery === searchText;

  const {
    data: searchData,
    isFetching: isSearching,
    isError: isSearchError,
    error: searchError,
    refetch: retrySearch,
  } = useSearchAnime(debouncedQuery, isCurrentSearch);
  const searchResults: AnimeSearchResult[] = searchData ?? [];
  const searchNotice = useProviderNotice(dataProvider, searchError);
  const visibleSearchQuery = isProviderChanging ? '' : searchQuery;
  const dropdownOpen = showDropdown && isCurrentSearch && searchText !== '';
  const activeSearchIndex =
    dropdownOpen && !isSearching && activeSearchSlug !== null
      ? searchResults.findIndex((item) => item.slug === activeSearchSlug)
      : -1;
  const activeSearchOptionId = activeSearchIndex >= 0 ? `home-search-option-${activeSearchIndex}` : undefined;

  const closeSearchDropdown = useCallback(() => {
    setShowDropdown(false);
    setActiveSearchSlug(null);
  }, []);

  useEffect(() => {
    const providerChanged = previousProviderRef.current !== providerId;
    previousProviderRef.current = providerId;

    if (isActive === false || providerChanged) {
      setSearchQuery('');
      setDebouncedQuery('');
      closeSearchDropdown();
    }
  }, [closeSearchDropdown, isActive, providerId]);

  useEffect(() => {
    const handler = setTimeout(() => setDebouncedQuery(searchText), 400);
    return () => clearTimeout(handler);
  }, [searchText]);

  useEffect(() => {
    if (activeSearchOptionId) {
      document.getElementById(activeSearchOptionId)?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeSearchOptionId]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (!(e.target as Element).closest('.search-container')) {
        closeSearchDropdown();
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [closeSearchDropdown]);

  const queryClient = useQueryClient();

  const handleSelectAnime = (slug: string) => {
    prefetchAnimeDetails(queryClient, providerId, slug);
    openAnime(slug);
    closeSearchDropdown();
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.target instanceof HTMLInputElement) || event.nativeEvent.isComposing || event.keyCode === 229) return;

    if (event.key === 'Escape' && showDropdown) {
      event.preventDefault();
      event.stopPropagation();
      closeSearchDropdown();
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.repeat) return;
      const selectedResult = searchResults[activeSearchIndex];
      if (selectedResult) {
        handleSelectAnime(selectedResult.slug);
      } else if (!isProviderChanging && searchText) {
        navigateToCatalog({ search: searchText });
      }
      return;
    }

    if (!dropdownOpen || isSearching || searchResults.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveSearchSlug(searchResults[(activeSearchIndex + 1) % searchResults.length].slug);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveSearchSlug(
        searchResults[activeSearchIndex <= 0 ? searchResults.length - 1 : activeSearchIndex - 1].slug,
      );
    }
  };

  const isHomeEmpty = !isLoading && items.length === 0;
  const needConnectivity = isHomeEmpty || (dropdownOpen && !isSearching && searchResults.length === 0);
  const { data: isOnline } = useConnectivityStatus(needConnectivity);
  const showOfflineEmpty =
    (!notice.failure || notice.failure.kind === 'connection') && shouldShowOfflineEmpty(items.length, isOnline);
  const showOfflineSearch = dropdownOpen && !isSearching && shouldShowOfflineEmpty(searchResults.length, isOnline);

  return (
    <div className="empty-state-page flex flex-col h-full">
      <PageHeader layout="inline" title="Episodios recientes">
        <div
          className="search-container relative z-50"
          onKeyDownCapture={handleSearchKeyDown}
          onBlur={(event) => {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) closeSearchDropdown();
          }}
        >
          <SearchField
            value={visibleSearchQuery}
            placeholder="Busca un anime..."
            ariaLabel="Buscar un anime"
            ariaControls={dropdownOpen ? 'home-search-results' : undefined}
            ariaExpanded={dropdownOpen}
            ariaActiveDescendant={activeSearchOptionId}
            role="combobox"
            ariaHasPopup="listbox"
            ariaAutoComplete="list"
            onChange={(v) => {
              setSearchQuery(v);
              setActiveSearchSlug(null);
              setShowDropdown(v.trim() !== '');
            }}
            onFocus={() => {
              if (visibleSearchQuery.trim()) setShowDropdown(true);
            }}
            onClear={() => {
              setSearchQuery('');
              closeSearchDropdown();
            }}
          />

          {dropdownOpen && (
            <div
              id="home-search-results"
              role="listbox"
              aria-label="Resultados de búsqueda"
              className="absolute left-0 top-full z-[60] mt-2 flex max-h-[400px] w-full flex-col overflow-hidden rounded-xl border border-border-strong bg-popover shadow-2xl"
            >
              {isSearching ? (
                <div
                  className="flex items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground"
                  role="status"
                >
                  <Loader2 className="h-4 w-4 animate-spin" /> Buscando...
                </div>
              ) : searchResults.length > 0 ? (
                <div className="overflow-y-auto custom-scrollbar">
                  {searchResults.map((item, idx) => (
                    <button
                      key={item.slug || item.id || `search-result-${idx}`}
                      id={`home-search-option-${idx}`}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      aria-selected={activeSearchIndex === idx}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => handleSelectAnime(item.slug)}
                      className={`flex w-full items-center gap-4 border-b border-border/50 p-3 text-left transition-colors last:border-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60 ${activeSearchIndex === idx ? 'bg-secondary/70' : 'hover:bg-secondary/50'}`}
                    >
                      <div className="h-16 w-12 shrink-0 overflow-hidden rounded bg-secondary">
                        <PosterImage
                          src={item.poster}
                          alt={item.title}
                          className="h-full w-full rounded object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="line-clamp-2 text-sm font-semibold text-foreground">{item.title}</h4>
                        <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                          {item.category && (
                            <span className="text-[11px] font-semibold text-muted-foreground">{item.category}</span>
                          )}
                          <span>{item.year || item.status || ''}</span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : isSearchError &&
                (!showOfflineSearch || (searchNotice.failure && searchNotice.failure.kind !== 'connection')) ? (
                <div className="px-4">
                  <ErrorState
                    compact
                    title={searchNotice.title ?? 'No se pudo consultar el proveedor'}
                    description={searchNotice.description}
                    retrySeconds={searchNotice.retrySeconds}
                    onRetry={() => void retrySearch()}
                  />
                </div>
              ) : showOfflineSearch ? (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  Sin conexión a internet. No se pudo buscar &quot;{searchQuery}&quot;
                </div>
              ) : (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  No se encontraron animes para &quot;{searchQuery}&quot;
                </div>
              )}
            </div>
          )}
        </div>
      </PageHeader>

      <div
        data-view-scroller
        className="empty-state-scroller relative z-0 min-h-0 flex-1 overflow-y-auto px-4 pb-12 sm:px-8 [scrollbar-gutter:stable]"
      >
        {isLoading ? (
          <>
            {/* Espejo de la barra sticky: la rejilla de carga cae donde va la real. */}
            <div
              aria-hidden="true"
              className="-mx-4 flex min-h-[64px] flex-wrap items-center gap-2 bg-background px-4 pb-4 pt-4 sm:-mx-8 sm:px-8"
            >
              <div className="ml-auto h-3.5 w-52 animate-pulse rounded bg-secondary/50" />
            </div>
            <PosterGridSkeleton count={12} />
          </>
        ) : (isError || notice.retrySeconds > 0) && !showOfflineEmpty && items.length === 0 ? (
          <ErrorState
            title={notice.title ?? 'No se pudieron cargar los episodios'}
            description={notice.description ?? `No se pudo actualizar el contenido de ${providerName}.`}
            retrySeconds={notice.retrySeconds}
            onRetry={() => refetch()}
          />
        ) : items.length === 0 ? (
          showOfflineEmpty ? (
            <EmptyState
              variant="page"
              isActive={isActive}
              breathing={false}
              icon={<Clapperboard className="h-6 w-6" aria-hidden="true" />}
              title="Sin conexión a internet"
              description={`No se pudo actualizar el contenido de ${providerName}. Comprueba tu conexión e inténtalo de nuevo. Tus descargas y librería siguen disponibles.`}
              actionLabel="Reintentar"
              onAction={() => refetch()}
              secondaryActionLabel="Explorar catálogo"
              onSecondaryAction={() => navigateToCatalog()}
            />
          ) : (
            <EmptyState
              variant="page"
              isActive={isActive}
              icon={<Clapperboard className="h-6 w-6" aria-hidden="true" />}
              title="No hay contenido disponible"
              description={`Ahora mismo no hay novedades en ${providerName}. Vuelve a intentarlo más tarde.`}
              actionLabel="Explorar catálogo"
              onAction={() => navigateToCatalog()}
              secondaryActionLabel="Reintentar"
              onSecondaryAction={() => refetch()}
            />
          )
        ) : (
          <>
            <div className="sticky top-0 z-20 -mx-4 flex min-h-[64px] flex-wrap items-center gap-2 bg-background px-4 pb-4 pt-4 sm:-mx-8 sm:px-8">
              {sections.length > 1 &&
                sections.map((section) => (
                  <button
                    key={section}
                    type="button"
                    onClick={() => setHomeSection(section)}
                    aria-pressed={activeSection === section}
                    className={`h-8 shrink-0 rounded-full border px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 ${
                      activeSection === section
                        ? 'border-primary/30 bg-primary/15 text-primary'
                        : 'border-border/70 bg-transparent text-muted-foreground hover:border-border/50 hover:bg-secondary hover:text-foreground'
                    }`}
                  >
                    {homeSectionLabel(section)}
                  </button>
                ))}
              <div className="ml-auto flex min-w-0 items-center gap-2">
                <p
                  className="text-[13px] font-medium normal-case tracking-normal text-text-tertiary tabular-nums select-none"
                  role="status"
                >
                  {visibleItems.length} {visibleItems.length === 1 ? 'publicación' : 'publicaciones'}{' '}
                  <span aria-hidden="true" className="text-border-strong">
                    |
                  </span>{' '}
                  {providerName}
                </p>
                <AppTooltip content="Actualizar episodios">
                  <span className="inline-flex shrink-0">
                    <button
                      type="button"
                      aria-label="Actualizar episodios"
                      aria-busy={refreshBusy}
                      disabled={refreshBusy || providerId !== dataProvider || notice.retrySeconds > 0}
                      onClick={async () => {
                        try {
                          await runRefresh(refresh);
                        } catch (error) {
                          const failure = readProviderFailure(error);
                          if (failure?.retryAt) return;
                          toast.error(
                            failure
                              ? providerFailureCopy(failure).title
                              : 'No se pudieron actualizar los episodios. Inténtalo de nuevo.',
                            {
                              id: 'home-refresh',
                            },
                          );
                        }
                      }}
                      className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors after:absolute after:-inset-1.5 hover:bg-secondary/50 hover:text-foreground disabled:cursor-default disabled:opacity-50"
                    >
                      <RefreshCcw ref={refreshIconRef} className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </span>
                </AppTooltip>
              </div>
            </div>
            {(notice.retrySeconds > 0 || (isError && notice.failure)) && (
              <ErrorState
                compact
                title={notice.title}
                description={notice.description}
                retrySeconds={notice.retrySeconds}
              />
            )}
            <PosterGrid ref={gridRef}>
              {visibleItems.map((item: any, idx: number) => (
                <HomePosterItem key={getHomeStaggerKey(item) ?? `home-item-${idx}`} item={item} priority={idx < 6} />
              ))}
            </PosterGrid>
          </>
        )}
      </div>
    </div>
  );
}
