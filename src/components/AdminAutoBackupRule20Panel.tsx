import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cloud,
  Database,
  HardDrive,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  evaluateRule20BackupHealth,
  RULE20_AUTO_OPTIONS_SPEC,
  RULE20_FIVE_SCOPES_SPEC,
  RULE20_RETENTION_POLICY,
  type BackupFirestoreStats,
  type BackupStorageInventoryStats,
  type PlatformBackupRecord,
} from '../lib/backupModel.ts';
import { runBossReadOnlyBackupAndInventory } from '../lib/bossBackupAudit.ts';
import {
  ensureAdminFirebaseSession,
  subscribeFirebaseAdminAuth,
} from '../lib/firebase.ts';
import {
  getClientCodeVersionBackupMeta,
  isCloudBackupSessionReady,
  listCloudBackupsFromFirestore,
  saveBackupToFirestoreAndVerify,
  verifyCloudBackupExistenceReal,
} from '../lib/firestoreBackupService.ts';

interface AdminAutoBackupRule20PanelProps {
  refreshNonce?: number;
  onBackupCreated?: () => Promise<void> | void;
}

const AUTO_24H_SESSION_LOCK_KEY = 'nayopro_r20_auto24h_last_attempt_ms';
const AUTO_24H_RETRY_COOLDOWN_MS = 10 * 60 * 1000;

function formatDateTimeFR(iso?: string | null): string {
  if (!iso) return 'Aucune';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatAgeHuman(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return 'jamais';
  if (hours < 1) {
    const mins = Math.max(1, Math.round(hours * 60));
    return `il y a ${mins} min`;
  }
  if (hours < 48) {
    return `il y a ${hours.toFixed(1).replace('.0', '')} h`;
  }
  const days = (hours / 24).toFixed(1).replace('.0', '');
  return `il y a ${days} j (${Math.round(hours)} h)`;
}

function formatBytesHuman(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Ko';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

function normalizeKey(raw: string): string {
  return String(raw || '')
    .replace(/\.json$/i, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .toLowerCase();
}

export const AdminAutoBackupRule20Panel: React.FC<AdminAutoBackupRule20PanelProps> = ({
  refreshNonce = 0,
  onBackupCreated,
}) => {
  const [serverBackups, setServerBackups] = useState<PlatformBackupRecord[]>([]);
  const [cloudBackups, setCloudBackups] = useState<PlatformBackupRecord[]>([]);
  const [cloudSessionReady, setCloudSessionReady] = useState<boolean>(false);
  const [loadedOnce, setLoadedOnce] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [verifying, setVerifying] = useState<boolean>(false);
  const [creatingComplete, setCreatingComplete] = useState<boolean>(false);
  const [autoRunning, setAutoRunning] = useState<boolean>(false);
  const [connectingCloud, setConnectingCloud] = useState<boolean>(false);
  const [progressStep, setProgressStep] = useState<string>('');
  const [liveCheckSummary, setLiveCheckSummary] = useState<{
    kind: 'ok' | 'warn' | 'err';
    checkedAtIso: string;
    message: string;
  } | null>(null);
  const [actionBanner, setActionBanner] = useState<{
    kind: 'ok' | 'warn' | 'err';
    title: string;
    detail: string;
  } | null>(null);

  const autoAttemptedRef = useRef<boolean>(false);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      const [srvRes, fsReady] = await Promise.all([
        api.adminListBackups(),
        isCloudBackupSessionReady(),
      ]);
      setServerBackups(Array.isArray(srvRes.backups) ? srvRes.backups : []);
      setCloudSessionReady(fsReady);
      if (fsReady) {
        const cloudRes = await listCloudBackupsFromFirestore();
        setCloudBackups(cloudRes.backups || []);
      } else {
        setCloudBackups([]);
      }
      setLoadedOnce(true);
    } catch {
      setLoadedOnce(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot, refreshNonce]);

  useEffect(() => {
    const unsub = subscribeFirebaseAdminAuth((_user, isAdmin) => {
      setCloudSessionReady(isAdmin);
      if (isAdmin) {
        void loadSnapshot();
      }
    });
    return () => unsub();
  }, [loadSnapshot]);

  const unifiedBackups = useMemo<PlatformBackupRecord[]>(() => {
    const byKey = new Map<string, PlatformBackupRecord>();
    for (const s of serverBackups) {
      byKey.set(normalizeKey(s.cloudDocId || s.filename || s.id), { ...s });
    }
    for (const c of cloudBackups) {
      const key = normalizeKey(c.cloudDocId || c.filename || c.id);
      const existing = byKey.get(key);
      if (existing) {
        byKey.set(key, {
          ...existing,
          ...c,
          storageLayer:
            existing.status === 'reussie' && existing.liveExistenceStatus !== 'introuvable_alerte'
              ? 'serveur_et_cloud'
              : 'firestore_cloud',
          cloudDocId: c.cloudDocId || c.id,
          cloudVerifiedAt: c.cloudVerifiedAt || c.verifiedAt,
        });
      } else {
        byKey.set(key, { ...c, storageLayer: 'firestore_cloud' });
      }
    }
    return Array.from(byKey.values()).sort(
      (a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
    );
  }, [serverBackups, cloudBackups]);

  const health = useMemo(() => evaluateRule20BackupHealth(unifiedBackups), [unifiedBackups]);

  // Option gratuite sans config externe : déclenchement automatique à la connexion Admin si dernière sauvegarde permanente vérifiée > 24 h
  useEffect(() => {
    if (!loadedOnce || !cloudSessionReady || !health.auto24hDueNow) return;
    if (autoAttemptedRef.current || autoRunning || creatingComplete) return;

    try {
      const lastAttemptRaw =
        typeof window !== 'undefined'
          ? window.sessionStorage.getItem(AUTO_24H_SESSION_LOCK_KEY)
          : null;
      const lastAttemptMs = lastAttemptRaw ? Number(lastAttemptRaw) : 0;
      if (lastAttemptMs > 0 && Date.now() - lastAttemptMs < AUTO_24H_RETRY_COOLDOWN_MS) {
        return;
      }
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem(AUTO_24H_SESSION_LOCK_KEY, String(Date.now()));
      }
    } catch {
      // sessionStorage indisponible : la ref locale protège déjà contre tout doublon
    }

    autoAttemptedRef.current = true;
    setAutoRunning(true);
    setProgressStep('Automatique (> 24 h) : création de la sauvegarde datée permanente…');

    (async () => {
      try {
        const created = await api.adminCreateVaultBackup('AUTO_CONNEXION_ADMIN_24H');
        const rec = created.backup || created;
        if (!rec.verified || rec.status !== 'reussie') {
          setActionBanner({
            kind: 'err',
            title: 'Sauvegarde automatique (> 24 h) non confirmée',
            detail:
              rec.failureReason ||
              'La vérification serveur a échoué ; aucune réussite n’est annoncée.',
          });
          return;
        }
        const codeMeta = getClientCodeVersionBackupMeta();
        const cloudRes = await saveBackupToFirestoreAndVerify(rec, created.sanitizedPayload, {
          scopesCovered: ['backend', 'parametres', 'code_manifeste'],
          codeVersionMeta: codeMeta,
        });
        if (cloudRes.ok && cloudRes.verified && cloudRes.cloudDocId) {
          await api
            .adminMarkBackupCloudSynced(rec.filename, cloudRes.cloudDocId, cloudRes.cloudVerifiedAt)
            .catch(() => {});
          setActionBanner({
            kind: 'ok',
            title: 'Sauvegarde automatique connexion Admin (> 24 h) vérifiée dans Firestore',
            detail: `Document permanent sauvegardes_admin/${cloudRes.cloudDocId} créé, relu et vérifié (${rec.counts.membres} comptes, ${rec.counts.publicites} pubs, ${rec.counts.paiements} paiements, ${rec.counts.historiques} historiques · code ${codeMeta.stableVersionId}). Prochain déclenchement automatique dans 24 h.`,
          });
          await loadSnapshot();
          if (onBackupCreated) await onBackupCreated();
        } else {
          setActionBanner({
            kind: 'warn',
            title: 'Sauvegarde automatique (> 24 h) non répliquée dans Firestore',
            detail:
              cloudRes.reason ||
              'Impossible d’écrire ou relire la sauvegarde permanente dans sauvegardes_admin.',
          });
        }
      } catch (err) {
        setActionBanner({
          kind: 'err',
          title: 'Échec de la sauvegarde automatique (> 24 h)',
          detail:
            err instanceof Error
              ? err.message
              : 'La sauvegarde automatique n’a pas pu être créée ni vérifiée.',
        });
      } finally {
        setAutoRunning(false);
        setProgressStep('');
      }
    })();
  }, [loadedOnce, cloudSessionReady, health.auto24hDueNow, autoRunning, creatingComplete, loadSnapshot, onBackupCreated]);

  const handleConnectGoogleBoss = async () => {
    if (connectingCloud) return;
    setConnectingCloud(true);
    setActionBanner(null);
    try {
      await ensureAdminFirebaseSession({
        interactive: true,
        preferPopupImmediately: true,
        forceTokenRefresh: true,
      });
      setCloudSessionReady(true);
      await loadSnapshot();
      if (onBackupCreated) await onBackupCreated();
    } catch (err) {
      setActionBanner({
        kind: 'err',
        title: 'Session Google Boss Firebase non ouverte',
        detail:
          err instanceof Error
            ? err.message
            : 'Connectez le compte Google Boss pour activer la sauvegarde permanente Firestore.',
      });
    } finally {
      setConnectingCloud(false);
    }
  };

  const handleManualProtectedCompleteBackup = async () => {
    if (creatingComplete || autoRunning) return;
    setCreatingComplete(true);
    setActionBanner(null);
    setProgressStep('1/4 Vérification session Boss Google Firebase…');
    try {
      await ensureAdminFirebaseSession({
        interactive: true,
        preferPopupImmediately: true,
        forceTokenRefresh: true,
      });
      setCloudSessionReady(true);

      setProgressStep('2/4 Sauvegarde backend datée + paramètres (0 secret)…');
      const backendCreated = await api.adminCreateVaultBackup('MANUEL_R20_COMPLET');
      const rec = backendCreated.backup || backendCreated;
      if (!rec.verified || rec.status !== 'reussie') {
        throw new Error(
          rec.failureReason || 'La vérification de la sauvegarde backend a échoué.'
        );
      }

      let firestoreStats: BackupFirestoreStats | undefined;
      let storageStats: BackupStorageInventoryStats | undefined;
      let fullPayload: Record<string, unknown> = { ...backendCreated.sanitizedPayload };
      const scopesCovered: string[] = ['backend', 'parametres', 'code_manifeste'];

      setProgressStep('3/4 Scan Firestore (64 collections) + Inventaire Storage…');
      try {
        const auditReport = await runBossReadOnlyBackupAndInventory((step) => {
          setProgressStep(`3/4 ${step}`);
        });
        firestoreStats = {
          collectionsScanned: auditReport.proofs.totalCollectionsScanned,
          nonEmptyCollections: auditReport.proofs.nonEmptyCollectionsCount,
          totalDocuments: auditReport.proofs.totalFirestoreDocuments,
          failedCollections: auditReport.proofs.failedCollectionsCount,
        };
        storageStats = {
          totalFiles: auditReport.proofs.totalStorageFiles,
          totalBytes: auditReport.proofs.totalStorageBytes,
          copyType: 'inventaire_uniquement',
        };
        scopesCovered.unshift('firestore', 'storage_inventaire');
        fullPayload = {
          ...backendCreated.sanitizedPayload,
          _rule20CompleteArchive: {
            version: 1,
            createdAt: auditReport.meta.generatedAtIso,
            firestoreProofs: auditReport.proofs,
            firestoreCollections: auditReport.firestore.collections,
            storageInventoryOnly: auditReport.storage.files,
            storageNotes: auditReport.storage.notes,
            codeVersionMeta: getClientCodeVersionBackupMeta(),
          },
        };
      } catch (scanErr) {
        setActionBanner({
          kind: 'warn',
          title: 'Scan Firestore/Storage partiel — archivage backend + paramètres poursuivi',
          detail:
            scanErr instanceof Error
              ? scanErr.message
              : 'Le scan complet des 64 collections n’a pas abouti ; les données backend sont sauvegardées.',
        });
      }

      setProgressStep('4/4 Écriture permanente Firestore sauvegardes_admin + relecture de preuve…');
      const codeMeta = getClientCodeVersionBackupMeta();
      const cloudRes = await saveBackupToFirestoreAndVerify(rec, fullPayload, {
        scopesCovered,
        firestoreStats,
        storageStats,
        codeVersionMeta: codeMeta,
      });

      if (!cloudRes.ok || !cloudRes.verified || !cloudRes.cloudDocId) {
        setActionBanner({
          kind: 'err',
          title: 'Sauvegarde permanente Firestore NON confirmée',
          detail:
            cloudRes.reason ||
            'La relecture de preuve depuis Firestore a échoué. Aucune réussite permanente n’est annoncée.',
        });
        await loadSnapshot();
        if (onBackupCreated) await onBackupCreated();
        return;
      }

      await api
        .adminMarkBackupCloudSynced(rec.filename, cloudRes.cloudDocId, cloudRes.cloudVerifiedAt)
        .catch(() => {});

      const fsDetail = firestoreStats
        ? ` · Firestore : ${firestoreStats.collectionsScanned} collections / ${firestoreStats.totalDocuments} docs`
        : '';
      const stDetail = storageStats
        ? ` · Storage (inventaire seul) : ${storageStats.totalFiles} fichiers (${formatBytesHuman(storageStats.totalBytes)})`
        : '';

      setActionBanner({
        kind: 'ok',
        title: 'Sauvegarde datée protégée créée, relue et confirmée dans Firestore permanent',
        detail: `Emplacement permanent : sauvegardes_admin/${cloudRes.cloudDocId} (${formatBytesHuman(cloudRes.sizeBytes || rec.sizeBytes)}${cloudRes.chunkCount ? ` · ${cloudRes.chunkCount} bloc(s)` : ''}). Contenu vérifié : ${rec.counts.membres} comptes, ${rec.counts.publicites} pubs, ${rec.counts.paiements} paiements, ${rec.counts.historiques} historiques${fsDetail}${stDetail} · Code ${codeMeta.stableVersionId}. Jamais écrasée par les sauvegardes suivantes.`,
      });

      await loadSnapshot();
      if (onBackupCreated) await onBackupCreated();
    } catch (err) {
      setActionBanner({
        kind: 'err',
        title: 'Échec de la sauvegarde datée protégée',
        detail:
          err instanceof Error
            ? err.message
            : 'La sauvegarde n’a pas pu être créée ni vérifiée.',
      });
    } finally {
      setCreatingComplete(false);
      setProgressStep('');
    }
  };

  const handleVerifyExistenceNow = async () => {
    if (verifying) return;
    setVerifying(true);
    try {
      const srvCheck = await api.adminVerifyAllServerBackups();
      setServerBackups(srvCheck.backups || []);
      let cloudMsg = 'Session Google Boss Firebase non connectée (Firestore non revérifié).';
      let cloudAlert = false;

      if (cloudSessionReady) {
        const listRes = await listCloudBackupsFromFirestore();
        const cloudList = listRes.backups || [];
        if (cloudList.length === 0) {
          setCloudBackups([]);
          cloudMsg = '0 sauvegarde permanente trouvée dans Firestore sauvegardes_admin.';
          cloudAlert = true;
        } else {
          const latestCloud = cloudList[0];
          const liveProof = await verifyCloudBackupExistenceReal(latestCloud.cloudDocId || latestCloud.id);
          const updatedCloud = cloudList.map((item, idx) =>
            idx === 0
              ? {
                  ...item,
                  verified: liveProof.exists && liveProof.verified,
                  status: liveProof.exists && liveProof.verified ? ('reussie' as const) : ('echouee' as const),
                  liveExistenceStatus:
                    liveProof.exists && liveProof.verified
                      ? ('verifie_reel' as const)
                      : ('introuvable_alerte' as const),
                  liveExistenceCheckedAt: liveProof.checkedAt,
                  liveExistenceNote: liveProof.note,
                  failureReason: liveProof.exists && liveProof.verified ? undefined : liveProof.note,
                }
              : item
          );
          setCloudBackups(updatedCloud);
          cloudMsg = liveProof.note;
          cloudAlert = !(liveProof.exists && liveProof.verified);
        }
      }

      const hasAnyAlert = srvCheck.alertCount > 0 || cloudAlert;
      setLiveCheckSummary({
        kind: hasAnyAlert ? 'warn' : 'ok',
        checkedAtIso: srvCheck.checkedAtIso,
        message: `Serveur (${srvCheck.backupDirName}) : ${srvCheck.verifiedCount}/${srvCheck.totalChecked} fichier(s) relu(s), ${srvCheck.alertCount} alerte(s). Cloud Firestore : ${cloudMsg}`,
      });
    } catch (err) {
      setLiveCheckSummary({
        kind: 'err',
        checkedAtIso: new Date().toISOString(),
        message:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la vérification réelle des sauvegardes.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const latestToDisplay = health.lastVerifiedPermanentBackup || health.lastVerifiedBackup || health.lastBackupAny;

  return (
    <div className="space-y-5">
      {/* ALERTE VISIBLE > 48 H ET ALERTES D'INTÉGRITÉ (RÈGLE 20 #5) */}
      {loadedOnce && (health.alert48hActive || health.alert48hPermanentActive || health.missingOrAlertCount > 0) && (
        <div className="space-y-2.5">
          {health.alert48hActive && (
            <div
              role="alert"
              className="rounded-2xl bg-red-600 text-white p-4 shadow-lg border-2 border-red-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-6 h-6 text-amber-300 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm space-y-0.5">
                  <div className="font-black uppercase tracking-wide">
                    ALERTE SAUVEGARDE (&gt; 48 H) : Aucune sauvegarde vérifiée depuis plus de 48 heures
                  </div>
                  <p className="text-red-100 leading-relaxed">
                    Dernière sauvegarde vérifiée :{' '}
                    <strong>
                      {health.lastVerifiedBackup
                        ? `${formatDateTimeFR(health.lastVerifiedBackup.createdAt)} (${formatAgeHuman(health.ageHoursLatestVerified)})`
                        : 'AUCUNE SAUVEGARDE VÉRIFIÉE'}
                    </strong>
                    . Créez immédiatement une sauvegarde datée et vérifiée dans Firestore permanent.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleManualProtectedCompleteBackup()}
                disabled={creatingComplete || autoRunning}
                className="px-4 py-2 rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] font-black text-xs shrink-0 disabled:opacity-60 cursor-pointer"
              >
                {creatingComplete ? 'Sauvegarde…' : 'Sauvegarder maintenant'}
              </button>
            </div>
          )}

          {!health.alert48hActive && health.alert48hPermanentActive && (
            <div
              role="alert"
              className="rounded-2xl bg-amber-50 border-2 border-amber-400 text-amber-950 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm space-y-0.5">
                  <div className="font-black text-amber-950">
                    ALERTE PERMANENCE (&gt; 48 H) : Aucune sauvegarde permanente vérifiée dans Firestore (sauvegardes_admin) depuis plus de 48 h
                  </div>
                  <p className="text-amber-900 leading-relaxed">
                    Les sauvegardes locales de l’atelier ne survivent pas aux déploiements sur <strong>nayopro.pro</strong>.{' '}
                    {cloudSessionReady
                      ? 'Cliquez sur le bouton pour archiver immédiatement une copie permanente vérifiée dans Firestore.'
                      : 'Connectez la session Google Boss Firebase pour vérifier et créer la copie permanente Firestore.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  void (cloudSessionReady
                    ? handleManualProtectedCompleteBackup()
                    : handleConnectGoogleBoss())
                }
                disabled={creatingComplete || connectingCloud || autoRunning}
                className="px-4 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0B2A63] text-[#FFC107] font-black text-xs shrink-0 disabled:opacity-60 cursor-pointer"
              >
                {cloudSessionReady
                  ? creatingComplete
                    ? 'Archivage…'
                    : 'Créer la copie permanente Firestore'
                  : connectingCloud
                    ? 'Connexion…'
                    : 'Connecter Google Boss (Firestore)'}
              </button>
            </div>
          )}

          {health.missingOrAlertCount > 0 && (
            <div
              role="alert"
              className="rounded-2xl bg-red-50 border-2 border-red-300 text-red-950 p-3.5 flex items-start gap-2.5 text-xs"
            >
              <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-black">
                  ALERTE INTÉGRITÉ : {health.missingOrAlertCount} sauvegarde(s) annoncée(s) mais introuvable(s) ou non vérifiée(s).
                </span>{' '}
                Aucune sauvegarde introuvable n’est comptée comme réussie. Consultez la liste détaillée ci-dessous.
              </div>
            </div>
          )}
        </div>
      )}

      {/* BLOC PRINCIPAL RÈGLE 20 */}
      <div className="bg-white rounded-3xl border-2 border-[#0A2A5E] shadow-md overflow-hidden">
        <div className="bg-gradient-to-r from-[#071A3E] via-[#0B265B] to-[#0E3A85] text-white p-5 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#FFC107] text-[#071A3E] text-[10px] font-black uppercase">
                  <Lock className="w-3 h-3" /> Règle 20 · Boss uniquement · Jamais écrasée
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-300/40 text-emerald-200 text-[10px] font-bold">
                  <Clock className="w-3 h-3" /> Automatique gratuit &gt; 24 h actif
                </span>
              </div>
              <h2 className="font-display font-black text-lg sm:text-xl flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#00C2A8] shrink-0" />
                <span>SAUVEGARDE AUTOMATIQUE &amp; COMPLÈTE (5 PÉRIMÈTRES)</span>
              </h2>
              <p className="text-xs text-slate-200 leading-relaxed max-w-3xl">
                Sauvegardes datées, séparées des données actives et vérifiées par relecture réelle dans{' '}
                <strong className="text-[#FFC107] font-mono">sauvegardes_admin</strong> (visible sur <strong>nayopro.pro</strong> publié). Couverture honnête : Firestore, Storage (inventaire), Backend, Paramètres et Code.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleManualProtectedCompleteBackup()}
                disabled={creatingComplete || autoRunning}
                className="px-4 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-black text-xs sm:text-sm shadow-lg inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {creatingComplete || autoRunning ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Database className="w-4 h-4" />
                )}
                {creatingComplete
                  ? 'Sauvegarde 5 périmètres…'
                  : autoRunning
                    ? 'Sauvegarde auto (> 24 h)…'
                    : 'Sauvegarder les 5 périmètres (Firestore permanent)'}
              </button>
              <button
                type="button"
                onClick={() => void handleVerifyExistenceNow()}
                disabled={verifying || loading}
                className="px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${verifying ? 'animate-spin' : ''}`} />
                {verifying ? 'Vérification…' : 'Revérifier existence réelle'}
              </button>
            </div>
          </div>

          {progressStep && (
            <div className="rounded-xl bg-white/10 border border-white/20 px-3.5 py-2 text-xs text-cyan-200 font-semibold flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>{progressStep}</span>
            </div>
          )}

          {/* Carte Dernière Sauvegarde & Vérification d'existence réelle */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 pt-2 border-t border-white/15 text-xs">
            <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 space-y-1">
              <div className="text-[10px] font-black uppercase text-blue-200">
                Dernière sauvegarde vérifiée (toutes couches)
              </div>
              {latestToDisplay ? (
                <>
                  <div className="font-bold text-white flex flex-wrap items-center gap-1.5">
                    {latestToDisplay.verified &&
                    latestToDisplay.status === 'reussie' &&
                    latestToDisplay.liveExistenceStatus !== 'introuvable_alerte' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500 text-slate-950 text-[10px] font-black">
                        <CheckCircle2 className="w-3 h-3" /> VÉRIFIÉE
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-500 text-white text-[10px] font-black">
                        <XCircle className="w-3 h-3" /> NON VÉRIFIÉE / ALERTE
                      </span>
                    )}
                    <span>{formatDateTimeFR(latestToDisplay.createdAt)}</span>
                  </div>
                  <div className="text-[11px] text-blue-100">
                    Emplacement :{' '}
                    <strong>
                      {latestToDisplay.storageLayer === 'serveur_et_cloud'
                        ? 'Firestore permanent (sauvegardes_admin) + Serveur'
                        : latestToDisplay.storageLayer === 'firestore_cloud'
                          ? 'Firestore permanent (sauvegardes_admin)'
                          : 'Serveur local atelier (temporaire sur site publié)'}
                    </strong>
                  </div>
                  <div className="text-[11px] text-slate-200">
                    Contenu chiffré : <strong>{latestToDisplay.counts.membres}</strong> comptes ·{' '}
                    <strong>{latestToDisplay.counts.publicites}</strong> pubs ·{' '}
                    <strong>{latestToDisplay.counts.paiements}</strong> paiements ·{' '}
                    <strong>{latestToDisplay.counts.historiques}</strong> historiques
                    {latestToDisplay.firestoreStats
                      ? ` · ${latestToDisplay.firestoreStats.totalDocuments} docs Firestore`
                      : ''}
                    {latestToDisplay.storageStats
                      ? ` · ${latestToDisplay.storageStats.totalFiles} fichiers Storage (${formatBytesHuman(latestToDisplay.storageStats.totalBytes)})`
                      : ''}
                  </div>
                </>
              ) : (
                <div className="font-bold text-amber-200">
                  Aucune sauvegarde vérifiée trouvée ici pour le moment.
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 space-y-1">
              <div className="text-[10px] font-black uppercase text-blue-200">
                Permanence Firestore (nayopro.pro publié)
              </div>
              <div className="font-bold text-white flex items-center gap-1.5">
                <Cloud className="w-4 h-4 text-[#00C2A8]" />
                <span>
                  {health.verifiedPermanentCount} sauvegarde(s) permanente(s) vérifiée(s)
                </span>
              </div>
              <div className="text-[11px] text-blue-100">
                Dernière copie Cloud :{' '}
                <strong>
                  {health.lastVerifiedPermanentBackup
                    ? `${formatDateTimeFR(health.lastVerifiedPermanentBackup.createdAt)} (${formatAgeHuman(health.ageHoursPermanentVerified)})`
                    : cloudSessionReady
                      ? '0 dans sauvegardes_admin'
                      : 'Session Google Boss non connectée'}
                </strong>
              </div>
              <div className="text-[11px] text-slate-300">
                Alerte 48 h :{' '}
                <strong className={health.alert48hPermanentActive ? 'text-amber-300' : 'text-emerald-300'}>
                  {health.alert48hPermanentActive ? 'DÉCLENCHÉE (> 48 h sans copie permanente)' : 'OK (< 48 h)'}
                </strong>
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 space-y-1">
              <div className="text-[10px] font-black uppercase text-blue-200">
                Automatique gratuit (&gt; 24 h connexion Admin)
              </div>
              <div className="font-bold text-emerald-200">
                {autoRunning
                  ? 'Exécution automatique en cours…'
                  : cloudSessionReady
                    ? health.auto24hDueNow
                      ? 'Prêt à se déclencher (> 24 h écoulées)'
                      : 'À jour (< 24 h)'
                    : 'Actif dès connexion Google Boss Firebase'}
              </div>
              <div className="text-[11px] text-blue-100">
                Prochain déclenchement prévu :{' '}
                <strong>
                  {health.nextAuto24hEligibleAtIso && !health.auto24hDueNow
                    ? formatDateTimeFR(health.nextAuto24hEligibleAtIso)
                    : 'Dès la prochaine connexion Admin Boss avec Firebase actif'}
                </strong>
              </div>
              <div className="text-[10px] text-slate-300">
                Coût : 0 USD · 0 configuration externe · Options payantes non activées.
              </div>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {actionBanner && (
            <div
              className={`rounded-2xl p-4 border text-xs sm:text-sm flex items-start gap-2.5 ${
                actionBanner.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : actionBanner.kind === 'warn'
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-red-50 border-red-300 text-red-950'
              }`}
            >
              {actionBanner.kind === 'ok' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : actionBanner.kind === 'warn' ? (
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <div className="font-black">{actionBanner.title}</div>
                <div className="leading-relaxed">{actionBanner.detail}</div>
              </div>
            </div>
          )}

          {liveCheckSummary && (
            <div
              className={`rounded-2xl p-3.5 border text-xs flex items-start gap-2 ${
                liveCheckSummary.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : liveCheckSummary.kind === 'warn'
                    ? 'bg-amber-50 border-amber-200 text-amber-950'
                    : 'bg-red-50 border-red-200 text-red-950'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Vérification d’existence réelle ({formatDateTimeFR(liveCheckSummary.checkedAtIso)}) :</strong>{' '}
                {liveCheckSummary.message}
              </div>
            </div>
          )}

          {/* TABLEAU HONNÊTE DES 5 PÉRIMÈTRES */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-black text-sm sm:text-base text-[#071A3E] flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-[#00C2A8]" />
                <span>Couverture réelle des 5 périmètres (sans exagération)</span>
              </h3>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="px-3.5 py-2.5 font-black">Périmètre</th>
                    <th className="px-3.5 py-2.5 font-black">État réel</th>
                    <th className="px-3.5 py-2.5 font-black">Comment &amp; Où</th>
                    <th className="px-3.5 py-2.5 font-black">Séparé des données actives</th>
                    <th className="px-3.5 py-2.5 font-black">Limites honnêtes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {RULE20_FIVE_SCOPES_SPEC.map((scope) => (
                    <tr key={scope.id} className="align-top hover:bg-slate-50/70">
                      <td className="px-3.5 py-3 font-bold text-[#071A3E] min-w-[160px]">
                        {scope.title}
                      </td>
                      <td className="px-3.5 py-3 min-w-[150px]">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md font-bold text-[11px] border ${
                            scope.coverageKind === 'complete'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : scope.coverageKind === 'inventaire'
                                ? 'bg-amber-50 text-amber-900 border-amber-300'
                                : 'bg-blue-50 text-blue-900 border-blue-200'
                          }`}
                        >
                          {scope.coverageBadge}
                        </span>
                      </td>
                      <td className="px-3.5 py-3 text-slate-700 space-y-1 min-w-[230px]">
                        <div>{scope.howSaved}</div>
                        <div className="text-[11px] font-semibold text-[#0A2A5E]">
                          Où : {scope.whereStored}
                        </div>
                      </td>
                      <td className="px-3.5 py-3 text-slate-700 min-w-[170px]">
                        <span className="font-bold text-emerald-700">
                          {scope.separatedFromActiveData ? 'OUI' : 'NON'}
                        </span>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {scope.separationNote}
                        </div>
                      </td>
                      <td className="px-3.5 py-3 text-slate-600 text-[11px] leading-relaxed min-w-[240px]">
                        {scope.limits}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* OPTIONS AUTOMATIQUES AVEC COÛTS ET CONFIGURATIONS EXTERNES */}
          <div className="space-y-2.5">
            <h3 className="font-display font-black text-sm sm:text-base text-[#071A3E] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#00C2A8]" />
              <span>Options de sauvegarde automatique — Coûts &amp; configurations externes</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {RULE20_AUTO_OPTIONS_SPEC.map((opt) => (
                <div
                  key={opt.id}
                  className={`rounded-2xl border p-4 space-y-2 ${
                    opt.status === 'active_gratuit'
                      ? 'bg-emerald-50/60 border-emerald-300'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-black text-[#071A3E]">{opt.title}</div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                        opt.status === 'active_gratuit'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-amber-200 text-amber-950'
                      }`}
                    >
                      {opt.statusLabel}
                    </span>
                  </div>
                  <p className="text-slate-700 leading-relaxed">{opt.detail}</p>
                  <div className="space-y-1 pt-1 border-t border-slate-200/70 text-[11px]">
                    <div>
                      <strong className="text-slate-900">Coût :</strong> {opt.costLabel}
                    </div>
                    <div>
                      <strong className="text-slate-900">Configuration externe :</strong>{' '}
                      {opt.externalConfigRequired}
                    </div>
                    <div>
                      <strong className="text-slate-900">Fiabilité sans connexion :</strong>{' '}
                      {opt.reliabilityWithoutLogin}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* RÈGLE DE RÉTENTION AFFICHÉE (ZÉRO SUPPRESSION AUTOMATIQUE) */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-700 space-y-1.5">
            <div className="font-black text-[#071A3E] flex flex-wrap items-center justify-between gap-2">
              <span>Politique de rétention proposée (aucune suppression silencieuse)</span>
              <span className="px-2.5 py-0.5 rounded-md bg-[#071A3E] text-[#FFC107] text-[10px] font-black">
                {RULE20_RETENTION_POLICY.firestoreTargetCount} sauvegardes · {RULE20_RETENTION_POLICY.firestoreMinDays} jours · 0 suppression auto
              </span>
            </div>
            <p className="leading-relaxed">{RULE20_RETENTION_POLICY.summary}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
