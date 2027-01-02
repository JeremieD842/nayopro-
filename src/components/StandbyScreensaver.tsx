import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  MapPin,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
  UserCheck,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import { FestiveBanner } from './FestiveBanner.tsx';
import { ExpertAvatar } from './BrandVisuals.tsx';
import { NetflixVideoPlayer } from './NetflixVideoPlayer.tsx';
import {
  getFestiveAnnouncement,
  resolveEffectiveSlogan,
  subscribeFestiveAnnouncementOnline,
  type FestiveAnnouncementConfig,
} from '../lib/adminLiveBridge.ts';
import { formatPriceInCurrency, formatSpaced, resolveSubscriptionConfig, useCurrency } from '../lib/currency.tsx';
import {
  getCategoryPriceForProfile,
  resolvePaymentNumbers,
  sanitizePaymentNumbers,
} from '../lib/currencyMath.ts';
import { api } from '../lib/api.ts';
import { DEFAULT_PUB_ZONE_PRICING, getLocallyDeletedAdIds, recordPubActionOnline } from '../lib/firestoreSync.ts';
import { formatViewsCountFr } from '../lib/geoZone.ts';
import { translateDynamicContent, tx, useLanguage } from '../lib/i18n.tsx';
import {
  clearActiveVideoIfMatches,
  normalizeClientLink,
  notifyAudioWillPlay,
  setStandbyActive,
  stopActiveAdAudio,
} from '../lib/mediaUpload.ts';
import {
  computeNextSlideIndex,
  getMediaDisplayDurationMs,
} from '../lib/billboardRules.ts';
import { getAdExactViews, hasViewedAdToday, tryRecordAdViewAfter3s } from '../lib/pubViews.ts';
import type { SubscriptionPlanId } from '../lib/subscriptionSystem.ts';
import type {
  AdMediaItem,
  AppSettingsConfig,
  BillboardAd,
  BillboardZonePricing,
  ExpertProfile,
  PartnerItem,
  PaymentNumberEntry,
  SubscriptionConfig,
  VisitorGeoZone,
} from '../types.ts';

interface StandbyScreensaverProps {
  isOpen: boolean;
  onExit: () => void;
  onSelectExpert: (expert: ExpertProfile) => void;
  experts: ExpertProfile[];
  billboardAds: BillboardAd[];
  partners: PartnerItem[];
  subscriptionConfig: SubscriptionConfig;
  appSettings?: AppSettingsConfig | null;
  adZonePricing?: BillboardZonePricing | null;
  paymentNumbers?: PaymentNumberEntry[];
  visitorZone?: VisitorGeoZone;
  onAdViewed?: (adId: string, vuesTotales: number) => void;
  onOpenSubscription?: (opts?: { category?: 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE'; tier?: 'A' | 'B' | 'C'; planId?: SubscriptionPlanId }) => void;
  onOpenPubs?: () => void;
  onOpenBibliotheque?: () => void;
  onOpenMarket?: () => void;
  globalMessage?: { title: string; subtitle: string; enabled: boolean };
  panneauEnabled?: boolean;
  partenairesBannerEnabled?: boolean;
  tvHeadline?: string;
  tvTickerText?: string;
  showSubscriptionsBar?: boolean;
  latestBroadcast?: string;
  officialSlogan?: string;
}

function getUsableMediaSrc(val?: string): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (/^blob:/i.test(trimmed) || /^javascript:/i.test(trimmed)) return '';
  const aisDevMatch = trimmed.match(/^https:\/\/(ais-dev-[^/\s<>"']+)(\/media\/panneau_publicitaire\/[a-zA-Z0-9._-]+)$/i);
  if (aisDevMatch) {
    if (typeof window !== 'undefined' && window.location?.host && window.location.host !== aisDevMatch[1]) {
      return aisDevMatch[2];
    }
    return trimmed;
  }
  if (/^https?:\/\/[^\s<>"']+$/i.test(trimmed)) return trimmed;
  if (/^\/media\/panneau_publicitaire\/[a-zA-Z0-9._-]+$/i.test(trimmed)) return trimmed;
  if (/^\/(icon(-[0-9]+)?\.(png|svg|jpe?g|webp)|assets\/[a-zA-Z0-9._/-]+|src\/assets\/[a-zA-Z0-9._/-]+)(\?.*)?$/i.test(trimmed)) return trimmed;
  if (/^data:(image|video|audio)\/[a-z0-9.+-]+;base64,/i.test(trimmed)) return trimmed;
  return '';
}

function isBrandAppIconSrc(src: string): boolean {
  return /^\/(icon(-[0-9]+)?\.(png|svg|jpe?g|webp))(\?.*)?$/i.test(src.trim());
}

function extractStandbyAdPhotos(ad: BillboardAd): string[] {
  const rawAny = ad as unknown as Record<string, unknown>;
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (val?: string) => {
    const src = getUsableMediaSrc(val);
    if (!src || isBrandAppIconSrc(src) || seen.has(src)) return;
    seen.add(src);
    out.push(src);
  };

  if (Array.isArray(ad.imageUrls)) {
    ad.imageUrls.forEach((u) => push(u));
  }
  push(ad.imageUrl);
  push(typeof rawAny.imageUrl === 'string' ? rawAny.imageUrl : undefined);
  push(ad.photoDataUrl);

  if (Array.isArray(ad.mediaItems)) {
    for (const m of ad.mediaItems as AdMediaItem[]) {
      if (m.type === 'PHOTO') {
        push(m.mediaUrl || m.dataUrl);
      }
    }
  }
  const topUrl = getUsableMediaSrc(ad.mediaUrl) || getUsableMediaSrc(String(rawAny.media_url || ''));
  if (topUrl && !/\.(mp4|webm|mov|m4v)(\?|$)/i.test(topUrl)) {
    push(topUrl);
  }
  return out;
}

function extractStandbyAdVideo(ad: BillboardAd): string {
  const rawAny = ad as unknown as Record<string, unknown>;
  const candidates: Array<string | undefined> = [
    ad.videoUrl,
    typeof rawAny.videoUrl === 'string' ? rawAny.videoUrl : undefined,
    ad.videoDataUrl,
  ];
  if (Array.isArray(ad.mediaItems)) {
    for (const m of ad.mediaItems as AdMediaItem[]) {
      if (m.type === 'VIDEO') {
        candidates.push(m.mediaUrl || m.dataUrl);
      }
    }
  }
  const topUrl = getUsableMediaSrc(ad.mediaUrl) || getUsableMediaSrc(String(rawAny.media_url || ''));
  if (topUrl && (ad.mediaType === 'VIDEO' || /\.(mp4|webm|mov)(\?|$)/i.test(topUrl))) {
    candidates.push(topUrl);
  }
  for (const c of candidates) {
    const src = getUsableMediaSrc(c);
    if (src) return src;
  }
  return '';
}

type StandbySlide =
  | { id: string; kind: 'EXPERT'; expert: ExpertProfile }
  | {
      id: string;
      kind: 'AD';
      ad?: BillboardAd;
      photos?: string[];
      videoUrl?: string;
      audioUrl?: string;
      clientLink?: string;
    }
  | { id: string; kind: 'PARTNERS'; partners: PartnerItem[] }
  | { id: string; kind: 'NAYO_INFO' }
  | { id: string; kind: 'TICKER' };

const SLIDE_DURATION_MS = 10_000;

export const StandbyScreensaver: React.FC<StandbyScreensaverProps> = ({
  isOpen,
  onExit,
  onSelectExpert,
  experts,
  billboardAds,
  partners,
  subscriptionConfig,
  appSettings,
  paymentNumbers,
  visitorZone,
  adZonePricing,
  onAdViewed,
  onOpenSubscription,
  onOpenPubs,
  onOpenBibliotheque,
  onOpenMarket,
  globalMessage,
  panneauEnabled = true,
  partenairesBannerEnabled = true,
  tvHeadline,
  tvTickerText,
  showSubscriptionsBar = true,
  latestBroadcast,
  officialSlogan,
}) => {
  const { lang } = useLanguage();
  const { rates } = useCurrency();
  const [festiveBanner, setFestiveBanner] = useState<FestiveAnnouncementConfig>(() =>
    getFestiveAnnouncement()
  );
  useEffect(() => {
    if (!isOpen) return;
    const syncFestive = () => setFestiveBanner(getFestiveAnnouncement());
    window.addEventListener('nayopro_festive_announcement_updated', syncFestive);
    const unsub = subscribeFestiveAnnouncementOnline((remoteCfg) => setFestiveBanner(remoteCfg));
    return () => {
      window.removeEventListener('nayopro_festive_announcement_updated', syncFestive);
      unsub();
    };
  }, [isOpen]);
  const [slideIndex, setSlideIndex] = useState(0);
  const [adPhotoIdx, setAdPhotoIdx] = useState(0);
  const [sonTVActive, setSonTVActive] = useState(false);
  const [playingAudioSrc, setPlayingAudioSrc] = useState<string | null>(null);
  const [brokenVideoUrls, setBrokenVideoUrls] = useState<Record<string, true>>({});
  const [isTvVideoPaused, setIsTvVideoPaused] = useState(false);
  const [isTvVideoScrubbing, setIsTvVideoScrubbing] = useState(false);
  const [tvOverlayVisible, setTvOverlayVisible] = useState(true);
  const openedAtRef = useRef<number>(0);
  const standbyVideoRef = useRef<HTMLVideoElement | null>(null);
  const standbyAudioRef = useRef<HTMLAudioElement | null>(null);
  const tvRotationTimerRef = useRef<number | null>(null);
  const tvOverlayHideTimerRef = useRef<number | null>(null);
  const tvSwipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const clearTvOverlayHideTimer = useCallback(() => {
    if (tvOverlayHideTimerRef.current !== null) {
      window.clearTimeout(tvOverlayHideTimerRef.current);
      tvOverlayHideTimerRef.current = null;
    }
  }, []);

  const revealTvOverlayFor3s = useCallback(() => {
    setTvOverlayVisible(true);
    clearTvOverlayHideTimer();
    tvOverlayHideTimerRef.current = window.setTimeout(() => {
      setTvOverlayVisible(false);
    }, 3000);
  }, [clearTvOverlayHideTimer]);

  const clearTvRotationTimer = useCallback(() => {
    if (tvRotationTimerRef.current !== null) {
      window.clearTimeout(tvRotationTimerRef.current);
      tvRotationTimerRef.current = null;
    }
  }, []);

  const stopStandbyVideo = useCallback(() => {
    const vid = standbyVideoRef.current;
    if (vid) {
      try {
        if (!vid.paused) vid.pause();
      } catch {
        // ignore
      }
      clearActiveVideoIfMatches(vid);
    }
  }, []);

  const stopStandbyAudio = useCallback(() => {
    if (standbyAudioRef.current) {
      try {
        standbyAudioRef.current.pause();
        standbyAudioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
      standbyAudioRef.current = null;
    }
    stopActiveAdAudio();
    setPlayingAudioSrc(null);
  }, []);

  const stopAllStandbyMedia = useCallback(() => {
    stopStandbyVideo();
    stopStandbyAudio();
  }, [stopStandbyAudio, stopStandbyVideo]);

  const playStandbyAudio = useCallback(
    (audioUrl: string) => {
      if (!audioUrl) return;
      stopAllStandbyMedia();
      try {
        const audio = new Audio(audioUrl);
        audio.loop = false;
        audio.onended = () => {
          setPlayingAudioSrc(null);
          standbyAudioRef.current = null;
        };
        audio.onerror = () => {
          setPlayingAudioSrc(null);
          standbyAudioRef.current = null;
        };
        standbyAudioRef.current = audio;
        notifyAudioWillPlay(audio);
        setPlayingAudioSrc(audioUrl);
        audio.play().catch(() => {
          setPlayingAudioSrc(null);
        });
      } catch {
        setPlayingAudioSrc(null);
      }
    },
    [stopAllStandbyMedia]
  );

  const toggleStandbyAudio = useCallback(
    (audioUrl: string) => {
      if (!audioUrl) return;
      if (playingAudioSrc === audioUrl && standbyAudioRef.current) {
        stopStandbyAudio();
        return;
      }
      playStandbyAudio(audioUrl);
    },
    [playStandbyAudio, playingAudioSrc, stopStandbyAudio]
  );

  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;
  const onAdViewedRef = useRef(onAdViewed);
  onAdViewedRef.current = onAdViewed;
  const stopAllStandbyMediaRef = useRef(stopAllStandbyMedia);
  stopAllStandbyMediaRef.current = stopAllStandbyMedia;

  const exitStandby = useCallback(() => {
    stopAllStandbyMediaRef.current();
    setStandbyActive(false);
    onExitRef.current();
  }, []);

  // Règle 33 : en veille, seul un compte avec abonnement ACTIF + vrais avis clients (≥ 3.5★) peut apparaître
  const featuredExpert = useMemo(() => {
    const qualified = (experts || []).filter(
      (e) =>
        e.subscriptionStatus === 'ACTIF' &&
        Number(e.reviewCount || 0) > 0 &&
        Number(e.rating || 0) >= 3.5
    );
    if (qualified.length === 0) return null;
    const sorted = [...qualified].sort((a, b) => {
      const aVer = Number(Boolean(a.verified));
      const bVer = Number(Boolean(b.verified));
      if (aVer !== bVer) return bVer - aVer;
      if (Number(b.reviewCount || 0) !== Number(a.reviewCount || 0)) {
        return Number(b.reviewCount || 0) - Number(a.reviewCount || 0);
      }
      return (b.rating || 0) - (a.rating || 0);
    });
    return sorted[0] || null;
  }, [experts]);

  const activeBillboardAds = useMemo(() => {
    const deletedIds = getLocallyDeletedAdIds();
    return (Array.isArray(billboardAds) ? billboardAds : [])
      .filter((ad) => {
        if (!ad || !ad.id) return false;
        if (deletedIds.has(ad.id)) return false;
        const rawAny = ad as unknown as Record<string, unknown>;
        if (rawAny.trashed === true || rawAny.deleted === true || rawAny.inTrash === true) {
          return false;
        }
        const st = String(ad.status || '').trim().toUpperCase();
        const rawStatut = String(ad.statut || '').trim().toUpperCase();
        if (
          rawStatut === 'INACTIF' ||
          rawStatut === 'TRASHED' ||
          st === 'TRASHED' ||
          st === 'SUPPRIMÉE' ||
          st === 'CORBEILLE' ||
          st === 'EN ATTENTE' ||
          st === 'EXPIRÉE' ||
          st === 'TERMINÉE' ||
          st === 'REFUSÉE' ||
          st === 'REJETÉE' ||
          st === 'ARCHIVÉE' ||
          st === 'INACTIVE' ||
          st === 'EN PAUSE' ||
          st === 'SUSPENDUE' ||
          st === 'BLOQUÉE' ||
          st === 'BLOQUEE' ||
          st === 'BLOCKED'
        ) {
          return false;
        }
        return st === 'ACTIVE' || rawStatut === 'ACTIVE' || rawStatut === 'ACTIF';
      })
      .sort((a, b) => {
        const pinDiff = Number(Boolean(b.pinnedTop)) - Number(Boolean(a.pinnedTop));
        if (pinDiff !== 0) return pinDiff;
        const bTime = Date.parse(b.dateCreation || b.createdAt || b.startAt || '') || 0;
        const aTime = Date.parse(a.dateCreation || a.createdAt || a.startAt || '') || 0;
        return bTime - aTime;
      });
  }, [billboardAds]);

  const activePartners = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    return (Array.isArray(partners) ? partners : [])
      .filter((p) => {
        if (!p) return false;
        const st = p.status || (p.active ? 'ACTIF' : 'EN_PAUSE');
        if (!p.active || st !== 'ACTIF') return false;
        if (p.contractEndDate && p.contractEndDate < todayIso) return false;
        return true;
      })
      .sort((a, b) => (a.order || 1) - (b.order || 1));
  }, [partners]);

  const cfg = useMemo(
    () => resolveSubscriptionConfig(subscriptionConfig, appSettings),
    [appSettings, subscriptionConfig]
  );

  const activeNumbers = useMemo(() => {
    const list =
      paymentNumbers && paymentNumbers.length > 0
        ? sanitizePaymentNumbers(paymentNumbers)
        : resolvePaymentNumbers(cfg, appSettings);
    return list.filter((n) => n.enabled && n.phone.trim().length > 0);
  }, [appSettings, cfg, paymentNumbers]);

  const numbersText = useMemo(() => {
    if (activeNumbers.length === 0) {
      return 'Vodacom M-Pesa : +243 82 13 38 794 (GADI EZRA) | Orange Money : +243 85 35 96 856 (Jérémie D.)';
    }
    return activeNumbers
      .map((n) => `${n.label || n.operator} : ${n.phone}${n.acceptedName ? ` (${n.acceptedName})` : ''}`)
      .join(' | ');
  }, [activeNumbers]);

  const slides: StandbySlide[] = useMemo(() => {
    const list: StandbySlide[] = [];
    const adSlides: StandbySlide[] = [];
    if (panneauEnabled !== false) {
      if (activeBillboardAds.length > 0) {
        for (const ad of activeBillboardAds) {
          const photos = extractStandbyAdPhotos(ad);
          const videoUrl = extractStandbyAdVideo(ad);
          const audioUrl = getUsableMediaSrc(ad.audioUrl);
          const clientLink = normalizeClientLink(ad.lien);
          adSlides.push({
            id: `ad-${ad.id}`,
            kind: 'AD',
            ad,
            photos,
            videoUrl,
            audioUrl,
            clientLink,
          });
        }
      }
    }

    // Rotation combinée : alternance plein écran vidéos clients + fiches infos NAYOpro
    if (adSlides.length > 0) {
      adSlides.forEach((adSlide, idx) => {
        list.push(adSlide);
        if (idx === 0) {
          list.push({ id: 'nayopro-info-primary', kind: 'NAYO_INFO' });
        }
      });
    } else {
      list.push({ id: 'nayopro-info-primary', kind: 'NAYO_INFO' });
    }

    if (featuredExpert) {
      list.push({ id: `expert-${featuredExpert.id}`, kind: 'EXPERT', expert: featuredExpert });
    }
    if (partenairesBannerEnabled !== false) {
      list.push({ id: 'partners-showcase', kind: 'PARTNERS', partners: activePartners });
    }
    if (showSubscriptionsBar !== false) {
      list.push({ id: 'ticker-abonnements', kind: 'TICKER' });
    }
    if (list.length === 0) {
      list.push({ id: 'nayopro-info-fallback', kind: 'NAYO_INFO' });
    }
    return list;
  }, [activeBillboardAds, activePartners, featuredExpert, panneauEnabled, partenairesBannerEnabled, showSubscriptionsBar]);

  const slidesLengthRef = useRef(slides.length);
  slidesLengthRef.current = slides.length;

  useEffect(() => {
    if (slides.length <= 0) return;
    setSlideIndex((prev) => (prev >= slides.length ? prev % slides.length : prev));
  }, [slides.length]);

  // Ouverture / Fermeture TV Veille (ne se réinitialise jamais lors d'une mise à jour de vues ou playlist)
  useEffect(() => {
    if (!isOpen) {
      setStandbyActive(false);
      clearTvOverlayHideTimer();
      stopAllStandbyMediaRef.current();
      return;
    }
    setStandbyActive(true);
    openedAtRef.current = Date.now();
    setSlideIndex(0);
    setAdPhotoIdx(0);
    setSonTVActive(false);
    revealTvOverlayFor3s();
    if (typeof document !== 'undefined') {
      document.querySelectorAll('video').forEach((v) => {
        if (!v.paused) {
          try {
            v.pause();
          } catch {
            // ignore
          }
        }
      });
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (Date.now() - openedAtRef.current < 180) return;
      const totalSlides = slidesLengthRef.current;
      if (e.key === 'Escape') {
        e.preventDefault();
        exitStandby();
      } else if (e.key === 'ArrowRight' && totalSlides > 1) {
        e.preventDefault();
        stopAllStandbyMediaRef.current();
        setSlideIndex((prev) => computeNextSlideIndex(prev, totalSlides));
      } else if (e.key === 'ArrowLeft' && totalSlides > 1) {
        e.preventDefault();
        stopAllStandbyMediaRef.current();
        setSlideIndex((prev) => {
          const cur = ((prev % totalSlides) + totalSlides) % totalSlides;
          return (cur - 1 + totalSlides) % totalSlides;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      clearTvOverlayHideTimer();
      stopAllStandbyMediaRef.current();
      setStandbyActive(false);
    };
  }, [isOpen, exitStandby, clearTvOverlayHideTimer, revealTvOverlayFor3s]);

  const safeSlideIndex = slides.length > 0 ? slideIndex % slides.length : 0;
  const currentSlide = slides.length > 0 ? slides[safeSlideIndex] : undefined;
  const activeSlideVideoUrl =
    currentSlide?.kind === 'AD' && currentSlide.videoUrl && !brokenVideoUrls[currentSlide.videoUrl]
      ? currentSlide.videoUrl
      : '';

  const goTvNext = useCallback(() => {
    clearTvRotationTimer();
    if (slides.length <= 1) return;
    stopAllStandbyMedia();
    setIsTvVideoPaused(false);
    setIsTvVideoScrubbing(false);
    setSlideIndex((prev) => computeNextSlideIndex(prev, slides.length));
  }, [clearTvRotationTimer, slides.length, stopAllStandbyMedia]);

  const goTvPrev = useCallback(() => {
    clearTvRotationTimer();
    if (slides.length <= 1) return;
    const cur = slideIndex % slides.length;
    if (cur <= 0) {
      setSlideIndex(0);
      return;
    }
    stopAllStandbyMedia();
    setIsTvVideoPaused(false);
    setIsTvVideoScrubbing(false);
    setSlideIndex(cur - 1);
  }, [clearTvRotationTimer, slideIndex, slides.length, stopAllStandbyMedia]);

  // Règle unique du patron sur NAYO Pro TV :
  // - Photo / écran : 5 secondes pile puis saut net à la suivante
  // - Vidéo : 10 secondes pile puis pause nette + clearTimeout + saut à (index + 1) % total
  // - Un seul timer actif à la fois (toujours clearTimeout avant d'en créer un nouveau)
  const currentSlideId = currentSlide?.id || '';
  const isCurrentSlideVideo = currentSlide?.kind === 'AD' && Boolean(activeSlideVideoUrl);

  useEffect(() => {
    clearTvRotationTimer();
    if (!isOpen || !currentSlideId || slides.length <= 1) {
      return () => clearTvRotationTimer();
    }
    const slideDuration = getMediaDisplayDurationMs(isCurrentSlideVideo);
    tvRotationTimerRef.current = window.setTimeout(() => {
      clearTvRotationTimer();
      stopAllStandbyMedia();
      setIsTvVideoPaused(false);
      setIsTvVideoScrubbing(false);
      setSlideIndex((prev) => computeNextSlideIndex(prev, slides.length));
    }, slideDuration);
    return () => clearTvRotationTimer();
  }, [
    isOpen,
    safeSlideIndex,
    currentSlideId,
    isCurrentSlideVideo,
    slides.length,
    clearTvRotationTimer,
    stopAllStandbyMedia,
  ]);

  const activeSlideAudioUrl = currentSlide?.kind === 'AD' ? currentSlide.audioUrl || '' : '';

  // Lecture automatique de la vidéo ou de l'audio sur la slide TV affichée (jamais 2 sons ensemble)
  useEffect(() => {
    setAdPhotoIdx(0);
    stopStandbyAudio();
    if (!isOpen || !currentSlide || currentSlide.kind !== 'AD') {
      stopStandbyVideo();
      return;
    }

    if (activeSlideVideoUrl) {
      return;
    }

    stopStandbyVideo();
    if (activeSlideAudioUrl && sonTVActive) {
      playStandbyAudio(activeSlideAudioUrl);
    }
  }, [
    isOpen,
    slideIndex,
    currentSlide?.id,
    activeSlideVideoUrl,
    activeSlideAudioUrl,
    sonTVActive,
    playStandbyAudio,
    stopStandbyAudio,
    stopStandbyVideo,
  ]);

  useEffect(() => {
    if (!isOpen || !currentSlide || currentSlide.kind !== 'AD' || !currentSlide.ad) return;
    const targetAd = currentSlide.ad;
    const adId = targetAd.id;
    const baseViews = getAdExactViews(targetAd);

    const timer = window.setTimeout(() => {
      void tryRecordAdViewAfter3s(adId, targetAd).then((res) => {
        if (res.recorded) {
          onAdViewedRef.current?.(adId, typeof res.nextViews === 'number' ? res.nextViews : baseViews + 1);
        }
      });
    }, 2200);

    return () => window.clearTimeout(timer);
  }, [isOpen, currentSlide?.id]);

  if (!isOpen || !currentSlide) return null;

  const handleTvTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (t) {
      tvSwipeStartRef.current = { x: t.clientX, y: t.clientY };
    }
  };

  const handleTvTouchEnd = (e: React.TouchEvent) => {
    const start = tvSwipeStartRef.current;
    tvSwipeStartRef.current = null;
    if (!start || slides.length <= 1) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) {
        goTvNext();
      } else {
        goTvPrev();
      }
    }
  };

  const priceExpA = getCategoryPriceForProfile(cfg, 'EXPERT', 'A', appSettings);
  const priceExpB = getCategoryPriceForProfile(cfg, 'EXPERT', 'B', appSettings);
  const priceExpC = getCategoryPriceForProfile(cfg, 'EXPERT', 'C', appSettings);

  const priceVendA = getCategoryPriceForProfile(cfg, 'VENDEUR', 'A', appSettings);
  const priceVendB = getCategoryPriceForProfile(cfg, 'VENDEUR', 'B', appSettings);
  const priceVendC = getCategoryPriceForProfile(cfg, 'VENDEUR', 'C', appSettings);

  const priceFournA = getCategoryPriceForProfile(cfg, 'FOURNISSEUR', 'A', appSettings);
  const priceFournB = getCategoryPriceForProfile(cfg, 'FOURNISSEUR', 'B', appSettings);
  const priceFournC = getCategoryPriceForProfile(cfg, 'FOURNISSEUR', 'C', appSettings);

  const priceEntA = getCategoryPriceForProfile(cfg, 'ENTREPRISE', 'A', appSettings);
  const priceEntB = getCategoryPriceForProfile(cfg, 'ENTREPRISE', 'B', appSettings);
  const priceEntC = getCategoryPriceForProfile(cfg, 'ENTREPRISE', 'C', appSettings);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mode Veille NAYOPRO"
      onMouseMove={revealTvOverlayFor3s}
      onClick={revealTvOverlayFor3s}
      onTouchStart={(e) => {
        revealTvOverlayFor3s();
        handleTvTouchStart(e);
      }}
      onTouchEnd={handleTvTouchEnd}
      className="fixed inset-0 z-[150] bg-[#041026] text-white flex flex-col justify-between overflow-hidden select-none pt-safe pb-safe"
    >
      {/* Logo animé discret seul en haut à gauche (roue + main, sans aucun texte) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-3 left-3 sm:top-4 sm:left-5 z-30 flex items-center justify-center opacity-75"
      >
        <div className="relative flex items-center w-12 h-7 rounded-lg bg-black/25 backdrop-blur-[2px] px-1">
          <img
            src="/assets/splash/bulle-bleue.png"
            alt=""
            className="w-6 h-6 object-contain animate-nayo-tv-wheel will-change-transform"
          />
          <img
            src="/assets/splash/bulle-noire.png"
            alt=""
            className="w-6 h-6 object-contain -ml-1.5 animate-nayo-tv-hands will-change-transform"
          />
        </div>
      </div>

      {/* Bouton Quitter : un seul petit rond ✕ sans texte, auto-masqué après 3s d'inactivité */}
      <button
        type="button"
        aria-label={tx(lang, 'Quitter la veille', 'Bima na veille', 'Exit standby', 'Toka standby')}
        onTouchStart={(e) => {
          e.stopPropagation();
          revealTvOverlayFor3s();
        }}
        onClick={(e) => {
          e.stopPropagation();
          exitStandby();
        }}
        className={`fixed top-3 right-3 sm:top-4 sm:right-5 z-30 w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 backdrop-blur-sm border border-white/30 text-white flex items-center justify-center shadow-lg transition-opacity duration-300 cursor-pointer ${
          tvOverlayVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <X className="w-4 h-4" />
      </button>

      {/* Main Active Slide Content (Only 1 slide rendered at a time — toucher interagit avec les contrôles sans quitter) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex-1 flex items-center justify-center px-4 sm:px-10 py-4 overflow-hidden"
      >
        {currentSlide.kind === 'EXPERT' && (() => {
          const exp = currentSlide.expert;
          const photoSrc = getUsableMediaSrc(exp.avatarDataUrl) || getUsableMediaSrc(exp.photoUrl);
          return (
            <div className="w-full max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 items-center bg-[#071A3E]/90 border-2 border-[#00C2A8]/50 rounded-3xl p-5 sm:p-8 shadow-2xl">
              <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-slate-900 border border-white/15 flex items-center justify-center">
                {photoSrc ? (
                  <img
                    src={photoSrc}
                    alt={exp.name}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0A2A5E] to-[#041026]">
                    <ExpertAvatar name={exp.name} avatarKey={exp.avatarKey} size="lg" />
                  </div>
                )}
                {exp.verified &&
                  exp.subscriptionStatus === 'ACTIF' &&
                  Number(exp.reviewCount || 0) > 0 &&
                  Number(exp.rating || 0) >= 3.5 && (
                  <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-black shadow">
                    <BadgeCheck className="w-4 h-4" />
                    EXPERT VÉRIFIÉ
                  </span>
                )}
              </div>

              <div className="space-y-4 text-center md:text-left">
                <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#FFC107]">
                  <Sparkles className="w-4 h-4" />
                  <span>LAURÉAT MÉRITE · NAYOPRO</span>
                </div>

                <h2 className="font-display font-black text-2xl sm:text-4xl text-white leading-tight">
                  {exp.name}
                </h2>

                <p className="text-lg sm:text-xl font-extrabold text-[#00C2A8]">
                  {exp.profession}
                </p>

                <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 text-xs sm:text-sm text-slate-200 font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#FFC107]" />
                    {exp.province ? `${exp.province} · ` : ''}{exp.commune}
                  </span>
                  {Number(exp.reviewCount || 0) > 0 && Number(exp.rating || 0) > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <Star className="w-4 h-4 text-[#FFC107] fill-[#FFC107]" />
                      {Number(exp.rating).toFixed(1)} ({Number(exp.reviewCount)} avis)
                    </span>
                  )}
                </div>

                {exp.description && (
                  <p className="text-xs sm:text-sm text-slate-300 line-clamp-2">
                    {exp.description}
                  </p>
                )}

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      stopAllStandbyMedia();
                      setStandbyActive(false);
                      onExit();
                      onSelectExpert(exp);
                    }}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] font-display font-black text-sm shadow-lg transition-colors"
                  >
                    <UserCheck className="w-4 h-4" />
                    <span>VOIR SON PROFIL</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {currentSlide.kind === 'AD' && (
          <div className="w-full max-w-5xl mx-auto h-full max-h-[68vh] rounded-3xl overflow-hidden border-2 border-[#FFC107]/60 bg-[#071A3E] shadow-2xl relative flex items-center justify-center">
            {currentSlide.ad ? (() => {
              const photos = (Array.isArray(currentSlide.photos) ? currentSlide.photos : []).filter(
                (src) => !isBrandAppIconSrc(src)
              );
              const safePhotoIdx = photos.length > 0 ? adPhotoIdx % photos.length : 0;
              const activePhotoSrc = photos.length > 0 ? (photos[safePhotoIdx] || '') : '';
              const posterUrl = photos[0] || undefined;
              const hasAudio = Boolean(currentSlide.audioUrl);
              const isPlayingThisAudio = hasAudio && playingAudioSrc === currentSlide.audioUrl;
              const clientLink = currentSlide.clientLink || '';

              return (
                <>
                  {activeSlideVideoUrl ? (
                    <NetflixVideoPlayer
                      key={currentSlide.id}
                      src={activeSlideVideoUrl}
                      poster={posterUrl}
                      muted={!sonTVActive}
                      onToggleMute={() => setSonTVActive((prev) => !prev)}
                      canSwitchMedia={slides.length > 1}
                      isFirstMedia={safeSlideIndex === 0}
                      loopVideo={slides.length <= 1}
                      onPlayingChange={(playing) => setIsTvVideoPaused(!playing)}
                      onScrubbingChange={(seeking) => setIsTvVideoScrubbing(seeking)}
                      onPrev={goTvPrev}
                      onNext={goTvNext}
                      onEnded={() => {
                        if (slides.length > 1) {
                          goTvNext();
                        }
                      }}
                      onError={() => {
                        setBrokenVideoUrls((prev) =>
                          prev[activeSlideVideoUrl] ? prev : { ...prev, [activeSlideVideoUrl]: true }
                        );
                      }}
                      externalVideoRef={standbyVideoRef}
                      initialShowControls={true}
                      className="relative w-full h-full bg-black flex items-center justify-center overflow-hidden select-none"
                      videoClassName="w-full h-full object-contain bg-black"
                    />
                  ) : activePhotoSrc && !brokenVideoUrls[activePhotoSrc] ? (
                    <>
                      <img
                        src={activePhotoSrc}
                        alt={currentSlide.ad.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() => {
                          setBrokenVideoUrls((prev) => ({ ...prev, [activePhotoSrc]: true }));
                        }}
                        className="w-full h-full object-contain bg-[#041026]"
                      />

                      {photos.length > 1 && (
                        <>
                          <button
                            type="button"
                            onTouchStart={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              setAdPhotoIdx((safePhotoIdx - 1 + photos.length) % photos.length);
                            }}
                            aria-label="Photo précédente"
                            className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/65 hover:bg-black text-white flex items-center justify-center border border-white/25"
                          >
                            <ChevronLeft className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            onTouchStart={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              setAdPhotoIdx((safePhotoIdx + 1) % photos.length);
                            }}
                            aria-label="Photo suivante"
                            className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/65 hover:bg-black text-white flex items-center justify-center border border-white/25"
                          >
                            <ChevronRight className="w-5 h-5" />
                          </button>
                          <span className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-full bg-black/75 text-white text-[11px] font-black">
                            {safePhotoIdx + 1} / {photos.length}
                          </span>
                        </>
                      )}
                    </>
                  ) : (
                    <div className="w-full h-full bg-[#041026]" aria-hidden="true" />
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent pointer-events-none" />
                  <div className="absolute bottom-14 sm:bottom-16 left-5 right-5 z-20 flex flex-col sm:flex-row sm:items-end justify-between gap-3 pointer-events-none">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#FFC107] text-[#071A3E] text-[11px] font-black uppercase">
                          <Megaphone className="w-3.5 h-3.5" />
                          {currentSlide.ad.nomSociete || currentSlide.ad.providerName || 'PANNEAU PUBLICITAIRE NAYOPRO'}
                        </span>
                        {currentSlide.ad.priceLabel && (
                          <span className="px-2.5 py-1 rounded-xl bg-[#00C2A8] text-[#071A3E] text-[11px] font-black">
                            {currentSlide.ad.priceLabel}
                          </span>
                        )}
                        <span className="px-2.5 py-1 rounded-xl bg-black/50 text-white text-[11px] font-bold tabular-nums">
                          👁️ {formatViewsCountFr(getAdExactViews(currentSlide.ad))} vues
                        </span>
                      </div>
                      <h2 className="font-display font-black text-xl sm:text-3xl text-white mt-2">
                        {currentSlide.ad.title}
                      </h2>
                      {currentSlide.ad.description && (
                        <p className="text-xs sm:text-sm text-slate-200 mt-1 line-clamp-2">
                          {currentSlide.ad.description}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 flex flex-wrap items-center gap-2 pointer-events-auto">
                      {!activeSlideVideoUrl && hasAudio && currentSlide.audioUrl && (!sonTVActive || isPlayingThisAudio) && (
                        <button
                          type="button"
                          onTouchStart={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!sonTVActive) {
                              setSonTVActive(true);
                              playStandbyAudio(currentSlide.audioUrl || '');
                            } else {
                              toggleStandbyAudio(currentSlide.audioUrl || '');
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black shadow-lg ${
                            isPlayingThisAudio
                              ? 'bg-red-500 hover:bg-red-600 text-white'
                              : 'bg-[#FFC107] hover:bg-amber-300 text-[#071A3E]'
                          }`}
                        >
                          {isPlayingThisAudio ? (
                            <>
                              <Square className="w-3.5 h-3.5 fill-current" />
                              <span>{tx(lang, 'Stop', 'Telema', 'Stop', 'Simama')}</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>🔊 {tx(lang, 'Écouter', 'Yoka', 'Listen', 'Sikiliza')}</span>
                            </>
                          )}
                        </button>
                      )}

                      {clientLink && (
                        <a
                          href={clientLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (currentSlide.ad) {
                              api.trackAd(currentSlide.ad.id, 'CLICK', currentSlide.ad).catch(() => {});
                              recordPubActionOnline(currentSlide.ad.id, 'CLICK').catch(() => {});
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black shadow-lg"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{tx(lang, 'VOIR', 'TALA', 'VIEW', 'TAZAMA')}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </>
              );
            })() : (
              <div className="w-full h-full p-6 sm:p-10 flex flex-col items-center justify-center text-center bg-[#071A3E] gap-4">
                <Megaphone className="w-12 h-12 text-[#FFC107]" />
                <h3 className="font-display font-black text-2xl sm:text-3xl text-white">
                  {tx(lang, 'Aucune publicité pour le moment', 'Pub moko te sikoyo', 'No ads at the moment', 'Hakuna matangazo kwa sasa')}
                </h3>
                <p className="text-sm text-slate-300 max-w-md">
                  {tx(lang, 'Publiez vos annonces photos ou vidéos sur le Panneau Publicitaire NAYOPRO', 'Bimisa ba pubs na yo ya photo to vidéo na Panneau Publicitaire NAYOPRO', 'Publish your photo or video ads on the NAYOPRO Billboard', 'Chapisha matangazo yako ya picha au video kwenye Ubao wa NAYOPRO')} · {numbersText}
                </p>
              </div>
            )}
          </div>
        )}

        {currentSlide.kind === 'PARTNERS' && (
          <div className="w-full max-w-5xl mx-auto bg-[#071A3E]/90 border-2 border-[#00C2A8]/50 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-6 h-6 text-[#00C2A8]" />
                <h2 className="font-display font-black text-xl sm:text-3xl text-white">
                  {tx(lang, 'PARTENAIRES NAYOPRO', 'BANINGA YA NAYOPRO', 'NAYOPRO PARTNERS', 'WASHIRIKA WA NAYOPRO')}
                </h2>
              </div>
              <span className="text-xs font-black text-[#FFC107] bg-white/10 px-3 py-1 rounded-xl">
                {currentSlide.partners.length} {tx(lang, 'PARTENAIRES ACTIFS', 'BANINGA ACTIFS', 'ACTIVE PARTNERS', 'WASHIRIKA HAI')}
              </span>
            </div>

            {currentSlide.partners.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {currentSlide.partners.slice(0, 6).map((partner) => {
                  const logoSrc = getUsableMediaSrc(partner.logoDataUrl);
                  return (
                    <div
                      key={partner.id}
                      className="rounded-2xl bg-white/10 border border-white/15 p-4 flex items-center gap-3.5"
                    >
                      {logoSrc ? (
                        <img
                          src={logoSrc}
                          alt={partner.name}
                          loading="lazy"
                          className="w-14 h-14 rounded-xl object-contain bg-white p-1 shrink-0"
                        />
                      ) : partner.name.toLowerCase().includes('m-pesa') || partner.logoKey === 'mpesa' ? (
                        <img
                          src="/assets/aistudio/IMG_fd09ada4-7b1a-4f4c-8ef5-400716a7bbb8_8ded92c5.png"
                          alt="M-Pesa"
                          className="w-14 h-14 rounded-xl object-contain bg-white p-1 shrink-0 border border-red-200"
                        />
                      ) : partner.name.toLowerCase().includes('airtel') || partner.logoKey === 'airtel' ? (
                        <img
                          src="/assets/aistudio/IMG_049e2729-3b37-4ddb-a20a-c4750b7f7bbe_99394369.png"
                          alt="Airtel Money"
                          className="w-14 h-14 rounded-xl object-contain bg-white p-1 shrink-0 border border-red-200"
                        />
                      ) : partner.name.toLowerCase().includes('orange') || partner.logoKey === 'orange' ? (
                        <img
                          src="/assets/aistudio/IMG_539d528e-d1a4-4c89-998f-0a86d47512aa_a0e1595c.png"
                          alt="Orange Money"
                          className="w-14 h-14 rounded-xl object-contain bg-white p-1 shrink-0 border border-orange-200"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-xl bg-[#FFC107] text-[#071A3E] font-display font-black text-lg flex items-center justify-center shrink-0">
                          {partner.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-display font-black text-sm sm:text-base text-white truncate">
                          {partner.name}
                        </p>
                        {partner.subtitle && (
                          <p className="text-xs text-[#00C2A8] font-semibold truncate">
                            {partner.subtitle}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl bg-white/10 border border-white/15 p-6 text-center space-y-2">
                <Building2 className="w-10 h-10 text-[#FFC107] mx-auto" />
                <p className="font-display font-black text-lg text-white">
                  {tx(lang, 'Réseau Officiel des Partenaires NAYOPRO RDC', 'Réseau officiel ya baninga NAYOPRO RDC', 'Official NAYOPRO DRC Partner Network', 'Mtandao Rasmi wa Washirika wa NAYOPRO DRC')}
                </p>
                <p className="text-xs text-slate-300">
                  {tx(lang, 'Entreprises, fournisseurs de matériaux et institutions partenaires sur les 26 provinces.', 'Ba entreprises, fournisseurs mpe baninga na provinces 26.', 'Companies, material suppliers, and partner institutions across all 26 provinces.', 'Makampuni, wasambazaji wa vifaa na taasisi washirika katika mikoa yote 26.')}
                </p>
              </div>
            )}
          </div>
        )}

        {currentSlide.kind === 'TICKER' && (() => {
          const fmtCdfUsd = (amountCdf: number) =>
            `${formatSpaced(amountCdf)} FC (${formatPriceInCurrency(amountCdf, 'USD', rates)})`;
          const pubProvinceCdf = Number(
            adZonePricing?.provinceCdf ??
              adZonePricing?.priceProvinceCdf ??
              DEFAULT_PUB_ZONE_PRICING.provinceCdf
          );
          const pubPaysCdf = Number(
            adZonePricing?.paysCdf ??
              adZonePricing?.pricePaysCdf ??
              DEFAULT_PUB_ZONE_PRICING.paysCdf
          );
          const pubIntlCdf = Number(
            adZonePricing?.internationalCdf ??
              adZonePricing?.priceInternationalCdf ??
              DEFAULT_PUB_ZONE_PRICING.internationalCdf
          );
          const catPrices: Record<'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE', { A: number; B: number; C: number }> = {
            EXPERT: { A: priceExpA, B: priceExpB, C: priceExpC },
            VENDEUR: { A: priceVendA, B: priceVendB, C: priceVendC },
            FOURNISSEUR: { A: priceFournA, B: priceFournB, C: priceFournC },
            ENTREPRISE: { A: priceEntA, B: priceEntB, C: priceEntC },
          };
          const tickerLinks: Array<{ key: string; text: string; onClick: () => void }> = [
            {
              key: 'exp',
              text: `${tx(lang, 'EXPERTS', 'EXPERTS', 'EXPERTS', 'WATAALAMU')} : ${tx(lang, '1S', '1S', '1W', 'W1')} = ${fmtCdfUsd(priceExpA)} | ${tx(lang, '15J', '15J', '15D', 'S15')} = ${fmtCdfUsd(priceExpB)} | 1M = ${fmtCdfUsd(priceExpC)}`,
              onClick: () => {
                exitStandby();
                onOpenSubscription?.({ category: 'EXPERT', tier: 'A' });
              },
            },
            {
              key: 'vend',
              text: `${tx(lang, 'VENDEURS', 'BATEKISI', 'SELLERS', 'WAUZAJI')} : ${tx(lang, '1S', '1S', '1W', 'W1')} = ${fmtCdfUsd(priceVendA)} | ${tx(lang, '15J', '15J', '15D', 'S15')} = ${fmtCdfUsd(priceVendB)} | 1M = ${fmtCdfUsd(priceVendC)}`,
              onClick: () => {
                exitStandby();
                onOpenSubscription?.({ category: 'VENDEUR', tier: 'A' });
              },
            },
            {
              key: 'fourn',
              text: `${tx(lang, 'FOURNISSEURS', 'FOURNISSEURS', 'SUPPLIERS', 'WASAMBAZAJI')} : ${tx(lang, '1S', '1S', '1W', 'W1')} = ${fmtCdfUsd(priceFournA)} | ${tx(lang, '15J', '15J', '15D', 'S15')} = ${fmtCdfUsd(priceFournB)} | 1M = ${fmtCdfUsd(priceFournC)}`,
              onClick: () => {
                exitStandby();
                onOpenSubscription?.({ category: 'FOURNISSEUR', tier: 'A' });
              },
            },
            {
              key: 'ent',
              text: `${tx(lang, 'ENTREPRISES', 'ENTREPRISES', 'COMPANIES', 'MAKAMPUNI')} : ${tx(lang, '1S', '1S', '1W', 'W1')} = ${fmtCdfUsd(priceEntA)} | ${tx(lang, '15J', '15J', '15D', 'S15')} = ${fmtCdfUsd(priceEntB)} | 1M = ${fmtCdfUsd(priceEntC)}`,
              onClick: () => {
                exitStandby();
                onOpenSubscription?.({ category: 'ENTREPRISE', tier: 'A' });
              },
            },
            {
              key: 'pubs',
              text: `${tx(lang, 'PANNEAU PUBLICITAIRE', 'PANNEAU PUBLICITAIRE', 'BILLBOARD', 'UBAO WA MATANGAZO')} : ${tx(lang, 'Province', 'Province', 'Province', 'Mkoa')} = ${fmtCdfUsd(pubProvinceCdf)} | ${tx(lang, 'Pays', 'Mboka', 'Country', 'Nchi')} = ${fmtCdfUsd(pubPaysCdf)} | International = ${fmtCdfUsd(pubIntlCdf)}`,
              onClick: () => {
                exitStandby();
                if (onOpenPubs) onOpenPubs();
                else onOpenSubscription?.();
              },
            },
            {
              key: 'biblio',
              text: tx(
                lang,
                'BIBLIOTHÈQUE : Acheter ou publier vos livres (prix libre par livre)',
                'BIBLIOTHÈQUE : Somba to bimisa babuku na yo (ntalo libre)',
                'LIBRARY: Buy or publish your books (price set per book)',
                'MAKTABA: Nunua au chapisha vitabu vyako (bei huru)'
              ),
              onClick: () => {
                exitStandby();
                onOpenBibliotheque?.();
              },
            },
            {
              key: 'market',
              text: tx(
                lang,
                'MARCHÉ : Matériaux & produits (prix libre par produit)',
                'ZANDO : Biloko ya kotonga (ntalo libre)',
                'MARKET: Materials & products (price set per product)',
                'SOKO: Vifaa & bidhaa (bei huru)'
              ),
              onClick: () => {
                exitStandby();
                onOpenMarket?.();
              },
            },
            {
              key: 'pay',
              text: `${tx(lang, 'PAYEZ SUR', 'FUTA NA', 'PAY ON', 'LIPA KWA')} ${numbersText} · ${tx(lang, 'Taux', 'Taux', 'Rate', 'Kiwango')} : 1 $ = ${formatSpaced(rates.usdToCdf)} FC | 1 € = ${formatSpaced(rates.eurToCdf)} FC`,
              onClick: () => {
                exitStandby();
                onOpenSubscription?.();
              },
            },
            ...(tvTickerText && tvTickerText.trim().length > 0
              ? [
                  {
                    key: 'tv-ticker-custom',
                    text: translateDynamicContent(tvTickerText.trim(), lang),
                    onClick: () => {
                      exitStandby();
                      onOpenSubscription?.();
                    },
                  },
                ]
              : []),
            ...(latestBroadcast && latestBroadcast.trim().length > 0
              ? [
                  {
                    key: 'tv-latest-broadcast',
                    text: `${tx(lang, 'ANNONCE', 'NSANGO', 'ANNOUNCEMENT', 'TANGAZO')} : ${translateDynamicContent(latestBroadcast.trim(), lang)}`,
                    onClick: () => {
                      exitStandby();
                      onOpenSubscription?.();
                    },
                  },
                ]
              : []),
          ];

          return (
            <div className="w-full max-w-5xl mx-auto bg-[#071A3E]/95 border-2 border-[#FFC107]/60 rounded-3xl p-5 sm:p-8 shadow-2xl space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[#FFC107] text-[#071A3E] text-xs font-black">
                  <Sparkles className="w-4 h-4" />
                  {`${tx(lang, 'TARIFS OFFICIELS FC & USD', 'BA NTALO OFFICIELS FC & USD', 'OFFICIAL RATES FC & USD', 'BEI RASMI FC & USD')} (1 $ = ${formatSpaced(rates.usdToCdf)} FC)`}
                </span>
                {globalMessage?.enabled !== false && globalMessage?.subtitle && (
                  <span className="text-xs font-bold text-[#00C2A8]">
                    {translateDynamicContent(globalMessage.subtitle, lang)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                {(['EXPERT', 'VENDEUR', 'FOURNISSEUR', 'ENTREPRISE'] as const).map((cat) => (
                  <div key={cat} className="rounded-2xl bg-white/10 border border-white/15 hover:border-[#FFC107] p-3.5 space-y-1.5 transition-colors">
                    <button
                      type="button"
                      onTouchStart={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        exitStandby();
                        onOpenSubscription?.({ category: cat, tier: 'A' });
                      }}
                      className="w-full text-left font-black text-[#FFC107] hover:underline flex items-center justify-between"
                    >
                      <span>{translateDynamicContent(cat, lang)}</span>
                      <span className="text-[10px] text-[#00C2A8]">{tx(lang, 'Abonnement →', 'Abonnement →', 'Subscription →', 'Usajili →')}</span>
                    </button>
                    <div className="space-y-1">
                      {([
                        { tier: 'A' as const, label: tx(lang, '1 Semaine (7J)', 'Pɔsɔ 1 (7J)', '1 Week (7D)', 'Wiki 1 (7S)') },
                        { tier: 'B' as const, label: tx(lang, '15 Jours', 'Mikolo 15', '15 Days', 'Siku 15') },
                        { tier: 'C' as const, label: tx(lang, '1 Mois (30J)', 'Sanza 1 (30J)', '1 Month (30D)', 'Mwezi 1 (30S)') },
                      ]).map((item) => (
                        <button
                          key={item.tier}
                          type="button"
                          onTouchStart={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            exitStandby();
                            onOpenSubscription?.({ category: cat, tier: item.tier });
                          }}
                          className="w-full text-left px-2 py-1 rounded-lg bg-black/25 hover:bg-[#FFC107] hover:text-[#071A3E] flex items-center justify-between gap-2 transition-colors"
                        >
                          <span>{item.label}</span>
                          <strong className="text-right leading-tight">{fmtCdfUsd(catPrices[cat][item.tier])}</strong>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <button
                  type="button"
                  onTouchStart={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    exitStandby();
                    if (onOpenPubs) onOpenPubs();
                    else onOpenSubscription?.();
                  }}
                  className="text-left rounded-2xl bg-white/10 border border-white/15 hover:border-[#FFC107] p-3.5 transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between font-black text-[#FFC107]">
                    <span>{tx(lang, 'PANNEAU PUBS', 'PANNEAU PUBS', 'AD BILLBOARD', 'UBAO WA MATANGAZO')}</span>
                    <span className="text-[10px] text-[#00C2A8]">{tx(lang, 'Publier →', 'Bimisa →', 'Publish →', 'Chapisha →')}</span>
                  </div>
                  <p className="text-[11px] text-slate-200 leading-snug">
                    {tx(lang, 'Province', 'Province', 'Province', 'Mkoa')} : <strong>{fmtCdfUsd(pubProvinceCdf)}</strong> · {tx(lang, 'Pays', 'Mboka', 'Country', 'Nchi')} : <strong>{fmtCdfUsd(pubPaysCdf)}</strong> · Intl : <strong>{fmtCdfUsd(pubIntlCdf)}</strong>
                  </p>
                </button>
                <button
                  type="button"
                  onTouchStart={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    exitStandby();
                    onOpenBibliotheque?.();
                  }}
                  className="text-left rounded-2xl bg-white/10 border border-white/15 hover:border-[#FFC107] p-3.5 transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between font-black text-[#FFC107]">
                    <span>{tx(lang, 'BIBLIOTHÈQUE', 'BIBLIOTHÈQUE', 'LIBRARY', 'MAKTABA')}</span>
                    <span className="text-[10px] text-[#00C2A8]">{tx(lang, 'Ouvrir →', 'Fungola →', 'Open →', 'Fungua →')}</span>
                  </div>
                  <p className="text-[11px] text-slate-200 leading-snug">
                    {tx(lang, 'Livres à acheter ou publier · prix libre par livre en FC / USD', 'Babuku ya kosomba to kobimisa · ntalo libre na FC / USD', 'Books to buy or publish · price set per book in FC / USD', 'Vitabu vya kununua au kuchapisha · bei huru kwa FC / USD')}
                  </p>
                </button>
                <button
                  type="button"
                  onTouchStart={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    exitStandby();
                    onOpenMarket?.();
                  }}
                  className="text-left rounded-2xl bg-white/10 border border-white/15 hover:border-[#FFC107] p-3.5 transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between font-black text-[#FFC107]">
                    <span>{tx(lang, 'MARCHÉ', 'ZANDO', 'MARKET', 'SOKO')}</span>
                    <span className="text-[10px] text-[#00C2A8]">{tx(lang, 'Ouvrir →', 'Fungola →', 'Open →', 'Fungua →')}</span>
                  </div>
                  <p className="text-[11px] text-slate-200 leading-snug">
                    {tx(lang, 'Matériaux & produits · prix libre par produit en FC / USD', 'Biloko ya kotonga · ntalo libre na FC / USD', 'Materials & products · price set per product in FC / USD', 'Vifaa & bidhaa · bei huru kwa FC / USD')}
                  </p>
                </button>
              </div>

              <div className="rounded-2xl bg-black/50 border border-[#00C2A8]/40 px-4 py-3 overflow-hidden">
                <div className="animate-nayo-marquee hover:[animation-play-state:paused] inline-flex flex-nowrap items-center text-xs sm:text-sm font-black text-white whitespace-nowrap">
                  {['a', 'b'].map((prefix) => (
                    <div key={prefix} className="inline-flex flex-nowrap items-center gap-8 pr-10 shrink-0 w-max">
                      {tickerLinks.map((entry) => (
                        <button
                          key={`${prefix}-${entry.key}`}
                          type="button"
                          onTouchStart={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            entry.onClick();
                          }}
                          className="shrink-0 inline-flex items-center gap-3 cursor-pointer hover:text-[#FFC107] hover:underline underline-offset-2 transition-colors whitespace-nowrap"
                        >
                          <span>{entry.text}</span>
                          <span aria-hidden="true" className="text-[#00C2A8]/60">•</span>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {currentSlide.kind === 'NAYO_INFO' && (
          <div className="w-full max-w-4xl mx-auto rounded-3xl border-2 border-[#00C2A8]/60 bg-gradient-to-br from-[#071A3E] via-[#0B2A63] to-[#041026] p-6 sm:p-10 shadow-2xl space-y-6 text-center">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-[#FFC107]/50 text-[#FFC107] text-[11px] font-black uppercase tracking-widest">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{tx(lang, 'NAYOPRO · PLATEFORME OFFICIELLE', 'NAYOPRO · PLATEFORME OFFICIELLE', 'NAYOPRO · OFFICIAL PLATFORM', 'NAYOPRO · JUKWAA RASMI')}</span>
            </div>

            <div className="space-y-2">
              <h2 className="font-display font-black text-2xl sm:text-4xl text-white leading-tight">
                {officialSlogan?.trim() ? translateDynamicContent(officialSlogan.trim(), lang) : resolveEffectiveSlogan(lang)}
              </h2>
              {latestBroadcast && latestBroadcast.trim().length > 0 && (
                <p className="text-sm sm:text-base font-bold text-[#00C2A8] max-w-2xl mx-auto">
                  {translateDynamicContent(latestBroadcast.trim(), lang)}
                </p>
              )}
            </div>

            {festiveBanner.enabled && festiveBanner.text.trim().length > 0 && (
              <div className="flex justify-center">
                <FestiveBanner config={festiveBanner} className="max-w-xl px-5 py-2.5 shadow-lg" />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
              <div className="rounded-2xl bg-black/35 border border-white/15 p-4 space-y-1">
                <p className="text-[10px] font-black uppercase tracking-wider text-[#FFC107]">{tx(lang, 'Taux du jour', 'Taux ya lelo', "Today's rates", 'Viwango vya leo')}</p>
                <p className="text-sm sm:text-base font-black text-white font-mono-num">
                  1 $ = {formatSpaced(rates.usdToCdf)} FC
                </p>
                <p className="text-xs font-bold text-slate-300 font-mono-num">
                  1 € = {formatSpaced(rates.eurToCdf)} FC
                </p>
              </div>
              <div className="rounded-2xl bg-black/35 border border-white/15 p-4 space-y-1 sm:col-span-2">
                <p className="text-[10px] font-black uppercase tracking-wider text-[#00C2A8]">
                  {tx(lang, 'Rejoignez NAYOpro & devenez partenaire', 'Kota NAYOpro mpe koma moninga', 'Join NAYOpro & become a partner', 'Jiunge na NAYOpro na uwe mshirika')}
                </p>
                <p className="text-xs sm:text-sm font-semibold text-slate-200 leading-snug">
                  {tx(lang, 'Experts, vendeurs, fournisseurs, entreprises et auteurs : publiez vos services, vos produits, vos livres et vos campagnes publicitaires.', 'Experts, batekisi, fournisseurs, entreprises mpe bakomi : bimisa misala, biloko, babuku mpe ba pubs na bino.', 'Experts, sellers, suppliers, companies and authors: publish your services, products, books and ad campaigns.', 'Wataalamu, wauzaji, wasambazaji, makampuni na waandishi: chapisheni huduma, bidhaa, vitabu na matangazo yenu.')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onTouchStart={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  exitStandby();
                  onOpenSubscription?.();
                }}
                className="px-5 py-3 rounded-2xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] text-xs sm:text-sm font-black shadow-lg cursor-pointer"
              >
                {tx(lang, "Rejoindre / S'abonner", 'Kota / Kosala abonnement', 'Join / Subscribe', 'Jiunge / Jisajili')}
              </button>
              <button
                type="button"
                onTouchStart={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  exitStandby();
                  if (onOpenPubs) onOpenPubs();
                  else onOpenSubscription?.();
                }}
                className="px-5 py-3 rounded-2xl bg-[#00C2A8] hover:bg-[#00a892] text-[#071A3E] text-xs sm:text-sm font-black shadow-lg cursor-pointer"
              >
                {tx(lang, 'Devenir partenaire / Publier une pub', 'Koma moninga / Bimisa pub', 'Become a partner / Post an ad', 'Kuwa mshirika / Weka tangazo')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Slide Dots (discrets uniquement, sans phrase permanente) */}
      <div className="relative z-20 px-4 sm:px-8 pb-4 pt-1 flex items-center justify-center">
        <div className="flex items-center gap-2">
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                revealTvOverlayFor3s();
                stopAllStandbyMedia();
                setIsTvVideoPaused(false);
                setIsTvVideoScrubbing(false);
                setSlideIndex(idx);
              }}
              aria-label={`${tx(lang, 'Diapositive', 'Diapositive', 'Slide', 'Slaidi')} ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === safeSlideIndex ? 'w-7 bg-[#FFC107]' : 'w-1.5 bg-white/35 hover:bg-white/60'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
