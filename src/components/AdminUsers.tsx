import React from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  Store,
  Trash2,
  Unlock,
  UserPlus,
  ZoomIn,
} from 'lucide-react';
import { DRC_PROVINCES } from '../data/kinshasaData.ts';
import { api, buildWhatsAppLink, uploadMediaToCloudinary } from '../lib/api.ts';
import { formatR32SuccessMessage, subscribeR32SloganOnline } from '../lib/r32SettingsSync.ts';
import { AdminMergeTool } from './admin/AdminMergeTool.tsx';
import { AdminReconciliationPhase1 } from './admin/AdminReconciliationPhase1.tsx';
import { AdminSourcesDiagnostic } from './admin/AdminSourcesDiagnostic.tsx';
import {
  ASSISTANT_REPORT_UPDATED_EVENT,
  getAssistantReportSummary,
  type AssistantReportSummary,
} from '../lib/nayoAssistantRules.ts';
import { formatSpaced } from '../lib/currency.tsx';
import {
  CATEGORY_CODES,
  SUBSCRIPTION_CATEGORIES,
  computeRemainingCountdown,
  formatDateTimeExactCongo,
  getCategoryPriceForProfile,
} from '../lib/currencyMath.ts';
import { tx } from '../lib/i18n.tsx';
import {
  DEFAULT_OFFICIAL_SLOGAN,
  FESTIVE_ANNOUNCEMENT_MAX_LENGTH,
  getCustomSlogan,
  getFestiveAnnouncement,
  saveCustomSlogan,
  saveFestiveAnnouncementConfirmed,
  subscribeFestiveAnnouncementOnline,
  type FestiveColorTheme,
  type FestiveEventType,
} from '../lib/adminLiveBridge.ts';
import { BusyLabel } from '../lib/useActionLock.ts';
import type {
  AccountCategory,
  PaiementRecu,
  PaymentNumberEntry,
  PaymentOperator,
  ReclamationRecord,
  SubscriptionPayment,
} from '../types.ts';
import { PaymentLogo } from './PaymentLogo.tsx';
import { ExpertAvatar } from './BrandVisuals.tsx';
import {
  FESTIVE_COLOR_OPTIONS,
  FESTIVE_TYPE_OPTIONS,
  FestiveBanner,
} from './FestiveBanner.tsx';
import { AdminSafeBackupPanel } from './AdminSafeBackupPanel.tsx';
import {
  ADMIN_I18N,
  type AdminCoreContext,
  formatDateTimeFr,
  resolveMemberPhotoUrl,
} from './admin/AdminShared.ts';
import type {
  AdminMembersController,
  AdminOpsCatalogController,
  AdminSecurityBossController,
} from './admin/useAdminOpsCatalog.ts';

interface AdminUsersProps {
  core: AdminCoreContext;
  members: AdminMembersController;
  boss: AdminSecurityBossController;
  ops: AdminOpsCatalogController;
  membersReady?: boolean;
  isAdminVerified?: boolean;
}

export const AdminUsers: React.FC<AdminUsersProps> = ({
  core,
  members,
  boss,
  ops,
  membersReady = true,
  isAdminVerified = false,
}) => {
  const { lang, data, menu, matchesSearch, notifySuccess, notifyError, runLocked, isLocked } = core;
  const tr = ADMIN_I18N[lang];
  const [brokenPhotoUrls, setBrokenPhotoUrls] = React.useState<Record<string, boolean>>({});

  const {
    memberTab,
    setMemberTab,
    memberDateFilter,
    setMemberDateFilter,
    memberStatusFilter,
    setMemberStatusFilter,
    memberProvinceFilter,
    setMemberProvinceFilter,
    showIncompleteDrafts,
    setShowIncompleteDrafts,
    revealedSecretIds,
    setResetCodeTarget,
    setResetCodeInput,
    testAccountQuery,
    setTestAccountQuery,
    testAccountBusy,
    testAccountError,
    testAccountInfo,
    testAccountCodeRevealed,
    setTestAccountCodeRevealed,
    testAccountResetInput,
    setTestAccountResetInput,
    testAccountResetNotice,
    dossierLoading,
    setDeleteConfirmUser,
    bossCreateOpen,
    setBossCreateOpen,
    bossCreateBusy,
    bossCreateResult,
    bossForm,
    setBossForm,
    setActivationTargetUser,
    setActivationDuration,
    setActivationStartDate,
    setPaymentModalUser,
    setPayAmountInput,
    setPermBlockTargetUser,
    subTab,
    setSubTab,
    setCapturePreviewPayment,
    setCaptureZoomed,
    paymentDecisionBusyId,
    setShowCreateMemberModal,
    createMemAccountCat,
    createMemCatCode,
    setCreateMemAmountCdf,
    openMemberDossier,
    handleFounderPlanAction,
    handleUnblockTestAccount,
    handleInspectTestAccountSecret,
    handleResetTestAccountCode,
    handleBossPromoteTestToSeller,
    handleBossCreateMemberSubmit,
    handleToggleTableSecretReveal,
    handleProviderAction,
    handleBlockUser,
    handleOpenEditMember,
    handlePaymentCaptureDecision,
    handleManualRepairMatriculesAndPhotos,
    exportMembersCsv,
    nonAdminUsers,
    memberCountsByTab,
    filteredMembers,
    subscriptionBuckets,
    ghostAuditOpen,
    setGhostAuditOpen,
    ghostAuditBusy,
    ghostAuditError,
    ghostAuditFilter,
    setGhostAuditFilter,
    ghostAuditResult,
    handleRunGhostAudit,
    ghostRepairOpen,
    setGhostRepairOpen,
    ghostRepairBusy,
    ghostRepairError,
    ghostRepairReport,
    handleRunGhostRepairPreview,
    handleExecuteGhostRepair,
    ghostGo3Open,
    setGhostGo3Open,
    ghostGo3Busy,
    ghostGo3Error,
    ghostGo3Report,
    handleRunGhostGo3DryRun,
    ghostGo3ConfirmModalOpen,
    setGhostGo3ConfirmModalOpen,
    handleExecuteGhostGo3,
  } = members;

  const {
    verifyRefInput,
    setVerifyRefInput,
    verifyRefResult,
    verifyingRef,
    firestoreAbonnements,
    firestorePaiementsRecus,
    firestoreReclamations,
    reclamationQuery,
    setReclamationQuery,
    reclamationBusy,
    reclamationNotes,
    setReclamationNotes,
    reclamationProofPreview,
    setReclamationProofPreview,
    reclamationResult,
    smsMontantInput,
    setSmsMontantInput,
    smsRefInput,
    setSmsRefInput,
    smsPayeurInput,
    setSmsPayeurInput,
    smsOpInput,
    setSmsOpInput,
    smsRawInput,
    setSmsRawInput,
    smsSaving,
    checkingFirebaseReady,
    firebaseReadinessBanner,
    handleVerifyReference,
    handleCheckFirebaseReadiness,
    handleSearchReclamation,
    handleResolveReclamation,
    handleSavePaiementRecu,
  } = boss;

  const {
    usdRateInput,
    setUsdRateInput,
    eurRateInput,
    setEurRateInput,
    setPriceExpertInput,
    setPriceVendeurInput,
    setPriceFournisseurInput,
    setPriceEntrepriseInput,
    globalMsgTitleInput,
    setGlobalMsgTitleInput,
    globalMsgSubtitleInput,
    setGlobalMsgSubtitleInput,
    globalMsgEnabledInput,
    setGlobalMsgEnabledInput,
    savingPricingRates,
    categoryPricingState,
    setCategoryPricingState,
    adZonePricing,
    setAdZonePricing,
    savingAdZonePricing,
    paymentNumbersList,
    setPaymentNumbersList,
    newOpName,
    setNewOpName,
    newOpPhone,
    setNewOpPhone,
    newOpAccountName,
    setNewOpAccountName,
    savingPaymentNumbers,
    handleSavePricingAndRates,
    handleSavePaymentNumbers,
    handleSaveAdZonePricing,
    handleAddPaymentNumber,
  } = ops;

  const [sloganInput, setSloganInput] = React.useState<string>(() => getCustomSlogan());
  const [sloganSavedNotice, setSloganSavedNotice] = React.useState<string | null>(null);
  const isEditingSloganRef = React.useRef(false);

  React.useEffect(() => {
    const handleSloganUpdated = () => {
      if (isEditingSloganRef.current) return;
      setSloganInput(getCustomSlogan());
    };
    window.addEventListener('nayopro_slogan_updated', handleSloganUpdated);
    window.addEventListener('storage', handleSloganUpdated);
    const unsubSlogan = subscribeR32SloganOnline((cfg) => {
      if (isEditingSloganRef.current) return;
      setSloganInput(cfg.slogan);
    });
    return () => {
      window.removeEventListener('nayopro_slogan_updated', handleSloganUpdated);
      window.removeEventListener('storage', handleSloganUpdated);
      unsubSlogan();
    };
  }, []);

  const handleSaveSlogan = async () => {
    const clean = (sloganInput || '').trim() || DEFAULT_OFFICIAL_SLOGAN;
    try {
      const res = await api.updateR32Setting('slogan_defilant', { slogan: clean });
      const okMsg = formatR32SuccessMessage(`Slogan « ${clean} »`, res);
      isEditingSloganRef.current = false;
      saveCustomSlogan(clean);
      setSloganInput(clean);
      setSloganSavedNotice(okMsg);
      notifySuccess(okMsg);
      setTimeout(() => setSloganSavedNotice(null), 5000);
    } catch (err) {
      notifyError(err, 'Échec enregistrement slogan dans Firestore.');
    }
  };

  const initialFestive = React.useMemo(() => getFestiveAnnouncement(), []);
  const [festiveEnabled, setFestiveEnabled] = React.useState<boolean>(initialFestive.enabled);
  const [festiveText, setFestiveText] = React.useState<string>(initialFestive.text);
  const [festiveType, setFestiveType] = React.useState<FestiveEventType>(initialFestive.type);
  const [festiveColor, setFestiveColor] = React.useState<FestiveColorTheme>(initialFestive.color);
  const [festiveSavedNotice, setFestiveSavedNotice] = React.useState<string | null>(null);
  const isEditingFestiveRef = React.useRef(false);

  React.useEffect(() => {
    const syncFestiveFromStorage = () => {
      if (isEditingFestiveRef.current) return;
      const cfg = getFestiveAnnouncement();
      setFestiveEnabled(cfg.enabled);
      setFestiveText(cfg.text);
      setFestiveType(cfg.type);
      setFestiveColor(cfg.color);
    };
    window.addEventListener('nayopro_festive_announcement_updated', syncFestiveFromStorage);
    window.addEventListener('storage', syncFestiveFromStorage);
    const unsubFirestore = subscribeFestiveAnnouncementOnline((cfg) => {
      if (isEditingFestiveRef.current) return;
      setFestiveEnabled(cfg.enabled);
      setFestiveText(cfg.text);
      setFestiveType(cfg.type);
      setFestiveColor(cfg.color);
    });
    return () => {
      window.removeEventListener('nayopro_festive_announcement_updated', syncFestiveFromStorage);
      window.removeEventListener('storage', syncFestiveFromStorage);
      unsubFirestore();
    };
  }, []);

  const handleSaveFestiveAnnouncement = async () => {
    isEditingFestiveRef.current = false;
    const targetPayload = {
      enabled: festiveEnabled,
      text: festiveText.trim().slice(0, FESTIVE_ANNOUNCEMENT_MAX_LENGTH),
      type: festiveType,
      color: festiveColor,
    };
    try {
      const result = await saveFestiveAnnouncementConfirmed(targetPayload, (payload) =>
        api.updateR32Setting('fetes_annonces', payload)
      );
      if (!result.firestoreConfirmed) {
        throw new Error('Écriture Firestore (parametres/fetes_annonces) non confirmée.');
      }
      const saved = result.config;
      setFestiveEnabled(saved.enabled);
      setFestiveText(saved.text);
      setFestiveType(saved.type);
      setFestiveColor(saved.color);
      const timeStr = result.kinshasaTime || new Date().toLocaleTimeString();
      const msg = saved.enabled
        ? saved.text
          ? `Publié pour tout le monde (Firestore confirmé) - ${timeStr} : "${saved.text}"`
          : `Publié pour tout le monde (Firestore confirmé) - ${timeStr} (Annonce activée sans texte).`
        : `Enregistré et masqué sur l'accueil (Firestore confirmé) - ${timeStr}.`;
      setFestiveSavedNotice(msg);
      notifySuccess(saved.enabled ? 'Annonce Fêtes publiée pour tout le monde' : 'Annonce Fêtes masquée');
      setTimeout(() => setFestiveSavedNotice(null), 6000);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Erreur réseau ou permissions : annonce Fêtes non enregistrée dans Firestore.';
      setFestiveSavedNotice(`ÉCHEC : ${message}`);
      notifyError(`Annonce Fêtes non publiée : ${message}`);
    }
  };

  const [assistantReport, setAssistantReport] = React.useState<AssistantReportSummary>(() =>
    getAssistantReportSummary()
  );
  const [serverQuestionsToday, setServerQuestionsToday] = React.useState<number>(0);
  const [serverTopQuestions, setServerTopQuestions] = React.useState<
    Array<{ question: string; count: number }>
  >([]);
  const [assistantReportLoading, setAssistantReportLoading] = React.useState<boolean>(false);

  const refreshAssistantReport = React.useCallback(async () => {
    setAssistantReport(getAssistantReportSummary());
    if (!isAdminVerified) return;
    setAssistantReportLoading(true);
    try {
      const res = await api.adminGetChatReports();
      if (res?.summary21h) {
        setServerQuestionsToday(Number(res.summary21h.totalConversationsToday) || 0);
        setServerTopQuestions(
          Array.isArray(res.summary21h.topQuestions) ? res.summary21h.topQuestions.slice(0, 6) : []
        );
      }
    } catch {
      // ignore if server report endpoint is unreachable
    } finally {
      setAssistantReportLoading(false);
    }
  }, [isAdminVerified]);

  React.useEffect(() => {
    const syncLocalReport = () => {
      setAssistantReport(getAssistantReportSummary());
    };
    window.addEventListener(ASSISTANT_REPORT_UPDATED_EVENT, syncLocalReport);
    window.addEventListener('storage', syncLocalReport);
    if (isAdminVerified && menu === 'pricing') {
      void refreshAssistantReport();
    }
    return () => {
      window.removeEventListener(ASSISTANT_REPORT_UPDATED_EVENT, syncLocalReport);
      window.removeEventListener('storage', syncLocalReport);
    };
  }, [isAdminVerified, menu, refreshAssistantReport]);

  if (!data) return null;

  return (
    <>
      {/* ================================================================ */}
      {/* MENU 2 : MEMBRES & DRAFTS INCOMPLETS                             */}
      {/* ================================================================ */}
      {menu === 'members' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'TOUS', label: tx(lang, 'TOUS', 'NYONSO', 'ALL', 'ZOTE') },
                  { id: 'CLIENTS', label: tx(lang, 'CLIENTS', 'BA CLIENTS', 'CLIENTS', 'WATEJA') },
                  { id: 'EXPERTS', label: tx(lang, 'EXPERTS', 'BA EXPERTS', 'EXPERTS', 'WATAALAM') },
                  { id: 'VENDEURS', label: tx(lang, 'VENDEURS', 'BATEKI', 'SELLERS', 'WAUZAJI') },
                  { id: 'FOURNISSEURS', label: tx(lang, 'FOURNISSEURS', 'BAFournisseurs', 'SUPPLIERS', 'WASAMBAZAJI') },
                  { id: 'POSTULANTS', label: tx(lang, 'POSTULANTS / CV', 'BASƐNGI MOSALA', 'APPLICANTS / CV', 'WAOMBAJI / CV') },
                  { id: 'ENTREPRISES', label: tx(lang, 'ENTREPRISES', 'BA ENTREPRISES', 'COMPANIES', 'KAMPUNI') },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMemberTab(t.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    memberTab === t.id
                      ? 'bg-[#071A3E] text-white'
                      : 'bg-white border border-slate-200 text-[#071A3E] hover:border-[#00C2A8]'
                  }`}
                >
                  <span>{t.label}</span>
                  <span className="px-1.5 py-0.5 rounded bg-black/10 font-mono-num text-[10px]">
                    {membersReady ? memberCountsByTab[t.id] : '…'}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 gap-1">
                {(['TODAY', 'YESTERDAY', 'WEEK', 'ALL'] as const).map((df) => (
                  <button
                    key={df}
                    type="button"
                    onClick={() => setMemberDateFilter(df)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold whitespace-nowrap ${
                      memberDateFilter === df ? 'bg-[#00C2A8] text-[#071A3E]' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {tr.dateFilters[df]}
                  </button>
                ))}
              </div>
              <select
                value={memberStatusFilter}
                onChange={(e) => setMemberStatusFilter(e.target.value as typeof memberStatusFilter)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="ALL">{tx(lang, 'Tous statuts', 'Ba statuts nyonso', 'All statuses', 'Hali zote')}</option>
                <option value="ACTIF">{tx(lang, 'ACTIF', 'EZALI KOSALA', 'ACTIVE', 'HAI')}</option>
                <option value="EN ATTENTE">{tx(lang, 'EN ATTENTE', 'EKOZELA', 'PENDING', 'INASUBIRI')}</option>
                <option value="SIGNALÉ">{tx(lang, 'SIGNALÉ', 'EFUNDAMI', 'REPORTED', 'IMERIPOTIWA')}</option>
                <option value="BLOQUÉ">{tx(lang, 'BLOQUÉ', 'EKANGAMI', 'BLOCKED', 'IMEFUNGWA')}</option>
              </select>
              <select
                value={memberProvinceFilter}
                onChange={(e) => setMemberProvinceFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="ALL">{tx(lang, 'Toutes provinces', 'Provinces nyonso', 'All provinces', 'Mikoa yote')}</option>
                {DRC_PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={isLocked('manual-repair-members')}
                onClick={() =>
                  void runLocked('manual-repair-members', () => handleManualRepairMatriculesAndPhotos(), {
                    minSpinnerMs: 320,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0 hover:border-[#00C2A8] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <BusyLabel
                  busy={isLocked('manual-repair-members')}
                  label={tx(lang, 'Réparer matricules & photos', 'Bongisa ba matricules & bafoto', 'Repair matricules & photos', 'Rekebisha nambari & picha')}
                  loadingText={tx(lang, 'Réparation...', 'Ezali kobongisa...', 'Repairing...', 'Inarekebisha...')}
                  icon={<RefreshCw className="w-3.5 h-3.5" />}
                />
              </button>
              <button
                type="button"
                disabled={ghostAuditBusy}
                onClick={() => void handleRunGhostAudit(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#071A3E] text-white border border-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0 hover:bg-[#0c275a] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-[#FFC107]" />
                <span>{ghostAuditBusy ? 'Audit en cours...' : 'Audit fantômes'}</span>
              </button>
              <button
                type="button"
                disabled={ghostRepairBusy}
                onClick={() => void handleRunGhostRepairPreview()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 text-[#071A3E] border border-amber-600 text-xs font-extrabold whitespace-nowrap shrink-0 hover:bg-amber-400 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{ghostRepairBusy ? 'Calcul...' : 'Réparer GO 1+2'}</span>
              </button>
              <button
                type="button"
                disabled={ghostGo3Busy}
                onClick={() => void handleRunGhostGo3DryRun()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 text-rose-900 border border-rose-300 text-xs font-extrabold whitespace-nowrap shrink-0 hover:bg-rose-100 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{ghostGo3Busy ? 'Calcul GO 3...' : 'GO 3 Dry-run'}</span>
              </button>
              <button
                type="button"
                disabled={isLocked('dl-members-csv')}
                onClick={() =>
                  void runLocked(
                    'dl-members-csv',
                    () => {
                      exportMembersCsv(filteredMembers);
                    },
                    { minSpinnerMs: 280 }
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <BusyLabel
                  busy={isLocked('dl-members-csv')}
                  label={tx(lang, `EXPORTER (${filteredMembers.length})`, `BIMISA (${filteredMembers.length})`, `EXPORT (${filteredMembers.length})`, `HAMISHA (${filteredMembers.length})`)}
                  loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
                  icon={<Download className="w-4 h-4" />}
                />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 px-1">
            <span>
              {tx(lang, 'Affichage réel :', 'Oyo emonani :', 'Showing:', 'Onyesho halisi:')} <strong className="text-[#071A3E]">{membersReady ? filteredMembers.length : '…'}</strong> /{' '}
              <strong>{membersReady ? nonAdminUsers.length : '…'}</strong> {tx(lang, 'membres inscrits · Numéros bloqués définitivement :', 'bato bakomami · Ba numéros ekangami libela :', 'registered members · Permanently blocked numbers:', 'wanachama · Nambari zilizozuiwa:')} {' '}
              <strong className="text-red-700">{data.blockedPhones?.length || 0}</strong>
            </span>
            <button
              type="button"
              onClick={() => setShowIncompleteDrafts((v) => !v)}
              className="px-3 py-1 rounded-lg bg-amber-100 text-amber-950 font-bold text-[11px]"
            >
              {tx(lang, 'Inscriptions Incomplètes', 'Bakomi esili te', 'Incomplete Signups', 'Usajili Usiokamilika')} ({data.registrationDrafts?.length || 0}) {showIncompleteDrafts ? '▲' : '▼'}
            </button>
          </div>

          {showIncompleteDrafts && (data.registrationDrafts?.length || 0) > 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-2">
              <p className="text-xs font-extrabold text-amber-950">
                {tx(lang, 'Inscriptions Incomplètes / Abandonnées en cours', 'Bakomi esili te / batikaki na nzela', 'Incomplete / Abandoned Signups', 'Usajili Usiokamilika')} ({data.registrationDrafts?.length || 0})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {(data.registrationDrafts || []).map((draft) => (
                  <div key={draft.id} className="bg-white rounded-xl border border-amber-200 p-3 space-y-1">
                    <div className="flex justify-between items-center gap-2">
                      <strong className="text-[#071A3E] truncate">{draft.name || tx(lang, 'Sans nom', 'Kombo te', 'Unnamed', 'Bila jina')}</strong>
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                        {draft.accountChoice || 'CLIENT'}
                      </span>
                    </div>
                    <p className="font-mono-num text-slate-700">{draft.phone || tx(lang, 'Sans WhatsApp', 'WhatsApp te', 'No WhatsApp', 'Bila WhatsApp')}</p>
                    <p className="text-[11px] text-slate-500">
                      {draft.province || 'Kinshasa'} · {draft.commune || '-'}
                      {draft.profession ? ` · ${draft.profession}` : ''}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono-num text-[10px] text-slate-400">
                        {formatDateTimeFr(draft.updatedAt)}
                      </span>
                      {draft.phone && (
                        <a
                          href={buildWhatsAppLink(
                            tx(lang, `Bonjour ${draft.name || ''}, nous avons vu votre inscription NAYOPRO en cours. Besoin d'aide pour finaliser ?`, `Mbote ${draft.name || ''}, tomoni okomi na NAYOPRO. Olingi lisalisi mpo na kosilisa ?`, `Hello ${draft.name || ''}, we saw your NAYOPRO signup in progress. Need help completing it?`, `Habari ${draft.name || ''}, unahitaji msaada kukamilisha usajili wa NAYOPRO?`),
                            draft.phone
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-1 rounded bg-[#00C2A8] text-[#071A3E] font-extrabold text-[10px]"
                        >
                          {tx(lang, 'Relancer WhatsApp', 'Tinda WhatsApp', 'Follow up WhatsApp', 'Fuata WhatsApp')}
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-slate-900 text-white rounded-2xl border border-slate-700 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#00C2A8]" />
                <span className="text-xs font-extrabold uppercase tracking-wide">
                  {tx(lang, 'Outils Compte Test (Panneau Admin uniquement)', 'Bisaleli ya Compte Test (Admin kaka)', 'Test Account Tools (Admin Panel Only)', 'Zana za Akaunti ya Majaribio (Admin Pekee)')}
                </span>
              </div>
              <span className="text-[11px] font-bold text-emerald-300">
                {tx(lang, 'Compte Moteur Fondateur protégé', 'Compte Fondateur ebatelami', 'Founder account protected', 'Akaunti ya Mwanzilishi imelindwa')}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={testAccountQuery}
                onChange={(e) => setTestAccountQuery(e.target.value.toUpperCase())}
                placeholder="NAYO-CL-9121UX7"
                aria-label="Identifiant du compte test"
                className="flex-1 min-w-[200px] rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-mono-num font-bold text-white placeholder:text-slate-400"
              />
              <button
                type="button"
                disabled={testAccountBusy}
                onClick={() => void handleUnblockTestAccount()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold hover:bg-[#00d6ba] disabled:opacity-60"
              >
                <Unlock className="w-3.5 h-3.5" />
                {tx(lang, 'Débloquer un compte test', 'Fungola compte test', 'Unblock test account', 'Fungua akaunti ya majaribio')}
              </button>
              <button
                type="button"
                disabled={testAccountBusy}
                onClick={() => void handleInspectTestAccountSecret()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 text-[#071A3E] text-xs font-extrabold hover:bg-amber-300 disabled:opacity-60"
              >
                <Eye className="w-3.5 h-3.5" />
                {tx(lang, 'Voir le Code Secret du compte test', 'Tala Code Secret ya compte test', 'View test account Secret Code', 'Ona Msimbo wa Siri wa majaribio')}
              </button>
              <button
                type="button"
                disabled={testAccountBusy}
                onClick={() => void handleBossPromoteTestToSeller()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 text-[#071A3E] text-xs font-extrabold hover:bg-emerald-400 disabled:opacity-60"
              >
                <Store className="w-3.5 h-3.5" />
                Passer en VENDEUR + Table (0 FC)
              </button>
              <button
                type="button"
                onClick={() => setBossCreateOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#071A3E] text-xs font-extrabold hover:bg-slate-100"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {bossCreateOpen ? 'Fermer Inscription Boss' : 'Inscrire Vendeur / Client (0 FC)'}
              </button>
            </div>

            {bossCreateOpen && (
              <form
                onSubmit={handleBossCreateMemberSubmit}
                className="bg-slate-800/95 border border-emerald-500/40 rounded-xl p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-extrabold text-emerald-300">
                    Plein Pouvoir Boss (0 FC) — Créer un Vendeur ou Client sans paiement
                  </p>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 font-bold text-[10px]">
                    GRATUIT · IMMÉDIAT
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    value={bossForm.name}
                    onChange={(e) => setBossForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Nom complet *"
                    className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white font-semibold"
                  />
                  <input
                    type="tel"
                    value={bossForm.phone}
                    onChange={(e) => setBossForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="Téléphone / WhatsApp"
                    className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white font-mono-num"
                  />
                  <input
                    type="email"
                    value={bossForm.email}
                    onChange={(e) => setBossForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="Email (facultatif)"
                    className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white"
                  />
                  <select
                    value={bossForm.roleChoice}
                    onChange={(e) => setBossForm((p) => ({ ...p, roleChoice: e.target.value as 'CLIENT' | 'VENDEUR' }))}
                    className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white font-bold"
                  >
                    <option value="VENDEUR">Rôle : VENDEUR (avec Table)</option>
                    <option value="CLIENT">Rôle : CLIENT</option>
                  </select>
                  <input
                    type="text"
                    value={bossForm.commune}
                    onChange={(e) => setBossForm((p) => ({ ...p, commune: e.target.value }))}
                    placeholder="Commune (ex: Gombe)"
                    className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={bossForm.secretCode}
                    onChange={(e) => setBossForm((p) => ({ ...p, secretCode: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                    placeholder="Code Secret 4 chiffres (ou auto)"
                    className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white font-mono-num"
                  />
                </div>
                {bossForm.roleChoice === 'VENDEUR' && (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <input
                      type="text"
                      value={bossForm.shopName}
                      onChange={(e) => setBossForm((p) => ({ ...p, shopName: e.target.value }))}
                      placeholder="Nom Boutique"
                      className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white"
                    />
                    <input
                      type="text"
                      value={bossForm.voterIdRef}
                      onChange={(e) => setBossForm((p) => ({ ...p, voterIdRef: e.target.value }))}
                      placeholder="Réf. Carte d'électeur"
                      className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white font-mono-num"
                    />
                    <select
                      value={bossForm.formulaId}
                      onChange={(e) => setBossForm((p) => ({ ...p, formulaId: e.target.value as '2H' | '6H' | '10H' | '24H' }))}
                      className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white font-bold"
                    >
                      <option value="2H">Table Formule 2H (0 FC Boss)</option>
                      <option value="6H">Table Formule 6H (0 FC Boss)</option>
                      <option value="10H">Table Formule 10H (0 FC Boss)</option>
                      <option value="24H">Table Formule 24H (0 FC Boss)</option>
                    </select>
                    <input
                      type="text"
                      value={bossForm.tableNumber}
                      onChange={(e) => setBossForm((p) => ({ ...p, tableNumber: e.target.value.toUpperCase() }))}
                      placeholder="N° Table (ex: TBL-101 ou auto)"
                      className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white font-mono-num"
                    />
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-600 cursor-pointer text-[11px] font-bold text-slate-200">
                    <Camera className="w-3.5 h-3.5 text-[#00C2A8]" />
                    <span>{bossForm.photoUrl ? 'Photo ajoutée' : 'Ajouter photo (facultatif)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (ev) => {
                        const f = ev.target.files?.[0];
                        if (!f) return;
                        try {
                          const up = await uploadMediaToCloudinary(f, 'image', { folder: 'nayopro/members' });
                          setBossForm((p) => ({ ...p, photoUrl: up.url }));
                        } catch {
                          const rd = new FileReader();
                          rd.onload = () => {
                            if (typeof rd.result === 'string') setBossForm((p) => ({ ...p, photoUrl: rd.result as string }));
                          };
                          rd.readAsDataURL(f);
                        }
                      }}
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={bossCreateBusy}
                    className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#071A3E] font-extrabold text-xs disabled:opacity-50"
                  >
                    {bossCreateBusy ? 'Création...' : 'Créer le compte & attribuer (0 FC)'}
                  </button>
                </div>
                {bossCreateResult && (
                  <p className="p-2.5 rounded-lg bg-emerald-950/90 border border-emerald-500/60 text-emerald-100 font-bold">
                    {bossCreateResult.message} · Matricule :{' '}
                    <span className="font-mono-num text-[#FFC107]">{bossCreateResult.matricule}</span> · Code Secret :{' '}
                    <span className="font-mono-num text-[#FFC107]">{bossCreateResult.codeSecret}</span>
                    {bossCreateResult.tableNumber ? ` · Table : ${bossCreateResult.tableNumber}` : ''}
                  </p>
                )}
              </form>
            )}

            {testAccountResetNotice && (
              <p className="text-xs font-extrabold text-emerald-100 bg-emerald-900/70 border border-emerald-500/60 rounded-xl px-3 py-2">
                {testAccountResetNotice}
              </p>
            )}

            {testAccountError && (
              <p className="text-xs font-bold text-rose-200 bg-rose-950/70 border border-rose-600/60 rounded-xl px-3 py-2">
                {testAccountError}
              </p>
            )}

            {testAccountInfo && (
              <div className="bg-slate-800/90 border border-slate-700 rounded-xl p-3 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-white">
                      {testAccountInfo.name}{' '}
                      <span className="font-mono-num text-[#00C2A8]">({testAccountInfo.exactMatricule})</span>
                    </p>
                    <p className="text-[11px] text-slate-300">
                      {testAccountInfo.email || '—'} · {testAccountInfo.phone || '—'} · Source : {testAccountInfo.source}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${testAccountInfo.suspended || testAccountInfo.locked ? 'bg-rose-500/20 text-rose-200' : 'bg-emerald-500/20 text-emerald-200'}`}>
                      {testAccountInfo.status}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-700 text-slate-200 font-mono-num font-bold text-[11px]">
                      Essais échoués : {testAccountInfo.failureCount} / 3 ({testAccountInfo.attemptsRemaining} restant(s))
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-700">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-300 font-bold whitespace-nowrap">
                      {tx(lang, 'Code Secret :', 'Code Secret :', 'Secret Code:', 'Msimbo wa Siri:')}
                    </span>
                    <span
                      className={`inline-block w-[96px] text-center shrink-0 px-2.5 py-1 rounded-lg font-mono-num font-extrabold text-sm tracking-widest border-2 ${
                        testAccountCodeRevealed
                          ? testAccountInfo.secretCode
                            ? 'bg-white text-[#071A3E] border-[#00C2A8]'
                            : 'bg-amber-100 text-amber-950 border-amber-400 text-[11px] tracking-normal'
                          : 'bg-slate-100 text-[#071A3E] border-slate-300'
                      }`}
                    >
                      {testAccountCodeRevealed ? (testAccountInfo.secretCode || 'Non défini') : '••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTestAccountCodeRevealed((v) => !v)}
                      className={`inline-flex items-center justify-center gap-1 w-[104px] shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors ${
                        testAccountCodeRevealed
                          ? 'bg-amber-400 hover:bg-amber-300 text-[#071A3E]'
                          : 'bg-[#00C2A8] hover:bg-[#00d6ba] text-[#071A3E]'
                      }`}
                    >
                      {testAccountCodeRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {testAccountCodeRevealed ? tx(lang, 'Masquer', 'Bomba', 'Hide', 'Ficha') : tx(lang, 'Voir', 'Tala', 'Show', 'Onyesha')}
                    </button>
                  </div>

                  <form onSubmit={handleResetTestAccountCode} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={testAccountResetInput}
                      onChange={(e) => setTestAccountResetInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="Auto / 4 chiffres"
                      className="w-32 rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-xs font-mono-num font-bold text-[#071A3E] placeholder:text-slate-400"
                    />
                    <button
                      type="submit"
                      disabled={testAccountBusy}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#071A3E] text-[11px] font-extrabold whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      {tx(lang, 'Réinitialiser Code', 'Bongola Code', 'Reset Code', 'Weka Upya')}
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>

          {ghostRepairOpen && (
            <div className="bg-white rounded-2xl border-2 border-amber-400 p-4 space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <KeyRound className="w-4 h-4 text-amber-700" />
                  <h3 className="text-sm font-extrabold text-[#071A3E]">
                    Réparation ciblée GO 1 + GO 2 (CL-0003 ph_ &amp; Maguy CL-0009)
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-extrabold ${
                      ghostRepairReport?.mode === 'executed'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-amber-50 border-amber-300 text-amber-900'
                    }`}
                  >
                    {ghostRepairReport?.mode === 'executed' ? 'EXÉCUTÉ' : 'APERÇU DRY-RUN'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={ghostRepairBusy}
                    onClick={() => void handleRunGhostRepairPreview()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#071A3E] border border-slate-300 text-xs font-extrabold disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${ghostRepairBusy ? 'animate-spin' : ''}`} />
                    Recalculer dry-run
                  </button>
                  {ghostRepairReport &&
                    ghostRepairReport.mode === 'dry-run' &&
                    ghostRepairReport.summary.plannedWrites > 0 && (
                      <button
                        type="button"
                        disabled={ghostRepairBusy}
                        onClick={() => void handleExecuteGhostRepair()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {ghostRepairBusy
                          ? 'Exécution...'
                          : `Exécuter (${ghostRepairReport.summary.plannedWrites} écriture(s))`}
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => setGhostRepairOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50"
                  >
                    Fermer
                  </button>
                </div>
              </div>

              {ghostRepairError && (
                <div className="rounded-xl bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-bold text-rose-900">
                  {ghostRepairError}
                </div>
              )}

              {ghostRepairBusy && !ghostRepairReport && (
                <p className="text-xs font-semibold text-slate-600 py-3">
                  Chargement de l’aperçu dry-run par GET ciblés...
                </p>
              )}

              {ghostRepairReport && (
                <div className="space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 rounded-xl border border-slate-200 px-3 py-2">
                    <div className="flex flex-wrap gap-3 font-bold text-[#071A3E]">
                      <span>Écritures prévues : {ghostRepairReport.summary.plannedWrites}</span>
                      <span className="text-emerald-700">Appliquées : {ghostRepairReport.summary.appliedWrites}</span>
                      <span className="text-slate-600">Déjà OK : {ghostRepairReport.summary.skippedOk}</span>
                      <span className="text-rose-700">Bloquées : {ghostRepairReport.summary.blocked}</span>
                    </div>
                    <span className="font-mono-num text-[11px] text-slate-600">
                      Lectures : {ghostRepairReport.readsCount}
                      {ghostRepairReport.snapshotId ? ` · Snapshot : ${ghostRepairReport.snapshotId}` : ''}
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                          <th className="py-2 px-3">Action</th>
                          <th className="py-2 px-3">Type</th>
                          <th className="py-2 px-3">Document</th>
                          <th className="py-2 px-3">Précondition</th>
                          <th className="py-2 px-3">Détail</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {ghostRepairReport.operations.map((op, idx) => {
                          const badgeCls =
                            op.opType === 'CREATE_IF_ABSENT'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : op.opType === 'UPDATE_MATRICULE'
                                ? 'bg-amber-50 text-amber-900 border-amber-300'
                                : op.opType === 'SKIP_ALREADY_OK'
                                  ? 'bg-slate-100 text-slate-700 border-slate-300'
                                  : 'bg-rose-50 text-rose-800 border-rose-300';
                          return (
                            <tr key={`${op.path}-${idx}`}>
                              <td className="py-2 px-3 font-extrabold whitespace-nowrap text-[#071A3E]">
                                {op.action === 'ACTION_1_JEREMIE_PH' ? 'Action 1 · CL-0003' : 'Action 2 · Maguy'}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                <span className={`px-2 py-0.5 rounded border text-[10px] font-extrabold ${badgeCls}`}>
                                  {op.opType}
                                </span>
                              </td>
                              <td className="py-2 px-3 font-mono-num text-[11px] break-all max-w-[260px]">
                                {op.path}
                              </td>
                              <td className="py-2 px-3 text-[11px] text-slate-600 whitespace-nowrap">
                                {op.precondition}
                              </td>
                              <td className="py-2 px-3 text-[11px] text-slate-700">{op.detail}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {ghostRepairReport.verification.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-extrabold text-[#071A3E]">
                        Vérification par GET ciblés ({ghostRepairReport.mode === 'executed' ? 'après exécution' : 'état actuel'})
                      </p>
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600">
                              <th className="py-2 px-3">Contrôle</th>
                              <th className="py-2 px-3">Document</th>
                              <th className="py-2 px-2 text-center">Existe</th>
                              <th className="py-2 px-3">Matricule</th>
                              <th className="py-2 px-3">userId</th>
                              <th className="py-2 px-2 text-center">État</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {ghostRepairReport.verification.map((v) => (
                              <tr key={v.path}>
                                <td className="py-1.5 px-3 font-bold text-[#071A3E]">{v.label}</td>
                                <td className="py-1.5 px-3 font-mono-num text-[10px] break-all max-w-[220px]">{v.path}</td>
                                <td className="py-1.5 px-2 text-center font-extrabold">
                                  <span className={v.exists ? 'text-emerald-700' : 'text-rose-600'}>
                                    {v.exists ? '✓' : '✗'}
                                  </span>
                                </td>
                                <td className="py-1.5 px-3 font-mono-num">{v.matricule || '—'}</td>
                                <td className="py-1.5 px-3 font-mono-num text-[10px]">{v.ownerUserId || '—'}</td>
                                <td className="py-1.5 px-2 text-center font-extrabold">
                                  <span
                                    className={
                                      v.status === 'OK'
                                        ? 'text-emerald-700'
                                        : v.status === 'WARNING'
                                          ? 'text-amber-700'
                                          : 'text-rose-600'
                                    }
                                  >
                                    {v.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600">
                    <p className="font-extrabold text-[#071A3E] mb-1">
                      IDs enregistrés pour la suite (non exécutés dans GO 1 + GO 2) :
                    </p>
                    <ul className="space-y-0.5 font-mono-num text-[10px]">
                      {ghostRepairReport.pendingRegistry.map((item) => (
                        <li key={item.group}>
                          <strong>{item.label}</strong> : {item.userIds.join(', ')}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-700" />
                    <h4 className="text-xs font-extrabold text-[#071A3E]">
                      GO 3 — Nettoyage ciblé &amp; fusion Mulumba
                    </h4>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-extrabold ${
                        ghostGo3Report?.mode === 'executed'
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-rose-50 border-rose-300 text-rose-900'
                      }`}
                    >
                      {ghostGo3Report?.mode === 'executed' ? 'EXÉCUTÉ · SNAPSHOT ÉCRIT' : 'APERÇU DRY-RUN'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={ghostGo3Busy}
                      onClick={() => void handleRunGhostGo3DryRun()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-300 text-xs font-extrabold disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${ghostGo3Busy ? 'animate-spin' : ''}`} />
                      {ghostGo3Busy ? 'Calcul...' : ghostGo3Report ? 'Recalculer GO 3' : 'Lancer dry-run GO 3'}
                    </button>
                    {ghostGo3Report &&
                      ghostGo3Report.mode === 'dry-run' &&
                      (ghostGo3Report.summary.plannedDeletes > 0 ||
                        ghostGo3Report.summary.plannedCopies > 0 ||
                        ghostGo3Report.summary.plannedRepoints > 0) && (
                        <button
                          type="button"
                          disabled={ghostGo3Busy}
                          onClick={() => setGhostGo3ConfirmModalOpen(true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold disabled:opacity-60 shadow-sm"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            Exécuter GO 3 ({ghostGo3Report.summary.plannedDeletes} suppr. ·{' '}
                            {ghostGo3Report.summary.plannedCopies + ghostGo3Report.summary.plannedRepoints} créat./rep.)
                          </span>
                        </button>
                      )}
                    {ghostGo3Open && ghostGo3Report && (
                      <button
                        type="button"
                        onClick={() => setGhostGo3Open(false)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-[11px] font-bold hover:bg-slate-50"
                      >
                        Masquer GO 3
                      </button>
                    )}
                  </div>
                </div>

                {ghostGo3Error && (
                  <div className="rounded-xl bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-bold text-rose-900">
                    {ghostGo3Error}
                  </div>
                )}

                {ghostGo3Busy && !ghostGo3Report && (
                  <p className="text-xs font-semibold text-slate-600 py-2">
                    Analyse GO 3 en cours (GET ciblés + vérification références Mulumba)...
                  </p>
                )}

                {ghostGo3Open && ghostGo3Report && (
                  <div className="space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-rose-50/70 rounded-xl border border-rose-200 px-3 py-2">
                      <div className="flex flex-wrap gap-3 font-bold text-[#071A3E]">
                        <span className="text-rose-800">Suppressions prévues : {ghostGo3Report.summary.plannedDeletes}</span>
                        <span className="text-emerald-800">Copies/créations : {ghostGo3Report.summary.plannedCopies}</span>
                        <span className="text-amber-900">Repointages : {ghostGo3Report.summary.plannedRepoints}</span>
                        <span className="text-slate-600">Protégés / ignorés : {ghostGo3Report.summary.skippedOrProtected}</span>
                        <span className="text-rose-700">Bloqués : {ghostGo3Report.summary.blocked}</span>
                      </div>
                      <span className="font-mono-num text-[11px] text-slate-600">
                        Lectures : {ghostGo3Report.readsCount} · Appliquées : {ghostGo3Report.summary.appliedWrites}
                        {ghostGo3Report.snapshotId ? ` · Snapshot : ${ghostGo3Report.snapshotId}` : ''}
                      </span>
                    </div>

                    {ghostGo3Report.mulumbaPlan && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50/50 p-3 space-y-2">
                        <p className="font-extrabold text-[#071A3E]">
                          3. Fusion Mulumba (***5787) — garder <span className="font-mono-num">{ghostGo3Report.mulumbaPlan.keepId}</span>, matricule <span className="font-mono-num text-amber-950 font-bold">{ghostGo3Report.mulumbaPlan.matricule}</span>, retirer <span className="font-mono-num">{ghostGo3Report.mulumbaPlan.removeId}</span>
                        </p>
                        <p className="text-[11px] text-slate-700">{ghostGo3Report.mulumbaPlan.rationale}</p>
                        <div className="flex flex-wrap gap-3 text-[11px] font-bold text-slate-700">
                          <span>Matricule : {ghostGo3Report.mulumbaPlan.matricule}</span>
                          <span>Téléphone : {ghostGo3Report.mulumbaPlan.maskedPhone}</span>
                          <span>ph_ action : {ghostGo3Report.mulumbaPlan.phAction}</span>
                          <span>
                            Liaison Google/Firebase :{' '}
                            {ghostGo3Report.mulumbaPlan.copiedAuthFields.length > 0
                              ? ghostGo3Report.mulumbaPlan.copiedAuthFields.join(', ')
                              : 'tous champs sûrs copiés'}
                          </span>
                          <span className={ghostGo3Report.mulumbaPlan.hasBlockingOldIdRefs ? 'text-rose-700' : 'text-emerald-700'}>
                            {ghostGo3Report.mulumbaPlan.hasBlockingOldIdRefs
                              ? 'Références bloquantes détectées sur ancien ID'
                              : '0 référence bloquante détectée'}
                          </span>
                        </div>
                        <div className="overflow-x-auto rounded-lg border border-amber-200 bg-white">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600">
                                <th className="py-1.5 px-2.5">Collection</th>
                                <th className="py-1.5 px-2.5 text-center">Docs lus</th>
                                <th className="py-1.5 px-2.5">Ancien ID ({ghostGo3Report.mulumbaPlan.removeId})</th>
                                <th className="py-1.5 px-2.5">ID gardé ({ghostGo3Report.mulumbaPlan.keepId})</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {ghostGo3Report.mulumbaPlan.references.map((r) => (
                                <tr key={r.collection}>
                                  <td className="py-1.5 px-2.5 font-bold text-[#071A3E]">
                                    {r.label} <span className="font-mono-num text-[10px] text-slate-500">({r.collection})</span>
                                  </td>
                                  <td className="py-1.5 px-2.5 text-center font-mono-num">
                                    {r.docsScanned}{r.truncated ? '+' : ''}
                                  </td>
                                  <td className="py-1.5 px-2.5 font-mono-num text-[10px]">
                                    {r.error ? (
                                      <span className="text-rose-600">{r.error}</span>
                                    ) : r.oldIdHits.length > 0 ? (
                                      <span className="text-rose-700 font-bold">{r.oldIdHits.length} : {r.oldIdHits.slice(0, 5).join(', ')}</span>
                                    ) : (
                                      <span className="text-emerald-700">0</span>
                                    )}
                                  </td>
                                  <td className="py-1.5 px-2.5 font-mono-num text-[10px]">
                                    {r.keepIdHits.length > 0 ? r.keepIdHits.slice(0, 5).join(', ') : '0'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {ghostGo3Report.seedSummary && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-[11px]">
                        <p className="font-extrabold text-[#071A3E]">
                          4. Profils seed dans utilisateurs/ : {ghostGo3Report.seedSummary.presentInUtilisateursCount} présent(s) / {ghostGo3Report.seedSummary.expectedSeedCount} à retirer (Test Google JgR34kkwR8hRFHxzkC8K exclu et conservé)
                        </p>
                        <p className="text-slate-700">
                          Collections publiques intouchées : <span className="font-mono-num font-bold">{ghostGo3Report.seedSummary.publicCollectionsProtected.join(', ')}</span>
                        </p>
                        <p className="text-slate-700">
                          Blocage réinjection actif dans : <span className="font-mono-num font-bold">{ghostGo3Report.seedSummary.antiReinjectionTargets.join(', ')}</span>
                        </p>
                      </div>
                    )}

                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                            <th className="py-2 px-3">Lot</th>
                            <th className="py-2 px-3">Type</th>
                            <th className="py-2 px-3">Document</th>
                            <th className="py-2 px-3">Précondition</th>
                            <th className="py-2 px-3">Détail</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {ghostGo3Report.operations.map((op, idx) => {
                            const actionLabel =
                              op.action === 'GO3_1_DELETE_TEST_BOSS_CL0021'
                                ? '3.1 · CL-0021'
                                : op.action === 'GO3_2_DELETE_TESTS_CL0001'
                                  ? '3.2 · Tests CL-0001'
                                  : op.action === 'GO3_3_MERGE_MULUMBA'
                                    ? '3.3 · Mulumba'
                                    : '3.4 · Seed (26)';
                            const cls =
                              op.opType === 'DELETE_DOC' || op.opType === 'DELETE_INDEX_IF_OWNED'
                                ? 'bg-rose-50 text-rose-800 border-rose-300'
                                : op.opType === 'CREATE_DOC_COPY' || op.opType === 'REPOINT_INDEX'
                                  ? 'bg-amber-50 text-amber-900 border-amber-300'
                                  : op.opType === 'KEEP_PROTECTED'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                    : op.opType === 'BLOCKED'
                                      ? 'bg-rose-100 text-rose-900 border-rose-400'
                                      : 'bg-slate-100 text-slate-700 border-slate-300';
                            return (
                              <tr key={`${op.action}-${op.path}-${idx}`}>
                                <td className="py-1.5 px-3 font-extrabold whitespace-nowrap text-[#071A3E] text-[11px]">{actionLabel}</td>
                                <td className="py-1.5 px-3 whitespace-nowrap">
                                  <span className={`px-2 py-0.5 rounded border text-[10px] font-extrabold ${cls}`}>
                                    {op.opType}
                                  </span>
                                </td>
                                <td className="py-1.5 px-3 font-mono-num text-[10px] break-all max-w-[240px]">{op.path}</td>
                                <td className="py-1.5 px-3 text-[10px] text-slate-600 whitespace-nowrap">{op.precondition}</td>
                                <td className="py-1.5 px-3 text-[11px] text-slate-700">{op.detail}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {ghostGo3Report.verification && ghostGo3Report.verification.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-slate-200">
                        <p className="text-[11px] font-extrabold text-[#071A3E]">
                          Rapport de vérification par GET ciblés ({ghostGo3Report.mode === 'executed' ? 'après exécution réelle' : 'état courant avant exécution'}) :
                        </p>
                        <div className="overflow-x-auto rounded-xl border border-slate-200">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600">
                                <th className="py-2 px-3">Contrôle</th>
                                <th className="py-2 px-3">Document</th>
                                <th className="py-2 px-2 text-center">Existe</th>
                                <th className="py-2 px-3">Matricule</th>
                                <th className="py-2 px-3">userId</th>
                                <th className="py-2 px-2 text-center">État</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {ghostGo3Report.verification.map((v) => (
                                <tr key={v.path}>
                                  <td className="py-1.5 px-3 font-bold text-[#071A3E]">{v.label}</td>
                                  <td className="py-1.5 px-3 font-mono-num text-[10px] break-all max-w-[220px]">{v.path}</td>
                                  <td className="py-1.5 px-2 text-center font-extrabold">
                                    <span className={v.exists ? 'text-emerald-700' : 'text-slate-400'}>
                                      {v.exists ? '✓' : '✗'}
                                    </span>
                                  </td>
                                  <td className="py-1.5 px-3 font-mono-num">{v.matricule || '—'}</td>
                                  <td className="py-1.5 px-3 font-mono-num text-[10px]">{v.ownerUserId || '—'}</td>
                                  <td className="py-1.5 px-2 text-center font-extrabold">
                                    <span
                                      className={
                                        v.status === 'OK'
                                          ? 'text-emerald-700'
                                          : v.status === 'WARNING'
                                            ? 'text-amber-700'
                                            : 'text-rose-600'
                                      }
                                    >
                                      {v.status}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {ghostGo3ConfirmModalOpen && (
                <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/60 p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
                  <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl space-y-4 border-2 border-rose-500 my-auto">
                    <div className="flex items-center gap-2 text-rose-700">
                      <ShieldAlert className="w-6 h-6 shrink-0" />
                      <h3 className="text-base font-extrabold text-[#071A3E]">
                        Confirmation explicite Boss Fondateur (Exécution GO 3)
                      </h3>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Vous êtes sur le point de lancer l’exécution définitive du lot GO 3 sur la base Firestore de production.
                    </p>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-2">
                      <p className="font-extrabold text-[#071A3E]">Garanties de sécurité appliquées :</p>
                      <ul className="list-disc list-inside space-y-1 text-slate-700 text-[11px]">
                        <li>
                          <strong>Snapshot obligatoire</strong> écrit dans <code className="bg-slate-200 px-1 rounded">sauvegardes_admin/</code> avant toute modification (annulation totale si échec).
                        </li>
                        <li>
                          Suppression des comptes de test : <strong>CL-0021</strong> (<code className="font-mono text-[10px]">usr-1798535671224-f1ca</code>), <strong>Test Verif</strong> et <strong>Jérémie 6656</strong>.
                        </li>
                        <li>
                          <strong>CL-0022</strong> et son index <code className="font-mono text-[10px]">ph_</code> restent <strong>intacts et conservés</strong>.
                        </li>
                        <li>
                          <strong>Benyamin CL-0001</strong> (<code className="font-mono text-[10px]">usr-1798144669809-fb92</code>) et ses index <code className="font-mono text-[10px]">mt_</code> restent <strong>strictement protégés</strong>.
                        </li>
                        <li>
                          Fusion Mulumba sur <code className="font-mono text-[10px]">usr-1797857368891-792a</code> avec création du <code className="font-mono text-[10px]">mt_</code> manquant pour <strong>NAYO-CL-7751ZVC</strong> et copie des liaisons auth.
                        </li>
                        <li>
                          Suppression des <strong>26 profils seed</strong> dans <code className="font-mono text-[10px]">utilisateurs/</code> uniquement (Test Google et cartes publiques intacts).
                        </li>
                      </ul>
                    </div>
                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                      <button
                        type="button"
                        disabled={ghostGo3Busy}
                        onClick={() => setGhostGo3ConfirmModalOpen(false)}
                        className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        disabled={ghostGo3Busy}
                        onClick={() => void handleExecuteGhostGo3()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-md disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{ghostGo3Busy ? 'Exécution...' : 'Confirmer et exécuter maintenant (Boss)'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {ghostAuditOpen && (
            <div className="bg-white rounded-2xl border-2 border-[#071A3E]/20 p-4 space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#071A3E]" />
                  <h3 className="text-sm font-extrabold text-[#071A3E]">
                    Audit comptes fantômes (lecture seule)
                  </h3>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] font-extrabold">
                    Zéro suppression · Zéro réparation auto
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={ghostAuditBusy}
                    onClick={() => void handleRunGhostAudit(false)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#071A3E] text-white text-xs font-extrabold disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${ghostAuditBusy ? 'animate-spin' : ''}`} />
                    Actualiser (50)
                  </button>
                  <button
                    type="button"
                    onClick={() => setGhostAuditOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50"
                  >
                    Fermer
                  </button>
                </div>
              </div>

              {ghostAuditError && (
                <div className="rounded-xl bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-bold text-rose-900">
                  {ghostAuditError}
                </div>
              )}

              {ghostAuditBusy && !ghostAuditResult && (
                <p className="text-xs font-semibold text-slate-600 py-4">
                  Lecture paginée (50 max) et vérification ciblée ph_ / mt_ en cours...
                </p>
              )}

              {ghostAuditResult && (() => {
                const visibleEntries =
                  ghostAuditFilter === 'ALL'
                    ? ghostAuditResult.entries
                    : ghostAuditResult.entries.filter((e) => e.classification === ghostAuditFilter);
                const filterButtons: Array<{
                  id: 'ALL' | 'DURABLE OK' | 'FANTÔME' | 'ORPHELIN' | 'DOUBLON';
                  label: string;
                  count: number;
                  activeCls: string;
                }> = [
                  { id: 'ALL', label: 'Tous', count: ghostAuditResult.summary.total, activeCls: 'bg-[#071A3E] text-white border-[#071A3E]' },
                  { id: 'DURABLE OK', label: 'DURABLE OK', count: ghostAuditResult.summary.durableOk, activeCls: 'bg-emerald-700 text-white border-emerald-700' },
                  { id: 'FANTÔME', label: 'FANTÔME', count: ghostAuditResult.summary.fantomes, activeCls: 'bg-rose-700 text-white border-rose-700' },
                  { id: 'ORPHELIN', label: 'ORPHELIN', count: ghostAuditResult.summary.orphelins, activeCls: 'bg-amber-600 text-white border-amber-600' },
                  { id: 'DOUBLON', label: 'DOUBLON', count: ghostAuditResult.summary.doublons, activeCls: 'bg-purple-700 text-white border-purple-700' },
                ];
                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {filterButtons.map((fb) => (
                          <button
                            key={fb.id}
                            type="button"
                            onClick={() => setGhostAuditFilter(fb.id)}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-extrabold transition-colors ${
                              ghostAuditFilter === fb.id
                                ? fb.activeCls
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {fb.label} ({fb.count})
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] font-mono-num text-slate-600">
                        Lectures Firestore : <strong>{ghostAuditResult.reads.totalDocsRead}</strong> (users:{' '}
                        {ghostAuditResult.reads.usersDocsRead} · utilisateurs:{' '}
                        {ghostAuditResult.reads.utilisateursDocsRead} · auth_lookup:{' '}
                        {ghostAuditResult.reads.authLookupGets})
                      </span>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                            <th className="py-2.5 px-3">Matricule</th>
                            <th className="py-2.5 px-3">Nom</th>
                            <th className="py-2.5 px-3">Téléphone masqué</th>
                            <th className="py-2.5 px-2 text-center">users/</th>
                            <th className="py-2.5 px-2 text-center">utilisateurs/</th>
                            <th className="py-2.5 px-2 text-center">ph_</th>
                            <th className="py-2.5 px-2 text-center">mt_</th>
                            <th className="py-2.5 px-3">Classement</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {visibleEntries.length === 0 ? (
                            <tr>
                              <td colSpan={8} className="py-6 text-center text-slate-500">
                                Aucun compte dans cette catégorie pour les pages chargées.
                              </td>
                            </tr>
                          ) : (
                            visibleEntries.map((entry) => {
                              const badgeCls =
                                entry.classification === 'DURABLE OK'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                  : entry.classification === 'FANTÔME'
                                    ? 'bg-rose-50 text-rose-800 border-rose-300'
                                    : entry.classification === 'ORPHELIN'
                                      ? 'bg-amber-50 text-amber-900 border-amber-300'
                                      : 'bg-purple-50 text-purple-900 border-purple-300';
                              return (
                                <tr key={entry.userId} className="hover:bg-slate-50/70">
                                  <td className="py-2.5 px-3 font-mono-num">
                                    <span className="font-extrabold text-[#071A3E]">{entry.matricule}</span>
                                    <span className="block text-[10px] text-slate-400 truncate max-w-[140px]">
                                      {entry.userId}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <span className="font-bold text-[#071A3E]">{entry.name}</span>
                                    <span className="block text-[10px] text-slate-500">{entry.role}</span>
                                  </td>
                                  <td className="py-2.5 px-3 font-mono-num font-bold text-slate-700">
                                    {entry.maskedPhone}
                                  </td>
                                  <td className="py-2.5 px-2 text-center font-extrabold">
                                    <span className={entry.inUsers ? 'text-emerald-700' : 'text-rose-600'}>
                                      {entry.inUsers ? '✓' : '✗'}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-2 text-center font-extrabold">
                                    <span className={entry.inUtilisateurs ? 'text-emerald-700' : 'text-rose-600'}>
                                      {entry.inUtilisateurs ? '✓' : '✗'}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-2 text-center font-extrabold">
                                    {!entry.hasPhone || entry.phExists === null ? (
                                      <span className="text-slate-400">—</span>
                                    ) : (
                                      <span className={entry.phExists ? 'text-emerald-700' : 'text-rose-600'}>
                                        {entry.phExists ? '✓' : '✗'}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-2 text-center font-extrabold">
                                    {!entry.hasMatricule || entry.mtExists === null ? (
                                      <span className="text-slate-400">—</span>
                                    ) : (
                                      <span className={entry.mtExists ? 'text-emerald-700' : 'text-rose-600'}>
                                        {entry.mtExists ? '✓' : '✗'}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <span
                                      className={`inline-block px-2 py-0.5 rounded border text-[10px] font-extrabold whitespace-nowrap ${badgeCls}`}
                                    >
                                      {entry.classification}
                                    </span>
                                    {entry.issues.length > 0 && (
                                      <span className="block text-[10px] text-slate-500 mt-0.5">
                                        {entry.issues.join(' · ')}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {ghostAuditResult.hasMore && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={ghostAuditBusy}
                          onClick={() => void handleRunGhostAudit(true)}
                          className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#071A3E] border border-slate-300 text-xs font-extrabold disabled:opacity-60"
                        >
                          {ghostAuditBusy ? 'Chargement...' : 'Page suivante (50)'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          <AdminReconciliationPhase1 />
          <AdminSourcesDiagnostic
            uiCounts={{
              usersInState: (data.users || []).length,
              nonAdminVisible: nonAdminUsers.length,
              providersInState: (data.providers || []).length,
              paymentsInState: (data.payments || []).length,
              firestoreAbonnementsInState: (firestoreAbonnements || []).length,
              firestorePaiementsRecusInState: (firestorePaiementsRecus || []).length,
              firestoreReclamationsInState: (firestoreReclamations || []).length,
            }}
          />
          <AdminMergeTool onMerged={() => { core.loadOverview(); core.onDataChanged(); }} />

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                    <th className="py-3 px-3">{tx(lang, 'Photo & Noms', 'Photo & Kombo', 'Photo & Name', 'Picha & Jina')}</th>
                    <th className="py-3 px-3">{tx(lang, 'Matricule', 'Matricule', 'ID / Code', 'Nambari')}</th>
                    <th className="py-3 px-3">WhatsApp</th>
                    <th className="py-3 px-3">{tx(lang, 'Code Secret', 'Kode ya Secrète', 'Secret Code', 'Msimbo wa Siri')}</th>
                    <th className="py-3 px-3">{tx(lang, 'Adresse Complète & GPS', 'Adresi & GPS', 'Full Address & GPS', 'Anwani & GPS')}</th>
                    <th className="py-3 px-3">{tx(lang, 'Métier & Conditions', 'Mosala & Mibeko', 'Trade & Terms', 'Kazi & Masharti')}</th>
                    <th className="py-3 px-3">{tx(lang, 'Inscription', 'Mokolo ya Kokoma', 'Joined', 'Tarehe')}</th>
                    <th className="py-3 px-3">{tx(lang, 'Statut', 'Statut', 'Status', 'Hali')}</th>
                    <th className="py-3 px-3 text-right">{tx(lang, 'Actions', 'Misala', 'Actions', 'Vitendo')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredMembers.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500">
                        {tx(lang, 'Aucun membre trouvé pour ce filtre.', 'Moto moko te amonani.', 'No member found for this filter.', 'Hakuna mwanachama aliyepatikana.')}
                      </td>
                    </tr>
                  ) : (
                    filteredMembers.map((m) => {
                      const revealed = Boolean(revealedSecretIds[m.user.id]);
                      const memberPhoto = m.avatarUrl || resolveMemberPhotoUrl(m.user, m.provider);
                      const showRealPhoto = Boolean(memberPhoto && !brokenPhotoUrls[memberPhoto]);
                      return (
                        <tr
                          key={m.user.id}
                          onClick={() => void openMemberDossier(m.user.id)}
                          className="hover:bg-slate-50/80 cursor-pointer"
                        >
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              {showRealPhoto && memberPhoto ? (
                                <img
                                  src={memberPhoto}
                                  alt={m.user.name}
                                  onError={() =>
                                    setBrokenPhotoUrls((prev) =>
                                      prev[memberPhoto] ? prev : { ...prev, [memberPhoto]: true }
                                    )
                                  }
                                  className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0"
                                />
                              ) : (
                                <ExpertAvatar
                                  name={m.user.name}
                                  avatarKey={m.provider?.avatarKey || 'plombier'}
                                  size="sm"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="font-bold text-[#071A3E] truncate max-w-[160px]">{m.user.name}</p>
                                <p className="text-[10px] text-slate-500">{m.categoryLabel}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] font-mono-num font-bold text-[11px]">
                              {m.user.matricule || m.user.jobMatricule || '-'}
                            </span>
                            {m.user.jobMatricule && m.user.matricule && (
                              <span className="block mt-1 px-2 py-0.5 rounded bg-[#00C2A8]/20 text-[#071A3E] font-mono-num font-bold text-[10px] w-fit">
                                {m.user.jobMatricule}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono-num whitespace-nowrap text-slate-700">
                            {m.user.phone || m.user.email || '-'}
                            {m.user.phone && m.user.email && (
                              <span className="block text-[10px] text-slate-500">{m.user.email}</span>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`inline-block w-[92px] text-center shrink-0 font-mono-num font-extrabold px-2 py-1 rounded border text-xs ${
                                  revealed
                                    ? m.user.adminVisibleCode
                                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950 tracking-widest'
                                      : 'bg-amber-50 border-amber-300 text-amber-900 text-[11px]'
                                    : 'bg-slate-100 border-slate-200 text-[#071A3E] tracking-widest'
                                }`}
                              >
                                {revealed ? m.user.adminVisibleCode || tx(lang, 'Non défini', 'Etiami te', 'Not set', 'Haijawekwa') : '••••'}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleToggleTableSecretReveal(m.user)}
                                className={`w-[86px] justify-center shrink-0 px-2 py-1 rounded text-[10px] font-extrabold inline-flex items-center gap-1 transition-colors ${
                                  revealed
                                    ? 'bg-amber-400 hover:bg-amber-300 text-[#071A3E]'
                                    : 'bg-[#0284C7] hover:bg-[#0369A1] text-white'
                                }`}
                              >
                                {revealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                {revealed ? tx(lang, 'MASQUER', 'BOMBA', 'HIDE', 'FICHA') : tx(lang, 'VOIR', 'TALA', 'VIEW', 'TAZAMA')}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResetCodeTarget(m.user);
                                  setResetCodeInput('');
                                }}
                                className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold shrink-0"
                              >
                                {tx(lang, 'Réinit.', 'Bongola', 'Reset', 'Weka upya')}
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-[11px] text-slate-600 max-w-[220px]">
                            <p className="font-semibold text-slate-800 truncate">
                              {m.province} · {m.commune}
                              {m.quartier ? ` · Q/${m.quartier}` : ''}
                            </p>
                            <p className="truncate text-slate-500">
                              Av. {m.user.avenue || '-'} · N° {m.user.parcelNumber || '-'}
                            </p>
                            {m.gpsLat != null && m.gpsLng != null && (
                              <p className="font-mono-num text-[10px] text-[#00C2A8]">
                                GPS: {m.gpsLat.toFixed(4)}, {m.gpsLng.toFixed(4)}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-700 max-w-[160px]">
                            <p className="truncate font-semibold">{m.metier}</p>
                            <p className="text-[10px] font-mono-num text-slate-500">
                              Cond:{' '}
                              {m.user.conditionsAccepted
                                ? `${tx(lang, 'OUI', 'IYO', 'YES', 'NDIO')} (${formatDateTimeFr(m.user.conditionsAcceptedAt || m.user.createdAt)})`
                                : tx(lang, 'NON', 'TE', 'NO', 'HAPANA')}
                            </p>
                          </td>
                          <td className="py-3 px-3 font-mono-num whitespace-nowrap text-slate-500 text-[11px]">
                            {formatDateTimeFr(m.user.createdAt)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                                m.statusLabel === 'BLOQUÉ'
                                  ? 'bg-red-600 text-white'
                                  : m.statusLabel === 'SIGNALÉ'
                                    ? 'bg-red-100 text-red-800'
                                    : m.statusLabel === 'EN ATTENTE'
                                      ? 'bg-amber-100 text-amber-900'
                                      : 'bg-[#00C2A8]/20 text-[#071A3E]'
                              }`}
                            >
                              {m.statusLabel}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <div className="flex flex-wrap justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setActivationTargetUser(m.user);
                                  setActivationDuration('1_MONTH');
                                  setActivationStartDate(new Date().toISOString().slice(0, 10));
                                }}
                                className="px-2 py-1 rounded-lg bg-[#00C2A8] text-[#071A3E] text-[10px] font-extrabold"
                              >
                                {tx(lang, 'ACTIVER', 'FUNGOLA', 'ACTIVATE', 'WASHA')}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEditMember(m.user, m.provider)}
                                className="px-2 py-1 rounded-lg bg-amber-100 text-amber-950 text-[10px] font-extrabold"
                              >
                                {tx(lang, 'MODIFIER', 'BONGOLA', 'EDIT', 'HARIRI')}
                              </button>
                              {m.provider && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleProviderAction(
                                      m.provider!.id,
                                      m.provider!.subscriptionStatus === 'ACTIF' ? 'DESACTIVER' : 'ACTIVER'
                                    )
                                  }
                                  className="px-2 py-1 rounded-lg bg-slate-200 text-slate-800 text-[10px] font-bold"
                                >
                                  {m.provider.subscriptionStatus === 'ACTIF'
                                    ? tx(lang, 'DÉSACTIVER', 'KANGA', 'DISABLE', 'ZIMA')
                                    : tx(lang, 'VALIDER', 'NDIMA', 'APPROVE', 'THIBITISHA')}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleBlockUser(m.user.id, m.isBlocked ? 'UNBLOCK' : 'BLOCK')}
                                className={`px-2 py-1 rounded-lg text-[10px] font-extrabold ${
                                  m.isBlocked ? 'bg-indigo-600 text-white' : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {m.isBlocked
                                  ? tx(lang, 'DÉBLOQUER', 'FUNGOLA', 'UNBLOCK', 'FUNGUA')
                                  : tx(lang, 'BLOQUER', 'KANGA', 'BLOCK', 'ZUIA')}
                              </button>
                              <button
                                type="button"
                                onClick={() => void openMemberDossier(m.user.id)}
                                className="px-2 py-1 rounded-lg bg-[#071A3E] text-white text-[10px] font-bold"
                              >
                                {dossierLoading ? '...' : tx(lang, 'FICHE', 'DOSSIER', 'FILE', 'JALADA')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmUser(m.user)}
                                className="px-2 py-1 rounded-lg bg-red-600 text-white text-[10px] font-bold"
                              >
                                {tx(lang, 'SUPPR.', 'LONGOLA', 'DEL', 'FUTA')}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* PAGE [ PRIX + TAUX ] — ADMIN SEUL FIXE LES PRIX CDF ET LES TAUX */}
      {/* ================================================================ */}
      {menu === 'pricing' && (
        <div className="space-y-6">
          {/* ================================================================ */}
          {/* BLOC SLOGAN DÉFILANT TOUT EN HAUT DE PRIX + TAUX                 */}
          {/* ================================================================ */}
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
                value={sloganInput}
                onChange={(e) => {
                  isEditingSloganRef.current = true;
                  setSloganInput(e.target.value);
                }}
                placeholder="L'EXPERTISE SANS FRONTIÈRES"
                aria-label="Slogan défilant"
                className="flex-1 rounded-xl border-2 border-slate-300 px-4 py-2.5 text-sm sm:text-base font-bold text-slate-900 focus:outline-none focus:border-[#00C2A8] bg-slate-50 focus:bg-white"
              />
              <button
                type="button"
                onClick={() => void handleSaveSlogan()}
                className="px-6 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-[#00a892] text-[#071A3E] font-black text-sm sm:text-base transition-colors whitespace-nowrap shadow-xs"
              >
                Enregistrer le slogan
              </button>
            </div>

            {sloganSavedNotice && (
              <p className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
                ✓ {sloganSavedNotice}
              </p>
            )}
          </div>

          {/* ================================================================ */}
          {/* BLOC ESPACE FÊTES ET ANNONCES JUSTE SOUS LE SLOGAN DÉFILANT      */}
          {/* ================================================================ */}
          <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 sm:p-6 space-y-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-extrabold text-[#1490A8] uppercase tracking-wider">
                  {tx(lang, 'Accueil Public · Bandeau Événementiel', 'Accueil · Bansango ya Fête', 'Public Homepage · Event Banner')}
                </p>
                <h3 className="font-display font-extrabold text-xl text-[#071A3E]">
                  Espace Fêtes et annonces
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Affiché entre le slogan défilant et le sélecteur de langue quand il est activé. Disparaît complètement quand il est désactivé.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={festiveEnabled}
                onClick={() => setFestiveEnabled((prev) => !prev)}
                className={`inline-flex items-center gap-2.5 px-4 py-2 rounded-xl border-2 text-xs sm:text-sm font-black transition-colors whitespace-nowrap shrink-0 ${
                  festiveEnabled
                    ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                    : 'bg-slate-100 border-slate-300 text-slate-700'
                }`}
              >
                <span
                  className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors ${
                    festiveEnabled ? 'bg-emerald-600' : 'bg-slate-400'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      festiveEnabled ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </span>
                <span>{festiveEnabled ? 'Activé' : 'Désactivé'}</span>
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="admin-festive-text"
                  className="block text-xs font-extrabold text-slate-700 mb-1.5"
                >
                  Texte de l&apos;annonce
                </label>
                <input
                  id="admin-festive-text"
                  type="text"
                  maxLength={FESTIVE_ANNOUNCEMENT_MAX_LENGTH}
                  value={festiveText}
                  onChange={(e) => {
                    isEditingFestiveRef.current = true;
                    setFestiveText(e.target.value);
                  }}
                  placeholder="Ex. : Joyeux Noël et Bonne Année à tous sur NAYOpro !"
                  className="w-full rounded-xl border-2 border-slate-300 px-4 py-2.5 text-sm sm:text-base font-bold text-slate-900 focus:outline-none focus:border-[#00C2A8] bg-slate-50 focus:bg-white"
                />
                <p className="text-[11px] text-slate-500 mt-1 text-right">
                  {festiveText.length}/{FESTIVE_ANNOUNCEMENT_MAX_LENGTH} caractères
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <span className="block text-xs font-extrabold text-slate-700 mb-1.5">
                    Type de fête
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {FESTIVE_TYPE_OPTIONS.map((opt) => {
                      const selected = festiveType === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setFestiveType(opt.value)}
                          aria-pressed={selected}
                          className={`px-3 py-2 rounded-xl border-2 text-xs font-extrabold flex items-center gap-2 transition-colors ${
                            selected
                              ? 'border-[#071A3E] bg-[#071A3E] text-[#FFC107]'
                              : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-[#00C2A8]'
                          }`}
                        >
                          <span aria-hidden="true">{opt.leftIcon}</span>
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-extrabold text-slate-700 mb-1.5">
                    Couleur
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {FESTIVE_COLOR_OPTIONS.map((opt) => {
                      const selected = festiveColor === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setFestiveColor(opt.value)}
                          aria-pressed={selected}
                          className={`px-3 py-2 rounded-xl border-2 text-xs font-extrabold flex items-center gap-2 transition-colors ${
                            selected
                              ? 'border-[#071A3E] bg-[#071A3E]/5 text-[#071A3E] ring-2 ring-[#00C2A8]'
                              : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-[#00C2A8]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`w-4 h-4 rounded-full border border-black/15 shrink-0 ${opt.swatchClass}`}
                          />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  {festiveEnabled && festiveText.trim()
                    ? 'Aperçu en direct (visible sur l’accueil public)'
                    : festiveEnabled
                      ? 'Aperçu (ajoutez un texte pour afficher sur l’accueil)'
                      : 'Aperçu (masqué sur l’accueil public tant que désactivé)'}
                </p>
                <div className="flex justify-center">
                  <FestiveBanner
                    config={{
                      enabled: festiveEnabled,
                      text: festiveText,
                      type: festiveType,
                      color: festiveColor,
                      updatedAt: '',
                    }}
                    forceShow
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={handleSaveFestiveAnnouncement}
                  className="px-6 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-[#00a892] text-[#071A3E] font-black text-sm sm:text-base transition-colors whitespace-nowrap shadow-xs"
                >
                  Enregistrer et publier pour tout le monde
                </button>
              </div>
            </div>

            {festiveSavedNotice && (
              <p
                className={`text-xs font-bold rounded-xl px-3.5 py-2.5 border ${
                  festiveSavedNotice.startsWith('ÉCHEC')
                    ? 'text-rose-800 bg-rose-50 border-rose-200'
                    : 'text-emerald-800 bg-emerald-50 border-emerald-200'
                }`}
              >
                {festiveSavedNotice.startsWith('ÉCHEC') ? `✕ ${festiveSavedNotice}` : `✓ ${festiveSavedNotice}`}
              </p>
            )}
          </div>

          {/* ================================================================ */}
          {/* BLOC RAPPORT ASSISTANT (ADMIN UNIQUEMENT, DONNÉES ANONYMISÉES)   */}
          {/* ================================================================ */}
          {isAdminVerified && (
            <section
              id="admin-rapport-assistant"
              aria-label="Rapport Assistant"
              className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 sm:p-6 space-y-5 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-xs font-extrabold text-[#1490A8] uppercase tracking-wider">
                    Admin uniquement · Données anonymisées
                  </p>
                  <h3 className="font-display font-extrabold text-xl text-[#071A3E]">
                    Rapport Assistant
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Suivi des échanges sans mot de passe, sans email et sans détail sensible.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void refreshAssistantReport()}
                  disabled={assistantReportLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border-2 border-[#071A3E] bg-slate-50 hover:bg-slate-100 text-[#071A3E] text-xs font-extrabold disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${assistantReportLoading ? 'animate-spin' : ''}`} />
                  <span>{assistantReportLoading ? 'Actualisation...' : 'Actualiser'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-[#071A3E] text-white p-4">
                  <p className="text-[11px] font-bold text-[#00E5C4] uppercase tracking-wide">
                    Questions du jour
                  </p>
                  <p className="font-mono-num text-3xl font-black mt-1">
                    {assistantReport.questionsToday + serverQuestionsToday}
                  </p>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Cumul local : {assistantReport.totalQuestions} question(s)
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                    Problèmes signalés
                  </p>
                  <p className="font-mono-num text-3xl font-black text-amber-700 mt-1">
                    {assistantReport.reportedIssues.length}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Messages anonymisés récents
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                    Sécurité bloquée
                  </p>
                  <p className="font-mono-num text-3xl font-black text-rose-700 mt-1">
                    {assistantReport.blockedSecurityCount}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Aucun texte sensible conservé
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
                  <h4 className="text-xs font-black uppercase tracking-wide text-[#071A3E]">
                    Questions fréquentes
                  </h4>
                  {assistantReport.frequentQuestions.length === 0 && serverTopQuestions.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Aucune question enregistrée pour le moment.
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-xs">
                      {assistantReport.frequentQuestions.map((item) => (
                        <li
                          key={item.category}
                          className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5"
                        >
                          <span className="font-bold text-slate-800 truncate">{item.label}</span>
                          <span className="font-mono-num px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] font-black text-[11px] shrink-0">
                            {item.count}
                          </span>
                        </li>
                      ))}
                      {serverTopQuestions.map((item, idx) => (
                        <li
                          key={`srv-${idx}`}
                          className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5"
                        >
                          <span className="font-medium text-slate-700 truncate">{item.question}</span>
                          <span className="font-mono-num px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-bold text-[11px] shrink-0">
                            {item.count}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4 space-y-2.5">
                  <h4 className="text-xs font-black uppercase tracking-wide text-amber-950">
                    Problèmes signalés
                  </h4>
                  {assistantReport.reportedIssues.length === 0 ? (
                    <p className="text-xs text-amber-900/75">
                      Aucun problème signalé.
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-xs max-h-56 overflow-y-auto pr-1">
                      {assistantReport.reportedIssues.map((entry) => (
                        <li
                          key={entry.id}
                          className="bg-white border border-amber-200 rounded-lg px-2.5 py-2 space-y-0.5"
                        >
                          <p className="font-semibold text-slate-800 break-words">
                            {entry.sanitizedText}
                          </p>
                          <p className="text-[10px] font-mono-num text-slate-500">
                            {formatDateTimeFr(entry.createdAt)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-xl bg-sky-50/70 border border-sky-200 p-4 space-y-2.5">
                  <h4 className="text-xs font-black uppercase tracking-wide text-sky-950">
                    Propositions d&apos;amélioration
                  </h4>
                  {assistantReport.improvementSuggestions.length === 0 ? (
                    <p className="text-xs text-sky-900/75">
                      Aucune proposition enregistrée.
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-xs max-h-56 overflow-y-auto pr-1">
                      {assistantReport.improvementSuggestions.map((entry) => (
                        <li
                          key={entry.id}
                          className="bg-white border border-sky-200 rounded-lg px-2.5 py-2 space-y-0.5"
                        >
                          <p className="font-semibold text-slate-800 break-words">
                            {entry.sanitizedText}
                          </p>
                          <p className="text-[10px] font-mono-num text-slate-500">
                            {formatDateTimeFr(entry.createdAt)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* ================================================================ */}
          {/* BLOC SAUVEGARDE DES DONNÉES (RÈGLE 11, ADMIN UNIQUEMENT)         */}
          {/* ================================================================ */}
          {isAdminVerified && <AdminSafeBackupPanel core={core} />}

          <form
            onSubmit={handleSavePricingAndRates}
            className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 sm:p-6 space-y-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-extrabold text-[#00C2A8] uppercase tracking-wider">
                  {tx(lang, 'Contrôle Administrateur Exclusif', 'Bokonzi ya Admin kaka', 'Admin Exclusive Control')}
                </p>
                <h2 className="font-display font-extrabold text-xl text-[#071A3E]">
                  [ {tr.menus.pricing} ]
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {tx(
                    lang,
                    'Paiement en Francs Congolais uniquement (4 Profils × 3 Catégories A/B/C = 12 tarifs). Toute modification met à jour en direct la bande défilante, la page Abonnement et la vérification de capture.',
                    'Lifuti na Franc Congolais kaka (Ba Profils 4 × Ba Catégories 3 A/B/C = ntalo 12). Mbongwana nyonso ekobongola mbala moko bande défilante mpe page Abonnement.',
                    'Payment in Congolese Francs only (4 Profiles × 3 Categories A/B/C = 12 prices). Changes update the ticker banner, subscription page, and screenshot verifier live.'
                  )}
                </p>
              </div>
              <span className="px-3 py-1.5 rounded-xl bg-[#FFC107] text-[#071A3E] text-xs font-extrabold">
                {tx(lang, 'CDF UNIQUEMENT', 'CDF KAKA', 'CDF ONLY')}
              </span>
            </div>

            {/* MATRICE 12 PRIX EN CDF : 4 PROFILS x 3 CATÉGORIES */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              {(
                [
                  { role: 'EXPERT' as AccountCategory, fr: 'Expert', ln: 'Expert', en: 'Expert' },
                  { role: 'VENDEUR' as AccountCategory, fr: 'Vendeur', ln: 'Motekisi', en: 'Seller' },
                  { role: 'FOURNISSEUR' as AccountCategory, fr: 'Fournisseur', ln: 'Fournisseur', en: 'Supplier' },
                  { role: 'ENTREPRISE' as AccountCategory, fr: 'Entreprise', ln: 'Entreprise', en: 'Company' },
                ] as const
              ).map((prof) => (
                <div key={prof.role} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-extrabold text-sm text-[#071A3E]">
                      {tx(lang, prof.fr, prof.ln, prof.en)}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] font-mono-num text-[10px] font-bold">
                      {prof.role}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {CATEGORY_CODES.map((code) => {
                      const meta = SUBSCRIPTION_CATEGORIES[code];
                      return (
                        <div key={code} className="space-y-1">
                          <label className="block font-extrabold text-[11px] text-slate-700">
                            {meta.shortLabel} ({meta.durationDays}j)
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={500}
                              required
                              value={categoryPricingState[prof.role]?.[code] ?? ''}
                              onChange={(e) => {
                                const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                                setCategoryPricingState((prev) => ({
                                  ...prev,
                                  [prof.role]: {
                                    ...prev[prof.role],
                                    [code]: val,
                                  },
                                }));
                                if (code === 'C') {
                                  if (prof.role === 'EXPERT') setPriceExpertInput(String(val));
                                  if (prof.role === 'VENDEUR') setPriceVendeurInput(String(val));
                                  if (prof.role === 'FOURNISSEUR') setPriceFournisseurInput(String(val));
                                  if (prof.role === 'ENTREPRISE') setPriceEntrepriseInput(String(val));
                                }
                              }}
                              className="w-full rounded-xl border border-slate-300 bg-white pl-3 pr-10 py-2 text-sm font-mono-num font-bold"
                            />
                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-extrabold text-slate-500">
                              CDF
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                <label className="block font-extrabold text-[#071A3E]">
                  {tx(lang, 'Taux du jour : 1 Dollar ($) = (CDF)', 'Taux ya lelo : 1 Dollar ($) = (CDF)', 'Daily Rate: $1 = (CDF)')}
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={usdRateInput}
                  onChange={(e) => setUsdRateInput(e.target.value)}
                  className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2.5 text-sm font-mono-num font-bold"
                />
              </div>
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                <label className="block font-extrabold text-[#071A3E]">
                  {tx(lang, 'Taux du jour : 1 Euro (€) = (CDF)', 'Taux ya lelo : 1 Euro (€) = (CDF)', 'Daily Rate: €1 = (CDF)')}
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={eurRateInput}
                  onChange={(e) => setEurRateInput(e.target.value)}
                  className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2.5 text-sm font-mono-num font-bold"
                />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3 text-xs">
              <div className="space-y-1">
                <label className="block font-extrabold text-amber-950">
                  {tx(lang, 'Titre du message global', 'Moto ya sango ya mokili mobimba', 'Global message title')}
                </label>
                <input
                  type="text"
                  value={globalMsgTitleInput}
                  onChange={(e) => setGlobalMsgTitleInput(e.target.value)}
                  className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 font-bold text-slate-900"
                  placeholder="Période gratuite jusqu'en Janvier"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-extrabold text-amber-950">
                  {tx(lang, 'Sous-texte du message', 'Mwa sango ya pembeni', 'Message subtitle')}
                </label>
                <input
                  type="text"
                  value={globalMsgSubtitleInput}
                  onChange={(e) => setGlobalMsgSubtitleInput(e.target.value)}
                  className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 font-bold text-slate-900"
                  placeholder="Inscription gratuite - Abonnement payant à partir de Janvier"
                />
              </div>
              <label className="flex items-center gap-3 pt-1 font-extrabold text-amber-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={globalMsgEnabledInput}
                  onChange={(e) => setGlobalMsgEnabledInput(e.target.checked)}
                  className="w-4 h-4 accent-[#071A3E]"
                />
                <span>
                  {tx(
                    lang,
                    'Afficher ce message chez tout le monde',
                    'Lakisa sango oyo epai ya moto nyonso',
                    'Show this message to everyone'
                  )}
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                {tx(
                  lang,
                  'Les taux $ et € servent uniquement à informer les utilisateurs. Tous les abonnements sont payés exclusivement en CDF.',
                  'Taux ya $ mpe € ezali kaka mpo na boyebi. Abonnement nyonso efutamaka kaka na CDF.',
                  'USD and EUR rates are informational only. All subscriptions are paid strictly in CDF.'
                )}
              </p>
              <button
                type="submit"
                disabled={savingPricingRates}
                className="px-6 py-3 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-extrabold hover:bg-[#0A2A5E] disabled:opacity-60"
              >
                {savingPricingRates
                  ? tx(lang, 'Enregistrement...', 'Ezali kobomba...', 'Saving...')
                  : tx(lang, 'ENREGISTRER PRIX + TAUX', 'BOMBA PRIX + TAUX', 'SAVE PRICES + RATES')}
              </button>
            </div>
          </form>

          {/* [ MES NUMÉROS DE PAIEMENT ] — GESTION EN DIRECT */}
          <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 sm:p-6 space-y-4 shadow-sm text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display font-extrabold text-lg text-[#071A3E]">
                  [ {tx(lang, 'MES NUMÉROS DE PAIEMENT', 'BA NIMERO NA NGAI YA LIFUTI', 'MY PAYMENT NUMBERS')} ]
                </h3>
                <p className="text-slate-600 mt-0.5">
                  {tx(
                    lang,
                    'Modifiez, activez, désactivez ou ajoutez un opérateur (Vodacom M-Pesa, Orange Money, Airtel Money). Mise à jour instantanée sur la bande défilante et le formulaire Abonnement.',
                    'Bongola, fungola, kanga to bakisa opérateur (M-Pesa, Orange Money, Airtel Money). Mbongwana ekobima mbala moko.',
                    'Edit, enable, disable, or add a Mobile Money operator. Syncs live to the ticker banner and subscription page.'
                  )}
                </p>
              </div>
              <button
                type="button"
                disabled={savingPaymentNumbers}
                onClick={() => void handleSavePaymentNumbers()}
                className="px-5 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold hover:bg-[#00b098] disabled:opacity-60"
              >
                {savingPaymentNumbers
                  ? tx(lang, 'Enregistrement...', 'Ezali kobomba...', 'Saving...')
                  : tx(lang, 'ENREGISTRER MES NUMÉROS', 'BOMBA BA NIMERO', 'SAVE PAYMENT NUMBERS')}
              </button>
            </div>

            <div className="space-y-3">
              {paymentNumbersList.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={`rounded-2xl border p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center ${
                    entry.enabled ? 'bg-emerald-50/50 border-emerald-200' : 'bg-slate-50 border-slate-200 opacity-80'
                  }`}
                >
                  <div className="sm:col-span-3 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <PaymentLogo operator={entry.operator} size="sm" />
                      <span className="inline-block px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] text-[10px] font-extrabold">
                        {entry.operator}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={entry.label}
                      onChange={(e) =>
                        setPaymentNumbersList((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
                    />
                  </div>
                  <div className="sm:col-span-4 space-y-1">
                    <label className="block font-bold text-slate-600 text-[11px]">
                      {tx(lang, 'Numéro officiel', 'Nimero ya solo', 'Official Number')}
                    </label>
                    <input
                      type="text"
                      value={entry.phone}
                      onChange={(e) =>
                        setPaymentNumbersList((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, phone: e.target.value } : item))
                        )
                      }
                      placeholder="+243 ..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-num font-bold"
                    />
                  </div>
                  <div className="sm:col-span-3 space-y-1">
                    <label className="block font-bold text-slate-600 text-[11px]">
                      {tx(lang, 'Nom accepté', 'Kombo ya compte', 'Accepted Account Name')}
                    </label>
                    <input
                      type="text"
                      value={entry.acceptedName}
                      onChange={(e) =>
                        setPaymentNumbersList((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, acceptedName: e.target.value } : item))
                        )
                      }
                      placeholder="Nom titulaire"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                    <label className="inline-flex items-center gap-1.5 font-extrabold text-[#071A3E] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={entry.enabled}
                        onChange={(e) =>
                          setPaymentNumbersList((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, enabled: e.target.checked } : item))
                          )
                        }
                        className="w-4 h-4 accent-[#00C2A8]"
                      />
                      <span>{entry.enabled ? tx(lang, 'Actif', 'Etamboli', 'Active') : tx(lang, 'Off', 'Ekangi', 'Off')}</span>
                    </label>
                    {paymentNumbersList.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPaymentNumbersList((prev) => prev.filter((item) => item.id !== entry.id))
                        }
                        className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100"
                        title={tx(lang, 'Supprimer', 'Longola', 'Delete')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-3">
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Nouvel opérateur', 'Opérateur ya sika', 'New Operator')}
                </label>
                <select
                  value={newOpName}
                  onChange={(e) => setNewOpName(e.target.value as PaymentNumberEntry['operator'])}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                >
                  <option value="M-Pesa">Vodacom M-Pesa</option>
                  <option value="Orange Money">Orange Money</option>
                  <option value="Airtel Money">Airtel Money</option>
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Numéro (+243...)', 'Nimero (+243...)', 'Phone (+243...)')}
                </label>
                <input
                  type="text"
                  value={newOpPhone}
                  onChange={(e) => setNewOpPhone(e.target.value)}
                  placeholder="+243 99 ..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-num"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Nom du titulaire', 'Kombo ya moto', 'Account Holder Name')}
                </label>
                <input
                  type="text"
                  value={newOpAccountName}
                  onChange={(e) => setNewOpAccountName(e.target.value)}
                  placeholder="Ex: NAYOPRO"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  disabled={savingPaymentNumbers}
                  onClick={() => void handleAddPaymentNumber()}
                  className="w-full py-2 px-3 rounded-xl bg-[#071A3E] text-[#FFC107] font-extrabold hover:bg-[#0A2A5E]"
                >
                  + {tx(lang, 'Ajouter', 'Bakisa', 'Add')}
                </button>
              </div>
            </div>
          </div>

          {/* TARIFS PANNEAU PUBLICITAIRE PAR ZONE (CDF UNIQUEMENT — PARAMÈTRES FIREBASE) */}
          <form
            onSubmit={handleSaveAdZonePricing}
            className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 space-y-4 text-xs shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                  <Megaphone className="w-5 h-5 text-[#00C2A8]" />
                  Tarifs Panneau Publicitaire par Zone (CDF uniquement)
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Synchronisé en direct dans Firebase (<code className="font-mono-num">parametres/pub_pricing</code>) — l&apos;Admin seul fixe les prix.
                </p>
              </div>
              <button
                type="submit"
                disabled={savingAdZonePricing || isLocked('admin-save-pub-zone-pricing')}
                className="px-4 py-2.5 rounded-xl bg-[#071A3E] text-[#FFC107] font-black hover:bg-[#0A2A5E] disabled:opacity-60"
              >
                {savingAdZonePricing ? 'Enregistrement...' : 'Enregistrer Tarifs Pub (CDF)'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <label className="block font-black text-[#071A3E] mb-1">
                  [ ] PAR PROVINCE (CDF)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={adZonePricing.priceProvinceCdf}
                  onChange={(e) =>
                    setAdZonePricing((prev) => ({
                      ...prev,
                      priceProvinceCdf: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-num font-black text-sm text-[#071A3E]"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Ex : Kinshasa, Haut-Katanga, Nord-Kivu...
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <label className="block font-black text-[#071A3E] mb-1">
                  [ ] PAR PAYS (CDF)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={adZonePricing.pricePaysCdf}
                  onChange={(e) =>
                    setAdZonePricing((prev) => ({
                      ...prev,
                      pricePaysCdf: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-num font-black text-sm text-[#071A3E]"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Ex : RDC, Congo-Brazzaville, Cameroun...
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <label className="block font-black text-[#071A3E] mb-1">
                  [ ] INTERNATIONAL (CDF)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={adZonePricing.priceInternationalCdf}
                  onChange={(e) =>
                    setAdZonePricing((prev) => ({
                      ...prev,
                      priceInternationalCdf: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-num font-black text-sm text-[#071A3E]"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Tout le monde voit partout dans le monde.
                </p>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================ */}
      {/* MENU 3 : ABONNEMENTS (CAPTURES 1-CLIC + 5 ONGLETS COULEUR) */}
      {/* ================================================================ */}
      {menu === 'subscriptions' && (() => {
        const mergedMap = new Map<string, SubscriptionPayment>();
        for (const p of data.payments || []) mergedMap.set(p.id, p);
        for (const p of firestoreAbonnements) mergedMap.set(p.id, p);
        const allPayments = Array.from(mergedMap.values()).sort((a, b) => {
          if (a.status === 'En attente' && b.status !== 'En attente') return -1;
          if (a.status !== 'En attente' && b.status === 'En attente') return 1;
          return Date.parse(b.createdAt) - Date.parse(a.createdAt);
        });
        const pendingCount = allPayments.filter((p) => p.status === 'En attente').length;

        return (
          <div className="space-y-4">
            {/* BARRE OUTILS POINT 10 [ VÉRIFIER UNE RÉFÉRENCE ] + POINT 14 [ CRÉER UN COMPTE POUR LUI ] */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <form
                onSubmit={handleVerifyReference}
                className="lg:col-span-2 bg-white rounded-2xl border-2 border-[#071A3E] p-4 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display font-extrabold text-sm text-[#071A3E] flex items-center gap-2">
                    <Search className="w-4 h-4 text-[#00C2A8]" />
                    [ {tx(lang, 'VÉRIFIER UNE RÉFÉRENCE', 'TALA REFERANSI', 'VERIFY A REFERENCE')} ]
                  </h3>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {tx(lang, 'Anti-doublon · Vérification instantanée Firebase', 'Anti-doublon Firebase', 'Instant Firebase duplicate check')}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={verifyRefInput}
                    onChange={(e) => setVerifyRefInput(e.target.value)}
                    placeholder="Ex: DL156RYIX6L / CI261127.1905.C24032 / CI261201.1003.B28614"
                    className="flex-1 min-w-[200px] rounded-xl border border-slate-300 px-3 py-2 font-mono-num uppercase font-bold"
                  />
                  <button
                    type="submit"
                    disabled={verifyingRef}
                    className="px-4 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] font-extrabold hover:bg-[#0A2A5E] disabled:opacity-60"
                  >
                    {verifyingRef
                      ? tx(lang, 'Recherche...', 'Ezali koluka...', 'Checking...')
                      : tx(lang, 'VÉRIFIER', 'TALA', 'CHECK')}
                  </button>
                </div>
                {verifyRefResult && (
                  <div
                    className={`rounded-xl p-3 border font-semibold space-y-1 ${
                      verifyRefResult.blocked
                        ? 'bg-red-50 border-red-300 text-red-900'
                        : verifyRefResult.exists
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    }`}
                  >
                    <p>{verifyRefResult.message}</p>
                    {(verifyRefResult.providerName || verifyRefResult.operator || verifyRefResult.categoryLabel) && (
                      <p className="text-[11px] font-mono-num">
                        {verifyRefResult.providerName ? `${verifyRefResult.providerName} · ` : ''}
                        {verifyRefResult.operator ? `${verifyRefResult.operator} · ` : ''}
                        {verifyRefResult.categoryLabel ? `${verifyRefResult.categoryLabel} · ` : ''}
                        {verifyRefResult.amountCdf ? `${formatSpaced(verifyRefResult.amountCdf)} CDF · ` : ''}
                        {verifyRefResult.validatedAt ? formatDateTimeExactCongo(verifyRefResult.validatedAt, lang).full : ''}
                      </p>
                    )}
                    {verifyRefResult.matchedPaiementRecu && (
                      <p className="text-[11px] font-black text-emerald-700">
                        🟢 SMS reçu confirmé (paiements_recus) : {formatSpaced(verifyRefResult.matchedPaiementRecu.montant ?? verifyRefResult.matchedPaiementRecu.amountCdf ?? 0)} CDF ·{' '}
                        {verifyRefResult.matchedPaiementRecu.operateur || verifyRefResult.matchedPaiementRecu.operator} · Payeur {verifyRefResult.matchedPaiementRecu.numeroPayeur || '-'}
                      </p>
                    )}
                  </div>
                )}
              </form>

              <div className="bg-gradient-to-br from-[#071A3E] to-[#0A2A5E] text-white rounded-2xl p-4 flex flex-col justify-between gap-3 text-xs">
                <div>
                  <p className="text-[11px] font-extrabold text-[#FFC107] uppercase">
                    {tx(lang, 'Assistance Membre', 'Lisalisi ya Mosangani', 'Member Assistance')}
                  </p>
                  <h3 className="font-display font-extrabold text-base mt-0.5">
                    [ {tx(lang, 'CRÉER UN COMPTE POUR LUI', 'SALELA YE COMPTE', 'CREATE ACCOUNT FOR MEMBER')} ]
                  </h3>
                  <p className="text-slate-200 mt-1 leading-relaxed">
                    {tx(
                      lang,
                      'Un client vous paie directement ou par téléphone ? Créez son profil et activez son abonnement immédiatement.',
                      'Client afuti yo mbala moko ? Salela ye profil mpe fungola abonnement na ye sikoyo.',
                      'Create a member profile and activate their CDF subscription immediately.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const defaultPrice = getCategoryPriceForProfile(
                      data.subscriptionConfig,
                      createMemAccountCat,
                      createMemCatCode
                    );
                    setCreateMemAmountCdf(String(defaultPrice));
                    setShowCreateMemberModal(true);
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#00C2A8] hover:bg-[#00b098] text-[#071A3E] font-extrabold inline-flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>[ {tx(lang, 'CRÉER UN COMPTE POUR LUI', 'SALELA YE COMPTE', 'CREATE ACCOUNT')} ]</span>
                </button>
              </div>
            </div>

            {/* FILE DE VALIDATION 1 CLIC DES CAPTURES MOBILE MONEY */}
            <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-extrabold text-base text-[#071A3E]">
                    {tx(lang, 'Captures de Paiement CDF — Validation 1 Clic', 'Bafɔtɔ ya Lifuti CDF — Kondima na Clic 1', 'CDF Payment Screenshots — 1-Click Validation')}
                  </h2>
                  <p className="text-xs text-slate-600">
                    {tx(
                      lang,
                      'Vérifiez la capture (zoomable) et cliquez sur [ VALIDER ] ou [ REFUSER ].',
                      'Tala fɔtɔ mpe finá [ VALIDER ] to [ REFUSER ].',
                      'Inspect the zoomable screenshot and click [ VALIDER ] or [ REFUSER ].'
                    )}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-xl bg-amber-100 text-amber-950 font-mono-num text-xs font-extrabold">
                  {pendingCount} {tx(lang, 'en attente', 'ezali kozela', 'pending')}
                </span>
              </div>

              {allPayments.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  {tx(lang, 'Aucune capture envoyée pour le moment.', 'Fɔtɔ moko etindami nanu te.', 'No screenshots submitted yet.')}
                </p>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {allPayments.slice(0, 30).map((pay) => {
                    const expectedAmt = pay.expectedAmountCdf ?? pay.amountCdf;
                    const paidAmt = pay.paidAmountCdf ?? pay.amountCdf;
                    const busy = paymentDecisionBusyId === pay.id;
                    const catLabel = pay.categoryLabel || `Catégorie ${pay.categoryCode || 'C'}`;
                    return (
                      <div
                        key={pay.id}
                        className={`rounded-2xl border p-3.5 text-xs space-y-2.5 ${
                          pay.status === 'En attente'
                            ? 'bg-amber-50/70 border-amber-300'
                            : pay.status === 'Validé'
                              ? 'bg-emerald-50/60 border-emerald-200'
                              : 'bg-red-50/60 border-red-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <p className="font-display font-extrabold text-sm text-[#071A3E]">
                              {pay.providerName}{' '}
                              <span className="text-[11px] font-bold text-slate-500">({pay.accountCategory})</span>
                            </p>
                            <p className="text-[11px] font-bold text-[#008f7a]">
                              {catLabel} · {pay.operator} · {formatDateTimeExactCongo(pay.createdAt, lang).full}
                            </p>
                            <p className="text-slate-700 font-mono-num">
                              {tx(lang, 'Montant attendu :', 'Motango esengeli :', 'Expected:')} <strong>{formatSpaced(expectedAmt)} CDF</strong> ·{' '}
                              {tx(lang, 'Sur capture :', 'Na fɔtɔ :', 'On screenshot:')} <strong>{formatSpaced(paidAmt)} CDF</strong>
                            </p>
                            <p className="text-slate-700 font-mono-num">
                              {tx(lang, 'Référence :', 'Referansi :', 'Ref:')} <strong>{pay.referenceTransaction || pay.transactionRef}</strong> ·{' '}
                              {tx(lang, 'Tél. paiement :', 'Tél. paiement :', 'Payment phone:')} <strong>{pay.telephonePaiement || pay.payerPhone || '-'}</strong>
                            </p>
                            {pay.telephoneInscription && (
                              <p className="text-[11px] text-slate-600 font-mono-num">
                                Tél. inscription : <strong>{pay.telephoneInscription}</strong>
                                {pay.telephonePaiement && pay.telephoneInscription !== pay.telephonePaiement && (
                                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                                    Autre numéro
                                  </span>
                                )}
                              </p>
                            )}
                            {/* Badge Tri automatique Section 19 + CGU Section 18 */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-black border ${
                                  pay.triageColor === 'VERT'
                                    ? 'bg-emerald-100 border-emerald-400 text-emerald-900'
                                    : pay.triageColor === 'ROUGE'
                                      ? 'bg-red-100 border-red-400 text-red-800'
                                      : 'bg-amber-100 border-amber-400 text-amber-900'
                                }`}
                              >
                                {pay.triageLabel ||
                                  (pay.triageColor === 'VERT'
                                    ? '🟢 VERT (95% sûr)'
                                    : pay.triageColor === 'ROUGE'
                                      ? '🔴 ROUGE (Faux)'
                                      : '🟡 ORANGE (À vérifier)')}
                              </span>
                              {pay.conditionsAccepted && (
                                <span className="px-2 py-0.5 rounded-lg bg-[#00C2A8]/15 text-[#071A3E] text-[10px] font-bold">
                                  ✓ CGU acceptées
                                </span>
                              )}
                            </div>
                            {pay.ocrSummary && (
                              <p className="text-[10px] text-slate-600 font-medium">{pay.ocrSummary}</p>
                            )}
                          </div>
                          <span
                            className={`px-2 py-1 rounded-lg font-extrabold text-[10px] shrink-0 ${
                              pay.status === 'Validé'
                                ? 'bg-emerald-600 text-white'
                                : pay.status === 'Rejeté'
                                  ? 'bg-red-600 text-white'
                                  : 'bg-[#00C2A8] text-[#071A3E]'
                            }`}
                          >
                            {pay.status === 'En attente'
                              ? `Statut : ${pay.verificationStatus || 'CORRECT'}`
                              : pay.status}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {pay.proofDataUrl ? (
                            <button
                              type="button"
                              onClick={() => {
                                setCapturePreviewPayment(pay);
                                setCaptureZoomed(false);
                              }}
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-300 font-bold text-[#071A3E] hover:border-[#00C2A8]"
                            >
                              <img
                                src={pay.proofDataUrl}
                                alt={pay.providerName}
                                className="w-8 h-8 rounded object-cover"
                              />
                              <span>{tx(lang, 'Voir Capture', 'Tala Fɔtɔ', 'View Screenshot')}</span>
                            </button>
                          ) : (
                            <span className="text-slate-500">{tx(lang, 'Aucune capture', 'Fɔtɔ te', 'No screenshot')}</span>
                          )}

                          {pay.status === 'En attente' && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handlePaymentCaptureDecision(pay, 'VALIDER')}
                                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold disabled:opacity-60"
                              >
                                VALIDER
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handlePaymentCaptureDecision(pay, 'REFUSER')}
                                className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold disabled:opacity-60"
                              >
                                REFUSER
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 5 ONGLETS COULEUR PAR STATUT */}
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'ACTIFS', cls: 'bg-emerald-600 text-white', idle: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
                  { id: 'EN_ATTENTE', cls: 'bg-amber-500 text-[#071A3E]', idle: 'bg-amber-50 text-amber-900 border-amber-200' },
                  { id: 'EXPIRING_3D', cls: 'bg-orange-500 text-white', idle: 'bg-orange-50 text-orange-900 border-orange-200' },
                  { id: 'EXPIRED', cls: 'bg-slate-700 text-white', idle: 'bg-slate-100 text-slate-700 border-slate-200' },
                  { id: 'BLOCKED', cls: 'bg-red-600 text-white', idle: 'bg-red-50 text-red-800 border-red-200' },
                ] as const
              ).map((t) => {
                const active = subTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`px-3.5 py-2.5 rounded-xl text-xs font-extrabold border whitespace-nowrap flex items-center gap-2 ${
                      active ? `${t.cls} border-transparent` : t.idle
                    }`}
                  >
                    <span>{tr.subTabs[t.id]}</span>
                    <span className="px-1.5 py-0.5 rounded bg-black/15 font-mono-num text-[10px]">
                      {subscriptionBuckets[t.id].length}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {subscriptionBuckets[subTab].length === 0 ? (
                <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                  {tx(lang, 'Aucun abonnement dans cet onglet.', 'Abonnement moko te awa.', 'No subscriptions in this tab.', 'Hakuna usajili hapa.')}
                </div>
              ) : (
                subscriptionBuckets[subTab]
                  .filter((m) =>
                    matchesSearch([m.user.name, m.user.phone, m.user.matricule, m.metier, m.province, m.commune])
                  )
                  .map((m) => {
                    const endIso = m.provider?.subscriptionEndAt;
                    const countdown = computeRemainingCountdown(endIso, lang);
                    const needsReminder = subTab === 'EXPIRING_3D' || subTab === 'EXPIRED' || (endIso && countdown.days <= 2);
                    const reminderMsg =
                      subTab === 'EXPIRED' || countdown.expired
                        ? `Bonjour ${m.user.name}, votre abonnement NAYOPRO est expiré. Renouvelez votre abonnement en CDF dès maintenant pour rester visible.`
                        : `Bonjour ${m.user.name}, votre abonnement NAYOPRO expire bientôt (reste ${countdown.text}). Pensez à renouveler en CDF sur NAYOPRO.`;
                    return (
                      <div key={m.user.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] font-mono-num font-bold">
                                {m.user.matricule || m.user.jobMatricule || '-'}
                              </span>
                              <strong className="text-sm text-[#071A3E]">{m.user.name}</strong>
                            </div>
                            <p className="text-slate-600 mt-0.5">
                              {m.categoryLabel} · {m.metier} · {m.province} ({m.commune})
                            </p>
                            <p className="font-mono-num text-slate-500 mt-0.5">{m.user.phone}</p>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-slate-100 font-extrabold text-[#071A3E]">
                            {m.provider?.subscriptionStatus || m.user.jobStatus || m.statusLabel}
                          </span>
                        </div>

                        <div className="rounded-xl bg-slate-50 p-2.5 font-mono-num text-[11px] text-slate-700 space-y-1">
                          <div className="flex flex-wrap justify-between gap-2">
                            <span>{tx(lang, 'Début :', 'Ebandeli :', 'Start:')} {formatDateTimeExactCongo(m.provider?.subscriptionStartAt, lang).full}</span>
                            <span>{tx(lang, 'Fin :', 'Suka :', 'End:')} {formatDateTimeExactCongo(endIso, lang).full}</span>
                          </div>
                          {endIso && (
                            <p className={`font-extrabold ${countdown.expired ? 'text-red-700' : countdown.days <= 2 ? 'text-orange-700' : 'text-emerald-700'}`}>
                              {tx(lang, 'Temps restant :', 'Ntango etikali :', 'Time left:')} {countdown.text}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActivationTargetUser(m.user);
                              setActivationDuration('1_MONTH');
                              setActivationStartDate(new Date().toISOString().slice(0, 10));
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                          >
                            {tx(lang, 'ACTIVER / PROLONGER', 'FUNGOLA / BAKISA', 'ACTIVATE / EXTEND', 'WASHA / ONGEZA')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentModalUser(m.user);
                              setPayAmountInput(String(data.subscriptionConfig.monthlyPriceCdf || 25000));
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#FFC107] text-[#071A3E] font-extrabold"
                          >
                            {tx(lang, 'VALIDER PAIEMENT', 'NDIMA LIFUTI', 'APPROVE PAYMENT', 'THIBITISHA MALIPO')}
                          </button>
                          {needsReminder && m.user.phone && (
                            <a
                              href={buildWhatsAppLink(reminderMsg, m.user.phone)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold inline-flex items-center gap-1"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>{tx(lang, 'Rappel WhatsApp', 'Kobundisa WhatsApp', 'WhatsApp Reminder')}</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleFounderPlanAction(m.user.id, '1_MONTH', 'DESACTIVER')}
                            className="px-3 py-1.5 rounded-xl bg-slate-200 text-slate-800 font-bold"
                          >
                            {tx(lang, 'DÉSACTIVER', 'KANGA', 'DEACTIVATE', 'ZIMA')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPermBlockTargetUser(m.user)}
                            className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-bold"
                          >
                            {tx(lang, 'BLOQUER DÉFINITIVEMENT', 'KANGA LIBELA', 'PERMANENTLY BLOCK', 'ZUIA KABISA')}
                          </button>
                          <button
                            type="button"
                            onClick={() => void openMemberDossier(m.user.id)}
                            className="px-3 py-1.5 rounded-xl bg-[#071A3E] text-white font-bold"
                          >
                            {tx(lang, 'FICHE COMPLÈTE', 'DOSSIER MOBIMBA', 'FULL FILE', 'JALADA KAMILI')}
                          </button>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>

            {/* BANNIÈRE VÉRIFICATION FIREBASE (Sections 0 & 17) */}
            {firebaseReadinessBanner && (
              <div className="bg-emerald-50 border-2 border-emerald-500 rounded-2xl p-4 text-xs space-y-1.5">
                <p className="font-display font-black text-sm text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  {firebaseReadinessBanner.message}
                </p>
                <p className="font-mono-num text-[11px] text-emerald-800">
                  {firebaseReadinessBanner.details.join(' · ')}
                </p>
              </div>
            )}

            {/* SECTION 21 : [ VÉRIFIER UNE RÉCLAMATION ] — COMPARATEUR CÔTE À CÔTE */}
            <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                    <ShieldAlert className="w-5 h-5 text-[#00C2A8]" />
                    [ VÉRIFIER UNE RÉCLAMATION ]
                  </h3>
                  <p className="text-xs text-slate-600">
                    Compare en 1 page les captures soumises (abonnements) avec les SMS officiels reçus (paiements_recus) et tentatives bloquées.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCheckFirebaseReadiness()}
                  disabled={checkingFirebaseReady}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                >
                  {checkingFirebaseReady ? 'Vérification...' : 'Vérifier État Firebase'}
                </button>
              </div>

              <form onSubmit={handleSearchReclamation} className="flex flex-wrap gap-2 text-xs">
                <input
                  type="text"
                  value={reclamationQuery}
                  onChange={(e) => setReclamationQuery(e.target.value)}
                  placeholder="Numéro de téléphone (+243...) ou Référence SMS (DL156..., CI26...)"
                  className="flex-1 min-w-[240px] rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono-num font-bold"
                />
                <button
                  type="submit"
                  disabled={reclamationBusy}
                  className="px-5 py-2.5 rounded-xl bg-[#071A3E] text-[#FFC107] font-black hover:bg-[#0A2A5E] disabled:opacity-60"
                >
                  {reclamationBusy ? 'Recherche...' : 'RECHERCHER'}
                </button>
              </form>

              {reclamationResult && (
                <div className="space-y-4 pt-2">
                  {/* Bannière Verdict Automatique */}
                  <div
                    className={`rounded-2xl border-2 p-4 text-xs flex flex-wrap items-center justify-between gap-3 ${
                      reclamationResult.suggestedVerdict === 'VRAI' || reclamationResult.suggestedVerdict === 'VERTE'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                        : reclamationResult.suggestedVerdict === 'ORANGE'
                          ? 'bg-amber-50 border-amber-500 text-amber-950'
                          : 'bg-red-50 border-red-500 text-red-950'
                    }`}
                  >
                    <div>
                      <p className="font-display font-black text-sm">
                        {reclamationResult.verdictLabel ||
                          (reclamationResult.suggestedVerdict === 'VRAI' || reclamationResult.suggestedVerdict === 'VERTE'
                            ? "🟢 C'EST VRAI - PAIEMENT CONFIRMÉ"
                            : reclamationResult.suggestedVerdict === 'ORANGE'
                              ? '🟠 PREUVE SOUMISE - EN ATTENTE DE VALIDATION'
                              : "🔴 C'EST FAUX - AUCUNE PREUVE")}
                      </p>
                      <p className="text-[11px] mt-0.5">
                        Recherche : <strong>{reclamationResult.query}</strong> · {reclamationResult.leftAbonnements.length} abonnement(s) soumis ·{' '}
                        {reclamationResult.rightPaiementsRecus.length} preuve(s) dans paiements_recus · {reclamationResult.blockedAttempts.length} tentative(s) bloquée(s)
                      </p>
                    </div>
                  </div>

                  {/* Comparaison Côte à Côte en 1 page */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                    {/* COLONNE GAUCHE : abonnements + capture */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                      <h4 className="font-display font-black text-sm text-[#071A3E]">
                        COLONNE GAUCHE · Soumissions Client (abonnements)
                      </h4>
                      {reclamationResult.leftAbonnements.length === 0 ? (
                        <p className="text-slate-500">Aucune capture d&apos;abonnement trouvée pour cette recherche.</p>
                      ) : (
                        reclamationResult.leftAbonnements.map((abo) => {
                          const reasons = reclamationResult.matchReasonsById?.[abo.id] || [];
                          return (
                            <div key={abo.id} className="bg-white rounded-xl border border-slate-200 p-3 space-y-1.5">
                              <p className="font-black text-[#071A3E]">
                                {abo.nomExpert || abo.providerName} · {abo.operateur || abo.operator} · {formatSpaced(abo.montant ?? abo.paidAmountCdf ?? abo.amountCdf)} CDF
                              </p>
                              <p className="font-mono-num text-[11px]">
                                Réf : <strong>{abo.referenceTransaction || abo.transactionRef}</strong> · Statut :{' '}
                                <strong>{abo.statut || abo.status}</strong>
                              </p>
                              <p className="font-mono-num text-[11px] text-slate-700">
                                Tél. paiement : <strong>{abo.telephonePaiement || abo.payerPhone || '-'}</strong>
                                {abo.telephoneInscription ? ` · Tél. inscription : ${abo.telephoneInscription}` : ''}
                              </p>
                              {reasons.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {reasons.map((r) => (
                                    <span key={r} className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-900 text-[10px] font-bold">
                                      ✓ {r}
                                    </span>
                                  ))}
                                </div>
                              )}
                              <p className="text-[11px] text-slate-600">{abo.triageLabel || abo.ocrSummary || ''}</p>
                              {(abo.captureUrl || abo.proofDataUrl) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCapturePreviewPayment(abo);
                                    setCaptureZoomed(false);
                                  }}
                                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold text-[11px]"
                                >
                                  <ZoomIn className="w-3.5 h-3.5 text-[#00C2A8]" />
                                  Voir / Zoomer Capture
                                </button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* COLONNE DROITE : paiements_recus (SMS Android + validation manuelle admin) + tentatives bloquées */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                      <h4 className="font-display font-black text-sm text-[#071A3E]">
                        COLONNE DROITE · Paiements Confirmés (paiements_recus)
                      </h4>
                      {reclamationResult.rightPaiementsRecus.length === 0 ? (
                        <p className="text-red-700 font-bold">
                          Aucune preuve confirmée trouvée dans paiements_recus pour ce numéro ou cette référence.
                        </p>
                      ) : (
                        reclamationResult.rightPaiementsRecus.map((sms) => {
                          const reasons = reclamationResult.matchReasonsById?.[sms.id] || [];
                          return (
                            <div key={sms.id} className="bg-emerald-50 rounded-xl border border-emerald-300 p-3 space-y-1">
                              <p className="font-black text-emerald-950">
                                🟢 {formatSpaced(sms.montant ?? sms.amountCdf ?? 0)} CDF · {sms.operateur || sms.operator} · Réf : {sms.referenceTransaction || sms.reference || sms.transactionRef || '-'}
                              </p>
                              <p className="font-mono-num text-[11px] text-emerald-900">
                                Tél. paiement : <strong>{sms.telephonePaiement || sms.numeroPayeur || sms.senderPhone || '-'}</strong> · Source : <strong>{sms.source}</strong>
                              </p>
                              {sms.dateValidation && (
                                <p className="text-[10px] text-emerald-800 font-mono-num">
                                  Validé le : {formatDateTimeExactCongo(sms.dateValidation, lang).full}
                                </p>
                              )}
                              {reasons.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {reasons.map((r) => (
                                    <span key={r} className="px-1.5 py-0.5 rounded bg-emerald-200 text-emerald-950 text-[10px] font-bold">
                                      ✓ {r}
                                    </span>
                                  ))}
                                </div>
                              )}
                              {(sms.rawMessage || sms.rawSmsText) && (
                                <p className="text-[10px] text-emerald-800">{sms.rawMessage || sms.rawSmsText}</p>
                              )}
                            </div>
                          );
                        })
                      )}
                      {reclamationResult.blockedAttempts.length > 0 && (
                        <div className="pt-2 space-y-1.5">
                          <p className="font-black text-red-700 text-[11px]">Tentatives bloquées associées :</p>
                          {reclamationResult.blockedAttempts.map((blk) => (
                            <div key={blk.id} className="bg-red-50 border border-red-200 rounded-xl p-2.5 text-[11px] text-red-900">
                              <strong>{blk.reasonCode}</strong> · Réf {blk.transactionRef} · {blk.detail}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Notes & Boutons d'action Admin */}
                  <div className="space-y-3 text-xs">
                    <input
                      type="text"
                      value={reclamationNotes}
                      onChange={(e) => setReclamationNotes(e.target.value)}
                      placeholder="Note de décision Admin (enregistrée dans reclamations)..."
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={reclamationBusy}
                        onClick={() => void handleResolveReclamation('VRAI', true)}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black disabled:opacity-60"
                      >
                        [ APPROUVER - ACTIVER LE COMPTE ]
                      </button>
                      <button
                        type="button"
                        disabled={reclamationBusy}
                        onClick={() => void handleResolveReclamation('FAUX', false)}
                        className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black disabled:opacity-60"
                      >
                        [ GARDER BLOQUÉ ]
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const targetAbo = reclamationResult.leftAbonnements[0];
                          const targetSms = reclamationResult.exactSmsMatch || reclamationResult.rightPaiementsRecus[0];
                          const msg =
                            reclamationResult.suggestedVerdict === 'VRAI' && targetSms
                              ? `NAYOPRO — Confirmation : Paiement ${formatSpaced(targetSms.montant ?? targetSms.amountCdf ?? 0)} CDF (Réf ${targetSms.reference || targetSms.transactionRef}) bien reçu. Compte en cours d'activation.`
                              : `NAYOPRO — Preuve officielle : Aucun SMS Mobile Money reçu sur les comptes NAYOPRO pour ${reclamationResult.query}${targetAbo?.transactionRef ? ` (Réf ${targetAbo.transactionRef})` : ''}. Captures soumises : ${reclamationResult.leftAbonnements.length}, SMS reçus : ${reclamationResult.rightPaiementsRecus.length}.`;
                          setReclamationProofPreview(msg);
                        }}
                        className="px-4 py-2.5 rounded-xl bg-[#071A3E] text-[#FFC107] font-black"
                      >
                        [ MONTRER LA PREUVE AU CLIENT ]
                      </button>
                    </div>

                    {reclamationProofPreview && (
                      <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-2.5">
                        <p className="font-bold text-[#00C2A8]">Preuve formatée prête à envoyer au client :</p>
                        <pre className="whitespace-pre-wrap text-[11px] font-mono-num text-slate-100">{reclamationProofPreview}</pre>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (navigator.clipboard) {
                                void navigator.clipboard.writeText(reclamationProofPreview);
                                notifySuccess('Preuve copiée dans le presse-papiers.');
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold"
                          >
                            Copier le texte
                          </button>
                          {(reclamationResult.matchedUser?.phone || reclamationResult.leftAbonnements[0]?.payerPhone) && (
                            <a
                              href={buildWhatsAppLink(
                                reclamationProofPreview,
                                reclamationResult.matchedUser?.phone || reclamationResult.leftAbonnements[0]?.payerPhone || ''
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-black inline-flex items-center gap-1.5"
                            >
                              <MessageCircle className="w-4 h-4" />
                              Envoyer sur WhatsApp
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Historique récent des réclamations */}
              {(() => {
                const recMap = new Map<string, ReclamationRecord>();
                for (const r of data.reclamations || []) recMap.set(r.id, r);
                for (const r of firestoreReclamations) recMap.set(r.id, r);
                const recList = Array.from(recMap.values()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
                if (recList.length === 0) return null;
                return (
                  <div className="pt-3 border-t border-slate-200 space-y-2 text-xs">
                    <p className="font-extrabold text-[#071A3E]">Historique des réclamations ({recList.length})</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {recList.slice(0, 6).map((rec) => (
                        <div key={rec.id} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-[#071A3E] truncate">
                              {rec.providerName || rec.searchQuery} {rec.transactionRef ? `· ${rec.transactionRef}` : ''}
                            </p>
                            <p className="text-[10px] text-slate-500 truncate">{rec.notes}</p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded font-black text-[10px] shrink-0 ${
                              rec.verdict === 'VRAI' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                            }`}
                          >
                            {rec.verdict}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* SECTION 20 : BASE paiements_recus (PRÊT POUR FUTURE APP LECTEUR SMS ANDROID) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-black text-sm text-[#071A3E]">
                    Base SMS Reçus (paiements_recus) · Prêt pour App Lecteur SMS Android
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Webhook : <code className="font-mono-num bg-slate-100 px-1.5 py-0.5 rounded">POST /api/webhooks/sms-payment</code> — Ne bloque jamais les transferts personnels sans abonnement.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSavePaiementRecu} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                <input
                  type="number"
                  min={100}
                  value={smsMontantInput}
                  onChange={(e) => setSmsMontantInput(e.target.value)}
                  placeholder="Montant CDF (ex: 10000)"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="text"
                  value={smsRefInput}
                  onChange={(e) => setSmsRefInput(e.target.value)}
                  placeholder="Référence SMS"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num uppercase"
                />
                <input
                  type="text"
                  value={smsPayeurInput}
                  onChange={(e) => setSmsPayeurInput(e.target.value)}
                  placeholder="Numéro payeur"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <select
                  value={smsOpInput}
                  onChange={(e) => setSmsOpInput(e.target.value as PaymentOperator)}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="M-Pesa">M-Pesa</option>
                  <option value="Orange Money">Orange Money</option>
                  <option value="Airtel Money">Airtel Money</option>
                </select>
                <button
                  type="submit"
                  disabled={smsSaving}
                  className="px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-black hover:bg-[#00b098] disabled:opacity-60"
                >
                  {smsSaving ? 'Enregistrement...' : 'Enregistrer SMS'}
                </button>
                <input
                  type="text"
                  value={smsRawInput}
                  onChange={(e) => setSmsRawInput(e.target.value)}
                  placeholder="Ou collez le SMS brut complet Mobile Money (extraction auto montant / réf / payeur)..."
                  className="sm:col-span-2 lg:col-span-5 rounded-xl border border-slate-300 px-3 py-2"
                />
              </form>

              {(() => {
                const smsMap = new Map<string, PaiementRecu>();
                for (const s of data.paiementsRecus || []) smsMap.set(s.id, s);
                for (const s of firestorePaiementsRecus) smsMap.set(s.id, s);
                const allSms = Array.from(smsMap.values()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
                if (allSms.length === 0) {
                  return <p className="text-slate-500">Aucun SMS enregistré dans paiements_recus pour le moment.</p>;
                }
                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {allSms.slice(0, 12).map((sms) => (
                      <div key={sms.id} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-black text-[#071A3E] font-mono-num">
                            {formatSpaced(sms.montant ?? sms.amountCdf ?? 0)} CDF · {sms.operateur || sms.operator} · Réf {sms.referenceTransaction || sms.reference || sms.transactionRef || '-'}
                          </p>
                          <p className="text-[10px] text-slate-600 font-mono-num">
                            Payeur : {sms.telephonePaiement || sms.numeroPayeur || sms.senderPhone || '-'} · Source : <strong>{sms.source}</strong>
                            {sms.dateValidation ? ` · ${formatDateTimeExactCongo(sms.dateValidation, lang).full}` : sms.date ? ` · ${sms.date} ${sms.heure || ''}` : ''}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded font-black text-[10px] shrink-0 ${
                            sms.source === 'validation_manuelle_admin'
                              ? 'bg-sky-100 text-sky-900'
                              : sms.matchedAbonnementId || sms.abonnementId
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {sms.source === 'validation_manuelle_admin'
                            ? 'Admin validé'
                            : sms.matchedAbonnementId || sms.abonnementId
                              ? '🟢 Croisé'
                              : 'Libre'}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        );
      })()}
    </>
  );
};
