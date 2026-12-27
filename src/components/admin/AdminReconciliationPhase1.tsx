import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileSearch,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { collection, getDocs } from 'firebase/firestore';
import { firestoreDb } from '../../lib/firebase.ts';
import { normalizePhoneDigits } from '../../lib/currencyMath.ts';

type FlagCode =
  | 'CONFLIT_STATUT'
  | 'DOUBLON_PROBABLE'
  | 'DOUBLON_TEL_NOM_DIFF'
  | 'SANS_EMAIL_NI_TEL'
  | 'DEMO_SEED'
  | 'MASQUE_LOCAL';

interface RawPersonDoc {
  collection: string;
  docId: string;
  userId: string;
  linkedPersonId: string;
  matricule: string;
  name: string;
  nameNorm: string;
  email: string;
  phoneRaw: string;
  phoneNorm9: string;
  role: string;
  category: string;
  status: string;
  endAt: string;
  createdAt: string;
  isDemoSeed: boolean;
  demoReasons: string[];
  isLocallyHidden: boolean;
}

interface PersonCluster {
  clusterId: string;
  primaryName: string;
  matricules: string[];
  emails: string[];
  phones: string[];
  collections: string[];
  statuses: string[];
  hasStatusConflict: boolean;
  hasDuplicateDocs: boolean;
  hasSharedPhoneDifferentName: boolean;
  missingContact: boolean;
  isDemoSeed: boolean;
  isLocallyHidden: boolean;
  flags: FlagCode[];
  docs: RawPersonDoc[];
}

interface ReconciliationReport {
  generatedAt: string;
  readOnly: true;
  collectionCounts: Record<string, { ok: boolean; count: number; error?: string }>;
  totalDocsScanned: number;
  localHiddenIds: string[];
  pendingLocalDeleteIds: string[];
  clusters: PersonCluster[];
  sharedPhoneConflicts: Array<{
    phoneNorm9: string;
    names: string[];
    docs: Array<{ collection: string; docId: string; matricule: string; name: string; email: string }>;
  }>;
  summary: {
    totalClusters: number;
    realAccounts: number;
    demoSeeds: number;
    statusConflicts: number;
    probableDuplicates: number;
    sharedPhoneDiffNames: number;
    missingContact: number;
    locallyHidden: number;
  };
}

const SCAN_COLLECTIONS = [
  'utilisateurs',
  'users',
  'experts',
  'entreprises',
  'vendeurs',
  'fournisseurs',
];

const DEMO_MAT_EXACT = new Set([
  'NAYO-EX-0001', 'NAYO-EX-0002', 'NAYO-EX-0003', 'NAYO-EX-0004', 'NAYO-EX-0005',
  'NAYO-EX-0006', 'NAYO-EX-0007', 'NAYO-EX-0008', 'NAYO-EX-0009', 'NAYO-EX-0010',
  'NAYO-EX-0011', 'NAYO-EX-0012', 'NAYO-EX-0013', 'NAYO-EX-0014', 'NAYO-EX-0015',
  'NAYO-EX-0016', 'NAYO-EX-0017', 'NAYO-EX-0018', 'NAYO-EX-0019',
  'NAYO-VD-0001', 'NAYO-VD-0002', 'NAYO-VD-0003',
  'NAYO-FO-0001',
  'NAYO-EN-0001', 'NAYO-EN-0002', 'NAYO-EN-0003',
  'NAYO-CL-9121UX7',
]);

const DEMO_ID_PREFIXES = [
  'usr-exp-',
  'usr-ven-',
  'usr-comp-',
  'exp-',
  'ven-',
  'comp-',
  'prv-test-',
  'usr-client-demo',
];

const normalizeNameTokens = (raw: string): string =>
  String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(' ');

const normalizeStatusBucket = (raw: string): string => {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return 'VIDE';
  if (s === 'ACTIF' || s === 'ACTIVE') return 'ACTIF';
  if (s.includes('ATTENTE') || s === 'PENDING') return 'EN ATTENTE';
  if (s.includes('EXPIR')) return 'EXPIRÉ';
  if (s.includes('SUSPEND')) return 'SUSPENDU';
  if (s.includes('INACTIF') || s === 'INACTIVE') return 'INACTIF';
  return s;
};

const toIsoStringSafe = (val: unknown): string => {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return '';
    }
  }
  return '';
};

const detectDemoSeed = (docId: string, mat: string, email: string, name: string): { isDemo: boolean; reasons: string[] } => {
  const reasons: string[] = [];
  const e = email.toLowerCase();
  const idLower = docId.toLowerCase();
  const m = mat.toUpperCase();

  if (DEMO_MAT_EXACT.has(m)) reasons.push(`matricule seed (${m})`);
  if (e.endsWith('@nayopro-demo.cd') || e.endsWith('@congobat-demo.cd') || e.endsWith('@digitalhub-kin.cd')) {
    reasons.push(`email démo (${e})`);
  }
  if (e === 'test@nayopro.pro' || e === 'expert@test.com' || e === 'entreprise@test.com' || e === 'client@test.com') {
    reasons.push(`email test (${e})`);
  }
  if (DEMO_ID_PREFIXES.some((pref) => idLower.startsWith(pref)) || docId === 'JgR34kkwR8hRFHxzkC8K') {
    reasons.push(`ID seed (${docId})`);
  }
  if (/\bd[eé]mo\b/i.test(name) || /^test google$/i.test(name.trim())) {
    reasons.push('nom démo/test');
  }
  return { isDemo: reasons.length > 0, reasons };
};

const readLocalIdList = (key: string): string[] => {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map((x) => String(x)).filter(Boolean);
    if (parsed && typeof parsed === 'object') return Object.keys(parsed);
    return [];
  } catch {
    return [];
  }
};

type FilterKey =
  | 'ALL'
  | 'CONFLIT_STATUT'
  | 'DOUBLON_PROBABLE'
  | 'DOUBLON_TEL_NOM_DIFF'
  | 'SANS_EMAIL_NI_TEL'
  | 'DEMO_SEED'
  | 'REEL'
  | 'MASQUE_LOCAL';

export const AdminReconciliationPhase1: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<ReconciliationReport | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>('ALL');
  const [copied, setCopied] = useState(false);

  const generateReport = async () => {
    setLoading(true);
    setErrorMsg(null);
    setReport(null);

    try {
      const localHiddenIds = readLocalIdList('nayopro_deleted_user_ids_v1');
      const pendingLocalDeleteIds = readLocalIdList('nayopro_pending_fs_user_deletes_v1');
      const hiddenSet = new Set([...localHiddenIds, ...pendingLocalDeleteIds]);

      const collectionCounts: ReconciliationReport['collectionCounts'] = {};
      const allDocs: RawPersonDoc[] = [];

      // LECTURE SEULE STRICTE (getDocs uniquement — aucune écriture)
      for (const colName of SCAN_COLLECTIONS) {
        try {
          const snap = await getDocs(collection(firestoreDb, colName));
          collectionCounts[colName] = { ok: true, count: snap.size };
          for (const d of snap.docs) {
            const raw = d.data() as Record<string, unknown>;
            const matricule = String(raw.matricule || '').trim().toUpperCase();
            const name = String(raw.name || raw.nom || raw.companyName || raw.shopName || '').trim();
            const email = String(raw.email || '').trim().toLowerCase();
            const phoneRaw = String(raw.phone || raw.telephone || raw.whatsapp || '').trim();
            const phoneDigits = normalizePhoneDigits(phoneRaw);
            const phoneNorm9 = phoneDigits.length >= 9 ? phoneDigits.slice(-9) : '';
            const userId = String(raw.userId || raw.ownerUid || '').trim();
            const linkedPersonId = String(raw.linkedPersonId || '').trim();
            const status = normalizeStatusBucket(String(raw.subscriptionStatus || raw.status || raw.statut || ''));
            const endAt = toIsoStringSafe(raw.subscriptionEndAt || raw.expiresAt || raw.endAt);
            const createdAt = toIsoStringSafe(raw.createdAt || raw.dateCreation);
            const role = String(raw.role || '').trim().toUpperCase();
            const category = String(raw.accountCategory || raw.category || '').trim().toUpperCase();
            const demo = detectDemoSeed(d.id, matricule, email, name);

            allDocs.push({
              collection: colName,
              docId: d.id,
              userId,
              linkedPersonId,
              matricule,
              name,
              nameNorm: normalizeNameTokens(name),
              email,
              phoneRaw,
              phoneNorm9,
              role,
              category,
              status,
              endAt,
              createdAt,
              isDemoSeed: demo.isDemo,
              demoReasons: demo.reasons,
              isLocallyHidden: hiddenSet.has(d.id) || (userId ? hiddenSet.has(userId) : false),
            });
          }
        } catch (err) {
          const e = err as { code?: string; message?: string };
          collectionCounts[colName] = {
            ok: false,
            count: 0,
            error: `${e?.code || 'error'}: ${e?.message || String(err)}`,
          };
        }
      }

      // Union-Find : regroupement STRICT (ID / userId / linkedPersonId / email non vide / tél + MÊME nom)
      // Le téléphone seul avec noms différents N'EST JAMAIS fusionné silencieusement (Condition 2).
      const parent = allDocs.map((_, i) => i);
      const find = (x: number): number => {
        while (parent[x] !== x) {
          parent[x] = parent[parent[x]];
          x = parent[x];
        }
        return x;
      };
      const union = (a: number, b: number) => {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) parent[rb] = ra;
      };

      const keyToIdx = new Map<string, number>();
      const linkByKey = (key: string, idx: number) => {
        if (!key) return;
        const prev = keyToIdx.get(key);
        if (prev !== undefined) union(prev, idx);
        else keyToIdx.set(key, idx);
      };

      allDocs.forEach((docItem, idx) => {
        if (docItem.docId) linkByKey(`id:${docItem.docId}`, idx);
        if (docItem.userId) linkByKey(`id:${docItem.userId}`, idx);
        if (docItem.linkedPersonId) linkByKey(`lp:${docItem.linkedPersonId}`, idx);
        if (docItem.email && docItem.email.includes('@')) linkByKey(`em:${docItem.email}`, idx);
        if (docItem.phoneNorm9 && docItem.nameNorm) {
          linkByKey(`phn:${docItem.phoneNorm9}|${docItem.nameNorm}`, idx);
        }
      });

      const byRoot = new Map<number, RawPersonDoc[]>();
      allDocs.forEach((docItem, idx) => {
        const r = find(idx);
        const list = byRoot.get(r) || [];
        list.push(docItem);
        byRoot.set(r, list);
      });

      // Détection séparée des téléphones partagés entre noms différents
      const byPhoneOnly = new Map<string, RawPersonDoc[]>();
      for (const docItem of allDocs) {
        if (!docItem.phoneNorm9) continue;
        const list = byPhoneOnly.get(docItem.phoneNorm9) || [];
        list.push(docItem);
        byPhoneOnly.set(docItem.phoneNorm9, list);
      }
      const sharedPhoneDiffDocs = new Set<string>();
      const sharedPhoneConflicts: ReconciliationReport['sharedPhoneConflicts'] = [];
      for (const [phoneNorm9, list] of byPhoneOnly.entries()) {
        const distinctNames = Array.from(new Set(list.map((x) => x.nameNorm).filter(Boolean)));
        if (distinctNames.length >= 2) {
          list.forEach((x) => sharedPhoneDiffDocs.add(`${x.collection}/${x.docId}`));
          sharedPhoneConflicts.push({
            phoneNorm9,
            names: Array.from(new Set(list.map((x) => x.name || '(sans nom)'))),
            docs: list.map((x) => ({
              collection: x.collection,
              docId: x.docId,
              matricule: x.matricule,
              name: x.name,
              email: x.email,
            })),
          });
        }
      }

      const clusters: PersonCluster[] = Array.from(byRoot.values()).map((docs, i) => {
        const matricules = Array.from(new Set(docs.map((d) => d.matricule).filter(Boolean)));
        const emails = Array.from(new Set(docs.map((d) => d.email).filter(Boolean)));
        const phones = Array.from(new Set(docs.map((d) => (d.phoneNorm9 ? `+243${d.phoneNorm9}` : '')).filter(Boolean)));
        const collections = Array.from(new Set(docs.map((d) => d.collection)));
        const statuses = Array.from(new Set(docs.map((d) => d.status).filter((s) => s && s !== 'VIDE')));
        const hasStatusConflict = statuses.length >= 2;

        // Doublon probable : plusieurs docs dans la même collection, ou copie utilisateurs + users, ou >1 matricule CL/EX distinct
        const colCounts = new Map<string, number>();
        for (const d of docs) colCounts.set(d.collection, (colCounts.get(d.collection) || 0) + 1);
        const dupSameCol = Array.from(colCounts.values()).some((n) => n >= 2);
        const dupUsersCollections = collections.includes('utilisateurs') && collections.includes('users');
        const hasDuplicateDocs = dupSameCol || dupUsersCollections || matricules.length >= 2;

        const hasSharedPhoneDifferentName = docs.some((d) => sharedPhoneDiffDocs.has(`${d.collection}/${d.docId}`));
        const missingContact = emails.length === 0 && phones.length === 0;
        const isDemoSeed = docs.some((d) => d.isDemoSeed);
        const isLocallyHidden = docs.some((d) => d.isLocallyHidden);

        const flags: FlagCode[] = [];
        if (hasStatusConflict) flags.push('CONFLIT_STATUT');
        if (hasDuplicateDocs) flags.push('DOUBLON_PROBABLE');
        if (hasSharedPhoneDifferentName) flags.push('DOUBLON_TEL_NOM_DIFF');
        if (missingContact) flags.push('SANS_EMAIL_NI_TEL');
        if (isDemoSeed) flags.push('DEMO_SEED');
        if (isLocallyHidden) flags.push('MASQUE_LOCAL');

        const primaryName = docs.find((d) => d.name)?.name || matricules[0] || docs[0].docId;
        return {
          clusterId: `P-${String(i + 1).padStart(3, '0')}`,
          primaryName,
          matricules,
          emails,
          phones,
          collections,
          statuses,
          hasStatusConflict,
          hasDuplicateDocs,
          hasSharedPhoneDifferentName,
          missingContact,
          isDemoSeed,
          isLocallyHidden,
          flags,
          docs,
        };
      });

      // Tri : conflits et vrais comptes en premier
      clusters.sort((a, b) => {
        const score = (c: PersonCluster) =>
          (c.hasStatusConflict ? 100 : 0) +
          (!c.isDemoSeed ? 50 : 0) +
          (c.hasSharedPhoneDifferentName ? 30 : 0) +
          (c.hasDuplicateDocs ? 20 : 0) +
          (c.isLocallyHidden ? 15 : 0) +
          (c.missingContact ? 5 : 0);
        return score(b) - score(a) || a.primaryName.localeCompare(b.primaryName);
      });

      setReport({
        generatedAt: new Date().toISOString(),
        readOnly: true,
        collectionCounts,
        totalDocsScanned: allDocs.length,
        localHiddenIds,
        pendingLocalDeleteIds,
        clusters,
        sharedPhoneConflicts,
        summary: {
          totalClusters: clusters.length,
          realAccounts: clusters.filter((c) => !c.isDemoSeed).length,
          demoSeeds: clusters.filter((c) => c.isDemoSeed).length,
          statusConflicts: clusters.filter((c) => c.hasStatusConflict).length,
          probableDuplicates: clusters.filter((c) => c.hasDuplicateDocs).length,
          sharedPhoneDiffNames: clusters.filter((c) => c.hasSharedPhoneDifferentName).length,
          missingContact: clusters.filter((c) => c.missingContact).length,
          locallyHidden: clusters.filter((c) => c.isLocallyHidden).length,
        },
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lecture Firestore Phase 1.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyJson = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nayopro-phase1-rapprochement-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const visibleClusters = (report?.clusters || []).filter((c) => {
    if (filter === 'ALL') return true;
    if (filter === 'REEL') return !c.isDemoSeed;
    return c.flags.includes(filter);
  });

  const flagBadgeClass: Record<FlagCode, string> = {
    CONFLIT_STATUT: 'bg-red-600 text-white',
    DOUBLON_PROBABLE: 'bg-amber-500 text-[#071A3E]',
    DOUBLON_TEL_NOM_DIFF: 'bg-orange-600 text-white',
    SANS_EMAIL_NI_TEL: 'bg-slate-600 text-white',
    DEMO_SEED: 'bg-sky-100 text-sky-900 border border-sky-300',
    MASQUE_LOCAL: 'bg-purple-600 text-white',
  };

  return (
    <div className="rounded-3xl border-2 border-[#00C2A8] bg-teal-50/40 dark:bg-teal-950/20 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <FileSearch className="w-5 h-5 text-[#071A3E] dark:text-[#00C2A8] shrink-0" />
          <div>
            <h3 className="font-display font-extrabold text-sm sm:text-base text-[#071A3E] dark:text-white">
              PHASE 1 — Rapport de rapprochement Firestore (100% lecture seule)
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              Scanne utilisateurs, users, experts, entreprises, vendeurs, fournisseurs + IDs masqués localStorage. Zéro écriture dans Firestore.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next && !report && !loading) void generateReport();
          }}
          className="px-4 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] text-xs font-extrabold cursor-pointer"
        >
          {open ? 'Fermer rapport Phase 1' : 'Ouvrir rapport Phase 1'}
        </button>
      </div>

      {open && (
        <div className="space-y-4 pt-2 border-t border-teal-200 dark:border-teal-800 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void generateReport()}
              className="px-4 py-2 rounded-xl bg-[#00C2A8] hover:bg-[#00ab94] text-[#071A3E] font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Lecture Firestore...' : 'GÉNÉRER LE RAPPORT (LECTURE SEULE)'}
            </button>
            {report && (
              <>
                <button
                  type="button"
                  onClick={() => void handleCopyJson()}
                  className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-[#071A3E] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'JSON copié !' : 'Copier JSON complet'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-[#071A3E] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Télécharger JSON
                </button>
              </>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-red-900 font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {report && (
            <div className="space-y-4">
              {/* Compteurs collections scannées */}
              <div className="flex flex-wrap gap-2 text-[11px] font-mono-num">
                {Object.entries(report.collectionCounts).map(([col, info]) => (
                  <span
                    key={col}
                    className={`px-2.5 py-1 rounded-lg border font-bold ${
                      info.ok
                        ? 'bg-white border-emerald-300 text-emerald-950'
                        : 'bg-red-50 border-red-300 text-red-900'
                    }`}
                  >
                    {col}: {info.ok ? `${info.count} doc(s)` : `ERREUR (${info.error})`}
                  </span>
                ))}
                <span className="px-2.5 py-1 rounded-lg border bg-purple-50 border-purple-300 text-purple-900 font-bold">
                  IDs masqués localStorage: {report.localHiddenIds.length} (pending: {report.pendingLocalDeleteIds.length})
                </span>
              </div>

              {/* Résumé & filtres */}
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {(
                  [
                    ['ALL', `Toutes (${report.summary.totalClusters})`],
                    ['REEL', `Comptes réels (${report.summary.realAccounts})`],
                    ['CONFLIT_STATUT', `Conflits statut (${report.summary.statusConflicts})`],
                    ['DOUBLON_PROBABLE', `Doublons (${report.summary.probableDuplicates})`],
                    ['DOUBLON_TEL_NOM_DIFF', `Tél partagé noms diff. (${report.summary.sharedPhoneDiffNames})`],
                    ['SANS_EMAIL_NI_TEL', `Sans contact (${report.summary.missingContact})`],
                    ['MASQUE_LOCAL', `Masqués local (${report.summary.locallyHidden})`],
                    ['DEMO_SEED', `Démos/Seeds (${report.summary.demoSeeds})`],
                  ] as Array<[FilterKey, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`px-3 py-1 rounded-lg font-extrabold cursor-pointer border ${
                      filter === key
                        ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Alerte téléphones partagés entre noms différents */}
              {report.sharedPhoneConflicts.length > 0 && (
                <div className="rounded-2xl border-2 border-orange-300 bg-orange-50 p-3 space-y-1 text-[11px] text-orange-950">
                  <p className="font-black flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-orange-600" />
                    Téléphones partagés entre noms différents (jamais fusionnés automatiquement) :
                  </p>
                  {report.sharedPhoneConflicts.map((sc) => (
                    <p key={sc.phoneNorm9} className="font-mono-num">
                      +243{sc.phoneNorm9} → {sc.names.join(' / ')} ({sc.docs.map((d) => `${d.collection}/${d.matricule || d.docId}`).join(', ')})
                    </p>
                  ))}
                </div>
              )}

              {/* Tableau détaillé des personnes */}
              <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                {visibleClusters.map((c) => (
                  <div
                    key={c.clusterId}
                    className={`rounded-2xl border bg-white dark:bg-slate-900 p-3 space-y-2 ${
                      c.hasStatusConflict
                        ? 'border-red-400'
                        : c.isDemoSeed
                          ? 'border-sky-200'
                          : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="font-mono-num text-[10px] font-bold text-slate-500">{c.clusterId}</span>
                        <span className="font-extrabold text-[#071A3E] dark:text-white">{c.primaryName}</span>
                        {!c.isDemoSeed && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 text-[10px] font-black">
                            RÉEL
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {c.flags.map((f) => (
                          <span key={f} className={`px-1.5 py-0.5 rounded text-[9px] font-black ${flagBadgeClass[f]}`}>
                            {f}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="text-[10px] font-mono-num text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-4 gap-y-1">
                      <span>Matricules : <strong>{c.matricules.join(', ') || '—'}</strong></span>
                      <span>Emails : <strong>{c.emails.join(', ') || '—'}</strong></span>
                      <span>Tél : <strong>{c.phones.join(', ') || '—'}</strong></span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[10px] font-mono-num border-collapse">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                            <th className="py-1 px-2">Collection / DocID</th>
                            <th className="py-1 px-2">Matricule</th>
                            <th className="py-1 px-2">Nom</th>
                            <th className="py-1 px-2">Email</th>
                            <th className="py-1 px-2">Tél norm.</th>
                            <th className="py-1 px-2">Rôle / Cat.</th>
                            <th className="py-1 px-2">Statut</th>
                            <th className="py-1 px-2">Date fin</th>
                          </tr>
                        </thead>
                        <tbody>
                          {c.docs.map((d) => (
                            <tr key={`${d.collection}-${d.docId}`} className="border-b border-slate-100 dark:border-slate-800 last:border-0">
                              <td className="py-1 px-2 font-bold text-[#071A3E] dark:text-slate-200">
                                {d.collection}/<span className="text-slate-500">{d.docId}</span>
                                {d.isLocallyHidden && <span className="ml-1 text-purple-700 font-black">[MASQUÉ]</span>}
                              </td>
                              <td className="py-1 px-2">{d.matricule || '—'}</td>
                              <td className="py-1 px-2">{d.name || '—'}</td>
                              <td className="py-1 px-2">{d.email || '—'}</td>
                              <td className="py-1 px-2">{d.phoneNorm9 ? `+243${d.phoneNorm9}` : '—'}</td>
                              <td className="py-1 px-2">{d.category || d.role || '—'}</td>
                              <td className={`py-1 px-2 font-black ${d.status === 'ACTIF' ? 'text-emerald-700' : d.status === 'EN ATTENTE' ? 'text-amber-700' : 'text-slate-600'}`}>
                                {d.status}
                              </td>
                              <td className="py-1 px-2">{d.endAt ? d.endAt.slice(0, 10) : '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>

              <p className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                Rapport généré en lecture seule (0 écriture, 0 modification, 0 suppression dans Firestore). Copiez ou téléchargez le JSON pour validation avant Phase 2.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
