import React from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Phone,
  Printer,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { DRC_PROVINCES, DRC_PROVINCE_CITIES, isExpertVerifiedStrict } from '../data/kinshasaData.ts';
import { buildWhatsAppLink } from '../lib/api.ts';
import { MultiPrice, formatSingleCurrency, formatSpaced } from '../lib/currency.tsx';
import {
  CATEGORY_CODES,
  SUBSCRIPTION_CATEGORIES,
  formatDateTimeExactCongo,
  getCategoryPriceForProfile,
} from '../lib/currencyMath.ts';
import { tx } from '../lib/i18n.tsx';
import {
  DEFAULT_NAYO_AD_IMAGE,
  PHOTO_ONLY_INPUT_ACCEPT,
  normalizeClientLink,
  notifyAudioWillPlay,
  stopActiveAdAudio,
} from '../lib/mediaUpload.ts';
import { BusyLabel } from '../lib/useActionLock.ts';
import { compressImageFile } from '../lib/v5Assets.ts';
import type { AccountCategory, PaymentOperator, SubscriptionCategoryCode } from '../types.ts';
import { AdminProfileMap } from './AdminProfileMap.tsx';
import { ExpertAvatar } from './BrandVisuals.tsx';
import { NetflixVideoPlayer } from './NetflixVideoPlayer.tsx';
import {
  type AdminCoreContext,
  formatDateTimeFr,
  getFounderDurations,
  resolveMemberPhotoUrl,
} from './admin/AdminShared.ts';
import type {
  AdminAdsController,
  AdminMembersController,
  AdminOpsCatalogController,
  AdminSecurityBossController,
} from './admin/useAdminOpsCatalog.ts';

interface AdminModalsProps {
  core: AdminCoreContext;
  ops: AdminOpsCatalogController;
  members: AdminMembersController;
  boss: AdminSecurityBossController;
  ads: AdminAdsController;
}

export const AdminModals: React.FC<AdminModalsProps> = ({ core, ops, members, boss, ads }) => {
  const { lang, data, dossierModal, setDossierModal, runLocked, isLocked } = core;
  const [brokenPhotoUrls, setBrokenPhotoUrls] = React.useState<Record<string, boolean>>({});
  const [importConfirmPhrase, setImportConfirmPhrase] = React.useState('');

  const {
    editingMember,
    setEditingMember,
    handleSaveMemberEdit,
    handleUploadMemberMedia,
    memberUploading,
    memberUploadProgress,
    memberUploadLabel,
    savingMemberEdit,
    handleOpenEditMember,
    getUserMeta,
    setActivationTargetUser,
    setActivationDuration,
    setActivationStartDate,
    activationTargetUser,
    activationDuration,
    activationStartDate,
    activationBusy,
    handleFounderPlanAction,
    setPaymentModalUser,
    setPayAmountInput,
    paymentModalUser,
    handleValidatePaymentSubmit,
    payOpInput,
    setPayOpInput,
    payCurrencyInput,
    setPayCurrencyInput,
    payAmountInput,
    payRefInput,
    setPayRefInput,
    payPayerPhoneInput,
    setPayPayerPhoneInput,
    payDateInput,
    setPayDateInput,
    payProofName,
    setPayProofName,
    setPayProofDataUrl,
    payBusy,
    handleVerifyProviderTier,
    handleBlockUser,
    exportSingleMemberHtml,
    permBlockTargetUser,
    setPermBlockTargetUser,
    permBlockReason,
    setPermBlockReason,
    handlePermanentBlockSubmit,
    deleteConfirmUser,
    setDeleteConfirmUser,
    deletingUserBusy,
    handleDeleteUser,
    resetCodeTarget,
    setResetCodeTarget,
    resetCodeInput,
    setResetCodeInput,
    handleResetSecretCode,
    testAccountBusy,
    capturePreviewPayment,
    setCapturePreviewPayment,
    captureZoomed,
    setCaptureZoomed,
    paymentDecisionBusyId,
    handlePaymentCaptureDecision,
    showCreateMemberModal,
    setShowCreateMemberModal,
    handleCreateAndActivateMember,
    createMemName,
    setCreateMemName,
    createMemPhone,
    setCreateMemPhone,
    createMemAccountCat,
    setCreateMemAccountCat,
    setCreateMemRole,
    setCreateMemAmountCdf,
    createMemCatCode,
    setCreateMemCatCode,
    createMemProfession,
    setCreateMemProfession,
    createMemProvince,
    setCreateMemProvince,
    createMemCommune,
    setCreateMemCommune,
    createMemOperator,
    setCreateMemOperator,
    createMemAmountCdf,
    createMemTxRef,
    setCreateMemTxRef,
    creatingMember,
  } = members;

  const {
    handleAdAction,
    previewAdModal,
    setPreviewAdModal,
    previewAdCarouselIdx,
    setPreviewAdCarouselIdx,
    adminPreviewVideoMuted,
    setAdminPreviewVideoMuted,
    previewAdAudioPlaying,
    setPreviewAdAudioPlaying,
    handleStartEditAd,
    draftAdPreviewOpen,
    setDraftAdPreviewOpen,
    draftPreviewIdx,
    setDraftPreviewIdx,
    adMediaItems,
    adPublisherMode,
    adNomSociete,
    selectedAccountLabel,
    adPriceLabel,
    adTitle,
    adDesc,
    likersAdModal,
    setLikersAdModal,
  } = ads;

  const {
    quoteDetailModal,
    setQuoteDetailModal,
    quotePhotosModal,
    setQuotePhotosModal,
    quoteCallPairModal,
    setQuoteCallPairModal,
    invoicePdfModal,
    setInvoicePdfModal,
    settingsForm,
    downloadInvoiceHtml,
    problemZoomPhoto,
    setProblemZoomPhoto,
    espaceDetailModal,
    setEspaceDetailModal,
    sosMapModal,
    setSosMapModal,
    conversationModal,
    setConversationModal,
    proofModalProvider,
    setProofModalProvider,
    orderDetailModal,
    setOrderDetailModal,
    rentTargetMach,
    setRentTargetMach,
    handleRentMachinerySubmit,
    rentError,
    rentStartDate,
    setRentStartDate,
    rentEndDate,
    setRentEndDate,
    rentClientName,
    setRentClientName,
    rentClientPhone,
    setRentClientPhone,
    rentProvince,
    setRentProvince,
    setRentCommune,
    rentCommune,
    rentNotes,
    setRentNotes,
    rentBusy,
    calendarMach,
    setCalendarMach,
    replacePartnerTarget,
    setReplacePartnerTarget,
    handleReplacePartnerSubmit,
    replaceName,
    setReplaceName,
    replaceSubtitle,
    setReplaceSubtitle,
    replaceWhatsapp,
    setReplaceWhatsapp,
    replaceUrl,
    setReplaceUrl,
    replaceStart,
    setReplaceStart,
    replaceEnd,
    setReplaceEnd,
    replaceLogo,
    setReplaceLogo,
    savingPartner,
  } = ops;

  const {
    pendingBackupImport,
    setPendingBackupImport,
    importingBackup,
    handleConfirmBackupImport,
  } = boss;

  if (!data) return null;

  return (
    <>
      {editingMember && (
        <div className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form
            onSubmit={handleSaveMemberEdit}
            className="bg-white w-full max-w-2xl my-auto max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[92vh] rounded-3xl overflow-hidden flex flex-col border-2 border-[#071A3E] shadow-2xl text-xs"
          >
            <div className="px-5 py-4 bg-[#071A3E] text-white flex items-center justify-between gap-2 shrink-0">
              <div>
                <p className="text-[11px] font-bold text-[#00C2A8] uppercase">Contrôle Total Administrateur</p>
                <h3 className="font-display font-extrabold text-base">Modifier le compte : {editingMember.name}</h3>
              </div>
              <button type="button" onClick={() => setEditingMember(null)} className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editingMember.name}
                  onChange={(e) => setEditingMember({ ...editingMember, name: e.target.value })}
                  placeholder="Nom complet / Entreprise *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <input
                  type="tel"
                  required
                  value={editingMember.phone}
                  onChange={(e) => setEditingMember({ ...editingMember, phone: e.target.value })}
                  placeholder="Téléphone WhatsApp *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="email"
                  value={editingMember.email}
                  onChange={(e) => setEditingMember({ ...editingMember, email: e.target.value })}
                  placeholder="Email"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <select
                  value={editingMember.accountCategory}
                  onChange={(e) => setEditingMember({ ...editingMember, accountCategory: e.target.value as AccountCategory })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="EXPERT">EXPERT</option>
                  <option value="VENDEUR">VENDEUR</option>
                  <option value="FOURNISSEUR">FOURNISSEUR</option>
                  <option value="ENTREPRISE">ENTREPRISE</option>
                </select>
                <input
                  type="text"
                  value={editingMember.profession}
                  onChange={(e) => setEditingMember({ ...editingMember, profession: e.target.value })}
                  placeholder="Métier / Spécialité"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <select
                  value={editingMember.departmentId}
                  onChange={(e) => setEditingMember({ ...editingMember, departmentId: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {data.departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
                <select
                  value={editingMember.province}
                  onChange={(e) => setEditingMember({ ...editingMember, province: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {DRC_PROVINCES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={editingMember.commune}
                  onChange={(e) => setEditingMember({ ...editingMember, commune: e.target.value })}
                  placeholder="Commune / Ville"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={editingMember.quartier}
                  onChange={(e) => setEditingMember({ ...editingMember, quartier: e.target.value })}
                  placeholder="Quartier"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={editingMember.avenue}
                  onChange={(e) => setEditingMember({ ...editingMember, avenue: e.target.value })}
                  placeholder="Avenue"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="number"
                  min={0}
                  value={editingMember.priceCdf}
                  onChange={(e) => setEditingMember({ ...editingMember, priceCdf: e.target.value })}
                  placeholder="Prix CDF"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="text"
                  value={editingMember.priceLabel}
                  onChange={(e) => setEditingMember({ ...editingMember, priceLabel: e.target.value })}
                  placeholder="Tarif affiché (Ex: 25 000 CDF)"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <select
                  value={editingMember.subscriptionStatus}
                  onChange={(e) => setEditingMember({ ...editingMember, subscriptionStatus: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="ACTIF">Abonnement : ACTIF</option>
                  <option value="EN ATTENTE">Abonnement : EN ATTENTE</option>
                  <option value="INACTIF">Abonnement : INACTIF / DÉSACTIVÉ</option>
                  <option value="SUSPENDU">Abonnement : SUSPENDU</option>
                </select>
                <div className="flex items-center gap-4 px-2">
                  <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingMember.verified}
                      onChange={(e) => setEditingMember({ ...editingMember, verified: e.target.checked })}
                    />
                    <span>Vérifié ✓</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-bold text-red-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingMember.suspended}
                      onChange={(e) => setEditingMember({ ...editingMember, suspended: e.target.checked })}
                    />
                    <span>Compte Bloqué</span>
                  </label>
                </div>
              </div>
              <textarea
                rows={2}
                value={editingMember.description}
                onChange={(e) => setEditingMember({ ...editingMember, description: e.target.value })}
                placeholder="Description / Présentation..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <div className="flex flex-wrap items-center gap-2">
                {editingMember.avatarDataUrl && !brokenPhotoUrls[editingMember.avatarDataUrl] && (
                  <img
                    src={editingMember.avatarDataUrl}
                    alt={editingMember.name}
                    onError={() =>
                      setBrokenPhotoUrls((prev) =>
                        prev[editingMember.avatarDataUrl] ? prev : { ...prev, [editingMember.avatarDataUrl]: true }
                      )
                    }
                    className="w-10 h-10 rounded-xl object-cover border border-slate-300 shrink-0"
                  />
                )}
                <label className="px-3 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold cursor-pointer">
                  {editingMember.avatarDataUrl ? 'Changer Photo (50 Mo)' : '+ Photo (50 Mo)'}
                  <input
                    type="file"
                    accept={PHOTO_ONLY_INPUT_ACCEPT}
                    disabled={memberUploading}
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadMemberMedia(e.target.files?.[0] || null, 'PHOTO');
                      e.target.value = '';
                    }}
                  />
                </label>
                <label className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold cursor-pointer">
                  {editingMember.verificationVideoDataUrl ? 'Changer Vidéo (500 Mo)' : '+ Vidéo (500 Mo)'}
                  <input
                    type="file"
                    accept="video/*"
                    disabled={memberUploading}
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadMemberMedia(e.target.files?.[0] || null, 'VIDEO');
                      e.target.value = '';
                    }}
                  />
                </label>
                {editingMember.verificationVideoDataUrl && (
                  <span className="text-emerald-700 font-bold">Vidéo prête ✓</span>
                )}
              </div>
              {(memberUploading || memberUploadProgress !== null) && (
                <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-300 space-y-1 text-[11px] font-bold text-[#071A3E]">
                  <div className="flex justify-between">
                    <span>{memberUploadLabel || 'Chargement média...'}</span>
                    <span>{memberUploadProgress ?? 0}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div className="h-full bg-[#00C2A8] transition-all" style={{ width: `${Math.max(4, memberUploadProgress ?? 0)}%` }} />
                  </div>
                </div>
              )}
            </div>
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
              <button type="button" onClick={() => setEditingMember(null)} className="px-4 py-2 rounded-xl border border-slate-300 font-bold">
                Annuler
              </button>
              <button type="submit" disabled={savingMemberEdit || memberUploading} className="px-5 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold disabled:opacity-50">
                {savingMemberEdit ? 'Enregistrement...' : 'Enregistrer Modifications'}
              </button>
            </div>
          </form>
        </div>
      )}

      {dossierModal && (() => {
        const m = getUserMeta(dossierModal.user);
        const dossierPhoto = m.avatarUrl || resolveMemberPhotoUrl(m.user, m.provider);
        const showDossierPhoto = Boolean(dossierPhoto && !brokenPhotoUrls[dossierPhoto]);
        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 pt-safe sm:p-4 sm:pb-safe overflow-y-auto overscroll-contain">
            <div className="bg-white w-full sm:max-w-3xl my-auto max-h-[calc(100dvh-env(safe-area-inset-top,0px))] sm:max-h-[92vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col border border-slate-200 shadow-2xl">
              <div className="px-5 py-4 bg-[#071A3E] text-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  {showDossierPhoto && dossierPhoto ? (
                    <img
                      src={dossierPhoto}
                      alt={m.user.name}
                      onError={() =>
                        setBrokenPhotoUrls((prev) =>
                          prev[dossierPhoto] ? prev : { ...prev, [dossierPhoto]: true }
                        )
                      }
                      className="w-12 h-12 rounded-2xl object-cover border-2 border-[#00C2A8] shrink-0 bg-white"
                    />
                  ) : (
                    <ExpertAvatar
                      name={m.user.name}
                      avatarKey={m.provider?.avatarKey || 'plombier'}
                      size="md"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#00C2A8]">
                      {tx(lang, 'FICHE COMPLÈTE MEMBRE', 'FISI YA MOBIMBA YA MOSANGANI', 'FULL MEMBER DOSSIER', 'JALADA KAMILI LA MWANACHAMA')} · {m.categoryLabel}
                    </p>
                    <h3 className="font-display font-extrabold text-lg truncate">
                      {m.user.name} ({m.user.matricule || m.user.jobMatricule || '-'})
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDossierModal(null)}
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-2xl p-4 border border-slate-200">
                  <div>
                    <p><strong>WhatsApp :</strong> <span className="font-mono-num">{m.user.phone}</span></p>
                    <p>
                      <strong>{tx(lang, 'Code Secret :', 'Code ya Sekele :', 'Secret Code:', 'Nambari ya Siri:')}</strong>{' '}
                      <span className="font-mono-num font-extrabold text-[#071A3E]">
                        {m.user.adminVisibleCode || tx(lang, 'Non défini', 'Eponami te', 'Not set', 'Haijawekwa')}
                      </span>
                    </p>
                    <p><strong>{tx(lang, 'Métier :', 'Mosala :', 'Trade:', 'Kazi:')}</strong> {m.metier}</p>
                  </div>
                  <div>
                    <p><strong>{tx(lang, 'Adresse :', 'Adresi :', 'Address:', 'Anwani:')}</strong> {m.province} · {m.commune} · Q/{m.quartier || '-'}</p>
                    <p><strong>{tx(lang, 'Avenue / Parcelle :', 'Balabala / Lopango :', 'Avenue / Plot:', 'Mtaa / Kiwanja:')}</strong> Av. {m.user.avenue || '-'} · N° {m.user.parcelNumber || '-'}</p>
                    <p><strong>{tx(lang, 'Statut :', 'Ezalela :', 'Status:', 'Hali:')}</strong> {m.statusLabel}</p>
                  </div>
                </div>

                {/* CONTRÔLE ABONNEMENT FONDATEUR (10 DURÉES) + PAIEMENT */}
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-extrabold text-[#071A3E]">
                      {tx(lang, 'CONTRÔLE ABONNEMENT FONDATEUR', 'BOKENGELI ABONNEMENT YA FONDATEUR', 'FOUNDER SUBSCRIPTION CONTROL', 'UDHIBITI WA USAJILI WA MWANZILISHI')} ({m.provider?.subscriptionStatus || m.user.jobStatus || 'CLIENT'})
                    </p>
                    <p className="text-[11px] font-mono-num text-slate-600">
                      {tx(lang, 'Conditions :', 'Mibeko :', 'Terms:', 'Masharti:')}{' '}
                      <strong>
                        {m.user.conditionsAccepted
                          ? `${tx(lang, 'OUI', 'IYO', 'YES', 'NDIYO')} (${formatDateTimeFr(m.user.conditionsAcceptedAt || m.user.createdAt)})`
                          : tx(lang, 'NON', 'TE', 'NO', 'HAPANA')}
                      </strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEditMember(m.user, m.provider)}
                      className="px-3.5 py-2 rounded-xl bg-[#071A3E] text-white font-extrabold"
                    >
                      MODIFIER LE PROFIL COMPLET
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActivationTargetUser(m.user);
                        setActivationDuration('1_MONTH');
                        setActivationStartDate(new Date().toISOString().slice(0, 10));
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                    >
                      {tx(lang, 'ACTIVER / PROLONGER (10 durées)', 'PELISA / KOBOKISA (ntango 10)', 'ACTIVATE / EXTEND (10 durations)', 'WASHA / ONGEZA MUDA (muda 10)')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentModalUser(m.user);
                        setPayAmountInput(String(data.subscriptionConfig.monthlyPriceCdf || 25000));
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#FFC107] text-[#071A3E] font-extrabold"
                    >
                      {tx(lang, 'VALIDER PAIEMENT', 'NDIMA LIFUTI', 'VALIDATE PAYMENT', 'THIBITISHA MALIPO')}
                    </button>
                    {m.provider && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleFounderPlanAction(m.user.id, '1_MONTH', 'DESACTIVER')}
                          className="px-3.5 py-2 rounded-xl bg-slate-200 text-slate-800 font-bold"
                        >
                          {tx(lang, 'DÉSACTIVER', 'BOMA', 'DEACTIVATE', 'ZIMA')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleVerifyProviderTier(
                              m.provider!.id,
                              !isExpertVerifiedStrict(m.provider, m.user),
                              {
                                idVerified: !isExpertVerifiedStrict(m.provider, m.user),
                                whatsappVerified: !isExpertVerifiedStrict(m.provider, m.user),
                              }
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white font-extrabold"
                        >
                          {isExpertVerifiedStrict(m.provider, m.user)
                            ? tx(lang, 'Retirer Badge Vérifié', 'Longola Badge ya Botali', 'Remove Verified Badge', 'Ondoa Beji Iliyothibitishwa')
                            : tx(lang, 'VALIDER VÉRIFIÉ ✓ (Photo+ID+WA)', 'NDIMA YA BOTALI ✓ (Fɔtɔ+ID+WA)', 'VALIDATE VERIFIED ✓ (Photo+ID+WA)', 'THIBITISHA ✓ (Picha+ID+WA)')}
                        </button>
                      </>
                    )}
                  </div>

                  {m.provider && (
                    <div className="pt-2 border-t border-emerald-200/70 flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-extrabold text-[#071A3E]">
                        {tx(lang, 'Critères Badge Vérifié :', 'Bilembo ya Badge ya Botali :', 'Verified Badge Criteria:', 'Vigezo vya Beji Iliyothibitishwa:')}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold ${
                          Boolean(dossierPhoto)
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white text-slate-500 border border-slate-200'
                        }`}
                      >
                        1. {tx(lang, 'Photo réelle', 'Fɔtɔ ya solo', 'Real photo', 'Picha halisi')} {Boolean(dossierPhoto) ? '✓' : '✗'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleVerifyProviderTier(m.provider!.id, true, {
                            idVerified: !Boolean(m.provider!.idVerified || m.provider!.idDocumentDataUrl),
                          })
                        }
                        className={`px-2 py-0.5 rounded font-bold ${
                          Boolean(m.provider.idVerified || m.provider.idDocumentDataUrl)
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white text-slate-700 border border-slate-300'
                        }`}
                      >
                        2. {tx(lang, 'Pièce ID', 'Mokanda ID', 'ID Document', 'Kitambulisho')} {Boolean(m.provider.idVerified || m.provider.idDocumentDataUrl) ? '✓' : tx(lang, 'Activer', 'Pelisa', 'Enable', 'Washa')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleVerifyProviderTier(m.provider!.id, true, {
                            whatsappVerified: !Boolean(m.provider!.whatsappVerified ?? m.user.whatsappVerified),
                          })
                        }
                        className={`px-2 py-0.5 rounded font-bold ${
                          Boolean(m.provider.whatsappVerified ?? m.user.whatsappVerified)
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white text-slate-700 border border-slate-300'
                        }`}
                      >
                        3. WhatsApp {Boolean(m.provider.whatsappVerified ?? m.user.whatsappVerified) ? '✓' : tx(lang, 'Activer', 'Pelisa', 'Enable', 'Washa')}
                      </button>
                    </div>
                  )}
                </div>

                {/* CARTE GPS */}
                <AdminProfileMap
                  name={m.user.name}
                  province={m.province}
                  commune={m.commune}
                  quartier={m.quartier}
                  gpsLat={m.gpsLat}
                  gpsLng={m.gpsLng}
                />

                {/* DEVIS / FACTURES / MESSAGES / PUBS / TRAÇABILITÉ DU MEMBRE */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200 p-3 space-y-1">
                    <p className="font-bold text-[#071A3E]">{tx(lang, 'Devis', 'Ba Devis', 'Quotes', 'Nukuu')} ({dossierModal.quotes.length})</p>
                    {dossierModal.quotes.slice(0, 4).map((q) => (
                      <p key={q.id} className="text-[11px] text-slate-600">
                        • {q.quoteNumber} · {q.service} ({q.status})
                      </p>
                    ))}
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3 space-y-1">
                    <p className="font-bold text-[#071A3E]">{tx(lang, 'Factures', 'Ba Factures', 'Invoices', 'Ankara')} ({dossierModal.invoices.length})</p>
                    {dossierModal.invoices.slice(0, 4).map((i) => (
                      <p key={i.id} className="text-[11px] text-slate-600">
                        • {i.invoiceNumber} · {formatSingleCurrency(i.amountCdf, 'CDF')}
                      </p>
                    ))}
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3 space-y-1">
                    <p className="font-bold text-[#071A3E]">{tx(lang, 'Publicités', 'Bapiblisite', 'Ads', 'Matangazo')} ({dossierModal.ads.length})</p>
                    {dossierModal.ads.map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-2 text-[11px]">
                        <span>{a.title} ({a.status})</span>
                        <button
                          type="button"
                          onClick={() => void handleAdAction(a.id, a.status === 'ACTIVE' ? 'PAUSER' : 'ACTIVER')}
                          className="text-[#071A3E] font-bold underline"
                        >
                          {a.status === 'ACTIVE' ? tx(lang, 'Pause', 'Pema', 'Pause', 'Simamisha') : tx(lang, 'Activer', 'Pelisa', 'Activate', 'Washa')}
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3 space-y-1">
                    <p className="font-bold text-[#071A3E]">{tx(lang, 'Historique Traçabilité', 'Lisolo ya Landeli', 'Traceability History', 'Historia ya Ufuatiliaji')} ({dossierModal.traceability.length})</p>
                    {dossierModal.traceability.slice(0, 4).map((t) => (
                      <p key={t.id} className="text-[11px] text-slate-600 truncate">
                        • {t.traceNumber}: {t.summary}
                      </p>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-4 pb-safe sm:pb-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`tel:${m.user.phone.replace(/[^\d+]/g, '')}`}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#00C2A8]" />
                    {tx(lang, 'APPELER NORMAL', 'BENGA', 'REGULAR CALL', 'PIGA SIMU')}
                  </a>
                  <a
                    href={buildWhatsAppLink(
                      tx(lang, `Bonjour ${m.user.name}, message de l'Administrateur NAYOPRO.`, `Mbote ${m.user.name}, nsango uta na Mokambi NAYOPRO.`, `Hello ${m.user.name}, message from NAYOPRO Administrator.`, `Habari ${m.user.name}, ujumbe kutoka kwa Msimamizi wa NAYOPRO.`),
                      m.user.phone
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold"
                  >
                    WHATSAPP
                  </a>
                  <button
                    type="button"
                    disabled={isLocked(`dl-fiche-${m.user.id}`)}
                    onClick={() =>
                      void runLocked(
                        `dl-fiche-${m.user.id}`,
                        () => exportSingleMemberHtml(dossierModal),
                        { minSpinnerMs: 280 }
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#071A3E] text-xs font-bold disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <BusyLabel
                      busy={isLocked(`dl-fiche-${m.user.id}`)}
                      label={tx(lang, 'EXPORTER SA FICHE', 'BIMISA FISI NA YE', 'EXPORT DOSSIER', 'HAMISHA JALADA')}
                      loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
                      icon={<Download className="w-3.5 h-3.5" />}
                    />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleBlockUser(m.user.id, m.isBlocked ? 'UNBLOCK' : 'BLOCK')}
                    className="px-3 py-2 rounded-xl bg-amber-100 text-amber-950 text-xs font-extrabold"
                  >
                    {m.isBlocked ? tx(lang, 'DÉBLOQUER', 'FUNGOLA', 'UNBLOCK', 'FUNGUA') : tx(lang, 'BLOQUER', 'KANGA', 'BLOCK', 'ZUIA')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPermBlockTargetUser(m.user)}
                    className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-extrabold"
                  >
                    {tx(lang, 'BLOQUER DÉFINITIVEMENT', 'KANGA LIBELA', 'PERMANENTLY BLOCK', 'ZUIA KABISA')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmUser(m.user)}
                    className="px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-extrabold"
                  >
                    {tx(lang, 'SUPPRIMER', 'LONGOLA', 'DELETE', 'FUTA')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {resetCodeTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form onSubmit={handleResetSecretCode} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3 border border-slate-200 my-auto">
            <h3 className="font-display font-bold text-base text-[#071A3E]">
              {tx(lang, 'Réinitialiser Code Secret', 'Zongisa Code ya Sekele', 'Reset Secret Code', 'Weka Upya Nambari ya Siri')} — {resetCodeTarget.name}
            </h3>
            <p className="text-[11px] text-slate-600">
              {tx(
                lang,
                'Entrez 4 chiffres ou laissez vide pour créer automatiquement un nouveau code enregistré dans Firestore.',
                'Kotisa ba chiffres 4 to tika pamba mpo na kosala code ya sika.',
                'Enter 4 digits or leave empty to auto-create and save a new code in Firestore.',
                'Ingiza tarakimu 4 au acha wazi kuunda msimbo mpya kiotomatiki.'
              )}
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={resetCodeInput}
              onChange={(e) => setResetCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder={tx(lang, '4 chiffres (ou vide = auto)', 'Code 4 chiffres (auto)', '4 digits (or empty = auto)', 'Tarakimu 4 (au wazi = auto)')}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono-num tracking-widest"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResetCodeTarget(null)} className="px-3 py-2 rounded-xl text-xs font-bold text-slate-600">
                {tx(lang, 'Annuler', 'Tika', 'Cancel', 'Ghairi')}
              </button>
              <button type="submit" disabled={testAccountBusy} className="px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold disabled:opacity-50">
                {testAccountBusy
                  ? tx(lang, 'Enregistrement...', 'Ezali kobomba...', 'Saving...', 'Inahifadhi...')
                  : tx(lang, 'Créer & Enregistrer', 'Sala & Bomba', 'Create & Save', 'Unda & Hifadhi')}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteConfirmUser && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 border-2 border-red-500 space-y-4 shadow-2xl my-auto">
            <h3 className="font-display font-extrabold text-lg text-red-700">
              {tx(lang, 'Supprimer Définitivement ?', 'Longola Libela ?', 'Permanently Delete?', 'Futa Kabisa?')}
            </h3>
            <p className="text-xs text-slate-700">
              {tx(lang, 'Vous allez supprimer', 'Okolongola', 'You are about to delete', 'Unakaribia kufuta')} <strong>{deleteConfirmUser.name}</strong> ({deleteConfirmUser.matricule || deleteConfirmUser.role}). {tx(lang, 'Action irréversible.', 'Ezali na bozongi te.', 'This action cannot be undone.', 'Hatua hii haiwezi kutenduliwa.')}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingUserBusy}
                onClick={() => setDeleteConfirmUser(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold disabled:opacity-50"
              >
                {tx(lang, 'Annuler', 'Tika', 'Cancel', 'Ghairi')}
              </button>
              <button
                type="button"
                disabled={deletingUserBusy}
                onClick={() => void handleDeleteUser(deleteConfirmUser)}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-extrabold disabled:opacity-60"
              >
                {deletingUserBusy
                  ? tx(lang, 'Suppression...', 'Ezali kolongola...', 'Deleting...', 'Inafuta...')
                  : tx(lang, 'Confirmer Suppression', 'Ndima Bolongoli', 'Confirm Delete', 'Thibitisha Kufuta')}
              </button>
            </div>
          </div>
        </div>
      )}

      {quoteDetailModal && (() => {
        const qProv = data.providers.find((p) => p.id === quoteDetailModal.providerId);
        const qAmount = quoteDetailModal.proposal?.totalCdf ?? (Number(quoteDetailModal.budgetCdf) || 0);
        return (
          <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-3 border border-slate-200 text-xs my-auto">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-[#071A3E]">
                  {tx(lang, 'Devis', 'Devis', 'Quote', 'Nukuu')} {quoteDetailModal.quoteNumber || quoteDetailModal.id}
                </h3>
                <button type="button" onClick={() => setQuoteDetailModal(null)}><X className="w-5 h-5" /></button>
              </div>
              <p><strong>{tx(lang, 'Client :', 'Client :', 'Client:', 'Mteja:')}</strong> {quoteDetailModal.clientName} ({quoteDetailModal.clientMatricule || '-'}) · {quoteDetailModal.clientPhone}</p>
              <p><strong>{tx(lang, 'Prestataire :', 'Expert :', 'Provider:', 'Mtoa huduma:')}</strong> {quoteDetailModal.providerName} ({quoteDetailModal.providerMatricule || '-'}){qProv?.phone ? ` · ${qProv.phone}` : ''}</p>
              <p><strong>{tx(lang, 'Service :', 'Mosala :', 'Service:', 'Huduma:')}</strong> {quoteDetailModal.service}</p>
              <p><strong>{tx(lang, 'Description :', 'Ndimbola :', 'Description:', 'Maelezo:')}</strong> {quoteDetailModal.proposal?.description || quoteDetailModal.details}</p>
              {qAmount > 0 && <MultiPrice amountCdf={qAmount} size="sm" />}
            </div>
          </div>
        );
      })()}

      {quotePhotosModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-3 border border-slate-200 text-xs my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#071A3E]">
                {tx(lang, 'Photos du Problème', 'Bafɔtɔ ya Likambo', 'Problem Photos', 'Picha za Tatizo')} — {quotePhotosModal.quoteNumber || quotePhotosModal.id}
              </h3>
              <button type="button" onClick={() => setQuotePhotosModal(null)}><X className="w-5 h-5" /></button>
            </div>
            {!quotePhotosModal.photosDataUrls || quotePhotosModal.photosDataUrls.length === 0 ? (
              <p className="text-slate-500">{tx(lang, 'Aucune photo jointe à ce devis.', 'Fɔtɔ moko te na devis oyo.', 'No photos attached to this quote.', 'Hakuna picha zilizoambatanishwa na nukuu hii.')}</p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {quotePhotosModal.photosDataUrls.map((src, i) => (
                  <img key={i} src={src} alt={`${tx(lang, 'Problème', 'Likambo', 'Problem', 'Tatizo')} ${i + 1}`} className="w-full h-40 object-contain rounded-xl border border-slate-200 bg-slate-50" />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {quoteCallPairModal && (() => {
        const qProvPhone = data.providers.find((p) => p.id === quoteCallPairModal.providerId)?.phone || '';
        return (
          <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 border border-slate-200 text-xs my-auto">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-[#071A3E]">
                  {tx(lang, 'Appeler les 2', 'Benga bango mibale', 'Call Both', 'Piga Wote Wawili')} — {quoteCallPairModal.quoteNumber || quoteCallPairModal.id}
                </h3>
                <button type="button" onClick={() => setQuoteCallPairModal(null)}><X className="w-5 h-5" /></button>
              </div>
              <div className="space-y-2">
                <a
                  href={`tel:${quoteCallPairModal.clientPhone.replace(/[^\d+]/g, '')}`}
                  className="w-full py-3 px-4 rounded-xl bg-[#071A3E] text-white font-bold flex items-center justify-between"
                >
                  <span>{tx(lang, 'Appeler Client', 'Benga Client', 'Call Client', 'Piga Mteja')} : {quoteCallPairModal.clientName}</span>
                  <span className="font-mono-num text-[#00C2A8]">{quoteCallPairModal.clientPhone}</span>
                </a>
                {qProvPhone ? (
                  <a
                    href={`tel:${qProvPhone.replace(/[^\d+]/g, '')}`}
                    className="w-full py-3 px-4 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold flex items-center justify-between"
                  >
                    <span>{tx(lang, 'Appeler Prestataire', 'Benga Expert', 'Call Provider', 'Piga Mtoa huduma')} : {quoteCallPairModal.providerName}</span>
                    <span className="font-mono-num">{qProvPhone}</span>
                  </a>
                ) : (
                  <p className="text-slate-500 text-center py-2">{tx(lang, 'Numéro prestataire indisponible.', 'Nimero ya expert ezali te.', 'Provider phone unavailable.', 'Namba ya mtoa huduma haipatikani.')}</p>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {invoicePdfModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl max-w-xl w-full overflow-hidden border-2 border-[#071A3E] text-xs shadow-2xl my-auto">
            <div className="px-5 py-4 bg-[#071A3E] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {settingsForm.logoDataUrl ? (
                  <img
                    src={settingsForm.logoDataUrl}
                    alt="Logo"
                    className="w-11 h-11 rounded-xl object-contain bg-white p-1"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold text-xl flex items-center justify-center">
                    N
                  </div>
                )}
                <div>
                  <h3 className="font-display font-extrabold text-base">
                    {settingsForm.invoiceCompanyName || settingsForm.siteName || 'NAYOPRO RDC'}
                  </h3>
                  <p className="text-[11px] text-[#00C2A8] font-bold">
                    {tx(lang, 'Facture Officielle', 'Facture ya Leta', 'Official Invoice', 'Ankara Rasmi')} {invoicePdfModal.invoiceNumber}
                  </p>
                  <p className="text-[10px] text-slate-300">
                    {settingsForm.invoiceAddress || 'Kinshasa, RDC'} · {settingsForm.invoiceWhatsapp || settingsForm.supportWhatsapp}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setInvoicePdfModal(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50 rounded-xl p-3 border border-slate-200">
                <div>
                  <p className="text-[10px] font-extrabold text-[#00C2A8] uppercase">{tx(lang, 'Payeur (Client)', 'Mofuti (Client)', 'Payer (Client)', 'Mlipaji (Mteja)')}</p>
                  <p className="font-bold text-[#071A3E]">{invoicePdfModal.clientName}</p>
                  <p className="font-mono-num text-slate-500">{invoicePdfModal.clientMatricule} · {invoicePdfModal.clientPhone}</p>
                </div>
                <div>
                  <p className="text-[10px] font-extrabold text-[#00C2A8] uppercase">{tx(lang, 'Bénéficiaire', 'Mozwi', 'Beneficiary', 'Mnufaika')}</p>
                  <p className="font-bold text-[#071A3E]">{invoicePdfModal.providerName}</p>
                  <p className="font-mono-num text-slate-500">{invoicePdfModal.providerMatricule} · {invoicePdfModal.paymentMethod}</p>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-[#071A3E]">{invoicePdfModal.service}</p>
                  <p className="text-[11px] text-slate-500">
                    {tx(lang, 'Qté :', 'Motango :', 'Qty:', 'Idadi:')} {invoicePdfModal.quantity || 1} ×{' '}
                    {formatSingleCurrency(
                      invoicePdfModal.unitPriceCdf || Math.round(invoicePdfModal.amountCdf / Math.max(1, invoicePdfModal.quantity || 1)),
                      'CDF'
                    )}
                  </p>
                </div>
                <p className="text-base font-extrabold font-mono-num text-[#071A3E]">
                  {formatSingleCurrency(invoicePdfModal.amountCdf, 'CDF')}
                </p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-dashed border-slate-200">
                <p className="text-[11px] text-slate-500">{tx(lang, 'TVA non applicable (plateforme de mise en relation)', 'TVA ezali te (esika ya kokutana)', 'VAT not applicable (matching platform)', 'VAT haitumiki (jukwaa la kuunganisha)')}</p>
                {settingsForm.invoiceStampDataUrl ? (
                  <img src={settingsForm.invoiceStampDataUrl} alt={tx(lang, 'Cachet officiel', 'Cachet ya leta', 'Official stamp', 'Muhuri rasmi')} className="h-14 object-contain" />
                ) : (
                  <div className="px-3 py-1.5 rounded-xl border-2 border-[#071A3E] text-[10px] font-extrabold text-[#071A3E] text-center">
                    {tx(lang, 'CACHET OFFICIEL', 'CACHET YA LETA', 'OFFICIAL STAMP', 'MUHURI RASMI')} · {settingsForm.invoiceSignatureLabel || 'Direction NAYOPRO'}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <a
                  href={buildWhatsAppLink(
                    `${tx(lang, 'Facture Officielle NAYOPRO', 'Facture ya Leta NAYOPRO', 'NAYOPRO Official Invoice', 'Ankara Rasmi ya NAYOPRO')} ${invoicePdfModal.invoiceNumber}\nService : ${invoicePdfModal.service}\nTotal : ${formatSingleCurrency(invoicePdfModal.amountCdf, 'CDF')}`,
                    invoicePdfModal.clientPhone
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white font-extrabold"
                >
                  {tx(lang, 'Envoyer WhatsApp', 'Tinda WhatsApp', 'Send WhatsApp', 'Tuma WhatsApp')}
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 text-[#071A3E] font-bold"
                >
                  <Printer className="w-4 h-4" />
                  {tx(lang, 'Imprimer PDF', 'Imprimer PDF', 'Print PDF', 'Chapisha PDF')}
                </button>
                <button
                  type="button"
                  disabled={isLocked(`dl-inv-modal-${invoicePdfModal.id}`)}
                  onClick={() =>
                    void runLocked(
                      `dl-inv-modal-${invoicePdfModal.id}`,
                      () => downloadInvoiceHtml(invoicePdfModal),
                      { minSpinnerMs: 280 }
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <BusyLabel
                    busy={isLocked(`dl-inv-modal-${invoicePdfModal.id}`)}
                    label={tx(lang, 'Télécharger', 'Kokitisa', 'Download', 'Pakua')}
                    loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
                    icon={<Download className="w-4 h-4" />}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {previewAdModal && (() => {
        const seenModalUrls = new Set<string>();
        const modalMedia: Array<{ id: string; type: 'PHOTO' | 'VIDEO'; dataUrl: string }> = [];
        const pushModalPhoto = (url?: string, id?: string) => {
          const u = typeof url === 'string' ? url.trim() : '';
          if (!u || seenModalUrls.has(u)) return;
          seenModalUrls.add(u);
          modalMedia.push({ id: id || `p-${modalMedia.length}`, type: 'PHOTO', dataUrl: u });
        };
        if (Array.isArray(previewAdModal.imageUrls)) {
          previewAdModal.imageUrls.forEach((u, i) => pushModalPhoto(u, `iu-${i}`));
        }
        pushModalPhoto(previewAdModal.imageUrl, 'img-main');
        pushModalPhoto(previewAdModal.photoDataUrl, 'p-main');
        if (Array.isArray(previewAdModal.mediaItems)) {
          previewAdModal.mediaItems.forEach((m) => {
            if (m.type === 'PHOTO') pushModalPhoto(m.mediaUrl || m.dataUrl, m.id);
          });
        }
        const vidUrl =
          previewAdModal.videoUrl ||
          previewAdModal.videoDataUrl ||
          previewAdModal.mediaItems?.find((m) => m.type === 'VIDEO')?.mediaUrl ||
          previewAdModal.mediaItems?.find((m) => m.type === 'VIDEO')?.dataUrl ||
          '';
        if (vidUrl && !seenModalUrls.has(vidUrl)) {
          modalMedia.push({ id: 'v-main', type: 'VIDEO', dataUrl: vidUrl });
        }
        const safeIdx = modalMedia.length > 0 ? Math.min(previewAdCarouselIdx, modalMedia.length - 1) : 0;
        const activeMedia = modalMedia[safeIdx];
        const modalAudioUrl = typeof previewAdModal.audioUrl === 'string' ? previewAdModal.audioUrl.trim() : '';
        const modalClientLink = normalizeClientLink(previewAdModal.lien);
        return (
          <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
            <div className="bg-white rounded-2xl max-w-3xl w-full my-auto max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[92vh] overflow-y-auto overscroll-contain border border-slate-200 text-xs shadow-2xl">
              <div className="px-4 py-3 bg-[#071A3E] text-white flex items-center justify-between gap-2">
                <div className="min-w-0 flex flex-wrap items-center gap-2">
                  <strong className="text-sm whitespace-normal break-words">{previewAdModal.title}</strong>
                  <span className="px-2 py-0.5 rounded bg-[#00C2A8] text-[#071A3E] font-extrabold text-[10px] shrink-0">
                    {previewAdModal.status}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopActiveAdAudio();
                    setPreviewAdAudioPlaying(false);
                    setPreviewAdModal(null);
                  }}
                  className="shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative bg-[#071A3E] flex items-center justify-center p-3">
                {activeMedia ? (
                  activeMedia.type === 'VIDEO' ? (
                    <NetflixVideoPlayer
                      src={activeMedia.dataUrl}
                      muted={adminPreviewVideoMuted}
                      onToggleMute={() => setAdminPreviewVideoMuted((prev) => !prev)}
                      canSwitchMedia={modalMedia.length > 1}
                      isFirstMedia={safeIdx === 0}
                      loopVideo={modalMedia.length <= 1}
                      onPrev={() => setPreviewAdCarouselIdx((safeIdx - 1 + modalMedia.length) % modalMedia.length)}
                      onNext={() => setPreviewAdCarouselIdx((safeIdx + 1) % modalMedia.length)}
                      initialShowControls={true}
                      className="relative w-full h-[280px] sm:h-[320px] bg-black flex items-center justify-center overflow-hidden rounded-lg select-none"
                      videoClassName="w-full h-full max-h-full object-contain bg-black"
                    />
                  ) : (
                    <img
                      src={activeMedia.dataUrl}
                      alt={previewAdModal.title}
                      loading="lazy"
                      onError={(e) => {
                        const fallback = DEFAULT_NAYO_AD_IMAGE;
                        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                      }}
                      className="block max-w-full max-h-[300px] w-auto h-auto mx-auto object-contain rounded-lg"
                    />
                  )
                ) : (
                  <p className="p-8 text-white whitespace-normal break-words">{previewAdModal.description}</p>
                )}
                {modalMedia.length > 1 && (
                  <>
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/70 text-white font-mono-num text-[11px] font-bold">
                      {safeIdx + 1} / {modalMedia.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewAdCarouselIdx((safeIdx - 1 + modalMedia.length) % modalMedia.length)}
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewAdCarouselIdx((safeIdx + 1) % modalMedia.length)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
              <div className="p-4 bg-[#071A3E] text-white border-t border-white/15 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#FFC107] text-[#071A3E] font-black text-[10px]">
                    {previewAdModal.isFounderAd ? 'NAYOPRO' : previewAdModal.providerName}
                  </span>
                  {previewAdModal.priceLabel && (
                    <span className="px-2 py-0.5 rounded bg-[#00C2A8] text-[#071A3E] font-black text-[10px]">
                      {previewAdModal.priceLabel}
                    </span>
                  )}
                </div>
                <p className="font-display font-bold text-sm whitespace-normal break-words">{previewAdModal.title}</p>
                {previewAdModal.description && (
                  <p className="text-xs text-slate-200 whitespace-normal break-words">{previewAdModal.description}</p>
                )}
                {(modalAudioUrl || modalClientLink) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {modalAudioUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          if (previewAdAudioPlaying) {
                            stopActiveAdAudio();
                            setPreviewAdAudioPlaying(false);
                            return;
                          }
                          stopActiveAdAudio();
                          try {
                            const audio = new Audio(modalAudioUrl);
                            audio.loop = false;
                            audio.onended = () => setPreviewAdAudioPlaying(false);
                            audio.onerror = () => setPreviewAdAudioPlaying(false);
                            notifyAudioWillPlay(audio);
                            setPreviewAdAudioPlaying(true);
                            audio.play().catch(() => setPreviewAdAudioPlaying(false));
                          } catch {
                            setPreviewAdAudioPlaying(false);
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-black text-[11px] ${
                          previewAdAudioPlaying ? 'bg-red-500 text-white' : 'bg-[#FFC107] text-[#071A3E]'
                        }`}
                      >
                        {previewAdAudioPlaying ? '⏹ Stop' : '🔊 Écouter'}
                      </button>
                    )}
                    {modalClientLink && (
                      <a
                        href={modalClientLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold text-[11px]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>VOIR lien</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
              <div className="p-4 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
                <p className="text-slate-700">
                  {tx(lang, 'Position :', 'Esika :', 'Position:', 'Nafasi:')} <strong>{previewAdModal.position || 'HAUT'}</strong> · {tx(lang, 'Signalements :', 'Bofundi :', 'Reports:', 'Ripoti:')}{' '}
                  <strong>{previewAdModal.reportsCount || 0}</strong> · {tx(lang, 'Fin :', 'Suka :', 'End:', 'Mwisho:')}{' '}
                  <strong>{formatDateTimeFr(previewAdModal.endAt)}</strong>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const ad = previewAdModal;
                    stopActiveAdAudio();
                    setPreviewAdAudioPlaying(false);
                    setPreviewAdModal(null);
                    void handleStartEditAd(ad);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-[#071A3E] text-white font-bold"
                >
                  {tx(lang, 'Modifier cette Campagne', 'Bongisa Kampanye oyo', 'Edit this Campaign', 'Hariri Kampeni hii')}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {draftAdPreviewOpen && adMediaItems.length > 0 && (() => {
        const safeIdx = Math.min(draftPreviewIdx, adMediaItems.length - 1);
        const cur = adMediaItems[safeIdx];
        return (
          <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
            <div className="bg-white rounded-2xl max-w-3xl w-full my-auto max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[92vh] overflow-y-auto overscroll-contain border border-slate-200 text-xs shadow-2xl">
              <div className="px-4 py-3 bg-[#071A3E] text-white flex items-center justify-between">
                <strong>{tx(lang, 'Aperçu Campagne', 'Botali Kampanye', 'Campaign Preview', 'Hakikisho la Kampeni')} ({safeIdx + 1} / {adMediaItems.length})</strong>
                <button type="button" onClick={() => setDraftAdPreviewOpen(false)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative bg-[#071A3E] flex items-center justify-center p-3">
                {cur.type === 'VIDEO' ? (
                  <NetflixVideoPlayer
                    src={cur.dataUrl}
                    muted={adminPreviewVideoMuted}
                    onToggleMute={() => setAdminPreviewVideoMuted((prev) => !prev)}
                    canSwitchMedia={adMediaItems.length > 1}
                    isFirstMedia={safeIdx === 0}
                    loopVideo={adMediaItems.length <= 1}
                    onPrev={() => setDraftPreviewIdx((safeIdx - 1 + adMediaItems.length) % adMediaItems.length)}
                    onNext={() => setDraftPreviewIdx((safeIdx + 1) % adMediaItems.length)}
                    initialShowControls={true}
                    className="relative w-full h-[280px] sm:h-[320px] bg-black flex items-center justify-center overflow-hidden rounded-lg select-none"
                    videoClassName="w-full h-full max-h-full object-contain bg-black"
                  />
                ) : (
                  <img
                    src={cur.dataUrl}
                    alt={tx(lang, 'Aperçu', 'Botali', 'Preview', 'Hakikisho')}
                    loading="lazy"
                    className="block max-w-full w-auto h-auto mx-auto object-contain rounded-lg"
                  />
                )}
                {adMediaItems.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setDraftPreviewIdx((safeIdx - 1 + adMediaItems.length) % adMediaItems.length)}
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftPreviewIdx((safeIdx + 1) % adMediaItems.length)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
              <div className="p-4 bg-[#071A3E] text-white border-t border-white/15 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#FFC107] text-[#071A3E] font-black text-[10px]">
                    {adPublisherMode === 'EXTERNE' ? (adNomSociete || 'Partenaire') : (selectedAccountLabel || 'NAYOPRO')}
                  </span>
                  {adPublisherMode === 'EXTERNE' && (
                    <span className="px-2 py-0.5 rounded bg-sky-500 text-white font-black text-[10px]">
                      Partenaire
                    </span>
                  )}
                  {adPriceLabel && (
                    <span className="px-2 py-0.5 rounded bg-[#00C2A8] text-[#071A3E] font-black text-[10px]">
                      {adPriceLabel}
                    </span>
                  )}
                </div>
                <p className="font-display font-bold text-sm whitespace-normal break-words">
                  {adTitle || adNomSociete || tx(lang, 'Titre de la publicité', 'Nkombo ya piblisite', 'Ad title', 'Kichwa cha tangazo')}
                </p>
                {adDesc && <p className="text-xs text-slate-200 whitespace-normal break-words">{adDesc}</p>}
              </div>
            </div>
          </div>
        );
      })()}

      {activationTargetUser && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 border border-slate-200 text-xs shadow-2xl my-auto">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-[#00C2A8] uppercase">
                  {tx(lang, 'Activation Fondateur · 10 Durées', 'Bopelisi ya Fondateur · Ntango 10', 'Founder Activation · 10 Durations', 'Uanzishaji wa Mwanzilishi · Muda 10')}
                </p>
                <h3 className="font-display font-extrabold text-base text-[#071A3E]">
                  {activationTargetUser.name} ({activationTargetUser.matricule || activationTargetUser.jobMatricule || tx(lang, 'Membre', 'Mosangani', 'Member', 'Mwanachama')})
                </h3>
              </div>
              <button type="button" onClick={() => setActivationTargetUser(null)}><X className="w-5 h-5" /></button>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, "Date de début d'activation", 'Mokolo ya ebandeli ya bopelisi', 'Activation start date', 'Tarehe ya kuanza')}
              </label>
              <input
                type="date"
                value={activationStartDate}
                onChange={(e) => setActivationStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
              />
            </div>

            <div>
              <p className="font-bold text-slate-700 mb-1.5">
                {tx(lang, 'Choisir la durée exacte :', 'Pona ntango ya solo :', 'Choose exact duration:', 'Chagua muda kamili:')}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {getFounderDurations(lang).map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => setActivationDuration(d.key)}
                    className={`py-2 px-2 rounded-xl font-extrabold border ${
                      activationDuration === d.key
                        ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                        : 'bg-slate-50 text-[#071A3E] border-slate-200'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
              <button
                type="button"
                disabled={activationBusy}
                onClick={() =>
                  void handleFounderPlanAction(activationTargetUser.id, activationDuration, 'ACTIVER', activationStartDate)
                }
                className="py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
              >
                {tx(lang, 'ACTIVER', 'PELISA', 'ACTIVATE', 'WASHA')}
              </button>
              <button
                type="button"
                disabled={activationBusy}
                onClick={() => void handleFounderPlanAction(activationTargetUser.id, activationDuration, 'PROLONGER')}
                className="py-2.5 rounded-xl bg-[#071A3E] text-white font-extrabold"
              >
                {tx(lang, 'PROLONGER', 'KOBOKISA', 'EXTEND', 'ONGEZA')}
              </button>
              <button
                type="button"
                disabled={activationBusy}
                onClick={() => void handleFounderPlanAction(activationTargetUser.id, activationDuration, 'RACCOURCIR')}
                className="py-2.5 rounded-xl bg-amber-100 text-amber-950 font-extrabold"
              >
                {tx(lang, 'RACCOURCIR', 'KITISA', 'SHORTEN', 'PUNGUZA')}
              </button>
              <button
                type="button"
                disabled={activationBusy}
                onClick={() => void handleFounderPlanAction(activationTargetUser.id, activationDuration, 'DESACTIVER')}
                className="py-2.5 rounded-xl bg-red-600 text-white font-extrabold"
              >
                {tx(lang, 'DÉSACTIVER', 'BOMA', 'DEACTIVATE', 'ZIMA')}
              </button>
            </div>
          </div>
        </div>
      )}

      {paymentModalUser && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form onSubmit={handleValidatePaymentSubmit} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 border border-slate-200 text-xs shadow-2xl my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-base text-[#071A3E]">
                {tx(lang, 'Valider Paiement', 'Ndima Lifuti', 'Validate Payment', 'Thibitisha Malipo')} — {paymentModalUser.name}
              </h3>
              <button type="button" onClick={() => setPaymentModalUser(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={payOpInput}
                onChange={(e) => setPayOpInput(e.target.value as PaymentOperator)}
                className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
              >
                <option value="M-Pesa">M-Pesa</option>
                <option value="Airtel Money">Airtel Money</option>
                <option value="Orange Money">Orange Money</option>
              </select>
              <select
                value={payCurrencyInput}
                onChange={(e) => setPayCurrencyInput(e.target.value as 'CDF' | 'USD' | 'EUR')}
                className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
              >
                <option value="CDF">CDF</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1000}
                required
                value={payAmountInput}
                onChange={(e) => setPayAmountInput(e.target.value)}
                placeholder={tx(lang, 'Montant CDF', 'Motango CDF', 'Amount CDF', 'Kiasi CDF')}
                className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
              />
              <input
                type="date"
                value={payDateInput}
                onChange={(e) => setPayDateInput(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
              />
            </div>
            <input
              type="tel"
              value={payPayerPhoneInput}
              onChange={(e) => setPayPayerPhoneInput(e.target.value)}
              placeholder={tx(
                lang,
                `Numéro Mobile Money qui a payé (défaut : ${paymentModalUser.phone || 'non renseigné'})`,
                `Nimero Mobile Money efuti (${paymentModalUser.phone || '-'})`,
                `Mobile Money number that paid (default: ${paymentModalUser.phone || 'none'})`,
                `Namba ya Mobile Money iliyolipa (${paymentModalUser.phone || '-'})`
              )}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
            />
            <input
              type="text"
              value={payRefInput}
              onChange={(e) => setPayRefInput(e.target.value)}
              placeholder={tx(lang, 'Référence transaction / reçu (optionnel)', 'Référence / reçu (soki ozali na yango)', 'Transaction / receipt reference (optional)', 'Rejea ya muamala / risiti (hiari)')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
            />
            <label className="w-full rounded-xl border border-dashed border-slate-300 px-3 py-2 flex items-center gap-2 cursor-pointer bg-slate-50">
              <Upload className="w-4 h-4 text-[#00C2A8]" />
              <span>
                {payProofName
                  ? `${tx(lang, 'Preuve :', 'Elembo :', 'Proof:', 'Uthibitisho:')} ${payProofName}`
                  : tx(lang, 'Joindre capture reçu (optionnel)', 'Bakisa fɔtɔ ya reçu (optionnel)', 'Attach receipt screenshot (optional)', 'Ambatisha picha ya risiti (hiari)')}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setPayProofName(f.name);
                  const compressed = await compressImageFile(f, 900, 0.75);
                  setPayProofDataUrl(compressed);
                }}
              />
            </label>
            <button type="submit" disabled={payBusy} className="w-full py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold">
              {payBusy
                ? tx(lang, 'Validation...', 'Ezali kondima...', 'Validating...', 'Inathibitisha...')
                : tx(lang, 'Valider le Paiement & Émettre Reçu', 'Ndima Lifuti & Bimisa Reçu', 'Validate Payment & Issue Receipt', 'Thibitisha Malipo na Toa Risiti')}
            </button>
          </form>
        </div>
      )}

      {permBlockTargetUser && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form onSubmit={handlePermanentBlockSubmit} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 border-2 border-red-600 text-xs shadow-2xl my-auto">
            <h3 className="font-display font-extrabold text-base text-red-700">
              {tx(lang, 'Bloquer Définitivement ce Numéro ?', 'Kanga Nimero oyo Libela ?', 'Permanently Block This Number?', 'Zuia Namba Hii Kabisa?')}
            </h3>
            <p className="text-slate-700">
              <strong>{permBlockTargetUser.name}</strong> ({permBlockTargetUser.phone}) {tx(lang, 'sera suspendu ET son numéro ne pourra plus jamais recréer de compte sur NAYOPRO.', 'akokangama mpe nimero na ye ekokoka lisusu kosala compte na NAYOPRO te.', 'will be suspended AND this number will never be able to create an account on NAYOPRO again.', 'atasimamishwa NA namba hii haitaweza kuunda akaunti tena kwenye NAYOPRO.')}
            </p>
            <input
              type="text"
              required
              value={permBlockReason}
              onChange={(e) => setPermBlockReason(e.target.value)}
              placeholder={tx(lang, 'Motif du blocage définitif...', 'Ntina ya bokangi libela...', 'Reason for permanent block...', 'Sababu ya kuzuia kabisa...')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPermBlockTargetUser(null)} className="px-4 py-2 rounded-xl border border-slate-300 font-bold">
                {tx(lang, 'Annuler', 'Tika', 'Cancel', 'Ghairi')}
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-red-600 text-white font-extrabold">
                {tx(lang, 'BLOQUER DÉFINITIVEMENT', 'KANGA LIBELA', 'PERMANENTLY BLOCK', 'ZUIA KABISA')}
              </button>
            </div>
          </form>
        </div>
      )}

      {problemZoomPhoto && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain" onClick={() => setProblemZoomPhoto(null)}>
          <div className="max-w-2xl w-full bg-white rounded-2xl overflow-hidden my-auto" onClick={(e) => e.stopPropagation()}>
            <div className="px-4 py-2.5 bg-[#071A3E] text-white flex justify-between items-center text-xs">
              <strong>{tx(lang, 'Photo du Problème', 'Fɔtɔ ya Likambo', 'Problem Photo', 'Picha ya Tatizo')}</strong>
              <button type="button" onClick={() => setProblemZoomPhoto(null)}><X className="w-4 h-4" /></button>
            </div>
            <img src={problemZoomPhoto} alt={tx(lang, 'Zoom problème', 'Fɔtɔ ya likambo', 'Problem zoom', 'Picha ya tatizo')} className="w-full max-h-[80vh] object-contain bg-slate-950" />
          </div>
        </div>
      )}

      {likersAdModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 border border-slate-200 text-xs my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#071A3E]">
                {tx(lang, "J'aime sur", 'Likes na', 'Likes on', 'Waliopenda')} « {likersAdModal.title} » ({likersAdModal.likesCount ?? (likersAdModal.likedBy?.length || 0)})
              </h3>
              <button type="button" onClick={() => setLikersAdModal(null)}><X className="w-5 h-5" /></button>
            </div>
            {!likersAdModal.likedBy || likersAdModal.likedBy.length === 0 ? (
              <p className="text-slate-500">{tx(lang, "Aucun j'aime enregistré.", 'Like moko te.', 'No likes recorded.', 'Hakuna waliopenda.')}</p>
            ) : (
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {likersAdModal.likedBy.map((l) => (
                  <div key={l.userId} className="flex justify-between p-2 rounded-lg bg-slate-50">
                    <span className="font-bold text-[#071A3E]">{l.userName} ({l.userMatricule})</span>
                    <span className="font-mono-num text-slate-500">{new Date(l.likedAt).toLocaleDateString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {espaceDetailModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3 border border-slate-200 text-xs my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#071A3E]">{espaceDetailModal.title}</h3>
              <button type="button" onClick={() => setEspaceDetailModal(null)}><X className="w-5 h-5" /></button>
            </div>
            <p className="text-slate-700">{espaceDetailModal.description}</p>
            {espaceDetailModal.photoDataUrl && (
              <img src={espaceDetailModal.photoDataUrl} alt={espaceDetailModal.title} className="max-h-64 w-full object-contain rounded-xl bg-slate-50" />
            )}
          </div>
        </div>
      )}

      {sosMapModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 space-y-3 border border-red-400 text-xs my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-base text-red-700">
                {tx(lang, 'Position SOS', 'Esika ya SOS', 'SOS Location', 'Mahali pa SOS')} — {sosMapModal.sosNumber} ({sosMapModal.userName})
              </h3>
              <button type="button" onClick={() => setSosMapModal(null)}><X className="w-5 h-5" /></button>
            </div>
            <AdminProfileMap
              name={sosMapModal.userName}
              province={sosMapModal.province}
              commune={sosMapModal.commune}
              quartier={sosMapModal.quartier || ''}
              gpsLat={sosMapModal.gpsLat}
              gpsLng={sosMapModal.gpsLng}
            />
          </div>
        </div>
      )}

      {conversationModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 pt-safe sm:p-4 sm:pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white w-full sm:max-w-2xl my-auto max-h-[calc(100dvh-env(safe-area-inset-top,0px))] sm:max-h-[88vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col border border-slate-200">
            <div className="px-5 py-4 bg-[#071A3E] text-white flex items-center justify-between shrink-0">
              <strong className="text-sm">
                {conversationModal.clientName} ↔ {conversationModal.partnerName}
              </strong>
              <button type="button" onClick={() => setConversationModal(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 pb-safe sm:pb-4 space-y-2 bg-slate-50 text-xs">
              {conversationModal.messages.map((msg) => (
                <div key={msg.id} className="rounded-xl bg-white border border-slate-200 p-3">
                  <p className="font-bold text-[#071A3E]">{msg.senderName} ({msg.senderMatricule})</p>
                  <p className="text-slate-700 mt-0.5">{msg.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {proofModalProvider && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 border border-slate-200 text-xs my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#071A3E]">
                {tx(lang, 'Preuves Paiement', 'Bilembo ya Lifuti', 'Payment Proofs', 'Uthibitisho wa Malipo')} — {proofModalProvider.provider.name}
              </h3>
              <button type="button" onClick={() => setProofModalProvider(null)}><X className="w-5 h-5" /></button>
            </div>
            {proofModalProvider.payments.map((pay) => (
              <div key={pay.id} className="rounded-xl border border-slate-200 p-3 space-y-1">
                <p className="font-bold">{formatSingleCurrency(pay.paidAmount ?? pay.amountCdf, pay.currency ?? 'CDF')} ({pay.operator})</p>
                <p className="font-mono-num">
                  {tx(lang, 'Réf:', 'Réf:', 'Ref:', 'Rejea:')} {pay.transactionRef} · {tx(lang, 'Reçu:', 'Reçu:', 'Receipt:', 'Risiti:')} {pay.receiptCode}
                </p>
                {pay.proofDataUrl && <img src={pay.proofDataUrl} alt={tx(lang, 'Capture', 'Fɔtɔ', 'Screenshot', 'Picha')} className="max-h-40 rounded-lg object-contain" />}
              </div>
            ))}
          </div>
        </div>
      )}

      {capturePreviewPayment && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain"
          onClick={() => {
            setCapturePreviewPayment(null);
            setCaptureZoomed(false);
          }}
        >
          <div
            className="max-w-3xl w-full bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200 text-xs my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#071A3E] text-white flex items-center justify-between gap-2">
              <div>
                <p className="font-display font-extrabold text-sm">
                  {capturePreviewPayment.providerName}{' '}
                  <span className="text-[#00C2A8]">
                    ({capturePreviewPayment.categoryLabel || `Catégorie ${capturePreviewPayment.categoryCode || 'C'}`})
                  </span>
                </p>
                <p className="text-[11px] text-[#FFC107] font-mono-num">
                  {capturePreviewPayment.operator} · {formatSpaced(capturePreviewPayment.paidAmountCdf ?? capturePreviewPayment.amountCdf)} CDF · Réf:{' '}
                  {capturePreviewPayment.transactionRef} · {capturePreviewPayment.payerPhone || '-'} · {formatDateTimeExactCongo(capturePreviewPayment.createdAt, lang).full}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {capturePreviewPayment.proofDataUrl && (
                  <button
                    type="button"
                    onClick={() => setCaptureZoomed((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold"
                  >
                    <ZoomIn className="w-4 h-4" />
                    <span>{captureZoomed ? '100%' : tx(lang, 'Zoom +', 'Zoom +', 'Zoom +')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setCapturePreviewPayment(null);
                    setCaptureZoomed(false);
                  }}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            {capturePreviewPayment.proofDataUrl && (
              <div className="max-h-[70vh] overflow-auto bg-slate-950 flex items-center justify-center">
                <img
                  src={capturePreviewPayment.proofDataUrl}
                  alt={capturePreviewPayment.providerName}
                  className={captureZoomed ? 'w-[165%] max-w-none cursor-zoom-out' : 'w-full max-h-[65vh] object-contain cursor-zoom-in'}
                  onClick={() => setCaptureZoomed((prev) => !prev)}
                />
              </div>
            )}
            {capturePreviewPayment.status === 'En attente' && (
              <div className="p-4 flex items-center justify-end gap-2 bg-slate-50 border-t border-slate-200">
                <button
                  type="button"
                  disabled={paymentDecisionBusyId === capturePreviewPayment.id}
                  onClick={() => void handlePaymentCaptureDecision(capturePreviewPayment, 'REFUSER')}
                  className="px-4 py-2.5 rounded-xl bg-red-600 text-white font-extrabold"
                >
                  REFUSER
                </button>
                <button
                  type="button"
                  disabled={paymentDecisionBusyId === capturePreviewPayment.id}
                  onClick={() => void handlePaymentCaptureDecision(capturePreviewPayment, 'VALIDER')}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-extrabold"
                >
                  VALIDER
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {orderDetailModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 border border-slate-200 text-xs my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#071A3E]">
                {tx(lang, 'Commande', 'Komande', 'Order', 'Agizo')} {orderDetailModal.orderNumber || orderDetailModal.id}
              </h3>
              <button type="button" onClick={() => setOrderDetailModal(null)}><X className="w-5 h-5" /></button>
            </div>
            <p><strong>{tx(lang, 'Produit :', 'Eloko :', 'Product:', 'Bidhaa:')}</strong> {orderDetailModal.materialName}</p>
            <p><strong>{tx(lang, 'Quantité :', 'Motango :', 'Quantity:', 'Idadi:')}</strong> {orderDetailModal.quantity} × {formatSingleCurrency(orderDetailModal.unitPriceCdf, 'CDF')}</p>
            <p><strong>{tx(lang, 'Total :', 'Mobimba :', 'Total:', 'Jumla:')}</strong> {formatSingleCurrency(orderDetailModal.totalCdf, 'CDF')}</p>
            <p><strong>{tx(lang, 'Client :', 'Client :', 'Client:', 'Mteja:')}</strong> {orderDetailModal.clientName} ({orderDetailModal.clientMatricule || tx(lang, 'Invité', 'Mopaya', 'Guest', 'Mgeni')}) · {orderDetailModal.clientPhone}</p>
            <p><strong>{tx(lang, 'Lieu :', 'Esika :', 'Location:', 'Mahali:')}</strong> {orderDetailModal.province || 'Kinshasa'} · {orderDetailModal.commune}</p>
            <p><strong>{tx(lang, 'Statut actuel :', 'Ezalela :', 'Current status:', 'Hali ya sasa:')}</strong> {orderDetailModal.status}</p>
            {orderDetailModal.whatsappAlertMessage && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950">
                {orderDetailModal.whatsappAlertMessage}
              </div>
            )}
          </div>
        </div>
      )}

      {rentTargetMach && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form onSubmit={handleRentMachinerySubmit} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 border border-slate-200 text-xs shadow-2xl my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-base text-[#071A3E]">
                {tx(lang, 'Louer :', 'Futa :', 'Rent:', 'Kodisha:')} {rentTargetMach.name}
              </h3>
              <button type="button" onClick={() => setRentTargetMach(null)}><X className="w-5 h-5" /></button>
            </div>
            {rentError && <div className="p-3 rounded-xl bg-red-50 text-red-700 font-bold">{rentError}</div>}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Date début *', 'Mokolo ya ebandeli *', 'Start date *', 'Tarehe ya kuanza *')}</label>
                <input
                  type="date"
                  required
                  value={rentStartDate}
                  onChange={(e) => setRentStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Date fin *', 'Mokolo ya suka *', 'End date *', 'Tarehe ya mwisho *')}</label>
                <input
                  type="date"
                  required
                  value={rentEndDate}
                  onChange={(e) => setRentEndDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
            </div>
            <input
              type="text"
              required
              value={rentClientName}
              onChange={(e) => setRentClientName(e.target.value)}
              placeholder={tx(lang, 'Nom complet client / chantier *', 'Nkombo ya client / chantier *', 'Client / site full name *', 'Jina kamili la mteja / eneo la kazi *')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <input
              type="tel"
              required
              value={rentClientPhone}
              onChange={(e) => setRentClientPhone(e.target.value)}
              placeholder={tx(lang, 'Téléphone WhatsApp client *', 'Telefone WhatsApp ya client *', 'Client WhatsApp phone *', 'Simu ya WhatsApp ya mteja *')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={rentProvince}
                onChange={(e) => {
                  setRentProvince(e.target.value);
                  setRentCommune((DRC_PROVINCE_CITIES[e.target.value] || ['Centre-Ville'])[0]);
                }}
                className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                {DRC_PROVINCES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <input
                type="text"
                value={rentCommune}
                onChange={(e) => setRentCommune(e.target.value)}
                placeholder={tx(lang, 'Commune chantier', 'Komini ya chantier', 'Site municipality', 'Manispaa ya eneo la kazi')}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <input
              type="text"
              value={rentNotes}
              onChange={(e) => setRentNotes(e.target.value)}
              placeholder={tx(lang, 'Notes chantier (optionnel)', 'Maloba ya chantier (optionnel)', 'Site notes (optional)', 'Maelezo ya eneo la kazi (hiari)')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <button type="submit" disabled={rentBusy} className="w-full py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold">
              {rentBusy
                ? tx(lang, 'Vérification dates...', 'Ezali kotala mikolo...', 'Checking dates...', 'Inakagua tarehe...')
                : tx(lang, 'Confirmer Location (Anti-chevauchement)', 'Ndima Bofuti (Kokutana mikolo te)', 'Confirm Rental (No overlap)', 'Thibitisha Ukodishaji')}
            </button>
          </form>
        </div>
      )}

      {calendarMach && (() => {
        const machRentals = (data.machineryRentals || []).filter((r) => r.machineryId === calendarMach.id);
        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
            <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3 border border-slate-200 text-xs my-auto">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-[#071A3E]">
                  {tx(lang, 'Calendrier', 'Manaka', 'Calendar', 'Kalenda')} — {calendarMach.name}
                </h3>
                <button type="button" onClick={() => setCalendarMach(null)}><X className="w-5 h-5" /></button>
              </div>
              {machRentals.length === 0 ? (
                <p className="text-slate-500">{tx(lang, 'Aucune réservation pour cet engin. Toutes les dates sont disponibles.', 'Bozwi moko te mpo na masini oyo. Mikolo nyonso ezali pamba.', 'No bookings for this equipment. All dates are available.', 'Hakuna nafasi zilizohifadhiwa kwa kifaa hiki. Tarehe zote zinapatikana.')}</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {machRentals.map((r) => (
                    <div key={r.id} className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#071A3E]">{r.rentalNumber} · {r.startDate} → {r.endDate}</p>
                        <p className="text-slate-600">{r.clientName} ({r.commune}) · {r.status}</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded font-extrabold text-[10px] ${
                        r.status === 'EN COURS' ? 'bg-amber-100 text-amber-950' : 'bg-emerald-100 text-emerald-900'
                      }`}>
                        {r.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {replacePartnerTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form onSubmit={handleReplacePartnerSubmit} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 border border-slate-200 text-xs shadow-2xl my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-base text-[#071A3E]">
                {tx(lang, 'Remplacer en 1 clic :', 'Kitisa na klik moko :', 'Replace in 1 click:', 'Badilisha kwa kubofya 1:')} {replacePartnerTarget.name}
              </h3>
              <button type="button" onClick={() => setReplacePartnerTarget(null)}><X className="w-5 h-5" /></button>
            </div>
            <input
              type="text"
              required
              value={replaceName}
              onChange={(e) => setReplaceName(e.target.value)}
              placeholder={tx(lang, 'Nom du nouveau partenaire *', 'Nkombo ya partenaire ya sika *', 'New partner name *', 'Jina la mshirika mpya *')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              value={replaceSubtitle}
              onChange={(e) => setReplaceSubtitle(e.target.value)}
              placeholder={tx(lang, 'Sous-titre / Secteur', 'Mosala / Secteur', 'Subtitle / Sector', 'Kichwa kidogo / Sekta')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              value={replaceWhatsapp}
              onChange={(e) => setReplaceWhatsapp(e.target.value)}
              placeholder="WhatsApp"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
            />
            <input
              type="url"
              value={replaceUrl}
              onChange={(e) => setReplaceUrl(e.target.value)}
              placeholder={tx(lang, 'Lien URL', 'Lien URL', 'URL Link', 'Kiungo cha URL')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <input type="date" value={replaceStart} onChange={(e) => setReplaceStart(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num" />
              <input type="date" value={replaceEnd} onChange={(e) => setReplaceEnd(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num" />
            </div>
            <label className="w-full rounded-xl border border-dashed border-slate-300 px-3 py-2 flex items-center gap-2 cursor-pointer bg-slate-50 font-bold">
              <Upload className="w-4 h-4 text-[#00C2A8]" />
              <span>
                {replaceLogo
                  ? tx(lang, 'Nouveau logo importé ✓', 'Logo ya sika ekoti ✓', 'New logo uploaded ✓', 'Nembo mpya imepakiwa ✓')
                  : tx(lang, 'Importer nouveau logo (optionnel)', 'Kotisa logo ya sika (optionnel)', 'Upload new logo (optional)', 'Pakia nembo mpya (hiari)')}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const url = await compressImageFile(f, 512, 0.85);
                  setReplaceLogo(url);
                }}
              />
            </label>
            <button type="submit" disabled={savingPartner} className="w-full py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold">
              {savingPartner
                ? tx(lang, 'Remplacement...', 'Ezali kokitisa...', 'Replacing...', 'Inabadilisha...')
                : tx(lang, 'REMPLACER MAINTENANT', 'KITISA SIKOYO', 'REPLACE NOW', 'BADILISHA SASA')}
            </button>
          </form>
        </div>
      )}

      {pendingBackupImport && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200 text-xs shadow-2xl my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-base text-[#071A3E] flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                {tx(lang, "Confirmer l'importation des données", 'Ndima bokotisi ya ba données', 'Confirm Data Import', 'Thibitisha Uingizaji wa Data')}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPendingBackupImport(null);
                  setImportConfirmPhrase('');
                }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-slate-600 leading-relaxed">
              {tx(lang, 'Fichier sélectionné :', 'Fisyé eponami :', 'Selected file:', 'Faili iliyochaguliwa:')} <strong>{pendingBackupImport.fileName}</strong>. {tx(lang, "Voulez-vous restaurer ces données ? Aucune réinitialisation n'est effectuée sans votre confirmation :", 'Olingi kozongisa ba données oyo ? Eloko ekobongwana te soki ondima te :', 'Do you want to restore this data? No reset is performed without your confirmation:', 'Je, unataka kurejesha data hizi? Hakuna uwekaji upya utakaofanyika bila uthibitisho wako:')}
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 border border-slate-200 p-3 font-semibold text-[#071A3E]">
              <span>{tx(lang, 'Membres :', 'Basangani :', 'Members:', 'Wanachama:')} {pendingBackupImport.summary.users}</span>
              <span>{tx(lang, 'Experts / Vendeurs :', 'Ba Experts / Batekisi :', 'Experts / Sellers:', 'Wataalamu / Wauzaji:')} {pendingBackupImport.summary.providers}</span>
              <span>{tx(lang, 'Partenaires :', 'Bapartenaire :', 'Partners:', 'Washirika:')} {pendingBackupImport.summary.partners}</span>
              <span>{tx(lang, 'Campagnes Pub :', 'Bakampanye Pub :', 'Ad Campaigns:', 'Kampeni za Matangazo:')} {pendingBackupImport.summary.billboardAds}</span>
              <span>{tx(lang, 'Produits Marché :', 'Biloko ya Zando :', 'Market Products:', 'Bidhaa za Soko:')} {pendingBackupImport.summary.materials}</span>
              <span>{tx(lang, 'Devis :', 'Ba Devis :', 'Quotes:', 'Nukuu:')} {pendingBackupImport.summary.quotes}</span>
              <span>{tx(lang, 'Factures :', 'Ba Factures :', 'Invoices:', 'Ankara:')} {pendingBackupImport.summary.invoices}</span>
              <span>{tx(lang, 'Demandes :', 'Basenga :', 'Requests:', 'Maombi:')} {pendingBackupImport.summary.problemRequests}</span>
            </div>
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-[#071A3E]">
                Tapez <span className="font-mono text-red-700">CONFIRMER</span> pour autoriser la restauration (sauvegarde auto préalable incluse) :
              </label>
              <input
                type="text"
                value={importConfirmPhrase}
                onChange={(e) => setImportConfirmPhrase(e.target.value)}
                placeholder="CONFIRMER"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs uppercase"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setPendingBackupImport(null);
                  setImportConfirmPhrase('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold"
              >
                {tx(lang, 'Annuler', 'Tika', 'Cancel', 'Ghairi')}
              </button>
              <button
                type="button"
                disabled={importingBackup || importConfirmPhrase.trim().toUpperCase() !== 'CONFIRMER'}
                onClick={() => {
                  const phrase = importConfirmPhrase;
                  setImportConfirmPhrase('');
                  void handleConfirmBackupImport(phrase);
                }}
                className="px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold disabled:opacity-45"
              >
                {importingBackup
                  ? tx(lang, 'Restauration...', 'Ezali kozongisa...', 'Restoring...', 'Inarejesha...')
                  : tx(lang, 'Confirmer et Importer', 'Ndima mpe Kotisa', 'Confirm & Import', 'Thibitisha na Ingiza')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showCreateMemberModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form
            onSubmit={handleCreateAndActivateMember}
            className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-3 border-2 border-[#071A3E] text-xs shadow-2xl my-auto max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[90vh] overflow-y-auto overscroll-contain"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display font-extrabold text-base text-[#071A3E]">
                  [ {tx(lang, 'CRÉER UN COMPTE POUR LUI', 'SALELA YE COMPTE', 'CREATE ACCOUNT FOR MEMBER')} ]
                </h3>
                <p className="text-[11px] text-slate-600">
                  {tx(lang, 'Création + activation immédiate du profil en CDF', 'Kosala mpe kofungola mbala moko', 'Create & activate CDF profile immediately')}
                </p>
              </div>
              <button type="button" onClick={() => setShowCreateMemberModal(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Nom complet *', 'Kombo *', 'Full name *')}</label>
                <input
                  type="text"
                  required
                  value={createMemName}
                  onChange={(e) => setCreateMemName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Téléphone WhatsApp *', 'Telefone *', 'Phone *')}</label>
                <input
                  type="tel"
                  required
                  value={createMemPhone}
                  onChange={(e) => setCreateMemPhone(e.target.value)}
                  placeholder="+243 ..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Type de profil', 'Lolenge ya profil', 'Profile Type')}</label>
                <select
                  value={createMemAccountCat}
                  onChange={(e) => {
                    const nextCat = e.target.value as AccountCategory;
                    setCreateMemAccountCat(nextCat);
                    setCreateMemRole(nextCat === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE');
                    const p = getCategoryPriceForProfile(data?.subscriptionConfig, nextCat, createMemCatCode);
                    setCreateMemAmountCdf(String(p));
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="EXPERT">Expert</option>
                  <option value="VENDEUR">Vendeur</option>
                  <option value="FOURNISSEUR">Fournisseur</option>
                  <option value="ENTREPRISE">Entreprise</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Métier / Spécialité', 'Mosala', 'Profession / Trade')}</label>
                <input
                  type="text"
                  value={createMemProfession}
                  onChange={(e) => setCreateMemProfession(e.target.value)}
                  placeholder="Ex: Plombier, Quincaillerie..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Province</label>
                <select
                  value={createMemProvince}
                  onChange={(e) => {
                    setCreateMemProvince(e.target.value);
                    setCreateMemCommune((DRC_PROVINCE_CITIES[e.target.value] || ['Centre-Ville'])[0]);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {DRC_PROVINCES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Commune / Ville', 'Komini / Engumba', 'Municipality / City')}</label>
                <input
                  type="text"
                  value={createMemCommune}
                  onChange={(e) => setCreateMemCommune(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Catégorie', 'Catégorie', 'Plan')}</label>
                <select
                  value={createMemCatCode}
                  onChange={(e) => {
                    const nextCode = e.target.value as SubscriptionCategoryCode;
                    setCreateMemCatCode(nextCode);
                    const p = getCategoryPriceForProfile(data?.subscriptionConfig, createMemAccountCat, nextCode);
                    setCreateMemAmountCdf(String(p));
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  {CATEGORY_CODES.map((c) => (
                    <option key={c} value={c}>{SUBSCRIPTION_CATEGORIES[c].fullLabel}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Opérateur', 'Opérateur', 'Operator')}</label>
                <select
                  value={createMemOperator}
                  onChange={(e) => setCreateMemOperator(e.target.value as PaymentOperator)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="M-Pesa">Vodacom M-Pesa</option>
                  <option value="Orange Money">Orange Money</option>
                  <option value="Airtel Money">Airtel Money</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Montant CDF', 'Motango CDF', 'Amount CDF')}</label>
                <input
                  type="number"
                  min={500}
                  required
                  value={createMemAmountCdf}
                  onChange={(e) => setCreateMemAmountCdf(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Référence paiement (optionnel)', 'Referansi ya lifuti (optionnel)', 'Payment reference (optional)')}
              </label>
              <input
                type="text"
                value={createMemTxRef}
                onChange={(e) => setCreateMemTxRef(e.target.value)}
                placeholder="Ex: DL156RYIX6L (ou auto-généré)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num uppercase"
              />
            </div>

            <button
              type="submit"
              disabled={creatingMember}
              className="w-full py-3 rounded-xl bg-[#00C2A8] hover:bg-[#00b098] text-[#071A3E] font-extrabold disabled:opacity-60"
            >
              {creatingMember
                ? tx(lang, 'Création & Activation...', 'Ezali kosala...', 'Creating & Activating...')
                : `[ ${tx(lang, 'ACTIVER SON COMPTE', 'FUNGOLA COMPTE NA YE', 'ACTIVATE ACCOUNT')} ]`}
            </button>
          </form>
        </div>
      )}
    </>
  );
};
