import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Briefcase,
  Building2,
  ChevronLeft,
  ChevronRight,
  Flag,
  Heart,
  MapPin,
  Megaphone,
  MessageCircle,
  Pause,
  Phone,
  Pin,
  Play,
  Send,
  ShieldCheck,
  ShoppingBag,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api, getContactGoUrl } from '../lib/api.ts';
import { MultiPrice, useCurrency } from '../lib/currency.tsx';
import { tx, useLanguage } from '../lib/i18n.tsx';
import type {
  AdMediaItem,
  AdPosition,
  BillboardAd,
  ExpertProfile,
  JobOffer,
  MaterialItem,
  SiteSettings,
  UserAccount,
} from '../types.ts';
import { ExpertAvatar, MaterialVisual } from './BrandVisuals.tsx';
import { NetflixVideoPlayer } from './NetflixVideoPlayer.tsx';
import { clearActiveVideoIfMatches } from '../lib/mediaUpload.ts';

interface PremiumBillboardProps {
  materials: MaterialItem[];
  experts: ExpertProfile[];
  companies: ExpertProfile[];
  jobs: JobOffer[];
  billboardAds: BillboardAd[];
  positionFilter?: AdPosition;
  currentUser?: UserAccount | null;
  siteSettings?: SiteSettings;
  onOpenAuth?: (mode: 'client' | 'login') => void;
  onAdUpdated?: (ad: BillboardAd) => void;
  onNavigateBlock: (block: 'market' | 'experts' | 'companies' | 'jobs') => void;
  onSelectExpert: (expert: ExpertProfile) => void;
  onOrderMaterial: (material: MaterialItem) => void;
}

type SlideItem =
  | { kind: 'market-top' }
  | { kind: 'experts-top3' }
  | { kind: 'companies-jobs' }
  | { kind: 'daily-free-expert'; expert: ExpertProfile }
  | { kind: 'paid-ad'; ad: BillboardAd };

function getAdMediaList(ad: BillboardAd): AdMediaItem[] {
  if (ad.mediaItems && ad.mediaItems.length > 0) {
    return ad.mediaItems;
  }
  const items: AdMediaItem[] = [];
  if (ad.photoDataUrl) {
    items.push({ id: `${ad.id}-p0`, type: 'PHOTO', dataUrl: ad.photoDataUrl });
  }
  if (ad.videoDataUrl) {
    items.push({ id: `${ad.id}-v0`, type: 'VIDEO', dataUrl: ad.videoDataUrl, durationSec: ad.videoDurationSec });
  }
  return items;
}

export const PremiumBillboard: React.FC<PremiumBillboardProps> = ({
  materials,
  experts,
  companies,
  jobs,
  billboardAds,
  positionFilter = 'HAUT',
  currentUser = null,
  siteSettings,
  onOpenAuth,
  onAdUpdated,
  onNavigateBlock,
  onSelectExpert,
  onOrderMaterial,
}) => {
  const { t, lang, lightMode, weakConnection } = useLanguage();
  const [activeIndex, setActiveIndex] = useState(0);
  const [mediaIndex, setMediaIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [videoMuted, setVideoMuted] = useState(true);
  const [videoPaused, setVideoPaused] = useState(false);
  const [forceVideoPlayIds, setForceVideoPlayIds] = useState<Record<string, boolean>>({});
  const [highQualityIds, setHighQualityIds] = useState<Record<string, boolean>>({});
  const [openCommentsAdId, setOpenCommentsAdId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  const [reportingAdId, setReportingAdId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [showAllAdsModal, setShowAllAdsModal] = useState(false);

  const sectionRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isInView, setIsInView] = useState(true);
  const touchStartX = useRef<number | null>(null);
  const { formatTriple } = useCurrency();

  const allActiveAds = useMemo(() => {
    const active = billboardAds.filter((ad) => {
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
      return st === 'ACTIVE' || st === 'ACTIF' || rawStatut === 'ACTIVE' || rawStatut === 'ACTIF' || !ad.status;
    });
    return [...active].sort((a, b) => {
      if (a.pinnedTop && !b.pinnedTop) return -1;
      if (!a.pinnedTop && b.pinnedTop) return 1;
      const aFounder = Boolean(a.isFounderAd || (a.transactionRef && a.transactionRef.startsWith('FOUNDER')));
      const bFounder = Boolean(b.isFounderAd || (b.transactionRef && b.transactionRef.startsWith('FOUNDER')));
      if (aFounder && !bFounder) return -1;
      if (!aFounder && bFounder) return 1;
      return 0;
    });
  }, [billboardAds]);

  const positionAds = useMemo(() => {
    const filtered = allActiveAds.filter((ad) => !ad.position || ad.position === positionFilter || positionFilter === 'HAUT');
    return positionFilter === 'HAUT' ? filtered.slice(0, 3) : filtered;
  }, [allActiveAds, positionFilter]);

  const topMaterials = useMemo(() => {
    const pick = (key: string) => materials.find((m) => m.visualKey === key);
    const chosen = [pick('sable'), pick('ciment'), pick('bois')].filter(Boolean) as MaterialItem[];
    return chosen.length > 0 ? chosen : materials.slice(0, 3);
  }, [materials]);

  const top3Experts = useMemo(() => {
    return [...experts].sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount).slice(0, 3);
  }, [experts]);

  const bestDailyExpert = useMemo(() => {
    if (experts.length === 0) return null;
    const fiveStar = experts.filter((e) => e.rating >= 4.9);
    const pool = fiveStar.length > 0 ? fiveStar : experts;
    return [...pool].sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount)[0] || null;
  }, [experts]);

  const topCompaniesByJobs = useMemo(() => {
    return [...companies]
      .map((company) => ({
        company,
        offerCount: jobs.filter((j) => j.companyId === company.id).length,
      }))
      .sort((a, b) => b.offerCount - a.offerCount)
      .slice(0, 2);
  }, [companies, jobs]);

  const slides: SlideItem[] = useMemo(() => {
    const list: SlideItem[] = positionAds.map((ad) => ({ kind: 'paid-ad', ad }));
    if (positionFilter === 'HAUT' && list.length === 0) {
      if (topCompaniesByJobs.length > 0) list.push({ kind: 'companies-jobs' });
      if (topMaterials.length > 0) list.push({ kind: 'market-top' });
      if (top3Experts.length > 0) list.push({ kind: 'experts-top3' });
      if (bestDailyExpert) list.push({ kind: 'daily-free-expert', expert: bestDailyExpert });
    }
    return list;
  }, [
    positionAds,
    positionFilter,
    topCompaniesByJobs.length,
    topMaterials.length,
    top3Experts.length,
    bestDailyExpert,
  ]);

  useEffect(() => {
    if (activeIndex >= slides.length) {
      setActiveIndex(0);
    }
  }, [slides.length, activeIndex]);

  useEffect(() => {
    setMediaIndex(0);
    setVideoPaused(false);
    setReplyTargetId(null);
    setReplyText('');
    setReportingAdId(null);
    setReportReason('');
    setReportNotice(null);
  }, [activeIndex]);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsInView(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = Boolean(entries[0]?.isIntersecting);
        setIsInView(visible);
        if (!visible && videoRef.current && !videoRef.current.paused) {
          videoRef.current.pause();
          clearActiveVideoIfMatches(videoRef.current);
          setVideoPaused(true);
        }
      },
      { threshold: 0.15 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (slides.length <= 1 || isPaused || openCommentsAdId || reportingAdId || showAllAdsModal) return;
    const activeSlide = slides[activeIndex % slides.length];
    const hasVideo =
      activeSlide?.kind === 'paid-ad' &&
      Boolean(
        activeSlide.ad.videoUrl ||
          activeSlide.ad.videoDataUrl ||
          activeSlide.ad.mediaItems?.some((m) => m.type === 'VIDEO')
      );
    const delayMs = hasVideo ? 10_000 : 5_000;
    const timer = window.setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) {
        try {
          videoRef.current.pause();
        } catch {
          // ignore
        }
        clearActiveVideoIfMatches(videoRef.current);
      }
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [activeIndex, slides.length, isPaused, openCommentsAdId, reportingAdId, showAllAdsModal]);

  if (slides.length === 0) return null;

  const currentSlide = slides[activeIndex] || slides[0];
  const goPrev = () => setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % slides.length);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    setIsPaused(true);
  };

  const handleTouchEnd = (e: React.TouchEvent, mediaCount: number) => {
    if (touchStartX.current !== null) {
      const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
      const diff = touchStartX.current - endX;
      if (Math.abs(diff) >= 40) {
        if (mediaCount > 1) {
          setMediaIndex((prev) => (diff > 0 ? (prev + 1) % mediaCount : (prev - 1 + mediaCount) % mediaCount));
        } else {
          if (diff > 0) goNext();
          else goPrev();
        }
      }
    }
    touchStartX.current = null;
    setIsPaused(false);
  };

  const findProviderForAd = (ad: BillboardAd) =>
    experts.find((e) => e.id === ad.providerId || (ad.linkedUserId && e.userId === ad.linkedUserId)) ||
    companies.find((c) => c.id === ad.providerId || (ad.linkedUserId && c.userId === ad.linkedUserId));

  const toggleVideoPlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => {});
      setVideoPaused(false);
    } else {
      el.pause();
      setVideoPaused(true);
    }
  };

  const handleLikeAd = async (ad: BillboardAd) => {
    if (!currentUser) {
      onOpenAuth?.('client');
      return;
    }
    if (submittingAction) return;
    setSubmittingAction(true);
    try {
      const res = await api.likeAd(ad.id);
      onAdUpdated?.(res.ad);
    } catch {
      // ignore
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleSendComment = async (ad: BillboardAd, e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth?.('client');
      return;
    }
    const text = commentText.trim();
    if (!text || submittingAction) return;
    setSubmittingAction(true);
    try {
      const res = await api.commentAd(ad.id, text);
      onAdUpdated?.(res.ad);
      setCommentText('');
    } catch {
      // ignore
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleSendReply = async (ad: BillboardAd, commentId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth?.('client');
      return;
    }
    const text = replyText.trim();
    if (!text || submittingAction) return;
    setSubmittingAction(true);
    try {
      const res = await api.replyAdComment(ad.id, commentId, text);
      onAdUpdated?.(res.ad);
      setReplyTargetId(null);
      setReplyText('');
    } catch {
      // ignore
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleSubmitAdReport = async (ad: BillboardAd, e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth?.('client');
      return;
    }
    const reason = reportReason.trim();
    if (reason.length < 4 || submittingAction) return;
    setSubmittingAction(true);
    try {
      const res = await api.createReport({
        targetType: 'ad',
        targetId: ad.id,
        providerId: ad.providerId,
        reason,
      });
      setReportingAdId(null);
      setReportReason('');
      setReportNotice(
        res.autoPaused
          ? tx(
              lang,
              'Signalement enregistré. Cette publicité a été mise en pause automatiquement après 3 signalements.',
              'Bofundi ekomami. Pub oyo etelemisami mpo na bofundi 3.',
              'Report recorded. This ad was automatically paused after 3 reports.',
              'Ripoti imerekodiwa. Tangazo hili lilisimamishwa baada ya ripoti 3.'
            )
          : tx(
              lang,
              'Signalement transmis à l’Administrateur NAYOPRO pour vérification.',
              'Bofundi etindami epai ya Mokambi NAYOPRO mpo na kotala yango.',
              'Report sent to the NAYOPRO Administrator for review.',
              'Ripoti imetumwa kwa Msimamizi wa NAYOPRO kwa ukaguzi.'
            )
      );
      if (res.autoPaused) {
        onAdUpdated?.({ ...ad, status: 'EN PAUSE' });
      }
    } catch {
      setReportNotice(
        tx(
          lang,
          'Impossible d’envoyer ce signalement pour le moment.',
          'Ekoki kotinda bofundi oyo sikoyo te.',
          'Unable to send this report at the moment.',
          'Haiwezekani kutuma ripoti hii kwa sasa.'
        )
      );
    } finally {
      setSubmittingAction(false);
    }
  };

  const currentMediaCount = currentSlide.kind === 'paid-ad' ? getAdMediaList(currentSlide.ad).length : 0;

  return (
    <>
      <section
        ref={sectionRef}
        aria-label={`${tx(lang, 'Panneau Publicitaire', 'Tableau ya Pub', 'Billboard', 'Ubao wa Matangazo')} ${siteSettings?.siteName || 'NAYOPRO'}`}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={(e) => handleTouchEnd(e, currentMediaCount)}
        className="rounded-3xl bg-white border border-slate-200 shadow-sm overflow-hidden"
      >
        {/* En-tête Panneau Publicitaire + VOIR TOUTES LES PUBS */}
        <div
          className="text-white px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2"
          style={{ backgroundColor: siteSettings?.primaryColor || '#071A3E' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#FFC107] text-[#071A3E] text-[11px] font-extrabold uppercase tracking-wide shrink-0">
              <Megaphone className="w-3.5 h-3.5" />
              {tx(lang, 'PUB', 'PUB', 'AD', 'TANGAZO')}
            </span>
            <span className="text-xs font-extrabold text-white truncate">{t.billboardHeaderTitle}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {allActiveAds.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAllAdsModal(true)}
                className="px-3 py-1 rounded-lg bg-[#00C2A8] text-[#071A3E] text-[11px] font-extrabold hover:bg-[#00d4b7] whitespace-nowrap"
              >
                {t.seeAllAdsBtn} ({allActiveAds.length})
              </button>
            )}
            {slides.length > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label={tx(lang, 'Panneau précédent', 'Tableau ya liboso', 'Previous slide', 'Slaidi iliyopita')}
                  className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label={tx(lang, 'Panneau suivant', 'Tableau elandi', 'Next slide', 'Slaidi inayofuata')}
                  className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* SLIDES DE SECOURS SI 0 PUB ACTIVE */}
        {currentSlide.kind !== 'paid-ad' && (
          <div className="p-4 sm:p-6 bg-slate-50">
            {currentSlide.kind === 'market-top' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#00C2A8] uppercase">
                      <ShoppingBag className="w-3.5 h-3.5" />
                      {tx(lang, 'Produits du Marché les plus vendus', 'Biloko ya Zando oyo etekamaka mingi', 'Best-selling Marketplace items', 'Bidhaa zinazouzwa zaidi Sokoni')}
                    </span>
                    <h2 className="font-display font-extrabold text-lg sm:text-xl text-[#0A2A5E]">
                      {tx(lang, 'Sable, Ciment & Bois — Livraison RDC', 'Zelo, Sima & Mabaya — Komema na RDC', 'Sand, Cement & Wood — DRC Delivery', 'Mchanga, Saruji & Mbao — Usafirishaji DRC')}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateBlock('market')}
                    className="px-3.5 py-2 rounded-xl bg-[#0A2A5E] text-white text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    {tx(lang, 'Voir tout', 'Tala nyonso', 'See all', 'Ona zote')}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {topMaterials.map((mat) => (
                    <div
                      key={mat.id}
                      className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-16 shrink-0">
                          <MaterialVisual visualKey={mat.visualKey} name={mat.name} />
                        </div>
                        <div className="min-w-0">
                          <p className="font-display font-bold text-xs sm:text-sm text-slate-900 truncate">{mat.name}</p>
                          <p className="text-[11px] text-slate-500 truncate">{mat.commune}</p>
                          <MultiPrice amountCdf={mat.priceCdf} size="sm" className="mt-1" />
                        </div>
                      </div>
                      <a
                        href={getContactGoUrl(
                          'material',
                          mat.id,
                          'whatsapp',
                          tx(
                            lang,
                            `Bonjour NAYOPRO (Panneau), je commande : ${mat.name} (${formatTriple(mat.priceCdf)}).`,
                            `Mbote NAYOPRO (Pub), nalingi kosomba : ${mat.name} (${formatTriple(mat.priceCdf)}).`,
                            `Hello NAYOPRO (Billboard), I would like to order: ${mat.name} (${formatTriple(mat.priceCdf)}).`,
                            `Habari NAYOPRO (Ubao), naagiza: ${mat.name} (${formatTriple(mat.priceCdf)}).`
                          ),
                          'billboard-market'
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onOrderMaterial(mat)}
                        className="px-3 py-2 rounded-xl bg-[#00C2A8] text-[#0A2A5E] text-[11px] font-extrabold shrink-0"
                      >
                        {tx(lang, 'Commander', 'Komanda', 'Order', 'Agiza')}
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {currentSlide.kind === 'experts-top3' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#FFC107] bg-[#0A2A5E] px-2.5 py-0.5 rounded-lg">
                      <Star className="w-3 h-3 fill-[#FFC107] text-[#FFC107]" />
                      {tx(lang, 'Top 3 Experts les mieux notés', 'Top 3 ya ba Experts ya minzoto mingi', 'Top 3 Highest-Rated Experts', 'Wataalamu 3 Bora Wenye Alama za Juu')}
                    </span>
                    <h2 className="font-display font-extrabold text-lg sm:text-xl text-[#0A2A5E] mt-1">
                      {tx(lang, 'Excellence & Confiance 5 Étoiles', 'Mosala kitoko & Kondima minzoto 5', 'Excellence & 5-Star Trust', 'Ubora & Uaminifu wa Nyota 5')}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateBlock('experts')}
                    className="px-3.5 py-2 rounded-xl bg-[#0A2A5E] text-white text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    {tx(lang, 'Voir tout', 'Tala nyonso', 'See all', 'Ona zote')}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {top3Experts.map((exp) => (
                    <button
                      key={exp.id}
                      type="button"
                      onClick={() => onSelectExpert(exp)}
                      className="text-left bg-white rounded-2xl border border-slate-200 hover:border-[#00C2A8] p-3.5 flex items-center gap-3 transition-colors"
                    >
                      <ExpertAvatar name={exp.name} avatarKey={exp.avatarKey} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="font-display font-bold text-sm text-slate-900 truncate">{exp.name}</p>
                        <p className="text-xs font-semibold text-[#00C2A8] truncate">{exp.profession}</p>
                        <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="w-3 h-3 text-[#00C2A8]" />
                            {exp.commune}
                          </span>
                          <span className="inline-flex items-center gap-0.5 font-mono-num font-bold text-[#0A2A5E] shrink-0">
                            <Star className="w-3 h-3 fill-[#FFC107] text-[#FFC107]" />
                            {exp.rating.toFixed(1)}
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {currentSlide.kind === 'companies-jobs' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#00C2A8] uppercase">
                      <Building2 className="w-3.5 h-3.5" />
                      {tx(lang, 'Entreprises à la Une sur NAYOPRO', 'Ba Entreprises ya liboso na NAYOPRO', 'Featured Companies on NAYOPRO', 'Kampuni Maarufu kwenye NAYOPRO')}
                    </span>
                    <h2 className="font-display font-extrabold text-lg sm:text-xl text-[#0A2A5E]">
                      {tx(lang, 'Sociétés vérifiées & Offres Emploi / Stages (RDC)', 'Bakompanyi endimami & Misala / Stages (RDC)', 'Verified Companies & Jobs / Internships (DRC)', 'Kampuni Zilizothibitishwa & Kazi / Mafunzo (DRC)')}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateBlock('companies')}
                    className="px-3.5 py-2 rounded-xl bg-[#0A2A5E] text-white text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    {tx(lang, 'Voir toutes', 'Tala nyonso', 'See all', 'Ona zote')}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {topCompaniesByJobs.map(({ company, offerCount }) => (
                    <div
                      key={company.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-2xl bg-[#0A2A5E] text-[#FFC107] font-display font-extrabold text-base flex items-center justify-center shrink-0">
                          {company.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-display font-bold text-sm text-slate-900 truncate">{company.name}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {company.province ? `${company.province} · ` : ''}{company.commune} · {company.profession}
                          </p>
                          <p className="text-xs font-extrabold text-[#00C2A8] mt-0.5 font-mono-num">
                            {offerCount} {tx(lang, 'offre(s) d’emploi & stage active(s)', 'misala & stages ezali kosala', 'active job & internship offer(s)', 'nafasi za kazi & mafunzo zinazoendelea')}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigateBlock('jobs')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#FFC107] text-[#0A2A5E] text-xs font-extrabold shrink-0 whitespace-nowrap"
                      >
                        <Briefcase className="w-3.5 h-3.5" />
                        {tx(lang, 'Voir les offres', 'Tala misala', 'View offers', 'Ona nafasi')}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {currentSlide.kind === 'daily-free-expert' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white rounded-2xl border border-[#FFC107] p-4 sm:p-5">
                <div className="flex items-center gap-4 min-w-0">
                  <ExpertAvatar name={currentSlide.expert.name} avatarKey={currentSlide.expert.avatarKey} size="lg" />
                  <div className="min-w-0 space-y-1">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#FFC107] text-[#0A2A5E] text-[11px] font-extrabold">
                      <Award className="w-3.5 h-3.5" />
                      {tx(lang, 'Choix NAYOPRO du Jour (5★)', 'Boponi ya NAYOPRO ya Lelo (5★)', 'NAYOPRO Pick of the Day (5★)', 'Chaguo la NAYOPRO la Leo (5★)')}
                    </span>
                    <h2 className="font-display font-extrabold text-lg sm:text-xl text-[#0A2A5E] truncate">
                      {currentSlide.expert.name}
                    </h2>
                    <p className="text-xs sm:text-sm font-semibold text-[#00C2A8]">
                      {currentSlide.expert.profession} · {currentSlide.expert.commune}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectExpert(currentSlide.expert)}
                  className="px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#0A2A5E] text-xs font-extrabold whitespace-nowrap shrink-0"
                >
                  {tx(lang, 'Voir le profil & Devis', 'Tala profil & Devis', 'View profile & Quote', 'Ona wasifu & Nukuu')}
                </button>
              </div>
            )}
          </div>
        )}

        {/* AFFICHAGE PUB MULTI-PHOTO / MULTI-VIDÉO (1 média à la fois) */}
        {currentSlide.kind === 'paid-ad' && (() => {
          const ad = currentSlide.ad;
          const isFounder = Boolean(ad.isFounderAd || ad.transactionRef.startsWith('FOUNDER'));
          const mediaList = getAdMediaList(ad);
          const safeMediaIdx = mediaList.length > 0 ? mediaIndex % mediaList.length : 0;
          const activeMedia = mediaList[safeMediaIdx];
          const targetProvider = !isFounder ? findProviderForAd(ad) : undefined;

          const waHref = getContactGoUrl(
            'ad',
            ad.id,
            'whatsapp',
            isFounder
              ? tx(
                  lang,
                  `Bonjour ${siteSettings?.siteName || 'NAYOPRO'}, je vous contacte depuis le panneau publicitaire.`,
                  `Mbote ${siteSettings?.siteName || 'NAYOPRO'}, nabeti yo na nzela ya tableau ya pub.`,
                  `Hello ${siteSettings?.siteName || 'NAYOPRO'}, I am contacting you from the billboard.`,
                  `Habari ${siteSettings?.siteName || 'NAYOPRO'}, nawasiliana nanyi kupitia ubao wa matangazo.`
                )
              : tx(
                  lang,
                  `Bonjour ${ad.providerName}, je vous contacte suite à votre publicité sur NAYOPRO.`,
                  `Mbote ${ad.providerName}, nabeti yo mpo na pub na yo na NAYOPRO.`,
                  `Hello ${ad.providerName}, I am contacting you regarding your ad on NAYOPRO.`,
                  `Habari ${ad.providerName}, nawasiliana nawe kuhusu tangazo lako kwenye NAYOPRO.`
                ),
            'billboard'
          );
          const telHref = getContactGoUrl('ad', ad.id, 'tel', undefined, 'billboard');

          const likes = ad.likedBy || [];
          const likesCount = ad.likesCount ?? likes.length;
          const isLiked = Boolean(currentUser && likes.some((l) => l.userId === currentUser.id));
          const comments = [...(ad.comments || [])].sort((a, b) => {
            if (a.pinned && !b.pinned) return -1;
            if (!a.pinned && b.pinned) return 1;
            return Date.parse(b.createdAt) - Date.parse(a.createdAt);
          });
          const commentsOpen = openCommentsAdId === ad.id;
          const lowBandwidthMode = (lightMode || weakConnection) && !highQualityIds[ad.id];
          const allowAutoVideo = true;

          const handleMediaClick = () => {
            if (isFounder) return;
            api.trackAd(ad.id, 'VIEW_PROFILE').catch(() => {});
            if (targetProvider) {
              onSelectExpert(targetProvider);
            } else {
              onNavigateBlock(ad.targetBlock || 'experts');
            }
          };

          return (
            <div>
              {/* ZONE MÉDIA 1 PAR 1 (MULTI-PHOTO + MULTI-VIDÉO) */}
              <div className="relative bg-slate-950 flex items-center justify-center overflow-hidden min-h-[220px]">
                {activeMedia && activeMedia.type === 'VIDEO' ? (
                  allowAutoVideo ? (
                    <div className="w-full h-[260px] sm:h-[360px] bg-black">
                      <NetflixVideoPlayer
                        key={activeMedia.id}
                        src={activeMedia.dataUrl}
                        muted={videoMuted}
                        onToggleMute={() => setVideoMuted((m) => !m)}
                        canSwitchMedia={slides.length > 1 || mediaList.length > 1}
                        onPrev={() => {
                          if (mediaList.length > 1) {
                            setMediaIndex((prev) => (prev - 1 + mediaList.length) % mediaList.length);
                          } else {
                            goPrev();
                          }
                        }}
                        onNext={() => {
                          if (mediaList.length > 1) {
                            setMediaIndex((prev) => (prev + 1) % mediaList.length);
                          } else {
                            goNext();
                          }
                        }}
                        externalVideoRef={videoRef}
                        pausedByHost={!isInView || openCommentsAdId === ad.id || showAllAdsModal}
                        initialShowControls
                      />
                    </div>
                  ) : (
                    <div className="w-full py-12 px-6 bg-[#071A3E] text-white flex flex-col items-center justify-center text-center gap-3">
                      <span className="w-12 h-12 rounded-2xl bg-[#00C2A8] text-[#071A3E] flex items-center justify-center">
                        <Play className="w-6 h-6" />
                      </span>
                      <p className="text-xs font-bold text-slate-200">
                        {tx(
                          lang,
                          'Vidéo en pause (Mode léger 2G actif pour économiser vos Mo)',
                          'Video etelemisami (Mode 2G ezali kobomba ba Mo na yo)',
                          'Video paused (2G Light mode active to save your data)',
                          'Video imesimamishwa (Hali nyepesi ya 2G inahifadhi MB zako)'
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setForceVideoPlayIds((prev) => ({ ...prev, [ad.id]: true }));
                          setHighQualityIds((prev) => ({ ...prev, [ad.id]: true }));
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold"
                      >
                        {t.seeVideoBtn}
                      </button>
                    </div>
                  )
                ) : activeMedia && activeMedia.type === 'PHOTO' ? (
                  <div className="w-full relative">
                    <button
                      type="button"
                      onClick={handleMediaClick}
                      className={`w-full block focus:outline-none ${!isFounder ? 'cursor-pointer' : 'cursor-default'}`}
                      aria-label={
                        isFounder
                          ? ad.title
                          : `${tx(lang, 'Ouvrir le profil de', 'Fungola profil ya', 'Open profile of', 'Fungua wasifu wa')} ${ad.providerName}`
                      }
                    >
                      <img
                        src={activeMedia.dataUrl}
                        alt={ad.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full max-h-[440px] object-contain mx-auto bg-slate-950"
                      />
                    </button>
                    {lowBandwidthMode && (
                      <button
                        type="button"
                        onClick={() => setHighQualityIds((prev) => ({ ...prev, [ad.id]: true }))}
                        className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-black/75 text-white text-[10px] font-bold hover:bg-black"
                      >
                        {t.seeHighQualityBtn}
                      </button>
                    )}
                  </div>
                ) : (
                  <div
                    onClick={handleMediaClick}
                    className={`w-full py-10 px-6 bg-gradient-to-br from-[#071A3E] via-[#0B285B] to-[#071A3E] text-white flex flex-col items-center justify-center text-center gap-3.5 ${
                      !isFounder ? 'cursor-pointer' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={siteSettings?.logoDataUrl || '/assets/aistudio/IMG-20260816-WA0021_4a51f0b5.jpg'}
                        alt={isFounder ? siteSettings?.siteName || 'NAYOPRO' : ad.providerName}
                        className="w-16 h-16 rounded-2xl object-contain bg-white p-1.5 shadow-lg border-2 border-[#00C2A8]"
                      />
                      {ad.visualKey && ['sable', 'ciment', 'caillasse', 'bois', 'toles', 'fer', 'gravier', 'briques', 'peinture', 'carrelage'].includes(ad.visualKey) && (
                        <div className="w-28 rounded-xl overflow-hidden border border-white/20">
                          <MaterialVisual
                            visualKey={ad.visualKey as 'ciment'}
                            name={ad.title || ad.providerName}
                          />
                        </div>
                      )}
                    </div>
                    <div className="max-w-2xl space-y-1.5">
                      <span className="inline-block px-3 py-0.5 rounded-full bg-[#00C2A8] text-[#071A3E] text-[10px] font-extrabold uppercase tracking-wider">
                        {isFounder
                          ? tx(lang, 'Annonce Officielle NAYOPRO', 'Nsango ya Leta NAYOPRO', 'Official NAYOPRO Announcement', 'Tangazo Rasmi la NAYOPRO')
                          : ad.linkedProfession || tx(lang, 'Offre NAYOPRO', 'Libaku ya NAYOPRO', 'NAYOPRO Offer', 'Ofa ya NAYOPRO')}
                      </span>
                      <h2 className="font-display font-extrabold text-xl sm:text-2xl text-white leading-snug">
                        {ad.title}
                      </h2>
                      {ad.description && (
                        <p className="text-sm text-slate-200 leading-relaxed">{ad.description}</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Contrôles carrousel multi-média (1 / N + flèches + points ● ○ ○) */}
                {mediaList.length > 1 && (
                  <>
                    <span className="absolute top-3 right-3 z-10 px-2.5 py-1 rounded-lg bg-black/75 text-white font-mono-num text-xs font-extrabold">
                      {safeMediaIdx + 1} / {mediaList.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMediaIndex((prev) => (prev - 1 + mediaList.length) % mediaList.length)}
                      aria-label={tx(lang, 'Média précédent', 'Elilingi ya liboso', 'Previous media', 'Vyombo vilivyopita')}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-black/65 hover:bg-black text-white flex items-center justify-center"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaIndex((prev) => (prev + 1) % mediaList.length)}
                      aria-label={tx(lang, 'Média suivant', 'Elilingi elandi', 'Next media', 'Vyombo vinavyofuata')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-black/65 hover:bg-black text-white flex items-center justify-center"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60">
                      {mediaList.map((m, idx) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setMediaIndex(idx)}
                          aria-label={`${tx(lang, 'Média', 'Elilingi', 'Media', 'Picha/Video')} ${idx + 1}`}
                          className={`h-2 rounded-full transition-all ${
                            idx === safeMediaIdx ? 'w-5 bg-[#00C2A8]' : 'w-2 bg-white/50 hover:bg-white'
                          }`}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* BANDE BLANCHE EN DESSOUS DU MÉDIA */}
              <div className="bg-white px-4 sm:px-6 py-4 border-t border-slate-200 space-y-3">
                {/* Ligne 1 : Nom + Matricule + Signaler discret */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    {isFounder ? (
                      <p className="font-display font-extrabold text-base sm:text-lg text-[#071A3E]">
                        {siteSettings?.siteName || 'NAYOPRO'}
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={handleMediaClick}
                        className="text-left group focus:outline-none"
                      >
                        <p className="font-display font-extrabold text-base sm:text-lg text-[#071A3E] group-hover:text-[#00C2A8] transition-colors">
                          {ad.providerName}
                          {ad.linkedClientMatricule ? (
                            <span className="ml-2 font-mono-num text-xs font-extrabold px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107]">
                              {ad.linkedClientMatricule}
                            </span>
                          ) : null}
                        </p>
                        {(ad.linkedProfession || ad.priceLabel) && (
                          <p className="text-xs text-slate-500 mt-0.5">
                            {[ad.linkedProfession, ad.priceLabel].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </button>
                    )}
                    {mediaList.length > 0 && ad.title && (
                      <p className="text-sm font-extrabold text-[#071A3E] leading-snug">{ad.title}</p>
                    )}
                    {mediaList.length > 0 && ad.description && (
                      <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">{ad.description}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUser) {
                        onOpenAuth?.('client');
                        return;
                      }
                      setReportingAdId(reportingAdId === ad.id ? null : ad.id);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                  >
                    <Flag className="w-3 h-3" />
                    {t.reportBtn}
                  </button>
                </div>

                {reportNotice && (
                  <p className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-950">
                    {reportNotice}
                  </p>
                )}

                {reportingAdId === ad.id && (
                  <form
                    onSubmit={(e) => void handleSubmitAdReport(ad, e)}
                    className="p-3 rounded-2xl bg-red-50 border border-red-200 flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      type="text"
                      required
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      placeholder={tx(
                        lang,
                        'Expliquez le problème (arnaque, fausse photo, prix trompeur)...',
                        'Limbola likambo (ekosi, foto ya lokuta, ntalo ya lokuta)...',
                        'Explain the issue (scam, fake photo, misleading price)...',
                        'Eleza tatizo (udanganyifu, picha ya uongo, bei ya udanganyifu)...'
                      )}
                      className="flex-1 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs focus:outline-none"
                    />
                    <div className="flex gap-1.5">
                      <button
                        type="submit"
                        disabled={submittingAction || reportReason.trim().length < 4}
                        className="px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-extrabold whitespace-nowrap"
                      >
                        {tx(lang, 'Envoyer', 'Tinda', 'Send', 'Tuma')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportingAdId(null)}
                        className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 text-xs font-bold"
                      >
                        {tx(lang, 'Annuler', 'Boya', 'Cancel', 'Ghairi')}
                      </button>
                    </div>
                  </form>
                )}

                {/* Ligne 2 : STRICTEMENT 4 BOUTONS (couleurs distinctes) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleLikeAd(ad)}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                      isLiked
                        ? 'bg-rose-50 border-rose-300 text-rose-700'
                        : 'bg-slate-50 border-slate-200 text-[#071A3E] hover:border-rose-300'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isLiked ? 'fill-rose-600 text-rose-600' : 'text-rose-600'}`} />
                    <span className="font-mono-num">
                      {t.likeBtn} - {likesCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setOpenCommentsAdId(commentsOpen ? null : ad.id)}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                      commentsOpen
                        ? 'bg-[#071A3E] border-[#071A3E] text-white'
                        : 'bg-slate-50 border-slate-200 text-[#071A3E] hover:border-[#00C2A8]'
                    }`}
                  >
                    <MessageCircle className="w-4 h-4 text-[#00C2A8]" />
                    <span className="font-mono-num">
                      {t.commentBtn} - {comments.length}
                    </span>
                  </button>

                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      api.trackAd(ad.id, 'WHATSAPP').catch(() => {});
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-[#071A3E] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-[#0A2A5E] transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 text-[#00C2A8]" />
                    <span>{isFounder ? `${t.whatsappBtn} NAYOPRO` : t.whatsappBtn}</span>
                  </a>

                  <a
                    href={telHref}
                    onClick={() => {
                      api.trackAd(ad.id, 'CALL').catch(() => {});
                    }}
                    style={{ backgroundColor: siteSettings?.accentColor || '#00C2A8' }}
                    className="min-h-[44px] px-3 rounded-xl text-[#071A3E] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
                  >
                    <Phone className="w-4 h-4" />
                    <span>{isFounder ? `${t.callNormalBtn} NAYOPRO` : t.callNormalBtn}</span>
                  </a>
                </div>

                {/* COMMENTAIRES DÉPLIABLES INLINE */}
                {commentsOpen && (
                  <div className="pt-3 border-t border-slate-200 space-y-3">
                    <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                      {comments.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          {tx(
                            lang,
                            'Aucun commentaire pour le moment. Soyez le premier à réagir !',
                            'Likanisi moko te sikoyo. Zala moto ya liboso ya kokoma!',
                            'No comments yet. Be the first to react!',
                            'Hakuna maoni bado. Kuwa wa kwanza kutoa maoni!'
                          )}
                        </p>
                      ) : (
                        comments.map((c) => (
                          <div
                            key={c.id}
                            className={`rounded-2xl p-3 text-xs space-y-2 border ${
                              c.pinned ? 'bg-amber-50/70 border-amber-200' : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                {c.authorAvatarDataUrl ? (
                                  <img
                                    src={c.authorAvatarDataUrl}
                                    alt={c.authorName}
                                    className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
                                  />
                                ) : (
                                  <div className="w-7 h-7 rounded-full bg-[#071A3E] text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                                    {c.authorName.slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-extrabold text-[#071A3E]">{c.authorName}</span>
                                    {c.authorMatricule && (
                                      <span className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                                        {c.authorMatricule}
                                      </span>
                                    )}
                                    {c.pinned && (
                                      <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                                        <Pin className="w-2.5 h-2.5" /> {tx(lang, 'Épinglé', 'Ekangami na likolo', 'Pinned', 'Imebandikwa')}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[10px] text-slate-400 font-mono-num">
                                    {new Date(c.createdAt).toLocaleString(lang === 'en' ? 'en-US' : lang === 'sw' ? 'sw-KE' : 'fr-FR')}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!currentUser) {
                                    onOpenAuth?.('client');
                                    return;
                                  }
                                  setReplyTargetId(replyTargetId === c.id ? null : c.id);
                                  setReplyText('');
                                }}
                                className="text-[11px] font-extrabold text-[#0A2A5E] hover:text-[#00C2A8] whitespace-nowrap shrink-0"
                              >
                                {tx(lang, 'RÉPONDRE', 'YANOLA', 'REPLY', 'JIBU')}
                              </button>
                            </div>

                            <p className="text-slate-800 leading-relaxed">{c.text}</p>

                            {c.replies && c.replies.length > 0 && (
                              <div className="pl-4 border-l-2 border-slate-200 space-y-1.5">
                                {c.replies.map((rep) => (
                                  <div
                                    key={rep.id}
                                    className={`rounded-xl px-2.5 py-2 text-[11px] ${
                                      rep.isAdmin
                                        ? 'bg-[#071A3E] text-white'
                                        : 'bg-white border border-slate-200 text-slate-700'
                                    }`}
                                  >
                                    <div className="flex flex-wrap items-center gap-1.5 font-bold mb-0.5">
                                      {rep.isAdmin && <ShieldCheck className="w-3 h-3 text-[#00C2A8]" />}
                                      <span>{rep.authorName}</span>
                                      {rep.authorMatricule && (
                                        <span className={`font-mono-num text-[10px] ${rep.isAdmin ? 'text-[#00C2A8]' : 'text-slate-500'}`}>
                                          {rep.authorMatricule}
                                        </span>
                                      )}
                                      {rep.isAdmin && (
                                        <span className="px-1.5 py-0.5 rounded bg-[#00C2A8] text-[#071A3E] text-[9px] font-extrabold">
                                          {tx(lang, 'Administrateur NAYOPRO', 'Mokambi NAYOPRO', 'NAYOPRO Administrator', 'Msimamizi wa NAYOPRO')}
                                        </span>
                                      )}
                                      {rep.isAdOwner && !rep.isAdmin && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-extrabold">
                                          {tx(lang, 'Auteur', 'Mokomi', 'Author', 'Mwandishi')}
                                        </span>
                                      )}
                                    </div>
                                    <p>{rep.text}</p>
                                  </div>
                                ))}
                              </div>
                            )}

                            {replyTargetId === c.id && (
                              <form onSubmit={(e) => void handleSendReply(ad, c.id, e)} className="flex gap-2 pt-1">
                                <input
                                  type="text"
                                  value={replyText}
                                  onChange={(e) => setReplyText(e.target.value)}
                                  placeholder={`${tx(lang, 'Répondre à', 'Yanola', 'Reply to', 'Jibu')} ${c.authorName}...`}
                                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs focus:outline-none focus:border-[#00C2A8]"
                                />
                                <button
                                  type="submit"
                                  disabled={submittingAction || !replyText.trim()}
                                  className="px-3 py-1.5 rounded-xl bg-[#071A3E] text-white text-xs font-bold whitespace-nowrap shrink-0"
                                >
                                  {tx(lang, 'Envoyer', 'Tinda', 'Send', 'Tuma')}
                                </button>
                              </form>
                            )}
                          </div>
                        ))
                      )}
                    </div>

                    <form onSubmit={(e) => void handleSendComment(ad, e)} className="flex gap-2">
                      <input
                        type="text"
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder={tx(lang, 'Écris ton commentaire...', 'Koma likanisi na yo...', 'Write your comment...', 'Andika maoni yako...')}
                        className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs focus:outline-none focus:border-[#00C2A8]"
                      />
                      <button
                        type="submit"
                        disabled={submittingAction || !commentText.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0 hover:bg-[#00d4b7] disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {tx(lang, 'ENVOYER', 'TINDA', 'SEND', 'TUMA')}
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* Indicateurs de pagination entre les pubs */}
        {slides.length > 1 && (
          <div
            className="bg-white pb-3 pt-1 flex items-center justify-center gap-2"
            role="tablist"
            aria-label={tx(lang, 'Navigation panneau', 'Botamboli ya tableau', 'Billboard navigation', 'Urambazaji wa ubao')}
          >
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`${tx(lang, 'Afficher panneau', 'Lakisa tableau', 'Show slide', 'Onyesha slaidi')} ${idx + 1}`}
                aria-selected={idx === activeIndex}
                className={`h-2 rounded-full transition-all ${
                  idx === activeIndex ? 'w-7 bg-[#0A2A5E]' : 'w-2 bg-slate-300 hover:bg-[#00C2A8]'
                }`}
              />
            ))}
          </div>
        )}
      </section>

      {/* MODAL VOIR TOUTES LES PUBS */}
      {showAllAdsModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 pt-safe pb-safe overscroll-contain">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[88vh] flex flex-col overflow-hidden">
            <div className="bg-[#071A3E] text-white px-5 py-4 flex items-center justify-between shrink-0">
              <h3 className="font-display font-extrabold text-sm sm:text-base">
                {t.seeAllAdsBtn} ({allActiveAds.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowAllAdsModal(false)}
                aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain grid grid-cols-1 sm:grid-cols-2 gap-4">
              {allActiveAds.map((ad) => {
                const list = getAdMediaList(ad);
                const thumb = list.find((m) => m.type === 'PHOTO')?.dataUrl || ad.photoDataUrl;
                return (
                  <div key={ad.id} className="rounded-2xl border border-slate-200 p-3.5 space-y-2.5 flex flex-col justify-between">
                    <div className="space-y-2">
                      {thumb && (
                        <img src={thumb} alt={ad.title} className="w-full h-36 object-cover rounded-xl bg-slate-100" />
                      )}
                      <div>
                        <p className="font-display font-extrabold text-sm text-[#071A3E]">{ad.title}</p>
                        <p className="text-xs text-slate-500">
                          {ad.providerName} · {list.length} {tx(lang, 'média(s)', 'bililingi', 'media item(s)', 'vyombo')}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <a
                        href={getContactGoUrl(
                          'ad',
                          ad.id,
                          'whatsapp',
                          tx(
                            lang,
                            `Bonjour, vu votre pub "${ad.title}" sur NAYOPRO.`,
                            `Mbote, namoni pub na yo "${ad.title}" na NAYOPRO.`,
                            `Hello, I saw your ad "${ad.title}" on NAYOPRO.`,
                            `Habari, nimeona tangazo lako "${ad.title}" kwenye NAYOPRO.`
                          ),
                          'all-ads'
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] rounded-xl bg-[#071A3E] text-white text-xs font-extrabold flex items-center justify-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-[#00C2A8]" />
                        {t.whatsappBtn}
                      </a>
                      <a
                        href={getContactGoUrl('ad', ad.id, 'tel', undefined, 'all-ads')}
                        className="min-h-[38px] rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold flex items-center justify-center gap-1"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        {t.callNormalBtn}
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
