import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FlaskConical,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  Rule23IsolatedRestoreTestReport,
  Rule23ServerAuditReport,
} from '../../server/databaseProtectionRule23.ts';
import { api } from '../lib/api.ts';
import {
  ensureAdminFirebaseSession,
  subscribeFirebaseAdminAuth,
} from '../lib/firebase.ts';
import {
  photographLiveFirestoreCollections,
  runRule23FirestoreIsolatedRestoreTest,
  type FirestoreCollectionPhotoEntry,
  type Rule23FirestoreRestoreTestReport,
} from '../lib/rule23ProtectionClient.ts';

export const AdminRule23ProtectionPanel: React.FC = () => {
  const [auditReport, setAuditReport] = useState<Rule23ServerAuditReport | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [probingLive, setProbingLive] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const [fsPhoto, setFsPhoto] = useState<{
    bossSignedIn: boolean;
    entries: FirestoreCollectionPhotoEntry[];
    capturedAtIso: string;
  } | null>(null);
  const [loadingFsPhoto, setLoadingFsPhoto] = useState(false);

  const [runningTest, setRunningTest] = useState(false);
  const [serverTestResult, setServerTestResult] = useState<Rule23IsolatedRestoreTestReport | null>(null);
  const [firestoreTestResult, setFirestoreTestResult] = useState<Rule23FirestoreRestoreTestReport | null>(null);
  const [showOpsInventory, setShowOpsInventory] = useState(false);

  const loadAudit = useCallback(async (probeLive = false) => {
    if (probeLive) {
      setProbingLive(true);
    } else {
      setLoadingAudit(true);
    }
    setAuditError(null);
    try {
      const report = await api.adminGetRule23Audit(probeLive);
      setAuditReport(report);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Erreur chargement audit Règle 23.');
    } finally {
      setLoadingAudit(false);
      setProbingLive(false);
    }
  }, []);

  const loadFirestorePhoto = useCallback(async () => {
    setLoadingFsPhoto(true);
    try {
      const photo = await photographLiveFirestoreCollections();
      setFsPhoto(photo);
    } finally {
      setLoadingFsPhoto(false);
    }
  }, []);

  useEffect(() => {
    void loadAudit(false);
    void loadFirestorePhoto();
    const unsub = subscribeFirebaseAdminAuth(() => {
      void loadFirestorePhoto();
    });
    return () => unsub();
  }, [loadAudit, loadFirestorePhoto]);

  const handleConnectBossFirebase = async () => {
    try {
      await ensureAdminFirebaseSession({
        interactive: true,
        preferPopupImmediately: true,
        forceTokenRefresh: true,
      });
      await loadFirestorePhoto();
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Connexion Firebase Boss requise.');
    }
  };

  const handleRunIsolatedTest23 = async () => {
    setRunningTest(true);
    setAuditError(null);
    try {
      const [srvRes, fsRes] = await Promise.all([
        api.adminRunRule23TestRestore(),
        runRule23FirestoreIsolatedRestoreTest(),
      ]);
      setServerTestResult(srvRes);
      setFirestoreTestResult(fsRes);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Erreur lors du test isolé TEST REGLE 23.');
    } finally {
      setRunningTest(false);
    }
  };

  const serverCounts = auditReport?.photography.serverCollections || {};
  const invariants = auditReport?.photography.securityInvariants;

  return (
    <div className="bg-white rounded-3xl border-2 border-[#071A3E] p-5 sm:p-6 shadow-md space-y-5 text-xs">
      {/* En-tête */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-teal-800">
            <ShieldCheck className="w-4 h-4 text-[#00C2A8]" />
            Règle 23 — Protection stricte de la base &amp; retour arrière contrôlé
          </div>
          <h3 className="font-display font-black text-base sm:text-lg text-[#071A3E]">
            Audit d’identité Firebase, Verrous &amp; Photographie réelle
          </h3>
          <p className="text-slate-600 leading-relaxed max-w-3xl">
            Projet officiel unique <code className="font-mono font-bold text-[#071A3E]">nayopro-gratuit</code> et base
            nommée verrouillés sans bascule vers <code className="font-mono text-red-700">(default)</code> ni projet
            non autorisé, aucune réinitialisation sur erreur, migrations compatibles réversibles et restauration isolée
            sur <code className="font-mono font-bold">TEST REGLE 23</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loadingAudit || probingLive}
            onClick={() => void loadAudit(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#071A3E] font-bold disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingAudit || probingLive ? 'animate-spin' : ''}`} />
            {probingLive ? 'Sondage réseau...' : 'Audit complet + sonde HTTP'}
          </button>
          <button
            type="button"
            disabled={runningTest}
            onClick={() => void handleRunIsolatedTest23()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0D3678] text-[#FFC107] font-black disabled:opacity-50"
          >
            <FlaskConical className={`w-3.5 h-3.5 ${runningTest ? 'animate-pulse' : ''}`} />
            {runningTest ? 'Test TEST REGLE 23...' : 'Tester restauration (TEST REGLE 23)'}
          </button>
        </div>
      </div>

      {auditError && (
        <div className="rounded-xl bg-red-50 border border-red-300 px-3.5 py-2.5 text-red-900 font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 text-red-600" />
          <span>{auditError}</span>
        </div>
      )}

      {/* 1. Audit d'identité & Explication de l'écart sans bascule */}
      {auditReport && (
        <div className="space-y-3">
          {(() => {
            const aligned =
              auditReport.identity.matchesProject &&
              auditReport.identity.matchesDatabase &&
              auditReport.identity.matchesBucket;
            return (
              <div
                className={`rounded-2xl border p-4 space-y-2.5 ${
                  aligned
                    ? 'border-emerald-300 bg-emerald-50/70'
                    : 'border-amber-300 bg-amber-50/70'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-[#071A3E] flex items-center gap-1.5">
                    {aligned ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    )}
                    {aligned
                      ? 'Identité Firebase conforme — Projet officiel nayopro-gratuit verrouillé'
                      : 'Écart d’identité Firebase détecté (Verrou Règle 23 actif)'}
                  </span>
                  <span
                    className={`font-mono-num font-black text-[11px] ${
                      aligned ? 'text-emerald-950' : 'text-amber-950'
                    }`}
                  >
                    Projet &amp; base verrouillés · Bascule autonome : NON
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1">
                    <div className="font-extrabold text-[#071A3E]">Configuration active réelle (Client &amp; Serveur)</div>
                    <div className="font-mono text-[11px] text-slate-700 break-all">
                      Projet : <strong>{auditReport.identity.configured.projectId}</strong>
                    </div>
                    <div className="font-mono text-[11px] text-slate-700 break-all">
                      Base : <strong>{auditReport.identity.configured.firestoreDatabaseId}</strong>
                    </div>
                    <div className="font-mono text-[11px] text-slate-700 break-all">
                      Bucket : <strong>{auditReport.identity.configured.storageBucket}</strong>
                    </div>
                  </div>

                  <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1">
                    <div className="font-extrabold text-[#071A3E]">Cible officielle unique Règle 23 (Amendement Boss)</div>
                    <div className="font-mono text-[11px] text-slate-700 break-all">
                      Projet : <strong>{auditReport.identity.mandated.projectId}</strong>{' '}
                      {auditReport.identity.matchesProject ? '✓ Identique' : '≠ écart détecté'}
                    </div>
                    <div className="font-mono text-[11px] text-slate-700 break-all">
                      Base : <strong>{auditReport.identity.mandated.firestoreDatabaseId}</strong>{' '}
                      {auditReport.identity.matchesDatabase ? '✓ Identique' : '≠ écart détecté'}
                    </div>
                    <div className="font-mono text-[11px] text-slate-700 break-all">
                      Bucket : <strong>{auditReport.identity.mandated.storageBucket}</strong>{' '}
                      {auditReport.identity.matchesBucket ? '✓ Identique' : '≠ écart détecté'}
                    </div>
                  </div>
                </div>

                <p
                  className={`text-[11px] leading-relaxed font-semibold ${
                    aligned ? 'text-emerald-950' : 'text-amber-950'
                  }`}
                >
                  {auditReport.identity.discrepancySummary}
                </p>
                <p className="text-[11px] text-slate-700 leading-relaxed">
                  <strong>Statut verrou :</strong> {auditReport.identity.recommendedBossAction}
                </p>

                {auditReport.liveHttpProbes.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                    {auditReport.liveHttpProbes.map((probe) => (
                      <div
                        key={probe.target}
                        className={`rounded-xl border px-3 py-2 text-[11px] ${
                          probe.ok
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                            : 'bg-white border-slate-200 text-slate-800'
                        }`}
                      >
                        <div className="font-extrabold flex items-center justify-between gap-2">
                          <span>{probe.target}</span>
                          <span className="font-mono-num">HTTP {probe.httpStatus || 'ERR'}</span>
                        </div>
                        <p className="text-[10px] mt-0.5 text-slate-600">{probe.note}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* 2. Interdictions verrouillées */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {auditReport.prohibitions.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3 flex items-start gap-2.5"
              >
                <Lock className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold text-[#071A3E]">{p.title}</p>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">{p.detail}</p>
                </div>
              </div>
            ))}
          </div>

          {/* 3. Photographie de la base (Serveur + Firestore) */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-[#071A3E] flex items-center gap-1.5">
                <Database className="w-4 h-4 text-[#00C2A8]" />
                Photographie réelle de la base (Serveur JSON + Firestore)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!fsPhoto?.bossSignedIn && (
                  <button
                    type="button"
                    onClick={() => void handleConnectBossFirebase()}
                    className="px-2.5 py-1 rounded-lg bg-[#071A3E] text-white font-bold text-[11px]"
                  >
                    Connecter Boss Firebase (comptes privés)
                  </button>
                )}
                <button
                  type="button"
                  disabled={loadingFsPhoto}
                  onClick={() => void loadFirestorePhoto()}
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold text-[11px]"
                >
                  {loadingFsPhoto ? 'Lecture...' : 'Actualiser compteurs'}
                </button>
              </div>
            </div>

            {invariants && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div className="rounded-xl bg-white border border-slate-200 p-2.5">
                  <p className="text-[10px] font-bold text-slate-500">Comptes serveur</p>
                  <p className="font-mono-num font-black text-base text-[#071A3E]">{invariants.totalUsers}</p>
                </div>
                <div className="rounded-xl bg-white border border-slate-200 p-2.5">
                  <p className="text-[10px] font-bold text-slate-500">Pubs TV vidéo actives</p>
                  <p className="font-mono-num font-black text-base text-[#071A3E]">{invariants.activeTvVideoAds}</p>
                </div>
                <div className="rounded-xl bg-white border border-slate-200 p-2.5">
                  <p className="text-[10px] font-bold text-slate-500">Corbeille R22</p>
                  <p className="font-mono-num font-black text-base text-[#071A3E]">{invariants.fileTrashCount}</p>
                </div>
                <div className="rounded-xl bg-white border border-slate-200 p-2.5">
                  <p className="text-[10px] font-bold text-slate-500">Marché Ciel Ouvert</p>
                  <p className="font-mono-num font-black text-sm text-[#071A3E]">
                    {invariants.marcheCielOuvertEnabled ? 'OUVERT' : 'DÉSACTIVÉ'}
                  </p>
                </div>
                <div className="rounded-xl bg-white border border-slate-200 p-2.5">
                  <p className="text-[10px] font-bold text-slate-500">Sauvegardes coffre</p>
                  <p className="font-mono-num font-black text-base text-[#071A3E]">{invariants.vaultBackupsCount}</p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1.5">
                <p className="font-extrabold text-[#071A3E] text-[11px]">Collections Serveur (data/nayopro-db.json)</p>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                  {Object.entries(serverCounts).map(([key, count]) => (
                    <div key={key} className="flex items-center justify-between border-b border-slate-100 py-0.5">
                      <span className="font-mono text-slate-600 truncate">{key}</span>
                      <strong className="font-mono-num text-[#071A3E]">{count}</strong>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-1.5">
                <p className="font-extrabold text-[#071A3E] text-[11px]">
                  Collections Firestore ({fsPhoto?.bossSignedIn ? 'Session Boss active' : 'Lecture publique seule'})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                  {(fsPhoto?.entries || []).map((item) => (
                    <div
                      key={item.collection}
                      className="flex items-center justify-between border-b border-slate-100 py-0.5 gap-2"
                    >
                      <span className="font-mono text-slate-600 truncate" title={item.label}>
                        {item.collection}
                      </span>
                      <strong className="font-mono-num text-[#071A3E] shrink-0">
                        {item.count !== null ? item.count : 'Protégé'}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowOpsInventory((v) => !v)}
                className="text-[11px] font-bold text-[#071A3E] underline"
              >
                {showOpsInventory
                  ? 'Masquer l’inventaire des fonctions de suppression/restauration auditées'
                  : `Voir les ${auditReport.dangerousOperationsInventory.length} fonctions de suppression/restauration verrouillées`}
              </button>
              {showOpsInventory && (
                <div className="mt-2 space-y-1.5">
                  {auditReport.dangerousOperationsInventory.map((op) => (
                    <div key={op.location} className="rounded-xl bg-white border border-slate-200 p-2.5 text-[11px]">
                      <p className="font-mono font-bold text-[#071A3E]">{op.location}</p>
                      <p className="text-slate-700 mt-0.5">{op.action}</p>
                      <p className="text-emerald-800 font-semibold mt-0.5">Verrou : {op.protection}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. Résultat du test isolé TEST REGLE 23 */}
      {(serverTestResult || firestoreTestResult) && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          <p className="font-extrabold text-[#071A3E] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            Résultat du test isolé de migration et retour arrière contrôlé (TEST REGLE 23)
          </p>

          {serverTestResult && (
            <div
              className={`rounded-xl border p-3 space-y-1 ${
                serverTestResult.ok
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-red-50 border-red-300 text-red-950'
              }`}
            >
              <p className="font-bold">{serverTestResult.detail}</p>
              <p className="font-mono text-[10px]">
                SHA-256 snapshot : {serverTestResult.snapshotSha256.slice(0, 16)}... · SHA-256 restauré :{' '}
                {serverTestResult.restoredSha256.slice(0, 16)}... · Comptes intacts :{' '}
                {serverTestResult.productionIntegrityCheck.usersBefore} →{' '}
                {serverTestResult.productionIntegrityCheck.usersAfter} · Pubs TV :{' '}
                {serverTestResult.productionIntegrityCheck.activeAdsBefore} →{' '}
                {serverTestResult.productionIntegrityCheck.activeAdsAfter}
              </p>
            </div>
          )}

          {firestoreTestResult && (
            <div
              className={`rounded-xl border p-3 space-y-1 ${
                firestoreTestResult.ok
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}
            >
              <p className="font-bold">{firestoreTestResult.summary}</p>
              {firestoreTestResult.error && (
                <p className="text-[11px] font-semibold">{firestoreTestResult.error}</p>
              )}
              <p className="font-mono text-[10px]">
                Doc : {firestoreTestResult.collection}/{firestoreTestResult.docId} · Créé :{' '}
                {firestoreTestResult.created ? 'OUI' : 'NON'} · Migré &amp; rollback :{' '}
                {firestoreTestResult.rolledBackAndPreservedRecentField ? 'OUI' : 'NON'} · Restauré &amp; relu :{' '}
                {firestoreTestResult.verifiedFromServer ? 'OUI' : 'NON'} · Nettoyé :{' '}
                {firestoreTestResult.verifiedDeletedFromServer ? 'OUI' : 'NON'}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
