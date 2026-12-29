import { useMemo, useRef, useState } from 'react';
import { validateStrictPhone } from '../../../shared/phoneValidation.ts';
import { isExpertVerifiedStrict } from '../../data/kinshasaData.ts';
import {
  api,
  type AdminMemberDossierResponse,
  type GhostAuditClassification,
  type GhostAuditResponse,
  type GhostGo3Response,
  type GhostRepairResponse,
} from '../../lib/api.ts';
import { formatSpaced } from '../../lib/currency.tsx';
import {
  CATEGORY_CODES,
  formatDateTimeExactCongo,
  getCategoryPriceForProfile,
} from '../../lib/currencyMath.ts';
import { ADMIN_FOUNDER_EMAIL, isFirebaseAdminSignedIn } from '../../lib/firebase.ts';
import {
  COLLECTIONS,
  createAbonnementOnline,
  deleteUserCompletelyOnline,
  formatHeureCongo,
  publishProviderAndSubscriberOnline,
  repairFirestoreDuplicateMatriculesOnline,
  savePaiementRecuOnline,
  syncTestAccountInFirestoreOnline,
  updateAbonnementDecisionOnline,
  uploadBillboardMediaToStorage,
} from '../../lib/firestoreSync.ts';
import { tx } from '../../lib/i18n.tsx';
import {
  MAX_VIDEO_DURATION_SECONDS,
  compressPhotoForBillboard,
  validatePhotoFile,
  validateVideoFile,
} from '../../lib/mediaUpload.ts';
import type {
  AccountCategory,
  ExpertProfile,
  FounderDurationKey,
  PaymentOperator,
  SubscriptionCategoryCode,
  SubscriptionPayment,
  UserAccount,
} from '../../types.ts';
import {
  type AdminCoreContext,
  type EditingMemberState,
  type MemberDateFilter,
  type MemberTab,
  type SubscriptionTab,
  type TestAccountInfoState,
  computeUserMeta,
  getFounderDurations,
  probeVideoDuration,
} from './AdminShared.ts';

export function useAdminMembers(core: AdminCoreContext) {
  const {
    lang,
    data,
    setData,
    searchNeedle,
    matchesSearch,
    setActionNotice,
    setActionError,
    notifySuccess,
    notifyError,
    loadOverview,
    onDataChanged,
    runLocked,
    dossierModal,
    setDossierModal,
    purgeDeletedUserLocally,
  } = core;

  // Menu 2 : Membres, Filtres Date, Drafts Incomplets, Activation 10 durées & Paiements
  const [memberTab, setMemberTab] = useState<MemberTab>('TOUS');
  const [memberDateFilter, setMemberDateFilter] = useState<MemberDateFilter>('ALL');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'ALL' | 'ACTIF' | 'EN ATTENTE' | 'BLOQUÉ' | 'SIGNALÉ'>('ALL');
  const [memberProvinceFilter, setMemberProvinceFilter] = useState<string>('ALL');
  const [showIncompleteDrafts, setShowIncompleteDrafts] = useState(true);
  const [revealedSecretIds, setRevealedSecretIds] = useState<Record<string, boolean>>({});
  const [resetCodeTarget, setResetCodeTarget] = useState<UserAccount | null>(null);
  const [resetCodeInput, setResetCodeInput] = useState('');
  const [testAccountQuery, setTestAccountQuery] = useState('NAYO-CL-9121UX7');
  const [testAccountBusy, setTestAccountBusy] = useState(false);
  const [testAccountError, setTestAccountError] = useState<string | null>(null);
  const [testAccountInfo, setTestAccountInfo] = useState<TestAccountInfoState | null>(null);
  const [testAccountCodeRevealed, setTestAccountCodeRevealed] = useState(false);
  const [testAccountResetInput, setTestAccountResetInput] = useState('');
  const [testAccountResetNotice, setTestAccountResetNotice] = useState<string | null>(null);
  const recentlyResetCodesRef = useRef<Record<string, string>>({});
  const [dossierLoading, setDossierLoading] = useState(false);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<UserAccount | null>(null);
  const [deletingUserBusy, setDeletingUserBusy] = useState(false);
  const [bossCreateOpen, setBossCreateOpen] = useState(false);
  const [bossCreateBusy, setBossCreateBusy] = useState(false);
  const [bossCreateResult, setBossCreateResult] = useState<{
    matricule: string;
    codeSecret: string;
    tableNumber?: string;
    message: string;
  } | null>(null);
  const [bossForm, setBossForm] = useState({
    name: '',
    phone: '',
    email: '',
    roleChoice: 'VENDEUR' as 'CLIENT' | 'VENDEUR',
    shopName: '',
    commune: 'Gombe',
    province: 'Kinshasa',
    voterIdRef: '',
    secretCode: '',
    photoUrl: '',
    assignTable: true,
    formulaId: '10H' as '2H' | '6H' | '10H' | '24H',
    tableNumber: '',
  });

  // Modals Fondateur : Activation 10 durées, Validation Paiement, Blocage Définitif
  const [activationTargetUser, setActivationTargetUser] = useState<UserAccount | null>(null);
  const [activationDuration, setActivationDuration] = useState<FounderDurationKey>('1_MONTH');
  const [activationStartDate, setActivationStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [activationBusy, setActivationBusy] = useState(false);

  const [paymentModalUser, setPaymentModalUser] = useState<UserAccount | null>(null);
  const [payOpInput, setPayOpInput] = useState<PaymentOperator>('M-Pesa');
  const [payAmountInput, setPayAmountInput] = useState('25000');
  const [payCurrencyInput, setPayCurrencyInput] = useState<'CDF' | 'USD' | 'EUR'>('CDF');
  const [payRefInput, setPayRefInput] = useState('');
  const [payPayerPhoneInput, setPayPayerPhoneInput] = useState('');
  const [payDateInput, setPayDateInput] = useState(() => new Date().toISOString().slice(0, 10));
  const [payProofName, setPayProofName] = useState('');
  const [payProofDataUrl, setPayProofDataUrl] = useState('');
  const [payBusy, setPayBusy] = useState(false);

  const [permBlockTargetUser, setPermBlockTargetUser] = useState<UserAccount | null>(null);
  const [permBlockReason, setPermBlockReason] = useState('Arnaque / Non-respect des Conditions NAYOPRO');

  // Menu 3 : Abonnements 5 onglets
  const [subTab, setSubTab] = useState<SubscriptionTab>('ACTIFS');
  const [capturePreviewPayment, setCapturePreviewPayment] = useState<SubscriptionPayment | null>(null);
  const [captureZoomed, setCaptureZoomed] = useState(false);
  const [paymentDecisionBusyId, setPaymentDecisionBusyId] = useState<string | null>(null);

  // Assistance Membre - Créer un compte pour lui et l'activer immédiatement
  const [showCreateMemberModal, setShowCreateMemberModal] = useState(false);
  const [createMemName, setCreateMemName] = useState('');
  const [createMemPhone, setCreateMemPhone] = useState('');
  const [createMemRole, setCreateMemRole] = useState<'PRESTATAIRE' | 'ENTREPRISE'>('PRESTATAIRE');
  const [createMemAccountCat, setCreateMemAccountCat] = useState<AccountCategory>('EXPERT');
  const [createMemProfession, setCreateMemProfession] = useState('');
  const [createMemProvince, setCreateMemProvince] = useState('Kinshasa');
  const [createMemCommune, setCreateMemCommune] = useState('Gombe');
  const [createMemCatCode, setCreateMemCatCode] = useState<SubscriptionCategoryCode>('C');
  const [createMemOperator, setCreateMemOperator] = useState<PaymentOperator>('M-Pesa');
  const [createMemAmountCdf, setCreateMemAmountCdf] = useState('10000');
  const [createMemTxRef, setCreateMemTxRef] = useState('');
  const [creatingMember, setCreatingMember] = useState(false);

  // Édition complète d'un Membre / Expert / Vendeur / Entreprise
  const [editingMember, setEditingMember] = useState<EditingMemberState | null>(null);
  const [memberUploading, setMemberUploading] = useState(false);
  const [memberUploadProgress, setMemberUploadProgress] = useState<number | null>(null);
  const [memberUploadLabel, setMemberUploadLabel] = useState<string | null>(null);
  const [savingMemberEdit, setSavingMemberEdit] = useState(false);

  // Audit lecture seule des comptes fantômes (Service Account, paginé par 50)
  const [ghostAuditOpen, setGhostAuditOpen] = useState(false);
  const [ghostAuditBusy, setGhostAuditBusy] = useState(false);
  const [ghostAuditError, setGhostAuditError] = useState<string | null>(null);
  const [ghostAuditFilter, setGhostAuditFilter] = useState<'ALL' | GhostAuditClassification>('ALL');
  const [ghostAuditResult, setGhostAuditResult] = useState<GhostAuditResponse | null>(null);

  const handleRunGhostAudit = async (appendNextPage = false) => {
    if (ghostAuditBusy) return;
    setGhostAuditOpen(true);
    setGhostAuditBusy(true);
    setGhostAuditError(null);
    if (!appendNextPage) {
      setGhostAuditFilter('ALL');
    }
    try {
      const res = await api.adminAuditGhosts(
        appendNextPage && ghostAuditResult
          ? {
              pageSize: 50,
              usersPageToken: ghostAuditResult.nextUsersPageToken ?? '',
              utilisateursPageToken: ghostAuditResult.nextUtilisateursPageToken ?? '',
            }
          : { pageSize: 50 }
      );
      if (!appendNextPage || !ghostAuditResult) {
        setGhostAuditResult(res);
      } else {
        const mergedMap = new Map<string, GhostAuditResponse['entries'][number]>();
        for (const e of ghostAuditResult.entries) {
          mergedMap.set(e.userId, e);
        }
        for (const e of res.entries) {
          const prev = mergedMap.get(e.userId);
          if (!prev) {
            mergedMap.set(e.userId, e);
          } else {
            mergedMap.set(e.userId, {
              ...prev,
              ...e,
              inUsers: prev.inUsers || e.inUsers,
              inUtilisateurs: prev.inUtilisateurs || e.inUtilisateurs,
              phExists: e.phExists ?? prev.phExists,
              mtExists: e.mtExists ?? prev.mtExists,
            });
          }
        }
        const mergedEntries = Array.from(mergedMap.values());
        setGhostAuditResult({
          ...res,
          reads: {
            usersDocsRead: ghostAuditResult.reads.usersDocsRead + res.reads.usersDocsRead,
            utilisateursDocsRead: ghostAuditResult.reads.utilisateursDocsRead + res.reads.utilisateursDocsRead,
            authLookupGets: ghostAuditResult.reads.authLookupGets + res.reads.authLookupGets,
            totalDocsRead: ghostAuditResult.reads.totalDocsRead + res.reads.totalDocsRead,
          },
          summary: {
            total: mergedEntries.length,
            durableOk: mergedEntries.filter((e) => e.classification === 'DURABLE OK').length,
            fantomes: mergedEntries.filter((e) => e.classification === 'FANTÔME').length,
            orphelins: mergedEntries.filter((e) => e.classification === 'ORPHELIN').length,
            doublons: mergedEntries.filter((e) => e.classification === 'DOUBLON').length,
          },
          entries: mergedEntries,
        });
      }
    } catch (err) {
      setGhostAuditError(err instanceof Error ? err.message : 'Erreur audit fantômes (lecture seule).');
    } finally {
      setGhostAuditBusy(false);
    }
  };

  // Réparation ciblée GO 1 + GO 2 (aperçu dry-run obligatoire avant bouton Exécuter)
  const [ghostRepairOpen, setGhostRepairOpen] = useState(false);
  const [ghostRepairBusy, setGhostRepairBusy] = useState(false);
  const [ghostRepairError, setGhostRepairError] = useState<string | null>(null);
  const [ghostRepairReport, setGhostRepairReport] = useState<GhostRepairResponse | null>(null);

  const handleRunGhostRepairPreview = async () => {
    if (ghostRepairBusy) return;
    setGhostRepairOpen(true);
    setGhostRepairBusy(true);
    setGhostRepairError(null);
    try {
      const res = await api.adminRepairGhosts({ dryRun: true });
      setGhostRepairReport(res);
    } catch (err) {
      setGhostRepairError(err instanceof Error ? err.message : 'Erreur aperçu réparation GO 1 + GO 2.');
    } finally {
      setGhostRepairBusy(false);
    }
  };

  const handleExecuteGhostRepair = async () => {
    if (ghostRepairBusy) return;
    if (!ghostRepairReport || ghostRepairReport.mode !== 'dry-run' || ghostRepairReport.summary.plannedWrites === 0) {
      return;
    }
    setGhostRepairBusy(true);
    setGhostRepairError(null);
    try {
      const res = await api.adminRepairGhosts({ dryRun: false });
      setGhostRepairReport(res);
      if (res.ok) {
        notifySuccess(
          `Réparation GO 1 + GO 2 exécutée : ${res.summary.appliedWrites} écriture(s), snapshot ${res.snapshotId || '—'}.`
        );
      } else {
        setGhostRepairError(res.error || 'Échec réparation Firestore.');
      }
    } catch (err) {
      setGhostRepairError(err instanceof Error ? err.message : 'Erreur exécution réparation GO 1 + GO 2.');
    } finally {
      setGhostRepairBusy(false);
    }
  };

  // GO 3 — Nettoyage & fusion Mulumba (dry-run préalable puis exécution avec confirmation Boss explicite)
  const [ghostGo3Open, setGhostGo3Open] = useState(false);
  const [ghostGo3Busy, setGhostGo3Busy] = useState(false);
  const [ghostGo3Error, setGhostGo3Error] = useState<string | null>(null);
  const [ghostGo3Report, setGhostGo3Report] = useState<GhostGo3Response | null>(null);
  const [ghostGo3ConfirmModalOpen, setGhostGo3ConfirmModalOpen] = useState(false);

  const handleRunGhostGo3DryRun = async () => {
    if (ghostGo3Busy) return;
    setGhostGo3Open(true);
    setGhostRepairOpen(true);
    setGhostGo3Busy(true);
    setGhostGo3Error(null);
    try {
      const res = await api.adminRepairGhostsGo3({ dryRun: true });
      setGhostGo3Report(res);
    } catch (err) {
      setGhostGo3Error(err instanceof Error ? err.message : 'Erreur aperçu GO 3 (dry-run).');
    } finally {
      setGhostGo3Busy(false);
    }
  };

  const handleExecuteGhostGo3 = async () => {
    if (ghostGo3Busy) return;
    if (!ghostGo3Report || ghostGo3Report.mode !== 'dry-run') return;
    setGhostGo3Busy(true);
    setGhostGo3Error(null);
    try {
      const res = await api.adminRepairGhostsGo3({
        dryRun: false,
        confirmGo3Execution: true,
      });
      setGhostGo3Report(res);
      setGhostGo3ConfirmModalOpen(false);
      if (res.ok) {
        notifySuccess(
          `Nettoyage GO 3 exécuté : ${res.summary.appliedWrites} opération(s), snapshot ${res.snapshotId || '—'}.`
        );
      } else {
        setGhostGo3Error(res.error || 'Échec exécution GO 3 Firestore.');
      }
    } catch (err) {
      setGhostGo3Error(err instanceof Error ? err.message : 'Erreur exécution GO 3.');
    } finally {
      setGhostGo3Busy(false);
    }
  };

  const openMemberDossier = async (userId: string) => {
    setDossierLoading(true);
    try {
      const res = await api.adminGetMemberDossier(userId);
      setDossierModal(res);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Impossible de charger la fiche complète.', 'Ekoki te kotanga dossier mobimba.', 'Unable to load full dossier.', 'Imeshindwa kupakia faili kamili.'));
    } finally {
      setDossierLoading(false);
    }
  };

  const handleFounderPlanAction = async (
    userId: string,
    duration: FounderDurationKey | '1_WEEK',
    action: 'ACTIVER' | 'PROLONGER' | 'RACCOURCIR' | 'DESACTIVER' = 'ACTIVER',
    startDate?: string
  ) => {
    setActionNotice(null);
    setActionError(null);
    setActivationBusy(true);
    try {
      const res = await api.adminActivateMemberPlan(userId, duration, action, startDate);
      if (res.provider) {
        await publishProviderAndSubscriberOnline(res.provider, { requireGoogleAuth: false }).catch(() => {});
      }
      const lbl = getFounderDurations(lang).find((d) => d.key === duration)?.label || tx(lang, '1 mois', 'Sanza 1', '1 month', 'Mwezi 1');
      notifySuccess(
        action === 'DESACTIVER'
          ? tx(lang, `Compte ${res.user.name} désactivé · Publié sur Firebase pour tout le monde - ${formatHeureCongo()}`, `Compte ${res.user.name} ekangami · Ebimi na Firebase - ${formatHeureCongo()}`, `Account ${res.user.name} deactivated · Published on Firebase - ${formatHeureCongo()}`, `Akaunti ${res.user.name} imezimwa - ${formatHeureCongo()}`)
          : tx(lang, `${action} — ${res.user.name} (${lbl}) · Publié sur Firebase pour tout le monde - ${formatHeureCongo()}`, `${action} — ${res.user.name} (${lbl}) · Ebimi na Firebase - ${formatHeureCongo()}`, `${action} — ${res.user.name} (${lbl}) · Published on Firebase - ${formatHeureCongo()}`, `${action} — ${res.user.name} (${lbl}) - ${formatHeureCongo()}`)
      );
      setActivationTargetUser(null);
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur Firebase / action abonnement.', 'Libunga na Firebase / abonnement.', 'Firebase / subscription error.', 'Hitilafu ya Firebase / usajili.'));
    } finally {
      setActivationBusy(false);
    }
  };

  const handleValidatePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalUser) return;
    setPayBusy(true);
    setActionNotice(null);
    try {
      const effectivePayerPhone = payPayerPhoneInput.trim() || paymentModalUser.phone || undefined;
      const res = await api.adminValidatePayment(paymentModalUser.id, {
        operator: payOpInput,
        amountCdf: Math.max(1000, Number(payAmountInput) || 25000),
        currency: payCurrencyInput,
        transactionRef: payRefInput.trim() || undefined,
        payerPhone: effectivePayerPhone,
        telephonePaiement: effectivePayerPhone,
        proofImageName: payProofName || undefined,
        proofDataUrl: payProofDataUrl || undefined,
        paidAt: payDateInput ? new Date(payDateInput).toISOString() : undefined,
      });
      if (res?.paiementRecu) {
        await savePaiementRecuOnline(res.paiementRecu).catch(() => {});
      }
      const nowIso = new Date().toISOString();
      const updatedIds = Array.isArray(res?.updatedAbonnementIds) ? res.updatedAbonnementIds : [];
      for (const aboId of updatedIds) {
        await updateAbonnementDecisionOnline(aboId, {
          status: 'Validé',
          statut: 'valide',
          verificationStatus: 'CORRECT',
          validatedAt: nowIso,
          matchedPaiementRecuId: res?.paiementRecu?.id,
        }).catch(() => {});
      }
      setActionNotice(tx(lang, `Paiement validé, trace paiements_recus enregistrée et reçu émis pour ${paymentModalUser.name}.`, `Futi endimami mpe reçu ebimi mpo na ${paymentModalUser.name}.`, `Payment validated and receipt issued for ${paymentModalUser.name}.`, `Malipo yamethibitishwa kwa ${paymentModalUser.name}.`));
      setPaymentModalUser(null);
      setPayRefInput('');
      setPayPayerPhoneInput('');
      setPayProofName('');
      setPayProofDataUrl('');
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur validation paiement.', 'Libunga na kondima futi.', 'Payment validation error.', 'Hitilafu ya kuthibitisha malipo.'));
    } finally {
      setPayBusy(false);
    }
  };

  const handlePermanentBlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permBlockTargetUser) return;
    setActionNotice(null);
    try {
      const res = await api.adminPermanentBlockUser(permBlockTargetUser.id, permBlockReason.trim());
      setActionNotice(
        tx(lang, `Blocage DÉFINITIF effectué : ${res.user.name} (${res.user.phone}) ajouté à la liste noire.`, `Kokanga ya LIBELA esalemi : ${res.user.name} (${res.user.phone}) abakisami na liste noire.`, `PERMANENT block applied: ${res.user.name} (${res.user.phone}) blacklisted.`, `Kuzuia KWA KUDUMU: ${res.user.name} (${res.user.phone}).`)
      );
      setPermBlockTargetUser(null);
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur blocage définitif.', 'Libunga na kokanga ya libela.', 'Permanent block error.', 'Hitilafu ya kuzuia kabisa.'));
    }
  };

  const applyResetCodeLocally = (targetId: string, updatedUser: UserAccount, newCode: string, exactMatricule?: string) => {
    const cleanCode = newCode.trim();
    recentlyResetCodesRef.current[targetId] = cleanCode;
    recentlyResetCodesRef.current[updatedUser.id] = cleanCode;
    setData((prev) => {
      if (!prev) return prev;
      let found = false;
      const nextUsers = prev.users.map((u) => {
        if (u.id === updatedUser.id || u.id === targetId) {
          found = true;
          return {
            ...u,
            ...updatedUser,
            adminVisibleCode: cleanCode,
            suspended: false,
          };
        }
        return u;
      });
      if (!found) {
        nextUsers.unshift({
          ...updatedUser,
          adminVisibleCode: cleanCode,
          suspended: false,
        });
      }
      return { ...prev, users: nextUsers };
    });
    setRevealedSecretIds((prev) => ({
      ...prev,
      [targetId]: true,
      [updatedUser.id]: true,
    }));
    setDossierModal((prev) =>
      prev && (prev.user.id === updatedUser.id || prev.user.id === targetId)
        ? { ...prev, user: { ...prev.user, adminVisibleCode: cleanCode, suspended: false } }
        : prev
    );
    const normMat = (exactMatricule || updatedUser.matricule || '').replace(/\s+/g, '').toUpperCase();
    setTestAccountInfo((prev) => {
      if (
        prev &&
        prev.userId !== updatedUser.id &&
        prev.userId !== targetId &&
        (!normMat || prev.exactMatricule !== normMat)
      ) {
        return prev;
      }
      if (!prev && !normMat) return prev;
      return {
        userId: updatedUser.id,
        name: updatedUser.name,
        exactMatricule: normMat || prev?.exactMatricule || '',
        email: updatedUser.email,
        phone: updatedUser.phone,
        status: 'ACTIF & DÉBLOQUÉ (0 essai échoué)',
        suspended: false,
        secretCode: cleanCode,
        failureCount: 0,
        locked: false,
        attemptsRemaining: 3,
        source: 'firestore+serveur',
      };
    });
    setTestAccountCodeRevealed(true);
  };

  const handleResetSecretCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetCodeTarget) return;
    const rawInput = resetCodeInput.trim();
    if (rawInput.length > 0 && !/^\d{4}$/.test(rawInput)) {
      setActionError(tx(lang, 'Le Code Secret doit contenir exactement 4 chiffres (ou laissez vide pour génération automatique).', 'Code Secret esengeli ezala kaka na ba chiffres 4.', 'Secret Code must be exactly 4 digits.', 'Msimbo wa Siri lazima uwe tarakimu 4.'));
      return;
    }
    const targetCode = rawInput || String(1000 + Math.floor(Math.random() * 9000));
    setTestAccountBusy(true);
    setTestAccountError(null);
    setActionError(null);
    try {
      const res = await api.adminResetMemberCode(resetCodeTarget.id, targetCode);
      const fsSync = await syncTestAccountInFirestoreOnline({
        userId: res.user.id,
        matricule: res.exactMatricule || res.user.matricule,
        email: res.user.email,
        phone: res.user.phone,
        newCode: res.newCode,
        unblock: true,
        allowInteractiveAuth: true,
      });
      applyResetCodeLocally(resetCodeTarget.id, res.user, res.newCode, res.exactMatricule);
      const confirmMsg = `Nouveau code créé : ${res.newCode} - Code enregistré`;
      setTestAccountResetNotice(
        fsSync.synced
          ? `${confirmMsg} (Firestore & Serveur)`
          : `${confirmMsg} (Serveur OK — Firestore en attente : ${fsSync.error || 'Connectez Google Admin'})`
      );
      if (fsSync.synced) {
        notifySuccess(confirmMsg);
      } else {
        setActionNotice(confirmMsg);
        setActionError(fsSync.error || `Connectez Google Admin (${ADMIN_FOUNDER_EMAIL}) pour enregistrer dans Firestore.`);
      }
      setResetCodeTarget(null);
      setResetCodeInput('');
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur réinitialisation code.', 'Libunga na kobongola code.', 'Error resetting code.', 'Hitilafu ya kubadilisha msimbo.'));
    } finally {
      setTestAccountBusy(false);
    }
  };

  const handleUnblockTestAccount = async () => {
    const cleanQuery = testAccountQuery.trim();
    if (!cleanQuery) {
      setTestAccountError(tx(lang, 'Entrez un identifiant ou matricule (ex: NAYO-CL-9121UX7).', 'Kotisa matricule.', 'Enter an ID (e.g. NAYO-CL-9121UX7).', 'Ingiza nambari ya utambulisho.'));
      return;
    }
    setTestAccountBusy(true);
    setTestAccountError(null);
    setActionNotice(null);
    try {
      const res = await api.adminUnblockTestAccount(cleanQuery);
      await syncTestAccountInFirestoreOnline({
        userId: res.user.id,
        matricule: res.exactMatricule,
        email: res.user.email,
        phone: res.user.phone,
        unblock: true,
        allowInteractiveAuth: true,
      });
      const inspected = await api.adminInspectTestAccountSecret(res.exactMatricule || cleanQuery).catch(() => null);
      const effectiveCode = inspected?.secretCode || recentlyResetCodesRef.current[res.user.id] || res.user.adminVisibleCode || '';
      setTestAccountInfo(
        inspected
          ? {
              userId: inspected.userId,
              name: inspected.name,
              exactMatricule: inspected.exactMatricule,
              email: inspected.email,
              phone: inspected.phone,
              status: 'DÉBLOQUÉ (0 essai échoué)',
              suspended: false,
              secretCode: effectiveCode,
              failureCount: 0,
              locked: false,
              attemptsRemaining: res.attemptsRemaining || 3,
              source: inspected.source,
            }
          : {
              userId: res.user.id,
              name: res.user.name,
              exactMatricule: res.exactMatricule,
              email: res.user.email,
              phone: res.user.phone,
              status: 'DÉBLOQUÉ (0 essai échoué)',
              suspended: false,
              secretCode: effectiveCode,
              failureCount: 0,
              locked: false,
              attemptsRemaining: res.attemptsRemaining || 3,
              source: res.source,
            }
      );
      setTestAccountQuery(res.exactMatricule || cleanQuery.replace(/\s+/g, '').toUpperCase());
      notifySuccess(
        tx(
          lang,
          `Compte test ${res.exactMatricule} débloqué · Compteur d'essais remis à 0 (${res.attemptsRemaining} essais disponibles).`,
          `Compte test ${res.exactMatricule} efungwami · Ba essais ezongi 0.`,
          `Test account ${res.exactMatricule} unblocked · Attempts reset to 0.`,
          `Akaunti ya majaribio ${res.exactMatricule} imefunguliwa.`
        )
      );
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : tx(lang, 'Erreur lors du déblocage du compte test.', 'Libunga na kofungola compte test.', 'Failed to unblock test account.', 'Hitilafu kufungua akaunti.');
      setTestAccountError(msg);
      notifyError(err, msg);
    } finally {
      setTestAccountBusy(false);
    }
  };

  const handleInspectTestAccountSecret = async () => {
    const cleanQuery = testAccountQuery.trim();
    if (!cleanQuery) {
      setTestAccountError(tx(lang, 'Entrez un identifiant ou matricule (ex: NAYO-CL-9121UX7).', 'Kotisa matricule.', 'Enter an ID (e.g. NAYO-CL-9121UX7).', 'Ingiza nambari ya utambulisho.'));
      return;
    }
    setTestAccountBusy(true);
    setTestAccountError(null);
    try {
      const res = await api.adminInspectTestAccountSecret(cleanQuery);
      const effectiveCode = res.secretCode || recentlyResetCodesRef.current[res.userId] || '';
      if (effectiveCode) {
        recentlyResetCodesRef.current[res.userId] = effectiveCode;
      }
      setTestAccountInfo({
        userId: res.userId,
        name: res.name,
        exactMatricule: res.exactMatricule,
        email: res.email,
        phone: res.phone,
        status: res.status,
        suspended: res.suspended,
        secretCode: effectiveCode,
        failureCount: res.failureCount,
        locked: res.locked,
        attemptsRemaining: res.attemptsRemaining,
        source: res.source,
      });
      setTestAccountCodeRevealed(true);
      setTestAccountQuery(res.exactMatricule || cleanQuery.replace(/\s+/g, '').toUpperCase());
      if (effectiveCode) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                users: prev.users.map((u) =>
                  u.id === res.userId ? { ...u, adminVisibleCode: effectiveCode } : u
                ),
              }
            : prev
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : tx(lang, 'Compte introuvable.', 'Compte emonani te.', 'Account not found.', 'Akaunti haikupatikana.');
      setTestAccountError(msg);
      notifyError(err, msg);
    } finally {
      setTestAccountBusy(false);
    }
  };

  const handleResetTestAccountCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = testAccountInfo?.userId || testAccountQuery.trim();
    const rawCode = testAccountResetInput.trim();
    if (!targetId) return;
    if (rawCode.length > 0 && !/^\d{4}$/.test(rawCode)) {
      setTestAccountError(tx(lang, 'Le nouveau Code Secret doit contenir exactement 4 chiffres (ou laissez vide pour génération automatique).', 'Code Secret esengeli ezala na ba chiffres 4.', 'Secret code must be exactly 4 digits.', 'Msimbo wa Siri lazima uwe tarakimu 4.'));
      return;
    }
    const targetCode = rawCode || String(1000 + Math.floor(Math.random() * 9000));
    setTestAccountBusy(true);
    setTestAccountError(null);
    setTestAccountResetNotice(null);
    try {
      const res = await api.adminResetMemberCode(targetId, targetCode);
      const fsSync = await syncTestAccountInFirestoreOnline({
        userId: res.user.id,
        matricule: res.exactMatricule || testAccountQuery.trim(),
        email: res.user.email,
        phone: res.user.phone,
        newCode: res.newCode,
        unblock: true,
        allowInteractiveAuth: true,
      });
      applyResetCodeLocally(targetId, res.user, res.newCode, res.exactMatricule);
      setTestAccountResetInput('');
      const confirmMsg = `Nouveau code créé : ${res.newCode} - Code enregistré`;
      if (fsSync.synced) {
        setTestAccountResetNotice(`${confirmMsg} (Firestore users/${fsSync.docId || res.user.id} confirmé)`);
        notifySuccess(`${confirmMsg} · ${res.exactMatricule || res.user.name}`);
      } else {
        setTestAccountResetNotice(`${confirmMsg} (Serveur OK)`);
        setTestAccountError(fsSync.error || `Connectez Google Admin (${ADMIN_FOUNDER_EMAIL}) pour enregistrer dans Firestore.`);
      }
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : tx(lang, 'Erreur lors de la réinitialisation du Code Secret.', 'Libunga na kobongola Code Secret.', 'Failed to reset Secret Code.', 'Hitilafu kubadilisha msimbo.');
      setTestAccountError(msg);
      notifyError(err, msg);
    } finally {
      setTestAccountBusy(false);
    }
  };

  const handleBossPromoteTestToSeller = async () => {
    const cleanQuery = testAccountQuery.trim() || 'NAYO-CL-9121UX7';
    setTestAccountBusy(true);
    setTestAccountError(null);
    setTestAccountResetNotice(null);
    try {
      await api.adminResetMemberCode(cleanQuery, '1234').catch(() => null);
      const assigned = await api.adminAssignCielOuvertTable({
        identifier: cleanQuery,
        formulaId: '10H',
        tableNumber: cleanQuery === 'NAYO-CL-9121UX7' ? 'TBL-9121' : undefined,
        targetRole: 'VENDEUR',
      });
      const fsSync = await syncTestAccountInFirestoreOnline({
        userId: assigned.user.id,
        matricule: assigned.user.matricule || cleanQuery,
        email: assigned.user.email,
        phone: assigned.user.phone,
        newCode: '1234',
        unblock: true,
        role: 'VENDEUR',
        status: 'ACTIF',
        tableNumber: assigned.table.tableNumber,
        formulaId: assigned.table.formulaId,
        allowInteractiveAuth: true,
      }).catch(() => ({ synced: false }));
      setTestAccountResetNotice(
        `Compte ${assigned.user.matricule || cleanQuery} ACTIF en VENDEUR avec Table ${assigned.table.tableNumber} (${assigned.table.formulaId}) · Code 1234 · 0 FC${
          fsSync.synced ? ' · Firestore synchronisé' : ''
        }`
      );
      notifySuccess(`Table ${assigned.table.tableNumber} attribuée gratuitement à ${assigned.user.name}`);
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur attribution table vendeur.';
      setTestAccountError(msg);
      notifyError(err, msg);
    } finally {
      setTestAccountBusy(false);
    }
  };

  const handleBossCreateMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bossForm.name.trim()) {
      setTestAccountError('Nom complet requis.');
      return;
    }
    if (!bossForm.phone.trim() && !bossForm.email.trim()) {
      setTestAccountError('Téléphone ou Email requis.');
      return;
    }
    setBossCreateBusy(true);
    setTestAccountError(null);
    setBossCreateResult(null);
    try {
      const res = await api.adminCreateMemberFree({
        name: bossForm.name.trim(),
        phone: bossForm.phone.trim() || undefined,
        email: bossForm.email.trim() || undefined,
        targetRole: bossForm.roleChoice,
        profession: bossForm.shopName.trim() || undefined,
        commune: bossForm.commune.trim() || 'Gombe',
        province: bossForm.province.trim() || 'Kinshasa',
        voterCardRef: bossForm.voterIdRef.trim() || undefined,
        secretCode: /^\d{4}$/.test(bossForm.secretCode.trim()) ? bossForm.secretCode.trim() : undefined,
        photoUrl: bossForm.photoUrl.trim() || undefined,
        formulaId: bossForm.roleChoice === 'VENDEUR' && bossForm.assignTable ? bossForm.formulaId : undefined,
        tableNumber: bossForm.roleChoice === 'VENDEUR' && bossForm.assignTable ? (bossForm.tableNumber.trim() || undefined) : undefined,
      });
      const createdMatricule = res.user.matricule || res.user.id;
      setBossCreateResult({
        matricule: createdMatricule,
        codeSecret: res.newCode,
        tableNumber: res.table?.tableNumber,
        message: 'Compte créé GRATUITEMENT (0 FC) par le Fondateur',
      });
      setBossForm({
        name: '',
        phone: '',
        email: '',
        roleChoice: 'VENDEUR',
        shopName: '',
        commune: 'Gombe',
        province: 'Kinshasa',
        voterIdRef: '',
        secretCode: '',
        photoUrl: '',
        assignTable: true,
        formulaId: '10H',
        tableNumber: '',
      });
      notifySuccess(`Compte créé GRATUITEMENT (0 FC) : ${createdMatricule} · Code ${res.newCode}`);
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur création compte Boss.';
      setTestAccountError(msg);
      notifyError(err, msg);
    } finally {
      setBossCreateBusy(false);
    }
  };

  const handleToggleTableSecretReveal = (memberUser: UserAccount) => {
    const willReveal = !revealedSecretIds[memberUser.id];
    setRevealedSecretIds((prev) => ({
      ...prev,
      [memberUser.id]: willReveal,
    }));
    if (willReveal && (!memberUser.adminVisibleCode || !/^\d{4}$/.test(memberUser.adminVisibleCode))) {
      const lookupKey = memberUser.matricule || memberUser.email || memberUser.phone || memberUser.id;
      void api
        .adminInspectTestAccountSecret(lookupKey)
        .then((res) => {
          if (res.secretCode && /^\d{4}$/.test(res.secretCode)) {
            recentlyResetCodesRef.current[memberUser.id] = res.secretCode;
            recentlyResetCodesRef.current[res.userId] = res.secretCode;
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    users: prev.users.map((u) =>
                      u.id === memberUser.id || u.id === res.userId
                        ? { ...u, adminVisibleCode: res.secretCode }
                        : u
                    ),
                  }
                : prev
            );
          }
        })
        .catch(() => {});
    }
  };

  const handleProviderAction = async (id: string, action: 'ACTIVER' | 'PROLONGER' | 'SUSPENDRE' | 'DESACTIVER') => {
    setActionNotice(null);
    setActionError(null);
    try {
      const res = await api.adminProviderAction(id, action);
      await publishProviderAndSubscriberOnline(res.provider, { requireGoogleAuth: false }).catch(() => {});
      notifySuccess(tx(lang, `Profil ${res.provider.name} (${action}) · Publié sur Firebase - ${formatHeureCongo()}`, `Profil ${res.provider.name} (${action}) · Ebimi na Firebase - ${formatHeureCongo()}`, `Profile ${res.provider.name} (${action}) · Published on Firebase - ${formatHeureCongo()}`, `Wasifu ${res.provider.name} (${action}) - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Action profil temporairement indisponible.', 'Mosala ya profil ezali te sikoyo.', 'Profile action temporarily unavailable.', 'Kitendo cha wasifu hakipatikani kwa sasa.'));
    }
  };

  const handleVerifyProviderTier = async (
    providerId: string,
    approve: boolean,
    opts?: { idVerified?: boolean; whatsappVerified?: boolean }
  ) => {
    setActionNotice(null);
    setActionError(null);
    try {
      const res = await api.adminVerifyProviderTier(providerId, approve, opts);
      await publishProviderAndSubscriberOnline(res.provider, { requireGoogleAuth: false }).catch(() => {});
      const strictOk = isExpertVerifiedStrict(res.provider);
      notifySuccess(
        strictOk
          ? tx(lang, `${res.provider.name} validé EXPERT VÉRIFIÉ ✓ · Publié sur Firebase - ${formatHeureCongo()}`, `${res.provider.name} andimami EXPERT YA SOLO ✓ · Ebimi na Firebase - ${formatHeureCongo()}`, `${res.provider.name} approved VERIFIED EXPERT ✓ · Published on Firebase - ${formatHeureCongo()}`, `${res.provider.name} amethibitishwa ✓ - ${formatHeureCongo()}`)
          : tx(lang, `${res.provider.name} mis à jour · Publié sur Firebase - ${formatHeureCongo()}`, `${res.provider.name} ebongisami · Ebimi na Firebase - ${formatHeureCongo()}`, `${res.provider.name} updated · Published on Firebase - ${formatHeureCongo()}`, `${res.provider.name} amesasishwa - ${formatHeureCongo()}`)
      );
      if (dossierModal && dossierModal.provider?.id === providerId) {
        setDossierModal({ ...dossierModal, provider: res.provider });
      }
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Vérification temporairement indisponible.', 'Kondima ezali te sikoyo.', 'Verification temporarily unavailable.', 'Uthibitishaji haupatikani kwa sasa.'));
    }
  };

  const handleBlockUser = async (userId: string, action: 'BLOCK' | 'UNBLOCK', reason?: string) => {
    setActionNotice(null);
    setActionError(null);
    try {
      const res = await api.adminBlockUser(userId, action, reason);
      notifySuccess(
        action === 'BLOCK'
          ? tx(lang, `Compte ${res.user.name} (${res.user.matricule || res.user.role}) BLOQUÉ.`, `Compte ${res.user.name} (${res.user.matricule || res.user.role}) EKANGAMI.`, `Account ${res.user.name} (${res.user.matricule || res.user.role}) BLOCKED.`, `Akaunti ${res.user.name} imefungwa.`)
          : tx(lang, `Compte ${res.user.name} (${res.user.matricule || res.user.role}) DÉBLOQUÉ.`, `Compte ${res.user.name} (${res.user.matricule || res.user.role}) EFUNGWAMI.`, `Account ${res.user.name} (${res.user.matricule || res.user.role}) UNBLOCKED.`, `Akaunti ${res.user.name} imefunguliwa.`)
      );
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur blocage utilisateur.', 'Libunga na kokanga moto.', 'Error blocking user.', 'Hitilafu ya kufunga mtumiaji.'));
    }
  };

  const handleActivateUser = async (userId: string) => {
    setActionNotice(null);
    setActionError(null);
    try {
      const res = await api.adminActivateUser(userId);
      const matchedProv = data?.providers.find((p) => p.userId === userId);
      if (matchedProv) {
        await publishProviderAndSubscriberOnline({ ...matchedProv, subscriptionStatus: 'ACTIF' }, { requireGoogleAuth: false }).catch(() => {});
      }
      notifySuccess(tx(lang, `Compte ${res.user.name} ACTIVÉ · Publié sur Firebase pour tout le monde - ${formatHeureCongo()}`, `Compte ${res.user.name} EFUNGWAMI · Ebimi na Firebase - ${formatHeureCongo()}`, `Account ${res.user.name} ACTIVATED · Published on Firebase - ${formatHeureCongo()}`, `Akaunti ${res.user.name} imewashwa - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur activation utilisateur.', 'Libunga na kofungola compte.', 'Error activating user.', 'Hitilafu ya kuwasha akaunti.'));
    }
  };

  const handleDeleteUser = async (user: UserAccount) => {
    if (deletingUserBusy) return;
    if (user.role === 'ADMIN') {
      notifyError(new Error('Impossible de supprimer le compte Administrateur NAYOpro.'));
      return;
    }
    setActionNotice(null);
    setActionError(null);
    setDeletingUserBusy(true);
    try {
      const matchedProv = data?.providers.find((p) => p.userId === user.id || (user.providerId && p.id === user.providerId));
      const effectiveProviderId = matchedProv?.id || user.providerId;
      const [srvResult, fsResult] = await Promise.all([
        api
          .adminDeleteUser(user.id, {
            phone: user.phone,
            email: user.email,
            providerId: effectiveProviderId,
            name: user.name,
          })
          .catch(() => null),
        deleteUserCompletelyOnline({
          id: user.id,
          phone: user.phone,
          email: user.email,
          providerId: effectiveProviderId,
        }).catch(() => null),
      ]);

      if (!srvResult && !fsResult) {
        throw new Error('Impossible de joindre le serveur ni Firebase pour supprimer ce compte.');
      }

      purgeDeletedUserLocally?.({
        id: user.id,
        phone: user.phone,
        email: user.email,
        providerId: effectiveProviderId,
      });
      setDeleteConfirmUser(null);
      if (dossierModal?.user.id === user.id) setDossierModal(null);

      if (fsResult?.queued) {
        notifySuccess(
          tx(
            lang,
            `Profil ${user.name} supprimé du serveur (${formatHeureCongo()}). Suppression Firebase en file d’attente (connectez Google Admin pour finaliser en ligne).`,
            `Profil ${user.name} elongwami na serveur (${formatHeureCongo()}).`,
            `Profile ${user.name} deleted from server (${formatHeureCongo()}). Firebase cleanup queued.`,
            `Wasifu ${user.name} umefutwa (${formatHeureCongo()}).`
          )
        );
      } else {
        notifySuccess(
          tx(
            lang,
            `Profil ${user.name} supprimé définitivement de Firebase et du serveur - ${formatHeureCongo()}`,
            `Profil ${user.name} elongwami na Firebase mpe serveur - ${formatHeureCongo()}`,
            `Profile ${user.name} permanently deleted from Firebase and server - ${formatHeureCongo()}`,
            `Wasifu ${user.name} umefutwa kabisa - ${formatHeureCongo()}`
          )
        );
      }
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur suppression profil sur Firebase.', 'Libunga na kolongola profil na Firebase.', 'Error deleting profile on Firebase.', 'Hitilafu ya kufuta wasifu.'));
    } finally {
      setDeletingUserBusy(false);
    }
  };

  const handleOpenEditMember = (user: UserAccount, prov?: ExpertProfile | null) => {
    setEditingMember({
      userId: user.id,
      providerId: prov?.id,
      name: prov?.name || user.name || '',
      phone: user.phone || prov?.phone || '',
      email: user.email || prov?.email || '',
      accountCategory: prov?.accountCategory || (user.role === 'ENTREPRISE' ? 'ENTREPRISE' : 'EXPERT'),
      profession: prov?.profession || '',
      departmentId: prov?.departmentId || data?.departments[0]?.id || 'dept-01',
      province: prov?.province || user.province || 'Kinshasa',
      commune: prov?.commune || user.commune || 'Gombe',
      quartier: prov?.quartier || user.quartier || '',
      avenue: user.avenue || '',
      parcelNumber: user.parcelNumber || '',
      priceCdf: prov?.priceCdf != null ? String(prov.priceCdf) : '',
      priceLabel: prov?.priceLabel || '',
      description: prov?.description || user.cvSummary || '',
      avatarDataUrl:
        user.avatarDataUrl ||
        user.companyLogoDataUrl ||
        prov?.avatarDataUrl ||
        prov?.companyLogoDataUrl ||
        prov?.photoUrl ||
        '',
      verificationVideoDataUrl: prov?.verificationVideoDataUrl || '',
      verified: Boolean(prov?.verified),
      subscriptionStatus: prov?.subscriptionStatus || user.jobStatus || 'ACTIF',
      suspended: Boolean(user.suspended),
    });
  };

  const handleUploadMemberMedia = async (file: File | null, kind: 'PHOTO' | 'VIDEO') => {
    if (!file || !editingMember) return;
    setActionError(null);
    if (kind === 'PHOTO') {
      const check = validatePhotoFile(file);
      if (!check.ok) {
        setActionError(check.error);
        return;
      }
    } else {
      const check = validateVideoFile(file);
      if (!check.ok) {
        setActionError(check.error);
        return;
      }
      const dur = await probeVideoDuration(file).catch(() => 15);
      if (dur > MAX_VIDEO_DURATION_SECONDS) {
        setActionError(`Vidéo trop longue (${dur}s, max 5 min).`);
        return;
      }
    }
    setMemberUploading(true);
    setMemberUploadProgress(0);
    setMemberUploadLabel(`Préparation ${file.name}...`);
    try {
      const source = kind === 'PHOTO' ? await compressPhotoForBillboard(file) : file;
      const uploadedUrl = await uploadBillboardMediaToStorage(source, {
        onStatusNotice: (notice) => setMemberUploadLabel(notice),
        onProgress: (pct) => {
          setMemberUploadProgress(pct);
          setMemberUploadLabel(`${kind === 'PHOTO' ? 'Photo' : 'Vidéo'} : ${pct}%`);
        },
      });
      setEditingMember((prev) =>
        prev
          ? {
              ...prev,
              ...(kind === 'PHOTO' ? { avatarDataUrl: uploadedUrl } : { verificationVideoDataUrl: uploadedUrl }),
            }
          : prev
      );
      setActionNotice(tx(lang, `${kind === 'PHOTO' ? 'Photo' : 'Vidéo'} chargée à 100%.`, `${kind === 'PHOTO' ? 'Fɔtɔ' : 'Video'} ekoti 100%.`, `${kind === 'PHOTO' ? 'Photo' : 'Video'} uploaded 100%.`, 'Imepakiwa 100%.'));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Échec envoi média.');
    } finally {
      setMemberUploading(false);
      setMemberUploadProgress(null);
      setMemberUploadLabel(null);
    }
  };

  const handleSaveMemberEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || savingMemberEdit) return;
    const editPhoneCheck = validateStrictPhone(editingMember.phone, { required: false });
    if (!editPhoneCheck.ok) {
      setActionError(editPhoneCheck.error || 'Numéro incomplet : 9 chiffres après +243, ex. +243 89 000 00 19');
      return;
    }
    setSavingMemberEdit(true);
    setActionError(null);
    try {
      const parsedPrice = editingMember.priceCdf.trim() ? Number(editingMember.priceCdf) : null;
      const res = await api.adminUpdateUser(editingMember.userId, {
        name: editingMember.name.trim(),
        phone: editPhoneCheck.canonical,
        email: editingMember.email.trim(),
        province: editingMember.province.trim() || 'Kinshasa',
        commune: editingMember.commune.trim() || 'Gombe',
        quartier: editingMember.quartier.trim(),
        avenue: editingMember.avenue.trim(),
        parcelNumber: editingMember.parcelNumber.trim(),
        avatarDataUrl: editingMember.avatarDataUrl || undefined,
        suspended: editingMember.suspended,
        accountCategory: editingMember.accountCategory,
        profession: editingMember.profession.trim() || undefined,
        departmentId: editingMember.departmentId || undefined,
        priceCdf: parsedPrice !== null && Number.isFinite(parsedPrice) && parsedPrice > 0 ? Math.round(parsedPrice) : null,
        priceLabel: editingMember.priceLabel.trim() || undefined,
        description: editingMember.description.trim() || undefined,
        verificationVideoDataUrl: editingMember.verificationVideoDataUrl || undefined,
        verified: editingMember.verified,
        subscriptionStatus: editingMember.subscriptionStatus,
      });
      if (res.provider) {
        await publishProviderAndSubscriberOnline(res.provider, { requireGoogleAuth: false }).catch(() => {});
      }
      if (dossierModal && dossierModal.user.id === editingMember.userId) {
        setDossierModal({
          ...dossierModal,
          user: res.user,
          provider: res.provider,
        });
      }
      setEditingMember(null);
      notifySuccess(tx(lang, `Compte ${res.user.name} modifié et sauvegardé.`, `Compte ${res.user.name} ebongisami mpe ebombami.`, `Account ${res.user.name} updated.`, `Akaunti ${res.user.name} imesasishwa.`));
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur modification compte.', 'Libunga na kobongola compte.', 'Account update error.', 'Hitilafu ya kubadilisha akaunti.'));
    } finally {
      setSavingMemberEdit(false);
    }
  };

  const handlePaymentCaptureDecision = async (
    pay: SubscriptionPayment,
    decision: 'VALIDER' | 'REFUSER'
  ) => {
    await runLocked(`admin-pay-decision-${pay.id}`, async () => {
      setPaymentDecisionBusyId(pay.id);
      setActionNotice(null);
      try {
        const reason =
          decision === 'REFUSER'
            ? tx(lang, 'Capture refusée par Administrateur NAYOPRO.', 'Fɔtɔ eboyami na Admin NAYOPRO.', 'Screenshot rejected by NAYOPRO Admin.')
            : undefined;
        const durationDays =
          pay.durationDays || (pay.categoryCode === 'A' ? 7 : pay.categoryCode === 'B' ? 15 : 30);
        const nowMs = Date.now();
        const validatedAtIso = new Date(nowMs).toISOString();
        const expiresAtIso = new Date(nowMs + durationDays * 86400 * 1000).toISOString();

        const res = await api.adminPaymentDecision(pay.id, decision, reason).catch(() => null);
        const fallbackTrace =
          decision === 'VALIDER'
            ? res?.paiementRecu || {
                id: `pr-val-${pay.id}`,
                operator: pay.operateur || pay.operator || 'M-Pesa',
                operateur: pay.operateur || pay.operator || 'M-Pesa',
                transactionRef: pay.referenceTransaction || pay.transactionRef || '',
                referenceTransaction: pay.referenceTransaction || pay.transactionRef || '',
                reference: pay.referenceTransaction || pay.transactionRef || '',
                amountCdf: Number(pay.montant ?? pay.amountCdf) || 0,
                montant: Number(pay.montant ?? pay.amountCdf) || 0,
                senderPhone: pay.telephonePaiement || pay.payerPhone,
                numeroPayeur: pay.telephonePaiement || pay.payerPhone,
                telephonePaiement: pay.telephonePaiement || pay.payerPhone,
                telephoneInscription: pay.telephoneInscription,
                senderName: pay.nomExpert || pay.providerName,
                nomExpert: pay.nomExpert || pay.providerName,
                expertId: pay.expertId || pay.providerId,
                abonnementId: pay.id,
                matchedAbonnementId: pay.id,
                receivedAtIso: validatedAtIso,
                dateValidation: validatedAtIso,
                source: 'validation_manuelle_admin' as const,
                createdAt: validatedAtIso,
              }
            : null;
        if (fallbackTrace) {
          await savePaiementRecuOnline(fallbackTrace).catch(() => {});
        }
        await updateAbonnementDecisionOnline(pay.id, {
          status: decision === 'VALIDER' ? 'Validé' : 'Rejeté',
          statut: decision === 'VALIDER' ? 'valide' : 'refuse',
          verificationStatus: decision === 'VALIDER' ? 'CORRECT' : 'REJETÉE',
          rejectionReason: reason,
          validatedAt: decision === 'VALIDER' ? validatedAtIso : undefined,
          expiresAt: decision === 'VALIDER' ? expiresAtIso : undefined,
          matchedPaiementRecuId: fallbackTrace?.id,
        }).catch(() => {});

        const targetProvider =
          res?.provider || data?.providers.find((p) => p.id === pay.providerId || p.userId === pay.userId) || null;
        if (targetProvider) {
          const updatedProvider: ExpertProfile = {
            ...targetProvider,
            subscriptionStatus: decision === 'VALIDER' ? 'ACTIF' : 'INACTIF',
            subscriptionCategory: pay.categoryCode || targetProvider.subscriptionCategory || 'C',
            subscriptionStartAt: decision === 'VALIDER' ? validatedAtIso : targetProvider.subscriptionStartAt,
            subscriptionEndAt: decision === 'VALIDER' ? expiresAtIso : targetProvider.subscriptionEndAt,
            subscriptionRejectionReason: decision === 'REFUSER' ? reason : undefined,
            verified: decision === 'VALIDER' ? true : targetProvider.verified,
          };
          await publishProviderAndSubscriberOnline(updatedProvider, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => {});
        }
        if (res) {
          setData((prev) =>
            prev
              ? {
                  ...prev,
                  payments: res.payments,
                  ...(Array.isArray(res.paiementsRecus) ? { paiementsRecus: res.paiementsRecus } : {}),
                  stats: res.stats,
                  logs: res.logs,
                }
              : prev
          );
        }
        setCapturePreviewPayment(null);
        setCaptureZoomed(false);
        notifySuccess(
          decision === 'VALIDER'
            ? tx(
                lang,
                `Abonnement VALIDÉ en 1 clic pour ${pay.providerName} — Profil ACTIF jusqu'au ${formatDateTimeExactCongo(expiresAtIso, lang).full} !`,
                `Abonnement ENDIMAMI mpo na ${pay.providerName} — Profil ACTIF kino ${formatDateTimeExactCongo(expiresAtIso, lang).full} !`,
                `Subscription VALIDATED for ${pay.providerName} — Active until ${formatDateTimeExactCongo(expiresAtIso, lang).full}!`
              )
            : tx(
                lang,
                `Capture refusée pour ${pay.providerName}.`,
                `Fɔtɔ eboyami mpo na ${pay.providerName}.`,
                `Screenshot rejected for ${pay.providerName}.`
              )
        );
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(
          err,
          tx(lang, 'Erreur lors de la décision sur la capture.', 'Libunga na kondima to koboya fɔtɔ.', 'Error processing screenshot decision.')
        );
      } finally {
        setPaymentDecisionBusyId(null);
      }
    });
  };

  const handleCreateAndActivateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createMemName.trim()) {
      setActionNotice(tx(lang, 'Nom et téléphone requis.', 'Kombo mpe nimero esengeli.', 'Name and phone required.'));
      return;
    }
    const createPhoneCheck = validateStrictPhone(createMemPhone, { required: true });
    if (!createPhoneCheck.ok) {
      setActionNotice(createPhoneCheck.error || 'Numéro incomplet : 9 chiffres après +243, ex. +243 89 000 00 19');
      return;
    }
    setCreatingMember(true);
    setActionNotice(null);
    try {
      const amountNum =
        Math.round(Number(createMemAmountCdf)) ||
        getCategoryPriceForProfile(data?.subscriptionConfig, createMemAccountCat, createMemCatCode);
      const res = await api.adminCreateAndActivateMember({
        name: createMemName.trim(),
        phone: createPhoneCheck.canonical,
        role: createMemRole,
        accountCategory: createMemAccountCat,
        profession: createMemProfession.trim() || createMemAccountCat,
        province: createMemProvince,
        commune: createMemCommune,
        categoryCode: createMemCatCode,
        operator: createMemOperator,
        amountCdf: amountNum,
        transactionRef: createMemTxRef.trim() || `ADM-${Date.now().toString(36).toUpperCase()}`,
      });
      await publishProviderAndSubscriberOnline(res.provider, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => {});
      await createAbonnementOnline(res.payment, { adminDirectValidate: true }).catch(() => {});
      setShowCreateMemberModal(false);
      setCreateMemName('');
      setCreateMemPhone('');
      setCreateMemProfession('');
      setCreateMemTxRef('');
      notifySuccess(
        tx(
          lang,
          `Compte créé et activé pour ${res.user.name} (${res.user.matricule || '-'}) jusqu'au ${formatDateTimeExactCongo(res.provider.subscriptionEndAt, lang).full} !`,
          `Compte esalami mpe efungwami mpo na ${res.user.name} !`,
          `Account created and activated for ${res.user.name}!`
        )
      );
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, 'Erreur création/activation compte membre.');
    } finally {
      setCreatingMember(false);
    }
  };

  const getUserMeta = (u: UserAccount) => computeUserMeta(u, data, lang);

  const exportMembersCsv = (rows: ReturnType<typeof getUserMeta>[]) => {
    const headers = [
      tx(lang, 'Matricule', 'Matricule', 'ID Code', 'Nambari'),
      tx(lang, 'Noms', 'Kombo', 'Names', 'Majina'),
      tx(lang, 'Catégorie', 'Lolenge', 'Category', 'Aina'),
      'WhatsApp',
      tx(lang, 'Code Secret', 'Code Secret', 'Secret Code', 'Msimbo wa Siri'),
      tx(lang, 'Province', 'Etuka', 'Province', 'Mkoa'),
      tx(lang, 'Commune', 'Komini', 'Municipality', 'Wilaya'),
      tx(lang, 'Quartier', 'Kartie', 'Neighborhood', 'Mtaa'),
      tx(lang, 'Avenue', 'Balabala', 'Avenue', 'Barabara'),
      tx(lang, 'Parcelle', 'Lopango', 'Plot', 'Kiwanja'),
      'GPS',
      tx(lang, 'Métier', 'Mosala', 'Trade', 'Kazi'),
      tx(lang, 'Inscription', 'Bokomi', 'Registration', 'Usajili'),
      tx(lang, 'Statut', 'Statut', 'Status', 'Hali'),
    ];
    const escape = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
    const csvRows = [
      headers.map(escape).join(';'),
      ...rows.map((m) =>
        [
          m.user.matricule || m.user.jobMatricule || '',
          m.user.name,
          m.categoryLabel,
          m.user.phone,
          m.user.adminVisibleCode || tx(lang, 'Non défini', 'Ekomami te', 'Not set', 'Haijawekwa'),
          m.province,
          m.commune,
          m.quartier,
          m.user.avenue || '',
          m.user.parcelNumber || '',
          m.gpsLat != null && m.gpsLng != null ? `${m.gpsLat},${m.gpsLng}` : '',
          m.metier,
          new Date(m.user.createdAt).toLocaleDateString(lang === 'en' ? 'en-US' : 'fr-FR'),
          m.statusLabel,
        ]
          .map(escape)
          .join(';')
      ),
    ];
    const blob = new Blob([`\uFEFF${csvRows.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nayopro-membres-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportSingleMemberHtml = (dossier: AdminMemberDossierResponse) => {
    const u = dossier.user;
    const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${tx(lang, 'Fiche', 'Dossier', 'Profile', 'Faili')} ${u.name}</title>
<style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a}h1{color:#071A3E}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #cbd5e1;padding:8px;font-size:12px;text-align:left}th{background:#f1f5f9}</style></head>
<body><h1>NAYOPRO — ${tx(lang, 'Fiche Membre Complète', 'Dossier Mobimba', 'Full Member Profile', 'Faili Kamili la Mwanachama')}</h1>
<p><strong>${tx(lang, 'Nom', 'Kombo', 'Name', 'Jina')} :</strong> ${u.name} · <strong>Matricule :</strong> ${u.matricule || u.jobMatricule || '-'}</p>
<p><strong>WhatsApp :</strong> ${u.phone} · <strong>${tx(lang, 'Code Secret', 'Code Secret', 'Secret Code', 'Msimbo wa Siri')} :</strong> ${u.adminVisibleCode || tx(lang, 'Non défini', 'Ekomami te', 'Not set', 'Haijawekwa')}</p>
<p><strong>${tx(lang, 'Adresse', 'Adresi', 'Address', 'Anwani')} :</strong> ${u.province || '-'} / ${u.commune || '-'} / Q.${u.quartier || '-'} / Av.${u.avenue || '-'} / N°${u.parcelNumber || '-'}</p>
<h2>${tx(lang, 'Devis', 'Ba Devis', 'Quotes', 'Makadirio')} (${dossier.quotes.length})</h2><table><tr><th>${tx(lang, 'Numéro', 'Nimero', 'Number', 'Nambari')}</th><th>${tx(lang, 'Service', 'Mosala', 'Service', 'Huduma')}</th><th>${tx(lang, 'Montant CDF', 'Motango CDF', 'Amount CDF', 'Kiasi CDF')}</th><th>${tx(lang, 'Statut', 'Statut', 'Status', 'Hali')}</th></tr>
${dossier.quotes.map((q) => `<tr><td>${q.quoteNumber || q.id}</td><td>${q.service}</td><td>${q.proposal?.totalCdf ?? (Number(q.budgetCdf) || 0)}</td><td>${q.status}</td></tr>`).join('')}</table>
<h2>${tx(lang, 'Factures', 'Ba Factures', 'Invoices', 'Ankara')} (${dossier.invoices.length})</h2><table><tr><th>${tx(lang, 'Numéro', 'Nimero', 'Number', 'Nambari')}</th><th>${tx(lang, 'Service', 'Mosala', 'Service', 'Huduma')}</th><th>${tx(lang, 'Montant CDF', 'Motango CDF', 'Amount CDF', 'Kiasi CDF')}</th><th>${tx(lang, 'Mode', 'Nzela', 'Method', 'Njia')}</th></tr>
${dossier.invoices.map((i) => `<tr><td>${i.invoiceNumber}</td><td>${i.service}</td><td>${i.amountCdf}</td><td>${i.paymentMethod || tx(lang, 'Espèces', 'Mbongo', 'Cash', 'Taslimu')}</td></tr>`).join('')}</table>
</body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fiche-${u.matricule || u.id}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const matchesMemberDate = (iso: string, df: MemberDateFilter): boolean => {
    if (df === 'ALL') return true;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return false;
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const ms = d.getTime();
    if (df === 'TODAY') return ms >= startToday;
    if (df === 'YESTERDAY') return ms >= startToday - 86400000 && ms < startToday;
    if (df === 'WEEK') return ms >= startToday - 6 * 86400000;
    return true;
  };

  const nonAdminUsers = useMemo(
    () => (data?.users || []).filter((u) => u.role !== 'ADMIN' && !u.inactiveCleanedAt && !u.archived && !u.mergedInto),
    [data?.users]
  );

  const memberMetas = useMemo(() => nonAdminUsers.map(getUserMeta), [nonAdminUsers, data?.providers, data?.reports, data?.applications, lang]);

  const memberCountsByTab = useMemo(() => {
    const counts: Record<MemberTab, number> = {
      TOUS: memberMetas.length,
      CLIENTS: 0,
      EXPERTS: 0,
      VENDEURS: 0,
      FOURNISSEURS: 0,
      POSTULANTS: 0,
      ENTREPRISES: 0,
    };
    for (const m of memberMetas) {
      if (m.user.role === 'CLIENT') counts.CLIENTS += 1;
      if (m.provider?.accountCategory === 'EXPERT') counts.EXPERTS += 1;
      if (m.provider?.accountCategory === 'VENDEUR') counts.VENDEURS += 1;
      if (m.provider?.accountCategory === 'FOURNISSEUR') counts.FOURNISSEURS += 1;
      if (m.provider?.accountCategory === 'ENTREPRISE') counts.ENTREPRISES += 1;
      if (m.user.jobMatricule) counts.POSTULANTS += 1;
    }
    return counts;
  }, [memberMetas]);

  const filteredMembers = useMemo(() => {
    return memberMetas.filter((m) => {
      if (memberTab === 'CLIENTS' && m.user.role !== 'CLIENT') return false;
      if (memberTab === 'EXPERTS' && m.provider?.accountCategory !== 'EXPERT') return false;
      if (memberTab === 'VENDEURS' && m.provider?.accountCategory !== 'VENDEUR') return false;
      if (memberTab === 'FOURNISSEURS' && m.provider?.accountCategory !== 'FOURNISSEUR') return false;
      if (memberTab === 'ENTREPRISES' && m.provider?.accountCategory !== 'ENTREPRISE') return false;
      if (memberTab === 'POSTULANTS' && !m.user.jobMatricule) return false;
      if (memberStatusFilter !== 'ALL' && m.statusLabel !== memberStatusFilter) return false;
      if (memberProvinceFilter !== 'ALL' && m.province !== memberProvinceFilter) return false;
      if (!matchesMemberDate(m.user.createdAt, memberDateFilter)) return false;
      return matchesSearch([
        m.user.name,
        m.user.phone,
        m.user.matricule,
        m.user.jobMatricule,
        m.provider?.matricule,
        m.metier,
        m.province,
        m.commune,
        m.quartier,
        m.user.avenue,
      ]);
    })
      .sort(
        (a, b) =>
          (Date.parse(b.user.createdAt || '') || 0) - (Date.parse(a.user.createdAt || '') || 0) ||
          a.user.id.localeCompare(b.user.id)
      );
  }, [memberMetas, memberTab, memberDateFilter, memberStatusFilter, memberProvinceFilter, searchNeedle]);

  const subscriptionBuckets = useMemo(() => {
    const nowMs = Date.now();
    const out: Record<SubscriptionTab, ReturnType<typeof getUserMeta>[]> = {
      ACTIFS: [],
      EN_ATTENTE: [],
      EXPIRING_3D: [],
      EXPIRED: [],
      BLOCKED: [],
    };
    for (const m of memberMetas) {
      if (!m.provider && !m.user.jobMatricule) continue;
      if (m.user.suspended || m.provider?.subscriptionStatus === 'SUSPENDU') {
        out.BLOCKED.push(m);
      } else if (m.provider) {
        const endMs = m.provider.subscriptionEndAt ? Date.parse(m.provider.subscriptionEndAt) : null;
        if (m.provider.subscriptionStatus === 'ACTIF') {
          if (endMs && endMs <= nowMs) out.EXPIRED.push(m);
          else if (endMs && endMs <= nowMs + 3 * 86400000) out.EXPIRING_3D.push(m);
          else out.ACTIFS.push(m);
        } else if (m.provider.subscriptionStatus === 'EXPIRÉ' || m.provider.subscriptionStatus === 'INACTIF') {
          out.EXPIRED.push(m);
        } else {
          out.EN_ATTENTE.push(m);
        }
      } else if (m.user.jobMatricule) {
        if (m.user.jobStatus === 'ACTIF') out.ACTIFS.push(m);
        else out.EN_ATTENTE.push(m);
      }
    }
    return out;
  }, [memberMetas]);

  return {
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
    resetCodeTarget,
    setResetCodeTarget,
    resetCodeInput,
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
    recentlyResetCodesRef,
    dossierLoading,
    deleteConfirmUser,
    setDeleteConfirmUser,
    deletingUserBusy,
    bossCreateOpen,
    setBossCreateOpen,
    bossCreateBusy,
    bossCreateResult,
    bossForm,
    setBossForm,
    activationTargetUser,
    setActivationTargetUser,
    activationDuration,
    setActivationDuration,
    activationStartDate,
    setActivationStartDate,
    activationBusy,
    paymentModalUser,
    setPaymentModalUser,
    payOpInput,
    setPayOpInput,
    payAmountInput,
    setPayAmountInput,
    payCurrencyInput,
    setPayCurrencyInput,
    payRefInput,
    setPayRefInput,
    payPayerPhoneInput,
    setPayPayerPhoneInput,
    payDateInput,
    setPayDateInput,
    payProofName,
    setPayProofName,
    payProofDataUrl,
    setPayProofDataUrl,
    payBusy,
    permBlockTargetUser,
    setPermBlockTargetUser,
    permBlockReason,
    setPermBlockReason,
    subTab,
    setSubTab,
    capturePreviewPayment,
    setCapturePreviewPayment,
    captureZoomed,
    setCaptureZoomed,
    paymentDecisionBusyId,
    showCreateMemberModal,
    setShowCreateMemberModal,
    createMemName,
    setCreateMemName,
    createMemPhone,
    setCreateMemPhone,
    createMemRole,
    setCreateMemRole,
    createMemAccountCat,
    setCreateMemAccountCat,
    createMemProfession,
    setCreateMemProfession,
    createMemProvince,
    setCreateMemProvince,
    createMemCommune,
    setCreateMemCommune,
    createMemCatCode,
    setCreateMemCatCode,
    createMemOperator,
    setCreateMemOperator,
    createMemAmountCdf,
    setCreateMemAmountCdf,
    createMemTxRef,
    setCreateMemTxRef,
    creatingMember,
    editingMember,
    setEditingMember,
    memberUploading,
    memberUploadProgress,
    memberUploadLabel,
    savingMemberEdit,
    openMemberDossier,
    handleFounderPlanAction,
    handleValidatePaymentSubmit,
    handlePermanentBlockSubmit,
    handleResetSecretCode,
    handleUnblockTestAccount,
    handleInspectTestAccountSecret,
    handleResetTestAccountCode,
    handleBossPromoteTestToSeller,
    handleBossCreateMemberSubmit,
    handleToggleTableSecretReveal,
    handleProviderAction,
    handleVerifyProviderTier,
    handleBlockUser,
    handleActivateUser,
    handleDeleteUser,
    handleOpenEditMember,
    handleUploadMemberMedia,
    handleSaveMemberEdit,
    handlePaymentCaptureDecision,
    handleCreateAndActivateMember,
    handleManualRepairMatriculesAndPhotos: async () => {
      const res = await api.adminRepairMatricules();
      if (res.ok && Array.isArray(res.repaired) && res.repaired.length > 0 && isFirebaseAdminSignedIn()) {
        await repairFirestoreDuplicateMatriculesOnline(res.repaired).catch(() => {});
      }
      loadOverview(false);
      notifySuccess(
        `Réparation manuelle terminée : ${res.repairedCount || 0} matricule(s) et ${res.photoRepairedCount || 0} photo(s) mis à jour - ${formatHeureCongo()}`
      );
    },
    getUserMeta,
    exportMembersCsv,
    exportSingleMemberHtml,
    nonAdminUsers,
    memberMetas,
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
  };
}
