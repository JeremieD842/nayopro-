import React, { useState } from 'react';
import { Database, RefreshCw, ShieldAlert, ShieldCheck, Copy, Check } from 'lucide-react';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { api } from '../../lib/api.ts';
import { firebaseAuth, firestoreDb, ADMIN_FOUNDER_UID } from '../../lib/firebase.ts';

interface AdminSourcesDiagnosticProps {
  uiCounts: {
    usersInState: number;
    nonAdminVisible: number;
    providersInState: number;
    paymentsInState: number;
    firestoreAbonnementsInState: number;
    firestorePaiementsRecusInState: number;
    firestoreReclamationsInState: number;
  };
}

interface FsCollectionProbe {
  collection: string;
  ok: boolean;
  count: number;
  errorCode?: string;
  errorMessage?: string;
  targetHits: string[];
}

const PROBED_COLLECTIONS = [
  'utilisateurs',
  'users',
  'experts',
  'entreprises',
  'vendeurs',
  'fournisseurs',
  'abonnements',
  'paiements_recus',
  'reclamations',
  'publicites',
  'sauvegardes_admin',
];

const TARGET_MATS = ['NAYO-CL-0003', 'NAYO-EX-0022', 'NAYO-EX-0023'];

export const AdminSourcesDiagnostic: React.FC<AdminSourcesDiagnosticProps> = ({ uiCounts }) => {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverDiag, setServerDiag] = useState<any | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [authDiag, setAuthDiag] = useState<{
    signedIn: boolean;
    email: string;
    uid: string;
    matchesFounderUid: boolean;
    adminDocExists: boolean | null;
    adminDocError: string | null;
  } | null>(null);
  const [fsProbes, setFsProbes] = useState<FsCollectionProbe[]>([]);
  const [localDiag, setLocalDiag] = useState<Array<{ key: string; countLabel: string }>>([]);
  const [copied, setCopied] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);

  const readLocalStorageSummary = () => {
    const summary: Array<{ key: string; countLabel: string }> = [];
    if (typeof window === 'undefined' || !window.localStorage) return summary;
    const knownKeys = [
      'nayopro_user_subscriptions_v1',
      'nayopro_deleted_user_ids_v1',
      'nayopro_pending_fs_user_deletes_v1',
      'nayopro_deleted_ad_ids',
      'nayopro_pending_fs_ad_deletes',
    ];
    for (const k of knownKeys) {
      const raw = window.localStorage.getItem(k);
      if (!raw) {
        summary.push({ key: k, countLabel: 'absent (0)' });
        continue;
      }
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          summary.push({ key: k, countLabel: `${parsed.length} élément(s)` });
        } else if (parsed && typeof parsed === 'object') {
          summary.push({ key: k, countLabel: `${Object.keys(parsed).length} clé(s)` });
        } else {
          summary.push({ key: k, countLabel: `${raw.length} car.` });
        }
      } catch {
        summary.push({ key: k, countLabel: `${raw.length} car. (texte)` });
      }
    }
    return summary;
  };

  const runDiagnostic = async () => {
    setLoading(true);
    setServerError(null);
    setServerDiag(null);
    setFsProbes([]);
    setCheckedAt(new Date().toISOString());

    // 1. Serveur Express (GET lecture seule)
    try {
      const res = await api.adminGetSourcesDiagnostic();
      setServerDiag(res);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Erreur lecture serveur');
    }

    // 2. Firebase Auth + vérification /admins/{uid}
    const fbUser = firebaseAuth.currentUser;
    if (!fbUser) {
      setAuthDiag({
        signedIn: false,
        email: '',
        uid: '',
        matchesFounderUid: false,
        adminDocExists: false,
        adminDocError: 'Aucun utilisateur Firebase Auth connecté dans ce navigateur.',
      });
    } else {
      let adminDocExists: boolean | null = null;
      let adminDocError: string | null = null;
      try {
        const snap = await getDoc(doc(firestoreDb, 'admins', fbUser.uid));
        adminDocExists = snap.exists();
      } catch (err) {
        const e = err as { code?: string; message?: string };
        adminDocExists = null;
        adminDocError = `${e?.code || 'error'}: ${e?.message || String(err)}`;
      }
      setAuthDiag({
        signedIn: true,
        email: fbUser.email || '',
        uid: fbUser.uid,
        matchesFounderUid: fbUser.uid === ADMIN_FOUNDER_UID,
        adminDocExists,
        adminDocError,
      });
    }

    // 3. Test individuel en lecture seule de chaque collection Firestore
    const shortTargets = TARGET_MATS.map((m) => m.replace(/^NAYO-/, ''));
    const probes: FsCollectionProbe[] = await Promise.all(
      PROBED_COLLECTIONS.map(async (colName) => {
        try {
          const snap = await getDocs(collection(firestoreDb, colName));
          const hits: string[] = [];
          for (const d of snap.docs) {
            const data = d.data() as Record<string, unknown>;
            const mat = String(data.matricule || '').trim().toUpperCase();
            const matShort = mat.replace(/^NAYO-/, '');
            if (mat && (TARGET_MATS.includes(mat) || shortTargets.includes(matShort))) {
              const st = String(data.subscriptionStatus || data.status || '—');
              hits.push(`${mat} (${st})`);
            }
          }
          return {
            collection: colName,
            ok: true,
            count: snap.size,
            targetHits: hits,
          };
        } catch (err) {
          const e = err as { code?: string; message?: string };
          return {
            collection: colName,
            ok: false,
            count: 0,
            errorCode: e?.code || 'error',
            errorMessage: e?.message || String(err),
            targetHits: [],
          };
        }
      })
    );
    setFsProbes(probes);

    // 4. Résumé localStorage (lecture seule, aucun secret)
    setLocalDiag(readLocalStorageSummary());
    setLoading(false);
  };

  const handleCopyReport = async () => {
    const payload = {
      checkedAt,
      uiCounts,
      server: serverDiag ? { environment: serverDiag.environment, counts: serverDiag.counts, targetChecks: serverDiag.targetChecks, samples: serverDiag.samples } : { error: serverError },
      firebaseAuth: authDiag,
      founderUidExpected: ADMIN_FOUNDER_UID,
      firestoreCollections: fsProbes,
      localStorage: localDiag,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="rounded-3xl border-2 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Database className="w-5 h-5 text-[#071A3E] dark:text-[#FFC107] shrink-0" />
          <div>
            <h3 className="font-display font-extrabold text-sm sm:text-base text-[#071A3E] dark:text-white">
              Diagnostic des sources de données (lecture seule)
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              Compare en direct : Base serveur Express, Firebase Auth + chaque collection Firestore, localStorage et compteurs UI. Aucune écriture.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {checkedAt && (
            <button
              type="button"
              onClick={() => void handleCopyReport()}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#071A3E] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copié' : 'Copier JSON'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const next = !open;
              setOpen(next);
              if (next && !serverDiag && !loading) void runDiagnostic();
            }}
            className="px-4 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs font-extrabold cursor-pointer"
          >
            {open ? 'Fermer diagnostic' : 'Ouvrir diagnostic sources'}
          </button>
        </div>
      </div>

      {open && (
        <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-700 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-600 dark:text-slate-300">
              {checkedAt ? `Dernière lecture : ${checkedAt}` : 'Prêt à lire les compteurs réels.'}
            </span>
            <button
              type="button"
              disabled={loading}
              onClick={() => void runDiagnostic()}
              className="px-3.5 py-1.5 rounded-xl bg-[#00C2A8] hover:bg-[#00aa93] text-[#071A3E] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Lecture en cours...' : 'ACTUALISER LE DIAGNOSTIC'}
            </button>
          </div>

          {/* 1. Comparatif rapide UI vs Serveur */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-1.5">
              <p className="font-extrabold text-[#071A3E] dark:text-white">
                1. Serveur Express (fichier DB en production)
              </p>
              {serverError && <p className="text-red-700 font-bold">{serverError}</p>}
              {serverDiag && (
                <div className="space-y-1 text-[11px] font-mono-num text-slate-700 dark:text-slate-200">
                  <p>Service : <strong>{serverDiag.environment?.kService}</strong> {serverDiag.environment?.kRevision ? `(${serverDiag.environment.kRevision})` : ''}</p>
                  <p>Chemin : <strong className="break-all">{serverDiag.environment?.dbPath}</strong></p>
                  <p>Taille : <strong>{serverDiag.environment?.dbFileSizeKb} Ko</strong> · Écrit : {serverDiag.environment?.lastSavedAt || serverDiag.environment?.dbFileMtimeIso || '—'}</p>
                  <p>
                    users: <strong>{serverDiag.counts?.usersTotal}</strong> (actifs non-admin: <strong>{serverDiag.counts?.usersNonAdminActive}</strong>, archivés: <strong>{serverDiag.counts?.usersArchived}</strong>)
                  </p>
                  <p>
                    providers: <strong>{serverDiag.counts?.providersTotal}</strong> (archivés: <strong>{serverDiag.counts?.providersArchived}</strong>) · payments: <strong>{serverDiag.counts?.payments}</strong> · paiementsRecus: <strong>{serverDiag.counts?.paiementsRecus}</strong> · reclamations: <strong>{serverDiag.counts?.reclamations}</strong>
                  </p>
                  <div className="pt-1 flex flex-wrap gap-1.5">
                    {(serverDiag.targetChecks || []).map((t: any) => (
                      <span
                        key={t.matricule}
                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          t.inUsers || t.inProviders ? 'bg-emerald-100 text-emerald-900' : 'bg-red-100 text-red-900'
                        }`}
                      >
                        {t.matricule}: {t.inUsers || t.inProviders ? `OUI (${t.inUsers ? 'U' : ''}${t.inProviders ? 'P' : ''})` : 'ABSENT'}
                      </span>
                    ))}
                  </div>
                  <p className="text-[10px] text-slate-500 pt-1">
                    Ex. matricules users: {(serverDiag.samples?.firstUserMatricules || []).join(', ')} … {(serverDiag.samples?.lastUserMatricules || []).join(', ')}
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-1.5">
              <p className="font-extrabold text-[#071A3E] dark:text-white">
                2. État actuellement affiché dans l’Admin (mémoire React)
              </p>
              <div className="space-y-1 text-[11px] font-mono-num text-slate-700 dark:text-slate-200">
                <p>data.users : <strong>{uiCounts.usersInState}</strong> · Membres visibles (non-admin) : <strong>{uiCounts.nonAdminVisible}</strong></p>
                <p>data.providers : <strong>{uiCounts.providersInState}</strong></p>
                <p>data.payments (serveur) : <strong>{uiCounts.paymentsInState}</strong></p>
                <p>firestoreAbonnements : <strong>{uiCounts.firestoreAbonnementsInState}</strong></p>
                <p>firestorePaiementsRecus : <strong>{uiCounts.firestorePaiementsRecusInState}</strong></p>
                <p>firestoreReclamations : <strong>{uiCounts.firestoreReclamationsInState}</strong></p>
              </div>
              <div className="pt-1.5 border-t border-slate-200 dark:border-slate-700 space-y-1">
                <p className="font-extrabold text-[#071A3E] dark:text-white">3. localStorage (navigateur)</p>
                {localDiag.map((item) => (
                  <p key={item.key} className="text-[10px] font-mono-num text-slate-600 dark:text-slate-300">
                    {item.key} : <strong>{item.countLabel}</strong>
                  </p>
                ))}
              </div>
            </div>
          </div>

          {/* 4. Session Firebase Auth + règles isAdmin() */}
          {authDiag && (
            <div
              className={`rounded-2xl border p-3 text-[11px] space-y-1 ${
                authDiag.matchesFounderUid || authDiag.adminDocExists
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}
            >
              <p className="font-extrabold flex items-center gap-1.5">
                {authDiag.matchesFounderUid || authDiag.adminDocExists ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-amber-700" />
                )}
                4. Firebase Auth côté navigateur (ce qui décide isAdmin() dans firestore.rules)
              </p>
              <p className="font-mono-num">
                Connecté : <strong>{authDiag.signedIn ? 'OUI' : 'NON'}</strong> · Email : <strong>{authDiag.email || '—'}</strong> · UID : <strong>{authDiag.uid || '—'}</strong>
              </p>
              <p className="font-mono-num">
                Correspond à UID Fondateur ({ADMIN_FOUNDER_UID}) : <strong>{authDiag.matchesFounderUid ? 'OUI' : 'NON'}</strong> · Doc /admins/&#123;uid&#125; existe : <strong>{authDiag.adminDocExists === null ? 'ERREUR' : authDiag.adminDocExists ? 'OUI' : 'NON'}</strong>
              </p>
              {authDiag.adminDocError && <p className="text-red-700 font-bold">Détail /admins/&#123;uid&#125; : {authDiag.adminDocError}</p>}
            </div>
          )}

          {/* 5. Chaque collection Firestore testée individuellement */}
          {fsProbes.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2">
              <p className="font-extrabold text-[#071A3E] dark:text-white">
                5. Compteurs Firestore par collection (lecture individuelle)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {fsProbes.map((p) => (
                  <div
                    key={p.collection}
                    className={`rounded-xl border p-2 text-[11px] font-mono-num ${
                      p.ok
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                        : 'border-red-200 bg-red-50/70 text-red-900'
                    }`}
                  >
                    <p className="font-black">
                      {p.collection} : {p.ok ? `${p.count} doc(s)` : 'REFUSÉ'}
                    </p>
                    {!p.ok && (
                      <p className="text-[10px] break-words">
                        {p.errorCode} — {p.errorMessage}
                      </p>
                    )}
                    {p.ok && p.targetHits.length > 0 && (
                      <p className="text-[10px] font-bold text-emerald-800 pt-0.5">
                        Cibles : {p.targetHits.join(' · ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
