import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Megaphone,
  MessageCircle,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { AdMediaItem, BillboardAd, VisitorGeoZone } from '../types.ts';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { api, getAuthToken } from '../lib/api.ts';
import { ADMIN_FOUNDER_EMAIL, ensureAdminFirebaseSession, firebaseAuth } from '../lib/firebase.ts';
import { deleteBillboardAdOnline, markAdIdLocallyDeleted, recordPubActionOnline } from '../lib/firestoreSync.ts';
import { formatViewsCountFr } from '../lib/geoZone.ts';
import { translateDynamicContent, useLanguage, tx } from '../lib/i18n.tsx';
import {
  isStandbyActive,
  normalizeClientLink,
  notifyAudioWillPlay,
  stopActiveAdAudio,
  subscribeStandbyActive,
} from '../lib/mediaUpload.ts';
import {
  computeNextSlideIndex,
  getMediaDisplayDurationMs,
  pauseVideoElementHard,
} from '../lib/billboardRules.ts';
import { buildCardWhatsappUrl, formatPubDate, formatWhatsappDisplay } from '../lib/cardFormat.ts';
import { getAdExactViews, hasViewedAdToday, tryRecordAdViewAfter3s } from '../lib/pubViews.ts';
import { NetflixVideoPlayer } from './NetflixVideoPlayer.tsx';

interface BillboardPanelProps {
  ads: BillboardAd[];
  hasMoreAds?: boolean;
  onLoadMoreAds?: () => void;
  seamlessBottom?: boolean;
  visitorZone?: VisitorGeoZone;
  onAdViewed?: (adId: string, vuesTotales: number) => void;
  isAdmin?: boolean;
  onDeleteAd?: (ad: BillboardAd) => void | Promise<void>;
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

function resolveBillboardHref(ad: BillboardAd | undefined, lang: 'fr' | 'ln' | 'en' | 'sw' | 'pt' | 'es'): string {
  if (!ad) {
    return `https://wa.me/${BRAND_INFO.phoneRaw}?text=${encodeURIComponent(
      tx(
        lang,
        'Bonjour NAYOPRO, je souhaite publier une campagne sur le Panneau Publicitaire.',
        'Mbote NAYOPRO, nalingi kobimisa campagne na Panneau Publicitaire.',
        'Hello NAYOPRO, I want to publish a campaign on the Billboard.',
        'Habari NAYOPRO, nataka kuchapisha kampeni kwenye Bango la Matangazo.',
        'Olá NAYOPRO, gostaria de publicar uma campanha no Painel Publicitário.',
        'Hola NAYOPRO, quiero publicar una campaña en el Panel Publicitario.'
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
        `Bonjour, je vous contacte suite à votre publicité « ${ad.title} » sur NAYOPRO.`,
        `Mbote, nabengi yo mpo na publicité « ${ad.title} » na NAYOPRO.`,
        `Hello, I am contacting you regarding your ad "${ad.title}" on NAYOPRO.`,
        `Habari, nawasiliana nawe kuhusu tangazo lako "${ad.title}" kwenye NAYOPRO.`,
        `Olá, contacto-o relativamente ao seu anúncio « ${ad.title} » no NAYOPRO.`,
        `Hola, te contacto por tu anuncio « ${ad.title} » en NAYOPRO.`
      )
    )}`;
  }
  return `https://wa.me/${BRAND_INFO.phoneRaw}?text=${encodeURIComponent(
    tx(
      lang,
      `Bonjour NAYOPRO, je souhaite plus d'informations sur la campagne « ${ad.title} ».`,
      `Mbote NAYOPRO, nalingi koyeba makambo mingi mpo na campagne « ${ad.title} ».`,
      `Hello NAYOPRO, I would like more details about the campaign "${ad.title}".`,
      `Habari NAYOPRO, nahitaji maelezo zaidi kuhusu kampeni "${ad.title}".`,
      `Olá NAYOPRO, gostaria de obter mais informações sobre a campanha « ${ad.title} ».`,
      `Hola NAYOPRO, quiero más información sobre la campaña « ${ad.title} ».`
    )
  )}`;
}

function isRealVideoSrc(url?: string): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^data:video\//i.test(trimmed)) return true;
  return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(trimmed);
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

function collectRawPhotoUrls(ad: BillboardAd, brokenUrls?: Record<string, true>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const pushSrc = (raw?: string) => {
    const src = getUsableMediaSrc(raw);
    if (!src || isRealVideoSrc(src) || brokenUrls?.[src]) return;
    const dedupKey = src.replace(/\?v=[^&]+$/i, '');
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    out.push(src);
  };

  if (Array.isArray(ad.imageUrls)) {
    ad.imageUrls.forEach((u) => pushSrc(u));
  }
  pushSrc(ad.imageUrl);
  pushSrc(ad.photoDataUrl);
  if (Array.isArray(ad.mediaItems)) {
    ad.mediaItems.forEach((m) => {
      if (m.type === 'PHOTO' || !isRealVideoSrc(m.mediaUrl || m.dataUrl)) {
        pushSrc(m.mediaUrl || m.dataUrl);
      }
    });
  }
  const topSrc = getUsableMediaSrc(ad.mediaUrl);
  if (topSrc && !isRealVideoSrc(topSrc)) {
    pushSrc(topSrc);
  }
  return out;
}

function getCampaignVideoSrc(ad: BillboardAd | undefined, brokenUrls?: Record<string, true>): string {
  if (!ad) return '';
  const candidates: (string | undefined)[] = [
    ad.videoUrl,
    ad.videoDataUrl,
    ...(Array.isArray(ad.mediaItems)
      ? ad.mediaItems.filter((m) => m.type === 'VIDEO' || isRealVideoSrc(m.mediaUrl || m.dataUrl)).map((m) => m.mediaUrl || m.dataUrl)
      : []),
  ];
  const topSrc = getUsableMediaSrc(ad.mediaUrl);
  if (topSrc && isRealVideoSrc(topSrc)) {
    candidates.push(topSrc);
  }
  for (const raw of candidates) {
    const src = getUsableMediaSrc(raw);
    if (src && isRealVideoSrc(src) && !brokenUrls?.[src]) {
      return src;
    }
  }
  return '';
}

function getCampaignBannerMedias(ad: BillboardAd, brokenUrls?: Record<string, true>): BannerMediaItem[] {
  const realPhotos = collectRawPhotoUrls(ad, brokenUrls);
  const videoSrc = getCampaignVideoSrc(ad, brokenUrls);
  const items: BannerMediaItem[] = [];

  const realPhotosNoIcon = realPhotos.filter(
    (src) => !/^\/icon(-[0-9]+)?\.(png|svg|jpe?g|webp)(\?.*)?$/i.test(src)
  );

  if (videoSrc) {
    items.push({
      id: `${ad.id}-video`,
      type: 'VIDEO',
      dataUrl: videoSrc,
      ...(videoSrc.startsWith('http') || videoSrc.startsWith('/media/') ? { mediaUrl: videoSrc } : {}),
      durationSec: ad.videoDurationSec,
      ...(realPhotosNoIcon[0] ? { posterUrl: realPhotosNoIcon[0] } : {}),
    });
  }

  const extraPhotos = realPhotosNoIcon;

  extraPhotos.slice(0, 10).forEach((src, idx) => {
    items.push({
      id: `${ad.id}-photo-${idx}`,
      type: 'PHOTO',
      dataUrl: src,
      ...(src.startsWith('http') || src.startsWith('/media/') || src.startsWith('/icon') || src.startsWith('/assets/') ? { mediaUrl: src } : {}),
    });
  });

  if (items.length === 0) {
    items.push({
      id: `${ad.id}-photo-fallback`,
      type: 'PHOTO',
      dataUrl: '/icon-192.png',
      mediaUrl: '/icon-192.png',
    });
  }

  return items;
}

export const BillboardPanel: React.FC<BillboardPanelProps> = ({
  ads,
  hasMoreAds = false,
  onLoadMoreAds,
  seamlessBottom = false,
  visitorZone,
  onAdViewed,
  isAdmin = false,
  onDeleteAd,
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
  const [panelControlsVisible, setPanelControlsVisible] = useState<boolean>(true);
  const [confirmDeleteAdId, setConfirmDeleteAdId] = useState<string | null>(null);
  const [deletingAdId, setDeletingAdId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<{ message: string; needsAuth: boolean } | null>(null);
  const [reconnectingAuth, setReconnectingAuth] = useState<boolean>(false);
  const [isPanelVideoPaused, setIsPanelVideoPaused] = useState<boolean>(false);
  const [isPanelVideoScrubbing, setIsPanelVideoScrubbing] = useState<boolean>(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const adAudioRef = useRef<HTMLAudioElement | null>(null);
  const panelVideoRef = useRef<HTMLVideoElement | null>(null);
  const rotationTimerRef = useRef<number | null>(null);
  const panelControlsTimerRef = useRef<number | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const clearRotationTimer = useCallback(() => {
    if (rotationTimerRef.current !== null) {
      window.clearTimeout(rotationTimerRef.current);
      rotationTimerRef.current = null;
    }
  }, []);

  const revealPanelControlsFor3s = useCallback(() => {
    setPanelControlsVisible(true);
    if (panelControlsTimerRef.current !== null) {
      window.clearTimeout(panelControlsTimerRef.current);
    }
    panelControlsTimerRef.current = window.setTimeout(() => {
      setPanelControlsVisible(false);
    }, 3000);
  }, []);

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
    if (!url) return;
    setBrokenMediaUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  }, []);

  const activeCampaigns = useMemo(() => {
    const list = (Array.isArray(ads) ? ads : [])
      .filter((ad) => {
        if (!ad) return false;
        const st = String(ad.status || '').trim().toUpperCase();
        const rawStatut = String(ad.statut || '').trim().toUpperCase();
        if (
          rawStatut === 'INACTIF' ||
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
      });
    return list.sort((a, b) => {
      const pinDiff = Number(Boolean(b.pinnedTop)) - Number(Boolean(a.pinnedTop));
      if (pinDiff !== 0) return pinDiff;
      const bTime = Date.parse(b.dateCreation || b.createdAt || b.startAt || '') || 0;
      const aTime = Date.parse(a.dateCreation || a.createdAt || a.startAt || '') || 0;
      return bTime - aTime;
    });
  }, [ads]);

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
  const isFirstMediaInPanel = safeCampaignIdx === 0 && safeMediaIdx === 0;

  const advanceNext = useCallback(() => {
    clearRotationTimer();
    pauseVideoElementHard(panelVideoRef.current);
    if (activeCampaigns.length === 0) return;
    if (currentMedias.length > 0 && safeMediaIdx + 1 < currentMedias.length) {
      setMediaIndex(safeMediaIdx + 1);
      return;
    }
    if (activeCampaigns.length <= 1) return;
    setCampaignIndex((prev) => computeNextSlideIndex(prev, activeCampaigns.length));
    setMediaIndex(0);
  }, [activeCampaigns.length, clearRotationTimer, currentMedias.length, safeMediaIdx]);

  const advancePrev = useCallback(() => {
    if (activeCampaigns.length === 0) return;
    if (safeMediaIdx > 0) {
      setMediaIndex(safeMediaIdx - 1);
      return;
    }
    if (safeCampaignIdx === 0) {
      setCampaignIndex(0);
      setMediaIndex(0);
      return;
    }
    const prevCampaignIdx = safeCampaignIdx - 1;
    const prevMedias = getCampaignBannerMedias(activeCampaigns[prevCampaignIdx], brokenMediaUrls);
    setCampaignIndex(prevCampaignIdx);
    setMediaIndex(Math.max(0, prevMedias.length - 1));
  }, [activeCampaigns, brokenMediaUrls, safeCampaignIdx, safeMediaIdx]);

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

  // Affiche les boutons de navigation 3 secondes au chargement / changement de pub puis masque tout automatiquement
  useEffect(() => {
    revealPanelControlsFor3s();
    return () => {
      if (panelControlsTimerRef.current !== null) {
        window.clearTimeout(panelControlsTimerRef.current);
      }
    };
  }, [current?.id, activeMedia?.id, revealPanelControlsFor3s]);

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

  // Règle unique du patron :
  // - Photo : 5 secondes pile puis saut net à la suivante
  // - Vidéo : 10 secondes pile puis pause nette + clearTimeout + saut à (index + 1) % total
  // - Un seul timer actif à la fois (toujours clearTimeout avant d'en créer un nouveau)
  const currentId = current?.id || '';
  const activeMediaId = activeMedia?.id || '';
  const activeMediaIsVideo = activeMedia?.type === 'VIDEO';
  const isAudioOnlyAuto = !currentVideoSrc && Boolean(currentAudioSrc) && sonAutorise;

  useEffect(() => {
    clearRotationTimer();
    if (!currentId || viewerAd || standbyOpen) return;

    if (totalMediaAcrossCampaigns <= 1) {
      if (isAudioOnlyAuto) {
        rotationTimerRef.current = window.setTimeout(() => {
          clearRotationTimer();
          stopPanelAudio();
        }, getMediaDisplayDurationMs(true));
      }
      return () => clearRotationTimer();
    }

    const rotationDelay = getMediaDisplayDurationMs(activeMediaIsVideo);
    rotationTimerRef.current = window.setTimeout(() => {
      clearRotationTimer();
      pauseVideoElementHard(panelVideoRef.current);
      stopPanelAudio();
      advanceNext();
    }, rotationDelay);

    return () => clearRotationTimer();
  }, [
    currentId,
    activeMediaId,
    activeMediaIsVideo,
    isAudioOnlyAuto,
    totalMediaAcrossCampaigns,
    viewerAd,
    standbyOpen,
    safeCampaignIdx,
    safeMediaIdx,
    clearRotationTimer,
    stopPanelAudio,
    advanceNext,
  ]);

  useEffect(() => {
    return () => {
      clearRotationTimer();
      pauseVideoElementHard(panelVideoRef.current);
      stopPanelAudio();
    };
  }, [clearRotationTimer, stopPanelAudio]);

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
    const activeTargetAd = viewerAd || current;
    if (!activeTargetAd || standbyOpen || (!viewerAd && !isBannerInView)) return;
    const adId = activeTargetAd.id;
    const baseViews = getAdExactViews(activeTargetAd);

    const timer = window.setTimeout(() => {
      void tryRecordAdViewAfter3s(adId, activeTargetAd).then((res) => {
        if (res.recorded) {
          onAdViewed?.(adId, typeof res.nextViews === 'number' ? res.nextViews : baseViews + 1);
        }
      });
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [viewerAd?.id, current?.id, isBannerInView, standbyOpen, onAdViewed]);

  const handleTrackAdAction = useCallback((adId: string, action: 'CLICK' | 'WHATSAPP' | 'CALL' | 'MESSAGE' | 'VIEW_PROFILE') => {
    api.trackAd(adId, action, current || viewerAd || undefined).catch(() => {});
    recordPubActionOnline(adId, action).catch(() => {});
  }, [current, viewerAd]);

  const showWhatsappBtn = hasAdWhatsapp(current);
  const href = resolveBillboardHref(current, lang);
  const clientLink = normalizeClientLink(current?.lien);
  const showDefaultPlaceholder = !current || !activeMedia || !activeMediaSrc;

  const isExternalAd = Boolean(current && (current.adType === 'externe' || current.type === 'externe'));
  const displayEntityName = current
    ? isExternalAd
      ? current.nomSociete || current.providerName
      : current.isFounderAd
        ? 'NAYOPRO'
        : current.nomCompte || current.providerName
    : '';

  const openFullscreenViewer = (adToView: BillboardAd, startIdx = 0) => {
    stopPanelAudio();
    setViewerMediaIdx(startIdx);
    setViewerAd(adToView);
  };

  const handleAdminDeleteAd = useCallback(
    async (ad: BillboardAd) => {
      if (!isAdmin || deletingAdId) return;
      if (confirmDeleteAdId !== ad.id) {
        setConfirmDeleteAdId(ad.id);
        window.setTimeout(() => {
          setConfirmDeleteAdId((prev) => (prev === ad.id ? null : prev));
        }, 4000);
        return;
      }
      setConfirmDeleteAdId(null);
      setDeleteError(null);
      setDeletingAdId(ad.id);
      try {
        if (onDeleteAd) {
          await onDeleteAd(ad);
        } else if (getAuthToken()) {
          await api.adminDeleteAd(ad.id).catch(() => null);
          markAdIdLocallyDeleted(ad.id);
          await deleteBillboardAdOnline(ad.id).catch(() => null);
        } else {
          await deleteBillboardAdOnline(ad.id);
        }
        if (viewerAd?.id === ad.id) {
          setViewerAd(null);
        }
      } catch (err) {
        const rawMessage = err instanceof Error ? err.message : String(err);
        const isTech = /^\s*\{/.test(rawMessage) || /insufficient permissions|permission-denied|auth\//i.test(rawMessage);
        const cleanMessage = isTech
          ? isAdmin
            ? 'Session Firebase à rafraîchir ou connexion instable. Reconnectez-vous en Boss si besoin.'
            : "Action impossible, vérifiez votre connexion ou contactez l'Admin."
          : rawMessage.replace(/^\[[^\]]+\]\s*/, '').trim() || 'Suppression impossible.';
        setDeleteError({
          message: cleanMessage,
          needsAuth: !getAuthToken() && !firebaseAuth.currentUser,
        });
      } finally {
        setDeletingAdId(null);
      }
    },
    [isAdmin, deletingAdId, confirmDeleteAdId, onDeleteAd, viewerAd?.id]
  );

  const handleReconnectGoogle = useCallback(async () => {
    if (reconnectingAuth) return;
    setReconnectingAuth(true);
    try {
      await ensureAdminFirebaseSession({ interactive: true });
      setDeleteError(null);
    } catch {
      setDeleteError({
        message: 'Connexion annulée, réessayez.',
        needsAuth: !getAuthToken() && !firebaseAuth.currentUser,
      });
    } finally {
      setReconnectingAuth(false);
    }
  }, [reconnectingAuth]);

  const handleStageTouchStart = useCallback(
    (e: React.TouchEvent) => {
      revealPanelControlsFor3s();
      const touch = e.touches[0];
      if (touch) {
        swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
      }
    },
    [revealPanelControlsFor3s]
  );

  const handleStageTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      const start = swipeStartRef.current;
      swipeStartRef.current = null;
      if (!start || totalMediaAcrossCampaigns <= 1) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        stopPanelAudio();
        if (dx < 0) {
          advanceNext();
        } else {
          advancePrev();
        }
        revealPanelControlsFor3s();
      }
    },
    [advanceNext, advancePrev, revealPanelControlsFor3s, stopPanelAudio, totalMediaAcrossCampaigns]
  );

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
                {tx(lang, 'Panneau Publicitaire NAYOPRO', 'Panneau Publicitaire NAYOPRO', 'NAYOPRO Billboard', 'Bango la Matangazo NAYOPRO')}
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
              className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] sm:min-h-0 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs sm:text-sm font-black shadow-md transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>{tx(lang, 'Publier une pub', 'Tia publicité', 'Post an Ad', 'Weka Tangazo')}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />
            </a>
          </div>
        ) : (
          <div className="w-full flex flex-col">
            <div
              onClick={revealPanelControlsFor3s}
              onTouchStart={handleStageTouchStart}
              onTouchEnd={handleStageTouchEnd}
              className="relative w-full h-[210px] sm:h-[260px] bg-black flex items-center justify-center overflow-hidden touch-pan-y"
            >
              {totalMediaAcrossCampaigns > 1 && activeMedia?.type !== 'VIDEO' && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      stopPanelAudio();
                      advancePrev();
                      revealPanelControlsFor3s();
                    }}
                    aria-label={tx(lang, 'Précédent', 'Liboso', 'Previous', 'Iliyopita')}
                    className={`absolute left-2 top-1/2 -translate-y-1/2 z-30 w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center border border-white/25 shadow transition-opacity duration-200 ${
                      panelControlsVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                    }`}
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      stopPanelAudio();
                      advanceNext();
                      revealPanelControlsFor3s();
                    }}
                    aria-label={tx(lang, 'Suivant', 'Oyo elandi', 'Next', 'Ifuatayo')}
                    className={`absolute right-2 top-1/2 -translate-y-1/2 z-30 w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center border border-white/25 shadow transition-opacity duration-200 ${
                      panelControlsVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                    }`}
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              {activeMedia?.type === 'VIDEO' && activeMediaSrc ? (
                <NetflixVideoPlayer
                  src={activeMediaSrc}
                  poster={activeMedia.posterUrl}
                  muted={!sonAutorise}
                  onToggleMute={() => setSonAutorise((prev) => !prev)}
                  canSwitchMedia={totalMediaAcrossCampaigns > 1}
                  isFirstMedia={isFirstMediaInPanel}
                  loopVideo={totalMediaAcrossCampaigns <= 1}
                  onPlayingChange={(playing) => setIsPanelVideoPaused(!playing)}
                  onScrubbingChange={(seeking) => setIsPanelVideoScrubbing(seeking)}
                  onPrev={() => {
                    stopPanelAudio();
                    advancePrev();
                  }}
                  onNext={() => {
                    stopPanelAudio();
                    advanceNext();
                  }}
                  onEnded={() => {
                    if (totalMediaAcrossCampaigns > 1) {
                      stopPanelAudio();
                      advanceNext();
                    }
                  }}
                  onError={() => markMediaBroken(activeMediaSrc)}
                  onOpenFullscreenFallback={() => openFullscreenViewer(current, safeMediaIdx)}
                  onControlsVisibilityChange={(vis) => {
                    if (vis) {
                      revealPanelControlsFor3s();
                    } else {
                      setPanelControlsVisible(false);
                    }
                  }}
                  pausedByHost={Boolean(viewerAd) || standbyOpen}
                  externalVideoRef={panelVideoRef}
                  initialShowControls={true}
                  className="relative w-full h-full bg-black flex items-center justify-center overflow-hidden select-none"
                  videoClassName="w-full h-full max-h-full object-contain bg-black"
                />
              ) : activeMediaSrc && !brokenMediaUrls[activeMediaSrc] ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openFullscreenViewer(current, safeMediaIdx);
                  }}
                  className="w-full h-full flex items-center justify-center cursor-pointer bg-[#071A3E]"
                  aria-label={tx(lang, 'Voir la publicité en grand', 'Tala pub ya monene', 'View ad fullscreen', 'Tazama tangazo kwa ukubwa kamili')}
                >
                  <img
                    key={`${current.id}-${activeMedia?.id || 'media'}`}
                    src={activeMediaSrc}
                    alt={current.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => {
                      if (activeMediaSrc) markMediaBroken(activeMediaSrc);
                    }}
                    className="max-h-full max-w-full w-auto h-auto mx-auto object-contain"
                  />
                </button>
              ) : (
                <div className="w-full h-full bg-[#071A3E]" aria-hidden="true" />
              )}
            </div>

            {/* Barre propre sous le média : titre, description, vendeur, date, WhatsApp, vues + VOIR / Contacter / Admin Supprimer */}
            <div className="w-full px-3.5 sm:px-5 py-3 bg-[#071A3E] border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-300">
                  <span className="text-[#FFC107] font-black uppercase">{displayEntityName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatPubDate(current.dateCreation || current.createdAt || current.datePublication)}</span>
                  {current.priceLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#00C2A8] font-black">{translateDynamicContent(current.priceLabel, lang)}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-emerald-300">
                    WhatsApp : {formatWhatsappDisplay(getRawAdContact(current))}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-slate-200">
                    👁️ {formatViewsCountFr(getAdExactViews(current))} {tx(lang, 'vues', 'botali', 'views', 'mitazamo')}
                  </span>
                </div>
                <p className="font-display font-black text-sm sm:text-base text-white line-clamp-2 whitespace-normal break-words leading-snug">
                  {translateDynamicContent(current.title, lang)}
                </p>
                {current.description && (
                  <p className="text-xs text-slate-300 line-clamp-2 whitespace-normal break-words">
                    {translateDynamicContent(current.description, lang)}
                  </p>
                )}
              </div>
              <div className="shrink-0 flex flex-wrap items-center gap-2">
                {!currentVideoSrc && currentAudioSrc && (
                  <button
                    type="button"
                    onClick={() => togglePlayAudio(currentAudioSrc)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-black shadow-sm transition-colors ${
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-0 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-black shadow-sm transition-colors"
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-0 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-black shadow-sm transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span>{tx(lang, 'VOIR', 'TALA', 'VIEW', 'TAZAMA')}</span>
                  </button>
                )}

                <a
                  href={
                    showWhatsappBtn
                      ? href
                      : buildCardWhatsappUrl(
                          getRawAdContact(current),
                          `Bonjour ${displayEntityName || 'NAYOPRO'}, je vous contacte suite à votre publicité « ${current.title} » sur NAYOPRO.`
                        )
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleTrackAdAction(current.id, 'WHATSAPP')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black shadow-sm transition-colors min-h-[44px] sm:min-h-[38px]"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{tx(lang, 'Contacter', 'Benga', 'Contact', 'Wasiliana')}</span>
                  <ExternalLink className="w-3 h-3 shrink-0 opacity-80" />
                </a>

                {isAdmin && (
                  <button
                    type="button"
                    disabled={deletingAdId === current.id}
                    onClick={() => void handleAdminDeleteAd(current)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black shadow-sm transition-colors min-h-[44px] sm:min-h-[38px] ${
                      confirmDeleteAdId === current.id
                        ? 'bg-red-700 hover:bg-red-800 text-white ring-2 ring-white'
                        : 'bg-red-600/90 hover:bg-red-600 text-white'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {deletingAdId === current.id
                        ? tx(lang, 'Suppression...', 'Ezali kolongola...', 'Deleting...', 'Inafuta...')
                        : confirmDeleteAdId === current.id
                          ? tx(lang, 'Confirmer ?', 'Ondima ?', 'Confirm?', 'Thibitisha?')
                          : tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                    </span>
                  </button>
                )}
              </div>
            </div>
            {deleteError && (
              <div
                role="alert"
                className="w-full px-4 py-3 bg-red-900/95 border-t border-red-400 text-white text-xs font-bold flex flex-wrap items-center justify-between gap-2"
              >
                <span className="break-words">{deleteError.message}</span>
                <div className="flex items-center gap-2">
                  {deleteError.needsAuth && (
                    <button
                      type="button"
                      disabled={reconnectingAuth}
                      onClick={() => void handleReconnectGoogle()}
                      className="px-3 py-1.5 rounded-lg bg-[#FFC107] text-[#071A3E] font-black text-[11px]"
                    >
                      {reconnectingAuth
                        ? tx(lang, 'Connexion...', 'Ezali kokota...', 'Signing in...', 'Inaingia...')
                        : tx(lang, 'Se reconnecter Google', 'Kota lisusu Google', 'Reconnect Google', 'Ingia tena Google')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteError(null)}
                    className="p-1 rounded bg-white/15 hover:bg-white/25"
                    aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
            {hasMoreAds && onLoadMoreAds && (
              <div className="w-full px-4 py-2 bg-[#05122B] border-t border-white/10 flex justify-center">
                <button
                  type="button"
                  onClick={onLoadMoreAds}
                  className="text-xs font-extrabold text-[#FFC107] hover:text-amber-300 underline"
                >
                  {tx(lang, 'Charger 20 publicités suivantes', 'Tala ba pubs 20 mosusu', 'Load 20 more ads', 'Pakia matangazo 20 zaidi')}
                </button>
              </div>
            )}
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
            ? 'NAYOPRO'
            : viewerAd.nomCompte || viewerAd.providerName;
        const viewerHasWhatsapp = hasAdWhatsapp(viewerAd);
        const viewerHref = resolveBillboardHref(viewerAd, lang);
        const viewerClientLink = normalizeClientLink(viewerAd.lien);
        const viewerAudioSrc = getUsableMediaSrc(viewerAd.audioUrl);
        return (
          <div
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 pt-safe pb-safe overscroll-contain"
            onClick={() => {
              stopPanelAudio();
              setViewerAd(null);
            }}
          >
            <div
              className="bg-[#071A3E] text-white rounded-2xl max-w-4xl w-full max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[94vh] overflow-y-auto overscroll-contain border border-white/20 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-white/15 flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#FFC107] text-[#071A3E] text-xs font-black uppercase">
                    {viewerName}
                  </span>
                  {viewerIsExternal && (
                    <span className="px-2 py-0.5 rounded-md bg-sky-500 text-white text-[10px] font-black uppercase">
                      {tx(lang, 'Partenaire', 'Moninga', 'Partner', 'Mshirika')}
                    </span>
                  )}
                  {viewerMedias.length > 1 && (
                    <span className="px-2 py-0.5 rounded-md bg-white/10 text-slate-200 text-[10px] font-bold">
                      {safeIdx + 1} / {viewerMedias.length}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-md bg-white/10 text-slate-200 text-[10px] font-bold tabular-nums">
                    👁️ {formatViewsCountFr(getAdExactViews(viewerAd))} {tx(lang, 'vues', 'botali', 'views', 'mitazamo')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopPanelAudio();
                    setViewerAd(null);
                  }}
                  className="p-1.5 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white"
                  aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="relative bg-black flex items-center justify-center min-h-[280px] h-[52vh] sm:h-[60vh]">
                {item && src ? (
                  item.type === 'VIDEO' ? (
                    <NetflixVideoPlayer
                      src={src}
                      poster={item.posterUrl}
                      muted={!sonAutorise}
                      onToggleMute={() => setSonAutorise((prev) => !prev)}
                      canSwitchMedia={viewerMedias.length > 1}
                      isFirstMedia={safeIdx === 0}
                      loopVideo={true}
                      onPrev={() => setViewerMediaIdx((prev) => Math.max(0, prev - 1))}
                      onNext={() => setViewerMediaIdx((safeIdx + 1) % viewerMedias.length)}
                      onError={() => markMediaBroken(src)}
                      initialShowControls={true}
                      className="relative w-full h-full bg-black flex items-center justify-center overflow-hidden select-none"
                      videoClassName="w-full h-full max-h-full object-contain bg-black"
                    />
                  ) : (
                    <img
                      src={src}
                      alt={viewerAd.title}
                      onError={() => {
                        markMediaBroken(src);
                      }}
                      className="block max-w-full max-h-full w-auto h-auto mx-auto object-contain rounded-lg p-3"
                    />
                  )
                ) : (
                  <p className="p-6 text-slate-300 text-sm">{viewerAd.description || viewerAd.title}</p>
                )}
                {viewerMedias.length > 1 && item?.type !== 'VIDEO' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setViewerMediaIdx((safeIdx - 1 + viewerMedias.length) % viewerMedias.length)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-10 sm:h-10 rounded-full bg-black/70 text-white flex items-center justify-center border border-white/25"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewerMediaIdx((safeIdx + 1) % viewerMedias.length)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-10 sm:h-10 rounded-full bg-black/70 text-white flex items-center justify-center border border-white/25"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>
              <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-white/15">
                <div className="space-y-1 min-w-0">
                  <p className="font-display font-black text-base sm:text-xl text-white whitespace-normal break-words">
                    {translateDynamicContent(viewerAd.title, lang)}
                  </p>
                  {viewerAd.description && (
                    <p className="text-xs sm:text-sm text-slate-200 whitespace-normal break-words">
                      {translateDynamicContent(viewerAd.description, lang)}
                    </p>
                  )}
                </div>
                <div className="shrink-0 flex flex-wrap items-center gap-2">
                  {viewerAudioSrc && (
                    <button
                      type="button"
                      onClick={() => togglePlayAudio(viewerAudioSrc)}
                      className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] sm:min-h-0 rounded-xl text-sm font-black shadow-md ${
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
                      onClick={() => handleTrackAdAction(viewerAd.id, 'CLICK')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] sm:min-h-0 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-sm font-black shadow-md"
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
                      onClick={() => handleTrackAdAction(viewerAd.id, 'WHATSAPP')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] sm:min-h-0 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-sm font-black shadow-md"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>WhatsApp</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    </a>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={deletingAdId === viewerAd.id}
                      onClick={() => void handleAdminDeleteAd(viewerAd)}
                      className={`inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] sm:min-h-0 rounded-xl text-sm font-black shadow-md transition-colors ${
                        confirmDeleteAdId === viewerAd.id
                          ? 'bg-red-700 hover:bg-red-800 text-white ring-2 ring-white'
                          : 'bg-red-600 hover:bg-red-700 text-white'
                      }`}
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>
                        {deletingAdId === viewerAd.id
                          ? tx(lang, 'Suppression...', 'Ezali kolongola...', 'Deleting...', 'Inafuta...')
                          : confirmDeleteAdId === viewerAd.id
                            ? tx(lang, 'Confirmer ?', 'Ondima ?', 'Confirm?', 'Thibitisha?')
                            : tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                      </span>
                    </button>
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
