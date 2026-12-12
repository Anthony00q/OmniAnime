import { CalendarDays, Clock3, RefreshCcw } from 'lucide-react';
import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAtomValue } from 'jotai';
import { useAtomCallback } from 'jotai/utils';
import { toast } from 'sonner';
import { activeProviderAtom } from '@/renderer/store/atoms';
import { useAppNavigation } from '@/renderer/hooks/useAppNavigation';
import { prefetchAnimeDetails, useConnectivityStatus, useSchedule } from '@/renderer/hooks/useQueries';
import { useDeferredProvider } from '@/renderer/hooks/queries/internal';
import { useBusySpin, useStaggerIn } from '@/renderer/utils/motion';
import { shouldShowOfflineEmpty } from '@/renderer/utils/offlineEmpty';
import {
  WEEKDAY_LABELS,
  groupDayEntriesByTime,
  nextUpcomingEntry,
  nowMarkerIndex,
  sortDayEntries,
  todayIsoWeekday,
  visibleScheduleEntries,
  weekDates,
} from '@/renderer/utils/schedule';
import { PageHeader } from '@/renderer/components/ui/PageHeader';
import { ErrorState } from '@/renderer/components/ui/ErrorState';
import { useProviderNotice } from '@/renderer/utils/providerNotice';
import { providerFailureCopy, readProviderFailure } from '@/types/providerFailure';
import { EmptyState } from '@/renderer/components/ui/EmptyState';
import { ScheduleSkeleton } from '@/renderer/components/anime/PosterGridSkeleton';
import { ScheduleAgendaRow } from '@/renderer/views/schedule/components/ScheduleAgendaRow';
import { WeekRail } from '@/renderer/views/schedule/components/WeekRail';
import { AppTooltip } from '@/renderer/components/ui/AppTooltip';
import './schedule.css';

const scheduleStaggerMemory = { snapshot: null };

// Marca de la hora actual entre franjas: estado del día, no decoración.
function ScheduleNowMarker({ nowMs }: { nowMs: number }) {
  const now = new Date(nowMs);
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return (
    <div
      className="flex items-center gap-1.5 py-2.5 text-xs font-semibold text-primary"
      role="separator"
      aria-label={`Hora actual ${clock}`}
    >
      <Clock3 className="size-3.5" aria-hidden="true" />
      <span>Ahora</span>
      <time dateTime={clock} className="tabular-nums">
        {clock}
      </time>
      <span aria-hidden="true" className="h-px flex-1 bg-primary/30" />
    </div>
  );
}

export function ScheduleView({ isActive }: { isActive?: boolean }) {
  const providerId = useAtomValue(activeProviderAtom);
  const dataProvider = useDeferredProvider();
  const getProviderId = useAtomCallback((get) => get(activeProviderAtom));
  const providerName = providerId === 'jkanime' ? 'JkAnime' : 'AnimeAV1';
  const { openAnime, navigateToCatalog } = useAppNavigation();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error, refetch, refresh } = useSchedule();
  const notice = useProviderNotice(dataProvider, error);
  const {
    ref: refreshIconRef,
    busy: refreshBusy,
    run: runRefresh,
  } = useBusySpin(`${providerId}:${isActive !== false}`);
  const entries = useMemo(() => visibleScheduleEntries(data?.entries ?? []), [data]);

  const [selectedDay, setSelectedDay] = useState(() => todayIsoWeekday());
  const [dayProvider, setDayProvider] = useState(dataProvider);
  // El día elegido se resetea al cambiar de proveedor, en el commit de los datos nuevos.
  if (dayProvider !== dataProvider) {
    setDayProvider(dataProvider);
    setSelectedDay(todayIsoWeekday());
  }
  const [nowMs, setNowMs] = useState(() => Date.now());
  const todayDay = todayIsoWeekday(new Date(nowMs));

  // Tick acotado a la vista activa: refresca los estados Emitido/Retrasado.
  useEffect(() => {
    if (isActive === false) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, [isActive]);

  const dates = useMemo(() => weekDates(new Date(nowMs)), [nowMs]);
  const counts = useMemo(
    () => WEEKDAY_LABELS.map((_, idx) => entries.filter((entry) => entry.day === idx + 1).length),
    [entries],
  );
  const dayEntries = useMemo(
    () => sortDayEntries(entries.filter((entry) => entry.day === selectedDay)),
    [entries, selectedDay],
  );
  const groups = useMemo(() => groupDayEntriesByTime(dayEntries), [dayEntries]);
  const staggerKeys = useMemo(() => groups.map((group) => group.time ?? 'sin-hora'), [groups]);
  const scheduleRef = useStaggerIn<HTMLUListElement>(staggerKeys, {
    replay: `${dataProvider}:${selectedDay}`,
    memory: scheduleStaggerMemory,
  });

  // "Sigue" y la marca de ahora solo informan sobre el día de hoy.
  const isTodaySelected = selectedDay === todayDay;
  const nextSlug = useMemo(
    () => (isTodaySelected ? (nextUpcomingEntry(dayEntries, nowMs)?.slug ?? null) : null),
    [dayEntries, isTodaySelected, nowMs],
  );
  const nowIndex = isTodaySelected ? nowMarkerIndex(groups, nowMs) : -1;

  const handleSelectAnime = useCallback(
    (slug: string) => {
      // El proveedor se lee al clic: si el handler lo cerrara, cambiaría con cada
      // cambio de proveedor y el memo de las filas no surtiría efecto.
      prefetchAnimeDetails(queryClient, getProviderId(), slug);
      openAnime(slug);
    },
    [queryClient, getProviderId, openAnime],
  );

  const isEmpty = entries.length === 0;
  const checkConnectivity = !isLoading && isEmpty && (!notice.failure || notice.failure.kind === 'connection');
  const { data: isOnline, isLoading: isCheckingConnectivity } = useConnectivityStatus(checkConnectivity);
  const showOfflineEmpty = checkConnectivity && shouldShowOfflineEmpty(entries.length, isOnline);
  const showLoading = isLoading || (checkConnectivity && isCheckingConnectivity);
  const dayCount = dayEntries.length;

  return (
    <div className="schedule-view empty-state-page flex flex-col h-full">
      <PageHeader
        className="schedule-header"
        title="Horarios"
        description={`Programación semanal de ${providerName}`}
        actions={
          showLoading ? (
            <div aria-hidden="true" className="size-11 animate-pulse rounded-lg bg-secondary/40" />
          ) : !isEmpty ? (
            <AppTooltip content="Actualizar programación">
              <span className="inline-flex">
                <button
                  type="button"
                  aria-label="Actualizar programación"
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
                          : 'No se pudo actualizar la programación. Inténtalo de nuevo.',
                        { id: 'schedule-refresh' },
                      );
                    }
                  }}
                  className="inline-flex size-11 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground disabled:cursor-default disabled:opacity-50"
                >
                  <RefreshCcw ref={refreshIconRef} className="size-4" aria-hidden="true" />
                </button>
              </span>
            </AppTooltip>
          ) : null
        }
      />

      <div
        data-view-scroller
        className="empty-state-scroller relative z-0 min-h-0 flex-1 overflow-y-auto px-4 pb-12 sm:px-8 [scrollbar-gutter:stable]"
      >
        {showLoading ? (
          <div className="schedule-content">
            <div aria-hidden="true" className="overflow-x-auto bg-background pb-2">
              <div className="schedule-week">
                {WEEKDAY_LABELS.map((day) => (
                  <div key={day} className="h-11 animate-pulse rounded-lg bg-secondary/40" />
                ))}
              </div>
            </div>
            <ScheduleSkeleton count={7} />
          </div>
        ) : showOfflineEmpty ? (
          <EmptyState
            variant="page"
            isActive={isActive}
            breathing={false}
            icon={<CalendarDays className="h-6 w-6" aria-hidden="true" />}
            title="Sin conexión a internet"
            description={`No se pudo consultar la programación de ${providerName}. Comprueba tu conexión e inténtalo de nuevo.`}
            actionLabel="Reintentar"
            onAction={() => refetch()}
          />
        ) : isEmpty && (isError || notice.retrySeconds > 0) ? (
          <ErrorState
            title={notice.title ?? 'No se pudo cargar el horario'}
            description={notice.description ?? `No se pudo consultar la programación de ${providerName}.`}
            retrySeconds={notice.retrySeconds}
            onRetry={() => refetch()}
          />
        ) : isEmpty ? (
          <EmptyState
            variant="page"
            isActive={isActive}
            icon={<CalendarDays className="h-6 w-6" aria-hidden="true" />}
            title="No hay programación disponible"
            description={`Ahora mismo ${providerName} no publica horarios de emisión. Vuelve a intentarlo más tarde.`}
            actionLabel="Explorar catálogo"
            onAction={() => navigateToCatalog()}
            secondaryActionLabel="Reintentar"
            onSecondaryAction={() => refetch()}
          />
        ) : (
          <div className="schedule-content">
            <div className="sticky top-0 z-20 overflow-x-auto bg-background pb-2">
              <WeekRail
                dates={dates}
                counts={counts}
                selectedDay={selectedDay}
                todayDay={todayDay}
                onSelect={setSelectedDay}
              />
            </div>
            {(notice.retrySeconds > 0 || (isError && notice.failure)) && (
              <ErrorState
                compact
                title={notice.title}
                description={notice.description}
                retrySeconds={notice.retrySeconds}
              />
            )}

            {dayEntries.length === 0 ? (
              <EmptyState
                variant="contextual"
                icon={<CalendarDays aria-hidden="true" />}
                title="Sin emisiones programadas"
                description={`No hay emisiones para ${WEEKDAY_LABELS[selectedDay - 1].toLowerCase()}. Selecciona otro día para consultar su programación.`}
              />
            ) : (
              <>
                <div className="schedule-day-heading">
                  <h2 className="font-sans text-[15px] font-semibold tracking-normal [word-spacing:2px]">
                    {`${WEEKDAY_LABELS[selectedDay - 1]}\u00a0${dates[selectedDay - 1].getDate()}`}
                  </h2>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {dayCount} {dayCount === 1 ? 'emisión' : 'emisiones'}
                  </span>
                </div>
                <ul ref={scheduleRef} className="pt-1">
                  {groups.map((group, idx) => {
                    const containsNext = group.entries.some((entry) => entry.slug === nextSlug);
                    return (
                      <li key={group.time ?? 'sin-hora'}>
                        {idx === nowIndex && <ScheduleNowMarker nowMs={nowMs} />}
                        <div
                          className={clsx(
                            'schedule-slot',
                            group.time ? 'schedule-slot-timed' : 'mt-3 border-t border-border pt-2',
                          )}
                        >
                          {group.time ? (
                            <h3
                              className={clsx(
                                'schedule-time font-sans text-[13px] font-semibold tabular-nums',
                                containsNext ? 'schedule-time-next text-foreground' : 'text-muted-foreground',
                              )}
                            >
                              {group.time}
                            </h3>
                          ) : (
                            <h3 className="col-span-2 font-sans text-xs font-semibold text-muted-foreground">
                              Sin hora publicada
                            </h3>
                          )}
                          <ul className="schedule-slot-rows">
                            {group.entries.map((entry, index) => (
                              <li key={entry.slug} className="schedule-row border-b border-border/60 last:border-0">
                                <ScheduleAgendaRow
                                  entry={entry}
                                  nowMs={nowMs}
                                  onSelect={handleSelectAnime}
                                  isNext={entry.slug === nextSlug}
                                  priority={idx === 0 && index < 2}
                                />
                              </li>
                            ))}
                          </ul>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
