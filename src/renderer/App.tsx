import { createContext, memo, lazy, Suspense, useCallback, useContext, useEffect, useMemo } from 'react';
import { useAtom } from 'jotai';
import { useQueryClient } from '@tanstack/react-query';
import { lazyRouteComponent, Outlet, useLocation } from '@tanstack/react-router';
import { AppToaster } from './components/AppToaster';
import { syncNotificationSoundSettings } from './utils/sound';
import clsx from 'clsx';
import { Titlebar } from './components/Titlebar';
import { Sidebar } from './components/Sidebar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoadingState } from './components/ui/LoadingState';
import { AppTooltipProvider } from './components/ui/AppTooltip';
import { Dialog } from './components/Dialog';
import { useActiveProvider, useLoadSettings, prefetchAnimeDetails } from './hooks/useQueries';
import { useAppUpdate } from './hooks/useAppUpdate';
import { UpdateModal } from './components/update/UpdateModal';
import { useThemeSync } from './hooks/useThemeSync';
import { useKeyboardNavigation } from './hooks/useKeyboardNavigation';
import { useAppNavigation } from './hooks/useAppNavigation';
import { useDownloadNotifications } from './hooks/useDownloadNotifications';
import { viewIdFromPath } from './utils/viewRoutes';
import { activeProviderAtom, settingsAtom, toastPositionAtom, showCloseConfirmAtom } from './store/atoms';

// Vistas con módulos diferidos y aisladas de los re-renders del shell.
const HomeView = lazy(() => import('./views/home/HomeView').then((m) => ({ default: m.HomeView })));
const ScheduleView = lazy(() => import('./views/schedule/ScheduleView').then((m) => ({ default: m.ScheduleView })));
const CatalogView = lazyRouteComponent(() => import('./views/catalog/CatalogView'), 'CatalogView');
const AnimeDetailsView = lazyRouteComponent(() => import('./views/animeDetails/AnimeDetailsView'), 'AnimeDetailsView');
const DownloaderView = lazy(() =>
  import('./views/downloader/DownloaderView').then((m) => ({ default: m.DownloaderView })),
);
const HistoryView = lazy(() => import('./views/history/HistoryView').then((m) => ({ default: m.HistoryView })));
const ScannerView = lazy(() => import('./views/scanner/ScannerView').then((m) => ({ default: m.ScannerView })));
const LibraryView = lazy(() => import('./views/library/LibraryView').then((m) => ({ default: m.LibraryView })));
const SettingsView = lazy(() => import('./views/settings/SettingsView').then((m) => ({ default: m.SettingsView })));

export const MemoHomeView = memo(HomeView);
export const MemoScheduleView = memo(ScheduleView);
export const MemoCatalogView = memo(CatalogView);
export const MemoAnimeDetailsView = memo(AnimeDetailsView);
export const MemoDownloaderView = memo(DownloaderView);
export const MemoHistoryView = memo(HistoryView);
export const MemoScannerView = memo(ScannerView);
export const MemoLibraryView = memo(LibraryView);
export const MemoSettingsView = memo(SettingsView);

export interface AppShellHandlers {
  onSelectAnime: (slug: string) => void;
  onDetailsBack: () => void;
}

// El shell comparte sus handlers estables con las rutas para que las vistas
// reciban siempre los mismos props.
const AppShellContext = createContext<AppShellHandlers | null>(null);

export function useAppShell(): AppShellHandlers {
  const handlers = useContext(AppShellContext);
  if (!handlers) throw new Error('useAppShell solo funciona dentro del shell de la app');
  return handlers;
}

export default function App() {
  const { pathname } = useLocation();
  const currentView = viewIdFromPath(pathname) ?? 'home';
  const [activeProvider, setActiveProvider] = useAtom(activeProviderAtom);
  const [toastPosition, setToastPosition] = useAtom(toastPositionAtom);
  const [showCloseConfirm, setShowCloseConfirm] = useAtom(showCloseConfirmAtom);
  const [settings, setSettings] = useAtom(settingsAtom);
  const { data: loadedActiveProvider } = useActiveProvider();
  const { setView: navigateView, openAnime, detailsBack } = useAppNavigation();

  const { data: loadedSettings } = useLoadSettings();

  useThemeSync();
  useKeyboardNavigation();
  useDownloadNotifications();
  useAppUpdate();

  useEffect(() => {
    let cancelled = false;
    let detailsIdleId: number | undefined;
    const catalogIdleId = window.requestIdleCallback(async () => {
      await CatalogView.preload?.();
      if (!cancelled) {
        detailsIdleId = window.requestIdleCallback(() => void AnimeDetailsView.preload?.());
      }
    });
    return () => {
      cancelled = true;
      window.cancelIdleCallback(catalogIdleId);
      if (detailsIdleId !== undefined) window.cancelIdleCallback(detailsIdleId);
    };
  }, []);

  useEffect(() => {
    syncNotificationSoundSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (loadedActiveProvider) setActiveProvider(loadedActiveProvider);
  }, [loadedActiveProvider, setActiveProvider]);

  useEffect(() => {
    if (settings?.toastPosition) setToastPosition(settings.toastPosition);
  }, [settings?.toastPosition, setToastPosition]);

  useEffect(() => {
    if (loadedSettings !== undefined) setSettings(loadedSettings || {});
  }, [loadedSettings, setSettings]);

  // Nota: 'app-ready' lo emite el main tras el handoff del splash y queda
  // disponible como hook para E2E; aquí no se suscribe nada (antes no-op).
  useEffect(() => {
    const handleConfirmClose = () => setShowCloseConfirm(true);

    return window.api.on('confirm-app-close', handleConfirmClose);
  }, [setShowCloseConfirm]);

  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (target.closest('input, textarea, .select-text')) return;
      if (target instanceof HTMLElement && target.isContentEditable) return;
      window.getSelection()?.removeAllRanges();
    };
    window.addEventListener('mousedown', handleMouseDown);

    return () => {
      window.removeEventListener('mousedown', handleMouseDown);
    };
  }, []);

  useEffect(() => {
    const active = document.activeElement as HTMLElement | null;
    if (active?.closest?.('.omnianime-sidebar')) active.blur();
  }, [currentView]);

  const handleSetView = useCallback(
    (view: string) => {
      navigateView(view);
    },
    [navigateView],
  );

  const queryClient = useQueryClient();
  const handleSelectAnime = useCallback(
    (slug: string) => {
      prefetchAnimeDetails(queryClient, activeProvider, slug);
      openAnime(slug);
    },
    [queryClient, activeProvider, openAnime],
  );

  const handleDetailsBack = useCallback(() => {
    detailsBack();
  }, [detailsBack]);

  const shellContext = useMemo<AppShellHandlers>(
    () => ({ onSelectAnime: handleSelectAnime, onDetailsBack: handleDetailsBack }),
    [handleSelectAnime, handleDetailsBack],
  );

  return (
    <AppShellContext.Provider value={shellContext}>
      <AppTooltipProvider>
        <div className="flex h-screen overflow-hidden bg-background text-foreground flex-col relative">
          <AppToaster position={toastPosition} />
          <Titlebar />

          <div className="flex h-full overflow-hidden relative">
            <Sidebar currentView={currentView} setCurrentView={handleSetView} />

            <main className="flex-1 min-w-0 overflow-hidden relative flex flex-col">
              <ErrorBoundary scope="ui:downloader">
                <div
                  data-titlebar-offset
                  className={clsx(
                    'flex-1 overflow-hidden flex flex-col pt-10',
                    currentView !== 'downloader' && 'hidden',
                    currentView === 'downloader' && 'view-enter',
                  )}
                >
                  <Suspense fallback={<LoadingState className="min-h-0 flex-1" />}>
                    <MemoDownloaderView
                      onSelectAnime={handleSelectAnime}
                      activeProvider={activeProvider}
                      isActive={currentView === 'downloader'}
                    />
                  </Suspense>
                </div>
              </ErrorBoundary>
              <Outlet />
            </main>
          </div>

          {showCloseConfirm && (
            <Dialog
              open={showCloseConfirm}
              onOpenChange={setShowCloseConfirm}
              title="¿Cerrar aplicación?"
              message="Tienes descargas en progreso. Si cierras la aplicación ahora, se cancelarán las descargas activas y tendrás que reanudarlas más tarde. ¿Realmente deseas salir?"
              confirmLabel="Sí, salir"
              iconTone="warning"
              onConfirm={async () => {
                await window.api.invoke('force-close-app');
              }}
            />
          )}
          <UpdateModal />
        </div>
      </AppTooltipProvider>
    </AppShellContext.Provider>
  );
}
