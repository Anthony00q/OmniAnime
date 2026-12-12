import { useCallback, useState } from 'react';

const POSTER_FADE_AFTER = 120;
const VISIBLE_RATIO = 0.01;
const visibleSince = new WeakMap<Element, number | null>();
let visibilityObserver: IntersectionObserver | undefined;

function observePoster(image: HTMLImageElement) {
  visibilityObserver ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (visibleSince.has(entry.target)) {
          visibleSince.set(entry.target, entry.intersectionRatio >= VISIBLE_RATIO ? entry.time : null);
        }
      }
    },
    { threshold: VISIBLE_RATIO },
  );
  visibleSince.set(image, null);
  visibilityObserver.observe(image);
  return () => {
    visibilityObserver?.unobserve(image);
    visibleSince.delete(image);
  };
}

export function usePosterReveal(reveal: 'instant' | 'fade' | undefined) {
  const [state, setState] = useState<'pending' | 'ready' | 'fading'>('pending');
  const ref = useCallback(
    (image: HTMLImageElement | null) => {
      if (!image || !reveal) return;

      const alreadyLoaded = image.complete && image.naturalWidth > 0;
      const stopObserving =
        reveal === 'fade' && !alreadyLoaded && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? observePoster(image)
          : undefined;
      let active = true;

      void image.decode().then(
        () => {
          if (!active) return;
          const since = visibleSince.get(image);
          const shouldFade = since != null && !document.hidden && performance.now() - since >= POSTER_FADE_AFTER;
          stopObserving?.();
          setState(shouldFade ? 'fading' : 'ready');
        },
        () => {
          if (!active) return;
          stopObserving?.();
          if (image.complete && image.naturalWidth > 0) setState('ready');
        },
      );

      return () => {
        active = false;
        stopObserving?.();
      };
    },
    [reveal],
  );

  return { ref: reveal ? ref : undefined, state: reveal ? state : undefined };
}
