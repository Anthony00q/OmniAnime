import type { QueueProgressDelta } from '../services/persistence/QueueStore';
import type { QueueItem } from '../types/queue';

export interface TaskbarProgress {
  mode: 'none' | 'indeterminate' | 'normal' | 'paused';
  value: number;
}

export class DownloadTaskbarProgress {
  private itemId: string | undefined;
  private activeEpisodes: NonNullable<QueueProgressDelta['activeEps']> = [];

  sync(items: readonly QueueItem[], update?: Pick<QueueProgressDelta, 'id' | 'activeEps'>): TaskbarProgress {
    const item =
      items.find((entry) => entry.status === 'downloading') ??
      items.find((entry) => entry.id === this.itemId && entry.status === 'paused');

    if (item?.id !== this.itemId || item?.status !== 'downloading') this.activeEpisodes = [];
    this.itemId = item?.id;
    if (!item || item.episodes.length === 0) return { mode: 'none', value: -1 };

    if (item.status === 'downloading' && update?.id === item.id) {
      this.activeEpisodes = update.activeEps ?? [];
    }

    const completed = new Set(item.completedEps);
    const unsuccessful = new Set([...item.failedEps, ...(item.cancelledEps ?? [])]);
    const paused = new Set(item.pausedEps);
    this.activeEpisodes = this.activeEpisodes.filter(
      ({ episode }) => !completed.has(episode) && !unsuccessful.has(episode) && !paused.has(episode),
    );
    const active = new Map(this.activeEpisodes.map(({ episode, progress }) => [episode, progress]));
    let progress = 0;
    let hasPausedWork = false;
    let hasUnpausedWork = false;
    for (const episode of item.episodes) {
      if (completed.has(episode)) {
        progress += 1;
        continue;
      }
      if (unsuccessful.has(episode)) continue;

      const isPaused = paused.has(episode);
      if (isPaused) hasPausedWork = true;
      else hasUnpausedWork = true;
      const fraction = isPaused ? item.pausedEpSnapshot?.[episode]?.progress : active.get(episode);
      if (fraction !== undefined && Number.isFinite(fraction)) progress += Math.min(1, Math.max(0, fraction));
    }

    const value = Math.min(99, Math.round((100 * progress) / item.episodes.length)) / 100;
    if (item.status === 'paused' || (hasPausedWork && !hasUnpausedWork)) return { mode: 'paused', value };
    if (progress === 0) return { mode: 'indeterminate', value: 2 };
    return { mode: 'normal', value };
  }
}
