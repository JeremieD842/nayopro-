import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Megaphone,
  MessageCircle,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { AdMediaItem, BillboardAd, VisitorGeoZone } from '../types.ts';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { api } from '../lib/api.ts';
import { recordPubActionOnline, recordPubViewOnline } from '../lib/firestoreSync.ts';
import { formatViewsCountFr, shouldShowBillboardAdForZone } from '../lib/geoZone.ts';
import { useLanguage, tx } from '../lib/i18n.tsx';
import {
  clearActiveVideoIfMatches,
  DEFAULT_NAYO_AD_IMAGE,
  isBillboardAdExpired,
  isStandbyActive,
  normalizeClientLink,
  notifyAudioWillPlay,
  notifyVideoWillPlay,
  stopActiveAdAudio,
  subscribeStandbyActive,
} from '../lib/mediaUpload.ts';
import { getOrCreateVisitorClientId, getVisitorDateKey } from '../lib/security.ts';

interface BillboardPanelProps {
  ads: BillboardAd[];
  seamlessBottom?: boolean;
  visitorZone?: VisitorGeoZone;
  onAdViewed?: (adId: string, vuesTotales: number) => void;
}

type BannerMediaItem = AdMediaItem & {
  posterUrl?: string;
};

function getRawAdContact(ad: BillboardAd | undefined): string {
  if (!ad) return '';
  const raw = (ad.numeroWhatsapp || ad.whatsappLink || '').trim();
  if (raw) return raw;
  if (ad.isFounderAd) return BRAND_INFO.phoneRaw;
  return '';
}

function hasAdWhatsapp(ad: BillboardAd | undefined): boolean {
  if (!ad) return false;
  const raw = getRawAdContact(ad);
  if (!raw) return false;
  if (/^https?:\/\//i.test(raw)) return true;
  const digits = raw.replace(/[^\d]/g, '');
  return digits.length >= 8;
}

function resolveBillboardHref(ad: BillboardAd | undefined, lang: 'fr' | 'ln' | 'en' | 'sw'): string {
  if (!ad) {
    return `https://wa.me/${BRAND_INFO.phoneRaw}?text=${encodeURIComponent(
      tx(
        lang,
        'Bonjour NAYOpro, je souhaite publier une campagne sur le Panneau Publicitaire.',
        'Mbote NAYOpro, nalingi kobimisa campagne na Panneau Publicitaire.',
        'Hello NAYOpro, I want to publish a campaign on the Billboard.',
        'Habari NAYOpro, nataka kuchapisha kampeni kwenye Bango la Matangazo.'
      )
    )}`;
  }
  const raw = getRawAdContact(ad);
  if (raw.startsWith('https://') || raw.startsWith('http://')) {
    return raw;
  }
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length >= 8) {
    const normalized = digits.startsWith('0') && digits.length === 10 ? `243${digits.slice(1)}` : digits;
    return `https://wa.me/${normalized}?text=${encodeURIComponent(
      tx(
        lang,
        `Bonjour, je vous contacte suite à votre publicité « ${ad.title} » sur NAYOpro.`,
        `Mbote, nabengi yo mpo na publicité « ${ad.title} » na NAYOpro.`,
        `Hello, I am contacting you regarding your ad "${ad.title}" on NAYOpro.`,
        `Habari, nawasiliana nawe kuhusu tangazo lako "${ad.title}" kwenye NAYOpro.`
      )
    )}`;
  }
  return `https://wa.me/${BRAND_INFO.phoneRaw}?text=${encodeURIComponent(
    tx(
      lang,
      `Bonjour NAYOpro, je souhaite plus d'informations sur la campagne « ${ad.title} ».`,
      `Mbote NAYOpro, nalingi koyeba makambo mingi mpo na campagne « ${ad.title} ».`,
      `Hello NAYOpro, I would like more details about the campaign "${ad.title}".`,
      `Habari NAYOpro, nahitaji maelezo zaidi kuhusu kampeni "${ad.title}".`
    )
  )}`;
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

function collectRawPhotoUrls(ad: BillboardAd, brokenUrls?: Record<string, true>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const pushSrc = (raw?: string) => {
    const src = getUsableMediaSrc(raw);
    if (!src || src === DEFAULT_NAYO_AD_IMAGE || brokenUrls?.[src] || seen.has(src)) return;
    seen.add(src);
    out.push(src);
  };

  if (Array.isArray(ad.imageUrls)) {
    ad.imageUrls.forEach((u) => pushSrc(u));
  }
  pushSrc(ad.imageUrl);
  pushSrc(ad.photoDataUrl);
  if (Array.isArray(ad.mediaItems)) {
    ad.mediaItems.forEach((m) => {
      if (m.type === 'PHOTO') {
        pushSrc(m.mediaUrl || m.dataUrl);
      }
    });
  }
  const topSrc = getUsableMediaSrc(ad.mediaUrl);
  if (topSrc) {
    const isVid = ad.mediaType === 'VIDEO' || /\.(mp4|webm|mov)(\?|$)/i.test(topSrc);
    if (!isVid) {
      pushSrc(topSrc);
    }
  }
  return out;
}

function getCampaignVideoSrc(ad: BillboardAd | undefined, brokenUrls?: Record<string, true>): string {
  if (!ad) return '';
  const candidates = [
    ad.videoUrl,
    ad.videoDataUrl,
    ...(Array.isArray(ad.mediaItems)
      ? ad.mediaItems.filter((m) => m.type === 'VIDEO').map((m) => m.mediaUrl || m.dataUrl)
      : []),
  ];
  const topSrc = getUsableMediaSrc(ad.mediaUrl);
  if (topSrc && (ad.mediaType === 'VIDEO' || /\.(mp4|webm|mov)(\?|$)/i.test(topSrc))) {
    candidates.push(topSrc);
  }
  for (const raw of candidates) {
    const src = getUsableMediaSrc(raw);
    if (src && !brokenUrls?.[src]) {
      return src;
    }
  }
  return '';
}

function getCampaignBannerMedias(ad: BillboardAd, brokenUrls?: Record<string, true>): BannerMediaItem[] {
  const realPhotos = collectRawPhotoUrls(ad, brokenUrls);
  const videoSrc = getCampaignVideoSrc(ad, brokenUrls);
  const items: BannerMediaItem[] = [];

  if (videoSrc) {
    items.push({
      id: `${ad.id}-video`,
      type: 'VIDEO',
      dataUrl: videoSrc,
      ...(videoSrc.startsWith('http') || videoSrc.startsWith('/media/') ? { mediaUrl: videoSrc } : {}),
      durationSec: ad.videoDurationSec,
      posterUrl: realPhotos[0] || undefined,
    });
  }

  realPhotos.slice(0, 10).forEach((src, idx) => {
    items.push({
      id: `${ad.id}-photo-${idx}`,
      type: 'PHOTO',
      dataUrl: src,
      ...(src.startsWith('http') || src.startsWith('/media/') || src.startsWith('/icon') || src.startsWith('/assets/') ? { mediaUrl: src } : {}),
    });
  });

  if (items.length === 0) {
    items.push({
      id: `${ad.id}-default`,
      type: 'PHOTO',
      dataUrl: DEFAULT_NAYO_AD_IMAGE,
      mediaUrl: DEFAULT_NAYO_AD_IMAGE,
    });
  }

  return items;
}

export const BillboardPanel: React.FC<BillboardPanelProps> = ({
  ads,
  seamlessBottom = false,
  visitorZone,
  onAdViewed,
}) => {
  const { lang } = useLanguage();
  const [campaignIndex, setCampaignIndex] = useState(0);
  const [mediaIndex, setMediaIndex] = useState(0);
  const [brokenMediaUrls, setBrokenMediaUrls] = useState<Record<string, true>>({});
  const [viewerAd, setViewerAd] = useState<BillboardAd | null>(null);
  const [viewerMediaIdx, setViewerMediaIdx] = useState(0);
  const [sonAutorise, setSonAutorise] = useState(false);
  const [isPlayingAdAudio, setIsPlayingAdAudio] = useState(false);
  const [playingAudioUrl, setPlayingAudioUrl] = useState<string>('');
  const [standbyOpen, setStandbyOpen] = useState(() => isStandbyActive());
  const [isBannerInView, setIsBannerInView] = useState(true);
  const [localViewOffsets, setLocalViewOffsets] = useState<Record<string, number>>({});
  const sectionRef = useRef<HTMLElement | null>(null);
  const bannerVideoRef = useRef<HTMLVideoElement | null>(null);
  const adAudioRef = useRef<HTMLAudioElement | null>(null);
  const userMutedRef = useRef<boolean>(false);
  const viewedTodayRef = useRef<Set<string>>(new Set());

  const stopPanelAudio = useCallback(() => {
    if (adAudioRef.current) {
      try {
        adAudioRef.current.pause();
        adAudioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
      adAudioRef.current = null;
    }
    stopActiveAdAudio();
    setIsPlayingAdAudio(false);
    setPlayingAudioUrl('');
  }, []);

  const markMediaBroken = useCallback((url?: string) => {
    if (!url || url === DEFAULT_NAYO_AD_IMAGE) return;
    setBrokenMediaUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  }, []);

  const activeCampaigns = useMemo(() => {
    const nowMs = Date.now();
    const list = (Array.isArray(ads) ? ads : [])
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
      });
    return list.sort((a, b) => {
      const pinDiff = Number(Boolean(b.pinnedTop)) - Number(Boolean(a.pinnedTop));
      if (pinDiff !== 0) return pinDiff;
      const bTime = Date.parse(b.dateCreation || b.createdAt || b.startAt || '') || 0;
      const aTime = Date.parse(a.dateCreation || a.createdAt || a.startAt || '') || 0;
      return bTime - aTime;
    });
  }, [ads, visitorZone]);

  const totalMediaAcrossCampaigns = useMemo(() => {
    return activeCampaigns.reduce((sum, c) => sum + getCampaignBannerMedias(c, brokenMediaUrls).length, 0);
  }, [activeCampaigns, brokenMediaUrls]);

  const safeCampaignIdx = activeCampaigns.length > 0 ? campaignIndex % activeCampaigns.length : 0;
  const current = activeCampaigns.length > 0 ? activeCampaigns[safeCampaignIdx] : undefined;
  const currentMedias = useMemo(() => (current ? getCampaignBannerMedias(current, brokenMediaUrls) : []), [current, brokenMediaUrls]);
  const safeMediaIdx = currentMedias.length > 0 ? mediaIndex % currentMedias.length : 0;
  const activeMedia = currentMedias.length > 0 ? currentMedias[safeMediaIdx] : undefined;
  const activeMediaSrc = activeMedia ? (getUsableMediaSrc(activeMedia.mediaUrl) || getUsableMediaSrc(activeMedia.dataUrl)) : '';
  const currentVideoSrc = useMemo(() => getCampaignVideoSrc(current, brokenMediaUrls), [current, brokenMediaUrls]);
  const currentAudioSrc = useMemo(() => getUsableMediaSrc(current?.audioUrl), [current?.audioUrl]);

  const advanceNext = useCallback(() => {
    if (activeCampaigns.length === 0) return;
    if (currentMedias.length > 0 && safeMediaIdx + 1 < currentMedias.length) {
      setMediaIndex(safeMediaIdx + 1);
      return;
    }
    setCampaignIndex((prev) => (prev + 1) % activeCampaigns.length);
    setMediaIndex(0);
  }, [activeCampaigns.length, currentMedias.length, safeMediaIdx]);

  const advancePrev = useCallback(() => {
    if (activeCampaigns.length === 0) return;
    if (currentMedias.length > 0 && safeMediaIdx > 0) {
      setMediaIndex(safeMediaIdx - 1);
      return;
    }
    setCampaignIndex((prev) => (prev - 1 + activeCampaigns.length) % activeCampaigns.length);
    setMediaIndex(0);
  }, [activeCampaigns.length, currentMedias.length, safeMediaIdx]);

  const startAudioOnce = useCallback(
    (audioUrl: string) => {
      if (!audioUrl) return;
      stopPanelAudio();
      try {
        const audio = new Audio(audioUrl);
        audio.loop = false;
        audio.onended = () => {
          setIsPlayingAdAudio(false);
          setPlayingAudioUrl('');
          adAudioRef.current = null;
        };
        audio.onerror = () => {
          setIsPlayingAdAudio(false);
          setPlayingAudioUrl('');
          adAudioRef.current = null;
        };
        adAudioRef.current = audio;
        notifyAudioWillPlay(audio);
        setIsPlayingAdAudio(true);
        setPlayingAudioUrl(audioUrl);
        audio.play().catch(() => {
          setIsPlayingAdAudio(false);
          setPlayingAudioUrl('');
        });
      } catch {
        setIsPlayingAdAudio(false);
        setPlayingAudioUrl('');
      }
    },
    [stopPanelAudio]
  );

  const togglePlayAudio = useCallback(
    (audioUrl: string) => {
      if (!audioUrl) return;
      if (isPlayingAdAudio && playingAudioUrl === audioUrl && adAudioRef.current) {
        stopPanelAudio();
        return;
      }
      startAudioOnce(audioUrl);
    },
    [isPlayingAdAudio, playingAudioUrl, startAudioOnce, stopPanelAudio]
  );

  useEffect(() => {
    return subscribeStandbyActive((open) => {
      setStandbyOpen(open);
    });
  }, []);

  // Débloquer le son automatiquement dès que l'utilisateur clique/touche une fois sur la page
  useEffect(() => {
    if (typeof window === 'undefined' || sonAutorise) return;
    const unlockSound = () => {
      if (userMutedRef.current || isStandbyActive()) return;
      setSonAutorise(true);
      const vid = bannerVideoRef.current;
      if (vid && !viewerAd) {
        vid.muted = false;
        notifyVideoWillPlay(vid);
        vid.play().catch(() => {
          vid.muted = true;
        });
      }
    };
    window.addEventListener('click', unlockSound, { passive: true });
    window.addEventListener('touchstart', unlockSound, { passive: true });
    return () => {
      window.removeEventListener('click', unlockSound);
      window.removeEventListener('touchstart', unlockSound);
    };
  }, [sonAutorise, viewerAd]);

  // Lecture automatique de la vidéo de la pub active (uniquement celle affichée)
  useEffect(() => {
    const vid = bannerVideoRef.current;
    if (!vid) return;
    if (activeMedia?.type !== 'VIDEO' || !activeMediaSrc || Boolean(viewerAd) || standbyOpen) {
      if (!vid.paused) {
        try {
          vid.pause();
        } catch {
          // ignore
        }
      }
      clearActiveVideoIfMatches(vid);
      return;
    }
    vid.muted = !sonAutorise;
    notifyVideoWillPlay(vid);
    const playPromise = vid.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        vid.muted = true;
        vid.play().catch(() => {});
      });
    }
  }, [activeMedia?.id, activeMedia?.type, activeMediaSrc, sonAutorise, viewerAd, standbyOpen]);

  // Audio-only (voix/musique sans vidéo) : si sonAutorise, lance l'audio automatiquement pendant 10 sec
  useEffect(() => {
    stopPanelAudio();
    if (!current || currentVideoSrc || !currentAudioSrc || viewerAd || standbyOpen) {
      return;
    }
    if (sonAutorise) {
      startAudioOnce(currentAudioSrc);
    }
  }, [current?.id, currentVideoSrc, currentAudioSrc, sonAutorise, viewerAd, standbyOpen, startAudioOnce, stopPanelAudio]);

  // Rotation automatique des slides / campagnes :
  // - Photo : 10 secondes puis passe automatiquement à la pub suivante
  // - Vidéo : joue jusqu'à 2 minutes max (ou passe dès onEnded) sans clic
  useEffect(() => {
    if (!current || viewerAd || standbyOpen) return;
    const isAudioOnlyAuto = !currentVideoSrc && Boolean(currentAudioSrc) && sonAutorise;
    if (totalMediaAcrossCampaigns <= 1) {
      if (isAudioOnlyAuto) {
        const stopTimer = window.setTimeout(() => {
          stopPanelAudio();
        }, 10_000);
        return () => window.clearTimeout(stopTimer);
      }
      return;
    }
    const delayMs = activeMedia?.type === 'VIDEO' ? 120_000 : 10_000;
    const timer = window.setTimeout(() => {
      stopPanelAudio();
      advanceNext();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [
    current,
    activeMedia?.id,
    activeMedia?.type,
    currentVideoSrc,
    currentAudioSrc,
    sonAutorise,
    totalMediaAcrossCampaigns,
    advanceNext,
    viewerAd,
    standbyOpen,
    stopPanelAudio,
  ]);

  useEffect(() => {
    return () => {
      stopPanelAudio();
    };
  }, [stopPanelAudio]);

  // Détection de visibilité réelle à l'écran (Anti-triche > 2 secondes)
  useEffect(() => {
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsBannerInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setIsBannerInView(Boolean(entry && entry.isIntersecting && entry.intersectionRatio >= 0.45));
      },
      { threshold: [0, 0.45, 0.75] }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!current || !isBannerInView || standbyOpen) return;
    const adId = current.id;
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
  }, [current?.id, isBannerInView, standbyOpen, visitorZone?.pays, visitorZone?.province, visitorZone?.ville, onAdViewed]);

  const handleTrackAdAction = useCallback((adId: string, action: 'CLICK' | 'WHATSAPP' | 'CALL' | 'MESSAGE' | 'VIEW_PROFILE') => {
    api.trackAd(adId, action).catch(() => {});
    recordPubActionOnline(adId, action).catch(() => {});
  }, []);

  const showWhatsappBtn = hasAdWhatsapp(current);
  const href = resolveBillboardHref(current, lang);
  const clientLink = normalizeClientLink(current?.lien);
  const showDefaultPlaceholder = !current || !activeMedia || !activeMediaSrc;

  const isExternalAd = Boolean(current && (current.adType === 'externe' || current.type === 'externe'));
  const displayEntityName = current
    ? isExternalAd
      ? current.nomSociete || current.providerName
      : current.isFounderAd
        ? 'NAYOpro'
        : current.nomCompte || current.providerName
    : '';

  const openFullscreenViewer = (adToView: BillboardAd, startIdx = 0) => {
    stopPanelAudio();
    if (bannerVideoRef.current && !bannerVideoRef.current.paused) {
      try {
        bannerVideoRef.current.pause();
      } catch {
        // ignore
      }
    }
    setViewerMediaIdx(startIdx);
    setViewerAd(adToView);
  };

  return (
    <section
      id="panneau-publicitaire"
      ref={sectionRef}
      aria-label={tx(lang, 'Panneau Publicitaire', 'Panneau ya Publicité', 'Advertising Billboard', 'Bango la Matangazo')}
      className="w-full max-w-[1000px] mx-auto scroll-mt-24"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5 px-1">
        <span className="text-[11px] font-black tracking-widest uppercase text-[#071A3E] dark:text-amber-300 flex items-center gap-1.5">
          <Megaphone className="w-3.5 h-3.5 text-[#00C2A8]" />
          {tx(lang, 'Panneau Publicitaire', 'Panneau ya Publicité', 'Advertising Billboard', 'Bango la Matangazo')}
        </span>
        {!showDefaultPlaceholder && activeCampaigns.length > 0 && (
          <div className="flex flex-wrap items-center gap-2" aria-label={tx(lang, 'Campagnes actives', 'Ba campagnes ya sika', 'Active campaigns', 'Kampeni hai')}>
            {currentMedias.length > 1 && (
              <div className="flex items-center gap-1 bg-slate-200/80 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                {currentMedias.map((m, mIdx) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMediaIndex(mIdx)}
                    aria-label={`${tx(lang, 'Média', 'Elilingi', 'Media', 'Vyombo')} ${mIdx + 1}`}
                    className={`h-1.5 rounded-full transition-all ${
                      mIdx === safeMediaIdx
                        ? 'w-3.5 bg-[#00C2A8]'
                        : 'w-1.5 bg-slate-400 dark:bg-slate-600'
                    }`}
                  />
                ))}
                <span className="text-[10px] font-bold text-[#071A3E] dark:text-slate-200 ml-1">
                  {safeMediaIdx + 1}/{currentMedias.length}
                </span>
              </div>
            )}
            {activeCampaigns.length > 1 && (
              <div className="flex items-center gap-1">
                {activeCampaigns.map((ad, idx) => (
                  <button
                    key={ad.id}
                    type="button"
                    onClick={() => {
                      setCampaignIndex(idx);
                      setMediaIndex(0);
                    }}
                    aria-label={ad.title}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === safeCampaignIdx
                        ? 'w-4 bg-[#071A3E] dark:bg-[#FFC107]'
                        : 'w-1.5 bg-slate-300 dark:bg-slate-600'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Conteneur Panneau : vidéo en lecture auto (si videoUrl) avec bouton son, ou photo(s) */}
      <div
        className={`relative w-full max-w-[1000px] border-2 border-[#071A3E]/20 dark:border-slate-700 overflow-hidden shadow-md bg-[#071A3E] text-white ${
          seamlessBottom ? 'rounded-t-2xl border-b-0' : 'rounded-2xl'
        }`}
      >
        {showDefaultPlaceholder ? (
          <div className="w-full min-h-[160px] px-5 sm:px-8 py-6 bg-[#071A3E] flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-center sm:text-left space-y-1.5 min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-[#FFC107]">
                {tx(lang, 'Panneau Publicitaire NAYOpro', 'Panneau Publicitaire NAYOpro', 'NAYOpro Billboard', 'Bango la Matangazo NAYOpro')}
              </p>
              <p className="font-display font-black text-base sm:text-xl leading-snug text-white whitespace-normal break-words">
                {tx(
                  lang,
                  'Aucune publicité pour le moment',
                  'Publicité ezali te mpo na sikoyo',
                  'No advertisement at the moment',
                  'Hakuna tangazo kwa sasa'
                )}
              </p>
              <p className="text-xs sm:text-sm text-slate-300 font-medium whitespace-normal break-words">
                {tx(
                  lang,
                  'Vous voulez afficher votre entreprise ici ? Contactez-nous sur WhatsApp.',
                  'Olingi kolakisa mosala na yo awa ? Benga biso na WhatsApp.',
                  'Want to advertise your business here? Message us on WhatsApp.',
                  'Unataka kutangaza biashara yako hapa? Wasiliana nasi WhatsApp.'
                )}
              </p>
            </div>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs sm:text-sm font-black shadow-md transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>{tx(lang, 'Publier une pub', 'Tia publicité', 'Post an Ad', 'Weka Tangazo')}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />
            </a>
          </div>
        ) : (
          <div className="w-full flex flex-col">
            <div className="relative w-full h-[200px] sm:h-[240px] bg-[#071A3E] flex items-center justify-center px-9 py-2 overflow-hidden">
              {totalMediaAcrossCampaigns > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      advancePrev();
                    }}
                    aria-label={tx(lang, 'Précédent', 'Liboso', 'Previous', 'Iliyopita')}
                    className="absolute left-1.5 sm:left-2.5 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-black/50 hover:bg-black/80 text-white flex items-center justify-center border border-white/20 shadow transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      advanceNext();
                    }}
                    aria-label={tx(lang, 'Suivant', 'Oyo elandi', 'Next', 'Ifuatayo')}
                    className="absolute right-1.5 sm:right-2.5 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-black/50 hover:bg-black/80 text-white flex items-center justify-center border border-white/20 shadow transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}

              {activeMedia.type === 'VIDEO' ? (
                <div
                  onClick={() => openFullscreenViewer(current, safeMediaIdx)}
                  className="relative w-full h-full bg-black rounded-lg flex items-center justify-center cursor-pointer overflow-hidden"
                >
                  <video
                    ref={bannerVideoRef}
                    key={`${current.id}-${activeMedia.id}`}
                    src={activeMediaSrc}
                    poster={activeMedia.posterUrl}
                    autoPlay
                    muted={!sonAutorise}
                    loop={totalMediaAcrossCampaigns <= 1}
                    playsInline
                    preload="metadata"
                    onEnded={() => {
                      if (totalMediaAcrossCampaigns > 1) {
                        stopPanelAudio();
                        advanceNext();
                      }
                    }}
                    onPlay={(e) => notifyVideoWillPlay(e.currentTarget)}
                    onPause={(e) => clearActiveVideoIfMatches(e.currentTarget)}
                    onError={() => markMediaBroken(activeMediaSrc)}
                    className="max-h-full max-w-full w-auto h-auto mx-auto object-contain rounded-lg bg-black"
                  />
                  <button
                    type="button"
                    aria-label={sonAutorise ? 'Son activé' : 'Son coupé'}
                    onTouchStart={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const vid = bannerVideoRef.current;
                      if (sonAutorise) {
                        userMutedRef.current = true;
                        setSonAutorise(false);
                        if (vid) vid.muted = true;
                      } else {
                        userMutedRef.current = false;
                        setSonAutorise(true);
                        if (vid) {
                          vid.muted = false;
                          notifyVideoWillPlay(vid);
                          vid.play().catch(() => {});
                        }
                      }
                    }}
                    className="w-[34px] h-[34px] rounded-full bg-black/45 hover:bg-black/65 absolute bottom-2 right-2 z-10 text-[16px] leading-none flex items-center justify-center border-0 p-0 cursor-pointer"
                  >
                    {sonAutorise ? '🔊' : '🔇'}
                  </button>
                </div>
              ) : activeMediaSrc && activeMediaSrc !== DEFAULT_NAYO_AD_IMAGE ? (
                <button
                  type="button"
                  onClick={() => openFullscreenViewer(current, safeMediaIdx)}
                  className="w-full h-full flex items-center justify-center cursor-pointer"
                  aria-label={tx(lang, 'Voir la publicité en grand', 'Tala pub ya monene', 'View ad fullscreen', 'Tazama tangazo kwa ukubwa kamili')}
                >
                  <img
                    key={`${current.id}-${activeMedia.id}`}
                    src={activeMediaSrc}
                    alt={current.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => markMediaBroken(activeMediaSrc)}
                    className="max-h-full max-w-full w-auto h-auto mx-auto object-contain rounded-lg"
                  />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openFullscreenViewer(current, safeMediaIdx)}
                  className="w-full h-full rounded-lg bg-slate-700/80 border border-slate-500/50 flex flex-col items-center justify-center gap-1.5 text-slate-200 cursor-pointer px-4"
                >
                  <Megaphone className="w-6 h-6 text-slate-300" />
                  <span className="text-xs font-bold">
                    {tx(lang, 'Photo en attente', 'Photo ezali kozela', 'Photo pending', 'Picha inasubiri')}
                  </span>
                </button>
              )}
            </div>

            {/* Barre propre sous le média : titre complet sur 2 lignes + métadonnées sobres + boutons visibles */}
            <div className="w-full px-3.5 sm:px-5 py-3 bg-[#071A3E] border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-300">
                  <span className="text-[#FFC107] font-black uppercase">{displayEntityName}</span>
                  {current.priceLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#00C2A8] font-black">{current.priceLabel}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-slate-200">
                    👁️ {formatViewsCountFr(Math.max(current.vues_totales || 0, localViewOffsets[current.id] || 0))} vues
                  </span>
                </div>
                <p className="font-display font-black text-sm sm:text-base text-white line-clamp-2 whitespace-normal break-words leading-snug">
                  {current.title}
                </p>
              </div>
              <div className="shrink-0 flex flex-wrap items-center gap-2">
                {!currentVideoSrc && currentAudioSrc && (
                  <button
                    type="button"
                    onClick={() => togglePlayAudio(currentAudioSrc)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black shadow-sm transition-colors ${
                      isPlayingAdAudio && playingAudioUrl === currentAudioSrc
                        ? 'bg-red-500 hover:bg-red-600 text-white'
                        : 'bg-[#FFC107] hover:bg-amber-300 text-[#071A3E]'
                    }`}
                  >
                    {isPlayingAdAudio && playingAudioUrl === currentAudioSrc ? (
                      <>
                        <Square className="w-3.5 h-3.5 shrink-0 fill-current" />
                        <span>{tx(lang, 'Stop', 'Telema', 'Stop', 'Simama')}</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5 shrink-0" />
                        <span>🔊 {tx(lang, 'Écouter', 'Yoka', 'Listen', 'Sikiliza')}</span>
                      </>
                    )}
                  </button>
                )}

                {clientLink ? (
                  <a
                    href={clientLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleTrackAdAction(current.id, 'CLICK')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-black shadow-sm transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>{tx(lang, 'VOIR', 'TALA', 'VIEW', 'TAZAMA')}</span>
                    <ExternalLink className="w-3 h-3 shrink-0 opacity-80" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      handleTrackAdAction(current.id, 'CLICK');
                      openFullscreenViewer(current, safeMediaIdx);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-black shadow-sm transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>{tx(lang, 'VOIR', 'TALA', 'VIEW', 'TAZAMA')}</span>
                  </button>
                )}

                {showWhatsappBtn && (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleTrackAdAction(current.id, 'WHATSAPP')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black shadow-sm transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>WhatsApp</span>
                    <ExternalLink className="w-3 h-3 shrink-0 opacity-80" />
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal Aperçu Plein Écran [ VOIR ] */}
      {viewerAd && (() => {
        const viewerMedias = getCampaignBannerMedias(viewerAd, brokenMediaUrls);
        const safeIdx = viewerMedias.length > 0 ? viewerMediaIdx % viewerMedias.length : 0;
        const item = viewerMedias[safeIdx];
        const src = item ? (getUsableMediaSrc(item.mediaUrl) || getUsableMediaSrc(item.dataUrl)) : '';
        const viewerIsExternal = viewerAd.adType === 'externe' || viewerAd.type === 'externe';
        const viewerName = viewerIsExternal
          ? viewerAd.nomSociete || viewerAd.providerName
          : viewerAd.isFounderAd
            ? 'NAYOpro'
            : viewerAd.nomCompte || viewerAd.providerName;
        const viewerHasWhatsapp = hasAdWhatsapp(viewerAd);
        const viewerHref = resolveBillboardHref(viewerAd, lang);
        const viewerClientLink = normalizeClientLink(viewerAd.lien);
        const viewerAudioSrc = getUsableMediaSrc(viewerAd.audioUrl);
        return (
          <div
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
            onClick={() => {
              stopPanelAudio();
              setViewerAd(null);
            }}
          >
            <div
              className="bg-[#071A3E] text-white rounded-2xl max-w-4xl w-full max-h-[94vh] overflow-y-auto border border-white/20 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-white/15 flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#FFC107] text-[#071A3E] text-xs font-black uppercase">
                    {viewerName}
                  </span>
                  {viewerIsExternal && (
                    <span className="px-2 py-0.5 rounded-md bg-sky-500 text-white text-[10px] font-black uppercase">
                      Partenaire
                    </span>
                  )}
                  {viewerMedias.length > 1 && (
                    <span className="px-2 py-0.5 rounded-md bg-white/10 text-slate-200 text-[10px] font-bold">
                      {safeIdx + 1} / {viewerMedias.length}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-md bg-white/10 text-slate-200 text-[10px] font-bold tabular-nums">
                    👁️ {formatViewsCountFr(Math.max(viewerAd.vues_totales || 0, localViewOffsets[viewerAd.id] || 0))} vues
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopPanelAudio();
                    setViewerAd(null);
                  }}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                  aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="relative bg-black flex items-center justify-center p-3 sm:p-4 min-h-[260px]">
                {item && src ? (
                  item.type === 'VIDEO' ? (
                    <video
                      key={item.id}
                      src={src}
                      poster={item.posterUrl}
                      autoPlay
                      controls
                      playsInline
                      preload="metadata"
                      onPlay={(e) => notifyVideoWillPlay(e.currentTarget)}
                      onPause={(e) => clearActiveVideoIfMatches(e.currentTarget)}
                      onError={() => markMediaBroken(src)}
                      className="block max-w-full max-h-[68vh] w-auto h-auto mx-auto object-contain rounded-lg"
                    />
                  ) : (
                    <img
                      src={src}
                      alt={viewerAd.title}
                      onError={(e) => {
                        if (e.currentTarget.src !== DEFAULT_NAYO_AD_IMAGE) {
                          e.currentTarget.src = DEFAULT_NAYO_AD_IMAGE;
                        }
                      }}
                      className="block max-w-full max-h-[68vh] w-auto h-auto mx-auto object-contain rounded-lg"
                    />
                  )
                ) : (
                  <p className="p-6 text-slate-300 text-sm">{viewerAd.description || viewerAd.title}</p>
                )}
                {viewerMedias.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setViewerMediaIdx((safeIdx - 1 + viewerMedias.length) % viewerMedias.length)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/70 text-white flex items-center justify-center border border-white/25"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewerMediaIdx((safeIdx + 1) % viewerMedias.length)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/70 text-white flex items-center justify-center border border-white/25"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>
              <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-white/15">
                <div className="space-y-1 min-w-0">
                  <p className="font-display font-black text-base sm:text-xl text-white whitespace-normal break-words">
                    {viewerAd.title}
                  </p>
                  {viewerAd.description && (
                    <p className="text-xs sm:text-sm text-slate-200 whitespace-normal break-words">
                      {viewerAd.description}
                    </p>
                  )}
                </div>
                <div className="shrink-0 flex flex-wrap items-center gap-2">
                  {viewerAudioSrc && (
                    <button
                      type="button"
                      onClick={() => togglePlayAudio(viewerAudioSrc)}
                      className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-black shadow-md ${
                        isPlayingAdAudio && playingAudioUrl === viewerAudioSrc
                          ? 'bg-red-500 hover:bg-red-600 text-white'
                          : 'bg-[#FFC107] hover:bg-amber-300 text-[#071A3E]'
                      }`}
                    >
                      {isPlayingAdAudio && playingAudioUrl === viewerAudioSrc ? (
                        <>
                          <Square className="w-4 h-4 fill-current" />
                          <span>{tx(lang, 'Stop', 'Telema', 'Stop', 'Simama')}</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-4 h-4" />
                          <span>🔊 {tx(lang, 'Écouter', 'Yoka', 'Listen', 'Sikiliza')}</span>
                        </>
                      )}
                    </button>
                  )}
                  {viewerClientLink && (
                    <a
                      href={viewerClientLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-sm font-black shadow-md"
                    >
                      <ExternalLink className="w-4 h-4 shrink-0" />
                      <span>{tx(lang, 'Ouvrir le lien', 'Fungola nzela', 'Open link', 'Fungua kiungo')}</span>
                    </a>
                  )}
                  {viewerHasWhatsapp && (
                    <a
                      href={viewerHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-sm font-black shadow-md"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>WhatsApp</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
};
