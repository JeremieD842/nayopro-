import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Flag,
  Heart,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Navigation,
  Phone,
  Send,
  Star,
  X,
} from 'lucide-react';
import { api, getContactGoUrl } from '../lib/api.ts';
import { hasCardPhone } from '../lib/cardFormat.ts';
import { FOLLOW_UPDATED_EVENT, isFollowingId, toggleFollowId } from '../lib/captureValidation.ts';
import { MultiPrice, extractCdfFromLabel } from '../lib/currency.tsx';
import {
  estimateDrivingMinutes,
  formatDistanceLabel,
  formatDurationLabel,
  getCommuneCoords,
  getProviderCoords,
  haversineDistanceKm,
  type GeoPoint,
} from '../lib/geo.ts';
import type { ExpertProfile, Review, UserAccount } from '../types.ts';
import { translateDynamicContent, tx, useLanguage } from '../lib/i18n.tsx';
import { ExpertAvatar, RealizationVisual } from './BrandVisuals.tsx';
import { DrcLocationFields } from './DrcLocationFields.tsx';

interface ExpertDetailModalProps {
  expert: ExpertProfile;
  reviews: Review[];
  currentUser: UserAccount | null;
  userGps?: GeoPoint | null;
  referenceCommune?: string;
  onClose: () => void;
  onRequireAuth: () => void;
  onViewOnMap: (expert: ExpertProfile) => void;
  onShowRoute: (expert: ExpertProfile) => void;
  onStartConversation?: (expert: ExpertProfile) => void;
  onOpenQuoteFlow?: (expert: ExpertProfile) => void;
  onOpenSos?: (expert: ExpertProfile) => void;
  onQuoteCreated: () => void;
  onReviewCreated: (review: Review, updatedProvider: ExpertProfile) => void;
}

export const ExpertDetailModal: React.FC<ExpertDetailModalProps> = ({
  expert,
  reviews,
  currentUser,
  userGps,
  referenceCommune,
  onClose,
  onRequireAuth,
  onViewOnMap,
  onShowRoute,
  onStartConversation,
  onOpenQuoteFlow,
  onOpenSos,
  onQuoteCreated,
  onReviewCreated,
}) => {
  const { lang } = useLanguage();
  const expertReviews = (Array.isArray(reviews) ? reviews : []).filter((r) => r && r.providerId === expert.id && !r.hidden);
  const [activePanel, setActivePanel] = useState<'profile' | 'quote' | 'review' | 'report'>('profile');
  const [isFollowed, setIsFollowed] = useState<boolean>(() => isFollowingId(expert.id));

  useEffect(() => {
    setIsFollowed(isFollowingId(expert.id));
    const syncFollow = () => setIsFollowed(isFollowingId(expert.id));
    window.addEventListener(FOLLOW_UPDATED_EVENT, syncFollow);
    return () => window.removeEventListener(FOLLOW_UPDATED_EVENT, syncFollow);
  }, [expert.id]);

  // Formulaire Demande de Devis
  const [service, setService] = useState(expert.profession);
  const [province, setProvince] = useState(currentUser?.province || expert.province || 'Kinshasa');
  const [commune, setCommune] = useState(currentUser?.commune || expert.commune);
  const [address, setAddress] = useState('');
  const [details, setDetails] = useState('');
  const [desiredDate, setDesiredDate] = useState('2026-11-30');
  const [budgetCdf, setBudgetCdf] = useState('');
  const [photoName, setPhotoName] = useState('');
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteMessage, setQuoteMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Avis 1..5 étoiles
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);

  // Signalement
  const [reportReason, setReportReason] = useState('');
  const [reportTarget, setReportTarget] = useState<{ type: 'provider' | 'review'; id: string }>({
    type: 'provider',
    id: expert.id,
  });
  const [reportDone, setReportDone] = useState(false);

  const handleQuoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setQuoteLoading(true);
    try {
      const res = await api.createQuote({
        providerId: expert.id,
        service,
        province,
        commune,
        address,
        details,
        desiredDate,
        budgetCdf,
        photoName,
      });
      const isPreview = currentUser.id === 'usr-client-preview-admin';
      const hasDirectPhone = hasCardPhone(expert.whatsapp || expert.phone);
      setQuoteMessage(
        isPreview
          ? `DEVIS TEST SIMULÉ (${res.quote.quoteNumber}) pour ${expert.name} — aucun devis réel créé, aucun paiement, aucune notification envoyée.`
          : tx(
              lang,
              hasDirectPhone
                ? `Votre demande de devis a été transmise à ${expert.name}. Vous pouvez aussi poursuivre directement sur WhatsApp.`
                : `Votre demande de devis a été transmise à ${expert.name}. Vous pouvez suivre sa réponse depuis la plateforme.`,
              hasDirectPhone
                ? `Senga na yo ya ntalo etindami epai ya ${expert.name}. Okoki mpe kokoba mbala moko na WhatsApp.`
                : `Senga na yo ya ntalo etindami epai ya ${expert.name}. Okoki kolanda eyano na plateforme.`,
              hasDirectPhone
                ? `Your quote request has been sent to ${expert.name}. You can also continue directly on WhatsApp.`
                : `Your quote request has been sent to ${expert.name}. You can follow their reply on the platform.`,
              hasDirectPhone
                ? `Ombi lako la bei limetumwa kwa ${expert.name}. Unaweza pia kuendelea moja kwa moja kwenye WhatsApp.`
                : `Ombi lako la bei limetumwa kwa ${expert.name}. Unaweza kufuatilia jibu lake kwenye jukwaa.`
            )
      );
      onQuoteCreated();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tx(lang, 'Impossible d’envoyer la demande.', 'Ekoki kotinda senga te.', 'Unable to send request.', 'Haiwezekani kutuma ombi.')
      );
    } finally {
      setQuoteLoading(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setReviewLoading(true);
    try {
      const res = await api.createReview({ providerId: expert.id, rating, comment });
      onReviewCreated(res.review, res.provider);
      setComment('');
      setActivePanel('profile');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tx(
              lang,
              'Erreur lors de la publication de l’avis.',
              'Libunga ntango ya kobimisa makanisi.',
              'Error publishing review.',
              'Hitilafu wakati wa kuchapisha maoni.'
            )
      );
    } finally {
      setReviewLoading(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await api.createReport({
        targetType: reportTarget.type,
        targetId: reportTarget.id,
        providerId: expert.id,
        reportedUserId: expert.userId,
        reason: reportReason,
      });
      setReportDone(true);
      setReportReason('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tx(lang, 'Erreur lors du signalement.', 'Libunga ntango ya kotinda liyebisi.', 'Error while reporting.', 'Hitilafu wakati wa kuripoti.')
      );
    }
  };

  const waQuoteHref = getContactGoUrl(
    'provider',
    expert.id,
    'whatsapp',
    tx(
      lang,
      `Bonjour ${expert.name} (via NAYOPRO), je demande un devis gratuit pour ${expert.profession} à ${commune}. Service : ${service}.`,
      `Mbote ${expert.name} (na nzela ya NAYOPRO), nazali kosenga ntalo ofele mpo na ${expert.profession} na ${commune}. Mosala : ${service}.`,
      `Hello ${expert.name} (via NAYOPRO), I am requesting a free quote for ${expert.profession} in ${commune}. Service: ${service}.`,
      `Habari ${expert.name} (kupitia NAYOPRO), ninaomba makadirio ya bure kwa ${expert.profession} katika ${commune}. Huduma: ${service}.`
    ),
    'expert_detail'
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 pt-safe">
      <div className="bg-white w-full sm:max-w-2xl max-h-[calc(100dvh-env(safe-area-inset-top,0px))] sm:max-h-[92vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl border border-slate-200 pb-safe sm:pb-0">
        {/* Header modal */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-[#0A2A5E] text-white shrink-0">
          <div className="min-w-0">
            <p className="text-xs text-[#00C2A8] font-semibold">
              {expert.accountType === 'ENTREPRISE'
                ? tx(lang, 'Entreprise NAYOPRO', 'Kompani NAYOPRO', 'NAYOPRO Company', 'Kampuni ya NAYOPRO')
                : tx(lang, 'Expert NAYOPRO', 'Moyebi NAYOPRO', 'NAYOPRO Expert', 'Mtaalamu wa NAYOPRO')}{' '}
              · {expert.province ? `${expert.province} · ` : ''}
              {expert.commune}
            </p>
            <h2 className="font-display font-bold text-lg truncate">{expert.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tx(lang, 'Fermer la fiche', 'Kanga lokasa', 'Close profile', 'Funga wasifu')}
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenu défilant */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-6">
          {/* Résumé haut de fiche */}
          <div className="flex items-start gap-4">
            <ExpertAvatar name={expert.name} avatarKey={expert.avatarKey} size="lg" />
            <div className="flex-1 min-w-0">
              <p className="font-display font-bold text-base text-[#0A2A5E]">{translateDynamicContent(expert.profession, lang)}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#00C2A8]" />
                  {expert.province ? `${expert.province} · ` : ''}
                  {expert.quartier
                    ? `${expert.commune} · ${tx(lang, 'Quartier', 'Kartie', 'Neighborhood', 'Mtaa')} ${expert.quartier}`
                    : expert.commune}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-[#00C2A8]/15 text-[#0A2A5E] font-mono-num font-bold text-[11px]">
                  {(() => {
                    const origin = userGps || getCommuneCoords(referenceCommune || currentUser?.commune || 'Gombe', currentUser?.province || 'Kinshasa');
                    const km = haversineDistanceKm(origin, getProviderCoords(expert));
                    return `${formatDistanceLabel(km)} · ~${formatDurationLabel(estimateDrivingMinutes(km))}`;
                  })()}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-900 font-mono-num">
                  <Star className="w-3.5 h-3.5 fill-[#FFC107] text-[#FFC107]" />
                  {Number(expert.rating || 0) > 0
                    ? `${Number(expert.rating).toFixed(1)} (${Number(expert.reviewCount) || 0} ${tx(lang, 'avis', 'makanisi', 'reviews', 'maoni')})`
                    : tx(lang, 'Nouvel expert', 'Moyebi ya sika', 'New expert', 'Mtaalamu mpya')}
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`font-semibold px-2.5 py-1 rounded-lg ${
                    expert.availability === 'Disponible'
                      ? 'bg-[#00C2A8]/15 text-[#0A2A5E]'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {tx(lang, 'Statut :', 'Ezaleli :', 'Status:', 'Hali:')}{' '}
                  {expert.availability === 'Disponible'
                    ? tx(lang, 'Disponible', 'Azali', 'Available', 'Anapatikana')
                    : expert.availability === 'Occupé'
                      ? tx(lang, 'Occupé', 'Na mosala', 'Busy', 'Ana shughuli')
                      : expert.availability}
                </span>
                {(() => {
                  const effectivePriceCdf =
                    expert.priceCdf && expert.priceCdf > 0
                      ? expert.priceCdf
                      : extractCdfFromLabel(expert.priceLabel);
                  return effectivePriceCdf ? (
                    <MultiPrice amountCdf={effectivePriceCdf} inline size="xs" />
                  ) : (
                    <span className="font-mono-num font-bold text-[#0A2A5E]">{translateDynamicContent(expert.priceLabel || '', lang)}</span>
                  );
                })()}
                {(expert.verificationTier === 'VERIFIE' || expert.verified) ? (
                  <span className="inline-flex items-center gap-1 font-extrabold text-[#0A2A5E] bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                    <BadgeCheck className="w-4 h-4 text-[#00C2A8]" />
                    {tx(lang, 'EXPERT VÉRIFIÉ ✓', 'MOYEBI ANDIMAMI ✓', 'VERIFIED EXPERT ✓', 'MTAALAMU ALIYETHIBITISHWA ✓')}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-bold text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                    {tx(lang, 'NOUVEAU - À VÉRIFIER', 'YA SIKA - YA KOTALA', 'NEW - TO VERIFY', 'MPYA - YA KUHAKIKISHA')}
                  </span>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {onOpenQuoteFlow && (
                  <button
                    type="button"
                    onClick={() => onOpenQuoteFlow(expert)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] hover:bg-[#00d4b7] text-xs font-extrabold"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {tx(lang, 'Devis Rapide 4 Étapes', 'Ntalo Mbangu Etape 4', 'Quick 4-Step Quote', 'Makadirio ya Haraka Hatua 4')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onViewOnMap(expert)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:border-[#00C2A8] text-xs font-bold text-[#0A2A5E]"
                >
                  <MapIcon className="w-3.5 h-3.5 text-[#00C2A8]" />
                  {tx(lang, 'Voir sur Map (NAYOPRO)', 'Tala na Karte (NAYOPRO)', 'View on Map (NAYOPRO)', 'Ona kwenye Ramani (NAYOPRO)')}
                </button>
                <button
                  type="button"
                  onClick={() => onShowRoute(expert)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A2A5E] text-white hover:bg-[#0D3678] text-xs font-bold"
                >
                  <Navigation className="w-3.5 h-3.5 text-[#FFC107]" />
                  {tx(lang, 'Itinéraire sur la carte', 'Nzela na karte', 'Directions on map', 'Maelekezo kwenye ramani')}
                </button>
                {onOpenSos && currentUser && (
                  <button
                    type="button"
                    onClick={() => onOpenSos(expert)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 text-white hover:bg-red-700 text-xs font-extrabold"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    SOS
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Onglets internes fiche */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setActivePanel('profile');
                setErrorMsg(null);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap ${
                activePanel === 'profile' ? 'bg-[#0A2A5E] text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {tx(lang, 'Profil & Réalisations', 'Kombo & Misala', 'Profile & Portfolio', 'Wasifu & Kazi')}
            </button>
            <button
              type="button"
              onClick={() => {
                if (onOpenQuoteFlow) {
                  onOpenQuoteFlow(expert);
                } else {
                  setActivePanel('quote');
                  setErrorMsg(null);
                }
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap ${
                activePanel === 'quote' ? 'bg-[#00C2A8] text-[#0A2A5E]' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {tx(lang, 'Devis Gratuit', 'Ntalo Ofele', 'Free Quote', 'Makadirio ya Bure')}
            </button>
            <button
              type="button"
              onClick={() => {
                setActivePanel('review');
                setErrorMsg(null);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap ${
                activePanel === 'review' ? 'bg-[#FFC107] text-[#0A2A5E]' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {tx(lang, 'Laisser un Avis', 'Tika Makanisi', 'Leave a Review', 'Acha Maoni')}
            </button>
            <button
              type="button"
              onClick={() => {
                setReportTarget({ type: 'provider', id: expert.id });
                setActivePanel('report');
                setErrorMsg(null);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap ${
                activePanel === 'report' ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {tx(lang, 'Signaler', 'Yebisa', 'Report', 'Ripoti')}
            </button>
          </div>

          {errorMsg && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs font-medium">{errorMsg}</div>}

          {activePanel === 'profile' && (
            <div className="space-y-5">
              <div>
                <h3 className="font-display font-bold text-sm text-[#0A2A5E] mb-1.5">
                  {tx(lang, 'Présentation', 'Bolimboli', 'About', 'Maelezo')}
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed">{expert.description}</p>
              </div>

              {Array.isArray(expert.commercialOffers) && expert.commercialOffers.length > 0 && (
                <div>
                  <h3 className="font-display font-bold text-sm text-[#0A2A5E] mb-2">
                    {tx(lang, 'Offres Commerciales', 'Misala ya Mombongo', 'Commercial Offers', 'Ofa za Kibiashara')}
                  </h3>
                  <ul className="space-y-2">
                    {expert.commercialOffers.map((offer, i) => (
                      <li key={i} className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3">
                        {offer}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {Array.isArray(expert.workPhotos) && expert.workPhotos.length > 0 && (
                <div>
                  <h3 className="font-display font-bold text-sm text-[#0A2A5E] mb-2">
                    {tx(
                      lang,
                      'Photos de travaux vérifiés',
                      'Bafoto ya misala endimami',
                      'Verified work photos',
                      'Picha za kazi zilizothibitishwa'
                    )}{' '}
                    ({expert.workPhotos.length})
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {expert.workPhotos.map((src, i) => (
                      <img
                        key={i}
                        src={src}
                        alt={`${tx(lang, 'Travail', 'Mosala', 'Work', 'Kazi')} ${i + 1}`}
                        className="w-full h-28 object-cover rounded-xl border border-slate-200"
                      />
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h3 className="font-display font-bold text-sm text-[#0A2A5E] mb-2">
                  {tx(lang, 'Réalisations', 'Misala esalamaki', 'Completed Projects', 'Kazi Zilizokamilika')}
                </h3>
                {!Array.isArray(expert.realizations) || expert.realizations.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {tx(
                      lang,
                      'Aucune réalisation ajoutée pour le moment.',
                      'Mosala moko ebakisami naino te.',
                      'No projects added yet.',
                      'Hakuna kazi zilizoongezwa bado.'
                    )}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {expert.realizations.map((real) => (
                      <RealizationVisual key={real.id} title={real.title} commune={real.commune} />
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="font-display font-bold text-sm text-[#0A2A5E] mb-2">
                  {tx(lang, 'Avis Clients', 'Makanisi ya Basombi', 'Client Reviews', 'Maoni ya Wateja')} ({expertReviews.length})
                </h3>
                {expertReviews.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {tx(
                      lang,
                      'Aucun avis pour l’instant. Soyez le premier à noter cet expert.',
                      'Makanisi ezali te sikoyo. Zala moto ya liboso kopesa motuya na moyebi oyo.',
                      'No reviews yet. Be the first to rate this expert.',
                      'Hakuna maoni bado. Kuwa wa kwanza kumtathmini mtaalamu huyu.'
                    )}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {expertReviews.map((rev) => (
                      <div key={rev.id} className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/70">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">{rev.clientName}</span>
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-0.5 text-xs font-mono-num font-bold text-[#0A2A5E]">
                              <Star className="w-3.5 h-3.5 fill-[#FFC107] text-[#FFC107]" />
                              {rev.rating}/5
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setReportTarget({ type: 'review', id: rev.id });
                                setActivePanel('report');
                              }}
                              title={tx(lang, 'Signaler cet avis', 'Yebisa makanisi oyo', 'Report this review', 'Ripoti maoni haya')}
                              className="text-slate-400 hover:text-red-600 p-1"
                            >
                              <Flag className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">{rev.comment}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activePanel === 'quote' && (
            <form onSubmit={handleQuoteSubmit} className="space-y-3.5">
              <h3 className="font-display font-bold text-base text-[#0A2A5E]">
                {tx(lang, 'Demande de Devis Gratuit', 'Senga Ntalo Ofele', 'Free Quote Request', 'Ombi la Makadirio ya Bure')}
              </h3>
              {quoteMessage ? (
                <div className="p-4 rounded-2xl bg-[#00C2A8]/15 border border-[#00C2A8]/30 space-y-3">
                  <p className="text-sm font-semibold text-[#0A2A5E]">{quoteMessage}</p>
                  {hasCardPhone(expert.whatsapp || expert.phone) ? (
                    <a
                      href={waQuoteHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0A2A5E] text-white text-xs font-bold"
                    >
                      <MessageCircle className="w-4 h-4 text-[#00C2A8]" />
                      {tx(lang, 'Continuer sur WhatsApp', 'Koba na WhatsApp', 'Continue on WhatsApp', 'Endelea kwenye WhatsApp')}
                    </a>
                  ) : onStartConversation ? (
                    <button
                      type="button"
                      onClick={() => onStartConversation(expert)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0A2A5E] text-white text-xs font-bold"
                    >
                      <MessageSquareText className="w-4 h-4 text-[#00C2A8]" />
                      {tx(lang, 'Contacter via la plateforme', 'Solola na nzela ya plateforme', 'Contact via platform', 'Wasiliana kupitia jukwaa')}
                    </button>
                  ) : null}
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {tx(lang, 'Service demandé', 'Mosala osengi', 'Requested Service', 'Huduma Unayohitaji')}
                    </label>
                    <input
                      type="text"
                      required
                      value={service}
                      onChange={(e) => setService(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <DrcLocationFields
                    province={province}
                    commune={commune}
                    onChangeProvince={setProvince}
                    onChangeCommune={setCommune}
                  />

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {tx(lang, 'Adresse / Point de repère', 'Adresi / Esika ya elembo', 'Address / Landmark', 'Anwani / Alama ya Eneo')}
                    </label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder={tx(
                        lang,
                        'Ex. Avenue Libération, réf. arrêt...',
                        'Ndakisa: Avenue Libération, pene na arrêt...',
                        'E.g. Libération Avenue, near stop...',
                        'Mfano: Mtaa wa Libération, karibu na kituo...'
                      )}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {tx(lang, 'Détails du besoin', 'Bolimboli ya bosenga', 'Request details', 'Maelezo ya hitaji')}
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={details}
                      onChange={(e) => setDetails(e.target.value)}
                      placeholder={tx(
                        lang,
                        'Décrivez les travaux ou la prestation attendue...',
                        'Limbola mosala oyo olingi esalama...',
                        'Describe the work or service expected...',
                        'Eleza kazi au huduma inayotarajiwa...'
                      )}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {tx(lang, 'Date souhaitée', 'Mokolo olingi', 'Preferred date', 'Tarehe inayotarajiwa')}
                      </label>
                      <input
                        type="date"
                        value={desiredDate}
                        onChange={(e) => setDesiredDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {tx(lang, 'Budget estimé (CDF)', 'Mbongo oyebisi (CDF)', 'Estimated budget (CDF)', 'Bajeti inayokadiriwa (CDF)')}
                      </label>
                      <input
                        type="text"
                        value={budgetCdf}
                        onChange={(e) => setBudgetCdf(e.target.value)}
                        placeholder={tx(lang, 'Ex. 100 000 CDF', 'Ndakisa: 100 000 CDF', 'E.g. 100,000 CDF', 'Mfano: 100,000 CDF')}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {tx(lang, 'Photo (facultative)', 'Foto (soki olingi)', 'Photo (optional)', 'Picha (hiari)')}
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => setPhotoName(e.target.files?.[0]?.name || '')}
                        className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:bg-slate-100 file:text-slate-700"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={quoteLoading}
                    className="w-full min-h-[46px] rounded-xl bg-[#0A2A5E] text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#0D3678] disabled:opacity-60"
                  >
                    <Send className="w-4 h-4 text-[#00C2A8]" />
                    {quoteLoading
                      ? tx(lang, 'Envoi en cours...', 'Ezali kotinda...', 'Sending...', 'Inatuma...')
                      : currentUser
                        ? tx(
                            lang,
                            'Envoyer la Demande au Prestataire Actif',
                            'Tinda Senga epai ya Mosali oyo azali',
                            'Send Request to Active Provider',
                            'Tuma Ombi kwa Mtoa Huduma Aliye Hai'
                          )
                        : tx(
                            lang,
                            'Se connecter gratuitement pour envoyer',
                            'Kota ofele mpo na kotinda',
                            'Sign in for free to send',
                            'Ingia bure ili kutuma'
                          )}
                  </button>
                </>
              )}
            </form>
          )}

          {activePanel === 'review' && (
            <form onSubmit={handleReviewSubmit} className="space-y-4">
              <h3 className="font-display font-bold text-base text-[#0A2A5E]">
                {tx(lang, 'Noter cet expert (1 à 5 étoiles)', 'Pesa moyebi oyo minzoto (1 tii 5)', 'Rate this expert (1 to 5 stars)', 'Mpe mtaalamu huyu nyota (1 hadi 5)')}
              </h3>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    className="p-2 rounded-xl border border-slate-200 hover:border-[#FFC107]"
                    aria-label={`${n} ${tx(lang, 'étoile(s)', 'monzoto', 'star(s)', 'nyota')}`}
                  >
                    <Star className={`w-6 h-6 ${n <= rating ? 'fill-[#FFC107] text-[#FFC107]' : 'text-slate-300'}`} />
                  </button>
                ))}
                <span className="text-sm font-mono-num font-bold text-[#0A2A5E] ml-2">{rating}/5</span>
              </div>
              <textarea
                rows={3}
                required
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={tx(
                  lang,
                  'Partagez votre expérience avec cet expert à Kinshasa...',
                  'Kabola makambo omonaki na moyebi oyo na Kinshasa...',
                  'Share your experience with this expert in Kinshasa...',
                  'Shiriki uzoefu wako na mtaalamu huyu mjini Kinshasa...'
                )}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={reviewLoading}
                className="w-full min-h-[46px] rounded-xl bg-[#0A2A5E] text-white text-sm font-bold"
              >
                {reviewLoading
                  ? tx(lang, 'Publication...', 'Ezali kobimisa...', 'Publishing...', 'Inachapisha...')
                  : currentUser
                    ? tx(lang, 'Publier mon avis', 'Bimisa makanisi na ngai', 'Publish my review', 'Chapisha maoni yangu')
                    : tx(lang, 'Connectez-vous pour noter', 'Kota mpo na kopesa motuya', 'Sign in to rate', 'Ingia ili kukadiria')}
              </button>
            </form>
          )}

          {activePanel === 'report' && (
            <form onSubmit={handleReportSubmit} className="space-y-4">
              <h3 className="font-display font-bold text-base text-red-700">
                {reportTarget.type === 'review'
                  ? tx(lang, 'Signaler un avis abusif', 'Yebisa makanisi ya mabe', 'Report an abusive review', 'Ripoti maoni yasiyofaa')
                  : tx(lang, 'Signaler un problème avec ce profil', 'Yebisa likambo na kombo oyo', 'Report an issue with this profile', 'Ripoti tatizo kuhusu wasifu huu')}
              </h3>
              {reportDone ? (
                <div className="p-3.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold">
                  {tx(
                    lang,
                    'Signalement transmis à l’administrateur NAYOPRO. Merci de votre vigilance.',
                    'Liyebisi etindami epai ya mokambi ya NAYOPRO. Matondi mpo na bokebi na yo.',
                    'Report sent to the NAYOPRO administrator. Thank you for your vigilance.',
                    'Ripoti imetumwa kwa msimamizi wa NAYOPRO. Asante kwa umakini wako.'
                  )}
                </div>
              ) : (
                <>
                  <textarea
                    rows={3}
                    required
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder={tx(
                      lang,
                      'Expliquez la raison du signalement...',
                      'Limbola ntina ya liyebisi...',
                      'Explain the reason for the report...',
                      'Eleza sababu ya ripoti...'
                    )}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  <button
                    type="submit"
                    className="w-full min-h-[44px] rounded-xl bg-red-600 text-white text-sm font-bold"
                  >
                    {tx(lang, 'Envoyer le signalement à l’Admin', 'Tinda liyebisi epai ya Admin', 'Send report to Admin', 'Tuma ripoti kwa Msimamizi')}
                  </button>
                </>
              )}
            </form>
          )}
        </div>

        {/* Barre d'actions directe bas de fiche */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => setIsFollowed(toggleFollowId(expert.id))}
            className={`min-h-[46px] rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 border transition-colors ${
              isFollowed
                ? 'bg-pink-50 border-pink-300 text-pink-700'
                : 'bg-white border-slate-300 text-slate-800 hover:border-pink-400'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFollowed ? 'fill-pink-500 text-pink-500' : 'text-pink-500'}`} />
            {isFollowed ? tx(lang, 'Suivi ✓', 'Olandaki ✓', 'Following ✓', 'Unamfuata ✓') : tx(lang, 'Suivre', 'Landa', 'Follow', 'Fuata')}
          </button>
          {onStartConversation && (
            <button
              type="button"
              onClick={() => onStartConversation(expert)}
              className="min-h-[46px] rounded-xl bg-[#FFC107] text-[#0A2A5E] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:bg-[#ffca2c] transition-colors"
            >
              <MessageSquareText className="w-4 h-4" />
              {tx(lang, 'Discuter', 'Solola', 'Chat', 'Zungumza')}
            </button>
          )}
          {hasCardPhone(expert.whatsapp || expert.phone) ? (
            <>
              <a
                href={waQuoteHref}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[46px] rounded-xl bg-[#00C2A8] text-[#0A2A5E] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:bg-[#00d4b7] transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                {tx(lang, 'WhatsApp Devis', 'WhatsApp Ntalo', 'WhatsApp Quote', 'WhatsApp Makadirio')}
              </a>
              <a
                href={getContactGoUrl('provider', expert.id, 'tel', undefined, 'expert_detail')}
                className="min-h-[46px] rounded-xl bg-[#0A2A5E] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:bg-[#0D3678] transition-colors"
              >
                <Phone className="w-4 h-4 text-[#FFC107]" />
                {tx(lang, 'Appeler', 'Benga', 'Call', 'Piga Simu')}
              </a>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (onOpenQuoteFlow) {
                  onOpenQuoteFlow(expert);
                } else {
                  setActivePanel('quote');
                }
              }}
              className="col-span-2 min-h-[46px] rounded-xl bg-[#0A2A5E] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:bg-[#0D3678] transition-colors"
            >
              <Send className="w-4 h-4 text-[#00C2A8]" />
              {tx(lang, 'Contact via la plateforme', 'Boyokani na plateforme', 'Contact via platform', 'Wasiliana kupitia jukwaa')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
