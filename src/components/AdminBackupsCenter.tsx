import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Database,
  Download,
  HardDrive,
  Info,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  BACKUP_SCOPE_SPEC,
  type BackupCategoryCounts,
  type BackupRestorePreview,
  type PlatformBackupRecord,
} from '../lib/backupModel.ts';
import {
  ensureAdminFirebaseSession,
  subscribeFirebaseAdminAuth,
} from '../lib/firebase.ts';
import {
  isCloudBackupSessionReady,
  listCloudBackupsFromFirestore,
  loadCloudBackupPayload,
  saveBackupToFirestoreAndVerify,
} from '../lib/firestoreBackupService.ts';

interface AdminBackupsCenterProps {
  onDataChanged: () => void;
  onOverviewRefresh: () => Promise<void> | void;
  onBackupsChanged?: () => Promise<void> | void;
  refreshNonce?: number;
}

interface UnifiedBackupItem extends PlatformBackupRecord {
  hasServerCopy: boolean;
  hasCloudCopy: boolean;
}

interface PendingRestoreModalState {
  source: 'server' | 'cloud';
  item: UnifiedBackupItem;
  preview: BackupRestorePreview;
  cloudPayload?: Record<string, unknown>;
}

function formatSizeKb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Ko';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

function formatDateTimeFR(iso?: string): string {
  if (!iso) return 'Date inconnue';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function normalizeDocKey(raw: string): string {
  return String(raw || '')
    .replace(/\.json$/i, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .toLowerCase();
}

export const AdminBackupsCenter: React.FC<AdminBackupsCenterProps> = ({
  onDataChanged,
  onOverviewRefresh,
  onBackupsChanged,
  refreshNonce = 0,
}) => {
  const [serverBackups, setServerBackups] = useState<PlatformBackupRecord[]>([]);
  const [cloudBackups, setCloudBackups] = useState<PlatformBackupRecord[]>([]);
  const [currentCounts, setCurrentCounts] = useState<BackupCategoryCounts | null>(null);
  const [storageWarning, setStorageWarning] = useState<string>('');
  const [cloudSessionReady, setCloudSessionReady] = useState<boolean>(false);
  const [cloudReadError, setCloudReadError] = useState<string | null>(null);

  const [loadingList, setLoadingList] = useState<boolean>(false);
  const [connectingCloud, setConnectingCloud] = useState<boolean>(false);
  const [creatingBackup, setCreatingBackup] = useState<boolean>(false);
  const [replicatingKey, setReplicatingKey] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [loadingPreviewKey, setLoadingPreviewKey] = useState<string | null>(null);
  const [showScopeDetails, setShowScopeDetails] = useState<boolean>(false);
  const prevCloudAdminRef = useRef<boolean>(false);

  const [banner, setBanner] = useState<{
    kind: 'ok' | 'warn' | 'err';
    title: string;
    detail: string;
  } | null>(null);

  const [pendingRestore, setPendingRestore] = useState<PendingRestoreModalState | null>(null);
  const [confirmChecked, setConfirmChecked] = useState<boolean>(false);
  const [confirmOverwriteNewer, setConfirmOverwriteNewer] = useState<boolean>(false);
  const [restoring, setRestoring] = useState<boolean>(false);

  const loadAllBackups = useCallback(async () => {
    setLoadingList(true);
    try {
      const [serverRes, fsReady] = await Promise.all([
        api.adminListBackups(),
        isCloudBackupSessionReady(),
      ]);
      setServerBackups(Array.isArray(serverRes.backups) ? serverRes.backups : []);
      setCurrentCounts(serverRes.currentCounts || null);
      setStorageWarning(serverRes.storageEphemeralWarning || '');
      setCloudSessionReady(fsReady);
      prevCloudAdminRef.current = fsReady;

      const cloudRes = await listCloudBackupsFromFirestore();
      setCloudBackups(cloudRes.backups || []);
      setCloudReadError(cloudRes.available ? null : cloudRes.error || null);
    } catch (err) {
      setBanner({
        kind: 'err',
        title: 'Impossible de charger les sauvegardes',
        detail: err instanceof Error ? err.message : 'Erreur serveur lors de la lecture des sauvegardes.',
      });
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadAllBackups();
  }, [loadAllBackups, refreshNonce]);

  useEffect(() => {
    const unsubscribe = subscribeFirebaseAdminAuth((_user, isAdmin) => {
      setCloudSessionReady(isAdmin);
      if (isAdmin && !prevCloudAdminRef.current) {
        prevCloudAdminRef.current = true;
        void loadAllBackups();
      } else if (!isAdmin) {
        prevCloudAdminRef.current = false;
      }
    });
    return () => unsubscribe();
  }, [loadAllBackups]);

  const handleConnectCloudBoss = async () => {
    if (connectingCloud) return;
    setConnectingCloud(true);
    setBanner(null);
    try {
      await ensureAdminFirebaseSession({
        interactive: true,
        preferPopupImmediately: true,
        forceTokenRefresh: true,
      });
      setCloudSessionReady(true);
      prevCloudAdminRef.current = true;
      await loadAllBackups();
      setBanner({
        kind: 'ok',
        title: 'Session Google Boss Firebase active',
        detail:
          'Lecture de la collection permanente Firestore sauvegardes_admin effectuée. Les sauvegardes créées ici seront désormais enregistrées et relues dans Firestore.',
      });
    } catch (err) {
      setBanner({
        kind: 'err',
        title: 'Connexion Google Boss Firebase non effectuée',
        detail:
          err instanceof Error
            ? err.message
            : 'Impossible de connecter la session Google Boss Firebase.',
      });
    } finally {
      setConnectingCloud(false);
    }
  };

  const unifiedBackups = useMemo<UnifiedBackupItem[]>(() => {
    const byKey = new Map<string, UnifiedBackupItem>();

    for (const s of serverBackups) {
      const key = normalizeDocKey(s.cloudDocId || s.filename || s.id);
      byKey.set(key, {
        ...s,
        hasServerCopy: s.status !== 'echouee',
        hasCloudCopy: Boolean(s.cloudDocId && s.storageLayer === 'serveur_et_cloud'),
      });
    }

    for (const c of cloudBackups) {
      const key = normalizeDocKey(c.cloudDocId || c.filename || c.id);
      const existing = byKey.get(key);
      if (existing) {
        existing.hasCloudCopy = true;
        existing.cloudDocId = c.cloudDocId || c.id;
        existing.cloudVerifiedAt = c.cloudVerifiedAt || c.verifiedAt || existing.cloudVerifiedAt;
        if (existing.hasServerCopy) {
          existing.storageLayer = 'serveur_et_cloud';
        }
      } else {
        byKey.set(key, {
          ...c,
          hasServerCopy: false,
          hasCloudCopy: true,
          storageLayer: 'firestore_cloud',
        });
      }
    }

    return Array.from(byKey.values()).sort(
      (a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
    );
  }, [serverBackups, cloudBackups]);

  const handleManualBackupNow = async () => {
    if (creatingBackup) return;
    setCreatingBackup(true);
    setBanner(null);
    try {
      const created = await api.adminCreateVaultBackup();
      const rec = created.backup || created;
      if (!rec.verified || rec.status !== 'reussie') {
        setBanner({
          kind: 'err',
          title: 'Sauvegarde échouée ou incomplète',
          detail:
            rec.failureReason ||
            'La relecture de contrôle après écriture a échoué. Aucune réussite n’est confirmée.',
        });
        await loadAllBackups();
        if (onBackupsChanged) await onBackupsChanged();
        return;
      }

      const countsSummary = `${rec.counts.membres} membres (${rec.counts.photosMembres} photos), ${rec.counts.paiements} paiements, ${rec.counts.historiques} historiques, ${rec.counts.devis} devis, ${rec.counts.factures} factures, ${rec.counts.publicites} pubs`;

      // Tenter la réplication permanente vers Firestore + relecture serveur Firestore
      const cloudRes = await saveBackupToFirestoreAndVerify(rec, created.sanitizedPayload);
      if (cloudRes.ok && cloudRes.verified && cloudRes.cloudDocId) {
        try {
          await api.adminMarkBackupCloudSynced(
            rec.filename,
            cloudRes.cloudDocId,
            cloudRes.cloudVerifiedAt
          );
        } catch {
          // Non bloquant : le document Firestore permanent est déjà créé et relu
        }
        setBanner({
          kind: 'ok',
          title: 'Sauvegarde créée, relue et confirmée (Serveur + Firestore permanent)',
          detail: `${rec.filename} — ${formatSizeKb(rec.sizeBytes)} · Contenu vérifié : ${countsSummary}. Aucun mot de passe ni clé secrète inclus.`,
        });
      } else {
        setBanner({
          kind: 'warn',
          title: 'Sauvegarde serveur vérifiée — copie permanente Firestore non effectuée',
          detail: `${rec.filename} relue sur le serveur (${countsSummary}), mais la copie permanente Firestore n’a pas pu être créée : ${cloudRes.reason || 'session Google Boss Firebase inactive'}. Cliquez sur « Répliquer Firestore » dès que la session Boss Cloud est active, ou téléchargez le JSON.`,
        });
      }

      await loadAllBackups();
      if (onBackupsChanged) await onBackupsChanged();
    } catch (err) {
      setBanner({
        kind: 'err',
        title: 'Échec de la sauvegarde manuelle',
        detail:
          err instanceof Error
            ? err.message
            : 'La sauvegarde n’a pas pu être créée ni vérifiée.',
      });
      await loadAllBackups();
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleReplicateToCloud = async (item: UnifiedBackupItem) => {
    if (replicatingKey) return;
    setReplicatingKey(item.id);
    setBanner(null);
    try {
      const payloadRes = await api.adminGetVaultBackupPayload(item.filename);
      const cloudRes = await saveBackupToFirestoreAndVerify(
        payloadRes.backup,
        payloadRes.sanitizedPayload
      );
      if (!cloudRes.ok || !cloudRes.verified || !cloudRes.cloudDocId) {
        setBanner({
          kind: 'err',
          title: 'Réplication Firestore non confirmée',
          detail:
            cloudRes.reason ||
            'Impossible de relire la sauvegarde dans Firestore après écriture.',
        });
        return;
      }
      await api.adminMarkBackupCloudSynced(
        item.filename,
        cloudRes.cloudDocId,
        cloudRes.cloudVerifiedAt
      );
      setBanner({
        kind: 'ok',
        title: 'Sauvegarde répliquée et relue dans Firestore (permanent)',
        detail: `Document ${cloudRes.cloudDocId} vérifié : ${cloudRes.reReadCounts?.membres ?? item.counts.membres} membres, ${cloudRes.reReadCounts?.paiements ?? item.counts.paiements} paiements, ${cloudRes.reReadCounts?.historiques ?? item.counts.historiques} historiques.`,
      });
      await loadAllBackups();
      if (onBackupsChanged) await onBackupsChanged();
    } catch (err) {
      setBanner({
        kind: 'err',
        title: 'Échec de la réplication Firestore',
        detail: err instanceof Error ? err.message : 'Erreur lors de la réplication Cloud.',
      });
    } finally {
      setReplicatingKey(null);
    }
  };

  const handleDownloadJson = async (item: UnifiedBackupItem) => {
    if (downloadingKey) return;
    setDownloadingKey(item.id);
    setBanner(null);
    try {
      if (item.hasServerCopy) {
        await api.adminDownloadBackup(item.filename);
      } else if (item.cloudDocId) {
        const loaded = await loadCloudBackupPayload(item.cloudDocId);
        if (!loaded.ok || !loaded.payload) {
          throw new Error(loaded.error || 'Impossible de lire la sauvegarde Firestore.');
        }
        const blob = new Blob([JSON.stringify(loaded.payload, null, 2)], {
          type: 'application/json;charset=utf-8',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = item.filename.endsWith('.json') ? item.filename : `${item.filename}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      } else {
        throw new Error('Aucun fichier disponible pour téléchargement.');
      }
      setBanner({
        kind: 'ok',
        title: 'Copie locale téléchargée (sans secrets)',
        detail: `Fichier ${item.filename} téléchargé sans aucun mot de passe, hash ni clé API.`,
      });
    } catch (err) {
      setBanner({
        kind: 'err',
        title: 'Téléchargement impossible',
        detail: err instanceof Error ? err.message : 'Erreur pendant le téléchargement.',
      });
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleOpenRestorePreview = async (item: UnifiedBackupItem) => {
    if (loadingPreviewKey) return;
    setLoadingPreviewKey(item.id);
    setBanner(null);
    setConfirmChecked(false);
    try {
      if (item.hasServerCopy) {
        const res = await api.adminPreviewVaultBackup(item.filename);
        setPendingRestore({
          source: 'server',
          item,
          preview: res.preview,
        });
      } else if (item.cloudDocId) {
        const loaded = await loadCloudBackupPayload(item.cloudDocId);
        if (!loaded.ok || !loaded.payload || !loaded.counts) {
          throw new Error(loaded.error || 'Aperçu Cloud impossible.');
        }
        const liveCounts: BackupCategoryCounts = currentCounts || loaded.counts;
        setPendingRestore({
          source: 'cloud',
          item,
          cloudPayload: loaded.payload,
          preview: {
            backupId: item.cloudDocId,
            filename: item.filename,
            createdAt: item.createdAt,
            type: item.type,
            triggerLabel: item.triggerLabel,
            status: item.status,
            storageLayer: 'firestore_cloud',
            sizeBytes: item.sizeBytes,
            verified: item.verified,
            currentCounts: liveCounts,
            backupCounts: loaded.counts,
            willCreatePreRestoreBackup: true,
          },
        });
      } else {
        throw new Error('Cette sauvegarde ne contient aucune copie restaurable.');
      }
    } catch (err) {
      setBanner({
        kind: 'err',
        title: 'Aperçu de restauration impossible',
        detail: err instanceof Error ? err.message : 'Erreur lors de la préparation de l’aperçu.',
      });
    } finally {
      setLoadingPreviewKey(null);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || !confirmChecked || restoring) return;
    const hasNewer = Boolean(pendingRestore.preview.rule27Diff?.hasNewerData);
    if (hasNewer && !confirmOverwriteNewer) return;
    setRestoring(true);
    setBanner(null);
    try {
      const result =
        pendingRestore.source === 'server'
          ? await api.adminRestoreVaultBackup(pendingRestore.item.filename, true, confirmOverwriteNewer)
          : await api.adminRestoreCloudBackup(
              pendingRestore.cloudPayload || {},
              pendingRestore.item.cloudDocId || pendingRestore.item.filename,
              true,
              confirmOverwriteNewer,
              pendingRestore.preview.createdAt
            );

      setPendingRestore(null);
      setConfirmChecked(false);
      setConfirmOverwriteNewer(false);
      setBanner({
        kind: result.verified ? 'ok' : 'warn',
        title: result.verified
          ? 'Restauration contrôlée réussie et vérifiée'
          : 'Restauration effectuée avec remarques de contrôle',
        detail: `Restauré depuis ${result.restoredFrom}. Sauvegarde automatique de sécurité créée juste avant : ${result.preRestoreBackup.filename}. Base actuelle : ${result.afterCounts.membres} membres, ${result.afterCounts.paiements} paiements, ${result.afterCounts.historiques} historiques.${
          result.verificationNotes && result.verificationNotes.length > 0
            ? ` Remarques : ${result.verificationNotes.join(' ; ')}.`
            : ''
        }`,
      });
      await loadAllBackups();
      if (onBackupsChanged) await onBackupsChanged();
      await onOverviewRefresh();
      onDataChanged();
    } catch (err) {
      setBanner({
        kind: 'err',
        title: 'Restauration annulée ou échouée',
        detail:
          err instanceof Error
            ? err.message
            : 'La restauration a échoué. Les données actuelles n’ont pas été altérées.',
      });
    } finally {
      setRestoring(false);
    }
  };

  const renderStatusBadge = (item: UnifiedBackupItem) => {
    if (item.liveExistenceStatus === 'introuvable_alerte') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-red-800 bg-red-100 border border-red-300 px-2.5 py-1 rounded-lg">
          <XCircle className="w-3.5 h-3.5" />
          ALERTE : Introuvable / Non vérifiée
        </span>
      );
    }
    if (item.status === 'reussie' && item.verified) {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Réussie (relue)
        </span>
      );
    }
    if (item.status === 'incomplete') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
          <AlertTriangle className="w-3.5 h-3.5" />
          Incomplète
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700 bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg">
        <XCircle className="w-3.5 h-3.5" />
        Échouée
      </span>
    );
  };

  const renderStorageBadge = (item: UnifiedBackupItem) => {
    if (item.hasServerCopy && item.hasCloudCopy) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
          <Cloud className="w-3 h-3" />
          Serveur + Firestore (Permanent)
        </span>
      );
    }
    if (item.hasCloudCopy) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
          <Cloud className="w-3 h-3" />
          Firestore Cloud (Permanent)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
        <HardDrive className="w-3 h-3" />
        Serveur local (temporaire)
      </span>
    );
  };

  const previewRows = useMemo(() => {
    if (!pendingRestore) return [];
    const cur = pendingRestore.preview.currentCounts;
    const bak = pendingRestore.preview.backupCounts;
    return [
      { label: 'Inscriptions (membres)', current: cur.membres, backup: bak.membres },
      { label: 'Profils prestataires / entreprises', current: cur.providers, backup: bak.providers },
      { label: 'Photos de profil conservées', current: cur.photosMembres, backup: bak.photosMembres },
      { label: 'Paiements (abonnements + employés)', current: cur.paiements, backup: bak.paiements },
      { label: 'Historiques (logs, traçabilité, appels, avis)', current: cur.historiques, backup: bak.historiques },
      { label: 'Devis', current: cur.devis, backup: bak.devis },
      { label: 'Factures', current: cur.factures, backup: bak.factures },
      { label: 'Commandes', current: cur.commandes, backup: bak.commandes },
      { label: 'Publicités panneau', current: cur.publicites, backup: bak.publicites },
    ];
  }, [pendingRestore]);

  return (
    <div className="space-y-5">
      {/* En-tête + Bouton Sauvegarder maintenant */}
      <div className="bg-gradient-to-br from-[#071A3E] via-[#0B2A63] to-[#0E3A85] text-white rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-[#D4AF37]" />
            </div>
            <div>
              <h2 className="font-display font-black text-lg sm:text-xl tracking-tight">
                CENTRE DE SAUVEGARDES VÉRIFIÉES (ADMIN)
              </h2>
              <p className="text-xs sm:text-sm text-blue-100 leading-relaxed mt-1">
                Sauvegarde manuelle en un clic, sauvegardes automatiques sur événements clés et restauration contrôlée avec aperçu obligatoire. Aucune réussite affichée sans relecture prouvée.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleManualBackupNow()}
              disabled={creatingBackup}
              className="px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#c59f2c] text-[#071A3E] font-black text-xs sm:text-sm shadow-lg flex items-center gap-2 disabled:opacity-60 transition cursor-pointer"
            >
              {creatingBackup ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Database className="w-4 h-4" />
              )}
              {creatingBackup ? 'Création et relecture…' : 'Sauvegarder maintenant'}
            </button>
            {!cloudSessionReady && (
              <button
                type="button"
                onClick={() => void handleConnectCloudBoss()}
                disabled={connectingCloud}
                className="px-3.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 transition cursor-pointer"
              >
                {connectingCloud ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Cloud className="w-3.5 h-3.5" />
                )}
                {connectingCloud ? 'Connexion…' : 'Connecter Google Boss (Firestore)'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadAllBackups()}
              disabled={loadingList}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
          </div>
        </div>

        {/* Compteurs temps réel de la base vivante */}
        {currentCounts && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2 border-t border-white/15">
            <div className="bg-white/10 rounded-xl px-3 py-2">
              <div className="text-[11px] text-blue-200">Membres actifs</div>
              <div className="text-lg font-black">{currentCounts.membres}</div>
              <div className="text-[10px] text-blue-200/80">{currentCounts.photosMembres} photos</div>
            </div>
            <div className="bg-white/10 rounded-xl px-3 py-2">
              <div className="text-[11px] text-blue-200">Paiements</div>
              <div className="text-lg font-black">{currentCounts.paiements}</div>
              <div className="text-[10px] text-blue-200/80">abonn. + employés</div>
            </div>
            <div className="bg-white/10 rounded-xl px-3 py-2">
              <div className="text-[11px] text-blue-200">Historiques</div>
              <div className="text-lg font-black">{currentCounts.historiques}</div>
              <div className="text-[10px] text-blue-200/80">logs, appels, avis</div>
            </div>
            <div className="bg-white/10 rounded-xl px-3 py-2">
              <div className="text-[11px] text-blue-200">Devis & Factures</div>
              <div className="text-lg font-black">{currentCounts.devis + currentCounts.factures}</div>
              <div className="text-[10px] text-blue-200/80">
                {currentCounts.devis} devis · {currentCounts.factures} fact.
              </div>
            </div>
            <div className="bg-white/10 rounded-xl px-3 py-2">
              <div className="text-[11px] text-blue-200">Commandes & Pubs</div>
              <div className="text-lg font-black">{currentCounts.commandes + currentCounts.publicites}</div>
              <div className="text-[10px] text-blue-200/80">
                {currentCounts.commandes} cmd · {currentCounts.publicites} pubs
              </div>
            </div>
            <div className="bg-white/10 rounded-xl px-3 py-2">
              <div className="text-[11px] text-blue-200">Stockage permanent</div>
              <div className="text-sm font-black mt-0.5 flex items-center gap-1">
                {cloudSessionReady ? (
                  <>
                    <Cloud className="w-4 h-4 text-emerald-300" />
                    <span className="text-emerald-200">Firestore prêt</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-300" />
                    <span className="text-amber-200">Local seul</span>
                  </>
                )}
              </div>
              <div className="text-[10px] text-blue-200/80">{cloudBackups.length} copies Cloud</div>
            </div>
          </div>
        )}
      </div>

      {/* Transparence sur la permanence du stockage */}
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-amber-950 space-y-1">
          <div className="font-bold">Transparence sur le stockage (application publiée) :</div>
          <p className="leading-relaxed">
            {storageWarning ||
              'Le disque du serveur applicatif peut être remis à zéro lors d’un redémarrage ou d’une republication. La réplication Cloud Firestore (collection réservée Admin sauvegardes_admin) assure une sauvegarde permanente qui survit aux republications. Vous pouvez aussi télécharger une copie JSON sans secrets sur votre appareil.'}
          </p>
          {cloudReadError && (
            <p className="text-amber-800 font-semibold pt-1">
              État Cloud Firestore : {cloudReadError}
            </p>
          )}
        </div>
      </div>

      {/* Retour d'action honnête */}
      {banner && (
        <div
          className={`rounded-2xl p-4 border flex items-start justify-between gap-3 ${
            banner.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : banner.kind === 'warn'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-red-50 border-red-300 text-red-950'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {banner.kind === 'ok' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : banner.kind === 'warn' ? (
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <div className="font-bold text-sm">{banner.title}</div>
              <div className="text-xs sm:text-sm leading-relaxed">{banner.detail}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 rounded-lg hover:bg-black/5 shrink-0 cursor-pointer"
            aria-label="Fermer le message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Périmètre exact : Inclus / Exclu / Déclencheurs automatiques */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <button
          type="button"
          onClick={() => setShowScopeDetails((v) => !v)}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 transition cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#0A2A5E]" />
            <span className="font-bold text-sm text-[#0A2A5E]">
              Périmètre exact des sauvegardes (Inclus, Exclu, Sécurité & Déclencheurs automatiques)
            </span>
          </div>
          <span className="text-xs font-bold text-blue-700">
            {showScopeDetails ? 'Masquer' : 'Voir le détail'}
          </span>
        </button>

        {showScopeDetails && (
          <div className="px-5 pb-5 pt-2 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-3.5 space-y-2">
              <div className="font-bold text-emerald-900">Ce qui est inclus</div>
              <ul className="space-y-1.5 text-emerald-950 list-disc pl-4">
                {BACKUP_SCOPE_SPEC.included.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
              <div className="font-bold text-slate-900">Ce qui est volontairement exclu (sécurité)</div>
              <ul className="space-y-1.5 text-slate-700 list-disc pl-4">
                {BACKUP_SCOPE_SPEC.excluded.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
            <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3.5 space-y-2">
              <div className="font-bold text-blue-900">Déclencheurs automatiques réels</div>
              <ul className="space-y-1.5 text-blue-950 list-disc pl-4">
                {BACKUP_SCOPE_SPEC.autoTriggers.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Liste réelle des sauvegardes */}
      <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-black text-base text-[#0A2A5E]">
              Historique réel des sauvegardes ({unifiedBackups.length})
            </h3>
            <p className="text-xs text-slate-500">
              Date/heure, type (manuelle ou automatique), nombres relus par catégorie, stockage et état réel vérifié.
            </p>
          </div>
        </div>

        {loadingList && unifiedBackups.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin" />
            Lecture des sauvegardes en cours…
          </div>
        ) : unifiedBackups.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-600 space-y-3">
            {!cloudSessionReady ? (
              <>
                <p className="max-w-2xl mx-auto leading-relaxed">
                  <strong>0 sauvegarde locale</strong> sur ce serveur (les sauvegardes créées sur le disque local de l’atelier ne sont pas déployées sur le serveur publié, dont le stockage temporaire repart à zéro) et la <strong>session Google Boss Firebase n’est pas encore connectée</strong> pour lire la collection permanente <span className="font-mono text-xs">sauvegardes_admin</span>.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleConnectCloudBoss()}
                    disabled={connectingCloud}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    {connectingCloud ? 'Connexion Google Boss…' : 'Connecter Google Boss (Firestore)'}
                  </button>
                </div>
              </>
            ) : (
              <p className="max-w-2xl mx-auto leading-relaxed">
                <strong>0 sauvegarde locale</strong> sur ce serveur et <strong>0 sauvegarde permanente</strong> trouvée dans Firestore (<span className="font-mono text-xs">sauvegardes_admin</span>) pour le moment. Les sauvegardes antérieures réalisées uniquement sur le disque local de l’atelier n’ont pas été répliquées dans Firestore. Cliquez sur <strong>« Sauvegarder maintenant »</strong> pour créer et vérifier votre première sauvegarde permanente Firestore.
              </p>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {unifiedBackups.map((item) => {
              const canRestore = item.status === 'reussie' && item.verified && (item.hasServerCopy || item.hasCloudCopy);
              const needsCloudSync = item.hasServerCopy && !item.hasCloudCopy && item.status === 'reussie';
              return (
                <div key={`${item.id}-${item.filename}`} className="p-4 sm:p-5 hover:bg-slate-50/70 transition space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {renderStatusBadge(item)}
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                            item.type === 'manuelle'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-100 text-slate-800 border-slate-200'
                          }`}
                        >
                          {item.type === 'manuelle' ? 'Manuelle' : 'Automatique'}
                        </span>
                        {renderStorageBadge(item)}
                        <span className="text-xs text-slate-500 font-semibold">
                          {formatSizeKb(item.sizeBytes)}
                        </span>
                      </div>

                      <div className="text-sm font-bold text-slate-900">
                        {formatDateTimeFR(item.createdAt)} — <span className="text-[#0A2A5E]">{item.triggerLabel}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono break-all">
                        {item.filename}
                        {item.verifiedAt ? ` · Relue le ${formatDateTimeFR(item.verifiedAt)}` : ''}
                        {item.secretsStripped ? ' · 0 secret' : ''}
                        {item.firestoreStats
                          ? ` · Firestore: ${item.firestoreStats.collectionsScanned} coll. / ${item.firestoreStats.totalDocuments} docs`
                          : ''}
                        {item.storageStats
                          ? ` · Storage (inventaire): ${item.storageStats.totalFiles} fichiers (${formatSizeKb(item.storageStats.totalBytes)})`
                          : ''}
                      </div>

                      {item.failureReason && (
                        <div className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5 mt-1">
                          Raison : {item.failureReason}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {needsCloudSync && (
                        <button
                          type="button"
                          onClick={() => void handleReplicateToCloud(item)}
                          disabled={replicatingKey === item.id}
                          className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <CloudUpload className="w-3.5 h-3.5" />
                          {replicatingKey === item.id ? 'Envoi…' : 'Répliquer Firestore'}
                        </button>
                      )}
                      {(item.hasServerCopy || item.hasCloudCopy) && item.status !== 'echouee' && (
                        <button
                          type="button"
                          onClick={() => void handleDownloadJson(item)}
                          disabled={downloadingKey === item.id}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {downloadingKey === item.id ? 'Export…' : 'Télécharger JSON'}
                        </button>
                      )}
                      {canRestore && (
                        <button
                          type="button"
                          onClick={() => void handleOpenRestorePreview(item)}
                          disabled={loadingPreviewKey === item.id}
                          className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          {loadingPreviewKey === item.id ? 'Aperçu…' : 'Restaurer'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Nombres relus par catégorie */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-1">
                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5 text-xs">
                      <span className="text-slate-500 block text-[10px]">Membres</span>
                      <span className="font-bold text-slate-900">
                        {item.counts.membres}{' '}
                        <span className="text-[10px] font-normal text-slate-500">
                          ({item.counts.photosMembres} ph.)
                        </span>
                      </span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5 text-xs">
                      <span className="text-slate-500 block text-[10px]">Paiements</span>
                      <span className="font-bold text-slate-900">{item.counts.paiements}</span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5 text-xs">
                      <span className="text-slate-500 block text-[10px]">Historiques</span>
                      <span className="font-bold text-slate-900">{item.counts.historiques}</span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5 text-xs">
                      <span className="text-slate-500 block text-[10px]">Devis</span>
                      <span className="font-bold text-slate-900">{item.counts.devis}</span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5 text-xs">
                      <span className="text-slate-500 block text-[10px]">Factures</span>
                      <span className="font-bold text-slate-900">{item.counts.factures}</span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5 text-xs">
                      <span className="text-slate-500 block text-[10px]">Commandes</span>
                      <span className="font-bold text-slate-900">{item.counts.commandes}</span>
                    </div>
                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5 text-xs">
                      <span className="text-slate-500 block text-[10px]">Publicités</span>
                      <span className="font-bold text-slate-900">{item.counts.publicites}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modale de Restauration Contrôlée avec Aperçu et Confirmation Explicite */}
      {pendingRestore && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 bg-[#071A3E] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <RotateCcw className="w-5 h-5 text-[#D4AF37]" />
                <div>
                  <h3 className="font-display font-black text-base">
                    APERÇU AVANT RESTAURATION CONTRÔLÉE
                  </h3>
                  <p className="text-xs text-blue-200">
                    Sauvegarde du {formatDateTimeFR(pendingRestore.preview.createdAt)} · {pendingRestore.preview.triggerLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!restoring) {
                    setPendingRestore(null);
                    setConfirmChecked(false);
                  }
                }}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3.5 text-xs text-blue-950 space-y-1">
                <div className="font-bold">Protection automatique activée :</div>
                <p>
                  Avant toute modification, le serveur va créer et vérifier automatiquement une <strong>sauvegarde de sécurité préalable</strong> de l’état actuel. Si cette sauvegarde préalable échoue, la restauration est immédiatement annulée. Les mots de passe des membres existants restent préservés.
                </p>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="text-left px-4 py-2.5 font-bold">Catégorie</th>
                      <th className="text-right px-4 py-2.5 font-bold">Actuel</th>
                      <th className="text-right px-4 py-2.5 font-bold">Dans la sauvegarde</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewRows.map((row) => {
                      const diff = row.backup - row.current;
                      return (
                        <tr key={row.label} className="hover:bg-slate-50/60">
                          <td className="px-4 py-2 font-medium text-slate-800">{row.label}</td>
                          <td className="px-4 py-2 text-right font-semibold text-slate-600">{row.current}</td>
                          <td className="px-4 py-2 text-right font-bold text-[#0A2A5E]">
                            {row.backup}
                            {diff !== 0 && (
                              <span
                                className={`ml-1.5 text-[11px] font-bold ${
                                  diff > 0 ? 'text-emerald-700' : 'text-amber-700'
                                }`}
                              >
                                ({diff > 0 ? `+${diff}` : diff})
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {pendingRestore.preview.rule27Diff?.hasNewerData && (
                <div className="bg-red-50 border-2 border-red-300 rounded-2xl p-3.5 space-y-2">
                  <div className="text-xs font-black text-red-900 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                    Règle 27 : {pendingRestore.preview.rule27Diff.newerRecordsTotal} donnée(s) plus récente(s) que cette sauvegarde
                  </div>
                  <ul className="text-[11px] text-red-900 space-y-0.5 list-disc pl-4">
                    {pendingRestore.preview.rule27Diff.warnings.slice(0, 6).map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                  <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={confirmOverwriteNewer}
                      onChange={(e) => setConfirmOverwriteNewer(e.target.checked)}
                      disabled={restoring}
                      className="mt-0.5 w-4 h-4 rounded border-red-400 text-red-700 focus:ring-red-600"
                    />
                    <span className="text-xs text-red-950 font-bold leading-snug">
                      Je confirme explicitement vouloir remplacer ces données plus récentes (un snapshot de sécurité{' '}
                      <code className="font-mono">PRE_RESTORE</code> sera créé et vérifié avant tout écrasement).
                    </span>
                  </label>
                </div>
              )}

              <label className="flex items-start gap-3 bg-amber-50 border border-amber-300 rounded-2xl p-3.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={confirmChecked}
                  onChange={(e) => setConfirmChecked(e.target.checked)}
                  disabled={restoring}
                  className="mt-1 w-4 h-4 rounded border-amber-400 text-[#0A2A5E] focus:ring-[#0A2A5E]"
                />
                <span className="text-xs sm:text-sm text-amber-950 font-semibold leading-snug">
                  Je confirme en tant qu’Administrateur vouloir restaurer les données depuis la sauvegarde du{' '}
                  <strong>{formatDateTimeFR(pendingRestore.preview.createdAt)}</strong> après création de la sauvegarde de sécurité préalable.
                </span>
              </label>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setPendingRestore(null);
                  setConfirmChecked(false);
                  setConfirmOverwriteNewer(false);
                }}
                disabled={restoring}
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs sm:text-sm font-bold hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRestore()}
                disabled={
                  !confirmChecked ||
                  (Boolean(pendingRestore.preview.rule27Diff?.hasNewerData) && !confirmOverwriteNewer) ||
                  restoring
                }
                className="px-4 py-2 rounded-xl bg-[#0A2A5E] hover:bg-[#071A3E] text-white text-xs sm:text-sm font-black flex items-center gap-2 disabled:opacity-40 transition cursor-pointer"
              >
                {restoring ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <RotateCcw className="w-4 h-4" />
                )}
                {restoring ? 'Sauvegarde sécurité + restauration…' : 'Confirmer et restaurer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CALCULATEUR LOCAL SHA-256 ADMIN PATH */}
      <AdminPathHasherWidget />
    </div>
  );
};

const AdminPathHasherWidget: React.FC = () => {
  const [inputPath, setInputPath] = useState('');
  const [hashResult, setHashResult] = useState('');
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleComputeHash = async (raw: string) => {
    setErrorMsg(null);
    const trimmed = raw.trim().toLowerCase().replace(/\/+$/, '');
    if (!trimmed) {
      setHashResult('');
      return;
    }
    const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    if (normalized.length < 3) {
      setErrorMsg('Adresse trop courte.');
      setHashResult('');
      return;
    }
    try {
      if (!crypto?.subtle) {
        throw new Error('Crypto API non disponible dans ce contexte');
      }
      const msgUint8 = new TextEncoder().encode(normalized);
      const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
      setHashResult(hex);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur calcul hachage');
      setHashResult('');
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-[#0A2A5E] p-6 space-y-4 shadow-md">
      <div className="flex items-center gap-2.5">
        <Lock className="w-6 h-6 text-[#00C2A8]" />
        <div>
          <h2 className="font-display font-black text-base sm:text-lg text-[#0A2A5E] dark:text-white">
            Calculateur local SHA-256 de votre nouvelle adresse Admin
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Tapez votre nouvelle adresse secrète ci-dessous. Le hachage SHA-256 est calculé 100 % localement dans votre navigateur (rien n’est envoyé ni enregistré sur un serveur). Copiez ensuite le hash obtenu et donnez-le à l’assistant pour mettre à jour le code en toute sécurité.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            Votre nouvelle adresse secrète (ex. /bureau-secret-xyz) :
          </label>
          <input
            type="text"
            value={inputPath}
            onChange={(e) => {
              setInputPath(e.target.value);
              void handleComputeHash(e.target.value);
            }}
            placeholder="/mon-adresse-secrete"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-xs font-mono font-bold dark:text-white"
          />
        </div>

        {errorMsg && <p className="text-xs font-bold text-red-600">{errorMsg}</p>}

        {hashResult && (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase text-emerald-900 dark:text-emerald-200">
                Empreinte SHA-256 obtenue (à me copier) :
              </span>
              <button
                type="button"
                onClick={() => {
                  if (navigator.clipboard) {
                    void navigator.clipboard.writeText(hashResult).then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    });
                  }
                }}
                className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{copied ? 'Copié !' : 'Copier le hash'}</span>
              </button>
            </div>
            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 font-mono text-xs font-black text-[#0A2A5E] dark:text-[#00C2A8] break-all select-all">
              {hashResult}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

