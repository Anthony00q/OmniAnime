import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import clsx from 'clsx';
import { usePosterReveal } from '@/renderer/utils/motion/usePosterReveal';
import { usePosterWindow } from './usePosterWindow';

interface PosterImageProps {
  src?: string | null;
  alt: string;
  fallbackLabel?: string;
  className?: string;
  priority?: boolean;
  nearViewport?: boolean;
  reveal?: 'instant' | 'fade';
  draggable?: boolean;
  onError?: () => void;
  onLoad?: () => void;
}

export function PosterImage({
  src,
  alt,
  fallbackLabel,
  className,
  priority = false,
  nearViewport = false,
  reveal,
  draggable = false,
  onError,
  onLoad,
}: PosterImageProps) {
  const [hasError, setHasError] = useState(false);
  const normalizedSrc = typeof src === 'string' ? src.trim() : '';
  const hasSource = normalizedSrc.length > 0;
  const { ref, waiting } = usePosterWindow(nearViewport && !priority && hasSource && !hasError, priority);
  const presentation = usePosterReveal(reveal);

  useEffect(() => {
    setHasError(false);
  }, [normalizedSrc]);

  if (!hasSource || hasError) {
    return (
      <div
        className={clsx(
          'flex flex-col items-center justify-center gap-2 bg-surface text-center text-muted-foreground/50',
          className,
        )}
        role="img"
        aria-label={alt}
      >
        <ImageOff className="h-8 w-8 opacity-40" aria-hidden="true" />
        {fallbackLabel && (
          <span className="line-clamp-3 px-4 text-[11px] font-semibold uppercase tracking-wider">{fallbackLabel}</span>
        )}
      </div>
    );
  }

  if (waiting) {
    return <div ref={ref} aria-hidden="true" className={clsx('bg-surface', className)} />;
  }

  return (
    <img
      ref={presentation.ref}
      data-poster-reveal={presentation.state}
      src={normalizedSrc}
      alt={alt}
      loading={priority || nearViewport ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      draggable={draggable}
      className={className}
      onError={() => {
        setHasError(true);
        onError?.();
      }}
      onLoad={() => {
        onLoad?.();
      }}
    />
  );
}
