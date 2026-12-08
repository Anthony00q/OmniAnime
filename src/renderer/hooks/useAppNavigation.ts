import { useCallback, useLayoutEffect, useRef } from 'react';
import { useLocation, useRouter } from '@tanstack/react-router';
import { useAtomValue, useSetAtom } from 'jotai';
import { useAtomCallback } from 'jotai/utils';
import {
  activeProviderAtom,
  catalogSnapshotsAtom,
  pendingCatalogGenreAtom,
  selectedAnimeAtom,
} from '@/renderer/store/atoms';
import { readCatalogSnapshot, writeCatalogSnapshot } from '@/renderer/utils/catalogFilters';
import { viewIdFromPath, viewPath, type ViewId } from '@/renderer/utils/viewRoutes';
import type { HistoryState } from '@tanstack/history';

// Lo que viaja en la entrada de historial: a qué vista vuelve "Volver" de la
// ficha y si el catálogo debe enfocar su buscador al entrar.
declare module '@tanstack/history' {
  interface HistoryState {
    from?: ViewId;
    focusSearch?: boolean;
    detailsProvider?: string;
  }
}

export interface AppNavigation {
  setView: (view: string) => void;
  openAnime: (slug: string) => void;
  navigateToCatalog: (options?: { genre?: string; search?: string }) => void;
  setSettingsTab: (tab: string) => void;
  detailsBack: () => void;
  restoreDetails: () => void;
}

// Única vía de navegación del renderer. El origen de "Volver" viaja en el estado
// de cada entrada de historial, no en un átomo; sin origen, al inicio.
export function useAppNavigation(): AppNavigation {
  const router = useRouter();
  const getSelectedAnime = useAtomCallback((get) => get(selectedAnimeAtom));
  const getActiveProvider = useAtomCallback((get) => get(activeProviderAtom));
  const setSelectedAnime = useSetAtom(selectedAnimeAtom);
  const setPendingGenre = useSetAtom(pendingCatalogGenreAtom);
  const setCatalogSnapshots = useSetAtom(catalogSnapshotsAtom);

  const stateOf = useCallback((): HistoryState => {
    return router.state.location.state ?? {};
  }, [router]);

  const fromFor = useCallback(
    (...skip: ViewId[]): ViewId | undefined => {
      const current = viewIdFromPath(router.state.location.pathname);
      if (current && !skip.includes(current)) return current;
      return stateOf().from;
    },
    [router, stateOf],
  );
  const setView = useCallback(
    (view: string) => {
      const from = fromFor('details', 'settings');
      if (view === 'details') {
        const slug = getSelectedAnime();
        const state = { from, detailsProvider: getActiveProvider() };
        if (slug) {
          void router.navigate({ to: '/anime/$id', params: { id: slug }, state });
        } else {
          void router.navigate({ to: '/anime', state });
        }
        return;
      }
      const path = viewPath(view);
      if (path) void router.navigate({ to: path, state: { from } });
    },
    [fromFor, getSelectedAnime, getActiveProvider, router],
  );

  const openAnime = useCallback(
    (slug: string) => {
      setSelectedAnime(slug);
      void router.navigate({
        to: '/anime/$id',
        params: { id: slug },
        state: { from: fromFor('details'), detailsProvider: getActiveProvider() },
      });
    },
    [fromFor, getActiveProvider, router, setSelectedAnime],
  );

  const restoreDetails = useCallback(() => {
    const location = router.state.location;
    if (viewIdFromPath(location.pathname) !== 'details') return;
    const provider = getActiveProvider();
    const slug = getSelectedAnime();
    const pathname = slug ? `/anime/${encodeURIComponent(slug)}` : '/anime';
    if (location.pathname.replace(/\/+$/, '') === pathname && location.state.detailsProvider === provider) return;
    const state = { from: location.state.from, detailsProvider: provider };
    if (slug) {
      void router.navigate({ to: '/anime/$id', params: { id: slug }, state, replace: true });
    } else {
      void router.navigate({ to: '/anime', state, replace: true });
    }
  }, [getActiveProvider, getSelectedAnime, router]);

  const navigateToCatalog = useCallback(
    ({ genre, search }: { genre?: string; search?: string } = {}) => {
      if (genre) setPendingGenre(genre);
      if (search !== undefined) {
        const provider = getActiveProvider();
        setCatalogSnapshots((previous) => {
          const { filters } = readCatalogSnapshot(previous, provider);
          return writeCatalogSnapshot(previous, provider, { filters: { ...filters, search }, searchInput: search });
        });
      }
      const from = fromFor('catalog', 'details', 'settings');
      // Sobre el propio catálogo se reemplaza la entrada: Ctrl+F reenfoca sin
      // ensuciar el historial con visitas repetidas.
      const replace = viewIdFromPath(router.state.location.pathname) === 'catalog';
      void router.navigate({ to: '/catalog', replace, state: { from, focusSearch: true } });
    },
    [fromFor, getActiveProvider, router, setCatalogSnapshots, setPendingGenre],
  );

  const setSettingsTab = useCallback(
    (tab: string) => {
      // Cambiar de pestaña reemplaza la entrada: atrás sale de Ajustes en vez de
      // recorrer las pestañas ya visitadas.
      const state = { from: router.state.location.state.from };
      void router.navigate({ to: '/settings/$tab', params: { tab }, replace: true, state });
    },
    [router],
  );

  const detailsBack = useCallback(() => {
    setSelectedAnime(null);
    const path = viewPath(stateOf().from ?? 'home');
    void router.navigate({ to: path ?? '/' });
  }, [router, setSelectedAnime, stateOf]);

  return { setView, openAnime, navigateToCatalog, setSettingsTab, detailsBack, restoreDetails };
}

export function useAnimeDetailsRoute(slug: string): { provider: string; slug: string } {
  const provider = useAtomValue(activeProviderAtom);
  const initialProvider = useRef(provider);
  const location = useLocation({ select: (location) => location });
  const routeProvider = location.state.detailsProvider ?? initialProvider.current;
  const pathname = slug ? `/anime/${encodeURIComponent(slug)}` : '/anime';
  const isCurrentRoute = location.pathname.replace(/\/+$/, '') === pathname;
  const setSelectedAnime = useSetAtom(selectedAnimeAtom);
  const { restoreDetails } = useAppNavigation();

  useLayoutEffect(() => {
    if (!isCurrentRoute) return;
    if (slug && routeProvider === provider) {
      setSelectedAnime(slug);
    }
    restoreDetails();
  }, [provider, routeProvider, slug, isCurrentRoute, restoreDetails, setSelectedAnime]);

  return { provider, slug: isCurrentRoute && routeProvider === provider ? slug : '' };
}
