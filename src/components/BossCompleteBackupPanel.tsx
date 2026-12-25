import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  HardDrive,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  BOSS_EMAIL,
  isFirebaseAdminSignedIn,
  waitForFirebaseAuthReady,
} from '../lib/firebase.ts';
import {
  type BossCompleteBackupReport,
  runBossReadOnlyBackupAndInventory,
  triggerDownloadJsonReport,
  triggerDownloadStorageCsv,
} from '../lib/bossBackupAudit.ts';
import firebaseConfig from '../../firebase-applet-config.json';

function formatBytesHuman(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 octets';
  if (bytes < 1024) return `${bytes} octets`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export const BossCompleteBackupPanel: React.FC = () => {
  const [running, setRunning] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<BossCompleteBackupReport | null>(null);
  const [firebaseBossOk, setFirebaseBossOk] = useState<boolean>(() => isFirebaseAdminSignedIn());

  const handleRunBackup = async () => {
    setRunning(true);
    setErrorMsg(null);
    setProgressMsg('Initialisation de la lecture sécurisée...');
    try {
      await waitForFirebaseAuthReady();
      const result = await runBossReadOnlyBackupAndInventory((step) => {
        setProgressMsg(step);
      });
      setFirebaseBossOk(true);
      setReport(result);
      triggerDownloadJsonReport(result);
      triggerDownloadStorageCsv(result);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de générer la sauvegarde Firestore + Storage.'
      );
    } finally {
      setRunning(false);
      setProgressMsg('');
    }
  };

  return (
    <div className="bg-white rounded-3xl border-2 border-[#071A3E] shadow-md overflow-hidden">
      <div className="bg-gradient-to-r from-[#071A3E] via-[#0B265B] to-[#071A3E] text-white p-5 sm:p-6 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFC107] text-[#071A3E] text-[10px] font-black uppercase tracking-wide">
              <Lock className="w-3.5 h-3.5" />
              <span>LECTURE SEULE · SESSION BOSS UNIQUEMENT ({BOSS_EMAIL})</span>
            </div>
            <h2 className="font-display font-black text-lg sm:text-xl flex items-center gap-2">
              <Database className="w-5 h-5 text-[#00C2A8] shrink-0" />
              <span>Sauvegarde Complète Firestore + Inventaire Storage</span>
            </h2>
            <p className="text-xs text-slate-200 leading-relaxed">
              Projet : <strong className="font-mono-num text-[#FFC107]">{firebaseConfig.projectId}</strong> · Base :{' '}
              <strong className="font-mono-num text-[#00C2A8]">{firebaseConfig.firestoreDatabaseId}</strong> · Bucket :{' '}
              <strong className="font-mono-num text-white">{firebaseConfig.storageBucket}</strong>
            </p>
            <p className="text-[11px] text-slate-300">
              Mode strictement lecture seule : aucune écriture, aucune suppression. Exporte toutes les collections Firestore + l&apos;inventaire complet du bucket Storage avec preuves chiffrées.
            </p>
          </div>

          <button
            type="button"
            disabled={running}
            onClick={() => void handleRunBackup()}
            className="px-5 py-3 rounded-2xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shadow-lg shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${running ? 'animate-spin' : ''}`} />
            <span>
              {running
                ? 'Sauvegarde en cours...'
                : 'Lancer & Télécharger la Sauvegarde Complète'}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl font-bold ${
              firebaseBossOk || isFirebaseAdminSignedIn()
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {firebaseBossOk || isFirebaseAdminSignedIn()
              ? 'Session Google Boss Firebase vérifiée'
              : 'Connexion Google Boss demandée au clic'}
          </span>
          {progressMsg && (
            <span className="px-3 py-1 rounded-xl bg-white/10 text-cyan-200 font-semibold">
              {progressMsg}
            </span>
          )}
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-4">
        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-300 text-red-900 text-xs font-bold flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!report ? (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600">
            Cliquez sur <strong>« Lancer &amp; Télécharger la Sauvegarde Complète »</strong> pour exécuter l&apos;export daté Firestore + l&apos;inventaire Storage en lecture seule, puis afficher et télécharger les preuves complètes.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-300 text-emerald-950 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  PREUVE DE SAUVEGARDE COMPLÈTE GÉNÉRÉE (LECTURE SEULE)
                </span>
                <span className="font-mono-num text-[11px] font-bold text-emerald-800">
                  {report.meta.generatedAtKinshasa}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                <div className="bg-white rounded-xl p-3 border border-emerald-200 space-y-1">
                  <p className="text-[10px] font-black uppercase text-slate-500">Fichier Export Firestore + Storage</p>
                  <p className="font-mono-num font-bold text-[#071A3E] break-all">
                    {report.meta.backupFilename}
                  </p>
                </div>
                <div className="bg-white rounded-xl p-3 border border-emerald-200 space-y-1">
                  <p className="text-[10px] font-black uppercase text-slate-500">Fichier Inventaire Storage CSV</p>
                  <p className="font-mono-num font-bold text-[#071A3E] break-all">
                    {report.meta.storageInventoryFilename}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => triggerDownloadJsonReport(report)}
                  className="px-4 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-black inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Télécharger Export Complet (.json)
                </button>
                <button
                  type="button"
                  onClick={() => triggerDownloadStorageCsv(report)}
                  className="px-4 py-2 rounded-xl bg-white border border-emerald-400 text-emerald-950 text-xs font-black inline-flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Télécharger Inventaire Storage (.csv)
                </button>
              </div>
            </div>

            {/* Preuves chiffrées */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-[10px] font-black uppercase text-slate-500">Collections scannées</p>
                <p className="font-mono-num font-black text-xl text-[#071A3E] mt-1">
                  {report.proofs.totalCollectionsScanned}
                </p>
                <p className="text-[11px] text-slate-500">
                  {report.proofs.nonEmptyCollectionsCount} non vide(s)
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-[10px] font-black uppercase text-slate-500">Documents Firestore</p>
                <p className="font-mono-num font-black text-xl text-[#071A3E] mt-1">
                  {report.proofs.totalFirestoreDocuments}
                </p>
                <p className="text-[11px] text-slate-500">
                  {report.proofs.failedCollectionsCount} erreur(s) lecture
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-[10px] font-black uppercase text-slate-500">Fichiers Storage</p>
                <p className="font-mono-num font-black text-xl text-[#071A3E] mt-1">
                  {report.proofs.totalStorageFiles}
                </p>
                <p className="text-[11px] text-slate-500">
                  {formatBytesHuman(report.proofs.totalStorageBytes)}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-[10px] font-black uppercase text-slate-500">Test lecture échantillon</p>
                <p className="font-mono-num font-black text-sm text-emerald-700 mt-1 truncate">
                  {report.proofs.sampleReadProof.sampleCollection}/{report.proofs.sampleReadProof.sampleDocId}
                </p>
                <p className="text-[11px] text-slate-500">
                  {report.proofs.sampleReadProof.connectionTestOk ? 'Serveur OK' : 'Voir note'}
                </p>
              </div>
            </div>

            {/* Détail collections critiques */}
            <div className="rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-black text-[#071A3E]">
                Nombre de documents par collection critique Firestore
              </div>
              <div className="p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-xs">
                {Object.entries(report.proofs.criticalCounts).map(([col, count]) => (
                  <div
                    key={col}
                    className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                  >
                    <span className="font-mono-num font-bold text-[#071A3E] truncate">{col}</span>
                    <span className="px-2 py-0.5 rounded-lg bg-[#071A3E] text-[#FFC107] font-mono-num font-black text-[11px]">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Répartition Médias / Storage par dossier & fournisseur */}
            <div className="rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-black text-[#071A3E] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-[#00C2A8]" />
                  <span>
                    Inventaire Médias &amp; Storage ({report.proofs.totalStorageFiles} fichiers · {formatBytesHuman(report.proofs.totalStorageBytes)})
                  </span>
                </div>
                {report.proofs.storageProviderCounts && Object.keys(report.proofs.storageProviderCounts).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(report.proofs.storageProviderCounts).map(([prov, count]) => (
                      <span
                        key={prov}
                        className="px-2 py-0.5 rounded-md bg-[#071A3E] text-[#FFC107] font-mono-num text-[10px] font-black"
                      >
                        {prov}: {count}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {report.proofs.binaryMediaNotice && (
                <div className="px-4 py-2.5 bg-blue-50/70 border-b border-blue-100 text-[11px] text-blue-950 leading-relaxed">
                  {report.proofs.binaryMediaNotice}
                </div>
              )}

              {Object.keys(report.proofs.storageFolderCounts).length === 0 ? (
                <p className="p-4 text-xs text-slate-500">Aucun fichier listé dans Firebase Storage ni dans les médias référencés.</p>
              ) : (
                <div className="p-3 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-xs">
                    {Object.entries(report.proofs.storageFolderCounts).map(([folder, count]) => (
                      <div
                        key={folder}
                        className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                      >
                        <span className="font-mono-num font-bold text-[#071A3E] truncate">/{folder}</span>
                        <span className="px-2 py-0.5 rounded-lg bg-[#00C2A8] text-[#071A3E] font-mono-num font-black text-[11px]">
                          {count}
                        </span>
                      </div>
                    ))}
                  </div>

                  {report.storage.files.length > 0 && (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-[11px]">
                      {report.storage.files.slice(0, 30).map((f) => (
                        <div key={`${f.provider}-${f.fullPath}`} className="px-3 py-2 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                          <div className="min-w-0">
                            <span className="font-bold text-[#071A3E] break-all">{f.fullPath}</span>
                            <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                              {f.provider || 'Storage'}
                            </span>
                            {f.referencedIn && f.referencedIn.length > 0 && (
                              <span className="block text-[10px] text-slate-500 font-mono-num truncate">
                                Référencé dans : {f.referencedIn.join(', ')}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0 text-slate-600 font-mono-num">
                            <span>{f.contentType}</span>
                            <span className="font-bold text-[#071A3E]">{formatBytesHuman(f.sizeBytes)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {(Object.keys(report.firestore.errors).length > 0 ||
              Object.keys(report.storage.errors).length > 0 ||
              (report.storage.notes && report.storage.notes.length > 0)) && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-2">
                <p className="font-black">Détails techniques relevés (aucune donnée masquée) :</p>
                {Object.entries(report.firestore.errors).map(([col, msg]) => (
                  <p key={`fs-${col}`} className="font-mono-num text-[11px] break-all">
                    Firestore [{col}] : {msg}
                  </p>
                ))}
                {Object.entries(report.storage.errors).map(([pref, msg]) => (
                  <p key={`st-${pref}`} className="font-mono-num text-[11px] break-all">
                    Storage [{pref}] : {msg}
                  </p>
                ))}
                {(report.storage.notes || []).map((note, idx) => (
                  <p key={`note-${idx}`} className="text-[11px] break-words">
                    Note médias : {note}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
