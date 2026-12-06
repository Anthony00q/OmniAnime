import { useQuery, useInfiniteQuery } from '@tanstack/react-query';
import { hasNewCatalogItems } from '@/renderer/utils/catalogResults';
import { useDeferredProvider } from './internal';
import { retryProviderQuery, unwrap } from './unwrap';

export function useSearchAnime(query: string, enabled: boolean, providerOverride?: string | null) {
  const activeProvider = useDeferredProvider();
  const provider = providerOverride ?? activeProvider;

  return useQuery({
    queryKey: ['search', provider, query],
    queryFn: async () => unwrap(await window.api.invoke('search-anime', { query, provider }), { toast: false }),
    retry: false,
    enabled: enabled && query.trim().length >= 3,
    staleTime: 30 * 1000,
  });
}

export function useFiltersData() {
  const provider = useDeferredProvider();
  return useQuery({
    queryKey: ['filters', provider],
    queryFn: async () =>
      unwrap(await window.api.invoke('get-filters-data', { force: false, provider }), { toast: false }),
    staleTime: 30 * 60 * 1000,
    retry: retryProviderQuery,
  });
}

export function useCatalog(filters: Record<string, unknown>) {
  const provider = useDeferredProvider();
  return useInfiniteQuery({
    queryKey: ['catalog', provider, filters],
    queryFn: ({ pageParam }) =>
      window.api
        .invoke('get-catalog', { ...filters, page: pageParam, provider })
        .then((value) => unwrap(value, { toast: false })),
    initialPageParam: 1,
    retry: retryProviderQuery,
    getNextPageParam: (lastPage: any[], allPages: any[][]) => {
      if (!lastPage || lastPage.length === 0) return undefined;
      if (provider === 'jkanime' && String(filters.search || '').trim()) return undefined;
      if (!hasNewCatalogItems(lastPage, allPages.slice(0, -1))) return undefined;
      return allPages.length + 1;
    },
    staleTime: 2 * 60 * 1000,
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === provider ? previousData : undefined,
  });
}
