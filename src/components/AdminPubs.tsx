import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  Camera,
  Download,
  ExternalLink,
  Handshake,
  Image as ImageIcon,
  Link2,
  Megaphone,
  Mic,
  Plus,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Square,
  Upload,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { api, buildWhatsAppLink } from '../lib/api.ts';
import { isHttpsStorageUrl } from '../lib/firestoreSync.ts';
import { formatViewsCountFr } from '../lib/geoZone.ts';
import { tx } from '../lib/i18n.tsx';
import { DEFAULT_OFFICIAL_SLOGAN, getCustomSlogan, saveCustomSlogan } from '../lib/adminLiveBridge.ts';
import { formatR32SuccessMessage, subscribeR32SloganOnline } from '../lib/r32SettingsSync.ts';
import {
  AUDIO_ONLY_INPUT_ACCEPT,
  DEFAULT_NAYO_AD_IMAGE,
  MAX_BILLBOARD_PHOTOS,
  PHOTO_ONLY_INPUT_ACCEPT,
  computeAdExpirationIso,
  formatExpirationDateFr,
  isBillboardAdExpired,
  stopActiveAdAudio,
} from '../lib/mediaUpload.ts';
import { POSTER_DIMENSIONS, POSTER_TEMPLATES } from '../lib/posterGenerator.ts';
import { getAdExactViews, getAdExactVoirClicks, getAdExactWhatsappClicks } from '../lib/pubViews.ts';
import { sanitizeSafeHttpUrl } from '../lib/security.ts';
import { BusyLabel } from '../lib/useActionLock.ts';
import { compressImageFile } from '../lib/v5Assets.ts';
import type {
  AdDurationUnit,
  AdPresetSoundName,
  BillboardAd,
  PartnerItem,
  PartnerPricingPlan,
  PartnerStatus,
} from '../types.ts';
import { AdminImpactDashboardPanel } from './AdminImpactDashboardPanel.tsx';
import { AdminSecretZonesSelector } from './AdminZones.tsx';
import {
  type AdminCoreContext,
  formatDateTimeFr,
} from './admin/AdminShared.ts';
import type {
  AdminAdsController,
  AdminOpsCatalogController,
} from './admin/useAdminOpsCatalog.ts';

interface AdminPubsProps {
  core: AdminCoreContext;
  ads: AdminAdsController;
  ops: AdminOpsCatalogController;
}

export const AdminPubs: React.FC<AdminPubsProps> = ({ core, ads, ops }) => {
  const {
    lang,
    data,
    menu,
    matchesSearch,
    setActionNotice,
    loadOverview,
    onDataChanged,
    adminStatusReport,
    setAdminStatusReport,
    runLocked,
    isLocked,
  } = core;

  const {
    selectedPhotos,
    selectedVideoFile,
    adLien,
    setAdLien,
    adSoundChoice,
    setAdSoundChoice,
    selectedAudioFile,
    setSelectedAudioFile,
    selectedAudioDurationSec,
    setSelectedAudioDurationSec,
    adAudioError,
    setAdAudioError,
    selectedPresetSound,
    setSelectedPresetSound,
    voiceRecorderTarget,
    isRecordingVoice,
    voiceRecordingSeconds,
    voiceMicError,
    setVoiceMicError,
    recordedVoiceFile,
    recordedVoiceDurationSec,
    recordedVoiceKept,
    setRecordedVoiceKept,
    isPlayingVoicePreview,
    adHasExpiration,
    setAdHasExpiration,
    adDurationNumber,
    setAdDurationNumber,
    adDurationUnit,
    setAdDurationUnit,
    extendingAdId,
    setExtendingAdId,
    extendNombreInput,
    setExtendNombreInput,
    extendUniteInput,
    setExtendUniteInput,
    extendingAdBusy,
    setPreviewAdAudioPlaying,
    loadingEditAdId,
    savingEditAd,
    adFormError,
    setAdFormError,
    adFormSuccess,
    setAdFormSuccess,
    adListFilter,
    setAdListFilter,
    refreshingAds,
    adTitle,
    setAdTitle,
    adDesc,
    setAdDesc,
    adPriceLabel,
    setAdPriceLabel,
    adNomSociete,
    setAdNomSociete,
    adVideoError,
    setAdVideoError,
    adUploadProgress,
    adUploading,
    adUploadLabel,
    checkingAdminStatus,
    resettingAdminCache,
    adsSubTab,
    setAdsSubTab,
    adZoneSecrete,
    setAdZoneSecrete,
    adContinentSecret,
    setAdContinentSecret,
    adProvinceSecrete,
    setAdProvinceSecrete,
    adAllProvinces,
    setAdAllProvinces,
    adPaysSecret,
    setAdPaysSecret,
    adVilleSecrete,
    setAdVilleSecrete,
    adWhatsapp,
    setAdWhatsapp,
    showCreateAdForm,
    setShowCreateAdForm,
    creatingAd,
    editingAd,
    setEditingAd,
    setPreviewAdModal,
    setPreviewAdCarouselIdx,
    handleCheckAdminStatus,
    handleResetAdminCacheAndReconnect,
    removeSingleSelectedPhoto,
    handleSelectMultiplePhotos,
    resetVoiceRecordingState,
    stopVoiceRecording,
    startVoiceRecording,
    togglePlayRecordedVoice,
    playPresetSample,
    handleSelectAudioMp3,
    closeEditingAd,
    handleSelectSingleVideo,
    handleEditAddPhotos,
    handleEditSelectVideo,
    mergedAdminAds,
    allAdComments,
    externalAds,
    accountAds,
    filteredAdminAds,
    handleRefreshAdsList,
    handleCreateAdSubmit,
    handleStartEditAd,
    handleAdAction,
    handleExtendAdDurationSubmit,
    handleSaveEditAd,
    handleDeleteAd,
  } = ads;

  const {
    newPartnerName,
    setNewPartnerName,
    newPartnerSubtitle,
    setNewPartnerSubtitle,
    newPartnerWhatsapp,
    setNewPartnerWhatsapp,
    newPartnerUrl,
    setNewPartnerUrl,
    newPartnerStart,
    setNewPartnerStart,
    newPartnerEnd,
    setNewPartnerEnd,
    newPartnerPlan,
    setNewPartnerPlan,
    newPartnerPriceCdf,
    setNewPartnerPriceCdf,
    newPartnerLogo,
    setNewPartnerLogo,
    savingPartner,
    editingPartner,
    setEditingPartner,
    setReplacePartnerTarget,
    setReplaceName,
    setReplaceSubtitle,
    setReplaceWhatsapp,
    setReplaceUrl,
    setReplaceLogo,
    problemFilter,
    setProblemFilter,
    problemAssignSelections,
    setProblemAssignSelections,
    setProblemZoomPhoto,
    posterCanvasRef,
    posterTemplate,
    setPosterTemplate,
    posterFormat,
    setPosterFormat,
    posterTitle,
    setPosterTitle,
    posterSubtitle,
    setPosterSubtitle,
    posterPriceLabel,
    setPosterPriceLabel,
    posterWhatsapp,
    setPosterWhatsapp,
    posterMatricule,
    setPosterMatricule,
    posterPhotoDataUrl,
    setPosterPhotoDataUrl,
    posterPreviewUrl,
    posterBusy,
    handleCreatePartnerSubmit,
    handleUpdatePartnerSubmit,
    handleTogglePartnerPause,
    handleDeletePartner,
    handleProblemRequestAction,
    handleDownloadPosterPng,
    handleSavePoster,
  } = ops;

  const isAdExternal = (a: BillboardAd) =>
    a.adType === 'externe' || a.type === 'externe' || a.transactionRef === 'EXTERNE-DIRECT';

  const [pubsSloganInput, setPubsSloganInput] = React.useState<string>(() => getCustomSlogan());
  const [pubsSloganSavedNotice, setPubsSloganSavedNotice] = React.useState<string | null>(null);
  const isEditingPubsSloganRef = React.useRef(false);

  React.useEffect(() => {
    const handleSloganUpdated = () => {
      if (isEditingPubsSloganRef.current) return;
      setPubsSloganInput(getCustomSlogan());
    };
    window.addEventListener('nayopro_slogan_updated', handleSloganUpdated);
    window.addEventListener('storage', handleSloganUpdated);
    const unsubSlogan = subscribeR32SloganOnline((cfg) => {
      if (isEditingPubsSloganRef.current) return;
      setPubsSloganInput(cfg.slogan);
    });
    return () => {
      window.removeEventListener('nayopro_slogan_updated', handleSloganUpdated);
      window.removeEventListener('storage', handleSloganUpdated);
      unsubSlogan();
    };
  }, []);

  if (!data) return null;

  const handleSavePubsSlogan = async () => {
    const clean = (pubsSloganInput || '').trim() || DEFAULT_OFFICIAL_SLOGAN;
    try {
      const res = await api.updateR32Setting('slogan_defilant', { slogan: clean });
      const okMsg = formatR32SuccessMessage(`Slogan « ${clean} »`, res);
      isEditingPubsSloganRef.current = false;
      saveCustomSlogan(clean);
      setPubsSloganInput(clean);
      setPubsSloganSavedNotice(okMsg);
      setActionNotice(okMsg);
      setTimeout(() => setPubsSloganSavedNotice(null), 5000);
    } catch (err) {
      core.notifyError(err, 'Échec enregistrement slogan dans Firestore.');
    }
  };

  return (
    <>
      {/* ================================================================ */}
      {/* MENU 8 : PANNEAU PUBLICITAIRE — MULTI-MÉDIA, SON, 5 ZONES        */}
      {/* ================================================================ */}
      {menu === 'ads' && (
        <div className="space-y-6">
          {/* BLOC SLOGAN DÉFILANT TOUT EN HAUT */}
          <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 sm:p-6 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-extrabold text-[#00C2A8] uppercase tracking-wider">
                  {tx(lang, 'Accueil Public & Image de Marque', 'Biso na biso & Elilingi ya Marque', 'Public Homepage & Branding')}
                </p>
                <h3 className="font-display font-extrabold text-xl text-[#071A3E]">
                  Slogan défilant
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {tx(
                    lang,
                    "Slogan affiché en boucle continue sur l'accueil public de NAYOPRO. Modifiez et enregistrez sans toucher au code.",
                    "Slogan oyo ezali koleka na liboso ya NAYOPRO. Bongola mpe bomba kozanga kosimba code.",
                    "Tagline displayed continuously on NAYOPRO public homepage. Edit and save without touching code."
                  )}
                </p>
              </div>
              <span className="px-3 py-1 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 text-xs font-extrabold">
                {tx(lang, 'Boucle continue V9', 'Koleka kozanga kokata V9', 'Continuous loop V9')}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              <input
                type="text"
                value={pubsSloganInput}
                onChange={(e) => {
                  isEditingPubsSloganRef.current = true;
                  setPubsSloganInput(e.target.value);
                }}
                placeholder="L'EXPERTISE SANS FRONTIÈRES"
                aria-label="Slogan défilant"
                className="flex-1 rounded-xl border-2 border-slate-300 px-4 py-2.5 text-sm sm:text-base font-bold text-slate-900 focus:outline-none focus:border-[#00C2A8] bg-slate-50 focus:bg-white"
              />
              <button
                type="button"
                onClick={() => void handleSavePubsSlogan()}
                className="px-6 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-[#00a892] text-[#071A3E] font-black text-sm sm:text-base transition-colors whitespace-nowrap shadow-xs"
              >
                Enregistrer le slogan
              </button>
            </div>

            {pubsSloganSavedNotice && (
              <p className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
                ✓ {pubsSloganSavedNotice}
              </p>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div>
              <h2 className="font-display font-bold text-lg text-[#071A3E] flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-[#00C2A8]" />
                {tx(lang, '8. Gestion Panneau Publicitaire', '8. Boyangeli Panneau Publicitaire', '8. Billboard Management', '8. Usimamizi wa Mabango')}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {mergedAdminAds.length} pub(s) dans publicites (synchronisées avec Accueil &amp; TV Veille).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAdsSubTab('list')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-colors ${
                  adsSubTab === 'list'
                    ? 'bg-[#071A3E] text-[#FFC107]'
                    : 'bg-slate-100 text-[#071A3E] hover:bg-slate-200'
                }`}
              >
                <Megaphone className="w-4 h-4" />
                <span>Campagnes ({mergedAdminAds.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setAdsSubTab('impact')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-colors ${
                  adsSubTab === 'impact'
                    ? 'bg-[#071A3E] text-[#00C2A8]'
                    : 'bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>IMPACT DES PUBS</span>
              </button>
              <button
                type="button"
                onClick={() => void handleRefreshAdsList()}
                disabled={refreshingAds}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs sm:text-sm font-black shadow-sm transition-transform active:scale-95"
              >
                <RefreshCw className={`w-4 h-4 text-[#FFC107] ${refreshingAds ? 'animate-spin' : ''}`} />
                <span>Actualiser</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCheckAdminStatus()}
                disabled={checkingAdminStatus}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-[#071A3E] border border-amber-300 text-xs sm:text-sm font-black shadow-xs transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-[#071A3E]" />
                <span>{checkingAdminStatus ? 'Vérification...' : 'Vérifier mon statut Admin'}</span>
              </button>
              {adsSubTab === 'list' && (
                <button
                  type="button"
                  onClick={() => setShowCreateAdForm((prev) => !prev)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-[#00d4b7] text-[#071A3E] text-xs sm:text-sm font-black whitespace-nowrap shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>{showCreateAdForm ? 'Masquer Formulaire' : 'Nouvelle Pub'}</span>
                </button>
              )}
            </div>
          </div>

          {adminStatusReport && (
            <div className="p-4 rounded-2xl bg-slate-50 border-2 border-[#071A3E]/20 text-xs sm:text-sm space-y-2.5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-black text-[#071A3E]">
                  <ShieldCheck className={`w-4 h-4 ${adminStatusReport.isFounder && adminStatusReport.tokenFresh ? 'text-emerald-600' : 'text-red-600'}`} />
                  <span>Statut Admin Firebase</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAdminStatusReport(null)}
                  aria-label="Fermer"
                  className="text-slate-500 hover:text-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <div className="font-bold text-slate-500">Email connecté</div>
                  <div className="font-black text-[#071A3E] break-all">
                    {adminStatusReport.email || 'Non connecté à Google'}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <div className="font-bold text-slate-500">UID Firebase</div>
                  <div className="font-mono font-black text-[#071A3E] break-all">
                    {adminStatusReport.uid || '—'}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <div className="font-bold text-slate-500">Rôle</div>
                  <div className="font-black text-[#071A3E]">
                    {adminStatusReport.roleLabel}
                    {adminStatusReport.roles.length > 0 && (
                      <span className="block text-[11px] font-semibold text-emerald-700">
                        ({adminStatusReport.roles.join(', ')})
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                <span>
                  Token actuel :{' '}
                  <strong className={adminStatusReport.tokenFresh ? 'text-emerald-700' : 'text-red-700'}>
                    {adminStatusReport.tokenFresh ? 'Valide & rafraîchi' : 'Absent / expiré'}
                  </strong>
                  {' · '}Firestore <code>admins/{'{uid}'}</code> :{' '}
                  <strong className={adminStatusReport.firestoreAdminDocExists ? 'text-emerald-700' : 'text-amber-700'}>
                    {adminStatusReport.firestoreAdminDocExists ? 'Créé' : 'Non détecté'}
                  </strong>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCheckAdminStatus()}
                    disabled={checkingAdminStatus}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-[#071A3E] font-black"
                  >
                    {checkingAdminStatus ? 'Actualisation...' : 'Actualiser'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResetAdminCacheAndReconnect()}
                    disabled={resettingAdminCache}
                    className="px-3 py-1.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] font-black"
                  >
                    {resettingAdminCache ? 'Reconnexion...' : 'Vider le cache & Reconnecter Admin'}
                  </button>
                </div>
              </div>
              {adminStatusReport.firestoreCheckError && (
                <p className="text-xs font-bold text-red-700">{adminStatusReport.firestoreCheckError}</p>
              )}
            </div>
          )}

          {adsSubTab === 'impact' ? (
            <AdminImpactDashboardPanel />
          ) : (
            <>
          {/* UN SEUL MESSAGE À LA FOIS POUR TOUTE ACTION DU PANNEAU PUBLICITAIRE */}
          {(adFormError || adVideoError || adAudioError) ? (
            <div role="alert" className="p-3.5 rounded-2xl bg-red-50 border-2 border-red-500 text-xs sm:text-sm font-black text-red-700 flex flex-wrap items-center justify-between gap-3">
              <span>{adFormError || adVideoError || adAudioError}</span>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleResetAdminCacheAndReconnect()}
                  disabled={resettingAdminCache}
                  className="px-3 py-1.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] text-xs font-black whitespace-nowrap"
                >
                  {resettingAdminCache ? 'Reconnexion...' : 'Vider le cache & Reconnecter Admin'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdFormError(null);
                    setAdVideoError(null);
                    setAdAudioError(null);
                  }}
                  aria-label="Fermer"
                  className="text-red-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : adFormSuccess ? (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-500 text-xs sm:text-sm font-black text-emerald-800 flex items-center justify-between gap-3">
              <span>{adFormSuccess}</span>
              <button type="button" onClick={() => setAdFormSuccess(null)} aria-label="Fermer" className="text-emerald-800">
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : null}

          {/* 1 SEUL FORMULAIRE COMPLET : Titre, Description, Téléphone, Lien, Prix, Photos (max 5), Vidéo, Son/Voix, Durée, Publier */}
          {showCreateAdForm && (
            <form onSubmit={handleCreateAdSubmit} className="bg-white rounded-2xl border-2 border-slate-200 p-5 space-y-4 shadow-sm">

              {/* 1. CHAMPS PRINCIPAUX */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-black text-[#071A3E] mb-1">
                    Titre de la pub <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={adTitle}
                    onChange={(e) => {
                      setAdTitle(e.target.value);
                      if (adFormError) setAdFormError(null);
                    }}
                    placeholder="Ex : Promo Spéciale, Shopping Ladies..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm font-semibold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Description</label>
                  <input
                    type="text"
                    value={adDesc}
                    onChange={(e) => setAdDesc(e.target.value)}
                    placeholder="Courte description affichée sur la pub..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Téléphone</label>
                  <input
                    type="text"
                    value={adWhatsapp}
                    onChange={(e) => setAdWhatsapp(e.target.value)}
                    placeholder="Ex : +243 853 596 856"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Lien du client (optionnel)
                  </label>
                  <div className="relative flex items-center">
                    <Link2 className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                    <input
                      type="text"
                      value={adLien}
                      onChange={(e) => setAdLien(e.target.value)}
                      placeholder="Ex : https://monsite.com ou https://wa.me/243..."
                      className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2.5 text-xs sm:text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nom / Entreprise (optionnel)</label>
                  <input
                    type="text"
                    value={adNomSociete}
                    onChange={(e) => setAdNomSociete(e.target.value)}
                    placeholder="Ex : Vodacom, Marché des Ladies..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Prix (optionnel)</label>
                  <input
                    type="text"
                    value={adPriceLabel}
                    onChange={(e) => setAdPriceLabel(e.target.value)}
                    placeholder="Ex : 25 000 CDF"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm"
                  />
                </div>
              </div>

              {/* 2. PHOTOS MULTIPLES (MAX 5, 50 MO) & 3. VIDÉO (1 MAX, 500 MO, 5 MIN) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-black text-[#071A3E]">
                    <span>Photos ({selectedPhotos.length}/{MAX_BILLBOARD_PHOTOS})</span>
                    <span className="text-[11px] font-semibold text-slate-500">Max 50 Mo / photo</span>
                  </div>
                  <label className={`inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs sm:text-sm font-black cursor-pointer ${selectedPhotos.length >= MAX_BILLBOARD_PHOTOS ? 'opacity-50 pointer-events-none' : ''}`}>
                    <Camera className="w-4 h-4 text-[#FFC107]" />
                    <span>[ Choisir des photos (max 5) ]</span>
                    <input
                      type="file"
                      accept={PHOTO_ONLY_INPUT_ACCEPT}
                      multiple
                      disabled={creatingAd || selectedPhotos.length >= MAX_BILLBOARD_PHOTOS}
                      className="hidden"
                      onChange={(e) => {
                        void handleSelectMultiplePhotos(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {selectedPhotos.length > 0 && (
                    <div className="flex flex-wrap gap-2.5 pt-1">
                      {selectedPhotos.map((p, idx) => (
                        <div key={p.id} className="relative w-[100px] h-[100px] shrink-0">
                          {p.previewUrl ? (
                            <img
                              src={p.previewUrl}
                              alt={`Photo ${idx + 1}`}
                              className="w-[100px] h-[100px] object-cover rounded-xl border-2 border-[#00C2A8]"
                            />
                          ) : (
                            <div className="w-[100px] h-[100px] rounded-xl border-2 border-[#00C2A8] bg-white flex items-center justify-center text-[10px] font-bold text-[#071A3E] p-1 text-center">
                              {p.file.name}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => removeSingleSelectedPhoto(p.id)}
                            disabled={creatingAd}
                            aria-label={`Retirer photo ${idx + 1}`}
                            className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-red-600 text-white font-black text-xs flex items-center justify-center shadow cursor-pointer"
                          >
                            X
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-black text-[#071A3E]">
                    <span>Vidéo (1 max)</span>
                    <span className="text-[11px] font-semibold text-slate-500">500 Mo max · 5 min max</span>
                  </div>
                  <label className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-black cursor-pointer">
                    <Video className="w-4 h-4 text-[#FFC107]" />
                    <span>[ Choisir une vidéo ]</span>
                    <input
                      type="file"
                      accept="video/*"
                      disabled={creatingAd}
                      className="hidden"
                      onChange={(e) => {
                        void handleSelectSingleVideo(e.target.files?.[0] || null);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {selectedVideoFile && (
                    <div className="p-2.5 rounded-xl bg-white border border-blue-200 flex items-center justify-between gap-2 text-xs font-bold text-[#071A3E]">
                      <span className="truncate">
                        🎥 {selectedVideoFile.name} - {(selectedVideoFile.size / (1024 * 1024)).toFixed(1)} Mo
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleSelectSingleVideo(null)}
                        disabled={creatingAd}
                        className="p-1 rounded-lg bg-red-100 text-red-700 shrink-0"
                        aria-label="Retirer la vidéo"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* 4. SECTION SON / MUSIQUE / CHANSON / VOIX DU BOSS */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-black text-[#071A3E] flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-[#00C2A8]" />
                    <span>SON (optionnel : Voix, Musique MP3 ou Son prêt)</span>
                  </p>
                  {adSoundChoice !== 'vide' && (
                    <button
                      type="button"
                      onClick={() => {
                        setAdSoundChoice('vide');
                        setSelectedAudioFile(null);
                        setSelectedAudioDurationSec(0);
                        setSelectedPresetSound('Aucun');
                        setAdAudioError(null);
                        resetVoiceRecordingState();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-[11px]"
                    >
                      Aucun son
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={creatingAd}
                    onClick={() => {
                      setAdSoundChoice('voix_boss');
                      setAdAudioError(null);
                      setVoiceMicError(null);
                    }}
                    className={`px-3 py-2.5 rounded-xl font-black flex items-center justify-center gap-1.5 border-2 transition-colors ${
                      adSoundChoice === 'voix_boss'
                        ? 'bg-[#071A3E] text-white border-[#071A3E]'
                        : 'bg-white text-[#071A3E] border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <Mic className="w-4 h-4 text-[#FFC107]" />
                    <span>[ 🎤 Enregistrer ma voix ]</span>
                  </button>

                  <label
                    className={`px-3 py-2.5 rounded-xl font-black flex items-center justify-center gap-1.5 border-2 cursor-pointer transition-colors ${
                      adSoundChoice === 'musique'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-[#071A3E] border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <Volume2 className="w-4 h-4 text-[#00C2A8]" />
                    <span>[ Choisir MP3 - 10 Mo / 60s ]</span>
                    <input
                      type="file"
                      accept={AUDIO_ONLY_INPUT_ACCEPT}
                      disabled={creatingAd}
                      className="hidden"
                      onChange={(e) => {
                        void handleSelectAudioMp3(e.target.files?.[0] || null, 'create');
                        e.target.value = '';
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    disabled={creatingAd}
                    onClick={() => {
                      setAdSoundChoice('son_pret');
                      setAdAudioError(null);
                    }}
                    className={`px-3 py-2.5 rounded-xl font-black flex items-center justify-center gap-1.5 border-2 transition-colors ${
                      adSoundChoice === 'son_pret'
                        ? 'bg-amber-500 text-[#071A3E] border-amber-600'
                        : 'bg-white text-[#071A3E] border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>[ Son prêt : Promo / Urgent / Fête ]</span>
                  </button>
                </div>

                {voiceMicError && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-400 font-bold text-amber-900">
                    {voiceMicError}
                  </div>
                )}

                {adSoundChoice === 'voix_boss' && (
                  <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2.5">
                    {!isRecordingVoice && !recordedVoiceFile && (
                      <button
                        type="button"
                        disabled={creatingAd}
                        onClick={() => void startVoiceRecording('create')}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black"
                      >
                        <Mic className="w-4 h-4" />
                        <span>[ 🎤 Enregistrer ] (max 60 sec)</span>
                      </button>
                    )}

                    {isRecordingVoice && voiceRecorderTarget === 'create' && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 font-black text-red-700">
                          <span className="w-3 h-3 rounded-full bg-red-600 animate-ping" />
                          <span>
                            Enregistrement en cours... 00:{String(voiceRecordingSeconds).padStart(2, '0')} / 01:00
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={stopVoiceRecording}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#071A3E] text-white font-black"
                        >
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>[ Stop ]</span>
                        </button>
                      </div>
                    )}

                    {!isRecordingVoice && recordedVoiceFile && voiceRecorderTarget === 'create' && (
                      <div className="space-y-2">
                        {recordedVoiceKept ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-400 font-black text-emerald-900">
                            <span>✅ Voix gardée : {recordedVoiceDurationSec} sec</span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={togglePlayRecordedVoice}
                                className="px-3 py-1 rounded-lg bg-[#071A3E] text-white font-bold text-[11px]"
                              >
                                {isPlayingVoicePreview ? '[ ⏸ Stop ]' : '[ ▶ Écouter ]'}
                              </button>
                              <button
                                type="button"
                                onClick={resetVoiceRecordingState}
                                className="px-2.5 py-1 rounded-lg bg-red-100 text-red-700 font-bold text-[11px]"
                              >
                                X
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#071A3E]">
                              Durée enregistrée : {recordedVoiceDurationSec} sec
                            </span>
                            <button
                              type="button"
                              onClick={togglePlayRecordedVoice}
                              className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-[#071A3E] font-black"
                            >
                              {isPlayingVoicePreview ? '[ ⏸ Stop ]' : '[ ▶ Écouter ]'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void startVoiceRecording('create')}
                              className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-black"
                            >
                              [ 🔄 Recommencer ]
                            </button>
                            <button
                              type="button"
                              onClick={() => setRecordedVoiceKept(true)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black"
                            >
                              [ ✅ Garder ma voix ]
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {adSoundChoice === 'musique' && selectedAudioFile && (
                  <div className="p-2.5 rounded-xl bg-white border border-emerald-300 flex items-center justify-between gap-2 font-bold text-emerald-900">
                    <span className="truncate">
                      🔊 Musique gardée : {selectedAudioFile.name} - {(selectedAudioFile.size / (1024 * 1024)).toFixed(2)} Mo - {selectedAudioDurationSec} sec
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAudioFile(null);
                        setSelectedAudioDurationSec(0);
                        setAdSoundChoice('vide');
                      }}
                      className="p-1 rounded-lg bg-red-100 text-red-700 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {adSoundChoice === 'son_pret' && (
                  <div className="p-3 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#071A3E]">Choisir un son prêt :</span>
                    {(['Promo', 'Urgent', 'Fête', 'Aucun'] as const).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setSelectedPresetSound(preset);
                          if (preset !== 'Aucun') playPresetSample(preset);
                        }}
                        className={`px-3 py-1.5 rounded-xl font-black border ${
                          selectedPresetSound === preset
                            ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                            : 'bg-slate-100 text-slate-700 border-slate-300'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 4B. ZONE SECRÈTE DE DIFFUSION (ADMIN UNIQUEMENT — INVISIBLE AU PUBLIC) */}
              <AdminSecretZonesSelector
                mode="create"
                zoneSecrete={adZoneSecrete}
                setZoneSecrete={setAdZoneSecrete}
                continentSecret={adContinentSecret}
                setContinentSecret={setAdContinentSecret}
                paysSecret={adPaysSecret}
                setPaysSecret={setAdPaysSecret}
                provinceSecrete={adProvinceSecrete}
                setProvinceSecrete={setAdProvinceSecrete}
                allProvinces={adAllProvinces}
                setAllProvinces={setAdAllProvinces}
                villeSecrete={adVilleSecrete}
                setVilleSecrete={setAdVilleSecrete}
              />

              {/* 5. SECTION DURÉE / EXPIRATION */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <label className="inline-flex items-center gap-2.5 font-black text-[#071A3E] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={adHasExpiration}
                    onChange={(e) => setAdHasExpiration(e.target.checked)}
                    className="w-4 h-4 accent-[#071A3E]"
                  />
                  <span>Activer une durée pour cette publication</span>
                </label>

                {adHasExpiration ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                      <label className="font-bold text-slate-700">Nombre :</label>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={adDurationNumber}
                        onChange={(e) => setAdDurationNumber(e.target.value)}
                        className="w-20 rounded-xl border border-slate-300 bg-white px-3 py-2 font-black text-center"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="font-bold text-slate-700">Unité :</label>
                      <select
                        value={adDurationUnit}
                        onChange={(e) => setAdDurationUnit(e.target.value as AdDurationUnit)}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                      >
                        <option value="Heures">Heures</option>
                        <option value="Jours">Jours</option>
                        <option value="Semaines">Semaines</option>
                        <option value="Mois">Mois</option>
                        <option value="Année">Année</option>
                      </select>
                    </div>
                    <span className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-900 font-black">
                      Expire le : {formatExpirationDateFr(computeAdExpirationIso(new Date(), Number(adDurationNumber) || 1, adDurationUnit))}
                    </span>
                  </div>
                ) : (
                  <p className="text-slate-500 font-semibold">
                    Permanent : la publication et sa vidéo restent pour toujours dans Firestore jusqu&apos;à suppression manuelle par l&apos;administrateur.
                  </p>
                )}
              </div>

              {(adUploading || adUploadProgress !== null) && (
                <div className="p-3 rounded-xl bg-sky-50 border-2 border-sky-400 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#071A3E]">
                    <span>{adUploadLabel || `Envoi en cours : ${adUploadProgress ?? 0}%`}</span>
                    <span className="font-mono-num text-sm">{adUploadProgress ?? 0}%</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-[#00C2A8] transition-all duration-150"
                      style={{ width: `${Math.max(4, adUploadProgress ?? 0)}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={creatingAd}
                  className="px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black whitespace-nowrap shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {creatingAd ? 'Envoi en cours...' : '[ PUBLIER LA PUB ]'}
                </button>
              </div>
            </form>
          )}

          {editingAd && (() => {
            const totalEditPhotos = editingAd.keptImageUrls.length + editingAd.newPhotoItems.length;
            return (
              <form onSubmit={handleSaveEditAd} className="bg-amber-50 border-2 border-[#071A3E] rounded-2xl p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-extrabold text-[#071A3E]">
                    {tx(lang, 'Modifier la Publicité', 'Bongola Pub', 'Edit Ad', 'Hariri Tangazo')} : {editingAd.title}
                  </p>
                  <button type="button" onClick={closeEditingAd} aria-label="Fermer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={editingAd.title}
                    onChange={(e) => setEditingAd({ ...editingAd, title: e.target.value })}
                    placeholder={tx(lang, 'Titre', 'Motó ya likambo', 'Title', 'Kichwa')}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <input
                    type="text"
                    value={editingAd.priceLabel}
                    onChange={(e) => setEditingAd({ ...editingAd, priceLabel: e.target.value })}
                    placeholder={tx(lang, 'Prix / Offre', 'Ntalo / Offre', 'Price / Offer', 'Bei / Ofa')}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <input
                    type="text"
                    value={editingAd.whatsappLink}
                    onChange={(e) => setEditingAd({ ...editingAd, whatsappLink: e.target.value })}
                    placeholder={tx(lang, 'Numéro / Lien WhatsApp', 'Nimero WhatsApp', 'WhatsApp Link', 'Kiungo WhatsApp')}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <input
                    type="text"
                    value={editingAd.description}
                    onChange={(e) => setEditingAd({ ...editingAd, description: e.target.value })}
                    placeholder={tx(lang, 'Description', 'Ndimbola', 'Description', 'Maelezo')}
                    className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <input
                    type="text"
                    value={editingAd.lien}
                    onChange={(e) => setEditingAd({ ...editingAd, lien: e.target.value })}
                    placeholder="Lien du client (https://...)"
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <select
                    value={editingAd.status}
                    onChange={(e) => setEditingAd({ ...editingAd, status: e.target.value as BillboardAd['status'] })}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold text-[#071A3E]"
                  >
                    <option value="ACTIVE">Statut : ACTIVE</option>
                    <option value="EN PAUSE">Statut : EN PAUSE / DÉSACTIVÉE</option>
                    <option value="SUSPENDUE">Statut : SUSPENDUE / BLOQUÉE</option>
                    <option value="TERMINÉE">Statut : TERMINÉE</option>
                    <option value="REFUSÉE">Statut : REFUSÉE</option>
                  </select>
                </div>

                {/* MÉDIAS LÉGERS POUR MODIFICATION : miniatures 100px max + texte vidéo sans <video> */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#071A3E]">
                        Photos ({totalEditPhotos}/{MAX_BILLBOARD_PHOTOS})
                      </span>
                      <label className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold cursor-pointer ${totalEditPhotos >= MAX_BILLBOARD_PHOTOS ? 'opacity-50 pointer-events-none' : ''}`}>
                        <Camera className="w-3.5 h-3.5 text-[#FFC107]" />
                        <span>Ajouter photo(s)</span>
                        <input
                          type="file"
                          accept={PHOTO_ONLY_INPUT_ACCEPT}
                          multiple
                          disabled={savingEditAd || totalEditPhotos >= MAX_BILLBOARD_PHOTOS}
                          className="hidden"
                          onChange={(e) => {
                            void handleEditAddPhotos(e.target.files);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {editingAd.keptImageUrls.map((url, idx) => (
                        <div key={`${url}-${idx}`} className="relative w-[100px] h-[100px] shrink-0">
                          {isHttpsStorageUrl(url) || url.length <= 120_000 ? (
                            <img
                              src={url}
                              alt={`Photo ${idx + 1}`}
                              className="w-[100px] h-[100px] object-cover rounded-xl border border-slate-300"
                            />
                          ) : (
                            <div className="w-[100px] h-[100px] rounded-xl bg-slate-100 border border-slate-300 flex items-center justify-center text-[10px] font-bold p-1 text-center">
                              Image actuelle gardée
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setEditingAd((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      keptImageUrls: prev.keptImageUrls.filter((_, i) => i !== idx),
                                    }
                                  : prev
                              )
                            }
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white font-black text-[10px] flex items-center justify-center"
                          >
                            X
                          </button>
                        </div>
                      ))}
                      {editingAd.newPhotoItems.map((p, idx) => (
                        <div key={p.id} className="relative w-[100px] h-[100px] shrink-0">
                          {p.previewUrl ? (
                            <img
                              src={p.previewUrl}
                              alt={`Nouvelle ${idx + 1}`}
                              className="w-[100px] h-[100px] object-cover rounded-xl border-2 border-[#00C2A8]"
                            />
                          ) : (
                            <div className="w-[100px] h-[100px] rounded-xl bg-slate-100 border-2 border-[#00C2A8] flex items-center justify-center text-[10px] font-bold p-1 text-center">
                              {p.file.name}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                URL.revokeObjectURL(p.previewUrl);
                              } catch {}
                              setEditingAd((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      newPhotoItems: prev.newPhotoItems.filter((item) => item.id !== p.id),
                                    }
                                  : prev
                              );
                            }}
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white font-black text-[10px] flex items-center justify-center"
                          >
                            X
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                    <div className="font-bold text-[#071A3E] truncate">
                      {editingAd.newVideoFile
                        ? `🎥 ${editingAd.newVideoFile.name} (${(editingAd.newVideoFile.size / (1024 * 1024)).toFixed(1)} Mo)`
                        : !editingAd.removeVideo && editingAd.existingVideoName
                          ? `🎥 ${editingAd.existingVideoName}`
                          : 'Aucune vidéo'}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold cursor-pointer">
                        <Video className="w-3.5 h-3.5 text-[#FFC107]" />
                        <span>Choisir une vidéo (500 Mo max · 5 min)</span>
                        <input
                          type="file"
                          accept="video/*"
                          disabled={savingEditAd}
                          className="hidden"
                          onChange={(e) => {
                            void handleEditSelectVideo(e.target.files?.[0] || null);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {(editingAd.newVideoFile || (!editingAd.removeVideo && editingAd.existingVideoUrl)) && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingAd((prev) =>
                              prev ? { ...prev, newVideoFile: null, removeVideo: true } : prev
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-red-100 text-red-700 font-bold"
                        >
                          Retirer vidéo
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* SON DANS MODIFICATION */}
                <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#071A3E]">
                      🔊 Son :{' '}
                      {editingAd.editSoundChoice === 'keep' && editingAd.existingAudioUrl
                        ? `Son actuel gardé (${editingAd.existingSonType || 'audio'})`
                        : editingAd.editSoundChoice === 'vide'
                          ? 'Aucun son'
                          : editingAd.editSoundChoice === 'voix_boss'
                            ? 'Nouvelle voix'
                            : editingAd.editSoundChoice === 'musique' && editingAd.editAudioFile
                              ? `Musique : ${editingAd.editAudioFile.name}`
                              : editingAd.editSoundChoice === 'son_pret'
                                ? `Son prêt : ${editingAd.editPresetSound}`
                                : 'Aucun'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAd({ ...editingAd, editSoundChoice: 'voix_boss' });
                          void startVoiceRecording('edit');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#071A3E] text-white font-bold"
                      >
                        🎤 Enregistrer voix
                      </button>
                      <label className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer">
                        MP3 (10 Mo)
                        <input
                          type="file"
                          accept={AUDIO_ONLY_INPUT_ACCEPT}
                          className="hidden"
                          onChange={(e) => {
                            void handleSelectAudioMp3(e.target.files?.[0] || null, 'edit');
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <select
                        value={editingAd.editSoundChoice === 'son_pret' ? editingAd.editPresetSound : ''}
                        onChange={(e) => {
                          const v = e.target.value as AdPresetSoundName | '';
                          if (!v) return;
                          setEditingAd({ ...editingAd, editSoundChoice: 'son_pret', editPresetSound: v });
                          if (v !== 'Aucun') playPresetSample(v);
                        }}
                        className="rounded-lg border border-slate-300 px-2 py-1 font-bold"
                      >
                        <option value="">Son prêt...</option>
                        <option value="Promo">Promo</option>
                        <option value="Urgent">Urgent</option>
                        <option value="Fête">Fête</option>
                        <option value="Aucun">Aucun</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingAd({
                            ...editingAd,
                            editSoundChoice: 'vide',
                            editAudioFile: null,
                            editRecordedVoiceFile: null,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-red-100 text-red-700 font-bold"
                      >
                        Enlever le son
                      </button>
                    </div>
                  </div>
                  {isRecordingVoice && voiceRecorderTarget === 'edit' && (
                    <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-red-50 border border-red-300">
                      <span className="font-black text-red-700 inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping" />
                        Enregistrement... 00:{String(voiceRecordingSeconds).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        onClick={stopVoiceRecording}
                        className="px-3 py-1 rounded-lg bg-[#071A3E] text-white font-black"
                      >
                        Stop
                      </button>
                    </div>
                  )}
                  {!isRecordingVoice && recordedVoiceFile && voiceRecorderTarget === 'edit' && (
                    <div className="flex flex-wrap items-center gap-2 p-2 rounded-lg bg-emerald-50 border border-emerald-300">
                      <span className="font-bold text-emerald-900">Voix : {recordedVoiceDurationSec} sec</span>
                      <button
                        type="button"
                        onClick={togglePlayRecordedVoice}
                        className="px-2.5 py-1 rounded-lg bg-slate-200 font-bold"
                      >
                        {isPlayingVoicePreview ? '⏸ Stop' : '▶ Écouter'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingAd((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  editSoundChoice: 'voix_boss',
                                  editRecordedVoiceFile: recordedVoiceFile,
                                  editRecordedVoiceDurationSec: recordedVoiceDurationSec,
                                }
                              : prev
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                      >
                        ✅ Garder ma voix
                      </button>
                    </div>
                  )}
                </div>

                {/* ZONE SECRÈTE DANS MODIFICATION */}
                <AdminSecretZonesSelector
                  mode="edit"
                  editingAd={editingAd}
                  setEditingAd={setEditingAd}
                />

                {/* DURÉE DANS MODIFICATION */}
                <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                  <label className="inline-flex items-center gap-2 font-bold text-[#071A3E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingAd.aExpiration}
                      onChange={(e) => setEditingAd({ ...editingAd, aExpiration: e.target.checked })}
                      className="w-4 h-4 accent-[#071A3E]"
                    />
                    <span>Activer une durée pour cette publication</span>
                  </label>
                  {editingAd.aExpiration && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={editingAd.dureeNombre}
                        onChange={(e) => setEditingAd({ ...editingAd, dureeNombre: e.target.value })}
                        className="w-20 rounded-lg border border-slate-300 px-2 py-1 font-bold text-center"
                      />
                      <select
                        value={editingAd.dureeUnite}
                        onChange={(e) => setEditingAd({ ...editingAd, dureeUnite: e.target.value as AdDurationUnit })}
                        className="rounded-lg border border-slate-300 px-2 py-1 font-bold"
                      >
                        <option value="Heures">Heures</option>
                        <option value="Jours">Jours</option>
                        <option value="Semaines">Semaines</option>
                        <option value="Mois">Mois</option>
                        <option value="Année">Année</option>
                      </select>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-bold">
                        Expire le : {formatExpirationDateFr(computeAdExpirationIso(new Date(), Number(editingAd.dureeNombre) || 1, editingAd.dureeUnite))}
                      </span>
                    </div>
                  )}
                </div>

                {(adUploading || adUploadProgress !== null) && (
                  <div className="p-3 rounded-xl bg-sky-50 border-2 border-sky-400 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#071A3E]">
                      <span>{adUploadLabel || `Envoi en cours : ${adUploadProgress ?? 0}%`}</span>
                      <span className="font-mono-num text-sm">{adUploadProgress ?? 0}%</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-[#00C2A8] transition-all duration-150"
                        style={{ width: `${Math.max(4, adUploadProgress ?? 0)}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingEditAd || adUploading}
                    className="px-4 py-2 rounded-xl bg-[#071A3E] text-white font-bold disabled:opacity-50"
                  >
                    {savingEditAd ? 'Enregistrement...' : 'Enregistrer Modifications'}
                  </button>
                  <button
                    type="button"
                    onClick={closeEditingAd}
                    disabled={savingEditAd}
                    className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold"
                  >
                    Annuler
                  </button>
                </div>
              </form>
            );
          })()}

          {/* 7. GESTION ADMIN DE TOUTES LES PUBS */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display font-extrabold text-sm text-[#071A3E]">
                  Liste des Publicités ({filteredAdminAds.length})
                </h3>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { key: 'ALL', label: `Toutes (${mergedAdminAds.length})` },
                      { key: 'EXTERNE', label: `Externes (${externalAds.length})` },
                      { key: 'COMPTE', label: `Comptes (${accountAds.length})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setAdListFilter(f.key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
                        adListFilter === f.key
                          ? 'bg-blue-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleRefreshAdsList()}
                disabled={refreshingAds}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#071A3E] text-white text-xs font-black"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingAds ? 'animate-spin' : ''}`} />
                <span>[ ACTUALISER LA LISTE ]</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-600">
                    <th className="py-2.5 px-4">Média &amp; Nom</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Date &amp; Expiration</th>
                    <th className="py-2.5 px-4">Statut</th>
                    <th className="py-2.5 px-4 text-right">Actions Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredAdminAds.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        Aucune publicité pour le moment.
                      </td>
                    </tr>
                  ) : (
                    filteredAdminAds.map((ad) => {
                      const mediaList =
                        Array.isArray(ad.mediaItems) && ad.mediaItems.length > 0
                          ? ad.mediaItems
                          : [
                              ...(ad.photoDataUrl ? [{ id: 'p', type: 'PHOTO' as const, dataUrl: ad.photoDataUrl }] : []),
                              ...(ad.videoDataUrl ? [{ id: 'v', type: 'VIDEO' as const, dataUrl: ad.videoDataUrl }] : []),
                              ...(ad.mediaUrl ? [{ id: 'u', type: (ad.mediaType || 'PHOTO') as 'PHOTO' | 'VIDEO', dataUrl: ad.mediaUrl, mediaUrl: ad.mediaUrl }] : []),
                            ];
                      const firstItem = mediaList[0];
                      const fallbackThumb = DEFAULT_NAYO_AD_IMAGE;
                      const thumbSrc = ad.imageUrls?.[0] || firstItem?.mediaUrl || firstItem?.dataUrl || ad.mediaUrl || fallbackThumb;
                      const isExt = isAdExternal(ad);
                      const displayName = isExt
                        ? ad.nomSociete || ad.providerName
                        : ad.isFounderAd
                          ? 'NAYOPRO (Fondateur)'
                          : ad.nomCompte || ad.providerName;
                      const adExpired = isBillboardAdExpired(ad);
                      const expFormatted = ad.aExpiration && ad.dateExpiration ? formatExpirationDateFr(ad.dateExpiration) : '';
                      return (
                        <React.Fragment key={ad.id}>
                          <tr className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <div className="w-14 h-11 rounded-lg bg-[#071A3E] overflow-hidden shrink-0 flex items-center justify-center border border-slate-200">
                                  {firstItem?.type === 'VIDEO' && !ad.imageUrls?.length ? (
                                    <span className="text-lg">🎥</span>
                                  ) : (
                                    <img
                                      src={thumbSrc}
                                      alt={ad.title}
                                      onError={(e) => {
                                        if (e.currentTarget.src !== fallbackThumb) {
                                          e.currentTarget.src = fallbackThumb;
                                        }
                                      }}
                                      className="w-full h-full object-cover"
                                    />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-black text-[#071A3E] truncate max-w-[240px]">
                                    {displayName}
                                    {ad.pinnedTop && (
                                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-black">
                                        ★ En avant
                                      </span>
                                    )}
                                    {ad.audioUrl && (
                                      <span className="ml-1 px-1.5 py-0.5 rounded bg-sky-100 text-sky-900 text-[10px] font-bold">
                                        🔊
                                      </span>
                                    )}
                                    {(ad.videoUrl || ad.videoDataUrl) && (
                                      <span className="ml-1 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900 text-[10px] font-bold">
                                        🎥
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[11px] text-slate-600 truncate max-w-[260px]">
                                    {ad.title}
                                    {(ad.numeroWhatsapp || ad.whatsappLink) ? ` · ${ad.numeroWhatsapp || ad.whatsappLink}` : ''}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-[#071A3E] text-[10px] font-black tabular-nums">
                                      👁️ {formatViewsCountFr(getAdExactViews(ad))} vues
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 text-[10px] font-black tabular-nums">
                                      📲 {getAdExactWhatsappClicks(ad)} WhatsApp
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-100 text-sky-900 text-[10px] font-black tabular-nums">
                                      🔍 {getAdExactVoirClicks(ad)} VOIR
                                    </span>
                                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#071A3E]/10 text-[#071A3E] text-[10px] font-bold">
                                      Zone : {ad.zone_secrete || 'INTERNATIONAL'}
                                      {ad.zone_secrete === 'CONTINENTAL' && ad.continent_secret ? ` (${ad.continent_secret})` : ''}
                                      {(ad.zone_secrete === 'NATIONAL' || ad.zone_secrete === 'PAYS') && ad.pays_secret ? ` (${ad.pays_secret})` : ''}
                                      {(ad.zone_secrete === 'PROVINCIAL' || ad.zone_secrete === 'PROVINCE') ? ` (${ad.pays_secret || 'RDC'} > ${ad.allProvinces ? 'TOUTES' : ad.province_secrete || ''})` : ''}
                                      {ad.zone_secrete === 'VILLE' ? ` (${ad.pays_secret || 'RDC'} > ${ad.province_secrete || ''} > ${ad.ville_secrete || ''})` : ''}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              {isExt ? (
                                <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-black text-[10px] uppercase">
                                  Externe
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-black text-[10px] uppercase">
                                  Compte
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap text-[11px] space-y-1">
                              <div className="font-mono-num text-slate-600">
                                {formatDateTimeFr(ad.datePublication || ad.dateCreation || ad.createdAt)}
                              </div>
                              {expFormatted ? (
                                <span
                                  className={`inline-block px-2 py-0.5 rounded font-black text-[10px] ${
                                    adExpired ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {adExpired ? `Expirée le : ${expFormatted}` : `Expire le : ${expFormatted}`}
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-bold text-[10px]">
                                  Sans expiration
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                                  adExpired
                                    ? 'bg-red-100 text-red-800'
                                    : ad.status === 'ACTIVE'
                                      ? 'bg-emerald-100 text-emerald-900'
                                      : ad.status === 'EN PAUSE'
                                        ? 'bg-amber-100 text-amber-900'
                                        : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {adExpired ? 'Expirée' : ad.status === 'ACTIVE' ? 'Actif' : ad.status === 'EN PAUSE' ? 'Désactivée' : ad.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="flex flex-wrap justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewAdCarouselIdx(0);
                                    setPreviewAdAudioPlaying(false);
                                    stopActiveAdAudio();
                                    setPreviewAdModal(ad);
                                  }}
                                  className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[#071A3E] font-bold text-[11px]"
                                >
                                  [ Voir ]
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (extendingAdId === ad.id) {
                                      setExtendingAdId(null);
                                    } else {
                                      setExtendNombreInput(String(ad.dureeNombre && ad.dureeNombre > 0 ? ad.dureeNombre : 7));
                                      setExtendUniteInput(ad.dureeUnite || 'Jours');
                                      setExtendingAdId(ad.id);
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded bg-indigo-100 hover:bg-indigo-200 text-indigo-900 font-bold text-[11px]"
                                >
                                  [ Prolonger ]
                                </button>
                                {/ATTENTE|PENDING|BROUILLON/i.test(String(ad.status || '')) ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => void handleAdAction(ad.id, 'ACTIVER')}
                                      className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px]"
                                    >
                                      [ Approuver ]
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleAdAction(ad.id, 'REFUSER')}
                                      className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-extrabold text-[11px]"
                                    >
                                      [ Refuser ]
                                    </button>
                                  </>
                                ) : ad.status === 'ACTIVE' ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleAdAction(ad.id, 'PAUSER')}
                                    className="px-2.5 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[11px]"
                                  >
                                    [ Désactiver ]
                                  </button>
                                ) : ad.status === 'EN PAUSE' ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleAdAction(ad.id, 'ACTIVER')}
                                    className="px-2.5 py-1 rounded bg-[#00C2A8] text-[#071A3E] font-extrabold text-[11px]"
                                  >
                                    [ Activer ]
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => void handleAdAction(ad.id, 'ACTIVER')}
                                    className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px]"
                                  >
                                    [ Approuver ]
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleAdAction(ad.id, 'TOGGLE_PIN')}
                                  className={`px-2.5 py-1 rounded font-bold text-[11px] ${
                                    ad.pinnedTop
                                      ? 'bg-[#FFC107] text-[#071A3E]'
                                      : 'bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200'
                                  }`}
                                >
                                  {ad.pinnedTop ? '[ ★ En Avant ]' : '[ Mettre en Avant ]'}
                                </button>
                                <button
                                  type="button"
                                  disabled={loadingEditAdId === ad.id}
                                  onClick={() => void handleStartEditAd(ad)}
                                  className="px-2 py-1 rounded border border-slate-300 text-[11px] font-bold disabled:opacity-50"
                                >
                                  {loadingEditAdId === ad.id ? 'Chargement...' : 'Modifier'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteAd(ad)}
                                  title="Déplacer la publicité vers la corbeille récupérable (média conservé)"
                                  className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px]"
                                >
                                  [ Corbeille ]
                                </button>
                              </div>
                            </td>
                          </tr>
                          {extendingAdId === ad.id && (
                            <tr className="bg-indigo-50/70">
                              <td colSpan={5} className="px-4 py-2.5">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-black text-[#071A3E]">
                                    Prolonger « {ad.title} » à partir de maintenant :
                                  </span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={999}
                                    value={extendNombreInput}
                                    onChange={(e) => setExtendNombreInput(e.target.value)}
                                    className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 font-bold text-center"
                                  />
                                  <select
                                    value={extendUniteInput}
                                    onChange={(e) => setExtendUniteInput(e.target.value as AdDurationUnit)}
                                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 font-bold"
                                  >
                                    <option value="Heures">Heures</option>
                                    <option value="Jours">Jours</option>
                                    <option value="Semaines">Semaines</option>
                                    <option value="Mois">Mois</option>
                                    <option value="Année">Année</option>
                                  </select>
                                  <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-900 font-bold">
                                    Nouvelle fin : {formatExpirationDateFr(computeAdExpirationIso(new Date(), Number(extendNombreInput) || 1, extendUniteInput))}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={extendingAdBusy}
                                    onClick={() => void handleExtendAdDurationSubmit(ad.id)}
                                    className="px-3 py-1 rounded-lg bg-[#071A3E] text-white font-black disabled:opacity-50"
                                  >
                                    {extendingAdBusy ? 'Enregistrement...' : 'Valider prolongation'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setExtendingAdId(null)}
                                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold"
                                  >
                                    Annuler
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* MODÉRATION DE TOUS LES COMMENTAIRES DES PUBS */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="font-display font-bold text-base text-[#071A3E]">
              {tx(lang, 'Modération de Tous les Commentaires Publicités', 'Boyangeli ya Makanisi ya Ba Pubs', 'All Ad Comments Moderation', 'Udhibiti wa Maoni ya Matangazo')} ({allAdComments.length})
            </h3>
            {allAdComments.length === 0 ? (
              <p className="text-xs text-slate-500">{tx(lang, 'Aucun commentaire publicitaire pour le moment.', 'Likanisi moko te ya pub sikoyo.', 'No ad comments yet.', 'Hakuna maoni bado.')}</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {allAdComments.map(({ ad, comment }) => (
                  <div
                    key={comment.id}
                    className="rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#071A3E]">
                        {comment.authorName} ({comment.authorMatricule}) {tx(lang, 'sur', 'na', 'on', 'kwenye')} « {ad.title} »
                      </p>
                      <p className="text-slate-700 mt-0.5">{comment.text}</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void api
                            .adminModerateAdComment(ad.id, comment.id, comment.pinned ? 'unpin' : 'pin')
                            .then(() => {
                              loadOverview();
                              onDataChanged();
                            })
                        }
                        className="px-2.5 py-1 rounded bg-amber-100 text-amber-950 font-bold"
                      >
                        {comment.pinned ? tx(lang, 'Désépingler', 'Longola libanga', 'Unpin', 'Bandua') : tx(lang, 'Épingler', 'Kanga likolo', 'Pin', 'Bandika')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void api.adminModerateAdComment(ad.id, comment.id, 'delete').then(() => {
                            loadOverview();
                            onDataChanged();
                          })
                        }
                        className="px-2.5 py-1 rounded bg-red-600 text-white font-bold"
                      >
                        {tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void api.adminModerateAdComment(ad.id, comment.id, 'delete', true).then(() => {
                            setActionNotice(tx(lang, 'Commentaire supprimé et auteur bloqué.', 'Likanisi elongwami mpe mokomi akangami.', 'Comment deleted and author blocked.', 'Maoni yamefutwa na mwandishi amezuiwa.'));
                            loadOverview();
                            onDataChanged();
                          })
                        }
                        className="px-2.5 py-1 rounded bg-slate-900 text-white font-bold"
                      >
                        {tx(lang, 'Bloquer auteur', 'Kanga mokomi', 'Block author', 'Zuia mwandishi')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
            </>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* MENU 9 : GESTION PARTENAIRES OFFICIELS (TARIFS + JOURS RESTANTS) */}
      {/* ================================================================ */}
      {menu === 'partenaires' && (() => {
        const partners = data.partners || [];
        const alerts = data.partnerExpiryAlerts || [];
        const todayIso = new Date().toISOString().slice(0, 10);
        const getPartnerBadge = (p: PartnerItem) => {
          const isExpired = Boolean(p.contractEndDate && p.contractEndDate < todayIso) || p.status === 'TERMINÉ';
          const stLabel = isExpired ? tx(lang, 'Expiré', 'Esili', 'Expired', 'Imeisha') : !p.active || p.status === 'EN_PAUSE' ? tx(lang, 'Pause', 'Etelemi', 'Paused', 'Imesimama') : tx(lang, 'Actif', 'Azali', 'Active', 'Hai');
          const daysRemaining = p.contractEndDate
            ? Math.ceil((Date.parse(`${p.contractEndDate}T23:59:59Z`) - Date.now()) / 86400000)
            : null;
          if (!isExpired && p.active && p.status !== 'EN_PAUSE') {
            return { stLabel, stRaw: 'ACTIF' as PartnerStatus, daysRemaining, cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' };
          }
          if (!isExpired && (!p.active || p.status === 'EN_PAUSE')) {
            return { stLabel, stRaw: 'EN_PAUSE' as PartnerStatus, daysRemaining, cls: 'bg-amber-100 text-amber-950 border-amber-300' };
          }
          return { stLabel, stRaw: 'TERMINÉ' as PartnerStatus, daysRemaining, cls: 'bg-red-100 text-red-900 border-red-300' };
        };
        return (
          <div className="space-y-5">
            {alerts.length > 0 && (
              <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-1.5 text-xs">
                <p className="font-extrabold text-amber-950 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700" />
                  {tx(lang, 'Contrats Partenaires arrivant à expiration (≤ 3 jours)', 'Mikolo ya baninga ekómi na suka (≤ mikolo 3)', 'Partner contracts expiring soon (≤ 3 days)', 'Mikataba inayokaribia kuisha (≤ siku 3)')}
                </p>
                {alerts.map((al) => (
                  <p key={al.partnerId} className="font-bold text-[#071A3E]">
                    • {al.message} ({tx(lang, 'Fin', 'Suka', 'End', 'Mwisho')} : {al.contractEndDate})
                  </p>
                ))}
              </div>
            )}

            <form onSubmit={handleCreatePartnerSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
              <h2 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                <Handshake className="w-5 h-5 text-[#00C2A8]" />
                {tx(lang, 'Gestion Partenaires — Ajouter un Partenaire Officiel (Bannière 1000×300px)', 'Boyangeli Baninga — Bakisa Moninga Officiel (Bannière 1000×300px)', 'Partner Management — Add Official Partner (Banner 1000×300px)', 'Usimamizi wa Washirika — Ongeza Mshirika Rasmi')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={newPartnerName}
                  onChange={(e) => setNewPartnerName(e.target.value)}
                  placeholder={tx(lang, 'Nom de la marque / partenaire *', 'Kombo ya moninga / marque *', 'Brand / partner name *', 'Jina la mshirika *')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={newPartnerSubtitle}
                  onChange={(e) => setNewPartnerSubtitle(e.target.value)}
                  placeholder={tx(lang, 'Sous-titre / Secteur (ex. Ciment & BTP)', 'Mosala / Secteur (ndakisa: Ciment & BTP)', 'Subtitle / Sector (e.g. Cement & BTP)', 'Sekta (mfano: Saruji & Ujenzi)')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={newPartnerWhatsapp}
                  onChange={(e) => setNewPartnerWhatsapp(e.target.value)}
                  placeholder={tx(lang, 'Numéro WhatsApp', 'Nimero WhatsApp', 'WhatsApp Number', 'Namba ya WhatsApp')}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="url"
                  value={newPartnerUrl}
                  onChange={(e) => setNewPartnerUrl(e.target.value)}
                  placeholder={tx(lang, 'Site Web / Lien URL (optionnel)', 'Site Web / URL (soki olingi)', 'Website / URL Link (optional)', 'Tovuti / Kiungo (si lazima)')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">{tx(lang, 'Formule tarifaire', 'Lolenge ya ntalo', 'Pricing plan', 'Mpango wa bei')}</label>
                  <select
                    value={newPartnerPlan}
                    onChange={(e) => {
                      const plan = e.target.value as PartnerPricingPlan;
                      setNewPartnerPlan(plan);
                      if (plan === 'WEEK_50K') {
                        setNewPartnerPriceCdf(50000);
                        setNewPartnerEnd(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
                      } else if (plan === 'MONTH_150K') {
                        setNewPartnerPriceCdf(150000);
                        setNewPartnerEnd(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                  >
                    <option value="WEEK_50K">{tx(lang, '50.000 Fc / semaine (7j)', '50.000 Fc / poso (7m)', '50,000 CDF / week (7d)', '50,000 CDF / wiki')}</option>
                    <option value="MONTH_150K">{tx(lang, '150.000 Fc / mois (30j)', '150.000 Fc / sanza (30m)', '150,000 CDF / month (30d)', '150,000 CDF / mwezi')}</option>
                    <option value="CUSTOM">{tx(lang, 'Tarif personnalisé', 'Ntalo mosusu', 'Custom pricing', 'Bei maalum')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">{tx(lang, 'Montant contrat (CDF)', 'Motango ya contrat (CDF)', 'Contract amount (CDF)', 'Kiasi cha mkataba (CDF)')}</label>
                  <input
                    type="number"
                    min={0}
                    value={newPartnerPriceCdf}
                    onChange={(e) => setNewPartnerPriceCdf(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">{tx(lang, 'Date début contrat', 'Mokolo ya ebandeli', 'Contract start date', 'Tarehe ya kuanza')}</label>
                  <input
                    type="date"
                    value={newPartnerStart}
                    onChange={(e) => setNewPartnerStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">{tx(lang, 'Date fin contrat', 'Mokolo ya suka', 'Contract end date', 'Tarehe ya mwisho')}</label>
                  <input
                    type="date"
                    value={newPartnerEnd}
                    onChange={(e) => setNewPartnerEnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                  />
                </div>
                <label className="rounded-xl border border-dashed border-slate-300 px-3 py-2 flex items-center gap-2 cursor-pointer bg-slate-50 sm:col-span-2 lg:col-span-4">
                  <Upload className="w-4 h-4 text-[#00C2A8]" />
                  <span>{newPartnerLogo ? tx(lang, 'Logo partenaire importé ✓', 'Logo ekoti ✓', 'Partner logo imported ✓', 'Nembo imepakiwa ✓') : tx(lang, 'Importer Logo Partenaire (PNG/JPG)', 'Kotisa Logo ya Moninga (PNG/JPG)', 'Import Partner Logo (PNG/JPG)', 'Pakia Nembo ya Mshirika')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const compressed = await compressImageFile(f, 512, 0.85);
                      setNewPartnerLogo(compressed);
                    }}
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={savingPartner}
                className="px-5 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
              >
                {savingPartner ? tx(lang, 'Enregistrement...', 'Ezali kobomba...', 'Saving...', 'Inahifadhi...') : tx(lang, '+ AJOUTER PARTENAIRE', '+ BAKISA MONINGA', '+ ADD PARTNER', '+ ONGEZA MSHIRIKA')}
              </button>
            </form>

            {editingPartner && (
              <form onSubmit={handleUpdatePartnerSubmit} className="bg-amber-50 rounded-2xl border-2 border-[#071A3E] p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <strong className="text-sm text-[#071A3E]">{tx(lang, 'Modifier Partenaire', 'Bongola Moninga', 'Edit Partner', 'Hariri Mshirika')} : {editingPartner.name}</strong>
                  <button type="button" onClick={() => setEditingPartner(null)}><X className="w-4 h-4" /></button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={editingPartner.name}
                    onChange={(e) => setEditingPartner({ ...editingPartner, name: e.target.value })}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <input
                    type="text"
                    value={editingPartner.subtitle || ''}
                    onChange={(e) => setEditingPartner({ ...editingPartner, subtitle: e.target.value })}
                    placeholder={tx(lang, 'Sous-titre', 'Sous-titre', 'Subtitle', 'Kichwa kidogo')}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <input
                    type="text"
                    value={editingPartner.whatsapp || ''}
                    onChange={(e) => setEditingPartner({ ...editingPartner, whatsapp: e.target.value })}
                    placeholder="WhatsApp"
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                  />
                  <input
                    type="url"
                    value={editingPartner.url || ''}
                    onChange={(e) => setEditingPartner({ ...editingPartner, url: e.target.value })}
                    placeholder={tx(lang, 'Lien URL', 'Lien URL', 'URL Link', 'Kiungo URL')}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <select
                    value={editingPartner.partnerPlan || 'MONTH_150K'}
                    onChange={(e) => {
                      const plan = e.target.value as PartnerPricingPlan;
                      setEditingPartner({
                        ...editingPartner,
                        partnerPlan: plan,
                        partnerPriceCdf: plan === 'WEEK_50K' ? 50000 : plan === 'MONTH_150K' ? 150000 : editingPartner.partnerPriceCdf,
                      });
                    }}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                  >
                    <option value="WEEK_50K">{tx(lang, '50.000 Fc / semaine (7j)', '50.000 Fc / poso (7m)', '50,000 CDF / week (7d)', '50,000 CDF / wiki')}</option>
                    <option value="MONTH_150K">{tx(lang, '150.000 Fc / mois (30j)', '150.000 Fc / sanza (30m)', '150,000 CDF / month (30d)', '150,000 CDF / mwezi')}</option>
                    <option value="CUSTOM">{tx(lang, 'Tarif personnalisé', 'Ntalo mosusu', 'Custom pricing', 'Bei maalum')}</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={editingPartner.partnerPriceCdf ?? 150000}
                    onChange={(e) => setEditingPartner({ ...editingPartner, partnerPriceCdf: Number(e.target.value) || 0 })}
                    placeholder={tx(lang, 'Montant CDF', 'Motango CDF', 'Amount CDF', 'Kiasi CDF')}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                  />
                  <input
                    type="date"
                    value={editingPartner.contractStartDate || ''}
                    onChange={(e) => setEditingPartner({ ...editingPartner, contractStartDate: e.target.value })}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                  />
                  <input
                    type="date"
                    value={editingPartner.contractEndDate || ''}
                    onChange={(e) => setEditingPartner({ ...editingPartner, contractEndDate: e.target.value })}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                  />
                </div>
                <button type="submit" disabled={savingPartner} className="px-4 py-2 rounded-xl bg-[#071A3E] text-white font-extrabold">
                  {tx(lang, 'Sauvegarder Modifications', 'Bomba Mbongwana', 'Save Changes', 'Hifadhi Mabadiliko')}
                </button>
              </form>
            )}

            {partners.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                Aucune donnée pour le moment.
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {partners.map((p) => {
                const { stLabel, stRaw, daysRemaining, cls } = getPartnerBadge(p);
                const planLabel =
                  p.partnerPlan === 'WEEK_50K'
                    ? tx(lang, '50.000 Fc / sem.', '50.000 Fc / poso', '50,000 CDF / wk', '50,000 CDF / wiki')
                    : p.partnerPlan === 'MONTH_150K'
                      ? tx(lang, '150.000 Fc / mois', '150.000 Fc / sanza', '150,000 CDF / mo', '150,000 CDF / mwezi')
                      : p.partnerPriceCdf
                        ? `${p.partnerPriceCdf.toLocaleString('fr-FR')} CDF`
                        : tx(lang, 'Partenaire Officiel', 'Moninga Officiel', 'Official Partner', 'Mshirika Rasmi');
                return (
                  <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {p.logoDataUrl ? (
                          <img src={p.logoDataUrl} alt={p.name} className="w-12 h-12 rounded-xl object-contain border border-slate-200 bg-white p-1" />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-[#071A3E] text-[#00C2A8] font-extrabold flex items-center justify-center text-base">
                            {p.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <strong className="text-sm text-[#071A3E]">{p.name}</strong>
                            <span className={`px-2 py-0.5 rounded-md border font-extrabold text-[10px] ${cls}`}>{stLabel}</span>
                            {daysRemaining !== null && (
                              <span
                                className={`px-2 py-0.5 rounded-md font-mono-num font-extrabold text-[10px] ${
                                  daysRemaining <= 0
                                    ? 'bg-red-50 text-red-700'
                                    : daysRemaining <= 3
                                      ? 'bg-amber-100 text-amber-900'
                                      : 'bg-slate-100 text-[#071A3E]'
                                }`}
                              >
                                {tx(lang, 'Jours restants', 'Mikolo etikali', 'Days left', 'Siku zilizobaki')} : {daysRemaining > 0 ? `${daysRemaining}${tx(lang, 'j', 'm', 'd', 's')}` : tx(lang, 'Expiré', 'Esili', 'Expired', 'Imeisha')}
                              </span>
                            )}
                          </div>
                          {p.subtitle && <p className="text-slate-600">{p.subtitle}</p>}
                          <p className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                            {planLabel} · {p.contractStartDate || '-'} → {p.contractEndDate || tx(lang, 'Illimité', 'Suka te', 'Unlimited', 'Bila kikomo')}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setEditingPartner(p)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 font-bold text-[#071A3E]"
                      >
                        {tx(lang, 'MODIFIER', 'BONGOLA', 'EDIT', 'HARIRI')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTogglePartnerPause(p)}
                        className={`px-2.5 py-1.5 rounded-lg font-extrabold ${
                          stRaw === 'ACTIF' ? 'bg-amber-100 text-amber-950' : 'bg-[#00C2A8] text-[#071A3E]'
                        }`}
                      >
                        {stRaw === 'ACTIF' ? tx(lang, 'PAUSE', 'TELEMISA', 'PAUSE', 'SIMAMISHA') : tx(lang, 'RÉACTIVER', 'FUNGOLA', 'REACTIVATE', 'WASHA TENA')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReplacePartnerTarget(p);
                          setReplaceName('');
                          setReplaceSubtitle('');
                          setReplaceWhatsapp('');
                          setReplaceUrl('');
                          setReplaceLogo('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold"
                      >
                        {tx(lang, 'REMPLACER', 'KITISA', 'REPLACE', 'BADILISHA')}
                      </button>
                      {(() => {
                        const safePartnerUrl = sanitizeSafeHttpUrl(p.url);
                        if (!safePartnerUrl) return null;
                        return (
                          <a
                            href={safePartnerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-[#071A3E] font-bold"
                          >
                            <ExternalLink className="w-3 h-3" />
                            {tx(lang, 'SITE', 'SITE', 'WEBSITE', 'TOVUTI')}
                          </a>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() => void handleDeletePartner(p)}
                        className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white font-bold"
                      >
                        {tx(lang, 'SUPPRIMER', 'LONGOLA', 'DELETE', 'FUTA')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        );
      })()}

      {/* ================================================================ */}
      {/* MENU 10 : DEMANDES PHOTO PROBLÈME (NAYO-DEM-XXX)                 */}
      {/* ================================================================ */}
      {menu === 'demandes-photo' && (() => {
        const list = (data.problemRequests || []).filter((pr) => {
          if (problemFilter !== 'ALL' && pr.status !== problemFilter) return false;
          return matchesSearch([pr.requestNumber, pr.clientName, pr.userName, pr.whatsapp, pr.commune, pr.departmentLabel, pr.description]);
        });
        return (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                  <Camera className="w-5 h-5 text-[#00C2A8]" />
                  {tx(lang, 'Demandes « Photo du Problème »', 'Basɛngi « Photo ya Likambo »', '"Problem Photo" Requests', 'Maombi ya "Picha ya Tatizo"')} ({list.length})
                </h2>
                <p className="text-xs text-slate-500">{tx(lang, 'Analysez la photo, assignez un expert disponible et créez un devis en 1 clic.', 'Tala photo, pesa na expert oyo azali mpe sala devis na clic 1.', 'Review the photo, assign an available expert and create a quote in 1 click.', 'Kagua picha, mpe mtaalamu na uunde makadirio.')}</p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(['ALL', 'NOUVEAU', "ENVOYÉ À L'EXPERT", 'RÉSOLU', 'REFUSÉ'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setProblemFilter(st)}
                    className={`px-3 py-1.5 rounded-xl font-extrabold border ${
                      problemFilter === st ? 'bg-[#071A3E] text-white border-[#071A3E]' : 'bg-slate-50 text-[#071A3E] border-slate-200'
                    }`}
                  >
                    {st === 'ALL'
                      ? tx(lang, 'TOUTES', 'NYONSO', 'ALL', 'ZOTE')
                      : st === 'NOUVEAU'
                        ? tx(lang, 'NOUVEAU', 'YA SIKA', 'NEW', 'MPYA')
                        : st === "ENVOYÉ À L'EXPERT"
                          ? tx(lang, "ENVOYÉ À L'EXPERT", 'ETINDAMI NA EXPERT', 'SENT TO EXPERT', 'IMETUMWA KWA MTAALAMU')
                          : st === 'RÉSOLU'
                            ? tx(lang, 'RÉSOLU', 'ESILI', 'RESOLVED', 'IMETATULIWA')
                            : tx(lang, 'REFUSÉ', 'EBOYAMI', 'REFUSED', 'IMEKATALIWA')}
                  </button>
                ))}
              </div>
            </div>

            {list.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                {tx(lang, 'Aucune demande Photo Problème pour ce filtre.', 'Bosɛngi moko te ya Photo ya Likambo.', 'No Problem Photo requests for this filter.', 'Hakuna ombi kwa kichujio hiki.')}
              </div>
            ) : (
              <div className="space-y-3">
                {list.map((pr) => {
                  const selectedExpId = problemAssignSelections[pr.id] || pr.assignedProviderId || data.providers[0]?.id || '';
                  return (
                    <div key={pr.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs shadow-sm">
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num font-extrabold text-sm text-[#071A3E]">{pr.requestNumber}</span>
                            <span className="px-2 py-0.5 rounded bg-[#071A3E] text-white font-bold text-[10px]">{pr.departmentLabel}</span>
                            <span
                              className={`px-2 py-0.5 rounded font-extrabold text-[10px] ${
                                pr.status === 'RÉSOLU'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : pr.status === 'NOUVEAU'
                                    ? 'bg-amber-100 text-amber-950'
                                    : pr.status === 'REFUSÉ'
                                      ? 'bg-red-100 text-red-900'
                                      : 'bg-sky-100 text-sky-900'
                              }`}
                            >
                              {pr.status}
                            </span>
                            <span className="text-[11px] text-slate-500 font-mono-num">{formatDateTimeFr(pr.createdAt)}</span>
                          </div>
                          <p className="text-slate-800 font-semibold">{pr.description}</p>
                          <p className="text-slate-500">
                            {tx(lang, 'Client', 'Client', 'Client', 'Mteja')} : <strong>{pr.clientName || pr.userName || tx(lang, 'Visiteur', 'Mopaya', 'Visitor', 'Mgeni')}</strong> · WhatsApp :{' '}
                            <span className="font-mono-num">{pr.whatsapp}</span> · {pr.province} / {pr.commune}
                            {pr.assignedProviderName ? ` · ${tx(lang, 'Assigné à', 'Epesami na', 'Assigned to', 'Imepewa')} : ${pr.assignedProviderName} (${pr.assignedProviderMatricule})` : ''}
                          </p>
                          {pr.photosDataUrls && pr.photosDataUrls.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {pr.photosDataUrls.map((src, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => setProblemZoomPhoto(src)}
                                  className="rounded-xl overflow-hidden border border-slate-200 hover:border-[#00C2A8]"
                                >
                                  <img src={src} alt={`Problème ${i + 1}`} className="w-24 h-20 object-cover" />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col gap-2 lg:w-72 shrink-0 bg-slate-50 rounded-xl p-3 border border-slate-200">
                          <select
                            value={selectedExpId}
                            onChange={(e) =>
                              setProblemAssignSelections((prev) => ({ ...prev, [pr.id]: e.target.value }))
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-[#071A3E]"
                          >
                            {data.providers.map((exp) => (
                              <option key={exp.id} value={exp.id}>
                                {exp.name} ({exp.profession} · {exp.commune})
                              </option>
                            ))}
                          </select>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleProblemRequestAction(pr, 'ASSIGN', selectedExpId, false)}
                              className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold"
                            >
                              {tx(lang, 'ASSIGNER', 'PESA NA EXPERT', 'ASSIGN', 'PANGIA')}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleProblemRequestAction(pr, 'ASSIGN', selectedExpId, true)}
                              className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] font-extrabold"
                            >
                              {tx(lang, 'DEVIS AUTO', 'DEVIS AUTO', 'AUTO QUOTE', 'MAKADIRIO')}
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleProblemRequestAction(pr, 'RESOLVE')}
                              className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                            >
                              {tx(lang, 'RÉSOLUE', 'ESILI', 'RESOLVED', 'IMETATULIWA')}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleProblemRequestAction(pr, 'REFUSE')}
                              className="px-2.5 py-1.5 rounded-lg bg-red-100 text-red-800 font-bold"
                            >
                              {tx(lang, 'REFUSER', 'BOYA', 'REFUSE', 'KATAA')}
                            </button>
                            <a
                              href={buildWhatsAppLink(
                                `Bonjour, votre demande Photo Problème ${pr.requestNumber} (${pr.departmentLabel}) est prise en charge sur NAYOPRO.`,
                                pr.whatsapp
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-100 text-emerald-950 font-extrabold"
                            >
                              WHATSAPP
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* ================================================================ */}
      {/* MENU 11 : GÉNÉRATEUR D'AFFICHES HAUTE RÉSOLUTION (5 MODÈLES)     */}
      {/* ================================================================ */}
      {menu === 'posters' && (() => {
        const shareSummary = encodeURIComponent(
          `${posterTitle}\n${posterSubtitle}${posterPriceLabel ? `\n${tx(lang, 'Prix', 'Ntalo', 'Price', 'Bei')} : ${posterPriceLabel}` : ''}\nWhatsApp : ${posterWhatsapp}\nSur www.nayopro.pro`
        );
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs shadow-sm">
                <div>
                  <h2 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                    <ImageIcon className="w-5 h-5 text-[#00C2A8]" />
                    {tx(lang, "Générateur d'Affiches Marketing Haute Résolution", 'Esaleli ya Ba Affiches Marketing HD', 'HD Marketing Poster Generator', 'Kiunda Mabango ya HD')}
                  </h2>
                  <p className="text-slate-500 mt-0.5">{tx(lang, '5 modèles prêts · 3 formats HD PNG (Carré WhatsApp, Vertical TikTok/Facebook, A4 Impression).', 'Modèles 5 · Formats HD PNG 3 (WhatsApp, TikTok/Facebook, A4).', '5 ready templates · 3 HD PNG formats (WhatsApp Square, Vertical TikTok/Facebook, A4 Print).', 'Violezo 5 · Umbizo 3 za HD PNG.')}</p>
                </div>

                <div>
                  <p className="font-bold text-slate-700 mb-1.5">{tx(lang, '1. Choisir un Modèle :', '1. Pona Modèle :', '1. Choose Template:', '1. Chagua Kiolezo:')}</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {(Object.keys(POSTER_TEMPLATES) as Array<keyof typeof POSTER_TEMPLATES>).map((tplKey) => {
                      const tpl = POSTER_TEMPLATES[tplKey];
                      const active = posterTemplate === tplKey;
                      return (
                        <button
                          key={tplKey}
                          type="button"
                          onClick={() => {
                            setPosterTemplate(tplKey);
                            setPosterSubtitle(tpl.defaultSubtitle);
                          }}
                          className={`p-2 rounded-xl border text-left font-bold ${
                            active ? 'bg-[#071A3E] text-white border-[#071A3E]' : 'bg-slate-50 text-[#071A3E] border-slate-200'
                          }`}
                        >
                          {tpl.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="font-bold text-slate-700 mb-1.5">{tx(lang, "2. Format d'export PNG :", '2. Format ya kobimisa PNG :', '2. PNG Export Format:', '2. Umbizo wa PNG:')}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    {(Object.keys(POSTER_DIMENSIONS) as Array<keyof typeof POSTER_DIMENSIONS>).map((fmtKey) => (
                      <button
                        key={fmtKey}
                        type="button"
                        onClick={() => setPosterFormat(fmtKey)}
                        className={`p-2 rounded-xl border font-extrabold ${
                          posterFormat === fmtKey
                            ? 'bg-[#00C2A8] text-[#071A3E] border-[#00C2A8]'
                            : 'bg-white text-[#071A3E] border-slate-300'
                        }`}
                      >
                        {POSTER_DIMENSIONS[fmtKey].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Titre principal *', 'Motó ya likambo *', 'Main title *', 'Kichwa kikuu *')}</label>
                    <input
                      type="text"
                      value={posterTitle}
                      onChange={(e) => setPosterTitle(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Sous-titre / Détails', 'Ndimbola / Makambo', 'Subtitle / Details', 'Maelezo')}</label>
                    <textarea
                      rows={2}
                      value={posterSubtitle}
                      onChange={(e) => setPosterSubtitle(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <input
                    type="text"
                    value={posterPriceLabel}
                    onChange={(e) => setPosterPriceLabel(e.target.value)}
                    placeholder={tx(lang, 'Pastille Prix / Promo (ex. 25 000 CDF)', 'Ntalo / Promo (ex. 25 000 CDF)', 'Price / Promo badge (e.g. 25,000 CDF)', 'Lebo ya Bei (mf. 25,000 CDF)')}
                    className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                  />
                  <input
                    type="text"
                    value={posterWhatsapp}
                    onChange={(e) => setPosterWhatsapp(e.target.value)}
                    placeholder={tx(lang, "Numéro WhatsApp sur l'affiche", 'Nimero WhatsApp na affiche', 'WhatsApp number on poster', 'Namba ya WhatsApp')}
                    className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                  />
                  <input
                    type="text"
                    value={posterMatricule}
                    onChange={(e) => setPosterMatricule(e.target.value)}
                    placeholder={tx(lang, 'Matricule affiché (ex. NAYO-EX-001)', 'Matricule (ex. NAYO-EX-001)', 'Displayed ID (e.g. NAYO-EX-001)', 'Nambari (mf. NAYO-EX-001)')}
                    className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                  />
                  <label className="rounded-xl border border-dashed border-slate-300 px-3 py-2 flex items-center gap-2 cursor-pointer bg-slate-50 font-bold">
                    <Upload className="w-4 h-4 text-[#00C2A8]" />
                    <span>{posterPhotoDataUrl ? tx(lang, 'Photo importée ✓', 'Photo ekoti ✓', 'Photo imported ✓', 'Picha imepakiwa ✓') : tx(lang, 'Importer photo réelle', 'Kotisa photo ya solo', 'Import real photo', 'Pakia picha halisi')}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const url = await compressImageFile(f, 1200, 0.85);
                        setPosterPhotoDataUrl(url);
                      }}
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadPosterPng(posterPreviewUrl)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                  >
                    <Download className="w-4 h-4" />
                    {tx(lang, 'TÉLÉCHARGER PNG HD', 'KITISA PNG HD', 'DOWNLOAD HD PNG', 'PAKUA PNG HD')}
                  </button>
                  <button
                    type="button"
                    disabled={posterBusy}
                    onClick={() => void handleSavePoster()}
                    className="px-4 py-2.5 rounded-xl bg-[#071A3E] text-white font-extrabold"
                  >
                    {posterBusy ? tx(lang, 'Sauvegarde...', 'Ezali kobomba...', 'Saving...', 'Inahifadhi...') : tx(lang, 'SAUVEGARDER DANS GALERIE', 'BOMBA NA GALERIE', 'SAVE TO GALLERY', 'HIFADHI KWENYE GALERI')}
                  </button>
                  <a
                    href={`https://wa.me/?text=${shareSummary}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 text-white font-bold"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                  <a
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent('https://www.nayopro.pro')}&quote=${shareSummary}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-blue-600 text-white font-bold"
                  >
                    Facebook
                  </a>
                  <a
                    href="https://www.tiktok.com/upload"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 text-white font-bold"
                  >
                    TikTok
                  </a>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col items-center justify-center space-y-3 shadow-sm">
                <p className="text-xs font-extrabold text-[#071A3E] uppercase tracking-wide">
                  {tx(lang, 'Aperçu Direct HD', 'Tala Direct HD', 'Live HD Preview', 'Hakiki ya HD')} ({POSTER_DIMENSIONS[posterFormat].label})
                </p>
                <canvas ref={posterCanvasRef} className="hidden" />
                {posterPreviewUrl ? (
                  <img
                    src={posterPreviewUrl}
                    alt="Aperçu Affiche HD NAYOPRO"
                    className="max-h-[500px] w-auto rounded-2xl border border-slate-200 shadow-lg object-contain"
                  />
                ) : (
                  <div className="h-64 flex items-center justify-center text-xs text-slate-400">{tx(lang, 'Génération du rendu HD...', 'Ezali kosala HD...', 'Generating HD render...', 'Inatengeneza HD...')}</div>
                )}
              </div>
            </div>

            {/* GALERIE DES AFFICHES SAUVEGARDÉES */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
              <h3 className="font-display font-bold text-sm text-[#071A3E]">
                {tx(lang, 'Affiches Sauvegardées', 'Ba Affiches Ebombami', 'Saved Posters', 'Mabango Yaliyohifadhiwa')} ({(data.marketingPosters || []).length})
              </h3>
              {(data.marketingPosters || []).length === 0 ? (
                <p className="text-slate-500">{tx(lang, "Aucune affiche sauvegardée pour l'instant.", 'Affiche moko te ebombami sikoyo.', 'No saved posters yet.', 'Hakuna bango bado.')}</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {(data.marketingPosters || []).map((ps) => (
                    <div key={ps.id} className="rounded-xl border border-slate-200 p-3 space-y-2">
                      {ps.previewDataUrl && (
                        <img src={ps.previewDataUrl} alt={ps.title} className="w-full h-44 object-contain rounded-lg bg-slate-950" />
                      )}
                      <p className="font-bold text-[#071A3E] truncate">{ps.title}</p>
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        {ps.format} · {POSTER_TEMPLATES[ps.template]?.label || ps.template}
                      </p>
                      <div className="flex gap-1.5">
                        {ps.previewDataUrl && (
                          <button
                            type="button"
                            disabled={isLocked(`dl-poster-${ps.id}`)}
                            onClick={() =>
                              void runLocked(
                                `dl-poster-${ps.id}`,
                                () => handleDownloadPosterPng(ps.previewDataUrl!, `affiche-${ps.id}.png`),
                                { minSpinnerMs: 280 }
                              )
                            }
                            className="flex-1 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] font-extrabold disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            <BusyLabel
                              busy={isLocked(`dl-poster-${ps.id}`)}
                              label={tx(lang, 'Télécharger', 'Kitisa', 'Download', 'Pakua')}
                              loadingText={tx(lang, 'Chargement...', 'Ezali kozwa...', 'Loading...', 'Inapakia...')}
                              icon={<Download className="w-3 h-3" />}
                            />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void api.adminDeletePoster(ps.id).then(() => loadOverview())}
                          className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 font-bold"
                        >
                          {tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </>
  );
};
