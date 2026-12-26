import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { Rule27RecoveryTestReport } from '../../server/recoveryRule27.ts';
import { api } from '../lib/api.ts';
import type { PlatformBackupRecord } from '../lib/backupModel.ts';
import { listCloudBackupsFromFirestore } from '../lib/firestoreBackupService.ts';

type InventoryReport = Awaited<ReturnType<typeof api.adminGetRule27Inventory>>;

function formatKb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Ko';
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

function formatDateFR(iso?: string): string {
  if (!iso) return '-';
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

export const AdminRule27RecoveryPanel: React.FC = () => {
  const [inventory, setInventory] = useState<InventoryReport | null>(null);
  const [cloudBackups, setCloudBackups] = useState<PlatformBackupRecord[]>([]);
  const [cloudAvailable, setCloudAvailable] = useState<boolean>(false);
  const [cloudNote, setCloudNote] = useState<string | null>(null);
  const [loadingInv, setLoadingInv] = useState(false);
  const [runningTest, setRunningTest] = useState(false);
  const [testResult, setTestResult] = useState<Rule27RecoveryTestReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadInventory = useCallback(async () => {
    setLoadingInv(true);
    setError(null);
    try {
      const [res, cloudRes] = await Promise.all([
        api.adminGetRule27Inventory(),
        listCloudBackupsFromFirestore().catch((err) => ({
          available: false,
          backups: [] as PlatformBackupRecord[],
          error: err instanceof Error ? err.message : 'Lecture Firestore indisponible.',
        })),
      ]);
      setInventory(res);
      setCloudAvailable(cloudRes.available);
      setCloudBackups(cloudRes.backups || []);
      setCloudNote(cloudRes.error || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger l’inventaire Règle 27.');
    } finally {
      setLoadingInv(false);
    }
  }, []);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  const handleRunTest = async () => {
    setRunningTest(true);
    setError(null);
    try {
      const res = await api.adminRunRule27TestRecovery();
      setTestResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec du test isolé TEST REGLE 27.');
    } finally {
      setRunningTest(false);
    }
  };

  const stepLabels: Array<{ key: keyof Rule27RecoveryTestReport['steps']; label: string }> = [
    { key: 'snapshotCreatedAndHashed', label: 'Sauvegarde datée créée & empreinte SHA-256 calculée' },
    { key: 'tamperedBackupRejected', label: 'Sauvegarde altérée (1 octet modifié) rejetée' },
    { key: 'newerDataDetected', label: 'Données récentes post-sauvegarde détectées' },
    { key: 'overwriteBlockedWithoutConfirm', label: 'Écrasement bloqué sans confirmation explicite' },
    { key: 'safetySnapshotCreatedBeforeRestore', label: 'Snapshot de sécurité PRE_RESTORE créé avant écrasement' },
    { key: 'restoreVerifiedBeforeAfter', label: 'Restauration isolée vérifiée (compteurs avant/après)' },
    { key: 'rollbackPreservedNewerData', label: 'Retour arrière vers PRE_RESTORE (données récentes intactes)' },
    { key: 'tempCleanedUp', label: 'Fichiers temporaires TEST REGLE 27 nettoyés' },
    { key: 'productionStateUnchanged', label: 'Données réelles de production strictement inchangées' },
  ];

  return (
    <div className="bg-white rounded-3xl border-2 border-[#071A3E] p-5 sm:p-6 shadow-md space-y-5 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-teal-800">
            <ShieldCheck className="w-4 h-4 text-[#00C2A8]" />
            Règle 27 — Restauration, intégrité SHA-256 &amp; récupération régulière
          </div>
          <h3 className="font-display font-black text-base sm:text-lg text-[#071A3E]">
            Inventaire vérifié, garde-fou données récentes &amp; test isolé
          </h3>
          <p className="text-slate-600 leading-relaxed max-w-3xl">
            Avant toute restauration, l’intégrité SHA-256 est revérifiée contre le registre, les données plus
            récentes que la sauvegarde sont détectées (blocage HTTP 409 sans confirmation explicite) et un
            snapshot de sécurité <code className="font-mono font-bold">PRE_RESTORE</code> permet le retour arrière.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loadingInv}
            onClick={() => void loadInventory()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#071A3E] font-bold disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingInv ? 'animate-spin' : ''}`} />
            Revérifier SHA-256
          </button>
          <button
            type="button"
            disabled={runningTest}
            onClick={() => void handleRunTest()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0D3678] text-[#FFC107] font-black disabled:opacity-50 cursor-pointer"
          >
            <FlaskConical className={`w-3.5 h-3.5 ${runningTest ? 'animate-pulse' : ''}`} />
            {runningTest ? 'Test TEST REGLE 27…' : 'Tester récupération (TEST REGLE 27)'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-300 px-3.5 py-2.5 text-red-900 font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {inventory && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
              <div className="font-extrabold text-[#071A3E]">Coffre serveur ({inventory.backupDirName})</div>
              <div className="font-mono-num text-sm font-black text-emerald-700">
                {inventory.summary.integrityOkCount} / {inventory.summary.totalVaultBackups} intactes
              </div>
              <div className="text-[11px] text-slate-600">
                {inventory.summary.integrityFailedCount > 0
                  ? `${inventory.summary.integrityFailedCount} alerte(s) d’intégrité.`
                  : inventory.summary.totalVaultBackups > 0
                    ? 'Empreintes SHA-256 conformes au registre.'
                    : 'Aucun fichier local détecté dans cet environnement.'}
              </div>
              {inventory.diagnostics && (
                <div className="text-[10px] font-mono text-slate-500 break-all pt-1 border-t border-slate-200/70">
                  Chemin : {inventory.diagnostics.resolvedBackupsDir}
                  {inventory.diagnostics.fallbackUsed ? ' (fallback)' : ''} · registre :{' '}
                  {inventory.diagnostics.registryCount} · disque : {inventory.diagnostics.diskFileCount}
                  {inventory.diagnostics.kService ? ` · service : ${inventory.diagnostics.kService}` : ''}
                  {inventory.diagnostics.isServerlessRuntime ? ' · serverless' : ''}
                  {inventory.diagnostics.readError ? ` · ERREUR : ${inventory.diagnostics.readError}` : ''}
                </div>
              )}
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
              <div className="font-extrabold text-[#071A3E]">Cloud &amp; Storage</div>
              <div className="text-[11px] text-slate-700">{inventory.cloudStatus.firestoreCollection}</div>
              <div className="text-[11px] font-bold text-slate-800">
                Firestore permanent :{' '}
                {cloudAvailable ? `${cloudBackups.length} sauvegarde(s)` : 'session Boss non connectée'}
              </div>
              {cloudNote && !cloudAvailable && (
                <div className="text-[10px] text-slate-600">{cloudNote}</div>
              )}
              <div className="text-[11px] text-amber-800">{inventory.cloudStatus.storageBucketStatus}</div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
              <div className="font-extrabold text-[#071A3E]">Fréquence recommandée</div>
              <div className="text-[11px] text-slate-700">{inventory.recommendedFrequency}</div>
              <div className="text-[11px] text-slate-500">{inventory.adminLaunchLocation}</div>
            </div>
          </div>

          {inventory.summary.totalVaultBackups === 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-amber-950 text-[11px] space-y-1">
              <div className="font-black flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                Coffre serveur local vide ou inaccessible sur cet environnement
              </div>
              <p className="leading-relaxed">
                Le dossier <code className="font-mono">{inventory.diagnostics?.resolvedBackupsDir || inventory.backupDirName}</code>{' '}
                contient 0 fichier lisible ici (registre : {inventory.diagnostics?.registryCount ?? 0}, disque :{' '}
                {inventory.diagnostics?.diskFileCount ?? 0}). Sur un conteneur éphémère ou serverless, les sauvegardes
                locales du conteneur d’atelier ne sont pas présentes ; consultez les sauvegardes permanentes Firestore
                ci-dessous lorsqu’une session Google Boss Firebase est ouverte.
              </p>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-100 text-[11px] text-[#071A3E]">
                <tr>
                  <th className="px-3 py-2 font-black">Sauvegarde (coffre serveur)</th>
                  <th className="px-3 py-2 font-black">Date</th>
                  <th className="px-3 py-2 font-black">Taille</th>
                  <th className="px-3 py-2 font-black">Compteurs</th>
                  <th className="px-3 py-2 font-black">Intégrité SHA-256</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[11px]">
                {inventory.items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-3 text-slate-500 italic">
                      Aucune sauvegarde serveur locale trouvée dans{' '}
                      <code className="font-mono">{inventory.diagnostics?.resolvedBackupsDir || inventory.backupDirName}</code>.
                    </td>
                  </tr>
                ) : (
                  inventory.items.map((item) => (
                    <tr key={item.filename} className={item.integrityOk ? 'bg-white' : 'bg-red-50'}>
                      <td className="px-3 py-2 font-mono text-[10px] text-slate-800 break-all">{item.filename}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-slate-700">{formatDateFR(item.createdAt)}</td>
                      <td className="px-3 py-2 font-mono-num whitespace-nowrap">{formatKb(item.sizeBytes)}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-slate-700">
                        {item.counts?.membres ?? 0} m · {item.counts?.publicites ?? 0} p · {item.counts?.paiements ?? 0} paie · {item.counts?.commandes ?? 0} cmd
                      </td>
                      <td className="px-3 py-2">
                        {item.integrityOk ? (
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            OK ({item.sha256Actual.slice(0, 10)}…)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-bold text-red-700">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            {item.integrityNote}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {cloudAvailable && cloudBackups.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-teal-200">
              <table className="w-full text-left border-collapse">
                <thead className="bg-teal-50 text-[11px] text-[#071A3E]">
                  <tr>
                    <th className="px-3 py-2 font-black">Sauvegarde Firestore (sauvegardes_admin)</th>
                    <th className="px-3 py-2 font-black">Date</th>
                    <th className="px-3 py-2 font-black">Taille</th>
                    <th className="px-3 py-2 font-black">Compteurs</th>
                    <th className="px-3 py-2 font-black">Empreinte SHA-256</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-teal-100 text-[11px]">
                  {cloudBackups.map((item) => (
                    <tr key={item.cloudDocId || item.filename} className="bg-white">
                      <td className="px-3 py-2 font-mono text-[10px] text-slate-800 break-all">{item.filename}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-slate-700">{formatDateFR(item.createdAt)}</td>
                      <td className="px-3 py-2 font-mono-num whitespace-nowrap">{formatKb(item.sizeBytes)}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-slate-700">
                        {item.counts?.membres ?? 0} m · {item.counts?.publicites ?? 0} p · {item.counts?.paiements ?? 0} paie · {item.counts?.commandes ?? 0} cmd
                      </td>
                      <td className="px-3 py-2 font-mono text-[10px] text-teal-800">
                        {item.sha256 ? `${item.sha256.slice(0, 12)}…` : 'non renseignée'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {inventory.liveAdsSummary && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
              <div className="font-extrabold text-[#071A3E] text-[11px]">
                Détail pubs TV actives ({inventory.liveAdsSummary.activeAdsCount} actives /{' '}
                {inventory.liveAdsSummary.totalBillboardAds} au total · vidéo :{' '}
                {inventory.liveAdsSummary.activeTvVideoAdsCount} · expirées : {inventory.liveAdsSummary.expiredCount} ·
                en pause : {inventory.liveAdsSummary.pausedCount})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 text-[10px] font-mono">
                {inventory.liveAdsSummary.ads.map((ad) => (
                  <div key={ad.id} className="rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-slate-700">
                    <div className="font-bold text-[#071A3E] truncate">{ad.title}</div>
                    <div>{ad.id}</div>
                    <div>
                      {ad.status} ({ad.statut}) · {ad.hasVideo ? 'VIDÉO' : 'PHOTO'} · fin :{' '}
                      {ad.endAt ? ad.endAt.slice(0, 10) : 'n/d'}
                      {ad.isExpired ? ' (EXPIRÉE)' : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {testResult && (
        <div
          className={`rounded-2xl border p-4 space-y-3 ${
            testResult.ok
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-red-50 border-red-300 text-red-950'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-black flex items-center gap-1.5">
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-700" />
              )}
              {testResult.marker} — {testResult.ok ? 'RÉUSSI' : 'ÉCHEC'} ({testResult.latencyMs} ms)
            </span>
            <span className="font-mono text-[10px]">
              Exécuté le {formatDateFR(testResult.executedAtIso)}
            </span>
          </div>
          <p className="text-[11px] font-semibold leading-relaxed">{testResult.detail}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {stepLabels.map(({ key, label }) => {
              const passed = testResult.steps[key];
              return (
                <div
                  key={key}
                  className={`rounded-xl border px-2.5 py-2 text-[11px] font-bold flex items-center gap-1.5 ${
                    passed
                      ? 'bg-white border-emerald-200 text-emerald-900'
                      : 'bg-white border-red-300 text-red-900'
                  }`}
                >
                  {passed ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-600" />
                  )}
                  <span>{label}</span>
                </div>
              );
            })}
          </div>
          <div className="text-[11px] font-mono text-slate-700 space-y-1">
            <div>
              Production inchangée : comptes {testResult.productionIntegrityCheck.usersBefore}→
              {testResult.productionIntegrityCheck.usersAfter} · pubs TV{' '}
              {testResult.productionIntegrityCheck.activeAdsBefore}→
              {testResult.productionIntegrityCheck.activeAdsAfter} (total base :{' '}
              {testResult.productionIntegrityCheck.totalBillboardAdsAfter ??
                testResult.productionIntegrityCheck.activeAdsAfter}
              ) · corbeille R22 {testResult.productionIntegrityCheck.fileTrashBefore}→
              {testResult.productionIntegrityCheck.fileTrashAfter} · Ciel Ouvert{' '}
              {String(testResult.productionIntegrityCheck.cielOuvertEnabledBefore)}→
              {String(testResult.productionIntegrityCheck.cielOuvertEnabledAfter)}
            </div>
            {Array.isArray(testResult.productionIntegrityCheck.activeAdsDetails) &&
              testResult.productionIntegrityCheck.activeAdsDetails.length > 0 && (
                <div className="text-[10px] text-slate-600">
                  Pubs comptées :{' '}
                  {testResult.productionIntegrityCheck.activeAdsDetails
                    .map((a) => `${a.id} (${a.status}${a.isExpired ? ', EXPIRÉE' : ''})`)
                    .join(' · ')}
                </div>
              )}
          </div>
        </div>
      )}
    </div>
  );
};
