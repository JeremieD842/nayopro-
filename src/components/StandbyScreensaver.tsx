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
  Moon,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
  UserCheck,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import { ExpertAvatar } from './BrandVisuals.tsx';
import { formatSpaced, resolveSubscriptionConfig } from '../lib/currency.tsx';
import {
  getCategoryPriceForProfile,
  resolvePaymentNumbers,
  sanitizePaymentNumbers,
} from '../lib/currencyMath.ts';
import { api } from '../lib/api.ts';
import { recordPubActionOnline, recordPubViewOnline } from '../lib/firestoreSync.ts';
import { formatViewsCountFr, shouldShowBillboardAdForZone } from '../lib/geoZone.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import {
  clearActiveVideoIfMatches,
  DEFAULT_NAYO_AD_IMAGE,
  isBillboardAdExpired,
  normalizeClientLink,
  notifyAudioWillPlay,
  notifyVideoWillPlay,
  setStandbyActive,
  stopActiveAdAudio,
} from '../lib/mediaUpload.ts';
import { getOrCreateVisitorClientId, getVisitorDateKey } from '../lib/security.ts';
import type {
  AdMediaItem,
  AppSettingsConfig,
  BillboardAd,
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
  paymentNumbers?: PaymentNumberEntry[];
  visitorZone?: VisitorGeoZone;
  onAdViewed?: (adId: string, vuesTotales: number) => void;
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
  if (/^\/(icon(-[0-9]+)?\.(png|svg)|assets\/[a-zA-Z0-9._/-]+|src\/assets\/[a-zA-Z0-9._/-]+)$/i.test(trimmed)) return trimmed;
  if (/^data:(image|video|audio)\/[a-z0-9.+-]+;base64,/i.test(trimmed)) return trimmed;
  return '';
}

function extractStandbyAdPhotos(ad: BillboardAd): string[] {
  const rawAny = ad as unknown as Record<string, unknown>;
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (val?: string) => {
    const src = getUsableMediaSrc(val);
    if (!src || src === DEFAULT_NAYO_AD_IMAGE || seen.has(src)) return;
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
  if (topUrl && ad.mediaType !== 'VIDEO' && !/\.(mp4|webm|mov)(\?|$)/i.test(topUrl)) {
    push(topUrl);
  }
  return out.length > 0 ? out : [DEFAULT_NAYO_AD_IMAGE];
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
  onAdViewed,
}) => {
  const { lang } = useLanguage();
  const [slideIndex, setSlideIndex] = useState(0);
  const [adPhotoIdx, setAdPhotoIdx] = useState(0);
  const [sonTVActive, setSonTVActive] = useState(false);
  const [playingAudioSrc, setPlayingAudioSrc] = useState<string | null>(null);
  const [brokenVideoUrls, setBrokenVideoUrls] = useState<Record<string, true>>({});
  const [localViewOffsets, setLocalViewOffsets] = useState<Record<string, number>>({});
  const openedAtRef = useRef<number>(0);
  const standbyVideoRef = useRef<HTMLVideoElement | null>(null);
  const standbyAudioRef = useRef<HTMLAudioElement | null>(null);
  const viewedTodayRef = useRef<Set<string>>(new Set());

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

  const exitStandby = useCallback(() => {
    stopAllStandbyMedia();
    setStandbyActive(false);
    onExit();
  }, [onExit, stopAllStandbyMedia]);

  const featuredExpert = useMemo(() => {
    const active = (experts || []).filter((e) => e.subscriptionStatus === 'ACTIF');
    if (active.length === 0) return null;
    const sorted = [...active].sort((a, b) => {
      const aHasPhoto = Number(Boolean(getUsableMediaSrc(a.avatarDataUrl) || getUsableMediaSrc(a.photoUrl)));
      const bHasPhoto = Number(Boolean(getUsableMediaSrc(b.avatarDataUrl) || getUsableMediaSrc(b.photoUrl)));
      if (aHasPhoto !== bHasPhoto) return bHasPhoto - aHasPhoto;
      const aVer = Number(Boolean(a.verified));
      const bVer = Number(Boolean(b.verified));
      if (aVer !== bVer) return bVer - aVer;
      return (b.rating || 0) - (a.rating || 0);
    });
    return sorted[0] || null;
  }, [experts]);

  const activeBillboardAds = useMemo(() => {
    const nowMs = Date.now();
    return (Array.isArray(billboardAds) ? billboardAds : [])
      .filter((ad) => {
        if (!ad) return false;
        const st = String(ad.status || '').toUpperCase();
        if (
          st === 'EN ATTENTE' ||
          st === 'EXPIRÉE' ||
          st === 'TERMINÉE' ||
          st === 'REFUSÉE' ||
          st === 'REJETÉE' ||
          st === 'ARCHIVÉE' ||
          st === 'INACTIVE' ||
          st === 'EN PAUSE' ||
          st === 'SUSPENDUE'
        ) {
          return false;
        }
        if (isBillboardAdExpired(ad, nowMs)) return false;
        if (visitorZone && !shouldShowBillboardAdForZone(ad, visitorZone)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const pinDiff = Number(Boolean(b.pinnedTop)) - Number(Boolean(a.pinnedTop));
        if (pinDiff !== 0) return pinDiff;
        const bTime = Date.parse(b.dateCreation || b.createdAt || b.startAt || '') || 0;
        const aTime = Date.parse(a.dateCreation || a.createdAt || a.startAt || '') || 0;
        return bTime - aTime;
      });
  }, [billboardAds, visitorZone]);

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
      return 'Vodacom M-Pesa : +243 82 13 38 794 (GADI EZRA) | Orange Money : +243 85 35 96 856 (Jérémie DIMBELE Lukau)';
    }
    return activeNumbers
      .map((n) => `${n.label || n.operator} : ${n.phone}${n.acceptedName ? ` (${n.acceptedName})` : ''}`)
      .join(' | ');
  }, [activeNumbers]);

  const slides: StandbySlide[] = useMemo(() => {
    const list: StandbySlide[] = [];
    if (featuredExpert) {
      list.push({ id: `expert-${featuredExpert.id}`, kind: 'EXPERT', expert: featuredExpert });
    }
    if (activeBillboardAds.length > 0) {
      for (const ad of activeBillboardAds) {
        const photos = extractStandbyAdPhotos(ad);
        const videoUrl = extractStandbyAdVideo(ad);
        const audioUrl = getUsableMediaSrc(ad.audioUrl);
        const clientLink = normalizeClientLink(ad.lien);
        list.push({
          id: `ad-${ad.id}`,
          kind: 'AD',
          ad,
          photos,
          videoUrl,
          audioUrl,
          clientLink,
        });
      }
    } else {
      list.push({ id: 'ad-vodacom-airtel-showcase', kind: 'AD' });
    }
    list.push({ id: 'partners-showcase', kind: 'PARTNERS', partners: activePartners });
    list.push({ id: 'ticker-abonnements', kind: 'TICKER' });
    return list;
  }, [activeBillboardAds, activePartners, featuredExpert]);

  // Ouverture / Fermeture TV Veille
  useEffect(() => {
    if (!isOpen) {
      setStandbyActive(false);
      stopAllStandbyMedia();
      return;
    }
    setStandbyActive(true);
    openedAtRef.current = Date.now();
    setSlideIndex(0);
    setAdPhotoIdx(0);
    setSonTVActive(false);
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
      e.preventDefault();
      exitStandby();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stopAllStandbyMedia();
      setStandbyActive(false);
    };
  }, [isOpen, exitStandby, stopAllStandbyMedia]);

  const currentSlide = slides.length > 0 ? slides[slideIndex % slides.length] : undefined;
  const activeSlideVideoUrl =
    currentSlide?.kind === 'AD' && currentSlide.videoUrl && !brokenVideoUrls[currentSlide.videoUrl]
      ? currentSlide.videoUrl
      : '';

  // Défilement TV : 10 secondes par photo/écran, jusqu'à 2 minutes max pour une vidéo (ou avance dès onEnded)
  useEffect(() => {
    if (!isOpen || slides.length <= 1) return;
    const delayMs = activeSlideVideoUrl ? 120_000 : SLIDE_DURATION_MS;
    const timer = window.setTimeout(() => {
      stopAllStandbyMedia();
      setSlideIndex((prev) => (prev + 1) % Math.max(1, slides.length));
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [isOpen, slideIndex, slides.length, activeSlideVideoUrl, stopAllStandbyMedia]);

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
      const vid = standbyVideoRef.current;
      if (vid) {
        vid.muted = !sonTVActive;
        notifyVideoWillPlay(vid);
        const p = vid.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            vid.muted = true;
            vid.play().catch(() => {});
          });
        }
      }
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
    const adId = currentSlide.ad.id;
    const dateKey = getVisitorDateKey();
    const dedupeKey = `${adId}_${dateKey}`;
    if (viewedTodayRef.current.has(dedupeKey)) return;

    const timer = window.setTimeout(() => {
      if (viewedTodayRef.current.has(dedupeKey)) return;
      viewedTodayRef.current.add(dedupeKey);
      const visitorId = getOrCreateVisitorClientId();
      const ville = visitorZone?.ville || 'Kinshasa';
      const province = visitorZone?.province || 'Kinshasa';
      const pays = visitorZone?.pays || 'RDC';

      api
        .recordPublicAdView(adId, {
          dureeVueMs: 2100,
          visitorId,
          ville,
          province,
          pays,
        })
        .then((res) => {
          const totalViews = res.vues_totales;
          if (typeof totalViews === 'number') {
            setLocalViewOffsets((prev) => ({ ...prev, [adId]: totalViews }));
            onAdViewed?.(adId, totalViews);
          }
        })
        .catch(() => {});

      recordPubViewOnline({
        pubId: adId,
        visitorId,
        ville,
        province,
        pays,
        dureeVueMs: 2100,
      }).catch(() => {});
    }, 2100);

    return () => window.clearTimeout(timer);
  }, [isOpen, currentSlide?.id, visitorZone?.pays, visitorZone?.province, visitorZone?.ville, onAdViewed]);

  if (!isOpen || !currentSlide) return null;

  const handleScreenTap = () => {
    if (Date.now() - openedAtRef.current < 220) return;
    exitStandby();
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
      aria-label="Mode Veille NAYOpro"
      onClick={handleScreenTap}
      className="fixed inset-0 z-[150] bg-[#041026] text-white flex flex-col justify-between overflow-hidden select-none cursor-pointer"
    >
      {/* Top TV Status Bar */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-8 pt-4 pb-2 bg-gradient-to-b from-black/75 to-transparent">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#FFC107] text-[#071A3E] font-display font-black text-sm flex items-center justify-center shadow">
            NP
          </div>
          <div>
            <p className="font-display font-black text-sm sm:text-base tracking-tight text-white">
              <span className="text-[#00C2A8]">nayo</span>.PRO · TV
            </p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#FFC107] flex items-center gap-1">
              <Moon className="w-3 h-3" />
              <span>VEILLE AUTOMATIQUE</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              exitStandby();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-[11px] font-extrabold text-white backdrop-blur-md"
          >
            <X className="w-3.5 h-3.5" />
            <span>
              {tx(
                lang,
                'Quitter la veille',
                'Bima na veille',
                'Exit standby',
                'Toka hali ya kusubiri'
              )}
            </span>
          </button>
        </div>
      </div>

      {/* Main Active Slide Content (Only 1 slide rendered at a time) */}
      <div className="relative flex-1 flex items-center justify-center px-4 sm:px-10 py-4 overflow-hidden">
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
                {exp.verified && (
                  <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-black shadow">
                    <BadgeCheck className="w-4 h-4" />
                    EXPERT VÉRIFIÉ
                  </span>
                )}
              </div>

              <div className="space-y-4 text-center md:text-left">
                <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#FFC107]">
                  <Sparkles className="w-4 h-4" />
                  <span>EXPERT PRINCIPAL · NAYOpro</span>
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
                  <span className="inline-flex items-center gap-1">
                    <Star className="w-4 h-4 text-[#FFC107] fill-[#FFC107]" />
                    {(exp.rating || 4.8).toFixed(1)} ({exp.reviewCount || 0} avis)
                  </span>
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
            {currentSlide.ad && currentSlide.photos && currentSlide.photos.length > 0 ? (() => {
              const photos = currentSlide.photos;
              const safePhotoIdx = adPhotoIdx % photos.length;
              const activePhotoSrc = photos[safePhotoIdx] || DEFAULT_NAYO_AD_IMAGE;
              const posterUrl = photos[0] && photos[0] !== DEFAULT_NAYO_AD_IMAGE ? photos[0] : undefined;
              const hasAudio = Boolean(currentSlide.audioUrl);
              const isPlayingThisAudio = hasAudio && playingAudioSrc === currentSlide.audioUrl;
              const clientLink = currentSlide.clientLink || '';

              return (
                <>
                  {activeSlideVideoUrl ? (
                    <>
                      <video
                        ref={standbyVideoRef}
                        key={currentSlide.ad.id}
                        src={activeSlideVideoUrl}
                        poster={posterUrl}
                        autoPlay
                        muted={!sonTVActive}
                        loop={slides.length <= 1}
                        playsInline
                        preload="auto"
                        onEnded={() => {
                          if (slides.length > 1) {
                            stopAllStandbyMedia();
                            setSlideIndex((prev) => (prev + 1) % Math.max(1, slides.length));
                          }
                        }}
                        onPlay={(e) => notifyVideoWillPlay(e.currentTarget)}
                        onPause={(e) => clearActiveVideoIfMatches(e.currentTarget)}
                        onError={() => {
                          setBrokenVideoUrls((prev) =>
                            prev[activeSlideVideoUrl] ? prev : { ...prev, [activeSlideVideoUrl]: true }
                          );
                        }}
                        className="w-full h-full object-contain bg-black"
                      />
                      <button
                        type="button"
                        aria-label={sonTVActive ? 'Son activé' : 'Son coupé'}
                        onTouchStart={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const vid = standbyVideoRef.current;
                          if (sonTVActive) {
                            setSonTVActive(false);
                            if (vid) vid.muted = true;
                          } else {
                            setSonTVActive(true);
                            if (vid) {
                              vid.muted = false;
                              notifyVideoWillPlay(vid);
                              vid.play().catch(() => {});
                            }
                          }
                        }}
                        className="w-[34px] h-[34px] rounded-full bg-black/45 hover:bg-black/65 absolute bottom-2 right-2 z-30 text-[16px] leading-none flex items-center justify-center border-0 p-0 cursor-pointer"
                      >
                        {sonTVActive ? '🔊' : '🔇'}
                      </button>
                    </>
                  ) : activePhotoSrc && activePhotoSrc !== DEFAULT_NAYO_AD_IMAGE ? (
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
                    <div className="w-full h-full bg-slate-800 flex flex-col items-center justify-center gap-2 text-slate-300">
                      <Megaphone className="w-10 h-10 text-slate-400" />
                      <span className="text-sm font-bold">Photo en attente</span>
                    </div>
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent pointer-events-none" />
                  <div className="absolute bottom-5 left-5 right-14 z-20 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#FFC107] text-[#071A3E] text-[11px] font-black uppercase">
                          <Megaphone className="w-3.5 h-3.5" />
                          {currentSlide.ad.nomSociete || currentSlide.ad.providerName || 'PANNEAU PUBLICITAIRE NAYOpro'}
                        </span>
                        {currentSlide.ad.priceLabel && (
                          <span className="px-2.5 py-1 rounded-xl bg-[#00C2A8] text-[#071A3E] text-[11px] font-black">
                            {currentSlide.ad.priceLabel}
                          </span>
                        )}
                        <span className="px-2.5 py-1 rounded-xl bg-black/50 text-white text-[11px] font-bold tabular-nums">
                          👁️ {formatViewsCountFr(Math.max(currentSlide.ad.vues_totales || 0, localViewOffsets[currentSlide.ad.id] || 0))} vues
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

                    <div className="shrink-0 flex flex-wrap items-center gap-2">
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
                              api.trackAd(currentSlide.ad.id, 'CLICK').catch(() => {});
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
                  Aucune publicité pour le moment
                </h3>
                <p className="text-sm text-slate-300 max-w-md">
                  Publiez vos annonces photos ou vidéos sur le Panneau Publicitaire NAYOpro · {numbersText}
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
                  PARTENAIRES NAYOpro
                </h2>
              </div>
              <span className="text-xs font-black text-[#FFC107] bg-white/10 px-3 py-1 rounded-xl">
                {currentSlide.partners.length} PARTENAIRES ACTIFS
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
                  Réseau Officiel des Partenaires NAYOpro RDC
                </p>
                <p className="text-xs text-slate-300">
                  Entreprises, fournisseurs de matériaux et institutions partenaires sur les 26 provinces.
                </p>
              </div>
            )}
          </div>
        )}

        {currentSlide.kind === 'TICKER' && (
          <div className="w-full max-w-5xl mx-auto bg-[#071A3E]/95 border-2 border-[#FFC107]/60 rounded-3xl p-5 sm:p-8 shadow-2xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[#FFC107] text-[#071A3E] text-xs font-black">
                <Sparkles className="w-4 h-4" />
                ABONNEMENTS OFFICIELS EN FRANCS CONGOLAIS (CDF)
              </span>
              <span className="text-xs font-bold text-[#00C2A8]">
                Inscription gratuite - Abonnement payant à partir de Janvier
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 space-y-1">
                <p className="font-black text-[#FFC107]">EXPERT</p>
                <p>A (1S) : <strong>{formatSpaced(priceExpA)} CDF</strong></p>
                <p>B (15 JRS) : <strong>{formatSpaced(priceExpB)} CDF</strong></p>
                <p>C (1 MOIS) : <strong>{formatSpaced(priceExpC)} CDF</strong></p>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 space-y-1">
                <p className="font-black text-[#FFC107]">VENDEUR</p>
                <p>A (1S) : <strong>{formatSpaced(priceVendA)} CDF</strong></p>
                <p>B (15 JRS) : <strong>{formatSpaced(priceVendB)} CDF</strong></p>
                <p>C (1 MOIS) : <strong>{formatSpaced(priceVendC)} CDF</strong></p>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 space-y-1">
                <p className="font-black text-[#FFC107]">FOURNISSEUR</p>
                <p>A (1S) : <strong>{formatSpaced(priceFournA)} CDF</strong></p>
                <p>B (15 JRS) : <strong>{formatSpaced(priceFournB)} CDF</strong></p>
                <p>C (1 MOIS) : <strong>{formatSpaced(priceFournC)} CDF</strong></p>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 space-y-1">
                <p className="font-black text-[#FFC107]">ENTREPRISE</p>
                <p>A (1S) : <strong>{formatSpaced(priceEntA)} CDF</strong></p>
                <p>B (15 JRS) : <strong>{formatSpaced(priceEntB)} CDF</strong></p>
                <p>C (1 MOIS) : <strong>{formatSpaced(priceEntC)} CDF</strong></p>
              </div>
            </div>

            <div className="rounded-2xl bg-black/50 border border-[#00C2A8]/40 px-4 py-3 overflow-hidden">
              <div className="animate-nayo-marquee flex items-center gap-8 text-xs sm:text-sm font-black text-white whitespace-nowrap">
                <span>
                  {`EXPERT : Catégorie A = 1S = ${formatSpaced(priceExpA)} CDF | Catégorie B = 15 JRS = ${formatSpaced(priceExpB)} CDF | Catégorie C = 1 MOIS = ${formatSpaced(priceExpC)} CDF - Payez sur ${numbersText}`}
                </span>
                <span>
                  {`EXPERT : Catégorie A = 1S = ${formatSpaced(priceExpA)} CDF | Catégorie B = 15 JRS = ${formatSpaced(priceExpB)} CDF | Catégorie C = 1 MOIS = ${formatSpaced(priceExpC)} CDF - Payez sur ${numbersText}`}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Slide Dots & Loop Bar */}
      <div className="relative z-20 px-4 sm:px-8 pb-5 pt-2 flex flex-col items-center gap-2 bg-gradient-to-t from-black/80 to-transparent">
        <div className="flex items-center gap-2">
          {slides.map((s, idx) => (
            <span
              key={s.id}
              className={`h-2 rounded-full transition-all ${
                idx === slideIndex % slides.length ? 'w-8 bg-[#FFC107]' : 'w-2 bg-white/35'
              }`}
            />
          ))}
        </div>
        <p className="text-[11px] font-bold text-slate-300 text-center">
          VEILLE NAYOpro · 10 secondes par écran · Touchez n&apos;importe où pour reprendre
        </p>
      </div>
    </div>
  );
};
