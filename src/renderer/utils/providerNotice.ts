import { useEffect, useReducer, useSyncExternalStore } from 'react';
import { providerFailureCopy, readProviderFailure, type ProviderFailure } from '@/types/providerFailure';

const cooldowns = new Map<string, ProviderFailure>();
const listeners = new Set<() => void>();

export function rememberProviderFailure(failure: ProviderFailure) {
  if (!failure.retryAt || failure.retryAt <= Math.max(Date.now(), cooldowns.get(failure.provider)?.retryAt ?? 0))
    return;
  cooldowns.set(failure.provider, failure);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useProviderNotice(provider: string, error?: unknown) {
  const stored = useSyncExternalStore(subscribe, () => cooldowns.get(provider));
  const fromError = readProviderFailure(error);
  const active = (stored?.retryAt ?? 0) > Date.now() ? stored : undefined;
  const failure = active ?? (fromError?.provider === provider ? fromError : undefined);
  const retryAt = Math.max(active?.retryAt ?? 0, failure?.retryAt ?? 0);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      const remaining = retryAt - Date.now();
      tick();
      if (remaining > 0) timer = setTimeout(update, Math.min(1000, remaining));
    };
    if (retryAt > 0) timer = setTimeout(update, Math.max(0, Math.min(1000, retryAt - Date.now())));
    return () => clearTimeout(timer);
  }, [retryAt]);
  const retrySeconds = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
  const copy = failure ? providerFailureCopy(failure) : undefined;
  const description =
    failure?.kind === 'rate-limit' && !retrySeconds ? 'Puedes volver a intentar la consulta.' : copy?.description;
  return { failure, title: copy?.title, description, retrySeconds };
}

export function providerWaitText(seconds: number): string {
  if (seconds <= 60) return `${seconds} s`;
  if (seconds <= 3600) return `${Math.ceil(seconds / 60)} min`;
  return `${Math.ceil(seconds / 3600)} h`;
}
