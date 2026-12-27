import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api.ts';
import { formatSpaced } from '../../lib/currency.tsx';
import {
  formatDateTimeExactCongo,
  isSameNormalizedPhone,
  normalizePhoneDigits,
  normalizeRefKey,
} from '../../lib/currencyMath.ts';
import { isFirebaseAdminSignedIn } from '../../lib/firebase.ts';
import {
  lookupReferenceOnline,
  markBlockedAttemptReviewedOnline,
  publishProviderAndSubscriberOnline,
  runRealFirebaseVerificationOnline,
  savePaiementRecuOnline,
  saveReclamationOnline,
  updateAbonnementDecisionOnline,
} from '../../lib/firestoreSync.ts';
import { tx } from '../../lib/i18n.tsx';
import type {
  BlockedAttemptRecord,
  ControlCenterVerificationReport,
  ExpertProfile,
  PaiementRecu,
  PaymentOperator,
  ReclamationRecord,
  ReclamationVerdict,
  SubscriptionPayment,
  UserAccount,
} from '../../types.ts';
import type {
  AdminCoreContext,
  BackupMetaState,
  BossAlertsDataState,
  BossEmailSettingsState,
  PendingBackupImportState,
  ReclamationResultState,
  VerifyRefResultState,
} from './AdminShared.ts';

export function useAdminSecurityBoss(core: AdminCoreContext) {
  const {
    lang,
    data,
    menu,
    notifySuccess,
    notifyError,
    setActionNotice,
    loadOverview,
    onDataChanged,
    runLocked,
  } = core;

  // Sauvegardes 30j + Alertes temps réel Boss + Question secrète 2FA
  const [backupMeta, setBackupMeta] = useState<BackupMetaState | null>(null);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [confirmRestoreFilename, setConfirmRestoreFilename] = useState<string | null>(null);
  const [restoringFilename, setRestoringFilename] = useState<string | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [bossAlertsData, setBossAlertsData] = useState<BossAlertsDataState | null>(null);
  const [loadingBossAlerts, setLoadingBossAlerts] = useState(false);
  const [testingBossChannels, setTestingBossChannels] = useState(false);
  const [blockingAlertIp, setBlockingAlertIp] = useState<string | null>(null);
  const [bossAlertFeedback, setBossAlertFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [recoveryQuestionDraft, setRecoveryQuestionDraft] = useState('Quel est le nom de votre plateforme mondiale ?');
  const [recoveryAnswerDraft, setRecoveryAnswerDraft] = useState('');
  const [savingRecovery2fa, setSavingRecovery2fa] = useState(false);

  // Réglages Email Boss
  const [bossEmailSettings, setBossEmailSettings] = useState<BossEmailSettingsState | null>(null);
  const [bossEmailKeyDraft, setBossEmailKeyDraft] = useState('');
  const [bossEmailFromDraft, setBossEmailFromDraft] = useState('contact@nayopro.pro');
  const [savingBossEmailSettings, setSavingBossEmailSettings] = useState(false);
  const [testingBossEmailSettings, setTestingBossEmailSettings] = useState(false);
  const [bossEmailFeedback, setBossEmailFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Export/Import manuel JSON
  const importBackupInputRef = useRef<HTMLInputElement | null>(null);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [importingBackup, setImportingBackup] = useState(false);
  const [pendingBackupImport, setPendingBackupImport] = useState<PendingBackupImportState | null>(null);

  // Outil Vérifier une Référence + Tentatives bloquées + Réclamations + SMS Android
  const [verifyRefInput, setVerifyRefInput] = useState('');
  const [verifyRefResult, setVerifyRefResult] = useState<VerifyRefResultState | null>(null);
  const [verifyingRef, setVerifyingRef] = useState(false);

  const [firestoreBlockedAttempts, setFirestoreBlockedAttempts] = useState<BlockedAttemptRecord[]>([]);
  const [firestoreAbonnements, setFirestoreAbonnements] = useState<SubscriptionPayment[]>([]);
  const [firestorePaiementsRecus, setFirestorePaiementsRecus] = useState<PaiementRecu[]>([]);
  const [firestoreReclamations, setFirestoreReclamations] = useState<ReclamationRecord[]>([]);

  const [reclamationQuery, setReclamationQuery] = useState('');
  const [reclamationBusy, setReclamationBusy] = useState(false);
  const [reclamationNotes, setReclamationNotes] = useState('');
  const [reclamationProofPreview, setReclamationProofPreview] = useState<string | null>(null);
  const [reclamationResult, setReclamationResult] = useState<ReclamationResultState | null>(null);

  const [smsMontantInput, setSmsMontantInput] = useState('');
  const [smsRefInput, setSmsRefInput] = useState('');
  const [smsPayeurInput, setSmsPayeurInput] = useState('');
  const [smsOpInput, setSmsOpInput] = useState<PaymentOperator>('M-Pesa');
  const [smsRawInput, setSmsRawInput] = useState('');
  const [smsSaving, setSmsSaving] = useState(false);

  const [checkingFirebaseReady, setCheckingFirebaseReady] = useState(false);
  const [firebaseVerificationReport, setFirebaseVerificationReport] =
    useState<ControlCenterVerificationReport | null>(null);
  const [firebaseReadinessBanner, setFirebaseReadinessBanner] = useState<{
    message: string;
    details: string[];
  } | null>(null);

  const refreshBackupsList = async () => {
    setLoadingBackups(true);
    try {
      const res = await api.adminListBackups();
      setBackupMeta({
        backupDirName: res.backupDirName,
        scheduleLabel: res.scheduleLabel,
        retentionMax: res.retentionMax,
        storageEphemeralWarning: res.storageEphemeralWarning,
        currentCounts: res.currentCounts,
        backups: res.backups || [],
      });
    } catch (err) {
      setBackupFeedback({ kind: 'err', text: (err as Error).message || 'Erreur chargement sauvegardes.' });
    } finally {
      setLoadingBackups(false);
    }
  };

  const refreshBossAlerts = async () => {
    setLoadingBossAlerts(true);
    try {
      const res = await api.adminGetBossAlerts();
      setBossAlertsData({
        recoveryQuestion: res.recoveryQuestion,
        recoveryAnswerConfigured: res.recoveryAnswerConfigured,
        channels: res.channels,
        alerts: res.alerts || [],
        blockedIps: res.blockedIps || [],
      });
      if (res.recoveryQuestion) {
        setRecoveryQuestionDraft(res.recoveryQuestion);
      }
      if (res.bossEmailSettings) {
        setBossEmailSettings(res.bossEmailSettings);
        if (res.bossEmailSettings.fromEmail) {
          setBossEmailFromDraft(res.bossEmailSettings.fromEmail);
        }
      }
    } catch (err) {
      setBossAlertFeedback({ kind: 'err', text: (err as Error).message || 'Erreur chargement alertes Boss.' });
    } finally {
      setLoadingBossAlerts(false);
    }
  };

  const handleTestBossChannels = async () => {
    setTestingBossChannels(true);
    setBossAlertFeedback(null);
    try {
      const res = await api.adminTestBossChannels();
      setBossAlertsData((prev) => (prev ? { ...prev, channels: res.channels } : prev));
      setBossAlertFeedback({
        kind: res.results.email.status === 'sent' ? 'ok' : 'err',
        text: `Résultat test serveur — Email: ${res.results.email.status.toUpperCase()} (${res.results.email.reason})`,
      });
    } catch (err) {
      setBossAlertFeedback({ kind: 'err', text: (err as Error).message || 'Erreur test des canaux.' });
    } finally {
      setTestingBossChannels(false);
    }
  };

  useEffect(() => {
    if (menu === 'backups') {
      void refreshBackupsList();
    } else if (menu === 'boss-alerts') {
      void refreshBossAlerts();
    }
  }, [menu]);

  const handleCreateManualBackup = async () => {
    setCreatingBackup(true);
    setBackupFeedback(null);
    try {
      const res = await api.adminCreateVaultBackup();
      if (!res.verified || res.status !== 'reussie') {
        setBackupFeedback({
          kind: 'err',
          text: res.failureReason || 'Sauvegarde incomplète : la relecture de vérification a échoué.',
        });
      } else {
        setBackupFeedback({
          kind: 'ok',
          text: `Sauvegarde vérifiée : ${res.filename} (${res.counts.membres} membres, ${res.counts.paiements} paiements, ${res.counts.historiques} historiques).`,
        });
      }
      await refreshBackupsList();
    } catch (err) {
      setBackupFeedback({ kind: 'err', text: (err as Error).message || 'Impossible de créer la sauvegarde.' });
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleDownloadBackupFile = async (filename: string) => {
    setBackupFeedback(null);
    try {
      await api.adminDownloadBackup(filename);
      setBackupFeedback({ kind: 'ok', text: `Téléchargement sans secret lancé : ${filename}` });
    } catch (err) {
      setBackupFeedback({ kind: 'err', text: (err as Error).message || 'Téléchargement impossible.' });
    }
  };

  const handleConfirmRestoreBackup = async (filename: string) => {
    setRestoringFilename(filename);
    setBackupFeedback(null);
    try {
      const res = await api.adminRestoreVaultBackup(filename, true);
      setConfirmRestoreFilename(null);
      setBackupFeedback({
        kind: 'ok',
        text: `Restauration contrôlée réussie depuis ${res.restoredFrom}. Copie de sécurité préalable : ${res.preRestoreBackup.filename}.`,
      });
      await refreshBackupsList();
      await loadOverview();
      onDataChanged();
    } catch (err) {
      setBackupFeedback({ kind: 'err', text: (err as Error).message || 'Erreur lors de la restauration.' });
    } finally {
      setRestoringFilename(null);
    }
  };

  const handleBlockIpFromBossAlert = async (ip: string, alertId?: string) => {
    setBlockingAlertIp(ip);
    setBossAlertFeedback(null);
    try {
      await api.adminBlockIpFromAlert(ip, alertId);
      setBossAlertFeedback({ kind: 'ok', text: `IP ${ip} bloquée immédiatement pour 24 heures.` });
      await refreshBossAlerts();
    } catch (err) {
      setBossAlertFeedback({ kind: 'err', text: (err as Error).message || 'Impossible de bloquer cette IP.' });
    } finally {
      setBlockingAlertIp(null);
    }
  };

  const handleSave2faRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRecovery2fa(true);
    setBossAlertFeedback(null);
    try {
      const res = await api.adminUpdate2faRecovery(recoveryQuestionDraft.trim(), recoveryAnswerDraft.trim());
      setRecoveryAnswerDraft('');
      setBossAlertFeedback({ kind: 'ok', text: `Question secrète enregistrée : "${res.question}"` });
      await refreshBossAlerts();
    } catch (err) {
      setBossAlertFeedback({ kind: 'err', text: (err as Error).message || 'Erreur enregistrement question secrète.' });
    } finally {
      setSavingRecovery2fa(false);
    }
  };

  const handleSaveBossEmailSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBossEmailSettings(true);
    setBossEmailFeedback(null);
    try {
      const res = await api.adminUpdateBossEmailSettings({
        resendApiKey: bossEmailKeyDraft.trim(),
        resendFromEmail: bossEmailFromDraft.trim() || 'contact@nayopro.pro',
      });
      setBossEmailKeyDraft('');
      setBossEmailFeedback({
        kind: 'ok',
        text: res.message || `Clé Email enregistrée en base (${res.maskedKey}) · Expéditeur : ${res.fromEmail}.`,
      });
      await refreshBossAlerts();
    } catch (err) {
      setBossEmailFeedback({
        kind: 'err',
        text: (err as Error).message || 'Erreur lors de l’enregistrement des réglages Email.',
      });
    } finally {
      setSavingBossEmailSettings(false);
    }
  };

  const handleTestBossEmailSettings = async () => {
    setTestingBossEmailSettings(true);
    setBossEmailFeedback(null);
    try {
      const res = await api.adminTestBossEmailSettings();
      setBossEmailFeedback({
        kind: 'ok',
        text: res.message || 'Email test envoyé avec succès !',
      });
      await refreshBossAlerts();
    } catch (err) {
      setBossEmailFeedback({
        kind: 'err',
        text: (err as Error).message || 'Échec de l’envoi de l’email test.',
      });
    } finally {
      setTestingBossEmailSettings(false);
    }
  };

  const handleVerifyReference = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeRefKey(verifyRefInput);
    if (cleaned.length < 3) return;
    setVerifyingRef(true);
    setVerifyRefResult(null);
    try {
      const [srvRes, fsRes] = await Promise.all([
        api.adminVerifyReference(cleaned).catch(() => null),
        lookupReferenceOnline(cleaned).catch(() => null),
      ]);
      const localPay = [...firestoreAbonnements, ...(data?.payments || [])].find(
        (p) => normalizeRefKey(p.transactionRef) === cleaned
      );
      const localAttempt = [...firestoreBlockedAttempts, ...(data?.blockedAttempts || [])].find(
        (a) => normalizeRefKey(a.transactionRef) === cleaned
      );

      if (fsRes?.referenceCheck?.used) {
        const rc = fsRes.referenceCheck;
        const matchedPay = fsRes.matchingAbonnements[0] || localPay;
        setVerifyRefResult({
          exists: true,
          blocked: Boolean(localAttempt),
          message: `Référence DÉJÀ UTILISÉE le ${formatDateTimeExactCongo(rc.usedAtIso, lang).full} par ${rc.subscriberName || matchedPay?.providerName || 'Membre'} (${formatSpaced(rc.amountCdf || matchedPay?.amountCdf || 0)} CDF).`,
          payment: matchedPay,
          attempt: localAttempt,
          providerName: rc.subscriberName || matchedPay?.providerName,
          validatedAt: matchedPay?.validatedAt || rc.usedAtIso,
          amountCdf: rc.amountCdf || matchedPay?.amountCdf,
          operator: rc.operator || matchedPay?.operator,
          categoryLabel: matchedPay?.categoryLabel || (matchedPay?.categoryCode ? `Catégorie ${matchedPay.categoryCode}` : undefined),
        });
      } else if (srvRes && (srvRes.exists || srvRes.blocked)) {
        setVerifyRefResult(srvRes);
      } else if (localPay || localAttempt) {
        setVerifyRefResult({
          exists: Boolean(localPay),
          blocked: Boolean(localAttempt),
          message: localAttempt
            ? `Référence BLOQUÉE (${localAttempt.reasonCode}) : ${localAttempt.detail}`
            : `Référence trouvée pour ${localPay?.providerName} (${localPay?.status}).`,
          payment: localPay,
          attempt: localAttempt,
          providerName: localPay?.providerName || localAttempt?.userName,
          validatedAt: localPay?.validatedAt || localPay?.createdAt,
          amountCdf: localPay?.amountCdf || localAttempt?.paidAmountCdf,
          operator: localPay?.operator || localAttempt?.operator,
          categoryLabel: localPay?.categoryLabel,
        });
      } else {
        setVerifyRefResult({
          exists: false,
          blocked: false,
          message: `Référence ${cleaned} : LIBRE — Jamais utilisée sur NAYOPRO.`,
        });
      }
    } finally {
      setVerifyingRef(false);
    }
  };

  const handleReviewBlockedAttempt = async (attemptId: string) => {
    try {
      await Promise.all([
        markBlockedAttemptReviewedOnline(attemptId).catch(() => {}),
        api.adminReviewBlockedAttempt(attemptId).catch(() => {}),
      ]);
      setFirestoreBlockedAttempts((prev) =>
        prev.map((item) => (item.id === attemptId ? { ...item, reviewed: true } : item))
      );
      notifySuccess(tx(lang, 'Alerte sécurité marquée comme vérifiée.', 'Likebisi etalami.', 'Security alert marked as reviewed.'));
      loadOverview();
    } catch (err) {
      notifyError(err, 'Erreur mise à jour sécurité.');
    }
  };

  const handleCheckFirebaseReadiness = async () => {
    setCheckingFirebaseReady(true);
    try {
      const report = await runRealFirebaseVerificationOnline();
      setFirebaseVerificationReport(report);
      const summaryLine =
        report.overallStatus === 'VERIFIE'
          ? `Vérification Firebase réussie (${report.checkedAtHeure}) : ${report.passedCount}/${report.totalCount} contrôles réussis (${report.percentVerified} %).`
          : report.overallStatus === 'PARTIEL'
            ? `Vérification partielle (${report.checkedAtHeure}) : ${report.passedCount}/${report.totalCount} réussis, ${report.unverifiedCount} non vérifié(s).`
            : `Vérification en échec (${report.checkedAtHeure}) : ${report.passedCount}/${report.totalCount} réussis, ${report.failedCount} échec(s).`;
      setFirebaseReadinessBanner({
        message: summaryLine,
        details: report.checks.map(
          (c) => `${c.label} : ${c.status === 'REUSSI' ? 'Réussi' : c.status === 'ECHEC' ? `Échoué (${c.reason || c.summary})` : `Non vérifié (${c.reason || c.summary})`}`
        ),
      });
      if (report.overallStatus === 'VERIFIE') {
        notifySuccess(summaryLine);
      } else if (report.overallStatus === 'PARTIEL') {
        setActionNotice(summaryLine);
      } else {
        notifyError(new Error(summaryLine), summaryLine);
      }
    } catch (err) {
      notifyError(err, 'Vérification Firebase échouée.');
    } finally {
      setCheckingFirebaseReady(false);
    }
  };

  const handleSearchReclamation = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = reclamationQuery.trim();
    if (q.length < 3) return;
    setReclamationBusy(true);
    setReclamationProofPreview(null);
    try {
      const srv = await api.adminSearchReclamation(q).catch(() => null);
      const qLower = q.toLowerCase();
      const normRef = normalizeRefKey(q);
      const normPhoneQ = normalizePhoneDigits(q);
      const hasPhoneQuery = normPhoneQ.length >= 8;

      const matchReasonsById: Record<string, string[]> = { ...(srv?.matchReasonsById || {}) };
      const addReason = (id: string, reason: string) => {
        if (!id) return;
        if (!matchReasonsById[id]) matchReasonsById[id] = [];
        if (!matchReasonsById[id].includes(reason)) matchReasonsById[id].push(reason);
      };

      const matchedUser =
        srv?.matchedUser ||
        data?.users?.find(
          (u) =>
            (hasPhoneQuery && isSameNormalizedPhone(u.phone, q)) ||
            (u.matricule && normalizeRefKey(u.matricule) === normRef) ||
            u.id === q ||
            (qLower.length >= 3 && u.name.toLowerCase().includes(qLower))
        ) ||
        null;

      const matchedProvider =
        srv?.matchedProvider ||
        data?.providers?.find(
          (p) =>
            (matchedUser?.providerId && p.id === matchedUser.providerId) ||
            (matchedUser && p.userId === matchedUser.id) ||
            (matchedUser?.linkedPersonId && p.linkedPersonId === matchedUser.linkedPersonId) ||
            (hasPhoneQuery && isSameNormalizedPhone(p.phone, q)) ||
            (p.matricule && normalizeRefKey(p.matricule) === normRef) ||
            p.id === q ||
            (qLower.length >= 3 && p.name.toLowerCase().includes(qLower))
        ) ||
        null;

      const knownPhones = [matchedUser?.phone, matchedProvider?.phone, hasPhoneQuery ? q : ''].filter(
        (ph): ph is string => Boolean(ph && normalizePhoneDigits(ph).length >= 8)
      );

      const abosMap = new Map<string, SubscriptionPayment>();
      for (const a of [...(srv?.leftAbonnements || []), ...firestoreAbonnements, ...(data?.payments || [])]) {
        const aRef = normalizeRefKey(a.referenceTransaction || a.transactionRef || '');
        const fromSrv = (srv?.leftAbonnements || []).some((x: SubscriptionPayment) => x.id === a.id);
        let isHit = fromSrv;
        if (normRef.length >= 4 && aRef && (aRef === normRef || aRef.includes(normRef))) {
          addReason(a.id, `Référence : ${a.referenceTransaction || a.transactionRef}`);
          isHit = true;
        }
        if (hasPhoneQuery && (isSameNormalizedPhone(a.telephonePaiement, q) || isSameNormalizedPhone(a.payerPhone, q))) {
          addReason(a.id, `Tél. paiement : ${a.telephonePaiement || a.payerPhone}`);
          isHit = true;
        }
        if (hasPhoneQuery && isSameNormalizedPhone(a.telephoneInscription, q)) {
          addReason(a.id, `Tél. inscription : ${a.telephoneInscription}`);
          isHit = true;
        }
        if (matchedProvider && (a.providerId === matchedProvider.id || a.expertId === matchedProvider.id)) {
          addReason(a.id, `Expert : ${matchedProvider.matricule || matchedProvider.name}`);
          isHit = true;
        }
        if (matchedUser && (a.userId === matchedUser.id || a.accountUserId === matchedUser.id)) {
          addReason(a.id, `Compte : ${matchedUser.matricule || matchedUser.name}`);
          isHit = true;
        }
        if (
          knownPhones.some(
            (kp) =>
              isSameNormalizedPhone(a.telephoneInscription, kp) ||
              isSameNormalizedPhone(a.telephonePaiement, kp) ||
              isSameNormalizedPhone(a.payerPhone, kp)
          )
        ) {
          if (!isHit) addReason(a.id, 'Téléphone associé au profil');
          isHit = true;
        }
        if (qLower.length >= 3 && (a.nomExpert || a.providerName || '').toLowerCase().includes(qLower)) {
          if (!isHit) addReason(a.id, `Nom : ${a.nomExpert || a.providerName}`);
          isHit = true;
        }
        if (isHit) {
          abosMap.set(a.id, a);
        }
      }

      const leftAbonnements = Array.from(abosMap.values());
      const aboRefs = leftAbonnements
        .map((a) => normalizeRefKey(a.referenceTransaction || a.transactionRef || ''))
        .filter((r) => r.length >= 4);
      const aboIds = new Set(leftAbonnements.map((a) => a.id));

      const smsMap = new Map<string, PaiementRecu>();
      for (const s of [...(srv?.rightPaiementsRecus || []), ...firestorePaiementsRecus, ...(data?.paiementsRecus || [])]) {
        const sRef = normalizeRefKey(s.referenceTransaction || s.reference || s.transactionRef || '');
        const fromSrv = (srv?.rightPaiementsRecus || []).some((x: PaiementRecu) => x.id === s.id);
        let isHit = fromSrv;
        if (normRef.length >= 4 && sRef && (sRef === normRef || sRef.includes(normRef))) {
          addReason(s.id, `Référence : ${s.referenceTransaction || s.reference || s.transactionRef}`);
          isHit = true;
        }
        if (
          hasPhoneQuery &&
          (isSameNormalizedPhone(s.telephonePaiement, q) ||
            isSameNormalizedPhone(s.numeroPayeur, q) ||
            isSameNormalizedPhone(s.senderPhone, q))
        ) {
          addReason(s.id, `Tél. paiement : ${s.telephonePaiement || s.numeroPayeur || s.senderPhone}`);
          isHit = true;
        }
        if (hasPhoneQuery && isSameNormalizedPhone(s.telephoneInscription, q)) {
          addReason(s.id, `Tél. inscription : ${s.telephoneInscription}`);
          isHit = true;
        }
        if (sRef && aboRefs.includes(sRef)) {
          addReason(s.id, `Correspond à la référence soumise (${sRef})`);
          isHit = true;
        }
        if ((s.abonnementId && aboIds.has(s.abonnementId)) || (s.matchedAbonnementId && aboIds.has(s.matchedAbonnementId))) {
          addReason(s.id, "Lié à l'abonnement soumis");
          isHit = true;
        }
        if (matchedProvider && s.expertId === matchedProvider.id) {
          addReason(s.id, `Expert : ${matchedProvider.matricule || matchedProvider.name}`);
          isHit = true;
        }
        if (
          knownPhones.some(
            (kp) =>
              isSameNormalizedPhone(s.telephonePaiement, kp) ||
              isSameNormalizedPhone(s.numeroPayeur, kp) ||
              isSameNormalizedPhone(s.senderPhone, kp) ||
              isSameNormalizedPhone(s.telephoneInscription, kp)
          )
        ) {
          if (!isHit) addReason(s.id, 'Téléphone associé au profil');
          isHit = true;
        }
        if (isHit) {
          smsMap.set(s.id, s);
        }
      }

      const blkMap = new Map<string, BlockedAttemptRecord>();
      for (const b of [...(srv?.blockedAttempts || []), ...firestoreBlockedAttempts, ...(data?.blockedAttempts || [])]) {
        const isHit =
          (normRef.length >= 4 && normalizeRefKey(b.transactionRef).includes(normRef)) ||
          (hasPhoneQuery && isSameNormalizedPhone(b.userPhone, q)) ||
          (matchedUser && b.userId === matchedUser.id);
        if (isHit || (srv?.blockedAttempts || []).some((x: BlockedAttemptRecord) => x.id === b.id)) {
          blkMap.set(b.id, b);
        }
      }

      const rightPaiementsRecus = Array.from(smsMap.values());
      const blockedAttempts = Array.from(blkMap.values());

      const exactSmsMatch =
        srv?.exactSmsMatch ||
        rightPaiementsRecus.find((sms) => {
          const sRef = normalizeRefKey(sms.referenceTransaction || sms.reference || sms.transactionRef || '');
          return (normRef.length >= 4 && sRef === normRef) || (sRef && aboRefs.includes(sRef));
        }) ||
        rightPaiementsRecus[0] ||
        null;

      const hasValidatedAbo = leftAbonnements.some((a) => a.status === 'Validé' || a.statut === 'valide');
      const suggestedVerdict: ReclamationVerdict =
        rightPaiementsRecus.length > 0 || hasValidatedAbo
          ? 'VRAI'
          : leftAbonnements.length > 0
            ? 'ORANGE'
            : 'FAUX';

      const verdictLabel =
        suggestedVerdict === 'VRAI'
          ? "🟢 C'EST VRAI - PAIEMENT CONFIRMÉ"
          : suggestedVerdict === 'ORANGE'
            ? '🟠 PREUVE SOUMISE - EN ATTENTE DE VALIDATION'
            : "🔴 C'EST FAUX - AUCUNE PREUVE";

      setReclamationResult({
        query: q,
        leftAbonnements,
        rightPaiementsRecus,
        blockedAttempts,
        matchedUser,
        matchedProvider,
        suggestedVerdict,
        exactSmsMatch,
        matchReasonsById,
        verdictLabel,
      });
      setReclamationNotes(
        suggestedVerdict === 'VRAI'
          ? `Paiement confirmé (${exactSmsMatch?.referenceTransaction || exactSmsMatch?.reference || exactSmsMatch?.transactionRef || 'validation_manuelle_admin'}, ${formatSpaced(exactSmsMatch?.montant || exactSmsMatch?.amountCdf || 0)} CDF).`
          : suggestedVerdict === 'ORANGE'
            ? `${leftAbonnements.length} soumission(s) trouvée(s) dans abonnements — en attente de confirmation dans paiements_recus.`
            : `Aucune preuve de paiement trouvée pour « ${q} » ni dans abonnements ni dans paiements_recus.`
      );
    } finally {
      setReclamationBusy(false);
    }
  };

  const handleResolveReclamation = async (verdict: ReclamationVerdict, approveAccount: boolean) => {
    if (!reclamationResult) return;
    setReclamationBusy(true);
    try {
      const targetAbo = reclamationResult.leftAbonnements[0];
      const targetSms = reclamationResult.exactSmsMatch || reclamationResult.rightPaiementsRecus[0];
      const clientName =
        targetAbo?.providerName ||
        reclamationResult.matchedProvider?.name ||
        reclamationResult.matchedUser?.name ||
        reclamationResult.query;
      const clientPhone =
        targetAbo?.payerPhone ||
        reclamationResult.matchedUser?.phone ||
        reclamationResult.matchedProvider?.phone ||
        '';
      const refText = targetAbo?.transactionRef || targetSms?.reference || reclamationResult.query;

      const proofMsg =
        verdict === 'FAUX'
          ? `NAYOPRO — Vérification officielle de réclamation\nClient / Tél : ${clientName} (${clientPhone || reclamationResult.query})\nRéférence déclarée : ${refText}\nCaptures soumises : ${reclamationResult.leftAbonnements.length}\nSMS Mobile Money reçus sur compte NAYOPRO : ${reclamationResult.rightPaiementsRecus.length} (AUCUNE TRACE CONFIRMÉE)\nTentatives bloquées : ${reclamationResult.blockedAttempts.length}\nDécision : 🔴 C'EST FAUX — Paiement non reçu. Merci d'envoyer un vrai transfert CDF vers le numéro officiel NAYOPRO.`
          : `NAYOPRO — Paiement confirmé\nClient : ${clientName}\nRéférence : ${refText}\nMontant reçu : ${formatSpaced(targetSms?.montant || targetAbo?.amountCdf || 0)} CDF\nDécision : 🟢 C'EST VRAI — Compte activé.`;

      if (verdict === 'FAUX') {
        setReclamationProofPreview(proofMsg);
      }

      const res = await api.adminSaveReclamation({
        searchQuery: reclamationResult.query,
        phone: clientPhone || undefined,
        transactionRef: refText || undefined,
        abonnementId: targetAbo?.id,
        paiementRecuId: targetSms?.id,
        providerName: clientName,
        verdict,
        notes: reclamationNotes.trim(),
        proofMessageForClient: proofMsg,
        approveAccount,
      });

      await saveReclamationOnline(res.reclamation).catch(() => {});

      if (verdict === 'VRAI' && approveAccount && targetAbo) {
        const nowMs = Date.now();
        const days = targetAbo.durationDays || (targetAbo.categoryCode === 'A' ? 7 : targetAbo.categoryCode === 'B' ? 15 : 30);
        const validatedAtIso = new Date(nowMs).toISOString();
        const expiresAtIso = new Date(nowMs + days * 86400000).toISOString();
        await updateAbonnementDecisionOnline(targetAbo.id, {
          status: 'Validé',
          verificationStatus: 'CORRECT',
          triageColor: 'VERT',
          triageLabel: '🟢 VERT (Réclamation confirmée VRAI)',
          matchedPaiementRecuId: targetSms?.id,
          validatedAt: validatedAtIso,
          expiresAt: expiresAtIso,
        }).catch(() => {});
      }
      if (res.provider) {
        await publishProviderAndSubscriberOnline(res.provider, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => {});
      }
      setFirestoreReclamations((prev) => [res.reclamation, ...prev.filter((r) => r.id !== res.reclamation.id)]);
      notifySuccess(
        verdict === 'VRAI'
          ? `Réclamation approuvée (VRAI) — Compte activé pour ${clientName}.`
          : `Réclamation classée FAUX — Compte maintenu bloqué et preuve prête pour ${clientName}.`
      );
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      notifyError(err, 'Erreur enregistrement réclamation.');
    } finally {
      setReclamationBusy(false);
    }
  };

  const handleSavePaiementRecu = async (e: React.FormEvent) => {
    e.preventDefault();
    setSmsSaving(true);
    try {
      const res = await api.adminAddPaiementRecu({
        montant: smsMontantInput ? Math.round(Number(smsMontantInput)) : undefined,
        reference: smsRefInput.trim() || undefined,
        numeroPayeur: smsPayeurInput.trim() || undefined,
        operateur: smsOpInput,
        rawMessage: smsRawInput.trim() || undefined,
        source: 'ADMIN_MANUAL',
      });
      await savePaiementRecuOnline(res.paiementRecu).catch(() => {});
      setFirestorePaiementsRecus((prev) => [
        res.paiementRecu,
        ...prev.filter((p) => p.id !== res.paiementRecu.id),
      ]);
      setSmsMontantInput('');
      setSmsRefInput('');
      setSmsPayeurInput('');
      setSmsRawInput('');
      notifySuccess(
        res.paiementRecu.matchedAbonnementId
          ? `SMS enregistré dans paiements_recus et croisé avec un abonnement (Triage VERT).`
          : `SMS enregistré dans paiements_recus (aucun abonnement associé — transfert non bloqué).`
      );
      loadOverview(true);
    } catch (err) {
      notifyError(err, 'Erreur enregistrement SMS paiements_recus.');
    } finally {
      setSmsSaving(false);
    }
  };

  const handleExportAllData = async () => {
    await runLocked(
      'dl-export-backup',
      async () => {
        setExportingBackup(true);
        setActionNotice(null);
        try {
          const payload = await api.adminExportData();
          const jsonStr = JSON.stringify(payload, null, 2);
          const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `NAYOPRO-sauvegarde-complete-${new Date().toISOString().slice(0, 10)}.json`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          setActionNotice(tx(lang, 'Sauvegarde complète exportée sur votre appareil !', 'Sauvegarde mobimba ebimi na appareil na yo !', 'Full backup exported to your device!', 'Nakala rudufu imehamishwa!'));
        } catch (err) {
          setActionNotice(err instanceof Error ? err.message : tx(lang, "Erreur lors de l'exportation des données.", 'Libunga na kobimisa ba données.', 'Error exporting data.', 'Hitilafu ya kuhamisha data.'));
        } finally {
          setExportingBackup(false);
        }
      },
      { minSpinnerMs: 280 }
    );
  };

  const handleSelectBackupFile = async (file: File | null) => {
    if (!file) return;
    setActionNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const candidate = (parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed) as Record<string, unknown>;
      if (!candidate || (!Array.isArray(candidate.users) && !Array.isArray(candidate.providers))) {
        setActionNotice(tx(lang, 'Ce fichier JSON ne contient pas de sauvegarde NAYOPRO valide.', 'Fichier JSON oyo ezali sauvegarde ya solo ya NAYOPRO te.', 'This JSON file does not contain a valid NAYOPRO backup.', 'Faili hili la JSON si halali.'));
        return;
      }
      setPendingBackupImport({
        fileName: file.name,
        rawPayload: parsed,
        summary: {
          users: Array.isArray(candidate.users) ? candidate.users.length : 0,
          providers: Array.isArray(candidate.providers) ? candidate.providers.length : 0,
          partners: Array.isArray(candidate.partners) ? candidate.partners.length : 0,
          billboardAds: Array.isArray(candidate.billboardAds) ? candidate.billboardAds.length : 0,
          materials: Array.isArray(candidate.materials) ? candidate.materials.length : 0,
          quotes: Array.isArray(candidate.quotes) ? candidate.quotes.length : 0,
          invoices: Array.isArray(candidate.invoices) ? candidate.invoices.length : 0,
          problemRequests: Array.isArray(candidate.problemRequests) ? candidate.problemRequests.length : 0,
        },
      });
    } catch {
      setActionNotice(tx(lang, 'Impossible de lire ce fichier de sauvegarde JSON.', 'Ekoki te kotanga fichier JSON oyo.', 'Unable to read this JSON backup file.', 'Imeshindwa kusoma faili la JSON.'));
    }
  };

  const handleConfirmBackupImport = async (confirmPhrase = '') => {
    if (!pendingBackupImport) return;
    if (confirmPhrase.trim().toUpperCase() !== 'CONFIRMER') {
      setActionNotice('Tapez exactement "CONFIRMER" avant de lancer la restauration des données.');
      return;
    }
    setImportingBackup(true);
    setActionNotice(null);
    try {
      const res = await api.adminImportData(pendingBackupImport.rawPayload, true, 'CONFIRMER');
      setPendingBackupImport(null);
      setActionNotice(
        tx(
          lang,
          `Données restaurées avec succès : ${res.counts.users || 0} membres, ${res.counts.providers || 0} experts/vendeurs, ${res.counts.partners || 0} partenaires, ${res.counts.billboardAds || 0} campagnes.`,
          `Ba données ezongi malamu : ${res.counts.users || 0} basali, ${res.counts.providers || 0} experts/bateki, ${res.counts.partners || 0} partenaires, ${res.counts.billboardAds || 0} pubs.`,
          `Data successfully restored: ${res.counts.users || 0} members, ${res.counts.providers || 0} experts/sellers, ${res.counts.partners || 0} partners, ${res.counts.billboardAds || 0} campaigns.`,
          `Data imerejeshwa kikamilifu.`
        )
      );
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, "Erreur lors de l'importation des données.", 'Libunga na kokotisa ba données.', 'Error importing data.', 'Hitilafu ya kuingiza data.'));
    } finally {
      setImportingBackup(false);
    }
  };

  return {
    backupMeta,
    loadingBackups,
    creatingBackup,
    confirmRestoreFilename,
    setConfirmRestoreFilename,
    restoringFilename,
    backupFeedback,
    bossAlertsData,
    loadingBossAlerts,
    testingBossChannels,
    blockingAlertIp,
    bossAlertFeedback,
    recoveryQuestionDraft,
    setRecoveryQuestionDraft,
    recoveryAnswerDraft,
    setRecoveryAnswerDraft,
    savingRecovery2fa,
    bossEmailSettings,
    bossEmailKeyDraft,
    setBossEmailKeyDraft,
    bossEmailFromDraft,
    setBossEmailFromDraft,
    savingBossEmailSettings,
    testingBossEmailSettings,
    bossEmailFeedback,
    importBackupInputRef,
    exportingBackup,
    importingBackup,
    pendingBackupImport,
    setPendingBackupImport,
    verifyRefInput,
    setVerifyRefInput,
    verifyRefResult,
    verifyingRef,
    firestoreBlockedAttempts,
    setFirestoreBlockedAttempts,
    firestoreAbonnements,
    setFirestoreAbonnements,
    firestorePaiementsRecus,
    setFirestorePaiementsRecus,
    firestoreReclamations,
    setFirestoreReclamations,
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
    firebaseVerificationReport,
    setFirebaseVerificationReport,
    firebaseReadinessBanner,
    setFirebaseReadinessBanner,
    refreshBackupsList,
    refreshBossAlerts,
    handleTestBossChannels,
    handleCreateManualBackup,
    handleDownloadBackupFile,
    handleConfirmRestoreBackup,
    handleBlockIpFromBossAlert,
    handleSave2faRecovery,
    handleSaveBossEmailSettings,
    handleTestBossEmailSettings,
    handleVerifyReference,
    handleReviewBlockedAttempt,
    handleCheckFirebaseReadiness,
    handleSearchReclamation,
    handleResolveReclamation,
    handleSavePaiementRecu,
    handleExportAllData,
    handleSelectBackupFile,
    handleConfirmBackupImport,
  };
}
