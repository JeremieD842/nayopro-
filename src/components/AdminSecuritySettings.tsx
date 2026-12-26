import React, { useState } from 'react';
import {
  ClipboardList,
  Download,
  Eye,
  KeyRound,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { api, buildWhatsAppLink } from '../lib/api.ts';
import { formatSpaced } from '../lib/currency.tsx';
import { formatDateTimeExactCongo } from '../lib/currencyMath.ts';
import {
  COLLECTIONS,
  deleteFirestoreDocAdmin,
  fileToCompressedBannerUrl,
  formatHeureCongo,
  updateAlerteSosStatusOnline,
  updateDemandeStatusOnline,
} from '../lib/firestoreSync.ts';
import { SITE_LANGUAGES, tx, useLanguage } from '../lib/i18n.tsx';
import { MEDIA_UPLOAD_LIMIT_BANNER, PHOTO_ONLY_INPUT_ACCEPT } from '../lib/mediaUpload.ts';
import { BusyLabel } from '../lib/useActionLock.ts';
import type { BlockedAttemptRecord } from '../types.ts';
import { BossAssistantReportsPanel } from './BossAssistantReportsPanel.tsx';
import {
  type AdminCoreContext,
  formatDateTimeFr,
  readFileAsDataUrlWithNotice,
} from './admin/AdminShared.ts';
import type {
  AdminMembersController,
  AdminOpsCatalogController,
  AdminSecurityBossController,
} from './admin/useAdminOpsCatalog.ts';

interface AdminSecuritySettingsProps {
  core: AdminCoreContext;
  ops: AdminOpsCatalogController;
  members: AdminMembersController;
  boss: AdminSecurityBossController;
}

export const AdminSecuritySettings: React.FC<AdminSecuritySettingsProps> = ({
  core,
  ops,
  members,
  boss,
}) => {
  const { tr: siteTr } = useLanguage();
  const [confirmingCleanup, setConfirmingCleanup] = useState(false);
  const [cleanupConfirmPhrase, setCleanupConfirmPhrase] = useState('');
  const {
    lang,
    data,
    menu,
    setActionNotice,
    notifySuccess,
    notifyError,
    loadOverview,
    loadFirestoreAdminData,
    onDataChanged,
    runLocked,
    isLocked,
  } = core;

  const {
    firestoreBlockedAttempts,
    importBackupInputRef,
    exportingBackup,
    importingBackup,
    handleReviewBlockedAttempt,
    handleExportAllData,
  } = boss;

  const { handleBlockUser } = members;

  const {
    convFilter,
    setConvFilter,
    setConversationModal,
    setSosMapModal,
    runningCleanup,
    setRunningCleanup,
    downloadingTrace,
    setDownloadingTrace,
    dailyReport,
    reportQuestion,
    setReportQuestion,
    reportQuestionCustomRef,
    reportLoading,
    selectedMissingDeptId,
    setSelectedMissingDeptId,
    settingsForm,
    setSettingsForm,
    savingSettings,
    maxPriceFilterInput,
    setMaxPriceFilterInput,
    usdRateInput,
    setUsdRateInput,
    eurRateInput,
    setEurRateInput,
    savingAppSettings,
    defaultLanguageInput,
    setDefaultLanguageInput,
    enabledLanguagesInput,
    setEnabledLanguagesInput,
    savingLanguageSettings,
    priorityPhotoInput,
    setPriorityPhotoInput,
    priorityTitleInput,
    setPriorityTitleInput,
    priorityLinkInput,
    setPriorityLinkInput,
    savingPriorityPhoto,
    bannersList,
    editingBannerId,
    setEditingBannerId,
    bannerTitleInput,
    setBannerTitleInput,
    bannerPhotoInput,
    setBannerPhotoInput,
    bannerWhatsappInput,
    setBannerWhatsappInput,
    bannerDescInput,
    setBannerDescInput,
    savingBanner,
    partnersFirestoreList,
    secCPartnerName,
    setSecCPartnerName,
    secCPartnerLogo,
    setSecCPartnerLogo,
    secCPartnerWhatsapp,
    setSecCPartnerWhatsapp,
    savingSecCPartner,
    credCurrentPass,
    setCredCurrentPass,
    credNewWhatsapp,
    setCredNewWhatsapp,
    credNewPass,
    setCredNewPass,
    savingCreds,
    syncingFirestore,
    verifyingClient,
    firestoreSosAlerts,
    firestoreCandidats,
    firestoreDemandes,
    loadingFirestoreAdmin,
    handleSaveCredentialsSubmit,
    handleSyncAllToFirebase,
    handleVerifyClientMode,
    handleQueryNayoReport,
    handleMissingServiceDecision,
    handleSaveSettings,
    handleSaveAppSettings,
    handleSaveLanguageSettings,
    handlePublishPriorityPhoto,
    handlePublishBanner,
    handleDeleteBanner,
    handlePublishSecCPartner,
    handleDeleteSecCPartner,
    filteredConversations,
    reportWhatsappSummary,
  } = ops;

  if (!data) return null;

  return (
    <>
      {menu === 'security' && (
        <div className="space-y-6">
          {/* 0. [ SÉCURITÉ - TENTATIVES BLOQUÉES ] EN DIRECT */}
          {(() => {
            const attMap = new Map<string, BlockedAttemptRecord>();
            for (const a of data.blockedAttempts || []) attMap.set(a.id, a);
            for (const a of firestoreBlockedAttempts) attMap.set(a.id, a);
            const allBlocked = Array.from(attMap.values()).sort(
              (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
            );
            return (
              <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display font-extrabold text-base text-[#071A3E] flex items-center gap-2">
                      <Lock className="w-5 h-5 text-red-600" />
                      [ {tx(lang, 'SÉCURITÉ - TENTATIVES BLOQUÉES', 'BOBATELI - MEKANO EBOYAMI', 'SECURITY - BLOCKED ATTEMPTS')} ] ({allBlocked.length})
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {tx(
                        lang,
                        'Surveillance temps réel des références en double, faux numéros, captures expirées ou incomplètes.',
                        'Bolandi ya ba références ya kokosa, ba nimero ya lokuta mpe ba captures ya kala.',
                        'Live feed of duplicate references, wrong recipient numbers, expired or cropped screenshots.'
                      )}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-xl bg-red-100 text-red-900 font-mono-num text-xs font-extrabold">
                    {allBlocked.filter((a) => !a.reviewed).length} {tx(lang, 'non vérifiées', 'etalami te', 'unreviewed')}
                  </span>
                </div>

                {allBlocked.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    {tx(lang, 'Aucune tentative suspecte détectée.', 'Likambo ya mabe moko te.', 'No suspicious attempts detected.')}
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                    {allBlocked.map((att) => (
                      <div
                        key={att.id}
                        className={`rounded-2xl border p-3.5 text-xs space-y-2 ${
                          att.reviewed ? 'bg-slate-50 border-slate-200' : 'bg-red-50/80 border-red-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-red-700 text-white font-mono-num font-extrabold text-[10px]">
                              {att.reasonCode}
                            </span>
                            <strong className="text-[#071A3E]">{att.userName || '-'}</strong>
                            <span className="font-mono-num text-slate-600">{att.userPhone || '-'}</span>
                          </div>
                          <span className="text-[11px] font-mono-num text-slate-600">
                            {formatDateTimeExactCongo(att.createdAt, lang).full}
                          </span>
                        </div>
                        <p className="font-mono-num text-slate-800">
                          {att.operator} · Réf: <strong>{att.transactionRef || '-'}</strong>
                          {att.paidAmountCdf ? ` · ${formatSpaced(att.paidAmountCdf)} CDF` : ''}
                          {att.recipientPhone ? ` · Dest: ${att.recipientPhone}` : ''}
                        </p>
                        <p className="text-slate-700 font-semibold">{att.detail}</p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {!att.reviewed ? (
                            <button
                              type="button"
                              onClick={() => void handleReviewBlockedAttempt(att.id)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold"
                            >
                              {tx(lang, 'MARQUER VÉRIFIÉ', 'TALA', 'MARK REVIEWED')}
                            </button>
                          ) : (
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-bold text-[11px]">
                              ✓ {tx(lang, 'Vérifié', 'Etalami', 'Reviewed')}
                            </span>
                          )}
                          {att.userId && att.userId !== 'guest' && (
                            <button
                              type="button"
                              onClick={() => att.userId && void handleBlockUser(att.userId, 'BLOCK', `Sécurité: ${att.reasonCode}`)}
                              className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-extrabold"
                            >
                              {tx(lang, 'BLOQUER DÉFINITIVEMENT', 'KANGA LIBELA', 'PERMANENTLY BLOCK')}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* 1. ALERTES SOS (SERVEUR + FIRESTORE TEMPS RÉEL) */}
          <div className="bg-white rounded-2xl border-2 border-red-400 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-extrabold text-base text-red-900 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-red-600" />
                {tx(lang, 'Alertes SOS Urgence', 'Bikelelo ya SOS Urgence', 'SOS Emergency Alerts', 'Arifa za Dharura SOS')} ({(data.sosAlerts?.length || 0) + firestoreSosAlerts.length}) — {tx(lang, 'Traçabilité 24h/24', 'Bolandi 24h/24', '24/7 Traceability', 'Ufuatiliaji 24/7')}
              </h2>
              <button
                type="button"
                disabled={loadingFirestoreAdmin}
                onClick={() => void loadFirestoreAdminData(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {loadingFirestoreAdmin ? tx(lang, 'Chargement...', 'Ezali kozwa...', 'Loading...', 'Inapakia...') : tx(lang, 'Actualiser SOS & Candidats Firebase', 'Zongisa SOS & Candidats Firebase', 'Refresh SOS & Firebase Applicants', 'Sasisha SOS & Waombaji')}
              </button>
            </div>

            {firestoreSosAlerts.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-red-700">
                  {tx(lang, 'Alertes SOS Firestore en direct', 'Bikelelo SOS Firestore sikoyo', 'Live Firestore SOS Alerts', 'Arifa za SOS za Moja kwa Moja')} ({firestoreSosAlerts.length})
                </p>
                {firestoreSosAlerts.map((fsSos) => (
                  <div key={fsSos.id} className="rounded-2xl border-2 border-red-300 bg-red-50 p-4 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-red-950">
                        <span className="px-2 py-0.5 rounded bg-red-700 text-white font-mono-num mr-2">
                          FIRESTORE-SOS
                        </span>
                        {fsSos.reporterName} {fsSos.reporterMatricule ? `(${fsSos.reporterMatricule})` : ''} · {fsSos.reporterPhone || tx(lang, 'Tél non saisi', 'Telefone ekomami te', 'Phone not entered', 'Simu haijawekwa')}
                      </span>
                      <span className="px-2.5 py-0.5 rounded font-extrabold bg-white border border-red-300 text-red-800">
                        {fsSos.status} · {formatDateTimeFr(fsSos.createdAt)}
                      </span>
                    </div>
                    <p className="font-semibold text-red-950">
                      {tx(lang, 'Position', 'Esika', 'Location', 'Mahali')} : {fsSos.commune} {fsSos.note ? `· ${fsSos.note}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {fsSos.mapsUrl && (
                        <a
                          href={fsSos.mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#071A3E] text-white font-bold"
                        >
                          <MapPin className="w-3.5 h-3.5 text-[#00C2A8]" />
                          {tx(lang, 'VOIR POSITION GPS', 'TALA ESIKA GPS', 'VIEW GPS LOCATION', 'TAZAMA ENEO GPS')}
                        </a>
                      )}
                      {fsSos.reporterPhone && (
                        <a
                          href={`tel:${fsSos.reporterPhone.replace(/[^\d+]/g, '')}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#00C2A8]" />
                          {siteTr.btn_call.toUpperCase()}
                        </a>
                      )}
                      {fsSos.reporterPhone && (
                        <a
                          href={buildWhatsAppLink(`Urgence NAYOPRO: nous avons reçu votre alerte SOS à ${fsSos.commune}.`, fsSos.reporterPhone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold"
                        >
                          WHATSAPP
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void updateAlerteSosStatusOnline(fsSos.id, 'PRIS EN CHARGE')
                            .then(() => {
                              notifySuccess(tx(lang, `SOS pris en charge · Firebase - ${formatHeureCongo()}`, `SOS ezwami · Firebase - ${formatHeureCongo()}`, `SOS handled · Firebase - ${formatHeureCongo()}`, `SOS inashughulikiwa - ${formatHeureCongo()}`));
                              return loadFirestoreAdminData(false);
                            })
                            .catch((err) => notifyError(err, tx(lang, 'Erreur mise à jour SOS.', 'Libunga na kobongisa SOS.', 'SOS update error.', 'Hitilafu ya kusasisha SOS.')))
                        }
                        className="px-3 py-1.5 rounded-xl bg-amber-400 text-[#071A3E] font-extrabold"
                      >
                        {tx(lang, 'PRENDRE EN CHARGE', 'ZWA LISUNGI', 'HANDLE', 'SHUGHULIKIA')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void updateAlerteSosStatusOnline(fsSos.id, 'RÉSOLU')
                            .then(() => {
                              notifySuccess(tx(lang, `SOS marqué Résolu · Firebase - ${formatHeureCongo()}`, `SOS esili · Firebase - ${formatHeureCongo()}`, `SOS marked Resolved · Firebase - ${formatHeureCongo()}`, `SOS imetatuliwa - ${formatHeureCongo()}`));
                              return loadFirestoreAdminData(false);
                            })
                            .catch((err) => notifyError(err, tx(lang, 'Erreur mise à jour SOS.', 'Libunga na kobongisa SOS.', 'SOS update error.', 'Hitilafu ya kusasisha SOS.')))
                        }
                        className="px-3 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                      >
                        {tx(lang, 'MARQUER RÉSOLU', 'KOMA ESILI', 'MARK RESOLVED', 'WEKA IMETATULIWA')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!data.sosAlerts || data.sosAlerts.length === 0 ? (
              firestoreSosAlerts.length === 0 && <p className="text-xs text-slate-500">{tx(lang, 'Aucune alerte SOS déclenchée.', 'Bikelelo ya SOS ezali te.', 'No SOS alerts triggered.', 'Hakuna arifa za SOS.')}</p>
            ) : (
              <div className="space-y-3">
                {data.sosAlerts.map((sos) => (
                  <div key={sos.id} className="rounded-2xl border border-red-200 bg-red-50/60 p-4 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-red-950">
                        <span className="px-2 py-0.5 rounded bg-red-700 text-white font-mono-num mr-2">
                          {sos.sosNumber}
                        </span>
                        {sos.userName} ({sos.userMatricule}) · {sos.userPhone}
                      </span>
                      <span className="px-2 py-0.5 rounded font-extrabold bg-white border border-red-200 text-red-800">
                        {sos.status}
                      </span>
                    </div>
                    <p className="font-semibold text-red-950">{tx(lang, 'Motif', 'Ntina', 'Reason', 'Sababu')} : {sos.reason}</p>
                    <p className="text-slate-700">
                      {tx(lang, 'Adresse', 'Adresi', 'Address', 'Anwani')} : {sos.province} · {sos.commune}
                      {sos.quartier ? ` · Q/${sos.quartier}` : ''}
                      {sos.avenue ? ` · Av. ${sos.avenue}` : ''}
                      {sos.parcelNumber ? ` · N° ${sos.parcelNumber}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSosMapModal(sos)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#071A3E] text-white font-bold"
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#00C2A8]" />
                        {tx(lang, 'VOIR SUR LA CARTE', 'TALA NA KARTE', 'VIEW ON MAP', 'TAZAMA KWENYE RAMANI')}
                      </button>
                      <a
                        href={`tel:${sos.userPhone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#00C2A8]" />
                        {siteTr.btn_call.toUpperCase()}
                      </a>
                      <a
                        href={buildWhatsAppLink(`Urgence NAYOPRO ${sos.sosNumber}: nous intervenons.`, sos.userPhone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold"
                      >
                        WHATSAPP
                      </a>
                      <button
                        type="button"
                        onClick={() => void api.adminUpdateSosStatus(sos.id, 'RÉSOLU').then(() => loadOverview())}
                        className="px-3 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                      >
                        {tx(lang, 'MARQUER RÉSOLU', 'KOMA ESILI', 'MARK RESOLVED', 'WEKA IMETATULIWA')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 2. CONVERSATIONS & SIGNALEMENTS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Conversations Surveillées', 'Masolo Ezali Kotalama', 'Monitored Conversations', 'Mazungumzo Yanayofuatiliwa')} ({filteredConversations.length})
                </h3>
                <div className="flex gap-1 text-[11px]">
                  {(['all', 'suspect', 'reported'] as const).map((cf) => (
                    <button
                      key={cf}
                      type="button"
                      onClick={() => setConvFilter(cf)}
                      className={`px-2.5 py-1 rounded-lg font-bold ${
                        convFilter === cf ? 'bg-[#071A3E] text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {cf === 'all' ? tx(lang, 'Toutes', 'Nyonso', 'All', 'Zote') : cf === 'suspect' ? tx(lang, 'Mots suspects', 'Maloba ya mabe', 'Suspect words', 'Maneno ya shaka') : tx(lang, 'Signalées', 'Efundami', 'Reported', 'Yameripotiwa')}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {filteredConversations.map((conv) => (
                  <div key={conv.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1.5">
                    <p className="font-bold text-[#071A3E]">
                      {conv.clientName} ({conv.clientMatricule}) ↔ {conv.partnerName} ({conv.partnerMatricule})
                    </p>
                    <p className="text-slate-500">{conv.subject}</p>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConversationModal(conv)}
                        className="px-2.5 py-1 rounded bg-[#071A3E] text-white font-bold"
                      >
                        {tx(lang, 'Lire Messages', 'Tanga Sango', 'Read Messages', 'Soma Ujumbe')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBlockUser(conv.partnerUserId, 'BLOCK', tx(lang, 'Sécurité conversation', 'Bobateli ya masolo', 'Conversation security', 'Usalama wa mazungumzo'))}
                        className="px-2.5 py-1 rounded bg-red-600 text-white font-bold"
                      >
                        {tx(lang, 'Bloquer', 'Kanga', 'Block', 'Zuia')} {conv.partnerMatricule}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="font-display font-bold text-sm text-[#071A3E]">
                {tx(lang, 'Signalements Clients', 'Bafundi ya Ba Clients', 'Client Reports', 'Ripoti za Wateja')} ({data.reports.length})
              </h3>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {data.reports.map((rep) => (
                  <div key={rep.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
                    <div className="flex justify-between">
                      <strong>{rep.reportedUserName || rep.providerName}</strong>
                      <span className={rep.status === 'Ouvert' ? 'text-red-600 font-bold' : 'text-emerald-700 font-bold'}>
                        {rep.status}
                      </span>
                    </div>
                    <p className="text-slate-600">{rep.reason}</p>
                    {rep.status === 'Ouvert' && (
                      <button
                        type="button"
                        onClick={() => void api.adminResolveReport(rep.id, false).then(() => loadOverview())}
                        className="px-2.5 py-1 rounded bg-[#00C2A8] text-[#071A3E] font-bold"
                      >
                        {tx(lang, 'Marquer Résolu', 'Koma Esili', 'Mark Resolved', 'Weka Imetatuliwa')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 3. TRAÇABILITÉ INALTÉRABLE + DOSSIER COMPLET POLICE/JUSTICE */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-[#00C2A8]" />
                {tx(lang, 'Journal de Traçabilité Inaltérable', 'Buku ya Bolandi ya Solo', 'Immutable Audit Log', 'Kumbukumbu ya Ukaguzi')} ({data.traceabilityJournal?.length || 0})
              </h3>
              <div className="flex flex-wrap gap-2">
                {confirmingCleanup ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 border border-amber-300 px-3 py-1.5">
                    <span className="text-[11px] font-bold text-amber-950">
                      {tx(
                        lang,
                        'Sauvegarde auto préalable + nettoyage inactifs ?',
                        'Kobomba liboso + bopeto ya bazangi mosala?',
                        'Auto-backup first + clean inactive accounts?',
                        'Hifadhi nakala kwanza + safisha akaunti zisizotumika?'
                      )}
                    </span>
                    <input
                      type="text"
                      value={cleanupConfirmPhrase}
                      onChange={(e) => setCleanupConfirmPhrase(e.target.value)}
                      placeholder="Taper NETTOYER"
                      className="px-2 py-1 rounded-lg border border-amber-400 bg-white text-[#071A3E] text-[11px] font-mono w-32"
                    />
                    <button
                      type="button"
                      disabled={runningCleanup || cleanupConfirmPhrase.trim().toUpperCase() !== 'NETTOYER'}
                      onClick={() => {
                        setRunningCleanup(true);
                        void api
                          .adminRunInactivityCleanup(true, 'NETTOYER')
                          .then((r) => {
                            setConfirmingCleanup(false);
                            setCleanupConfirmPhrase('');
                            setActionNotice(
                              tx(
                                lang,
                                `Nettoyage inactivité effectué (sauvegarde préalable vérifiée) : ${r.result.warned} averti(s), ${r.result.cleaned} nettoyé(s).`,
                                `Bopeto ya bozangi mosala esali: ${r.result.warned} bakebisami, ${r.result.cleaned} balongwami.`,
                                `Inactivity cleanup done (pre-backup verified): ${r.result.warned} warned, ${r.result.cleaned} cleaned.`,
                                `Usafishaji umekamilika: ${r.result.warned} wameonywa, ${r.result.cleaned} wamesafishwa.`
                              )
                            );
                            loadOverview();
                          })
                          .catch((err) => {
                            notifyError(
                              err instanceof Error
                                ? err.message
                                : tx(lang, 'Échec du nettoyage inactivité.', 'Bopeto elongi te.', 'Inactivity cleanup failed.', 'Usafishaji umeshindikana.')
                            );
                          })
                          .finally(() => setRunningCleanup(false));
                      }}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-extrabold disabled:opacity-45"
                    >
                      {runningCleanup ? '...' : tx(lang, 'Confirmer', 'Ndima', 'Confirm', 'Thibitisha')}
                    </button>
                    <button
                      type="button"
                      disabled={runningCleanup}
                      onClick={() => {
                        setConfirmingCleanup(false);
                        setCleanupConfirmPhrase('');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 text-[11px] font-bold"
                    >
                      {tx(lang, 'Annuler', 'Tika', 'Cancel', 'Ghairi')}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={runningCleanup}
                    onClick={() => setConfirmingCleanup(true)}
                    className="px-3.5 py-2 rounded-xl bg-amber-100 text-amber-950 text-xs font-extrabold"
                  >
                    {runningCleanup ? '...' : tx(lang, 'Vérifier Inactivité', 'Tala Bozangi Mosala', 'Check Inactivity', 'Kagua Kutofanya Kazi')}
                  </button>
                )}
                <button
                  type="button"
                  disabled={downloadingTrace || isLocked('dl-trace')}
                  onClick={() =>
                    void runLocked(
                      'dl-trace',
                      async () => {
                        setDownloadingTrace(true);
                        try {
                          await api.adminDownloadTraceabilityHtml();
                        } finally {
                          setDownloadingTrace(false);
                        }
                      },
                      { minSpinnerMs: 280 }
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-extrabold disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <BusyLabel
                    busy={downloadingTrace || isLocked('dl-trace')}
                    label={tx(lang, 'TÉLÉCHARGER LE DOSSIER COMPLET', 'KITISA DOSSIER MOBIMBA', 'DOWNLOAD FULL AUDIT FILE', 'PAKUA FAILI KAMILI')}
                    loadingText={tx(lang, 'Chargement...', 'Ezali kozwa...', 'Loading...', 'Inapakia...')}
                    icon={<Download className="w-4 h-4" />}
                  />
                </button>
              </div>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {(data.traceabilityJournal || []).map((entry) => (
                <div key={entry.id} className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] font-mono-num font-bold mr-2">
                        {entry.traceNumber}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-200 font-bold mr-2">{entry.category}</span>
                      <strong>{entry.actorName}</strong>
                    </span>
                    <span className="font-mono-num text-slate-500">
                      {new Date(entry.createdAt).toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')}
                    </span>
                  </div>
                  <p className="text-slate-700 mt-1">{entry.summary}</p>
                </div>
              ))}
            </div>
          </div>

          {/* 4. SUIVI CV & OFFRES EMPLOI + APPELS NORMAUX */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Offres Emploi & Candidats CV', 'Misala & Ba Candidats CV', 'Job Offers & CV Applicants', 'Nafasi za Kazi & CV')} ({data.jobs.length} / {data.applications.length + firestoreCandidats.length} CV)
                </h3>
                <button
                  type="button"
                  onClick={() => void loadFirestoreAdminData(true)}
                  className="px-2.5 py-1 rounded-lg bg-[#071A3E] text-[#FFC107] text-[11px] font-bold"
                >
                  {tx(lang, 'Charger CV Firebase', 'Zwa CV Firebase', 'Load Firebase CVs', 'Pakia CV Firebase')}
                </button>
              </div>
              {firestoreCandidats.length > 0 && (
                <div className="space-y-2 max-h-56 overflow-y-auto border-b border-slate-200 pb-3">
                  <p className="text-[11px] font-extrabold text-[#00C2A8] uppercase">
                    {tx(lang, 'Candidatures Spontanées / Firebase', 'Ba Candidatures Firebase', 'Spontaneous / Firebase Applications', 'Maombi ya Kazi Firebase')} ({firestoreCandidats.length})
                  </p>
                  {firestoreCandidats.map((cand) => (
                    <div key={cand.id} className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {cand.passportPhotoDataUrl && (
                            <img
                              src={cand.passportPhotoDataUrl}
                              alt={cand.fullName}
                              className="w-8 h-8 rounded-lg object-cover border border-slate-200"
                            />
                          )}
                          <div>
                            <p className="font-bold text-[#071A3E]">{cand.fullName}</p>
                            <p className="text-[11px] text-slate-600">
                              {cand.desiredTrade || cand.jobTitle} · {cand.commune} {cand.experience ? `· ${cand.experience}` : ''}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void deleteFirestoreDocAdmin(COLLECTIONS.candidats, cand.id)
                              .then(() => {
                                notifySuccess(tx(lang, `Candidature supprimée de Firebase - ${formatHeureCongo()}`, `Candidature elongwami na Firebase - ${formatHeureCongo()}`, `Application deleted from Firebase - ${formatHeureCongo()}`, `Ombi limefutwa - ${formatHeureCongo()}`));
                                return loadFirestoreAdminData(false);
                              })
                              .catch((err) => notifyError(err, tx(lang, 'Erreur suppression candidature.', 'Libunga na kolongola candidature.', 'Error deleting application.', 'Hitilafu ya kufuta ombi.')))
                          }
                          className="px-2 py-1 rounded bg-red-50 text-red-700 font-bold"
                        >
                          {tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                        </button>
                      </div>
                      <p className="text-[11px] font-mono-num text-slate-700">
                        {tx(lang, 'Tél', 'Tél', 'Phone', 'Simu')}: {cand.whatsapp} · Email: {cand.email}
                      </p>
                      {cand.cvDataUrl && (
                        <button
                          type="button"
                          disabled={isLocked(`dl-cv-${cand.id}`)}
                          onClick={() =>
                            void runLocked(
                              `dl-cv-${cand.id}`,
                              () => {
                                const a = document.createElement('a');
                                a.href = cand.cvDataUrl!;
                                a.download = cand.cvFileName || `CV-${cand.fullName}.pdf`;
                                document.body.appendChild(a);
                                a.click();
                                a.remove();
                              },
                              { minSpinnerMs: 280 }
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#071A3E] text-white font-bold text-[11px] disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          <BusyLabel
                            busy={isLocked(`dl-cv-${cand.id}`)}
                            label={`${tx(lang, 'Télécharger CV', 'Kitisa CV', 'Download CV', 'Pakua CV')} (${cand.cvFileName || 'CV'})`}
                            loadingText={tx(lang, 'Chargement...', 'Ezali kozwa...', 'Loading...', 'Inapakia...')}
                            icon={<Download className="w-3 h-3" />}
                          />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {data.jobs.map((job) => (
                  <div key={job.id} className="rounded-xl border border-slate-200 p-3 text-xs flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#071A3E]">{job.title} ({job.status})</p>
                      <p className="text-slate-500">{job.companyName} · {job.commune}</p>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => void api.adminJobAction(job.id, 'VALIDER').then(() => loadOverview())}
                        className="px-2 py-1 rounded bg-[#00C2A8] text-[#071A3E] font-bold"
                      >
                        {tx(lang, 'Valider', 'Ndima', 'Approve', 'Thibitisha')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void api.adminJobAction(job.id, 'SUSPENDRE').then(() => loadOverview())}
                        className="px-2 py-1 rounded bg-amber-100 text-amber-900 font-bold"
                      >
                        {tx(lang, 'Pause', 'Telemisa', 'Pause', 'Simamisha')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="font-display font-bold text-sm text-[#071A3E]">
                {tx(lang, 'Appels Normaux Enregistrés', 'Mabenga Ekomami', 'Logged Phone Calls', 'Simu Zilizorekodiwa')} ({data.callLogs?.length || 0})
              </h3>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {(data.callLogs || []).map((cl) => (
                  <div key={cl.id} className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs flex justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#071A3E]">{cl.callerName} → {cl.targetName}</p>
                      <p className="text-slate-500">{cl.service} · {cl.sourceBlock}</p>
                    </div>
                    <span className="font-mono-num text-slate-400">
                      {new Date(cl.createdAt).toLocaleTimeString(lang === 'en' ? 'en-US' : 'fr-FR')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {menu === 'assistant' && (
        <div className="space-y-5">
          <BossAssistantReportsPanel />
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#071A3E] text-white rounded-2xl p-5">
            <div>
              <p className="text-xs font-extrabold text-[#00C2A8]">{tx(lang, 'Assistant NAYO & Rapport Quotidien', 'Assistant NAYO & Lapolo ya Mokolo', 'NAYO Assistant & Daily Report', 'Msaidizi NAYO & Ripoti ya Kila Siku')}</p>
              <p className="text-xs text-slate-300 mt-1">
                {data.assistantMetrics?.totalConversations || 0} {tx(lang, 'conversations', 'masolo', 'conversations', 'mazungumzo')} · {data.assistantMetrics?.helpedCount || 0} {tx(lang, 'clients aidés', 'ba clients basungami', 'clients helped', 'wateja waliosaidiwa')} · {data.waitingDemands?.length || 0} {tx(lang, 'demandes en attente', 'basɛngi bazali kozela', 'pending requests', 'maombi yanayosubiri')}
              </p>
            </div>
            <a
              href={buildWhatsAppLink(reportWhatsappSummary, settingsForm.supportWhatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              {tx(lang, 'ENVOYER LE RAPPORT SUR MON WHATSAPP', 'TINDA LAPOLO NA WHATSAPP NA NGAI', 'SEND REPORT TO MY WHATSAPP', 'TUMA RIPOTI WHATSAPP')}
            </a>
          </div>

          <form onSubmit={(e) => void handleQueryNayoReport(e)} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="font-display font-bold text-sm text-[#071A3E]">{tx(lang, 'Interroger Assistant NAYO', 'Tuna Assistant NAYO', 'Ask NAYO Assistant', 'Uliza Msaidizi NAYO')}</h3>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={reportQuestion}
                onChange={(e) => {
                  reportQuestionCustomRef.current = e.target.value.trim().length > 0;
                  setReportQuestion(e.target.value);
                }}
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={reportLoading}
                className="px-4 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-extrabold whitespace-nowrap"
              >
                {reportLoading ? tx(lang, 'Analyse...', 'Ezali kotala...', 'Analyzing...', 'Inachambua...') : tx(lang, 'Analyser', 'Tala', 'Analyze', 'Chambua')}
              </button>
            </div>
            {dailyReport?.answerPrompt && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs font-semibold text-[#071A3E] whitespace-pre-line">
                {dailyReport.answerPrompt}
              </div>
            )}
          </form>

          {dailyReport && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Services Manquants Demandés', 'Misala Ezangi Esɛngami', 'Missing Requested Services', 'Huduma Zisizopo Zilizoombwa')} ({dailyReport.missingServices.length})
                </h3>
                {dailyReport.missingServices.length === 0 ? (
                  <p className="text-xs text-slate-500">Aucune donnée pour le moment.</p>
                ) : dailyReport.missingServices.map((ms) => (
                  <div key={ms.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-2">
                    <div className="flex justify-between">
                      <strong>{ms.label}</strong>
                      <span>{ms.count} {tx(lang, 'demande(s)', 'bosɛngi', 'request(s)', 'ombi')}</span>
                    </div>
                    {ms.addedToCatalog ? (
                      <p className="text-emerald-700 font-bold">✓ {tx(lang, 'Ajouté au catalogue', 'Ebakisami na catalogue', 'Added to catalog', 'Imeongezwa')}</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <select
                          value={selectedMissingDeptId[ms.id] || data.departments[0]?.id || 'dept-01'}
                          onChange={(e) =>
                            setSelectedMissingDeptId((prev) => ({ ...prev, [ms.id]: e.target.value }))
                          }
                          className="rounded-lg border border-slate-300 px-2 py-1 text-xs flex-1"
                        >
                          {data.departments.map((d) => (
                            <option key={d.id} value={d.id}>{d.name}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleMissingServiceDecision(ms.id, true)}
                          className="px-3 py-1 rounded-lg bg-[#00C2A8] text-[#071A3E] font-extrabold"
                        >
                          {tx(lang, 'OUI (Ajouter)', 'EE (Bakisa)', 'YES (Add)', 'NDIYO (Ongeza)')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMissingServiceDecision(ms.id, false)}
                          className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold"
                        >
                          {tx(lang, 'NON', 'TE', 'NO', 'HAPANA')}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Demandes Clients En Attente', 'Basɛngi ya Clients Bazali Kozela', 'Pending Client Requests', 'Maombi Yanayosubiri')} ({data.waitingDemands?.length || 0})
                </h3>
                {(data.waitingDemands || []).length === 0 ? (
                  <p className="text-xs text-slate-500">Aucune donnée pour le moment.</p>
                ) : (data.waitingDemands || []).map((dem) => (
                  <div key={dem.id} className="rounded-xl border border-slate-200 p-3 text-xs flex flex-wrap justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#071A3E]">{dem.service || dem.query} ({dem.status})</p>
                      <p className="text-slate-500">{dem.userName} · {dem.userPhone} · {dem.commune}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => void api.adminUpdateDemandStatus(dem.id, 'Résolue').then(() => loadOverview())}
                        className="px-2.5 py-1 rounded bg-[#00C2A8] text-[#071A3E] font-bold"
                      >
                        {tx(lang, 'Résolue', 'Esili', 'Resolved', 'Imetatuliwa')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Messages Contact Clients', 'Basango ya Contact Clients', 'Client Contact Messages', 'Ujumbe wa Mawasiliano ya Wateja')} ({(data.contactMessages || []).length})
                </h3>
                {(data.contactMessages || []).length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {tx(lang, 'Aucun message reçu depuis la page Contact pour le moment.', 'Nsango moko te ewuti na lokasa ya Contact mpo na sikoyo.', 'No messages received from the Contact page yet.', 'Hakuna ujumbe uliopokelewa kutoka ukurasa wa Mawasiliano bado.')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(data.contactMessages || []).map((cm) => (
                      <div key={cm.id} className="rounded-xl border border-slate-200 p-3 text-xs flex flex-wrap justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num font-extrabold text-[#071A3E]">{cm.messageNumber}</span>
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                cm.status === 'TRAITÉ'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : cm.status === 'LU'
                                    ? 'bg-sky-100 text-sky-900'
                                    : 'bg-amber-100 text-amber-950'
                              }`}
                            >
                              {cm.status}
                            </span>
                            <span className="font-bold text-[#071A3E]">{cm.subject}</span>
                            <span className="text-[11px] text-slate-500 font-mono-num">{formatDateTimeFr(cm.createdAt)}</span>
                          </div>
                          <p className="text-slate-800">{cm.message}</p>
                          <p className="text-slate-500">
                            {cm.name} {cm.phone ? `· ${cm.phone}` : ''} · {cm.commune}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {cm.phone && (
                            <a
                              href={buildWhatsAppLink(
                                `Bonjour ${cm.name}, suite à votre message NAYOPRO (${cm.messageNumber} — ${cm.subject}) : `,
                                cm.phone
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold"
                            >
                              WhatsApp
                            </a>
                          )}
                          {cm.status === 'NOUVEAU' && (
                            <button
                              type="button"
                              onClick={() => void api.adminUpdateContactMessageStatus(cm.id, 'LU').then(() => loadOverview(true))}
                              className="px-2.5 py-1 rounded bg-slate-100 text-[#071A3E] font-bold"
                            >
                              Marquer Lu
                            </button>
                          )}
                          {cm.status !== 'TRAITÉ' && (
                            <button
                              type="button"
                              onClick={() => void api.adminUpdateContactMessageStatus(cm.id, 'TRAITÉ').then(() => loadOverview(true))}
                              className="px-2.5 py-1 rounded bg-[#00C2A8] text-[#071A3E] font-bold"
                            >
                              Traité
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void api.adminUpdateContactMessageStatus(cm.id, 'DELETE').then(() => loadOverview(true))}
                            className="px-2.5 py-1 rounded bg-red-50 text-red-700 font-bold"
                          >
                            Supprimer
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {firestoreDemandes.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <h3 className="font-display font-bold text-sm text-[#071A3E]">
                    Demandes Clients Temps Réel Firebase ({firestoreDemandes.length})
                  </h3>
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {firestoreDemandes.slice(0, 40).map((fd) => (
                      <div key={fd.id} className="rounded-xl border border-slate-200 p-3 text-xs flex flex-wrap justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] text-[10px] font-black">
                              {fd.requestType}
                            </span>
                            <span className="font-bold text-[#071A3E]">
                              {fd.serviceLabel || fd.requestType} ({fd.status})
                            </span>
                            <span className="text-[11px] text-slate-500 font-mono-num">{formatDateTimeFr(fd.createdAt)}</span>
                          </div>
                          {fd.details && <p className="text-slate-700">{fd.details}</p>}
                          <p className="text-slate-500">
                            {fd.clientName} {fd.clientPhone ? `· ${fd.clientPhone}` : ''} · {fd.commune}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {fd.status !== 'TERMINEE' && (
                            <button
                              type="button"
                              onClick={() =>
                                void updateDemandeStatusOnline(fd.id, 'TERMINEE').then(() => loadFirestoreAdminData(false))
                              }
                              className="px-2.5 py-1 rounded bg-[#00C2A8] text-[#071A3E] font-bold"
                            >
                              Terminer
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {menu === 'settings' && (
        <div className="space-y-6">
          {/* A) PHOTO PRIORITAIRE */}
          <form
            onSubmit={handlePublishPriorityPhoto}
            className="bg-white rounded-2xl border-2 border-[#071A3E] p-6 space-y-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFC107] text-[#071A3E] text-[10.5px] font-black uppercase">
                  {tx(lang, 'A) Photo Prioritaire · Firebase settings/app', 'A) Photo ya Liboso · Firebase settings/app', 'A) Priority Photo · Firebase settings/app', 'A) Picha ya Kipaumbele · Firebase settings/app')}
                </span>
                <h2 className="font-display font-bold text-lg text-[#071A3E] mt-1">
                  {tx(
                    lang,
                    "Photo Prioritaire à l'ouverture (Splash 4 secondes)",
                    'Photo ya Liboso na kofungola (Splash secondes 4)',
                    'Opening Priority Photo (4-second Splash)',
                    'Picha ya Kipaumbele wakati wa kufungua (Sekunde 4)'
                  )}
                </h2>
                <p className="text-xs text-slate-500">
                  {tx(
                    lang,
                    "Pas de délai ni d'expiration : elle reste active pour tous les visiteurs jusqu'à ce que vous la remplaciez.",
                    'Ezali na ntango ya kosila te : etikali kosala mpo na bapaya nyonso kino okobongola yango.',
                    'No deadline or expiration: it stays active for all visitors until you replace it.',
                    'Hakuna muda wa mwisho: inabaki kwa wageni wote hadi uibadilishe.'
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {priorityPhotoInput && (
                  <button
                    type="button"
                    onClick={() => setPriorityPhotoInput('')}
                    className="px-3 py-2 rounded-xl border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-50"
                  >
                    {siteTr.admin_clear_btn}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingPriorityPhoto || isLocked('admin-save-priority-photo')}
                  className="px-5 py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <BusyLabel
                    busy={savingPriorityPhoto || isLocked('admin-save-priority-photo')}
                    label={siteTr.admin_publish_btn}
                    loadingText={siteTr.admin_publishing}
                  />
                </button>
              </div>
            </div>

            <div className="px-3.5 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs sm:text-sm font-black">
              {MEDIA_UPLOAD_LIMIT_BANNER}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Choisir une photo (fichier)', 'Pona photo (fichier)', 'Choose a photo (file)', 'Chagua picha (faili)')}
                </label>
                <input
                  type="file"
                  accept={PHOTO_ONLY_INPUT_ACCEPT}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      void fileToCompressedBannerUrl(f).then(setPriorityPhotoInput).catch((err) => notifyError(err));
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-slate-50"
                />
                <input
                  type="text"
                  value={priorityPhotoInput}
                  onChange={(e) => setPriorityPhotoInput(e.target.value)}
                  placeholder={tx(lang, 'Ou coller lien image https://...', 'To tia lien ya photo https://...', 'Or paste image URL https://...', 'Au bandika kiungo cha picha https://...')}
                  className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Titre (affiché sur le splash)', 'Titre (emonani na splash)', 'Title (shown on splash)', 'Kichwa (kwenye splash)')}
                </label>
                <input
                  type="text"
                  value={priorityTitleInput}
                  onChange={(e) => setPriorityTitleInput(e.target.value)}
                  placeholder={tx(lang, 'Ex: Offre Spéciale Kinshasa 2026', 'Ndakisa: Offre Spéciale Kinshasa 2026', 'E.g.: Kinshasa Special Offer 2026', 'Mfano: Ofa Maalum Kinshasa 2026')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Lien (optionnel : https://... ou wa.me)', 'Lien (soki olingi : https://... to wa.me)', 'Link (optional: https://... or wa.me)', 'Kiungo (hiari: https://... au wa.me)')}
                </label>
                <input
                  type="text"
                  value={priorityLinkInput}
                  onChange={(e) => setPriorityLinkInput(e.target.value)}
                  placeholder="https://wa.me/243..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs"
                />
              </div>
            </div>

            {priorityPhotoInput && (
              <div className="flex items-center gap-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <img
                  src={priorityPhotoInput}
                  alt={siteTr.splash_title}
                  className="w-24 h-16 rounded-lg object-cover border border-slate-300 shrink-0"
                />
                <div className="text-xs min-w-0">
                  <p className="font-bold text-[#071A3E] truncate">
                    {priorityTitleInput || siteTr.splash_title}
                  </p>
                  <p className="text-slate-500 truncate">
                    {priorityLinkInput || tx(lang, 'Aucun lien cliquable', 'Lien ezali te', 'No clickable link', 'Hakuna kiungo')}
                  </p>
                </div>
              </div>
            )}
          </form>

          {/* B) PANNEAUX PUBLICITAIRES */}
          <div className="bg-white rounded-2xl border-2 border-[#00C2A8] p-6 space-y-4 shadow-sm">
            <form onSubmit={handlePublishBanner} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#00C2A8]/20 text-[#071A3E] text-[10.5px] font-black uppercase">
                    {tx(lang, 'B) Panneaux Publicitaires · Collection Firebase banners', 'B) Panneaux ya Publicité · Collection Firebase banners', 'B) Billboard Ads · Firebase collection banners', 'B) Mabango ya Matangazo · Firebase banners')}
                  </span>
                  <h2 className="font-display font-bold text-lg text-[#071A3E] mt-1">
                    {editingBannerId
                      ? tx(lang, 'Modifier le panneau publicitaire', 'Bongola panneau ya publicité', 'Edit billboard ad', 'Hariri bango la tangazo')
                      : tx(lang, 'Ajouter un panneau publicitaire (carrousel 5s)', 'Bakisa panneau ya publicité (carrousel 5s)', 'Add a billboard ad (5s carousel)', 'Ongeza bango la tangazo (sekunde 5)')}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {editingBannerId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBannerId(null);
                        setBannerTitleInput('');
                        setBannerPhotoInput('');
                        setBannerWhatsappInput('');
                        setBannerDescInput('');
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
                    >
                      {siteTr.admin_cancel_btn}
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={savingBanner || isLocked('admin-publish-banner')}
                    className="px-5 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <BusyLabel
                      busy={savingBanner || isLocked('admin-publish-banner')}
                      label={editingBannerId ? siteTr.admin_save_publish_btn : siteTr.admin_publish_btn}
                      loadingText={siteTr.admin_publishing}
                    />
                  </button>
                </div>
              </div>

              <div className="px-3.5 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs sm:text-sm font-black">
                {MEDIA_UPLOAD_LIMIT_BANNER}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tx(lang, 'Photo du panneau *', 'Photo ya panneau *', 'Banner photo *', 'Picha ya bango *')}
                  </label>
                  <input
                    type="file"
                    accept={PHOTO_ONLY_INPUT_ACCEPT}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        void fileToCompressedBannerUrl(f).then(setBannerPhotoInput).catch((err) => notifyError(err));
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-slate-50"
                  />
                  <input
                    type="text"
                    required
                    value={bannerPhotoInput}
                    onChange={(e) => setBannerPhotoInput(e.target.value)}
                    placeholder={tx(lang, 'Ou coller URL photo https://...', 'To tia URL ya photo https://...', 'Or paste photo URL https://...', 'Au bandika URL ya picha https://...')}
                    className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div className="space-y-2">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {tx(lang, 'Titre du panneau *', 'Titre ya panneau *', 'Banner title *', 'Kichwa cha bango *')}
                    </label>
                    <input
                      type="text"
                      required
                      value={bannerTitleInput}
                      onChange={(e) => setBannerTitleInput(e.target.value)}
                      placeholder={tx(lang, 'Ex: Promotion Matériaux Gombe -20%', 'Ndakisa: Promotion Bisaleli Gombe -20%', 'E.g.: Gombe Materials Promo -20%', 'Mfano: Punguzo la Vifaa Gombe -20%')}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {tx(lang, 'Bouton WhatsApp (numéro ou lien wa.me)', 'Bouton WhatsApp (nimero to lien wa.me)', 'WhatsApp button (number or wa.me link)', 'Kitufe cha WhatsApp (nambari au kiungo)')}
                    </label>
                    <input
                      type="text"
                      value={bannerWhatsappInput}
                      onChange={(e) => setBannerWhatsappInput(e.target.value)}
                      placeholder="+243 821 338 794 / https://wa.me/..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>
              <div className="text-xs">
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Description (optionnelle)', 'Ndimbola (soki olingi)', 'Description (optional)', 'Maelezo (hiari)')}
                </label>
                <input
                  type="text"
                  value={bannerDescInput}
                  onChange={(e) => setBannerDescInput(e.target.value)}
                  placeholder={tx(lang, 'Courte description affichée sous le titre...', 'Ndimbola ya mokuse na nse ya titre...', 'Short description shown below title...', 'Maelezo mafupi chini ya kichwa...')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </form>

            {bannersList.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                {bannersList.map((b) => (
                  <div key={b.id} className="rounded-xl border border-slate-200 p-3 flex items-center gap-3 text-xs">
                    <img
                      src={b.photoUrl}
                      alt={b.title}
                      className="w-20 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-[#071A3E] truncate">{b.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">{b.whatsappLink || 'WhatsApp NAYOPRO'}</p>
                      <div className="flex gap-2 mt-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBannerId(b.id);
                            setBannerTitleInput(b.title);
                            setBannerPhotoInput(b.photoUrl);
                            setBannerWhatsappInput(b.whatsappLink || '');
                            setBannerDescInput(b.description || '');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#071A3E] font-bold"
                        >
                          {siteTr.admin_change_btn}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBanner(b)}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold"
                        >
                          {siteTr.admin_delete_btn}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* C) PARTENAIRES */}
          <div className="bg-white rounded-2xl border-2 border-[#FFC107] p-6 space-y-4 shadow-sm">
            <form onSubmit={handlePublishSecCPartner} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFC107]/30 text-[#071A3E] text-[10.5px] font-black uppercase">
                    {tx(lang, 'C) Partenaires · Collection Firebase partners', 'C) Baninga · Collection Firebase partners', 'C) Partners · Firebase collection partners', 'C) Washirika · Firebase partners')}
                  </span>
                  <h2 className="font-display font-bold text-lg text-[#071A3E] mt-1">
                    {tx(
                      lang,
                      'Nos partenaires de confiance (bandeau défilant)',
                      'Baninga na biso ya motema (bandeau oyo ezali koleka)',
                      'Our Trusted Partners (scrolling banner)',
                      'Washirika Wetu Wanaoaminika (bango linalotembea)'
                    )}
                  </h2>
                </div>
                <button
                  type="submit"
                  disabled={savingSecCPartner || isLocked('admin-publish-sec-c-partner')}
                  className="px-5 py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <BusyLabel
                    busy={savingSecCPartner || isLocked('admin-publish-sec-c-partner')}
                    label={siteTr.admin_publish_btn}
                    loadingText={siteTr.admin_publishing}
                  />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tx(lang, 'Nom du partenaire *', 'Kombo ya moninga *', 'Partner name *', 'Jina la mshirika *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={secCPartnerName}
                    onChange={(e) => setSecCPartnerName(e.target.value)}
                    placeholder={tx(lang, 'Ex: Vodacom, Equity BCDC...', 'Ndakisa: Vodacom, Equity BCDC...', 'E.g.: Vodacom, Equity BCDC...', 'Mfano: Vodacom, Equity BCDC...')}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tx(lang, 'Logo (fichier ou URL)', 'Logo (fichier to URL)', 'Logo (file or URL)', 'Nembo (faili au URL)')}
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        void fileToCompressedBannerUrl(f, 200_000).then(setSecCPartnerLogo).catch((err) => notifyError(err));
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-slate-50"
                  />
                  <input
                    type="text"
                    value={secCPartnerLogo}
                    onChange={(e) => setSecCPartnerLogo(e.target.value)}
                    placeholder={tx(lang, 'Ou URL logo https://...', 'To URL ya logo https://...', 'Or logo URL https://...', 'Au URL ya nembo https://...')}
                    className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tx(lang, 'WhatsApp ou Site web', 'WhatsApp to Site web', 'WhatsApp or Website', 'WhatsApp au Tovuti')}
                  </label>
                  <input
                    type="text"
                    value={secCPartnerWhatsapp}
                    onChange={(e) => setSecCPartnerWhatsapp(e.target.value)}
                    placeholder="+243... / https://..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs"
                  />
                </div>
              </div>
            </form>

            {partnersFirestoreList.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
                {partnersFirestoreList.map((p) => (
                  <div key={p.id} className="rounded-xl border border-slate-200 p-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      {p.logoDataUrl ? (
                        <img src={p.logoDataUrl} alt={p.name} className="w-8 h-8 rounded-lg object-contain border border-slate-200 shrink-0" />
                      ) : (
                        <div className="w-8 h-8 rounded-lg bg-[#071A3E] text-[#FFC107] font-black text-xs flex items-center justify-center shrink-0">
                          {p.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span className="font-bold text-[#071A3E] truncate">{p.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSecCPartner(p)}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold shrink-0"
                    >
                      {siteTr.admin_delete_btn}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* D & E) FILTRE PRIX + TAUX DE CHANGE */}
          <form
            onSubmit={handleSaveAppSettings}
            className="bg-white rounded-2xl border-2 border-[#1490A8] p-6 space-y-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#1490A8]/15 text-[#071A3E] text-[10.5px] font-black uppercase">
                  {tx(lang, 'D) Filtre & E) Taux · Firebase settings/app', 'D) Filtre & E) Taux · Firebase settings/app', 'D) Filter & E) Rates · Firebase settings/app', 'D) Kichujio & E) Viwango · Firebase settings/app')}
                </span>
                <h2 className="font-display font-bold text-lg text-[#071A3E] mt-1">
                  {tx(
                    lang,
                    'Bouton Filtre Prix & Taux de Change Fixe (USD / EUR)',
                    'Bouton ya Filtre ya Talo & Taux ya Mbongo (USD / EUR)',
                    'Price Filter Button & Fixed Exchange Rates (USD / EUR)',
                    'Kitufe cha Kichujio cha Bei & Viwango vya Kubadilisha (USD / EUR)'
                  )}
                </h2>
                <p className="text-xs text-slate-500">
                  {tx(
                    lang,
                    'Tous les prix sont stockés en CDF dans Firebase. Les prix en $ et € sont recalculés automatiquement partout dès publication.',
                    'Batali nyonso ebombami na CDF na Firebase. Batali na $ mpe € ekobongwana yango moko bisika nyonso.',
                    'All prices are stored in CDF in Firebase. Prices in $ and € are automatically recalculated everywhere upon publishing.',
                    'Bei zote zimehifadhiwa kwa CDF kwenye Firebase. Bei za $ na € hukokotolewa kiotomatiki kote.'
                  )}
                </p>
              </div>
              <button
                type="submit"
                disabled={savingAppSettings || isLocked('admin-save-app-settings')}
                className="px-5 py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <BusyLabel
                  busy={savingAppSettings || isLocked('admin-save-app-settings')}
                  label={siteTr.admin_publish_btn}
                  loadingText={siteTr.admin_publishing}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Montant Filtre Prix (CDF)', 'Motango ya Filtre ya Talo (CDF)', 'Price Filter Amount (CDF)', 'Kiasi cha Kichujio cha Bei (CDF)')}
                </label>
                <input
                  type="number"
                  min={500}
                  step={500}
                  required
                  value={maxPriceFilterInput}
                  onChange={(e) => setMaxPriceFilterInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-num font-bold"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {tx(lang, 'Bouton affiché :', 'Bouton emonani :', 'Button displayed:', 'Kitufe kinachoonyeshwa:')}{' '}
                  <strong>{siteTr.filter_under_prefix} {formatSpaced(Number(maxPriceFilterInput) || 15000)} CDF</strong>
                </p>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Taux USD (1 $ = CDF)', 'Taux USD (1 $ = CDF)', 'USD Rate (1 $ = CDF)', 'Kiwango cha USD (1 $ = CDF)')}
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={usdRateInput}
                  onChange={(e) => setUsdRateInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-num font-bold"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {tx(lang, 'Formule : Prix CDF /', 'Formule : Talo CDF /', 'Formula: Price CDF /', 'Kanuni: Bei CDF /')} {Number(usdRateInput) || 2300}
                </p>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Taux EUR (1 € = CDF)', 'Taux EUR (1 € = CDF)', 'EUR Rate (1 € = CDF)', 'Kiwango cha EUR (1 € = CDF)')}
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={eurRateInput}
                  onChange={(e) => setEurRateInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-num font-bold"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {tx(lang, 'Formule : Prix CDF /', 'Formule : Talo CDF /', 'Formula: Price CDF /', 'Kanuni: Bei CDF /')} {Number(eurRateInput) || 2650}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
              <span>
                {tx(lang, 'Aperçu prix', 'Ndakisa ya talo', 'Price preview', 'Mfano wa bei')} <strong>150 000 CDF</strong> ({tx(lang, 'ex. profil Cédric', 'ndakisa profil ya Cédric', 'e.g. Cédric profile', 'mf. wasifu wa Cédric')}) :
              </span>
              <span className="font-mono-num font-extrabold text-[#071A3E]">
                150 000 CDF / {(150000 / Math.max(1, Number(usdRateInput) || 2300)).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $ / {(150000 / Math.max(1, Number(eurRateInput) || 2650)).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
              </span>
            </div>
          </form>

          {/* F) LANGUES DU SITE */}
          <form
            onSubmit={handleSaveLanguageSettings}
            className="bg-white rounded-2xl border-2 border-[#071A3E] p-6 space-y-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#071A3E] text-[#FFC107] text-[10.5px] font-black uppercase">
                  {siteTr.admin_lang_section_badge}
                </span>
                <h2 className="font-display font-bold text-lg text-[#071A3E] mt-1">
                  {siteTr.admin_lang_section_title}
                </h2>
                <p className="text-xs text-slate-500">
                  {siteTr.admin_lang_section_desc}
                </p>
              </div>
              <button
                type="submit"
                disabled={savingLanguageSettings || isLocked('admin-save-lang-settings')}
                className="px-5 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <BusyLabel
                  busy={savingLanguageSettings || isLocked('admin-save-lang-settings')}
                  label={siteTr.admin_lang_publish_btn}
                  loadingText={siteTr.admin_lang_publishing}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <label className="block font-bold text-[#071A3E]">
                  {siteTr.admin_lang_default_label}
                </label>
                <div className="flex flex-wrap gap-2">
                  {SITE_LANGUAGES.map((opt) => {
                    const isEnabled = enabledLanguagesInput.includes(opt.code);
                    const isDefault = defaultLanguageInput === opt.code;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        disabled={!isEnabled}
                        onClick={() => setDefaultLanguageInput(opt.code)}
                        className={`px-3.5 py-2 rounded-xl font-extrabold inline-flex items-center gap-1.5 border transition-colors ${
                          isDefault
                            ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                            : isEnabled
                              ? 'bg-white text-slate-700 border-slate-300 hover:border-[#00C2A8]'
                              : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                        }`}
                      >
                        <span aria-hidden="true">{opt.flag}</span>
                        <span>{opt.short} · {opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <label className="block font-bold text-[#071A3E]">
                  {siteTr.admin_lang_enabled_label}
                </label>
                <div className="flex flex-wrap gap-3">
                  {SITE_LANGUAGES.map((opt) => {
                    const checked = enabledLanguagesInput.includes(opt.code);
                    return (
                      <label
                        key={opt.code}
                        className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer font-bold transition-colors ${
                          checked
                            ? 'bg-emerald-50 border-emerald-300 text-[#071A3E]'
                            : 'bg-white border-slate-200 text-slate-500'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const nextChecked = e.target.checked;
                            if (!nextChecked) {
                              if (enabledLanguagesInput.length <= 1) {
                                setActionNotice(siteTr.admin_lang_min_one_error);
                                return;
                              }
                              const nextList = enabledLanguagesInput.filter((c) => c !== opt.code);
                              setEnabledLanguagesInput(nextList);
                              if (defaultLanguageInput === opt.code) {
                                setDefaultLanguageInput(nextList[0]);
                              }
                            } else {
                              setEnabledLanguagesInput((prev) =>
                                prev.includes(opt.code) ? prev : [...prev, opt.code]
                              );
                            }
                          }}
                          className="accent-[#00C2A8]"
                        />
                        <span aria-hidden="true">{opt.flag}</span>
                        <span>{opt.label} ({opt.short})</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </form>

          {/* G) PARAMÈTRES DU SITE */}
          <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-lg text-[#071A3E]">
                  {tx(lang, 'Paramètres du Site NAYOPRO', 'Mabongisi ya Site NAYOPRO', 'NAYOPRO Site Settings', 'Mipangilio ya Tovuti NAYOPRO')}
                </h2>
                <p className="text-xs text-slate-500">
                  {tx(lang, 'Modifiez logo, couleurs, textes accueil, WhatsApp, tarifs et modules actifs.', 'Bongola logo, ba couleurs, makomi ya accueil, WhatsApp, batali mpe ba modules.', 'Customize logo, colors, home copy, WhatsApp, pricing and active modules.', 'Badilisha nembo, rangi, maandishi, WhatsApp na bei.')}
                </p>
              </div>
              <button
                type="submit"
                disabled={savingSettings || isLocked('admin-save-settings')}
                className="px-5 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <BusyLabel
                  busy={savingSettings || isLocked('admin-save-settings')}
                  label={siteTr.admin_save_settings_btn}
                  loadingText={tx(lang, 'Chargement...', 'Ezali kobomba...', 'Loading...', 'Inapakia...')}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Nom du Site', 'Kombo ya Site', 'Site Name', 'Jina la Tovuti')}
                </label>
                <input
                  type="text"
                  value={settingsForm.siteName}
                  onChange={(e) => setSettingsForm({ ...settingsForm, siteName: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Service Client WhatsApp / Appel', 'Service Client WhatsApp / Benga', 'Customer Service WhatsApp / Call', 'Huduma kwa Wateja WhatsApp / Simu')}
                </label>
                <input
                  type="text"
                  value={settingsForm.supportWhatsapp}
                  onChange={(e) => setSettingsForm({ ...settingsForm, supportWhatsapp: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Logo personnalisé (Image)', 'Logo ya yo (Photo)', 'Custom Logo (Image)', 'Nembo maalum (Picha)')}
                </label>
                <label className="w-full rounded-xl border border-dashed border-slate-300 px-3 py-2 flex items-center gap-2 cursor-pointer bg-slate-50">
                  <Upload className="w-4 h-4 text-[#00C2A8]" />
                  <span>
                    {settingsForm.logoDataUrl
                      ? tx(lang, 'Logo chargé ✓', 'Logo etiami ✓', 'Logo uploaded ✓', 'Nembo imepakiwa ✓')
                      : tx(lang, 'Importer un logo', 'Tia logo', 'Upload a logo', 'Pakia nembo')}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      readFileAsDataUrlWithNotice(
                        e.target.files?.[0] || null,
                        1_500_000,
                        (url) => setSettingsForm({ ...settingsForm, logoDataUrl: url }),
                        (msg) => setActionNotice(msg)
                      )
                    }
                  />
                </label>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Couleur Principale (Header/Hero)', 'Langi ya Liboso (Header/Hero)', 'Primary Color (Header/Hero)', 'Rangi Kuu (Header/Hero)')}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={settingsForm.primaryColor}
                    onChange={(e) => setSettingsForm({ ...settingsForm, primaryColor: e.target.value })}
                    className="w-12 h-10 rounded border border-slate-300"
                  />
                  <input
                    type="text"
                    value={settingsForm.primaryColor}
                    onChange={(e) => setSettingsForm({ ...settingsForm, primaryColor: e.target.value })}
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Couleur Accent (Boutons)', 'Langi ya Ba Boutons', 'Accent Color (Buttons)', 'Rangi ya Vitufe')}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={settingsForm.accentColor}
                    onChange={(e) => setSettingsForm({ ...settingsForm, accentColor: e.target.value })}
                    className="w-12 h-10 rounded border border-slate-300"
                  />
                  <input
                    type="text"
                    value={settingsForm.accentColor}
                    onChange={(e) => setSettingsForm({ ...settingsForm, accentColor: e.target.value })}
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Délai Inactivité Auto (jours)', 'Mikolo ya Pause Auto (mikolo)', 'Auto Inactivity Delay (days)', 'Muda wa Kusimamisha (siku)')}
                </label>
                <input
                  type="number"
                  min={7}
                  value={settingsForm.inactivityDays}
                  onChange={(e) => setSettingsForm({ ...settingsForm, inactivityDays: Number(e.target.value) || 60 })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Grand Titre Accueil (FR)', 'Titre Monene ya Accueil (FR)', 'Home Hero Title (FR)', 'Kichwa Kikuu (FR)')}
                </label>
                <input
                  type="text"
                  value={settingsForm.heroTitle}
                  onChange={(e) => setSettingsForm({ ...settingsForm, heroTitle: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Sous-titre Accueil (FR)', 'Titre ya Mibale ya Accueil (FR)', 'Home Subtitle (FR)', 'Kichwa Kidogo (FR)')}
                </label>
                <input
                  type="text"
                  value={settingsForm.heroSubtitle}
                  onChange={(e) => setSettingsForm({ ...settingsForm, heroSubtitle: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="p-4 bg-[#F5F5F5] rounded-2xl border border-slate-200 space-y-3">
              <h3 className="font-display font-bold text-sm text-[#111111]">
                {tx(lang, 'Gestion Promo', 'Bokambi Promo', 'Promo Management', 'Usimamizi wa Ofa')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tx(lang, 'Texte / % de Réduction', 'Makomi / % ya Réduction', 'Discount Text / %', 'Maandishi ya Punguzo / %')}
                  </label>
                  <input
                    type="text"
                    value={settingsForm.promoDiscountText || 'Recevez 50% de réduction sur vos 3 premières demandes - Promotion 1 mois'}
                    onChange={(e) => setSettingsForm({ ...settingsForm, promoDiscountText: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tx(lang, 'Durée (ex: 1 mois)', 'Ntango (ndakisa: sanza 1)', 'Duration (e.g. 1 month)', 'Muda (mf: mwezi 1)')}
                  </label>
                  <input
                    type="text"
                    value={settingsForm.promoDuration || '1 mois'}
                    onChange={(e) => setSettingsForm({ ...settingsForm, promoDuration: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={settingsForm.promoStatus !== 'EN PAUSE'}
                    onChange={(e) => setSettingsForm({ ...settingsForm, promoStatus: e.target.checked ? 'ACTIF' : 'EN PAUSE' })}
                    className="accent-[#1490A8]"
                  />
                  {tx(lang, 'Promo Active (décocher pour mettre en Pause)', 'Promo Ezali Kosala (longola mpo na Pause)', 'Promo Active (uncheck to pause)', 'Ofa Hai (ondoa alama kusimamisha)')}
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Tarif 1 Semaine (CDF)', 'Talo Poso 1 (CDF)', '1-Week Rate (CDF)', 'Bei Wiki 1 (CDF)')}
                </label>
                <input
                  type="number"
                  min={1000}
                  value={settingsForm.price1WeekCdf}
                  onChange={(e) => setSettingsForm({ ...settingsForm, price1WeekCdf: Number(e.target.value) || 7500 })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Tarif 1 Mois (CDF)', 'Talo Sanza 1 (CDF)', '1-Month Rate (CDF)', 'Bei Mwezi 1 (CDF)')}
                </label>
                <input
                  type="number"
                  min={1000}
                  value={settingsForm.price1MonthCdf}
                  onChange={(e) => setSettingsForm({ ...settingsForm, price1MonthCdf: Number(e.target.value) || 20000 })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Tarif 3 Mois (CDF)', 'Talo Sanza 3 (CDF)', '3-Month Rate (CDF)', 'Bei Miezi 3 (CDF)')}
                </label>
                <input
                  type="number"
                  min={1000}
                  value={settingsForm.price3MonthsCdf}
                  onChange={(e) => setSettingsForm({ ...settingsForm, price3MonthsCdf: Number(e.target.value) || 50000 })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-6 pt-1 text-xs font-bold text-[#071A3E]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsForm.mapEnabled}
                  onChange={(e) => setSettingsForm({ ...settingsForm, mapEnabled: e.target.checked })}
                  className="accent-[#00C2A8]"
                />
                {tx(lang, 'Carte Interactive GPS activée sur le site', 'Karte GPS efungwami na site', 'Interactive GPS Map enabled on site', 'Ramani ya GPS imewashwa')}
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsForm.sosEnabled}
                  onChange={(e) => setSettingsForm({ ...settingsForm, sosEnabled: e.target.checked })}
                  className="accent-[#00C2A8]"
                />
                {tx(lang, 'Bouton SOS Urgence activé sur le site', 'Bouton SOS ya Mbangu efungwami na site', 'Emergency SOS Button enabled on site', 'Kitufe cha SOS kimewashwa')}
              </label>
            </div>
          </form>

          {/* H) IDENTIFIANTS FONDATEUR */}
          <form onSubmit={handleSaveCredentialsSubmit} className="bg-white rounded-2xl border-2 border-[#071A3E] p-6 space-y-4 shadow-sm text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[#00C2A8]" />
                  Identifiants Fondateur (Numéro WhatsApp du Fondateur + Mot de passe Admin fort)
                </h3>
                <p className="text-slate-500 mt-0.5">
                  Numéro WhatsApp Fondateur actuel :{' '}
                  <strong className="font-mono-num text-[#071A3E]">
                    {data.adminPhone || 'Configuré'}
                  </strong>{' '}
                  · Session sécurisée : expiration après 1h d&apos;inactivité
                </p>
              </div>
              <button
                type="submit"
                disabled={savingCreds}
                className="px-4 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] font-extrabold whitespace-nowrap"
              >
                {savingCreds ? 'Mise à jour...' : 'Mettre à jour mes Identifiants'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="password"
                required
                value={credCurrentPass}
                onChange={(e) => setCredCurrentPass(e.target.value)}
                placeholder="Mot de passe actuel *"
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                type="tel"
                value={credNewWhatsapp}
                onChange={(e) => setCredNewWhatsapp(e.target.value)}
                placeholder="Nouveau Numéro WhatsApp Fondateur"
                className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
              />
              <input
                type="password"
                value={credNewPass}
                onChange={(e) => setCredNewPass(e.target.value)}
                placeholder="Nouveau Mot de passe fort (12+ car., maj, min, chiffre, symbole)"
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
          </form>

          {/* I) BASE PARTAGÉE FIREBASE FIRESTORE & SAUVEGARDE */}
          <div className="bg-white rounded-2xl border-2 border-[#00C2A8] p-6 space-y-4 shadow-sm text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#00C2A8]" />
                  {tx(
                    lang,
                    'Base Partagée Firebase Firestore & Sauvegarde Permanente NAYOPRO',
                    'Esika ya Kobomba Firebase Firestore & Sauvegarde NAYOPRO',
                    'Shared Firebase Firestore & Permanent NAYOPRO Backup',
                    'Hifadhi ya Pamoja Firebase Firestore & NAYOPRO'
                  )}
                </h3>
                <p className="text-slate-600 mt-0.5">
                  {tx(
                    lang,
                    'Toutes vos données (abonnés, experts, vendeurs, fournisseurs, entreprises, candidats, partenaires, campagnes, produits, demandes et alertes SOS) sont enregistrées exclusivement sur serveur et Firebase Firestore partagé.',
                    'Makambo na yo nyonso (basali, ba experts, bateki, ba entreprises, ba candidats, baninga, ba pubs, biloko, basɛngi mpe SOS) ebombami na serveur mpe Firebase Firestore.',
                    'All your data (subscribers, experts, sellers, suppliers, companies, applicants, partners, campaigns, products, requests and SOS alerts) is stored on server and shared Firebase Firestore.',
                    'Data zako zote zinahifadhiwa kwenye seva na Firebase Firestore ya pamoja.'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleSyncAllToFirebase()}
                  disabled={syncingFirestore}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-extrabold whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  {syncingFirestore
                    ? tx(lang, 'Synchronisation...', 'Ezali kotinda...', 'Syncing...', 'Inasawazisha...')
                    : tx(lang, 'Synchroniser vers Firebase', 'Tinda na Firebase', 'Sync to Firebase', 'Sawazisha kwenye Firebase')}
                </button>
                <button
                  type="button"
                  onClick={() => void handleVerifyClientMode()}
                  disabled={verifyingClient}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 text-[#071A3E] font-extrabold whitespace-nowrap"
                >
                  <Eye className="w-4 h-4" />
                  {verifyingClient
                    ? tx(lang, 'Vérification...', 'Ezali kotala...', 'Checking...', 'Inakagua...')
                    : tx(lang, 'Vérifier en mode Client', 'Tala lokola Client', 'Verify in Client Mode', 'Kagua kama Mteja')}
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportAllData()}
                  disabled={exportingBackup}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  {exportingBackup
                    ? tx(lang, 'Export...', 'Ezali kobimisa...', 'Exporting...', 'Inahamisha...')
                    : tx(lang, 'Exporter mes données', 'Bimisa ba données', 'Export my data', 'Hamisha data zangu')}
                </button>
                <button
                  type="button"
                  onClick={() => importBackupInputRef.current?.click()}
                  disabled={importingBackup}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#071A3E] text-white font-extrabold whitespace-nowrap"
                >
                  <Upload className="w-4 h-4 text-[#FFC107]" />
                  {tx(lang, 'Importer mes données', 'Kotisa ba données', 'Import my data', 'Ingiza data zangu')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
