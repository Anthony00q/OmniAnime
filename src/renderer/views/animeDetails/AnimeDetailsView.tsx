import { useEffect, useLayoutEffect, useState, useRef, useMemo, useCallback, useDeferredValue } from 'react';
import {
  ArrowLeft,
  ArrowDownUp,
  Download,
  Loader2,
  Star,
  CheckSquare,
  Square,
  Search,
  X,
  List,
  BookOpen,
  FolderOpen,
  HardDrive,
  ChevronDown,
  ChevronUp,
  Link2,
  RefreshCcw,
  ListFilter,
  LayoutGrid,
} from 'lucide-react';
import { VList, type VListHandle } from 'virtua';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAtomValue, useSetAtom } from 'jotai';
import animeav1Icon from '@assets/provider-icons/animeav1-32.png';
import animeav1Icon2x from '@assets/provider-icons/animeav1-64.png';
import jkanimeIcon from '@assets/provider-icons/jkanime-32.png';
import jkanimeIcon2x from '@assets/provider-icons/jkanime-64.png';
import anilistIcon from '@assets/provider-icons/anilist-32.png';
import anilistIcon2x from '@assets/provider-icons/anilist-64.png';
import { outputDirsAtom, pendingCatalogGenreAtom, activeProviderAtom } from '@/renderer/store/atoms';
import { useAppNavigation } from '@/renderer/hooks/useAppNavigation';
import { parseEpisodeFilter } from '@/renderer/utils/episodeFilter';
import { parseEpisodeNumber } from '@/utils/episodeNumber';
import { useEpisodeView } from '@/renderer/utils/episodeView';
import { normalizeSeasonLabel } from '@/renderer/utils/seasonLabel';
import { HERO_DIM_MAX, HERO_DIM_DISTANCE, createHeroDimController } from '@/renderer/utils/heroDim';
import { useReducedMotion, useBusySpin } from '@/renderer/utils/motion';
import { buildExternalUrl, buildAniListUrl } from '@/utils/security/externalUrl';
import {
  useAnimeDetails,
  useDubAvailability,
  useAddToQueue,
  useConnectivityStatus,
  useDownloadedEpisodes,
  useJkEpisodeThumbs,
  useAniListBanner,
  useAniListStudio,
  useAniListId,
  useAniListLinkSource,
  AniListTransientError,
  useRetryAniList,
} from '@/renderer/hooks/useQueries';
import { shouldShowOfflineEmpty } from '@/renderer/utils/offlineEmpty';
import { EmptyState } from '@/renderer/components/ui/EmptyState';
import { isIpcFailError, unwrap } from '@/renderer/hooks/queries/unwrap';
import { Dialog } from '@/renderer/components/Dialog';
import { CustomNumberInput } from '@/renderer/components/CustomNumberInput';
import { AppTooltip } from '@/renderer/components/ui/AppTooltip';
import { ErrorState } from '@/renderer/components/ui/ErrorState';
import { useProviderNotice } from '@/renderer/utils/providerNotice';
import { LoadingState } from '@/renderer/components/ui/LoadingState';
import { PosterImage } from '@/renderer/components/anime/PosterImage';
import type { AnimeDetails, AnimeLanguage } from '@/types/anime';

import { getStatusStyles } from '@/renderer/views/animeDetails/model/animeDetailsModel';
import { EpisodeGridItem } from '@/renderer/views/animeDetails/components/EpisodeGridItem';
import { DetailsHeroBanner } from '@/renderer/views/animeDetails/components/DetailsHeroBanner';
import { EpisodeAvailabilityControl } from '@/renderer/views/animeDetails/components/EpisodeAvailabilityControl';
import { FranchiseRelationItem } from '@/renderer/views/animeDetails/components/FranchiseRelationItem';
import { AniListLinkDialog } from '@/renderer/views/animeDetails/components/AniListLinkDialog';
import { useGridCols } from '@/renderer/views/animeDetails/hooks/useGridCols';
import { useShouldVirtualize } from '@/renderer/views/animeDetails/hooks/useShouldVirtualize';

interface AnimeDetailsProps {
  slug: string;
  onBack: () => void;
  onSelectAnime?: (slug: string) => void;
  isActive?: boolean;
}

export function AnimeDetailsView({ slug, onBack, onSelectAnime, isActive }: AnimeDetailsProps) {
  const { data, isLoading, isError, error, refetch } = useAnimeDetails(slug);
  const isDetailsEmpty = !isLoading && !data;
  const { data: isOnline } = useConnectivityStatus(isDetailsEmpty && !!slug);
  const addToQueue = useAddToQueue();
  const activeProviderId = useAtomValue(activeProviderAtom);
  // Hero con solo banner de AniList o nada; sin provisional del proveedor.
  const anilistInput =
    !isLoading && data
      ? {
          title: data.title,
          alternativeTitles: data.alternativeTitles,
          providerYear: data.year,
          providerFormat: data.type,
          providerSeason: data.season,
          malId: data.malId,
          providerId: activeProviderId,
          slug: (data as AnimeDetails | undefined)?.slug || slug,
        }
      : null;
  const anilistEnabled = !isLoading && !!data;
  const retryAnilist = useRetryAniList(anilistInput);
  const {
    data: anilistBanner,
    isFetching: isBannerFetching,
    isSuccess: isAnilistSuccess,
    failureReason: anilistFailureReason,
    error: anilistError,
  } = useAniListBanner(anilistInput, anilistEnabled);
  // Estudio con el mismo match que el banner; si no identifica, se oculta.
  const { data: anilistStudio } = useAniListStudio(anilistInput, anilistEnabled);
  const { data: anilistId } = useAniListId(anilistInput, anilistEnabled);
  const { data: anilistLinkSource } = useAniListLinkSource(anilistInput, anilistEnabled);
  const {
    ref: anilistRetryIconRef,
    busy: isAnilistRetrying,
    run: runAnilistRetry,
  } = useBusySpin(`${activeProviderId}\u0000${slug}`);
  const {
    ref: queueSpinnerRef,
    busy: isQueueFeedbackBusy,
    run: runQueueFeedback,
  } = useBusySpin(`${activeProviderId}\u0000${slug}`);
  const isAddingToQueue = addToQueue.isPending || isQueueFeedbackBusy;
  const [scrollNode, setScrollNode] = useState<HTMLDivElement | null>(null);
  const [bannerFadeNode, setBannerFadeNode] = useState<HTMLDivElement | null>(null);
  const [heroNode, setHeroNode] = useState<HTMLDivElement | null>(null);
  const [heroBottom, setHeroBottom] = useState(0);
  const innerDimRef = useRef(0);
  const applyDimRef = useRef<() => void>(() => {});

  const handleVListScroll = useCallback((offset: number) => {
    const ratio = Math.min(1, Math.max(0, offset / HERO_DIM_DISTANCE));
    innerDimRef.current = ratio * HERO_DIM_MAX;
    applyDimRef.current();
  }, []);
  const reducedMotion = useReducedMotion();
  const isActiveRef = useRef(isActive);
  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    if (isActive === false) {
      setShowRangeModal(false);
      setShowDirPicker(false);
    }
  }, [isActive]);

  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [showRangeModal, setShowRangeModal] = useState(false);
  const [rangeFrom, setRangeFrom] = useState('1');
  const [rangeTo, setRangeTo] = useState('');
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [showFullSynopsis, setShowFullSynopsis] = useState(false);
  const [synopsisNode, setSynopsisNode] = useState<HTMLParagraphElement | null>(null);
  const [isSynopsisClamped, setIsSynopsisClamped] = useState(false);
  const [selectedLang, setSelectedLang] = useState<AnimeLanguage>('SUB');
  const selectionsRef = useRef<Record<AnimeLanguage, Set<number>>>({ SUB: new Set(), DUB: new Set() });
  const [showDirPicker, setShowDirPicker] = useState(false);
  const [selectedDirIndex, setSelectedDirIndex] = useState(0);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [epQuery, setEpQuery] = useState('');
  const [epView, setEpView] = useEpisodeView();

  useEffect(() => {
    setSelected(new Set());
    selectionsRef.current = { SUB: new Set(), DUB: new Set() };
    setSelectedLang('SUB');
    innerDimRef.current = 0;
    setRangeFrom('1');
    setRangeTo('');
    setRangeError(null);
    setShowFullSynopsis(false);
    setShowRangeModal(false);
    setShowDirPicker(false);
    setSelectedDirIndex(0);
    setSortDir('asc');
    setEpQuery('');
    setThumbWindow(null);
    lastThumbReqRef.current = '';
  }, [slug, activeProviderId]);

  // El póster del hero pasa de 46vh en ventanas bajas: el banner crece hasta
  // cubrirlo para que su fundido cierre la ficha en vez de dejar banda plana.
  useLayoutEffect(() => {
    if (!heroNode) return;
    const measure = () => setHeroBottom(heroNode.offsetTop + heroNode.offsetHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(heroNode);
    return () => observer.disconnect();
  }, [heroNode, slug]);

  useLayoutEffect(() => {
    const el = synopsisNode;
    if (!el) return;
    const check = () => setIsSynopsisClamped(el.scrollHeight > el.clientHeight + 1);
    check();
    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.ready.then(check).catch(() => {});
    }
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [synopsisNode, data?.description, showFullSynopsis]);

  useEffect(() => {
    if (!scrollNode || !bannerFadeNode) return;
    const controller = createHeroDimController(
      () => {
        const ratio = Math.min(1, Math.max(0, scrollNode.scrollTop / HERO_DIM_DISTANCE));
        return Math.max(ratio * HERO_DIM_MAX, innerDimRef.current);
      },
      (opacity) => {
        bannerFadeNode.style.opacity = String(opacity);
      },
      reducedMotion,
    );
    applyDimRef.current = controller.request;
    const onScroll = controller.request;
    scrollNode.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scrollNode.removeEventListener('scroll', onScroll);
      controller.dispose();
      applyDimRef.current = () => {};
    };
  }, [scrollNode, bannerFadeNode, slug, reducedMotion]);

  const supportsDub = activeProviderId === 'animeav1' && data?.supportsDub === true;

  const outputDirs = useAtomValue(outputDirsAtom);
  const { navigateToCatalog } = useAppNavigation();
  const setPendingGenre = useSetAtom(pendingCatalogGenreAtom);

  const dataSlug = (data as AnimeDetails | undefined)?.slug;
  const externalUrl = useMemo(
    () => buildExternalUrl(dataSlug || slug, activeProviderId),
    [activeProviderId, dataSlug, slug],
  );

  const providerName = activeProviderId === 'jkanime' ? 'JkAnime' : 'AnimeAV1';

  const anilistFailure = anilistFailureReason ?? anilistError;
  const knownLinkFailure = anilistFailure instanceof AniListTransientError ? anilistFailure : null;
  const currentAnilistId = anilistId ?? knownLinkFailure?.anilistId ?? null;
  const currentLinkSource = anilistLinkSource ?? knownLinkFailure?.linkSource ?? null;
  const [knownAnilistLink, setKnownAnilistLink] = useState<{
    provider: string;
    slug: string;
    id: number;
    source: 'auto' | 'manual' | null;
  } | null>(null);
  useEffect(() => {
    if (currentAnilistId !== null) {
      setKnownAnilistLink((previous) =>
        previous?.provider === activeProviderId &&
        previous.slug === slug &&
        previous.id === currentAnilistId &&
        previous.source === currentLinkSource
          ? previous
          : { provider: activeProviderId, slug, id: currentAnilistId, source: currentLinkSource },
      );
    } else if (anilistId === null || (isAnilistSuccess && !isBannerFetching)) setKnownAnilistLink(null);
  }, [activeProviderId, slug, anilistId, currentAnilistId, currentLinkSource, isAnilistSuccess, isBannerFetching]);
  const rememberedAnilistLink =
    anilistId !== null &&
    (!isAnilistSuccess || isBannerFetching) &&
    knownAnilistLink?.provider === activeProviderId &&
    knownAnilistLink.slug === slug
      ? knownAnilistLink
      : null;
  const linkedAnilistId = currentAnilistId ?? rememberedAnilistLink?.id ?? null;
  const isAnilistUnavailable = !!anilistFailure;
  const showAnilistRecovery = isAnilistUnavailable || isAnilistRetrying;
  const isAnilistPending = isBannerFetching && !isAnilistSuccess && !showAnilistRecovery;
  const [showAnilistPending, setShowAnilistPending] = useState(false);
  useEffect(() => {
    if (!isAnilistPending) {
      setShowAnilistPending(false);
      return;
    }
    const timer = setTimeout(() => setShowAnilistPending(true), 250);
    return () => clearTimeout(timer);
  }, [isAnilistPending]);
  const canLinkAnilist = isAnilistSuccess && !isAnilistUnavailable && !isBannerFetching && !linkedAnilistId;
  const isManualAnilistLink = (currentLinkSource ?? rememberedAnilistLink?.source) === 'manual';
  const anilistUrl = useMemo(() => buildAniListUrl(linkedAnilistId), [linkedAnilistId]);
  const [providerIconFailed, setProviderIconFailed] = useState(false);
  const [anilistIconFailed, setAnilistIconFailed] = useState(false);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);

  useEffect(() => {
    if (showAnilistRecovery) setLinkDialogOpen(false);
  }, [showAnilistRecovery]);

  useEffect(() => {
    setProviderIconFailed(false);
    setAnilistIconFailed(false);
  }, [activeProviderId, slug]);

  const handleOpenExternal = useCallback(async () => {
    if (!externalUrl) return;
    try {
      unwrap(await window.api.invoke('open-external-url', externalUrl));
    } catch (error) {
      if (!isIpcFailError(error)) toast.error('No se pudo abrir el enlace externo');
    }
  }, [externalUrl]);

  const handleOpenAniList = useCallback(async () => {
    if (!anilistUrl) return;
    try {
      unwrap(await window.api.invoke('open-external-url', anilistUrl));
    } catch (error) {
      if (!isIpcFailError(error)) toast.error('No se pudo abrir el enlace externo');
    }
  }, [anilistUrl]);

  useEffect(() => {
    if (data?.episodes?.length) {
      const lastEp = data.episodes[data.episodes.length - 1] as unknown;
      const maxEpNum =
        typeof lastEp === 'number'
          ? lastEp
          : ((lastEp as { episodeNumber?: number })?.episodeNumber ?? data.episodes.length);
      setRangeTo(String(maxEpNum));
    }
  }, [data?.episodes]);

  useEffect(() => {
    const handleClose = (e: Event) => {
      if (!isActiveRef.current) return;
      e.preventDefault();
      if (showRangeModal) {
        setShowRangeModal(false);
      } else if (showDirPicker) {
        setShowDirPicker(false);
      }
    };
    window.addEventListener('close-modals', handleClose);
    return () => window.removeEventListener('close-modals', handleClose);
  }, [showRangeModal, showDirPicker]);

  const cols = useGridCols();

  const episodeThumbnails = data?.episodeThumbnails;
  interface VisibleEpisode {
    num: number;
    title?: string;
    thumbnail?: string;
  }
  const publishedEpisodes = useMemo<VisibleEpisode[]>(() => {
    const eps = data?.episodes;
    if (!eps) return [];
    return eps.map((e: unknown, i: number) => {
      const num = typeof e === 'number' ? e : ((e as { episodeNumber?: number })?.episodeNumber ?? i + 1);
      const title = (e as { title?: string })?.title;
      return { num, title };
    });
  }, [data?.episodes]);

  const episodeNumbers = useMemo(() => publishedEpisodes.map(({ num }) => num), [publishedEpisodes]);
  const downloadedEpisodes = useDownloadedEpisodes(
    isActive &&
      episodeNumbers.length > 0 &&
      (activeProviderId === 'animeav1' || activeProviderId === 'jkanime') &&
      (selectedLang === 'SUB' || supportsDub)
      ? { providerId: activeProviderId, slug: dataSlug || slug, lang: selectedLang }
      : null,
    slug,
    outputDirs,
  );
  const downloadedCount = useMemo(
    () => episodeNumbers.filter((num) => downloadedEpisodes?.has(num)).length,
    [downloadedEpisodes, episodeNumbers],
  );
  const allEpisodes = useMemo(
    () => publishedEpisodes.map((episode) => ({ ...episode, thumbnail: episodeThumbnails?.[episode.num] })),
    [publishedEpisodes, episodeThumbnails],
  );

  // Orden + filtro solo-vista: la selección (por número) no se ve afectada.
  const episodeFilter = useMemo(() => parseEpisodeFilter(epQuery, episodeNumbers), [epQuery, episodeNumbers]);
  const visibleEpisodes = useMemo<VisibleEpisode[]>(() => {
    const list = episodeFilter ? allEpisodes.filter((e) => episodeFilter.has(e.num)) : [...allEpisodes];
    list.sort((a, b) => (sortDir === 'asc' ? a.num - b.num : b.num - a.num));
    return list;
  }, [allEpisodes, episodeFilter, sortDir]);
  const visibleEpNums = useMemo(() => visibleEpisodes.map((e) => e.num), [visibleEpisodes]);
  const hiddenSelected = episodeFilter
    ? selected.size - visibleEpNums.filter((number) => selected.has(number)).length
    : 0;

  const rows = useMemo(() => {
    const r: VisibleEpisode[][] = [];
    for (let i = 0; i < visibleEpisodes.length; i += cols) r.push(visibleEpisodes.slice(i, i + cols));
    return r;
  }, [visibleEpisodes, cols]);

  const withThumbs = epView === 'cards';
  const hasEpTitles = useMemo(
    () => visibleEpisodes.some((e) => !!e.title && e.title !== 'Sin título'),
    [visibleEpisodes],
  );
  const { should: shouldVirtualize, containerRef: episodesRef } = useShouldVirtualize(
    !!data && !isLoading && !isError,
    rows.length,
    cols,
    withThumbs,
    hasEpTitles,
  );

  // Cola JK: thumbs del rango visible sin tocar el eager.
  const queryClient = useQueryClient();
  const deferredProvider = useDeferredValue(useAtomValue(activeProviderAtom));
  const detailsNotice = useProviderNotice(deferredProvider, error);
  const showOfflineDetails =
    (!detailsNotice.failure || detailsNotice.failure.kind === 'connection') &&
    shouldShowOfflineEmpty(data ? 1 : 0, isOnline);
  const [thumbWindow, setThumbWindow] = useState<{ slug: string; from: number; to: number } | null>(null);
  const vlistRef = useRef<VListHandle | null>(null);
  const [dubVisible, setDubVisible] = useState<number[]>([]);
  const dubEnabled =
    selectedLang === 'DUB' &&
    supportsDub &&
    isActive !== false &&
    dataSlug === slug &&
    activeProviderId === deferredProvider;
  const dub = useDubAvailability(
    queryClient,
    deferredProvider,
    slug,
    episodeNumbers,
    dubVisible.length ? dubVisible : visibleEpNums,
    dubEnabled,
  );
  const dubNotice = useProviderNotice(deferredProvider, dub.error);
  const selectableEpNums = useMemo(
    () => (selectedLang === 'DUB' ? episodeNumbers.filter((num) => dub.states[num] === 'available') : episodeNumbers),
    [selectedLang, episodeNumbers, dub.states],
  );
  const selectableSet = useMemo(() => new Set(selectableEpNums), [selectableEpNums]);
  const selectableSetRef = useRef(selectableSet);
  useLayoutEffect(() => {
    selectableSetRef.current = selectableSet;
  }, [selectableSet]);
  const visibleSelectable = useMemo(
    () => visibleEpNums.filter((num) => selectableSet.has(num)),
    [visibleEpNums, selectableSet],
  );
  const dubCounts = useMemo(() => {
    let available = 0,
      pending = 0,
      errors = 0,
      unsupported = 0;
    for (const num of episodeNumbers) {
      const state = dub.states[num];
      if (state === 'available') available++;
      else if (!state) pending++;
      else if (state === 'error') errors++;
      else if (state === 'unsupported') unsupported++;
    }
    return { available, pending, errors, unsupported };
  }, [episodeNumbers, dub.states]);

  useEffect(() => {
    if (!dubEnabled || !episodesRef.current) {
      setDubVisible([]);
      return;
    }
    const container = episodesRef.current;
    const visible = new Set<number>();
    const observed = new Set<Element>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const publish = () => {
      clearTimeout(timer);
      timer = setTimeout(
        () =>
          setDubVisible((prev) => {
            const next = [...visible].sort((a, b) => a - b);
            return prev.length === next.length && prev.every((num, index) => num === next[index]) ? prev : next;
          }),
        80,
      );
    };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const num = Number((entry.target as HTMLElement).dataset.episodeNumber);
        if (entry.isIntersecting) visible.add(num);
        else visible.delete(num);
      }
      publish();
    });
    const sync = () => {
      for (const node of observed) {
        if (!container.contains(node)) {
          observer.unobserve(node);
          observed.delete(node);
          visible.delete(Number((node as HTMLElement).dataset.episodeNumber));
        }
      }
      for (const node of Array.from(container.querySelectorAll('[data-episode-number]'))) {
        if (!observed.has(node)) {
          observed.add(node);
          observer.observe(node);
        }
      }
      publish();
    };
    sync();
    const mutations = new MutationObserver(sync);
    mutations.observe(container, { childList: true, subtree: true });
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      mutations.disconnect();
    };
  }, [dubEnabled, episodesRef, shouldVirtualize, epView, rows, isLoading]);

  const changeLanguage = useCallback(
    (lang: AnimeLanguage) => {
      if (lang === selectedLang || (lang === 'DUB' && !supportsDub)) return;
      selectionsRef.current[selectedLang] = new Set(selected);
      setSelectedLang(lang);
      setSelected(new Set(selectionsRef.current[lang]));
      setShowRangeModal(false);
      setShowDirPicker(false);
    },
    [selectedLang, selected, supportsDub],
  );

  useEffect(() => {
    if (selectedLang !== 'DUB') return;
    setSelected((prev) => {
      const next = new Set([...prev].filter((num) => selectableSet.has(num)));
      return next.size === prev.size ? prev : next;
    });
  }, [selectedLang, selectableSet]);
  const lastThumbReqRef = useRef<string>('');
  const requestTailThumbs = useCallback(() => {
    if (
      !isActive ||
      deferredProvider !== 'jkanime' ||
      !withThumbs ||
      dataSlug !== slug ||
      !data ||
      shouldVirtualize === null
    )
      return;
    const thumbs = ((data as AnimeDetails).episodeThumbnails || {}) as Record<number, string>;
    let nums: number[];
    if (shouldVirtualize && vlistRef.current) {
      const h = vlistRef.current;
      const count = rows.length;
      if (count === 0) return;
      const clampRow = (r: number) => Math.max(0, Math.min(count - 1, r));
      const start = clampRow(h.findItemIndex(h.scrollOffset));
      const end = clampRow(h.findItemIndex(h.scrollOffset + h.viewportSize));
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      nums = rows.slice(lo, hi + 1).flatMap((row) => row.map((e) => e.num));
    } else if (!shouldVirtualize) {
      nums = visibleEpisodes.map((e) => e.num);
    } else {
      return;
    }
    const missing = nums.filter((n) => thumbs[n] === undefined);
    if (missing.length === 0) return;
    const from = Math.min(...missing);
    const to = Math.max(...missing);
    const key = `${slug}:${from}-${to}`;
    if (lastThumbReqRef.current === key) return;
    lastThumbReqRef.current = key;
    setThumbWindow((prev) => (prev?.slug === slug && prev.from === from && prev.to === to ? prev : { slug, from, to }));
  }, [isActive, deferredProvider, withThumbs, data, dataSlug, shouldVirtualize, rows, visibleEpisodes, slug]);

  useEffect(() => {
    requestTailThumbs();
  }, [requestTailThumbs]);

  const currentThumbWindow = thumbWindow?.slug === slug ? thumbWindow : null;
  const {
    data: tailThumbs,
    error: thumbsError,
    refetch: retryThumbs,
  } = useJkEpisodeThumbs(
    slug,
    deferredProvider,
    currentThumbWindow?.from ?? null,
    currentThumbWindow?.to ?? null,
    !!isActive && withThumbs && dataSlug === slug && !isLoading,
  );
  const thumbsNotice = useProviderNotice(deferredProvider, thumbsError);

  useEffect(() => {
    if (!tailThumbs || Object.keys(tailThumbs).length === 0) return;
    if (dataSlug !== slug) return;
    queryClient.setQueryData(['details', deferredProvider, slug], (old: unknown) => {
      if (!old || typeof old !== 'object') return old;
      const prev = ((old as { episodeThumbnails?: Record<string, string> }).episodeThumbnails || {}) as Record<
        string,
        string
      >;
      let changed = false;
      const next = { ...prev };
      for (const [k, v] of Object.entries(tailThumbs)) {
        if (next[k] === undefined && v) {
          next[k] = v;
          changed = true;
        }
      }
      if (!changed) return old;
      return { ...(old as object), episodeThumbnails: next };
    });
  }, [tailThumbs, slug, dataSlug, deferredProvider, queryClient]);

  const toggleEp = useCallback((num: number) => {
    if (!selectableSetRef.current.has(num)) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(num)) next.delete(num);
      else next.add(num);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    if (selectedLang === 'DUB' && visibleEpNums.some((num) => !dub.states[num])) {
      toast.info('Espera a que termine la comprobación de estos episodios.', { id: 'dub-selection-pending' });
      return;
    }
    setSelected(new Set<number>(visibleSelectable));
    if (selectedLang === 'DUB' && visibleEpNums.some((num) => dub.states[num] === 'error')) {
      toast.warning('No se incluyeron los episodios que no se pudieron comprobar.', { id: 'dub-selection-errors' });
    }
  }, [selectedLang, visibleEpNums, visibleSelectable, dub.states]);
  const selectNone = useCallback(() => setSelected(new Set<number>()), []);

  const applyRange = useCallback(() => {
    const from = parseEpisodeNumber(rangeFrom);
    const to = parseEpisodeNumber(rangeTo);
    if (from === null || to === null || from > to) {
      setRangeError('Introduce un rango válido: el episodio final debe ser igual o mayor que el inicial.');
      return;
    }
    if (selectedLang === 'DUB' && episodeNumbers.some((num) => num >= from && num <= to && !dub.states[num])) {
      setRangeError('Todavía se están comprobando episodios de este rango.');
      return;
    }
    const inRange = new Set<number>(selectableEpNums.filter((n: number) => n >= from && n <= to));
    setSelected(inRange);
    setRangeError(null);
    setShowRangeModal(false);
    if (
      selectedLang === 'DUB' &&
      episodeNumbers.some((num) => num >= from && num <= to && dub.states[num] === 'error')
    ) {
      toast.warning('No se incluyeron los episodios que no se pudieron comprobar.', { id: 'dub-selection-errors' });
    }
  }, [rangeFrom, rangeTo, selectableEpNums, selectedLang, episodeNumbers, dub.states]);

  const handleDownloadSelected = async () => {
    if (selected.size === 0) return toast.error('No hay episodios seleccionados');

    if (outputDirs.length > 1) {
      setShowDirPicker(true);
      return;
    }

    await executeDownload(0);
  };

  const executeDownload = async (dirIndex: number) => {
    if (isAddingToQueue) return;
    if (!data) {
      toast.error('No hay datos del anime para descargar');
      return;
    }
    setShowDirPicker(false);
    const eps = Array.from(selected)
      .filter((num) => selectableSet.has(num))
      .sort((a, b) => a - b);
    if (!eps.length || activeProviderId !== deferredProvider) return;
    await runQueueFeedback(() =>
      addToQueue
        .mutateAsync({
          slug: data.slug,
          animeTitle: data.title,
          episodes: eps,
          preferredServer: 'Auto',
          lang: selectedLang,
          outputDirIndex: dirIndex,
          provider: deferredProvider,
        })
        .catch(() => undefined),
    );
  };

  if (!slug) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background p-8">
        <EmptyState
          variant="page"
          isActive={isActive}
          icon={<BookOpen aria-hidden="true" />}
          title="Ficha de información"
          description="Selecciona un anime en Inicio o Catálogo para consultar su ficha y descargar sus episodios."
          actionLabel="Ir al catálogo"
          onAction={() => navigateToCatalog()}
        />
      </div>
    );
  }

  if (isLoading) {
    return <LoadingState className="h-full bg-background" label="Cargando detalles" />;
  }

  if (!data) {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-background">
        <ErrorState
          title={
            showOfflineDetails
              ? 'Sin conexión a internet'
              : (detailsNotice.title ?? 'No se pudieron cargar los detalles')
          }
          description={
            showOfflineDetails
              ? 'No se pudieron cargar los detalles. Comprueba tu conexión e inténtalo de nuevo.'
              : detailsNotice.description
          }
          retrySeconds={detailsNotice.retrySeconds}
          onRetry={() => refetch()}
        />
        <button
          type="button"
          onClick={onBack}
          className="-mt-10 rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          Volver
        </button>
      </div>
    );
  }

  const statusStyles = getStatusStyles(data.status);

  return (
    <div className="relative flex h-full min-w-0 flex-col overflow-hidden bg-background">
      <div
        style={heroBottom > 0 ? { height: `max(46vh, ${heroBottom}px)` } : undefined}
        className="absolute left-0 top-0 z-0 h-[46vh] min-h-[240px] w-full overflow-hidden bg-background bg-gradient-to-b from-secondary/20 via-background/60 to-background"
      >
        {anilistBanner && (
          <DetailsHeroBanner
            key={anilistBanner}
            src={anilistBanner}
            title={data.title}
            priority={isActive !== false}
            onDimNode={setBannerFadeNode}
          />
        )}
      </div>

      <div
        data-view-scroller
        ref={setScrollNode}
        className="details-scroll isolate z-10 flex h-full min-w-0 flex-col overflow-y-auto"
      >
        <div className="sticky top-0 z-20 flex items-center justify-between px-4 pb-4 pt-12 sm:px-6 sm:pb-6 sm:pt-14">
          <button
            type="button"
            onClick={onBack}
            className="group relative flex items-center gap-2 rounded-full border border-white/10 bg-black/40 px-3 py-2 text-sm font-medium text-white backdrop-blur-md transition-[background-color,border-color,box-shadow,transform] duration-200 hover:bg-black/60 hover:border-white/20 hover:shadow-lg hover:shadow-black/20 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 sm:px-4"
          >
            <ArrowLeft className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5" /> Volver
          </button>
        </div>

        <div
          ref={setHeroNode}
          className="@container/details-hero relative flex shrink-0 flex-col gap-5 px-4 pb-6 sm:flex-row sm:gap-8 sm:px-8 md:px-10 md:pb-8"
        >
          <div className="sala-frame w-36 shrink-0 self-center overflow-hidden rounded-xl border border-border/60 bg-card sm:self-start @2xl/details-hero:w-48 @4xl/details-hero:w-64">
            <PosterImage
              src={data.poster}
              alt={data.title}
              priority={!!isActive}
              fallbackLabel={data.title}
              className="aspect-[2/3] h-auto w-full object-cover"
            />
          </div>

          <div className="flex min-w-0 flex-col items-center justify-center pb-2 text-center sm:items-start sm:justify-start sm:pb-4 sm:pt-1 sm:text-left">
            <h1 className="select-text cursor-text text-2xl font-bold leading-[1.05] tracking-[-0.025em] text-white sm:text-3xl xl:text-[44px]">
              {data.title}
            </h1>

            {(data.japaneseTitle || (data.alternativeTitles && data.alternativeTitles.length > 0)) && (
              <h2 className="mb-4 mt-2 select-text cursor-text font-sans text-sm font-medium text-white/75 sm:mb-5 sm:text-base">
                {data.japaneseTitle || data.alternativeTitles?.join(', ')}
              </h2>
            )}

            <p className="mb-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[13px] font-medium text-muted-foreground sm:mb-5 sm:justify-start">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`inline-flex h-2 w-2 shrink-0 rounded-full ${statusStyles.dotBg}`}
                  aria-hidden="true"
                ></span>
                <span className={`font-semibold ${statusStyles.text}`}>{data.status || 'Desconocido'}</span>
              </span>
              {data.year && (
                <>
                  <span aria-hidden="true" className="text-border-strong">
                    |
                  </span>
                  <span className="tabular-nums">{data.year}</span>
                </>
              )}
              {data.type && (
                <>
                  <span aria-hidden="true" className="text-border-strong">
                    |
                  </span>
                  <span>{data.type}</span>
                </>
              )}
              {data.category &&
                data.category.trim().toLowerCase() !==
                  String(data.type || '')
                    .trim()
                    .toLowerCase() && (
                  <>
                    <span aria-hidden="true" className="text-border-strong">
                      |
                    </span>
                    <span>{data.category}</span>
                  </>
                )}
              {data.score > 0 && (
                <>
                  <span aria-hidden="true" className="text-border-strong">
                    |
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                    <Star className="h-3.5 w-3.5 fill-current text-text-tertiary" aria-hidden="true" />
                    <span className="tabular-nums">{data.score}</span>
                    {data.votes > 0 && (
                      <span className="font-medium tabular-nums text-muted-foreground">
                        ({new Intl.NumberFormat('es', { notation: 'compact' }).format(data.votes)})
                      </span>
                    )}
                  </span>
                </>
              )}
            </p>

            {data.genres && data.genres.length > 0 && (
              <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 sm:justify-start">
                {data.genres.map((g: string, idx: number) => (
                  <span key={idx} className="inline-flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        setPendingGenre(g);
                        navigateToCatalog();
                      }}
                      aria-label={`Ver ${g} en el catálogo`}
                      className="rounded px-1 py-0.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                    >
                      {g}
                    </button>
                  </span>
                ))}
              </p>
            )}
          </div>
        </div>

        <div className="hero-seam-fade relative grid flex-1 grid-cols-1 gap-8 bg-background px-4 py-6 sm:px-8 md:px-10 md:py-8 xl:grid-cols-3 xl:gap-12">
          <div className="min-w-0 space-y-8 xl:col-span-2">
            <section>
              <h3 className="text-xl font-bold mb-3 text-foreground">Sinopsis</h3>
              <div>
                <p
                  ref={setSynopsisNode}
                  className={`text-muted-foreground leading-relaxed select-text cursor-text ${showFullSynopsis ? '' : 'line-clamp-4'}`}
                >
                  {data.description || 'No hay sinopsis disponible para este anime.'}
                </p>
                {data.description && (showFullSynopsis || isSynopsisClamped) && (
                  <button
                    onClick={() => setShowFullSynopsis((p) => !p)}
                    aria-expanded={showFullSynopsis}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary transition-colors hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                  >
                    {showFullSynopsis ? (
                      <>
                        Leer menos <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        Leer más <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    )}
                  </button>
                )}
              </div>
            </section>

            {isError && (
              <ErrorState
                compact
                title={detailsNotice.title}
                description={detailsNotice.description}
                retrySeconds={detailsNotice.retrySeconds}
                onRetry={() => refetch()}
              />
            )}
            <section ref={episodesRef} className="@container/episodes">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h3 className="shrink-0 text-xl font-bold text-foreground">Episodios</h3>
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <EpisodeAvailabilityControl
                    lang={selectedLang}
                    scopeKey={`${activeProviderId}:${slug}`}
                    isActive={isActive}
                    subLabel={
                      episodeFilter
                        ? `${visibleEpisodes.length} de ${allEpisodes.length}`
                        : `${allEpisodes.length} disponibles`
                    }
                    totalEpisodes={episodeNumbers.length}
                    counts={dubCounts}
                    checking={dub.checking}
                    onRetry={dub.retry}
                    notice={dub.error ? dubNotice : undefined}
                  />
                  <div className="group relative">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={epQuery}
                      onChange={(event) => setEpQuery(event.target.value)}
                      placeholder="7, 5-7…"
                      aria-label="Buscar episodios por número"
                      autoComplete="off"
                      className="search-input h-8 w-28 rounded-lg border border-border/60 bg-secondary/50 pl-8 pr-7 text-xs text-foreground transition-[border-color,background-color] placeholder:text-muted-foreground/60 hover:border-border-strong focus:outline-none [&::-webkit-search-cancel-button]:hidden"
                    />
                    {epQuery && (
                      <button
                        type="button"
                        onClick={() => setEpQuery('')}
                        aria-label="Limpiar búsqueda de episodios"
                        className="absolute right-1.5 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <AppTooltip content={sortDir === 'asc' ? 'Menor a mayor' : 'Mayor a menor'}>
                    <button
                      type="button"
                      onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                      aria-label={sortDir === 'asc' ? 'Ordenar de mayor a menor' : 'Ordenar de menor a mayor'}
                      aria-pressed={sortDir === 'desc'}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                    >
                      <ArrowDownUp className="h-4 w-4" />
                    </button>
                  </AppTooltip>
                  <div
                    role="group"
                    aria-label="Vista de episodios"
                    className="flex flex-none items-center rounded-lg border border-border/60 bg-surface p-0.5"
                  >
                    {(
                      [
                        ['cards', 'Miniaturas', LayoutGrid],
                        ['list', 'Lista', List],
                      ] as const
                    ).map(([value, label, Icon]) => (
                      <AppTooltip key={value} content={label}>
                        <button
                          type="button"
                          aria-label={label}
                          aria-pressed={epView === value}
                          data-native-tab
                          data-keep-focus
                          onClick={() => setEpView(value)}
                          className={`grid size-11 place-items-center rounded-md transition-colors ${
                            epView === value
                              ? 'bg-surface-elevated text-foreground'
                              : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                          }`}
                        >
                          <Icon className="size-4" aria-hidden="true" />
                        </button>
                      </AppTooltip>
                    ))}
                  </div>
                </div>
              </div>

              <div
                data-episode-selection-toolbar
                className="mb-2 grid min-w-0 grid-cols-1 items-center gap-x-4 gap-y-2 @[424px]/episodes:mb-4 @[424px]/episodes:grid-cols-[minmax(0,1fr)_auto] @[720px]/episodes:mb-2"
              >
                <div className="col-span-full flex min-w-0 flex-wrap items-center gap-1 @[720px]/episodes:col-span-1">
                  <button
                    type="button"
                    onClick={selectAll}
                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 cursor-pointer"
                  >
                    <CheckSquare className="w-3.5 h-3.5" /> Todos
                  </button>
                  <button
                    type="button"
                    onClick={selectNone}
                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" /> Ninguno
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRangeError(null);
                      setShowRangeModal(true);
                    }}
                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 cursor-pointer"
                  >
                    <List className="w-3.5 h-3.5" /> Rango...
                  </button>

                  {supportsDub && (
                    <div
                      role="group"
                      aria-label="Idioma de descarga"
                      className="ml-0 flex items-center rounded-full border border-border/60 bg-secondary/50 p-0.5 sm:ml-2"
                    >
                      {(['SUB', 'DUB'] as const).map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => changeLanguage(lang)}
                          aria-label={lang === 'SUB' ? 'Descargar subtitulado' : 'Descargar doblado'}
                          aria-pressed={selectedLang === lang}
                          className={`relative rounded-full px-3 py-1 text-[11px] font-semibold transition-colors before:absolute before:inset-x-0 before:-inset-y-2 before:content-[''] ${selectedLang === lang ? 'bg-surface-elevated text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                          {lang}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex min-w-0 flex-wrap items-center justify-end gap-3 @[424px]/episodes:col-start-2 @[424px]/episodes:row-start-2 @[720px]/episodes:row-start-1 @[720px]/episodes:flex-nowrap">
                  <span className="w-[20ch] shrink-0 text-right text-xs font-medium tabular-nums text-muted-foreground">
                    {selected.size} {selected.size === 1 ? 'seleccionado' : 'seleccionados'}
                    {hiddenSelected > 0 && <span className="block">{hiddenSelected} fuera del filtro</span>}
                  </span>
                  <button
                    type="button"
                    onClick={handleDownloadSelected}
                    disabled={selected.size === 0 || isAddingToQueue}
                    data-keep-focus
                    className={`flex min-h-11 w-40 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-xs font-semibold tabular-nums transition-colors enabled:hover:bg-[color-mix(in_srgb,var(--color-primary)_88%,black)] ${
                      isAddingToQueue
                        ? 'cursor-default bg-primary text-primary-foreground'
                        : 'bg-primary text-primary-foreground disabled:cursor-not-allowed disabled:bg-surface-elevated disabled:text-muted-foreground'
                    }`}
                  >
                    <Loader2
                      ref={queueSpinnerRef}
                      aria-hidden="true"
                      className={`size-3.5 shrink-0 ${isAddingToQueue ? '' : 'hidden'}`}
                    />
                    {isAddingToQueue ? (
                      'Añadiendo…'
                    ) : (
                      <>
                        <Download aria-hidden="true" className="size-3.5 shrink-0" />
                        Descargar ({selected.size})
                      </>
                    )}
                  </button>
                </div>

                {outputDirs.length > 0 && episodeNumbers.length > 0 && (
                  <div className="flex min-h-5 min-w-0 items-center gap-1.5 text-xs tabular-nums text-muted-foreground @[424px]/episodes:col-start-1 @[424px]/episodes:row-start-2 @[720px]/episodes:col-span-full">
                    {downloadedEpisodes && (
                      <>
                        <HardDrive aria-hidden="true" className="size-3.5 shrink-0 text-success" />
                        <span>
                          {downloadedCount} {downloadedCount === 1 ? 'descargado' : 'descargados'}
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>

              {withThumbs && Boolean(thumbsError) && thumbsNotice.failure && (
                <ErrorState
                  compact
                  title={thumbsNotice.title}
                  description={thumbsNotice.description}
                  retrySeconds={thumbsNotice.retrySeconds}
                  onRetry={() => retryThumbs()}
                />
              )}
              {rows.length === 0 ? (
                episodeFilter ? (
                  <div className="flex flex-col items-center gap-3 py-8 text-center">
                    <p className="text-sm text-muted-foreground">Sin coincidencias para «{epQuery.trim()}»</p>
                    <button
                      type="button"
                      onClick={() => setEpQuery('')}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                    >
                      Limpiar búsqueda
                    </button>
                  </div>
                ) : (
                  <div className="py-8 text-center text-sm text-muted-foreground">No hay episodios disponibles</div>
                )
              ) : shouldVirtualize === null ? null : shouldVirtualize ? (
                <VList
                  data={rows}
                  ref={vlistRef}
                  onScroll={handleVListScroll}
                  onScrollEnd={requestTailThumbs}
                  style={{ height: '55vh', maxHeight: '55vh' }}
                  className="custom-scrollbar pr-2"
                >
                  {(row, rowIndex) => (
                    <div
                      key={rowIndex}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                        gap: '12px',
                        paddingBottom: '12px',
                      }}
                    >
                      {row.map(({ num, title, thumbnail }) => (
                        <EpisodeGridItem
                          key={num}
                          num={num}
                          title={title}
                          thumbnail={withThumbs ? thumbnail : undefined}
                          isChecked={selected.has(num)}
                          isListView={!withThumbs}
                          isDownloaded={downloadedEpisodes?.has(num) ?? false}
                          availability={selectedLang === 'DUB' ? dub.states[num] || 'pending' : undefined}
                          onToggle={toggleEp}
                        />
                      ))}
                    </div>
                  )}
                </VList>
              ) : (
                <div
                  className="grid pr-2"
                  style={{
                    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                    gap: '12px',
                  }}
                >
                  {visibleEpisodes.map(({ num, title, thumbnail }: VisibleEpisode) => (
                    <EpisodeGridItem
                      key={num}
                      num={num}
                      title={title}
                      thumbnail={withThumbs ? thumbnail : undefined}
                      isChecked={selected.has(num)}
                      isListView={!withThumbs}
                      isDownloaded={downloadedEpisodes?.has(num) ?? false}
                      availability={selectedLang === 'DUB' ? dub.states[num] || 'pending' : undefined}
                      onToggle={toggleEp}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>

          <div className="space-y-6">
            <div className="p-5 rounded-xl bg-card border border-border/50">
              <h4 className="font-sans font-semibold mb-1 text-foreground border-b border-border pb-2">Detalles</h4>
              <ul className="text-sm">
                <li className="flex items-center justify-between gap-3 border-b border-border/40 py-2.5 last:border-0">
                  <span className="text-[13px] text-muted-foreground">Tipo</span>
                  <span className="min-w-0 text-right text-sm font-medium text-foreground [overflow-wrap:anywhere]">
                    {data.type || 'TV'}
                  </span>
                </li>
                {normalizeSeasonLabel(data.season) && (
                  <li className="flex items-center justify-between gap-3 border-b border-border/40 py-2.5 last:border-0">
                    <span className="text-[13px] text-muted-foreground">Temporada</span>
                    <span className="min-w-0 text-right text-sm font-medium tabular-nums text-foreground [overflow-wrap:anywhere]">
                      {normalizeSeasonLabel(data.season)}
                    </span>
                  </li>
                )}
                {activeProviderId === 'jkanime' && data.spokenLanguages && data.spokenLanguages.length > 0 && (
                  <li className="flex items-center justify-between gap-3 border-b border-border/40 py-2.5 last:border-0">
                    <span className="text-[13px] text-muted-foreground">Idioma</span>
                    <span className="min-w-0 text-right text-sm font-medium text-foreground [overflow-wrap:anywhere]">
                      {data.spokenLanguages.join(', ')}
                    </span>
                  </li>
                )}
                {externalUrl && (
                  <li className="py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[13px] text-muted-foreground">Fuente</span>
                      <span
                        data-details-source-actions
                        className="grid shrink-0 grid-cols-[30px_46px_30px] items-center gap-4"
                      >
                        <AppTooltip content={`Ver en ${providerName}`}>
                          <button
                            type="button"
                            onClick={handleOpenExternal}
                            data-details-provider-action
                            aria-label={`Abrir ${data.title} en ${providerName} en el navegador`}
                            className="relative inline-flex h-[30px] items-center justify-center rounded-md border border-transparent bg-secondary/50 text-[11px] font-medium text-foreground transition-colors after:absolute after:-inset-2 hover:bg-secondary hover:border-border/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                          >
                            {providerIconFailed ? (
                              <span aria-hidden="true">{activeProviderId === 'jkanime' ? 'JK' : 'AV1'}</span>
                            ) : (
                              <img
                                src={activeProviderId === 'jkanime' ? jkanimeIcon : animeav1Icon}
                                srcSet={`${activeProviderId === 'jkanime' ? jkanimeIcon2x : animeav1Icon2x} 2x`}
                                width={20}
                                height={20}
                                alt=""
                                aria-hidden="true"
                                draggable={false}
                                decoding="async"
                                className="h-5 w-5 rounded-[3px] object-contain"
                                onError={() => setProviderIconFailed(true)}
                              />
                            )}
                          </button>
                        </AppTooltip>
                        {anilistUrl ? (
                          <span className="relative col-start-2 flex justify-center">
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute -left-1 top-1/2 -translate-x-1/2 -translate-y-1/2 text-xs text-muted-foreground"
                            >
                              /
                            </span>
                            <AppTooltip content="Ver en AniList">
                              <button
                                type="button"
                                onClick={handleOpenAniList}
                                aria-label={`Abrir ${data.title} en AniList en el navegador`}
                                className="relative inline-flex min-h-5 box-content items-center justify-center rounded-md border border-transparent bg-secondary/50 p-1 text-foreground transition-colors after:absolute after:-inset-2 hover:bg-secondary hover:border-border/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                              >
                                {anilistIconFailed ? (
                                  <span className="px-1 text-xs font-medium">AniList</span>
                                ) : (
                                  <img
                                    src={anilistIcon}
                                    srcSet={`${anilistIcon2x} 2x`}
                                    width={20}
                                    height={20}
                                    alt=""
                                    aria-hidden="true"
                                    draggable={false}
                                    decoding="async"
                                    className="h-5 w-5 rounded-[3px] object-contain"
                                    onError={() => setAnilistIconFailed(true)}
                                  />
                                )}
                              </button>
                            </AppTooltip>
                          </span>
                        ) : isAnilistPending && showAnilistPending ? (
                          <span
                            role="status"
                            aria-label="Consultando AniList"
                            className="col-start-2 h-1.5 w-4 justify-self-center rounded-full bg-border-strong/50"
                          />
                        ) : null}
                        {!showAnilistRecovery && !isBannerFetching && (anilistUrl || canLinkAnilist) && (
                          <AppTooltip content={anilistUrl ? 'Cambiar vínculo de AniList' : 'Vincular con AniList'}>
                            <button
                              type="button"
                              onClick={() => setLinkDialogOpen(true)}
                              aria-label={anilistUrl ? 'Cambiar el vínculo de AniList' : 'Vincular con AniList'}
                              className="relative col-start-3 inline-flex items-center justify-center rounded-md border border-transparent bg-secondary/50 p-1 text-foreground transition-colors after:absolute after:-inset-2 hover:bg-secondary hover:border-border/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                            >
                              <Link2 className="h-5 w-5" aria-hidden="true" />
                            </button>
                          </AppTooltip>
                        )}
                        {showAnilistRecovery ? (
                          <AppTooltip content="Reintentar consulta de AniList">
                            <button
                              type="button"
                              aria-label="Reintentar consulta de AniList"
                              disabled={isAnilistRetrying}
                              aria-busy={isAnilistRetrying}
                              onClick={() => {
                                void runAnilistRetry(retryAnilist)
                                  .then((result) => {
                                    if (result === undefined || isActiveRef.current === false) return;
                                    const options = { id: 'anilist-retry-result' };
                                    if (result === null) {
                                      toast.info('No se encontró una coincidencia en AniList.', options);
                                    } else {
                                      toast.success('Consulta de AniList completada.', options);
                                    }
                                  })
                                  .catch(() => {
                                    if (isActiveRef.current === false) return;
                                    toast.error('No se pudo consultar AniList. Inténtalo más tarde.', {
                                      id: 'anilist-retry-result',
                                    });
                                  });
                              }}
                              className="relative col-start-3 inline-flex items-center justify-center rounded-md border border-transparent bg-secondary/50 p-1 text-foreground transition-colors after:absolute after:-inset-2 hover:bg-secondary hover:border-border/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:cursor-default"
                            >
                              <RefreshCcw
                                ref={anilistRetryIconRef}
                                className="h-5 w-5 origin-center"
                                aria-hidden="true"
                              />
                            </button>
                          </AppTooltip>
                        ) : null}
                      </span>
                    </div>
                    {showAnilistRecovery && (
                      <p
                        data-anilist-recovery-status
                        role="status"
                        className="mt-2 min-h-5 text-[13px] leading-5 text-muted-foreground"
                      >
                        No se pudo consultar AniList.
                      </p>
                    )}
                  </li>
                )}
                {(anilistStudio || isAnilistPending) && (
                  <li
                    aria-hidden={!anilistStudio || undefined}
                    className={`flex min-h-[41px] items-center justify-between gap-3 border-t border-border/40 py-2.5 ${!anilistStudio && !showAnilistPending ? 'invisible' : ''}`}
                  >
                    <span className="text-[13px] text-muted-foreground">Estudio</span>
                    {anilistStudio ? (
                      <span className="min-w-0 text-right text-sm font-medium text-foreground [overflow-wrap:anywhere]">
                        {anilistStudio}
                      </span>
                    ) : (
                      <span className="h-2 w-16 rounded-full bg-border-strong/50" />
                    )}
                  </li>
                )}
              </ul>
            </div>

            {data.relations && data.relations.length > 0 && (
              <div className="p-5 rounded-xl bg-card border border-border/50">
                <h4 className="font-sans font-semibold mb-4 text-foreground border-b border-border pb-2">Franquicia</h4>
                <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-2 custom-scrollbar">
                  {data.relations.map((rel: any, idx: number) => (
                    <FranchiseRelationItem key={rel.slug || idx} rel={rel} onSelectAnime={onSelectAnime} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <AniListLinkDialog
        key={`${activeProviderId}:${slug}`}
        open={linkDialogOpen}
        onClose={() => setLinkDialogOpen(false)}
        providerId={activeProviderId}
        slug={(data as AnimeDetails | undefined)?.slug || slug}
        defaultQuery={data.title}
        isManualLink={isManualAnilistLink}
        currentId={linkedAnilistId}
      />

      <Dialog
        open={showRangeModal}
        onOpenChange={setShowRangeModal}
        title="Seleccionar rango"
        icon={<ListFilter className="w-5 h-5" aria-hidden="true" />}
        message="Indica el rango de episodios que quieres marcar."
        confirmLabel="Aplicar"
        danger={false}
        onConfirm={applyRange}
        closeOnConfirm={false}
      >
        <div
          className="flex items-center gap-3 -mt-1"
          role="group"
          aria-label="Rango de episodios"
          aria-describedby={rangeError ? 'episode-range-error' : undefined}
        >
          <div className="flex-1">
            <p className="cursor-default select-none text-xs font-semibold text-muted-foreground mb-1">Desde</p>
            <CustomNumberInput
              value={rangeFrom}
              maximumFractionDigits={20}
              onChange={setRangeFrom}
              min={0}
              ariaLabel="Desde"
              focusTone="neutral"
              inputClassName="bg-secondary/50 py-2 pl-3 text-sm"
            />
          </div>
          <span className="text-muted-foreground mt-5">—</span>
          <div className="flex-1">
            <p className="cursor-default select-none text-xs font-semibold text-muted-foreground mb-1">Hasta</p>
            <CustomNumberInput
              value={rangeTo}
              maximumFractionDigits={20}
              onChange={setRangeTo}
              min={0}
              ariaLabel="Hasta"
              focusTone="neutral"
              inputClassName="bg-secondary/50 py-2 pl-3 text-sm"
            />
          </div>
        </div>
        {rangeError && (
          <p id="episode-range-error" role="alert" className="mt-3 text-sm text-destructive-fg">
            {rangeError}
          </p>
        )}
      </Dialog>

      <Dialog
        open={showDirPicker}
        onOpenChange={setShowDirPicker}
        title="Seleccionar carpeta de destino"
        icon={<FolderOpen className="w-5 h-5" aria-hidden="true" />}
        message="Elige dónde guardar esta descarga"
        confirmLabel="Descargar aquí"
        className="max-w-md"
        danger={false}
        onConfirm={() => executeDownload(selectedDirIndex)}
      >
        <div className="space-y-2 max-h-60 overflow-y-auto -mt-1">
          {outputDirs.map((dir, i) => (
            <button
              key={i}
              onClick={() => setSelectedDirIndex(i)}
              aria-pressed={i === selectedDirIndex}
              aria-label={`Seleccionar carpeta ${i + 1}: ${dir || `Carpeta ${i + 1}`}`}
              className={`w-full text-left px-4 py-3 rounded-lg border transition-[background-color,border-color,box-shadow,color] text-sm cursor-pointer ${
                i === selectedDirIndex
                  ? 'border-primary bg-primary/10 text-primary font-semibold'
                  : 'border-border/50 bg-secondary/30 text-muted-foreground hover:border-primary/40 hover:text-foreground'
              }`}
            >
              <div className="flex items-center gap-2">
                <FolderOpen className="w-4 h-4 shrink-0" />
                <span className="truncate">{dir || `Carpeta ${i + 1}`}</span>
              </div>
            </button>
          ))}
        </div>
      </Dialog>
    </div>
  );
}
