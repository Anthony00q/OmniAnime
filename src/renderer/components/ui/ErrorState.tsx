import { AlertTriangle, Clock, RefreshCw } from 'lucide-react';
import { providerWaitText } from '@/renderer/utils/providerNotice';

interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retrySeconds?: number;
  compact?: boolean;
}

export function ErrorState({
  title = 'No se pudo cargar esta sección',
  description = 'Comprueba la conexión e inténtalo de nuevo.',
  onRetry,
  retrySeconds = 0,
  compact = false,
}: ErrorStateProps) {
  const waiting = retrySeconds > 0;
  const Icon = waiting ? Clock : AlertTriangle;
  return (
    <div
      className={
        compact
          ? 'flex flex-wrap items-center gap-x-3 gap-y-2 py-3 text-sm text-muted-foreground'
          : 'empty-state-enter flex min-h-64 flex-col items-center justify-center gap-3 px-4 py-6 text-center text-muted-foreground select-none'
      }
    >
      <div
        className={`flex shrink-0 items-center justify-center ${compact ? 'h-8 w-8' : 'empty-state-enter-icon h-12 w-12 rounded-full'} ${waiting ? 'bg-secondary' : 'bg-destructive/10 text-destructive-fg'}`}
      >
        <Icon className={compact ? 'h-4 w-4' : 'h-6 w-6'} aria-hidden="true" />
      </div>
      <div className={compact ? 'min-w-0 flex-1 basis-44' : 'max-w-[44ch]'}>
        <div role="alert">
          <p className="font-semibold text-foreground">{title}</p>
          <p className="mt-1 text-sm">{description}</p>
        </div>
        {waiting && (
          <p className="mt-1 text-sm tabular-nums" aria-hidden="true">
            Tiempo restante: {providerWaitText(retrySeconds)}
          </p>
        )}
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={waiting}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-secondary px-4 py-2 text-sm font-medium text-foreground transition-colors enabled:hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:text-muted-foreground"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Reintentar
        </button>
      )}
    </div>
  );
}
