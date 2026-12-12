import { memo } from 'react';
import clsx from 'clsx';
import { ArrowRight, Check, CircleAlert } from 'lucide-react';
import { PosterImage } from '@/renderer/components/anime/PosterImage';
import { scheduleEntryState, scheduleRowLabel } from '@/renderer/utils/schedule';
import type { ScheduleEntry } from '@/types/anime';

interface ScheduleAgendaRowProps {
  entry: ScheduleEntry;
  nowMs: number;
  onSelect: (slug: string) => void;
  isNext?: boolean;
  priority?: boolean;
}

export const ScheduleAgendaRow = memo(function ScheduleAgendaRow({
  entry,
  nowMs,
  onSelect,
  isNext = false,
  priority = false,
}: ScheduleAgendaRowProps) {
  const label = scheduleRowLabel(entry, scheduleEntryState(entry, nowMs));
  const state = isNext ? 'Sigue' : label?.state;
  const description = isNext ? (label?.time ? `Sigue · ${label.time}` : state) : label?.text;
  const StateIcon = isNext
    ? ArrowRight
    : label?.tone === 'success'
      ? Check
      : label?.tone === 'danger'
        ? CircleAlert
        : null;

  return (
    <button
      type="button"
      onClick={() => onSelect(entry.slug)}
      aria-label={`Ver ficha de ${entry.title}`}
      aria-description={description ?? undefined}
      className={clsx(
        'schedule-entry text-left transition-colors hover:bg-secondary/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
        isNext && 'bg-primary/5 hover:bg-primary/10',
      )}
    >
      <span className="schedule-poster overflow-hidden rounded bg-secondary">
        <PosterImage
          src={entry.poster}
          alt={entry.title}
          className="h-full w-full rounded object-cover"
          priority={priority}
          nearViewport
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="schedule-entry-title line-clamp-2 text-[15px] font-semibold leading-snug wrap-anywhere text-foreground">
          {entry.title}
        </span>
        {state && (
          <span
            aria-hidden="true"
            className={clsx(
              'mt-1 flex items-center gap-1.5 text-xs',
              isNext
                ? 'font-semibold text-primary'
                : clsx('font-medium', label?.tone === 'danger' ? 'text-destructive-fg' : 'text-muted-foreground'),
            )}
          >
            {StateIcon && (
              <StateIcon className={clsx('size-3.5 shrink-0', label?.tone === 'success' && 'text-success')} />
            )}
            {state}
          </span>
        )}
      </span>
    </button>
  );
});
