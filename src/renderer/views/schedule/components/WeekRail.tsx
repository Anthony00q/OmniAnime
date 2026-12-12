import clsx from 'clsx';
import { WEEKDAY_LABELS } from '@/renderer/utils/schedule';

interface WeekRailProps {
  // Fechas de la semana ISO: índice 0 = lunes.
  dates: Date[];
  // Emisiones publicadas por cada día.
  counts: number[];
  selectedDay: number;
  todayDay: number;
  onSelect: (day: number) => void;
}

export function WeekRail({ dates, counts, selectedDay, todayDay, onSelect }: WeekRailProps) {
  return (
    <div className="schedule-week" role="group" aria-label="Días de la semana">
      {WEEKDAY_LABELS.map((label, idx) => {
        const day = idx + 1;
        const selected = day === selectedDay;
        const isToday = day === todayDay;
        const count = counts[idx] ?? 0;
        return (
          <button
            key={label}
            type="button"
            onClick={() => onSelect(day)}
            aria-pressed={selected}
            aria-label={`${label} ${dates[idx].getDate()}, ${count} ${count === 1 ? 'emisión' : 'emisiones'}${isToday ? ', hoy' : ''}`}
            className={clsx(
              'flex h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
              selected
                ? 'border-primary/30 bg-primary/15 text-primary'
                : 'border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground',
            )}
          >
            <span className="text-[11px] leading-tight font-semibold">{isToday ? 'Hoy' : label.slice(0, 3)}</span>
            <span className="flex items-center justify-center gap-1 tabular-nums sm:gap-1.5">
              <span className={clsx('text-sm/4 font-semibold', !selected && 'text-foreground')}>
                {dates[idx].getDate()}
              </span>
              {count > 0 && (
                <>
                  <span aria-hidden="true" className="h-3 w-px shrink-0 bg-border-strong/70" />
                  <span
                    className={clsx(
                      'text-[11px]/[14px] font-medium',
                      selected ? 'text-foreground' : 'text-text-tertiary',
                    )}
                  >
                    {count}
                  </span>
                </>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
