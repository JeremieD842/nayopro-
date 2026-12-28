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
  | 'COLLISION_MATRICULE'
  | 'DOUBLON_TEL_NOM_DIFF'
  | 'TEL_FICTIF_000'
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
  isPlaceholderPhone: boolean;
  role: string;
  category: string;
  status: string;
  endAt: string;
  endAtSourceField: string;
  dateFieldsFound: Record<string, string>;
  createdAt: string;
  createdAtMs: number;
  updatedAt: string;
  isDemoSeed: boolean;
  demoReasons: string[];
  isLocallyHidden: boolean;
}

interface NominativeProposal {
  stableId: string;
  displayName: string;
  canonicalDoc: string;
  archiveDocs: string[];
  proposedStatus: string;
  proposedMatricule: string;
  proposedPhone: string;
  proposedEmail: string;
  foundEndAt: string;
  bossDecision: string;
}

interface PersonCluster {
  stableId: string;
  earliestCreatedAt: string;
  earliestCreatedAtMs: number;
  earliestDocId: string;
  primaryName: string;
  matricules: string[];
  emails: string[];
  phones: string[];
  collections: string[];
  statuses: string[];
  hasStatusConflict: boolean;
  hasDuplicateDocs: boolean;
  hasMatriculeCollision: boolean;
  hasSharedPhoneDifferentName: boolean;
  hasPlaceholderPhone: boolean;
  missingContact: boolean;
  isDemoSeed: boolean;
  isLocallyHidden: boolean;
  isFounderAdmin: boolean;
  flags: FlagCode[];
  docs: RawPersonDoc[];
  proposal: NominativeProposal;
}

interface MatriculeCollisionInfo {
  matricule: string;
  keptClusterId: string;
  keptName: string;
  keptCreatedAt: string;
  items: Array<{
    stableId: string;
    name: string;
    createdAt: string;
    docId: string;
    isLocallyHidden: boolean;
    decision: string;
  }>;
}

interface ReconciliationReport {
  generatedAt: string;
  readOnly: true;
  collectionCounts: Record<string, { ok: boolean; count: number; error?: string }>;
  totalDocsScanned: number;
  localHiddenIds: string[];
  pendingLocalDeleteIds: string[];
  clusters: PersonCluster[];
  realClusters: PersonCluster[];
  demoClusters: PersonCluster[];
  matriculeCollisions: MatriculeCollisionInfo[];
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
    matriculeCollisions: number;
    sharedPhoneDiffNames: number;
    placeholderPhones: number;
    missingContact: number;
    locallyHidden: number;
  };
}

const SCAN_COLLECTIONS = [
  'utilisateurs',
  'users',
  'experts',
  'abonnes',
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
  if (typeof val === 'number' && Number.isFinite(val) && val > 946684800000) {
    return new Date(val).toISOString();
  }
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return '';
    }
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    const sec = Number((val as { seconds?: unknown }).seconds);
    if (Number.isFinite(sec) && sec > 0) {
      return new Date(sec * 1000).toISOString();
    }
  }
  return '';
};

const fmtShortIso = (iso: string): string => (iso ? iso.slice(0, 19).replace('T', ' ') : '—');

const DATE_SUB_KEY_RE = /end|expir|fin|sub|abon|date|valid|actif|paid|start|durat/i;

const extractDateFields = (raw: Record<string, unknown>): {
  fields: Record<string, string>;
  bestEndAt: string;
  bestEndField: string;
} => {
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!DATE_SUB_KEY_RE.test(k)) continue;
    const iso = toIsoStringSafe(v);
    if (iso) {
      fields[k] = iso;
    } else if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      fields[k] = String(v).slice(0, 60);
    }
  }
  const priorityKeys = [
    'subscriptionEndAt',
    'expiresAt',
    'endAt',
    'endDate',
    'dateFin',
    'finAbonnement',
    'validUntil',
  ];
  for (const pk of priorityKeys) {
    const val = raw[pk];
    const iso = toIsoStringSafe(val);
    if (iso) return { fields, bestEndAt: iso, bestEndField: pk };
  }
  return { fields, bestEndAt: '', bestEndField: '' };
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
  | 'REEL'
  | 'CONFLIT_STATUT'
  | 'COLLISION_MATRICULE'
  | 'DOUBLON_PROBABLE'
  | 'DOUBLON_TEL_NOM_DIFF'
  | 'TEL_FICTIF_000'
  | 'SANS_EMAIL_NI_TEL'
  | 'MASQUE_LOCAL'
  | 'DEMO_SEED';

export const AdminReconciliationPhase1: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<ReconciliationReport | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>('REEL');
  const [copiedMode, setCopiedMode] = useState<'json' | 'md' | null>(null);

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
            const name = String(
              raw.name || raw.nom || raw.providerName || raw.companyName || raw.shopName || ''
            ).trim();
            const email = String(raw.email || '').trim().toLowerCase();
            const phoneRaw = String(raw.phone || raw.telephone || raw.whatsapp || '').trim();
            const phoneDigits = normalizePhoneDigits(phoneRaw);
            const isPlaceholderPhone = phoneDigits === '243000000000' || phoneDigits === '000000000';
            const phoneNorm9 = phoneDigits.length >= 9 && !isPlaceholderPhone ? phoneDigits.slice(-9) : '';
            const userId = String(raw.userId || raw.ownerUid || '').trim();
            const linkedPersonId = String(raw.linkedPersonId || '').trim();
            const status = normalizeStatusBucket(
              String(raw.subscriptionStatus || raw.status || raw.statut || '')
            );
            const { fields: dateFieldsFound, bestEndAt, bestEndField } = extractDateFields(raw);
            const createdAt = toIsoStringSafe(raw.createdAt || raw.dateCreation);
            const createdAtMs = createdAt ? Date.parse(createdAt) : Number.MAX_SAFE_INTEGER;
            const updatedAt = toIsoStringSafe(raw.updatedAt || raw.dateModification);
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
              isPlaceholderPhone,
              role,
              category,
              status,
              endAt: bestEndAt,
              endAtSourceField: bestEndField,
              dateFieldsFound,
              createdAt,
              createdAtMs: Number.isFinite(createdAtMs) ? createdAtMs : Number.MAX_SAFE_INTEGER,
              updatedAt,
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

      // Union-Find STRICT : ID / userId / linkedPersonId / email non vide / tél réel + MÊME nom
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

      // Détection des téléphones partagés entre noms différents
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

      // Construction des clusters avec tri STABLE ET DÉTERMINISTE (createdAt ASC puis docId ASC)
      const draftClusters = Array.from(byRoot.values()).map((docs) => {
        docs.sort((a, b) => a.collection.localeCompare(b.collection) || a.docId.localeCompare(b.docId));
        const earliestCreatedAtMs = Math.min(...docs.map((d) => d.createdAtMs));
        const earliestCreatedAt =
          docs.find((d) => d.createdAtMs === earliestCreatedAtMs && d.createdAt)?.createdAt || '';
        const earliestDocId = docs.map((d) => d.docId).sort()[0] || '';
        const matricules = Array.from(new Set(docs.map((d) => d.matricule).filter(Boolean))).sort();
        const emails = Array.from(new Set(docs.map((d) => d.email).filter(Boolean))).sort();
        const phones = Array.from(
          new Set(docs.map((d) => (d.phoneNorm9 ? `+243${d.phoneNorm9}` : '')).filter(Boolean))
        ).sort();
        const collections = Array.from(new Set(docs.map((d) => d.collection))).sort();
        const statuses = Array.from(new Set(docs.map((d) => d.status).filter((s) => s && s !== 'VIDE'))).sort();
        const hasStatusConflict = statuses.length >= 2;
        const colCounts = new Map<string, number>();
        for (const d of docs) colCounts.set(d.collection, (colCounts.get(d.collection) || 0) + 1);
        const dupSameCol = Array.from(colCounts.values()).some((n) => n >= 2);
        const dupUsersCollections = collections.includes('utilisateurs') && collections.includes('users');
        const hasDuplicateDocs = dupSameCol || dupUsersCollections || matricules.length >= 2;
        const hasSharedPhoneDifferentName = docs.some((d) => sharedPhoneDiffDocs.has(`${d.collection}/${d.docId}`));
        const hasPlaceholderPhone = docs.some((d) => d.isPlaceholderPhone);
        const missingContact = emails.length === 0 && phones.length === 0;
        const isDemoSeed = docs.some((d) => d.isDemoSeed);
        const isLocallyHidden = docs.some((d) => d.isLocallyHidden);
        const isFounderAdmin =
          docs.some((d) => d.docId === 'usr-admin-owner') ||
          emails.includes('dimbelejeremie50@gmail.com');
        const primaryName = docs.find((d) => d.name)?.name || matricules[0] || earliestDocId;

        return {
          earliestCreatedAt,
          earliestCreatedAtMs,
          earliestDocId,
          primaryName,
          matricules,
          emails,
          phones,
          collections,
          statuses,
          hasStatusConflict,
          hasDuplicateDocs,
          hasSharedPhoneDifferentName,
          hasPlaceholderPhone,
          missingContact,
          isDemoSeed,
          isLocallyHidden,
          isFounderAdmin,
          docs,
        };
      });

      const realDrafts = draftClusters
        .filter((c) => !c.isDemoSeed)
        .sort((a, b) => a.earliestCreatedAtMs - b.earliestCreatedAtMs || a.earliestDocId.localeCompare(b.earliestDocId));
      const demoDrafts = draftClusters
        .filter((c) => c.isDemoSeed)
        .sort((a, b) => a.earliestCreatedAtMs - b.earliestCreatedAtMs || a.earliestDocId.localeCompare(b.earliestDocId));

      // Attribution d'IDs STABLES : R-01, R-02... et DEMO-01, DEMO-02...
      const assignId = (prefix: string, idx: number) => `${prefix}-${String(idx + 1).padStart(2, '0')}`;
      const prelimReal = realDrafts.map((c, idx) => ({ ...c, stableId: assignId('R', idx) }));
      const prelimDemo = demoDrafts.map((c, idx) => ({ ...c, stableId: assignId('DEMO', idx) }));

      // Détection des collisions de matricules parmi les comptes réels
      const matToReal = new Map<string, typeof prelimReal>();
      for (const c of prelimReal) {
        for (const m of c.matricules) {
          const list = matToReal.get(m) || [];
          list.push(c);
          matToReal.set(m, list);
        }
      }

      const matriculeCollisions: MatriculeCollisionInfo[] = [];
      const collidedClusterIds = new Set<string>();
      const collisionMatDecisionByCluster = new Map<string, { mat: string; decision: string }>();

      for (const [mat, list] of matToReal.entries()) {
        if (list.length < 2) continue;
        // Trier par createdAt ASC (les non-masqués localement prioritaires pour garder le matricule)
        const sorted = [...list].sort((a, b) => {
          if (a.isLocallyHidden !== b.isLocallyHidden) return a.isLocallyHidden ? 1 : -1;
          return a.earliestCreatedAtMs - b.earliestCreatedAtMs || a.earliestDocId.localeCompare(b.earliestDocId);
        });
        const keeper = sorted[0];
        const items = sorted.map((c) => {
          collidedClusterIds.add(c.stableId);
          const decision = c.isLocallyHidden
            ? 'ARCHIVER (fantôme masqué local)'
            : c.stableId === keeper.stableId
              ? `GARDE ${mat} (plus ancien)`
              : `NOUVEAU MATRICULE REQUIS (collision avec ${keeper.primaryName})`;
          collisionMatDecisionByCluster.set(`${c.stableId}|${mat}`, { mat, decision });
          return {
            stableId: c.stableId,
            name: c.primaryName,
            createdAt: c.earliestCreatedAt,
            docId: c.earliestDocId,
            isLocallyHidden: c.isLocallyHidden,
            decision,
          };
        });
        matriculeCollisions.push({
          matricule: mat,
          keptClusterId: keeper.stableId,
          keptName: keeper.primaryName,
          keptCreatedAt: keeper.earliestCreatedAt,
          items,
        });
      }

      const finalizeCluster = (c: (typeof prelimReal)[number]): PersonCluster => {
        const hasMatriculeCollision = collidedClusterIds.has(c.stableId);
        const flags: FlagCode[] = [];
        if (c.hasStatusConflict) flags.push('CONFLIT_STATUT');
        if (hasMatriculeCollision) flags.push('COLLISION_MATRICULE');
        if (c.hasDuplicateDocs) flags.push('DOUBLON_PROBABLE');
        if (c.hasSharedPhoneDifferentName) flags.push('DOUBLON_TEL_NOM_DIFF');
        if (c.hasPlaceholderPhone) flags.push('TEL_FICTIF_000');
        if (c.missingContact) flags.push('SANS_EMAIL_NI_TEL');
        if (c.isDemoSeed) flags.push('DEMO_SEED');
        if (c.isLocallyHidden) flags.push('MASQUE_LOCAL');

        const canonUserDoc =
          c.docs.find((d) => d.collection === 'utilisateurs') ||
          c.docs.find((d) => d.collection === 'users') ||
          c.docs[0];
        const archiveDocs = c.docs
          .filter((d) => d.collection === 'users' || (c.isLocallyHidden && d.collection === 'utilisateurs'))
          .map((d) => `${d.collection}/${d.docId}`);

        const endDoc = c.docs
          .filter((d) => Boolean(d.endAt))
          .sort((a, b) => Date.parse(b.endAt) - Date.parse(a.endAt))[0];

        const nowMs = Date.now();
        const hasFutureActive = c.docs.some(
          (d) => d.status === 'ACTIF' && (!d.endAt || Date.parse(d.endAt) > nowMs)
        );
        const proposedStatus = c.isLocallyHidden
          ? 'ARCHIVÉ'
          : c.isFounderAdmin
            ? 'ADMIN FONDATEUR'
            : hasFutureActive
              ? 'ACTIF'
              : c.statuses[0] || 'EN ATTENTE';

        const primaryMat = c.matricules[0] || '';
        const colDecision = primaryMat ? collisionMatDecisionByCluster.get(`${c.stableId}|${primaryMat}`) : undefined;
        const proposedMatricule = c.isFounderAdmin
          ? 'AUCUN (Compte Fondateur)'
          : c.isLocallyHidden
            ? `${primaryMat || '—'} (archivé)`
            : colDecision
              ? colDecision.decision.startsWith('GARDE')
                ? primaryMat
                : colDecision.decision
              : primaryMat || 'À ATTRIBUER';

        const bossDecisions: string[] = [];
        if (c.isFounderAdmin) {
          bossDecisions.push('Confirmer rôle ADMIN (corrigé depuis ENTREPRISE), ne pas fusionner avec CL-0003');
        }
        if (c.isLocallyHidden) {
          bossDecisions.push('Confirmer archivage fiche fantôme (ne pas fusionner avec CL-0003)');
        }
        if (hasMatriculeCollision && colDecision && !colDecision.decision.startsWith('GARDE') && !c.isLocallyHidden) {
          bossDecisions.push(`Attribuer nouveau matricule (${primaryMat} conservé par le plus ancien)`);
        }
        if (c.hasPlaceholderPhone) {
          bossDecisions.push('Saisir vrai numéro Mobile Money (remplacer +243000000000 fictif)');
        }
        if (!endDoc && proposedStatus === 'ACTIF' && !c.isFounderAdmin && !c.isDemoSeed) {
          bossDecisions.push('Date fin introuvable dans Firestore : fixer durée/date fin');
        }
        if (c.hasSharedPhoneDifferentName) {
          bossDecisions.push('Vérifier téléphone partagé entre noms différents');
        }
        if (bossDecisions.length === 0) {
          bossDecisions.push(c.isDemoSeed ? 'Marquer isDemo: true & masquer des listes publiques' : 'Valider fiche canonique');
        }

        const proposal: NominativeProposal = {
          stableId: c.stableId,
          displayName: c.primaryName,
          canonicalDoc: c.isLocallyHidden
            ? 'AUCUNE (archivage)'
            : `${canonUserDoc.collection}/${canonUserDoc.docId}`,
          archiveDocs: Array.from(new Set(archiveDocs)),
          proposedStatus,
          proposedMatricule,
          proposedPhone: c.phones[0] || (c.hasPlaceholderPhone ? '+243000000000 (FICTIF)' : '—'),
          proposedEmail: c.emails[0] || '—',
          foundEndAt: endDoc ? `${endDoc.endAt.slice(0, 10)} (${endDoc.collection}.${endDoc.endAtSourceField})` : 'introuvable',
          bossDecision: bossDecisions.join(' · '),
        };

        return {
          stableId: c.stableId,
          earliestCreatedAt: c.earliestCreatedAt,
          earliestCreatedAtMs: c.earliestCreatedAtMs,
          earliestDocId: c.earliestDocId,
          primaryName: c.primaryName,
          matricules: c.matricules,
          emails: c.emails,
          phones: c.phones,
          collections: c.collections,
          statuses: c.statuses,
          hasStatusConflict: c.hasStatusConflict,
          hasDuplicateDocs: c.hasDuplicateDocs,
          hasMatriculeCollision,
          hasSharedPhoneDifferentName: c.hasSharedPhoneDifferentName,
          hasPlaceholderPhone: c.hasPlaceholderPhone,
          missingContact: c.missingContact,
          isDemoSeed: c.isDemoSeed,
          isLocallyHidden: c.isLocallyHidden,
          isFounderAdmin: c.isFounderAdmin,
          flags,
          docs: c.docs,
          proposal,
        };
      };

      const realClusters = prelimReal.map(finalizeCluster);
      const demoClusters = prelimDemo.map(finalizeCluster);
      const clusters = [...realClusters, ...demoClusters];

      setReport({
        generatedAt: new Date().toISOString(),
        readOnly: true,
        collectionCounts,
        totalDocsScanned: allDocs.length,
        localHiddenIds,
        pendingLocalDeleteIds,
        clusters,
        realClusters,
        demoClusters,
        matriculeCollisions,
        sharedPhoneConflicts,
        summary: {
          totalClusters: clusters.length,
          realAccounts: realClusters.length,
          demoSeeds: demoClusters.length,
          statusConflicts: clusters.filter((c) => c.hasStatusConflict).length,
          probableDuplicates: clusters.filter((c) => c.hasDuplicateDocs).length,
          matriculeCollisions: matriculeCollisions.length,
          sharedPhoneDiffNames: clusters.filter((c) => c.hasSharedPhoneDifferentName).length,
          placeholderPhones: clusters.filter((c) => c.hasPlaceholderPhone).length,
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

  const buildMarkdownTable = (r: ReconciliationReport): string => {
    const lines: string[] = [
      `# Rapport nominatif Phase 1 (${r.generatedAt}) — LECTURE SEULE`,
      '',
      '## Compteurs collections Firestore',
      ...Object.entries(r.collectionCounts).map(
        ([k, v]) => `- \`${k}\`: ${v.ok ? `${v.count} doc(s)` : `ERREUR (${v.error})`}`
      ),
      '',
      '## Tableau nominatif des comptes réels',
      '| ID | Nom | Fiche canonique | À archiver | Statut proposé | Matricule proposé | Tél / Email | Date fin retrouvée | Décision Boss |',
      '|---|---|---|---|---|---|---|---|---|',
      ...r.realClusters.map((c) => {
        const p = c.proposal;
        return `| ${p.stableId} | ${p.displayName} | ${p.canonicalDoc} | ${p.archiveDocs.join(', ') || '—'} | ${p.proposedStatus} | ${p.proposedMatricule} | ${p.proposedPhone} / ${p.proposedEmail} | ${p.foundEndAt} | ${p.bossDecision} |`;
      }),
      '',
      '## Horodatages détaillés (utilisateurs vs users vs experts vs abonnes)',
      '| ID | Collection/DocID | Matricule | CreatedAt | UpdatedAt | Statut | Date fin / Champs date |',
      '|---|---|---|---|---|---|---|',
      ...r.realClusters.flatMap((c) =>
        c.docs.map(
          (d) =>
            `| ${c.stableId} | ${d.collection}/${d.docId} | ${d.matricule || '—'} | ${fmtShortIso(d.createdAt)} | ${fmtShortIso(d.updatedAt)} | ${d.status} | ${d.endAt ? `${d.endAt} (${d.endAtSourceField})` : Object.keys(d.dateFieldsFound).join(', ') || 'aucun'} |`
        )
      ),
      '',
      `## Collisions de matricules (${r.matriculeCollisions.length})`,
      ...r.matriculeCollisions.flatMap((mc) => [
        `- **${mc.matricule}** : conservé par ${mc.keptName} (${mc.keptClusterId}, createdAt ${fmtShortIso(mc.keptCreatedAt)})`,
        ...mc.items.map((it) => `  - ${it.stableId} ${it.name} (${it.docId}, createdAt ${fmtShortIso(it.createdAt)}) → ${it.decision}`),
      ]),
      '',
      `## Comptes DEMO_SEED (${r.demoClusters.length}) — à marquer isDemo: true, sans suppression`,
      r.demoClusters.map((d) => d.matricules[0] || d.earliestDocId).join(', '),
    ];
    return lines.join('\n');
  };

  const handleCopyJson = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setCopiedMode('json');
      setTimeout(() => setCopiedMode(null), 2500);
    } catch {
      // ignore
    }
  };

  const handleCopyMarkdown = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(buildMarkdownTable(report));
      setCopiedMode('md');
      setTimeout(() => setCopiedMode(null), 2500);
    } catch {
      // ignore
    }
  };

  const handleDownloadJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nayopro-phase1-nominatif-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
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
    COLLISION_MATRICULE: 'bg-rose-700 text-white',
    DOUBLON_PROBABLE: 'bg-amber-500 text-[#071A3E]',
    DOUBLON_TEL_NOM_DIFF: 'bg-orange-600 text-white',
    TEL_FICTIF_000: 'bg-fuchsia-700 text-white',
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
              PHASE 1 — Tableau nominatif de validation (IDs stables R-xx / 100% lecture seule)
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              Tri déterministe par createdAt puis ID. Scanne utilisateurs, users, experts, abonnes, entreprises, vendeurs, fournisseurs. Zéro écriture.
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
                  onClick={() => void handleCopyMarkdown()}
                  className="px-3.5 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedMode === 'md' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedMode === 'md' ? 'Tableau copié !' : 'Copier tableau Markdown'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyJson()}
                  className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-[#071A3E] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedMode === 'json' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedMode === 'json' ? 'JSON copié !' : 'Copier JSON complet'}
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
                      info.ok ? 'bg-white border-emerald-300 text-emerald-950' : 'bg-red-50 border-red-300 text-red-900'
                    }`}
                  >
                    {col}: {info.ok ? `${info.count} doc(s)` : `ERREUR (${info.error})`}
                  </span>
                ))}
                <span className="px-2.5 py-1 rounded-lg border bg-purple-50 border-purple-300 text-purple-900 font-bold">
                  IDs masqués local: {report.localHiddenIds.length} (pending: {report.pendingLocalDeleteIds.length})
                </span>
              </div>

              {/* Collisions de matricules */}
              {report.matriculeCollisions.length > 0 && (
                <div className="rounded-2xl border-2 border-rose-400 bg-rose-50 p-3 space-y-1.5 text-[11px] text-rose-950">
                  <p className="font-black flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-700" />
                    Collisions de matricules détectées ({report.matriculeCollisions.length}) :
                  </p>
                  {report.matriculeCollisions.map((mc) => (
                    <div key={mc.matricule} className="space-y-0.5 pl-2">
                      <p className="font-extrabold font-mono-num">
                        {mc.matricule} — plus ancien : {mc.keptName} ({mc.keptClusterId}, createdAt {fmtShortIso(mc.keptCreatedAt)})
                      </p>
                      {mc.items.map((it) => (
                        <p key={`${mc.matricule}-${it.stableId}`} className="font-mono-num text-[10px] pl-3">
                          • {it.stableId} | {it.name} | docId: {it.docId} | createdAt: {fmtShortIso(it.createdAt)} → <strong>{it.decision}</strong>
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* TABLEAU NOMINATIF PHASE 2 (PROPOSITION À VALIDER) */}
              <div className="rounded-2xl border-2 border-[#071A3E] bg-white dark:bg-slate-900 overflow-hidden">
                <div className="px-3.5 py-2.5 bg-[#071A3E] text-white flex items-center justify-between gap-2">
                  <span className="font-extrabold text-xs">
                    Proposition nominative Phase 2 — Comptes réels ({report.realClusters.length})
                  </span>
                  <span className="text-[10px] text-[#FFC107] font-bold">À valider par le Boss (0 écriture)</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[10px] font-mono-num border-collapse">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-200">
                        <th className="py-2 px-2">ID stable</th>
                        <th className="py-2 px-2">Nom</th>
                        <th className="py-2 px-2">Fiche canonique</th>
                        <th className="py-2 px-2">À archiver</th>
                        <th className="py-2 px-2">Statut proposé</th>
                        <th className="py-2 px-2">Matricule proposé</th>
                        <th className="py-2 px-2">Tél / Email</th>
                        <th className="py-2 px-2">Date fin retrouvée</th>
                        <th className="py-2 px-2">Décision Boss</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.realClusters.map((c) => {
                        const p = c.proposal;
                        return (
                          <tr key={p.stableId} className="border-b border-slate-100 dark:border-slate-800 align-top">
                            <td className="py-2 px-2 font-black text-[#071A3E] dark:text-[#FFC107] whitespace-nowrap">{p.stableId}</td>
                            <td className="py-2 px-2 font-bold text-[#071A3E] dark:text-white">{p.displayName}</td>
                            <td className="py-2 px-2">{p.canonicalDoc}</td>
                            <td className="py-2 px-2 text-slate-500">{p.archiveDocs.join(', ') || '—'}</td>
                            <td className={`py-2 px-2 font-black whitespace-nowrap ${p.proposedStatus === 'ACTIF' ? 'text-emerald-700' : p.proposedStatus === 'ARCHIVÉ' ? 'text-purple-700' : 'text-sky-800'}`}>
                              {p.proposedStatus}
                            </td>
                            <td className="py-2 px-2">{p.proposedMatricule}</td>
                            <td className="py-2 px-2">{p.proposedPhone}<br />{p.proposedEmail}</td>
                            <td className={`py-2 px-2 font-bold ${p.foundEndAt === 'introuvable' ? 'text-red-700' : 'text-emerald-700'}`}>
                              {p.foundEndAt}
                            </td>
                            <td className="py-2 px-2 text-amber-900 dark:text-amber-200 max-w-[260px]">{p.bossDecision}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Filtres pour inspection détaillée avec createdAt/updatedAt */}
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {(
                  [
                    ['REEL', `Comptes réels (${report.summary.realAccounts})`],
                    ['ALL', `Tous (${report.summary.totalClusters})`],
                    ['CONFLIT_STATUT', `Conflits statut (${report.summary.statusConflicts})`],
                    ['COLLISION_MATRICULE', `Collisions matricule (${report.summary.matriculeCollisions})`],
                    ['DOUBLON_PROBABLE', `Doublons (${report.summary.probableDuplicates})`],
                    ['TEL_FICTIF_000', `Tél fictif 000 (${report.summary.placeholderPhones})`],
                    ['MASQUE_LOCAL', `Masqués local (${report.summary.locallyHidden})`],
                    ['DEMO_SEED', `DEMO_SEED (${report.summary.demoSeeds})`],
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

              {/* Détail complet par personne avec createdAt / updatedAt / tous les champs date */}
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {visibleClusters.map((c) => (
                  <div
                    key={c.stableId}
                    className={`rounded-2xl border bg-white dark:bg-slate-900 p-3 space-y-2 ${
                      c.hasStatusConflict || c.hasMatriculeCollision
                        ? 'border-red-400'
                        : c.isDemoSeed
                          ? 'border-sky-200'
                          : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="px-1.5 py-0.5 rounded bg-[#071A3E] text-[#FFC107] font-mono-num text-[10px] font-black">
                          {c.stableId}
                        </span>
                        <span className="font-extrabold text-[#071A3E] dark:text-white">{c.primaryName}</span>
                        {c.isFounderAdmin && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-700 text-white text-[10px] font-black">
                            FONDATEUR / ADMIN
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

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[10px] font-mono-num border-collapse">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                            <th className="py-1 px-2">Collection / DocID</th>
                            <th className="py-1 px-2">Matricule</th>
                            <th className="py-1 px-2">CreatedAt</th>
                            <th className="py-1 px-2">UpdatedAt</th>
                            <th className="py-1 px-2">Rôle/Cat.</th>
                            <th className="py-1 px-2">Statut</th>
                            <th className="py-1 px-2">Date fin / champs date</th>
                            <th className="py-1 px-2">Tél</th>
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
                              <td className="py-1 px-2 whitespace-nowrap">{fmtShortIso(d.createdAt)}</td>
                              <td className="py-1 px-2 whitespace-nowrap">{fmtShortIso(d.updatedAt)}</td>
                              <td className="py-1 px-2">{d.category || d.role || '—'}</td>
                              <td className={`py-1 px-2 font-black ${d.status === 'ACTIF' ? 'text-emerald-700' : d.status === 'EN ATTENTE' ? 'text-amber-700' : 'text-slate-600'}`}>
                                {d.status}
                              </td>
                              <td className="py-1 px-2">
                                {d.endAt
                                  ? `${d.endAt.slice(0, 10)} (${d.endAtSourceField})`
                                  : Object.keys(d.dateFieldsFound).length > 0
                                    ? Object.entries(d.dateFieldsFound)
                                        .map(([k, v]) => `${k}=${v.slice(0, 19)}`)
                                        .join(', ')
                                    : 'introuvable'}
                              </td>
                              <td className={`py-1 px-2 ${d.isPlaceholderPhone ? 'text-fuchsia-700 font-black' : ''}`}>
                                {d.phoneRaw || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>

              {/* Bloc DEMO_SEED sans suppression */}
              <div className="rounded-2xl border border-sky-300 bg-sky-50/70 p-3 text-[11px] text-sky-950 space-y-1">
                <p className="font-extrabold">
                  Comptes DEMO_SEED ({report.demoClusters.length}) — Proposition Phase 2 : marquer <code>isDemo: true</code> et retirer des listes publiques (0 suppression)
                </p>
                <p className="font-mono-num text-[10px]">
                  {report.demoClusters.map((d) => `${d.stableId} ${d.matricules[0] || d.earliestDocId} (${d.primaryName})`).join(' · ')}
                </p>
              </div>

              <p className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                100 % lecture seule (0 écriture Firestore). Cliquez sur « Copier tableau Markdown » pour coller le tableau complet à valider avant la Phase 2.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
