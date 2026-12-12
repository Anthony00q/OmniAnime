import { memo, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Filter, Loader2, SearchX } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAtomValue, useAtom } from 'jotai';
import { useAtomCallback } from 'jotai/utils';
import { useLocation } from '@tanstack/react-router';
import { CustomSelect } from '@/renderer/components/CustomSelect';
import { EmptyState } from '@/renderer/components/ui/EmptyState';
import { activeProviderAtom, pendingCatalogGenreAtom } from '@/renderer/store/atoms';
import { useAppNavigation } from '@/renderer/hooks/useAppNavigation';
import { useCatalogFilters } from '@/renderer/hooks/useCatalogFilters';
import { useCatalog, useConnectivityStatus, useFiltersData, prefetchAnimeDetails } from '@/renderer/hooks/useQueries';
import { shouldShowOfflineEmpty } from '@/renderer/utils/offlineEmpty';
import { useStaggerIn } from '@/renderer/utils/motion';
import { useDeferredProvider } from '@/renderer/hooks/queries/internal';
import { PosterCard } from '@/renderer/components/anime/PosterCard';
import { PosterGrid } from '@/renderer/components/anime/PosterGrid';
import { PosterGridSkeleton } from '@/renderer/components/anime/PosterGridSkeleton';
import { PageHeader } from '@/renderer/components/ui/PageHeader';
import { SearchField } from '@/renderer/components/ui/SearchField';
import { ErrorState } from '@/renderer/components/ui/ErrorState';
import { useProviderNotice } from '@/renderer/utils/providerNotice';
import {
  createDefaultCatalogFilters,
  resolveFilterChipLabel,
  resolveCatalogYearBounds,
} from '@/renderer/utils/catalogFilters';
import { dedupeCatalogPages, getCatalogResultKey } from '@/renderer/utils/catalogResults';
import { ActiveFilterChips } from '@/renderer/components/catalog/ActiveFilterChips';
import { VirtualCatalogGrid } from './components/VirtualCatalogGrid';

const catalogStaggerMemory = { snapshot: null };

const CatalogPosterItem = memo(function CatalogPosterItem({
  item,
  priority,
  virtual = false,
}: {
  item: any;
  priority: boolean;
  virtual?: boolean;
}) {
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
      imageReveal={virtual ? 'instant' : 'fade'}
      badge={
        <>
          {item.category && (
            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-primary">
              {item.category}
            </span>
          )}
          {item.year && <span className="text-[12px] font-medium tabular-nums text-muted-foreground">{item.year}</span>}
        </>
      }
      onClick={() => {
        prefetchAnimeDetails(queryClient, getProviderId(), item.slug);
        openAnime(item.slug);
      }}
    />
  );
});

export function CatalogView() {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const providerId = useAtomValue(activeProviderAtom);
  const dataProvider = useDeferredProvider();
  const [pendingCatalogGenre, setPendingCatalogGenre] = useAtom(pendingCatalogGenreAtom);
  const location = useLocation();
  // El foco del buscador viaja en el estado de la entrada de historial.
  const focusSearch = location.state.focusSearch ?? false;

  const [showFilters, setShowFilters] = useState(false);
  const [dragMinYear, setDragMinYear] = useState<number | null>(null);
  const [dragMaxYear, setDragMaxYear] = useState<number | null>(null);

  const { activeFilters, setActiveFilters, searchInput, setSearchInput } = useCatalogFilters(providerId);

  const { data: filterData, isError: isFiltersError, error: filtersError, refetch: refetchFilters } = useFiltersData();
  const filterNotice = useProviderNotice(dataProvider, filtersError);

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
    isPlaceholderData,
    isFetchingNextPage,
    isFetchNextPageError,
    hasNextPage,
    fetchNextPage,
  } = useCatalog(activeFilters);
  const notice = useProviderNotice(dataProvider, error);
  const providerWaiting = notice.retrySeconds > 0;

  const pages = data?.pages;
  const items = useMemo(() => dedupeCatalogPages(pages ?? []), [pages]);
  const staggerKeys = useMemo(() => items.map((item: any) => getCatalogResultKey(item)), [items]);
  const isVirtual = items.length > 240;
  const gridRef = useStaggerIn<HTMLDivElement>(staggerKeys, {
    replay: dataProvider,
    scopeKey: activeFilters,
    disabled: isVirtual,
    memory: catalogStaggerMemory,
  });
  const providerName = providerId === 'jkanime' ? 'JkAnime' : 'AnimeAV1';
  const checkConnectivity =
    !isLoading && items.length === 0 && (!notice.failure || notice.failure.kind === 'connection');
  const { data: isOnline } = useConnectivityStatus(checkConnectivity);
  const showOfflineEmpty = checkConnectivity && shouldShowOfflineEmpty(items.length, isOnline);

  // Los sliders muestran el rango guardado del proveedor; sin guardado, el rango completo.
  const yearBounds = useMemo(
    () => resolveCatalogYearBounds(activeFilters, filterData?.yearMode !== 'single' ? filterData?.years : undefined),
    [activeFilters, filterData],
  );
  const shownMinYear = dragMinYear ?? yearBounds.min;
  const shownMaxYear = dragMaxYear ?? yearBounds.max;

  const applyPendingGenre = useCallback(
    (genreName: string | null) => {
      if (!genreName || !filterData?.genres) return;
      const g = filterData.genres.find((x: any) => x.name.toLowerCase() === genreName.toLowerCase());
      if (g) {
        setActiveFilters((prev) => ({ ...prev, genre: [g.id] }));
      }
      setPendingCatalogGenre(null);
    },
    [filterData, setActiveFilters, setPendingCatalogGenre],
  );

  useEffect(() => {
    if (pendingCatalogGenre) {
      applyPendingGenre(pendingCatalogGenre);
    }
  }, [pendingCatalogGenre, applyPendingGenre]);

  useEffect(() => {
    setShowFilters(false);
    setDragMinYear(null);
    setDragMaxYear(null);
  }, [providerId]);

  useEffect(() => {
    if (focusSearch) {
      searchInputRef.current?.focus();
    }
  }, [focusSearch]);

  useEffect(() => {
    const handler = setTimeout(() => {
      setActiveFilters((prev) => {
        if (prev.search === searchInput) return prev;
        return { ...prev, search: searchInput };
      });
    }, 800);
    return () => clearTimeout(handler);
  }, [searchInput, setActiveFilters]);

  const scrollRafRef = useRef<number | null>(null);
  const handleScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      if (scrollRafRef.current !== null) return;
      const target = e.currentTarget;
      scrollRafRef.current = window.requestAnimationFrame(() => {
        scrollRafRef.current = null;
        const { scrollTop, clientHeight, scrollHeight } = target;
        if (
          scrollHeight - scrollTop <= clientHeight + 100 &&
          hasNextPage &&
          !isFetching &&
          !isPlaceholderData &&
          !isError &&
          !providerWaiting
        ) {
          void fetchNextPage({ cancelRefetch: false });
        }
      });
    },
    [hasNextPage, isFetching, isPlaceholderData, isError, providerWaiting, fetchNextPage],
  );

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) window.cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = null;
    };
  }, [handleScroll]);

  const updateFilter = (key: string, value: any) => {
    setActiveFilters((prev) => ({ ...prev, [key]: value }));
  };

  const toggleGenre = (genreId: string) => {
    setActiveFilters((prev) => {
      const genres = prev.genre as string[];
      const isSelected = genres.includes(genreId);
      return {
        ...prev,
        genre: isSelected ? genres.filter((g) => g !== genreId) : [...genres, genreId],
      };
    });
  };

  const updateFilterRange = (min: number, max: number) => {
    let minStr = min.toString();
    let maxStr = max.toString();
    if (filterData && filterData.years && filterData.years.length > 0) {
      if (min === Math.min(...filterData.years)) minStr = '';
      if (max === Math.max(...filterData.years)) maxStr = '';
    }
    setActiveFilters((prev) => ({ ...prev, minYear: minStr, maxYear: maxStr }));
  };

  const commitYearRange = () => {
    if (shownMinYear !== null && shownMaxYear !== null) {
      updateFilterRange(shownMinYear, shownMaxYear);
    }
    setDragMinYear(null);
    setDragMaxYear(null);
  };

  const clearFilters = () => {
    setSearchInput('');
    setActiveFilters(createDefaultCatalogFilters());
    setDragMinYear(null);
    setDragMaxYear(null);
  };

  const removeFilter = (key: string) => {
    if (key === 'minYear' || key === 'maxYear' || key === 'search') {
      updateFilter(key, '');
    } else if (key === 'genre') {
      updateFilter(key, []);
    } else {
      updateFilter(key, '');
    }
    if (key === 'minYear') setDragMinYear(null);
    if (key === 'maxYear') setDragMaxYear(null);
  };

  const activeFilterChips = useMemo(
    () =>
      Object.entries(activeFilters)
        .filter(([key, value]) => {
          if (Array.isArray(value)) return value.length > 0;
          if (key === 'search') return false;
          return value !== '' && value !== undefined && value !== null;
        })
        .map(([key, value]) => ({ key, value, label: resolveFilterChipLabel(key, value, filterData) })),
    [activeFilters, filterData],
  );

  return (
    <div className="empty-state-page flex flex-col h-full">
      <PageHeader
        title="Catálogo"
        description={`Explora el catálogo disponible en ${providerName}`}
        actions={
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            aria-expanded={showFilters}
            aria-controls="catalog-filters"
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 ${
              showFilters
                ? 'border-primary/30 bg-primary/15 text-primary'
                : 'border-border/70 bg-secondary text-muted-foreground hover:text-foreground'
            }`}
          >
            <Filter className="h-4 w-4" aria-hidden="true" />
            <span>Filtros</span>
            {activeFilterChips.length > 0 && (
              <span
                className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold tabular-nums leading-none text-primary-foreground"
                aria-label={`${activeFilterChips.length} filtros activos`}
              >
                {activeFilterChips.length}
              </span>
            )}
          </button>
        }
      >
        <div className="flex flex-col">
          <SearchField
            value={searchInput}
            inputRef={searchInputRef}
            placeholder="Buscar en el catálogo..."
            ariaLabel="Buscar en el catálogo"
            onChange={setSearchInput}
            onSubmit={() => setActiveFilters((prev) => ({ ...prev, search: searchInput }))}
            onClear={() => {
              setSearchInput('');
              setActiveFilters((prev) => ({ ...prev, search: '' }));
            }}
          />

          <ActiveFilterChips filters={activeFilterChips} onRemove={removeFilter} onClear={clearFilters} />
        </div>
      </PageHeader>

      {filterData ? (
        <div
          id="catalog-filters"
          className="catalog-filters-shell"
          data-state={showFilters ? 'open' : 'closed'}
          aria-hidden={!showFilters}
          inert={!showFilters}
        >
          <div className="catalog-filters-content">
            <div className="custom-scrollbar grid max-h-[40vh] shrink-0 grid-cols-2 gap-3 overflow-y-auto px-4 pb-4 pt-2 sm:grid-cols-3 sm:px-8 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
              <h2 className="col-span-full text-sm font-semibold">Refinar por</h2>
              {filterData.categories && filterData.categories.length > 0 && (
                <CustomSelect
                  value={(activeFilters.category as string) || ''}
                  options={[
                    { value: '', label: 'Todas las categorías' },
                    ...filterData.categories
                      .filter((c: any) => c.id !== '')
                      .map((c: any) => ({ value: c.id || c.name, label: c.name })),
                  ]}
                  onChange={(v) => updateFilter('category', v)}
                  ariaLabel="Filtrar por categoría"
                  allowClear
                />
              )}

              {filterData.genres && filterData.genres.length > 0 && (
                <CustomSelect
                  value={(activeFilters.genre as string[])?.[0] || ''}
                  options={[
                    { value: '', label: 'Géneros' },
                    ...filterData.genres.map((g: any) => ({ value: g.id, label: g.name })),
                  ]}
                  onChange={(v) => {
                    if (providerId === 'jkanime') {
                      updateFilter('genre', v ? [v] : []);
                    } else if (v) {
                      toggleGenre(v);
                    }
                  }}
                  ariaLabel="Filtrar por género"
                  toggle={providerId !== 'jkanime'}
                  selectedValues={activeFilters.genre as string[] | undefined}
                />
              )}

              {filterData.statuses && filterData.statuses.length > 0 && (
                <CustomSelect
                  value={(activeFilters.status as string) || ''}
                  options={[
                    { value: '', label: 'Todos los estados' },
                    ...filterData.statuses
                      .filter((s: any) => s.id !== '')
                      .map((s: any) => ({ value: s.id || s.name, label: s.name })),
                  ]}
                  onChange={(v) => updateFilter('status', v)}
                  ariaLabel="Filtrar por estado"
                  allowClear
                />
              )}

              {filterData.letters && filterData.letters.length > 0 && (
                <CustomSelect
                  value={(activeFilters.letter as string) || ''}
                  options={[
                    { value: '', label: 'Letra' },
                    ...filterData.letters
                      .filter((l: any) => l.id !== '')
                      .map((l: any) => ({ value: l.id || l.name, label: l.name })),
                  ]}
                  onChange={(v) => updateFilter('letter', v)}
                  ariaLabel="Filtrar por letra"
                  allowClear
                />
              )}

              {filterData.demographics && filterData.demographics.length > 0 && (
                <CustomSelect
                  value={(activeFilters.demographic as string) || ''}
                  options={[
                    { value: '', label: 'Demografía' },
                    ...filterData.demographics
                      .filter((d: any) => d.id !== '')
                      .map((d: any) => ({ value: d.id || d.name, label: d.name })),
                  ]}
                  onChange={(v) => updateFilter('demographic', v)}
                  ariaLabel="Filtrar por demografía"
                  allowClear
                />
              )}

              {filterData.types && filterData.types.length > 0 && (
                <CustomSelect
                  value={(activeFilters.type as string) || ''}
                  options={[
                    { value: '', label: 'Tipo' },
                    ...filterData.types
                      .filter((t: any) => t.id !== '')
                      .map((t: any) => ({ value: t.id || t.name, label: t.name })),
                  ]}
                  onChange={(v) => updateFilter('type', v)}
                  ariaLabel="Filtrar por tipo"
                  allowClear
                />
              )}

              {filterData.seasons && filterData.seasons.length > 0 && (
                <CustomSelect
                  value={(activeFilters.season as string) || ''}
                  options={[
                    { value: '', label: 'Temporada' },
                    ...filterData.seasons
                      .filter((s: any) => s.id !== '')
                      .map((s: any) => ({ value: s.id || s.name, label: s.name })),
                  ]}
                  onChange={(v) => updateFilter('season', v)}
                  ariaLabel="Filtrar por temporada"
                  allowClear
                />
              )}

              {filterData.yearMode === 'single' && filterData.years && filterData.years.length > 0 && (
                <CustomSelect
                  value={(activeFilters.year as string) || ''}
                  options={[
                    { value: '', label: 'Año' },
                    ...filterData.years.map((y: number) => ({ value: String(y), label: String(y) })),
                  ]}
                  onChange={(v) => updateFilter('year', v)}
                  ariaLabel="Filtrar por año"
                  allowClear
                />
              )}

              {filterData.yearMode !== 'single' && shownMinYear !== null && shownMaxYear !== null && (
                <div className="col-span-full flex items-center gap-4 mt-2 px-1">
                  <div className="flex flex-col items-center gap-1 shrink-0 select-none">
                    <span className="text-[11px] font-semibold text-muted-foreground">Desde</span>
                    <span className="text-sm font-bold text-foreground tabular-nums">{shownMinYear}</span>
                  </div>
                  <div className="flex-1 flex flex-col gap-1.5">
                    <input
                      type="range"
                      aria-label="Año mínimo"
                      min={Math.min(...(filterData?.years || [1900]))}
                      max={Math.max(...(filterData?.years || [2099]))}
                      value={shownMinYear}
                      onChange={(e) => {
                        const v = parseInt(e.target.value);
                        if (shownMaxYear !== null && v <= shownMaxYear) {
                          setDragMinYear(v);
                        }
                      }}
                      onPointerUp={commitYearRange}
                      onKeyUp={commitYearRange}
                      className="w-full h-1.5 appearance-none bg-secondary rounded-full outline-none accent-primary cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-background"
                    />
                    <input
                      type="range"
                      aria-label="Año máximo"
                      min={Math.min(...(filterData?.years || [1900]))}
                      max={Math.max(...(filterData?.years || [2099]))}
                      value={shownMaxYear}
                      onChange={(e) => {
                        const v = parseInt(e.target.value);
                        if (shownMinYear !== null && v >= shownMinYear) {
                          setDragMaxYear(v);
                        }
                      }}
                      onPointerUp={commitYearRange}
                      onKeyUp={commitYearRange}
                      className="w-full h-1.5 appearance-none bg-secondary rounded-full outline-none accent-primary cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-background"
                    />
                  </div>
                  <div className="flex flex-col items-center gap-1 shrink-0 select-none">
                    <span className="text-[11px] font-semibold text-muted-foreground">Hasta</span>
                    <span className="text-sm font-bold text-foreground tabular-nums">{shownMaxYear}</span>
                  </div>
                </div>
              )}
              {((filterData.orders?.length ?? 0) > 0 || (filterData.orderDirs?.length ?? 0) > 0) && (
                <h2 className="col-span-full border-t border-border/60 pt-3 text-sm font-semibold">
                  Ordenar resultados
                </h2>
              )}
              {filterData.orders && filterData.orders.length > 0 && (
                <CustomSelect
                  value={(activeFilters.order as string) || ''}
                  options={[
                    { value: '', label: 'Orden' },
                    ...filterData.orders
                      .filter((o: any) => o.id !== '')
                      .map((o: any) => ({ value: o.id || o.name, label: o.name })),
                  ]}
                  onChange={(v) => updateFilter('order', v)}
                  ariaLabel="Ordenar catálogo"
                  allowClear
                />
              )}
              {filterData.orderDirs && filterData.orderDirs.length > 0 && (
                <CustomSelect
                  value={(activeFilters.orderDir as string) || ''}
                  options={[
                    { value: '', label: 'Descendente' },
                    ...filterData.orderDirs
                      .filter((d: any) => d.id !== '')
                      .map((d: any) => ({ value: d.id || d.name, label: d.name })),
                  ]}
                  onChange={(v) => updateFilter('orderDir', v)}
                  ariaLabel="Dirección del orden"
                  allowClear
                />
              )}
            </div>
          </div>
        </div>
      ) : (
        <div id="catalog-filters" hidden={!showFilters}>
          {showFilters && isFiltersError && (
            <ErrorState
              title={filterNotice.title ?? 'No se pudieron cargar los filtros'}
              description={filterNotice.description}
              retrySeconds={filterNotice.retrySeconds}
              onRetry={() => refetchFilters()}
            />
          )}
        </div>
      )}

      <div
        ref={scrollerRef}
        data-view-scroller
        aria-busy={isFetching}
        className="empty-state-scroller flex-1 overflow-y-auto px-4 pb-12 sm:px-8 [scrollbar-gutter:stable]"
        onScroll={handleScroll}
      >
        {isLoading ? (
          <PosterGridSkeleton count={12} />
        ) : (isError || notice.retrySeconds > 0) && items.length === 0 && !showOfflineEmpty ? (
          <ErrorState
            title={notice.title ?? 'No se pudo cargar el catálogo'}
            description={notice.description ?? `No se pudieron obtener resultados de ${providerName}.`}
            retrySeconds={notice.retrySeconds}
            onRetry={() => refetch()}
          />
        ) : (
          <>
            {items.length === 0 && !isLoading ? (
              showOfflineEmpty ? (
                <EmptyState
                  variant="contextual"
                  icon={<SearchX className="h-6 w-6" aria-hidden="true" />}
                  title="Sin conexión a internet"
                  description={`No se pudo cargar el catálogo de ${providerName}. Comprueba tu conexión e inténtalo de nuevo. Tus descargas y librería siguen disponibles.`}
                  actionLabel="Reintentar"
                  onAction={() => refetch()}
                  secondaryActionLabel="Limpiar filtros"
                  onSecondaryAction={clearFilters}
                />
              ) : (
                <EmptyState
                  variant={activeFilterChips.length > 0 || activeFilters.search ? 'contextual' : 'page'}
                  icon={<SearchX className="h-6 w-6" aria-hidden="true" />}
                  title={
                    activeFilterChips.length > 0 || activeFilters.search ? 'Sin resultados' : 'Catálogo sin contenido'
                  }
                  description={
                    activeFilterChips.length > 0 || activeFilters.search
                      ? 'No se encontraron resultados con los filtros actuales.'
                      : `No se obtuvo contenido de ${providerName}. Puedes volver a intentarlo.`
                  }
                  actionLabel={activeFilterChips.length > 0 || activeFilters.search ? 'Limpiar filtros' : 'Reintentar'}
                  onAction={activeFilterChips.length > 0 || activeFilters.search ? clearFilters : () => refetch()}
                />
              )
            ) : isVirtual ? (
              <VirtualCatalogGrid
                items={items}
                scrollRef={scrollerRef}
                getKey={getCatalogResultKey}
                renderItem={(item, index) => <CatalogPosterItem item={item} priority={index < 6} virtual />}
              />
            ) : (
              <PosterGrid ref={gridRef}>
                {items.map((item: any, idx: number) => (
                  <CatalogPosterItem
                    key={getCatalogResultKey(item) || `catalog-item-${idx}`}
                    item={item}
                    priority={idx < 6}
                  />
                ))}
              </PosterGrid>
            )}

            {(isError || notice.retrySeconds > 0) && !isFetching && items.length > 0 && (
              <ErrorState
                compact
                title={
                  notice.title ??
                  (isFetchNextPageError ? 'No se pudieron cargar más resultados' : 'No se pudo actualizar el catálogo')
                }
                description={notice.description}
                retrySeconds={notice.retrySeconds}
                onRetry={() => (isFetchNextPageError ? fetchNextPage({ cancelRefetch: false }) : refetch())}
              />
            )}

            {!hasNextPage && !isPlaceholderData && !isError && notice.retrySeconds === 0 && items.length > 0 && (
              <div className="flex items-center justify-center py-8 text-muted-foreground text-sm">
                Has llegado al final del catálogo.
              </div>
            )}

            {isFetching && items.length > 0 && (
              <div
                className="flex items-center justify-center py-8"
                role="status"
                aria-label={isFetchingNextPage ? 'Cargando más resultados' : 'Actualizando resultados'}
              >
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" aria-hidden="true" />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
