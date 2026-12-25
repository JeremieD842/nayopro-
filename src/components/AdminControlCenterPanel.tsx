import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  FlaskConical,
  HelpCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  runRule21PublicationSurvivalTest,
  type Rule21SurvivalTestReport,
} from '../lib/publicationsResilience.ts';
import type {
  ControlCenterCheckItem,
  ControlCenterVerificationReport,
  FirebaseSyncExecutionReport,
  FirebaseSyncPreview,
} from '../types.ts';

interface AdminControlCenterPanelProps {
  verificationReport: ControlCenterVerificationReport | null;
  checkingFirebase: boolean;
  onRunVerifyFirebase: () => void;
  syncPreview: FirebaseSyncPreview | null;
  loadingSyncPreview: boolean;
  syncingFirestore: boolean;
  onConfirmSync: () => void;
  onCancelSync: () => void;
  syncReport: FirebaseSyncExecutionReport | null;
  onDismissSyncReport: () => void;
}

function StatusBadge({ status }: { status: ControlCenterCheckItem['status'] }) {
  if (status === 'REUSSI') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 font-extrabold text-[10px]">
        <CheckCircle2 className="w-3 h-3" />
        Réussi
      </span>
    );
  }
  if (status === 'ECHEC') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-100 text-red-900 font-extrabold text-[10px]">
        <XCircle className="w-3 h-3" />
        Échoué
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-extrabold text-[10px]">
      <HelpCircle className="w-3 h-3" />
      Non vérifié
    </span>
  );
}

export const AdminControlCenterPanel: React.FC<AdminControlCenterPanelProps> = ({
  verificationReport,
  checkingFirebase,
  onRunVerifyFirebase,
  syncPreview,
  loadingSyncPreview,
  syncingFirestore,
  onConfirmSync,
  onCancelSync,
  syncReport,
  onDismissSyncReport,
}) => {
  const [runningRule21Test, setRunningRule21Test] = useState(false);
  const [rule21Report, setRule21Report] = useState<Rule21SurvivalTestReport | null>(null);

  const handleRunRule21SurvivalTest = async () => {
    setRunningRule21Test(true);
    try {
      const report = await runRule21PublicationSurvivalTest();
      setRule21Report(report);
    } finally {
      setRunningRule21Test(false);
    }
  };

  const globalTone = !verificationReport
    ? 'bg-slate-50 border-slate-200 text-slate-800'
    : verificationReport.overallStatus === 'VERIFIE'
      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
      : verificationReport.overallStatus === 'PARTIEL'
        ? 'bg-amber-50 border-amber-300 text-amber-950'
        : 'bg-red-50 border-red-300 text-red-950';

  const globalBadge = !verificationReport
    ? { label: 'Non vérifié', cls: 'bg-slate-200 text-slate-800' }
    : verificationReport.overallStatus === 'VERIFIE'
      ? {
          label: `Vérifié (${verificationReport.passedCount}/${verificationReport.totalCount} · ${verificationReport.percentVerified} %)`,
          cls: 'bg-emerald-600 text-white',
        }
      : verificationReport.overallStatus === 'PARTIEL'
        ? {
            label: `Partiel (${verificationReport.passedCount}/${verificationReport.totalCount} réussis · ${verificationReport.unverifiedCount} non vérifié(s))`,
            cls: 'bg-amber-500 text-[#071A3E]',
          }
        : {
            label: `Échec (${verificationReport.passedCount}/${verificationReport.totalCount} réussis · ${verificationReport.failedCount} échec(s))`,
            cls: 'bg-red-600 text-white',
          };

  return (
    <div className="space-y-3">
      {/* INDICATEUR RÉEL DU CENTRE DE CONTRÔLE (ZÉRO 100 % DÉCORATIF) */}
      <div className={`rounded-2xl border p-4 space-y-3 text-xs ${globalTone}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span className="font-display font-extrabold text-sm">
              État réel du Centre de contrôle Firebase & Plateforme
            </span>
            <span className={`px-2.5 py-0.5 rounded-md text-[11px] font-black ${globalBadge.cls}`}>
              {globalBadge.label}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {verificationReport && (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono-num opacity-80">
                <Clock className="w-3.5 h-3.5" />
                Vérifié le {verificationReport.checkedAtHeure} (Kinshasa)
              </span>
            )}
            <button
              type="button"
              onClick={() => void handleRunRule21SurvivalTest()}
              disabled={runningRule21Test}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-extrabold disabled:opacity-60"
            >
              <FlaskConical className={`w-3.5 h-3.5 ${runningRule21Test ? 'animate-pulse' : ''}`} />
              {runningRule21Test ? 'Test TEST REGLE 21...' : 'Tester persistance (TEST REGLE 21)'}
            </button>
            <button
              type="button"
              onClick={onRunVerifyFirebase}
              disabled={checkingFirebase}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#071A3E] hover:bg-[#0D3678] text-white text-[11px] font-extrabold disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingFirebase ? 'animate-spin' : ''}`} />
              {checkingFirebase ? 'Vérification en cours...' : 'Lancer les contrôles réels'}
            </button>
          </div>
        </div>

        {rule21Report && (
          <div
            className={`rounded-xl border p-3 text-[11px] space-y-1.5 ${
              rule21Report.ok
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="font-extrabold flex items-center gap-1.5">
                {rule21Report.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                {rule21Report.summary}
              </span>
              <button
                type="button"
                onClick={() => setRule21Report(null)}
                aria-label="Fermer le rapport TEST REGLE 21"
                className="p-0.5 rounded opacity-70 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2 text-[10px] font-mono-num">
              <span>Collection : {rule21Report.collection}</span>
              <span>· Doc : {rule21Report.docId}</span>
              <span>· Créé : {rule21Report.created ? 'OUI' : 'NON'}</span>
              <span>· Relu serveur : {rule21Report.verifiedFromServer ? 'OUI' : 'NON'}</span>
              <span>· Supprimé : {rule21Report.deleted ? 'OUI' : 'NON'}</span>
              <span>· Vérifié absent : {rule21Report.verifiedDeletedFromServer ? 'OUI' : 'NON'}</span>
              <span>· {rule21Report.latencyMs} ms</span>
            </div>
            {rule21Report.error && (
              <p className="text-[10px] font-bold text-red-700">{rule21Report.error}</p>
            )}
          </div>
        )}

        {!verificationReport ? (
          <p className="text-[11px] text-slate-600">
            Aucun contrôle n’a encore été exécuté dans cette session. Cliquez sur{' '}
            <strong>« Vérifier Firebase »</strong> pour tester en direct la connexion Firestore, la lecture des
            collections critiques, les règles d’accès, la session Boss et le stockage médias.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {verificationReport.checks.map((chk) => (
              <div
                key={chk.id}
                className="rounded-xl bg-white/90 border border-slate-200 p-3 space-y-1.5 text-slate-800 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-extrabold text-[11px] text-[#071A3E] leading-snug">{chk.label}</span>
                  <StatusBadge status={chk.status} />
                </div>
                <p className="text-[11px] font-semibold text-slate-700 leading-snug">{chk.summary}</p>
                {chk.reason && (
                  <p className="text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1 leading-snug">
                    Raison : {chk.reason}
                  </p>
                )}
                {chk.detail && (
                  <p className="text-[10px] text-slate-500 leading-snug break-words">{chk.detail}</p>
                )}
                {typeof chk.latencyMs === 'number' && (
                  <p className="text-[10px] font-mono-num text-slate-400">Latence : {chk.latencyMs} ms</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* APERÇU & CONFIRMATION EXPLICITE AVANT SYNCHRONISATION VERS FIREBASE */}
      {(loadingSyncPreview || syncPreview) && (
        <div className="rounded-2xl border-2 border-[#071A3E] bg-white p-4 sm:p-5 space-y-4 text-xs shadow-lg">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[#071A3E] font-display font-black text-sm">
                <Database className="w-4 h-4 text-[#00C2A8]" />
                Aperçu avant synchronisation vers Firebase (Confirmation Boss requise)
              </div>
              {syncPreview && (
                <p className="text-[11px] text-slate-600 font-semibold">
                  Sens : <strong className="text-[#071A3E]">{syncPreview.direction}</strong> · Projet{' '}
                  <span className="font-mono-num font-bold">{syncPreview.targetProjectId}</span> (base{' '}
                  <span className="font-mono-num">{syncPreview.targetDatabaseId}</span>)
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onCancelSync}
              disabled={syncingFirestore}
              aria-label="Fermer l’aperçu de synchronisation"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {loadingSyncPreview && !syncPreview ? (
            <div className="py-4 text-center text-slate-600 font-bold">
              Calcul de l’aperçu exact des collections à synchroniser...
            </div>
          ) : syncPreview ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-1">
                  <p className="font-extrabold text-emerald-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    Protection contre la perte de données
                  </p>
                  <p className="text-[11px] text-emerald-800 leading-snug">{syncPreview.deletionPolicy}</p>
                  <p className="text-[11px] font-bold text-emerald-900">
                    Une sauvegarde préalable automatique (AVANT_SYNC_FIREBASE) sera créée et vérifiée avant toute écriture.
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 space-y-1">
                  <p className="font-extrabold text-amber-950 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Ce qui peut être mis à jour / écrasé
                  </p>
                  <p className="text-[11px] text-amber-900 leading-snug">{syncPreview.overwriteWarning}</p>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 text-[#071A3E]">
                      <th className="px-3 py-2 font-extrabold">Collection Firestore cible</th>
                      <th className="px-3 py-2 font-extrabold">Éléments à écrire</th>
                      <th className="px-3 py-2 font-extrabold">Exemples / Portée</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {syncPreview.collections.map((col) => (
                      <tr key={col.collection}>
                        <td className="px-3 py-2 font-bold text-[#071A3E]">
                          <div>{col.label}</div>
                          <div className="text-[10px] font-mono text-slate-500">{col.collection}</div>
                        </td>
                        <td className="px-3 py-2 font-mono-num font-black text-sm text-[#071A3E]">
                          {col.recordCount}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          <div>{col.overwriteScope}</div>
                          {col.sampleIds.length > 0 && (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Ex. : {col.sampleIds.join(', ')}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 font-black text-[#071A3E]">
                      <td className="px-3 py-2">TOTAL À SYNCHRONISER</td>
                      <td className="px-3 py-2 font-mono-num text-sm">{syncPreview.totalRecordsToWrite}</td>
                      <td className="px-3 py-2 text-[10px] font-semibold text-slate-600">
                        Zéro suppression · Relecture de vérification après écriture
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onCancelSync}
                  disabled={syncingFirestore}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={onConfirmSync}
                  disabled={syncingFirestore}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold disabled:opacity-60"
                >
                  <Upload className="w-4 h-4" />
                  {syncingFirestore
                    ? 'Sauvegarde préalable + Synchronisation...'
                    : `Confirmer et synchroniser (${syncPreview.totalRecordsToWrite} éléments)`}
                </button>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* RAPPORT RÉEL APRÈS EXÉCUTION DE LA SYNCHRONISATION */}
      {syncReport && (
        <div
          className={`rounded-2xl border-2 p-4 space-y-3 text-xs ${
            syncReport.ok
              ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
              : 'bg-red-50 border-red-400 text-red-950'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="font-display font-black text-sm flex items-center gap-1.5">
                {syncReport.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-red-600" />
                )}
                {syncReport.summaryMessage}
              </p>
              <p className="text-[11px] font-semibold opacity-90">
                Sauvegarde préalable :{' '}
                <strong>
                  {syncReport.preSyncBackupVerified && syncReport.preSyncBackupFilename
                    ? `Créée et vérifiée (${syncReport.preSyncBackupFilename})`
                    : 'Non créée'}
                </strong>{' '}
                · Écrits : <strong className="font-mono-num">{syncReport.totalWritten}</strong> /{' '}
                <strong className="font-mono-num">{syncReport.totalAttempted}</strong> · Échecs :{' '}
                <strong className="font-mono-num">{syncReport.totalFailed}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={onDismissSyncReport}
              aria-label="Fermer le rapport de synchronisation"
              className="p-1 rounded-lg opacity-70 hover:opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {syncReport.errors.length > 0 && (
            <div className="rounded-xl bg-white/80 border border-red-200 p-2.5 space-y-1 text-[11px] text-red-800 font-bold">
              {syncReport.errors.map((err, idx) => (
                <div key={idx}>• {err}</div>
              ))}
            </div>
          )}

          {syncReport.collections.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {syncReport.collections.map((c) => (
                <div
                  key={c.collection}
                  className="rounded-xl bg-white/90 border border-slate-200 p-2.5 text-slate-800 space-y-0.5"
                >
                  <div className="font-extrabold text-[11px] text-[#071A3E]">{c.label}</div>
                  <div className="text-[10px] font-mono-num">
                    Écrits : <strong>{c.written}/{c.attempted}</strong> · Échecs :{' '}
                    <strong className={c.failed > 0 ? 'text-red-600' : 'text-emerald-700'}>{c.failed}</strong>
                  </div>
                  <div className="text-[10px]">
                    Relecture :{' '}
                    <strong className={c.verifiedReadable ? 'text-emerald-700' : 'text-red-600'}>
                      {c.verifiedReadable ? 'Vérifiée' : 'Échec'}
                    </strong>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
