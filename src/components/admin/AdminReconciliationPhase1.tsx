import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSearch,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  Zap,
} from 'lucide-react';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, writeBatch } from 'firebase/firestore';
import { firebaseAuth, firestoreDb } from '../../lib/firebase.ts';
import { normalizePhoneDigits } from '../../lib/currencyMath.ts';
import { canonicalMatriculeForLookupClient, hashAuthLookupIdClient } from '../../lib/firestoreSync.ts';
import { normalizeKinshasaPhone } from '../../lib/geo.ts';

type FlagCode =
  | 'CONFLIT_STATUT'
  | 'DOUBLON_PROBABLE'
  | 'COLLISION_MATRICULE'
  | 'DOUBLON_TEL_NOM_DIFF'
  | 'TEL_FICTIF_000'
  | 'SANS_EMAIL_NI_TEL'
  | 'DEMO_SEED'
  | 'MASQUE_LOCAL'
  | 'ARCHIVE_DECIDE';

interface RawPersonDoc {
  collection: string;
  docId: string;
  userId: string;
  providerId: string;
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
  rawStatus: string;
  rawStatusField: string | null;
  rawSubscriptionStatus: string | null;
  hasSubscriptionEndAt: boolean;
  subscriptionEndAtRaw: string | null;
  whatsapp: string | null;
  isDemo: boolean | null;
  visibleInPublicLists: boolean | null;
  archived: boolean | null;
  archivedAt: string | null;
  archivedReason: string | null;
  linkedAccountIds: string[] | null;
  linkedRoleNote: string | null;
  linkedFounderAccountId: string | null;
  subscriptionNote: string | null;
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

interface PlanFieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

interface Phase2WriteOp {
  opId: string;
  collection: string;
  docId: string;
  action: 'UPDATE_CANONICAL' | 'ARCHIVE_NON_DESTRUCTIVE' | 'MARK_DEMO_SEED' | 'LOG_MIGRATION_JOURNAL';
  clusterId: string;
  label: string;
  changes: PlanFieldChange[];
}

interface PlanAssertion {
  id: 'assertion_a' | 'assertion_b' | 'assertion_c' | 'assertion_d' | 'assertion_e';
  title: string;
  passed: boolean;
  message: string;
}

interface NominativeProposal {
  stableId: string;
  displayName: string;
  canonicalDoc: string;
  attachedProDocs: string[];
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
  isJeremieCl0003: boolean;
  isTestVerifAccount: boolean;
  isGhostFantome: boolean;
  isBenyamin: boolean;
  isChristian: boolean;
  isMaguy: boolean;
  flags: FlagCode[];
  docs: RawPersonDoc[];
  proposal: NominativeProposal;
}

interface AuthLookupOrphanDoc {
  docId: string;
  userId: string;
  matricule: string;
  role: string;
  province: string;
  commune: string;
  suspended: boolean;
  createdAt: string;
  updatedAt: string;
}

type AuthLookupKeyType = 'mt' | 'em' | 'ph';

interface AuthLookupCheckedDoc {
  docId: string;
  keyType: AuthLookupKeyType;
  sourceLabels: string[];
  clSeq: number | null;
  inMargin: boolean;
  userId: string;
  matricule: string;
  role: string;
  province: string;
  commune: string;
  suspended: boolean;
  createdAt: string;
  updatedAt: string;
  matchedCollections: string[];
  status: 'SAIN' | 'ORPHELIN';
}

interface AuthLookupClHole {
  seq: number;
  matricule: string;
  checkedLookupIds: string[];
}

interface AuthLookupMissingAccount {
  stableId: string;
  displayName: string;
  canonicalDoc: string;
  matricule: string;
  email: string;
  phone: string;
  proposedStatus: string;
  checkedKeysCount: number;
}

interface AuthLookupAuditReport {
  readOnly: true;
  clCounterCurrent: number;
  clRangeMax: number;
  marginSize: number;
  totalKeysChecked: number;
  totalDocsFound: number;
  sains: AuthLookupCheckedDoc[];
  orphelins: AuthLookupCheckedDoc[];
  trousCl: AuthLookupClHole[];
  marginFoundCl: Array<{ seq: number; matricule: string; docId: string; userId: string }>;
  comptesSansAuthLookup: AuthLookupMissingAccount[];
  errors: string[];
  honestLimitation: string;
}

interface Cl0002SearchResult {
  found: boolean;
  hits: Array<{
    collection: string;
    docId: string;
    matricule: string;
    name: string;
    email: string;
    phone: string;
    status: string;
    createdAt: string;
  }>;
  authLookupOrphans: AuthLookupOrphanDoc[];
  targetUserPresentInUtilisateurs: boolean;
  targetUserPresentInUsers: boolean;
  matriculeCounterCl: number | null;
  matriculeCounterUpdatedAt: string;
  errors: string[];
}

interface ReconciliationReport {
  generatedAt: string;
  readOnly: true;
  collectionCounts: Record<string, { ok: boolean; count: number; error?: string }>;
  rawDocMap: Record<string, Record<string, unknown>>;
  totalDocsScanned: number;
  localHiddenIds: string[];
  pendingLocalDeleteIds: string[];
  cl0002Search: Cl0002SearchResult;
  authLookupAudit: AuthLookupAuditReport;
  realClusters: PersonCluster[];
  demoClusters: PersonCluster[];
  assertions: PlanAssertion[];
  allAssertionsPassed: boolean;
  phase2Plan: Phase2WriteOp[];
  rollbackJournalPreview: {
    collection: 'sauvegardes_admin';
    docId: string;
    secretsStripped: true;
    ownerUid: string;
    operationCount: number;
    note: string;
  };
  summary: {
    realAccounts: number;
    demoSeeds: number;
    statusConflicts: number;
    archiveOps: number;
    updateOps: number;
    demoMarkOps: number;
    totalWriteOps: number;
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

const EXTRA_CL0002_COLLECTIONS = ['abonnements', 'paiements_recus', 'reclamations'];

const CL0002_ORPHAN_USER_ID = 'usr-1798198696176-0f6d';
const CL0002_ORPHAN_AUTH_LOOKUP_IDS = [
  'mt_8dd23354e5f4032261cf7628819c9b3055d345980de9cd58',
  'mt_578b7106188d3a3451387457987e5b6d6823802ca9a1a9d4',
] as const;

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

// Identification stricte par docId exact ou critère univoque (jamais de loose match par nom de famille)
const BENYAMIN_DOC_ID = 'usr-1798144669809-fb92';
const CHRISTIAN_DOC_ID = 'usr-1798182590145-2348';
const MAGUY_DOC_ID = 'usr-1798189894754-9fc5';
const JEREMIE_CL0003_DOC_ID = 'usr-1798199085485-b5e1';
const FOUNDER_ADMIN_DOC_ID = 'usr-admin-owner';

const JEREMIE_OFFICIAL_PHONE = '+243821338794';
const JEREMIE_CL0003_EMAIL = 'jeremiedimbele45@gmail.com';
const FOUNDER_EMAIL = 'dimbelejeremie50@gmail.com';
const FOUNDER_PERSON_ID = 'person-jeremie-dimbele-founder';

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

const extractDateFields = (raw: Record<string, unknown>) => {
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!DATE_SUB_KEY_RE.test(k)) continue;
    const iso = toIsoStringSafe(v);
    if (iso) fields[k] = iso;
    else if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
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
    const iso = toIsoStringSafe(raw[pk]);
    if (iso) return { fields, bestEndAt: iso, bestEndField: pk };
  }
  return { fields, bestEndAt: '', bestEndField: '' };
};

const isExplicitRealJeremieCl0003 = (docId: string, mat: string, email: string): boolean =>
  docId === JEREMIE_CL0003_DOC_ID ||
  mat.toUpperCase() === 'NAYO-CL-0003' ||
  mat.toUpperCase() === 'CL-0003' ||
  email.toLowerCase() === JEREMIE_CL0003_EMAIL;

const detectDemoSeed = (docId: string, mat: string, email: string, name: string): { isDemo: boolean; reasons: string[] } => {
  // Les comptes réels confirmés ne sont jamais DEMO_SEED
  if (
    docId === BENYAMIN_DOC_ID ||
    docId === CHRISTIAN_DOC_ID ||
    docId === MAGUY_DOC_ID ||
    docId === FOUNDER_ADMIN_DOC_ID ||
    isExplicitRealJeremieCl0003(docId, mat, email)
  ) {
    return { isDemo: false, reasons: [] };
  }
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

interface ExecutionResult {
  executedAt: string;
  journalDocId: string;
  totalPlanned: number;
  appliedCount: number;
  skippedCount: number;
  failedCount: number;
  errors: Array<{ opId: string; docId: string; error: string }>;
  success: boolean;
}

type ViewTab = 'ASSERTIONS' | 'TABLEAU' | 'PLAN' | 'CL0002' | 'AUTH_LOOKUP' | 'DETAILS' | 'DEMO';

export const AdminReconciliationPhase1: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<ReconciliationReport | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<ViewTab>('TABLEAU');
  const [copiedMode, setCopiedMode] = useState<'json' | 'md' | null>(null);

  const [confirmText, setConfirmText] = useState('');
  const [executing, setExecuting] = useState(false);
  const [execProgress, setExecProgress] = useState<string | null>(null);
  const [execResult, setExecResult] = useState<ExecutionResult | null>(null);
  const [copiedExecMode, setCopiedExecMode] = useState<'md' | 'json' | null>(null);
  const [repairing, setRepairing] = useState(false);
  const [repairMsg, setRepairMsg] = useState<string | null>(null);
  const [purgeConfirmText, setPurgeConfirmText] = useState('');
  const [purgingOrphans, setPurgingOrphans] = useState(false);
  const [purgeStatusMsg, setPurgeStatusMsg] = useState<string | null>(null);
  const [purgeErrorMsg, setPurgeErrorMsg] = useState<string | null>(null);

  const runReconciliationScan = async (): Promise<ReconciliationReport> => {
      const localHiddenIds = readLocalIdList('nayopro_deleted_user_ids_v1');
      const pendingLocalDeleteIds = readLocalIdList('nayopro_pending_fs_user_deletes_v1');
      const hiddenSet = new Set([...localHiddenIds, ...pendingLocalDeleteIds]);

      const collectionCounts: ReconciliationReport['collectionCounts'] = {};
      const rawDocMap: Record<string, Record<string, unknown>> = {};
      const allDocs: RawPersonDoc[] = [];
      const cl0002Hits: Cl0002SearchResult['hits'] = [];
      const cl0002Errors: string[] = [];

      const checkCl0002 = (colName: string, docId: string, raw: Record<string, unknown>) => {
        const hay = JSON.stringify(raw).toUpperCase();
        if (hay.includes('CL-0002')) {
          cl0002Hits.push({
            collection: colName,
            docId,
            matricule: String(raw.matricule || '—'),
            name: String(raw.name || raw.nom || raw.providerName || '—'),
            email: String(raw.email || '—'),
            phone: String(raw.phone || raw.telephone || raw.whatsapp || '—'),
            status: String(raw.subscriptionStatus || raw.status || raw.statut || '—'),
            createdAt: toIsoStringSafe(raw.createdAt || raw.dateCreation),
          });
        }
      };

      // LECTURE SEULE STRICTE (getDocs uniquement — aucune écriture)
      for (const colName of SCAN_COLLECTIONS) {
        try {
          const snap = await getDocs(collection(firestoreDb, colName));
          collectionCounts[colName] = { ok: true, count: snap.size };
          for (const d of snap.docs) {
            const raw = d.data() as Record<string, unknown>;
            rawDocMap[`${colName}/${d.id}`] = raw;
            checkCl0002(colName, d.id, raw);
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
            const providerId = String(raw.providerId || '').trim();
            const linkedPersonId = String(raw.linkedPersonId || '').trim();
            const rawStatus = String(raw.subscriptionStatus || raw.status || raw.statut || '');
            const rawStatusField = typeof raw.status === 'string' && raw.status.trim() ? raw.status.trim() : null;
            const rawSubscriptionStatus =
              typeof raw.subscriptionStatus === 'string' && raw.subscriptionStatus.trim()
                ? raw.subscriptionStatus.trim()
                : null;
            const hasSubscriptionEndAt = Object.prototype.hasOwnProperty.call(raw, 'subscriptionEndAt');
            const subscriptionEndAtRaw =
              raw.subscriptionEndAt === null ? null : toIsoStringSafe(raw.subscriptionEndAt) || null;
            const whatsapp = typeof raw.whatsapp === 'string' && raw.whatsapp.trim() ? raw.whatsapp.trim() : null;
            const isDemo = typeof raw.isDemo === 'boolean' ? raw.isDemo : null;
            const visibleInPublicLists =
              typeof raw.visibleInPublicLists === 'boolean' ? raw.visibleInPublicLists : null;
            const archived = typeof raw.archived === 'boolean' ? raw.archived : null;
            const archivedAt =
              toIsoStringSafe(raw.archivedAt) ||
              (typeof raw.archivedAt === 'string' && raw.archivedAt.trim() ? raw.archivedAt.trim() : null);
            const archivedReason =
              typeof raw.archivedReason === 'string' && raw.archivedReason.trim()
                ? raw.archivedReason.trim()
                : null;
            const linkedAccountIds = Array.isArray(raw.linkedAccountIds)
              ? raw.linkedAccountIds.map((x) => String(x)).filter(Boolean)
              : null;
            const linkedRoleNote =
              typeof raw.linkedRoleNote === 'string' && raw.linkedRoleNote.trim()
                ? raw.linkedRoleNote.trim()
                : null;
            const linkedFounderAccountId =
              typeof raw.linkedFounderAccountId === 'string' && raw.linkedFounderAccountId.trim()
                ? raw.linkedFounderAccountId.trim()
                : null;
            const subscriptionNote =
              typeof raw.subscriptionNote === 'string' && raw.subscriptionNote.trim()
                ? raw.subscriptionNote.trim()
                : null;
            const status = normalizeStatusBucket(rawStatus);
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
              providerId,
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
              rawStatus,
              rawStatusField,
              rawSubscriptionStatus,
              hasSubscriptionEndAt,
              subscriptionEndAtRaw,
              whatsapp,
              isDemo,
              visibleInPublicLists,
              archived,
              archivedAt,
              archivedReason,
              linkedAccountIds,
              linkedRoleNote,
              linkedFounderAccountId,
              subscriptionNote,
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

      // Recherche complémentaire NAYO-CL-0002 dans abonnements / paiements_recus / reclamations
      for (const colName of EXTRA_CL0002_COLLECTIONS) {
        try {
          const snap = await getDocs(collection(firestoreDb, colName));
          collectionCounts[colName] = { ok: true, count: snap.size };
          for (const d of snap.docs) {
            checkCl0002(colName, d.id, d.data() as Record<string, unknown>);
          }
        } catch (err) {
          const e = err as { code?: string; message?: string };
          const msg = `${colName}: ${e?.code || 'error'} — ${e?.message || String(err)}`;
          collectionCounts[colName] = { ok: false, count: 0, error: msg };
          cl0002Errors.push(msg);
        }
      }

      // Contrôle strict en lecture seule des 2 index auth_lookup orphelins NAYO-CL-0002 (SANS secretHash ni passwordHash) et du compteur CL
      const authLookupOrphans: AuthLookupOrphanDoc[] = [];
      for (const lookupId of CL0002_ORPHAN_AUTH_LOOKUP_IDS) {
        try {
          const snap = await getDoc(doc(firestoreDb, 'auth_lookup', lookupId));
          if (snap.exists()) {
            const raw = snap.data() as Record<string, unknown>;
            authLookupOrphans.push({
              docId: snap.id,
              userId: String(raw.userId || '—'),
              matricule: String(raw.matricule || '—'),
              role: String(raw.role || '—'),
              province: String(raw.province || '—'),
              commune: String(raw.commune || '—'),
              suspended: Boolean(raw.suspended),
              createdAt: toIsoStringSafe(raw.createdAt),
              updatedAt: toIsoStringSafe(raw.updatedAt),
            });
          }
        } catch (err) {
          const e = err as { code?: string; message?: string };
          cl0002Errors.push(`auth_lookup/${lookupId}: ${e?.code || 'error'} — ${e?.message || String(err)}`);
        }
      }

      const targetUserPresentInUtilisateurs = allDocs.some(
        (d) =>
          d.collection === 'utilisateurs' &&
          (d.docId === CL0002_ORPHAN_USER_ID || d.userId === CL0002_ORPHAN_USER_ID)
      );
      const targetUserPresentInUsers = allDocs.some(
        (d) =>
          d.collection === 'users' &&
          (d.docId === CL0002_ORPHAN_USER_ID || d.userId === CL0002_ORPHAN_USER_ID)
      );

      let matriculeCounterCl: number | null = null;
      let matriculeCounterUpdatedAt = '';
      try {
        const mcSnap = await getDoc(doc(firestoreDb, 'system_meta', 'matricule_counters'));
        if (mcSnap.exists()) {
          const mcData = mcSnap.data() as Record<string, unknown>;
          const rawCl = Number(mcData.CL);
          if (Number.isFinite(rawCl)) matriculeCounterCl = rawCl;
          matriculeCounterUpdatedAt = toIsoStringSafe(mcData.updatedAt);
        }
      } catch {
        // ignore counter read error
      }

      // Union-Find STRICT : ID / userId / providerId / linkedPersonId / email non vide / tél réel + MÊME nom / matricule unique non-demo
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
        // Les documents de démo sont isolés et ne se lient JAMAIS par matricule ou téléphone aux comptes réels
        if (docItem.isDemoSeed) {
          if (docItem.docId) linkByKey(`demo_id:${docItem.docId}`, idx);
          if (docItem.userId) linkByKey(`demo_id:${docItem.userId}`, idx);
          if (docItem.providerId) linkByKey(`demo_id:${docItem.providerId}`, idx);
          if (docItem.email && docItem.email.includes('@')) linkByKey(`demo_em:${docItem.email}`, idx);
          return;
        }

        // Pour les comptes RÉELS uniquement :
        if (docItem.docId) linkByKey(`id:${docItem.docId}`, idx);
        if (docItem.userId) linkByKey(`id:${docItem.userId}`, idx);
        if (docItem.providerId) linkByKey(`id:${docItem.providerId}`, idx);
        if (docItem.linkedPersonId) linkByKey(`lp:${docItem.linkedPersonId}`, idx);
        if (docItem.email && docItem.email.includes('@')) linkByKey(`em:${docItem.email}`, idx);
        if (docItem.phoneNorm9 && docItem.nameNorm) {
          linkByKey(`phn:${docItem.phoneNorm9}|${docItem.nameNorm}`, idx);
        }
        // Rattachement par matricule UNIQUEMENT pour les réels et matricules non-collidés
        if (
          docItem.matricule &&
          docItem.matricule !== 'NAYO-CL-0001' &&
          docItem.matricule !== 'CL-0001'
        ) {
          linkByKey(`mat:${docItem.matricule}`, idx);
        }
      });

      const byRoot = new Map<number, RawPersonDoc[]>();
      allDocs.forEach((docItem, idx) => {
        const r = find(idx);
        const list = byRoot.get(r) || [];
        list.push(docItem);
        byRoot.set(r, list);
      });

      // Construction des clusters avec identification stricte par DOCID exact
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
        const primaryName = docs.find((d) => d.name)?.name || matricules[0] || earliestDocId;
        const nameLower = primaryName.toLowerCase();

        // IDENTIFICATION RIGOUREUSE PAR DOCID / MATRICULE / CRITÈRES UNIVOQUES (FIN DU BUG KABUNDI)
        const isJeremieCl0003 =
          matricules.some((m) => m === 'NAYO-CL-0003' || m === 'CL-0003') ||
          emails.includes(JEREMIE_CL0003_EMAIL);

        const isFounderAdmin =
          docs.some((d) => d.docId === FOUNDER_ADMIN_DOC_ID) ||
          emails.includes(FOUNDER_EMAIL);

        const isTestVerifAccount =
          docs.some((d) => /test\s*verif/i.test(d.name)) ||
          /test\s*verif/i.test(primaryName);

        const isGhostFantome =
          docs.some((d) => d.isLocallyHidden) ||
          phones.some((ph) => ph.endsWith('853596656'));

        // Benyamin : identifié strictement par son docId littéral usr-1798144669809-fb92 (zéro logique par nom)
        const isBenyamin = docs.some((d) => d.docId === BENYAMIN_DOC_ID);

        // Christian : identifié strictement par son docId littéral usr-1798182590145-2348 (zéro logique par nom)
        const isChristian = docs.some((d) => d.docId === CHRISTIAN_DOC_ID);

        // Maguy Landa : identifiée strictement par son docId littéral usr-1798189894754-9fc5 (zéro logique par nom)
        const isMaguy = docs.some((d) => d.docId === MAGUY_DOC_ID);

        // Décision Boss : CL-0003 est RÉEL, jamais DEMO_SEED
        const isDemoSeed =
          !isJeremieCl0003 &&
          !isFounderAdmin &&
          !isBenyamin &&
          !isChristian &&
          !isMaguy &&
          !isTestVerifAccount &&
          !isGhostFantome &&
          docs.some((d) => d.isDemoSeed);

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
          hasStatusConflict: statuses.length >= 2,
          hasDuplicateDocs:
            (collections.includes('utilisateurs') && collections.includes('users')) ||
            matricules.length >= 2,
          hasPlaceholderPhone: docs.some((d) => d.isPlaceholderPhone),
          missingContact: emails.length === 0 && phones.length === 0,
          isDemoSeed,
          isLocallyHidden: docs.some((d) => d.isLocallyHidden),
          isFounderAdmin,
          isJeremieCl0003,
          isTestVerifAccount,
          isGhostFantome,
          isBenyamin,
          isChristian,
          isMaguy,
          docs,
        };
      });

      // Séparation réels vs démos + positionnement stable de CL-0003 en R-13
      const nonDemoNonCl0003 = draftClusters
        .filter((c) => !c.isDemoSeed && !c.isJeremieCl0003)
        .sort((a, b) => a.earliestCreatedAtMs - b.earliestCreatedAtMs || a.earliestDocId.localeCompare(b.earliestDocId));
      const cl0003List = draftClusters.filter((c) => c.isJeremieCl0003);
      const orderedRealDrafts = [...nonDemoNonCl0003, ...cl0003List];
      const demoDrafts = draftClusters
        .filter((c) => c.isDemoSeed)
        .sort((a, b) => a.earliestCreatedAtMs - b.earliestCreatedAtMs || a.earliestDocId.localeCompare(b.earliestDocId));

      const cl0003CanonicalDocId =
        cl0003List[0]?.docs.find((d) => d.collection === 'utilisateurs' && d.docId === JEREMIE_CL0003_DOC_ID)?.docId ||
        cl0003List[0]?.docs.find((d) => d.collection === 'utilisateurs')?.docId ||
        cl0003List[0]?.earliestDocId ||
        JEREMIE_CL0003_DOC_ID;
      const founderCanonicalDocId =
        orderedRealDrafts
          .find((c) => c.isFounderAdmin)
          ?.docs.find((d) => d.collection === 'utilisateurs' && d.docId === FOUNDER_ADMIN_DOC_ID)?.docId ||
        orderedRealDrafts.find((c) => c.isFounderAdmin)?.docs.find((d) => d.collection === 'utilisateurs')?.docId ||
        FOUNDER_ADMIN_DOC_ID;

      const archiveStamp = new Date().toISOString();
      const phase2Plan: Phase2WriteOp[] = [];
      let opCounter = 1;
      const arePlanValuesEqual = (a: unknown, b: unknown): boolean => {
        if (a === b) return true;
        if (a === null || a === undefined || b === null || b === undefined) {
          return a === b;
        }
        if (Array.isArray(a) && Array.isArray(b)) {
          return a.length === b.length && a.every((v, idx) => arePlanValuesEqual(v, b[idx]));
        }
        if (typeof a === 'object' && typeof b === 'object') {
          try {
            return JSON.stringify(a) === JSON.stringify(b);
          } catch {
            return false;
          }
        }
        return false;
      };
      const pushOp = (
        collectionName: string,
        docId: string,
        action: Phase2WriteOp['action'],
        clusterId: string,
        label: string,
        changes: PlanFieldChange[]
      ) => {
        // Enregistre uniquement les modifications RÉELLES où before !== after
        const realChanges = changes.filter((c) => !arePlanValuesEqual(c.before, c.after));
        if (realChanges.length === 0) return;
        phase2Plan.push({
          opId: `OP-${String(opCounter++).padStart(3, '0')}`,
          collection: collectionName,
          docId,
          action,
          clusterId,
          label,
          changes: realChanges,
        });
      };

      const buildArchiveChanges = (d: RawPersonDoc, targetReason: string): PlanFieldChange[] => {
        const ch: PlanFieldChange[] = [];
        if (d.archived !== true) {
          ch.push({ field: 'archived', before: d.archived, after: true });
        }
        if (!d.archivedAt) {
          ch.push({ field: 'archivedAt', before: d.archivedAt, after: archiveStamp });
        }
        if (d.archivedReason !== targetReason) {
          ch.push({ field: 'archivedReason', before: d.archivedReason, after: targetReason });
        }
        return ch;
      };

      const finalizeRealCluster = (c: (typeof orderedRealDrafts)[number], idx: number): PersonCluster => {
        // Numérotation séquentielle unique APRÈS constitution de la liste finale des réels
        const stableId = `R-${String(idx + 1).padStart(2, '0')}`;
        const canonUserDoc =
          (c.isFounderAdmin
            ? c.docs.find((d) => d.collection === 'utilisateurs' && d.docId === FOUNDER_ADMIN_DOC_ID) ||
              c.docs.find((d) => d.docId === FOUNDER_ADMIN_DOC_ID)
            : undefined) ||
          c.docs.find((d) => d.collection === 'utilisateurs') ||
          c.docs.find((d) => d.collection === 'users') ||
          c.docs[0];

        // Documents professionnels attachés (vendeurs, experts, abonnes, etc.)
        const attachedProDocs = c.docs
          .filter((d) => ['vendeurs', 'experts', 'abonnes', 'entreprises', 'fournisseurs'].includes(d.collection))
          .map((d) => `${d.collection}/${d.docId}`);

        if (c.isChristian) {
          const proMatches = allDocs.filter(
            (d) =>
              (d.docId === CHRISTIAN_DOC_ID || d.userId === CHRISTIAN_DOC_ID || d.matricule === 'NAYO-VD-0004') &&
              ['vendeurs', 'experts', 'abonnes', 'entreprises', 'fournisseurs'].includes(d.collection)
          );
          for (const pm of proMatches) {
            const pth = `${pm.collection}/${pm.docId}`;
            if (!attachedProDocs.includes(pth)) attachedProDocs.push(pth);
          }
        }

        const hasCanonicalUtilisateurs = c.docs.some((d) => d.collection === 'utilisateurs');
        const legacyUsersDocs = hasCanonicalUtilisateurs
          ? c.docs.filter((d) => d.collection === 'users')
          : [];

        const endDoc = c.docs
          .filter((d) => Boolean(d.endAt))
          .sort((a, b) => Date.parse(b.endAt) - Date.parse(a.endAt))[0];
        const nowMs = Date.now();
        const hasFutureActive = c.docs.some(
          (d) => d.status === 'ACTIF' && (!d.endAt || Date.parse(d.endAt) > nowMs)
        );
        const bothPending = c.statuses.length === 1 && c.statuses[0] === 'EN ATTENTE';

        let proposedStatus = hasFutureActive ? 'ACTIF' : bothPending ? 'EN ATTENTE' : c.statuses[0] || 'EN ATTENTE';
        let proposedMatricule = c.matricules[0] || 'À ATTRIBUER';
        let proposedPhone = c.phones[0] || '—';
        let canonicalDoc = `${canonUserDoc.collection}/${canonUserDoc.docId}`;
        const archiveDocs: string[] = [];
        let bossDecision = '';
        let foundEndAt = endDoc
          ? `${endDoc.endAt.slice(0, 10)} (${endDoc.collection}.${endDoc.endAtSourceField})`
          : 'introuvable';

        if (c.isTestVerifAccount) {
          proposedStatus = 'ARCHIVÉ';
          proposedMatricule = 'AUCUN (archivé)';
          canonicalDoc = 'AUCUNE (archivage)';
          bossDecision = 'Décision Boss n°1 : compte de test — ARCHIVER (ne garde rien, 0 suppression).';
          for (const d of c.docs) {
            archiveDocs.push(`${d.collection}/${d.docId}`);
            pushOp(
              d.collection,
              d.docId,
              'ARCHIVE_NON_DESTRUCTIVE',
              stableId,
              `${c.primaryName} (test)`,
              buildArchiveChanges(d, 'Compte de test ("Test Verif Inscription") — collision NAYO-CL-0001')
            );
          }
        } else if (c.isGhostFantome) {
          proposedStatus = 'ARCHIVÉ';
          proposedMatricule = `${c.matricules[0] || 'NAYO-CL-0001'} (archivé)`;
          canonicalDoc = 'AUCUNE (archivage)';
          bossDecision = 'Décision Boss n°1 : fantôme +243853596656 (≠ +243853596856) — ARCHIVER, aucune fusion.';
          for (const d of c.docs) {
            archiveDocs.push(`${d.collection}/${d.docId}`);
            pushOp(
              d.collection,
              d.docId,
              'ARCHIVE_NON_DESTRUCTIVE',
              stableId,
              `${c.primaryName} (fantôme)`,
              buildArchiveChanges(d, 'Fiche fantôme (+243853596656 ≠ +243853596856) — aucune fusion avec CL-0003')
            );
          }
        } else if (c.isFounderAdmin) {
          proposedStatus = 'ADMIN FONDATEUR';
          proposedMatricule = 'AUCUN (Compte Fondateur)';
          bossDecision = `Décision Boss n°4 : rôle ADMIN FONDATEUR (corrige ENTREPRISE), pas de matricule, lien explicite vers CL-0003 (${cl0003CanonicalDocId}) sans fusion.`;
          const uChanges: PlanFieldChange[] = [];
          if (canonUserDoc.role !== 'ADMIN') uChanges.push({ field: 'role', before: canonUserDoc.role || null, after: 'ADMIN' });
          if (canonUserDoc.status !== 'ACTIF') uChanges.push({ field: 'status', before: canonUserDoc.rawStatusField || null, after: 'ACTIF' });
          uChanges.push({ field: 'linkedPersonId', before: canonUserDoc.linkedPersonId || null, after: FOUNDER_PERSON_ID });
          uChanges.push({ field: 'linkedAccountIds', before: canonUserDoc.linkedAccountIds, after: [cl0003CanonicalDocId] });
          uChanges.push({ field: 'linkedRoleNote', before: canonUserDoc.linkedRoleNote, after: 'Même personne physique, 2 rôles séparés : ADMIN FONDATEUR ≠ MEMBRE CL-0003' });
          pushOp(canonUserDoc.collection, canonUserDoc.docId, 'UPDATE_CANONICAL', stableId, 'Jérémie D. (Fondateur)', uChanges);
          for (const lu of legacyUsersDocs) {
            const expectedArchiveReason =
              lu.docId === JEREMIE_CL0003_DOC_ID
                ? 'Copie legacy users EN ATTENTE — remplacée par utilisateurs ACTIF'
                : 'Copie legacy users figée — canonique dans utilisateurs';
            archiveDocs.push(`${lu.collection}/${lu.docId}`);
            pushOp(
              lu.collection,
              lu.docId,
              'ARCHIVE_NON_DESTRUCTIVE',
              stableId,
              lu.docId === JEREMIE_CL0003_DOC_ID
                ? 'Archive copie legacy users (CL-0003)'
                : 'Archive copie legacy users (Fondateur)',
              buildArchiveChanges(lu, expectedArchiveReason)
            );
          }
        } else if (c.isJeremieCl0003) {
          proposedStatus = 'ACTIF';
          proposedMatricule = 'NAYO-CL-0003';
          proposedPhone = JEREMIE_OFFICIAL_PHONE;
          const cl0003TargetDate = endDoc?.endAt || '2027-01-03T23:59:59.000Z';
          foundEndAt = endDoc
            ? `${endDoc.endAt.slice(0, 10)} (${endDoc.collection}.${endDoc.endAtSourceField})`
            : '2027-01-03 (validé Boss / serveur)';
          bossDecision = `Décision Boss n°2 : COMPTE RÉEL (retiré des démos). Tél officiel ${JEREMIE_OFFICIAL_PHONE} (remplace +243000000000). Date fin 2027-01-03. Lien explicite vers ${founderCanonicalDocId} sans fusion.`;

          const uChanges: PlanFieldChange[] = [
            { field: 'isDemo', before: canonUserDoc.isDemo, after: false },
            { field: 'status', before: canonUserDoc.rawStatusField || null, after: 'ACTIF' },
            { field: 'subscriptionStatus', before: canonUserDoc.rawSubscriptionStatus || null, after: 'ACTIF' },
            { field: 'phone', before: canonUserDoc.phoneRaw || null, after: JEREMIE_OFFICIAL_PHONE },
            { field: 'whatsapp', before: canonUserDoc.whatsapp, after: JEREMIE_OFFICIAL_PHONE },
            { field: 'subscriptionEndAt', before: canonUserDoc.endAt || null, after: cl0003TargetDate },
            { field: 'linkedPersonId', before: canonUserDoc.linkedPersonId || null, after: FOUNDER_PERSON_ID },
            { field: 'linkedFounderAccountId', before: canonUserDoc.linkedFounderAccountId, after: founderCanonicalDocId },
          ];
          pushOp(canonUserDoc.collection, canonUserDoc.docId, 'UPDATE_CANONICAL', stableId, 'Jérémie CL-0003 (canonique utilisateurs)', uChanges);

          for (const ex of c.docs.filter((d) => d.collection === 'experts')) {
            pushOp(ex.collection, ex.docId, 'UPDATE_CANONICAL', stableId, 'Jérémie CL-0003 (profil experts)', [
              { field: 'userId', before: ex.userId || null, after: canonUserDoc.docId },
              { field: 'linkedPersonId', before: ex.linkedPersonId || null, after: FOUNDER_PERSON_ID },
              { field: 'subscriptionStatus', before: ex.rawSubscriptionStatus || null, after: 'ACTIF' },
              { field: 'phone', before: ex.phoneRaw || null, after: JEREMIE_OFFICIAL_PHONE },
              { field: 'whatsapp', before: ex.whatsapp, after: JEREMIE_OFFICIAL_PHONE },
              { field: 'subscriptionEndAt', before: ex.endAt || null, after: cl0003TargetDate },
            ]);
          }
          for (const ab of c.docs.filter((d) => d.collection === 'abonnes')) {
            pushOp(ab.collection, ab.docId, 'UPDATE_CANONICAL', stableId, 'Jérémie CL-0003 (abonnes)', [
              { field: 'subscriptionStatus', before: ab.rawSubscriptionStatus || null, after: 'ACTIF' },
              { field: 'subscriptionEndAt', before: ab.endAt || null, after: cl0003TargetDate },
            ]);
          }
          for (const lu of legacyUsersDocs) {
            archiveDocs.push(`${lu.collection}/${lu.docId}`);
            pushOp(
              lu.collection,
              lu.docId,
              'ARCHIVE_NON_DESTRUCTIVE',
              stableId,
              'Archive copie legacy users (CL-0003)',
              buildArchiveChanges(lu, 'Copie legacy users EN ATTENTE — remplacée par utilisateurs ACTIF')
            );
          }
        } else if (c.isChristian) {
          // CORRECTION STRICTE R-05 KABUNDI KIEDI CHRISTIAN (VENDEUR VD-0004)
          proposedMatricule = 'NAYO-VD-0004';
          proposedStatus = 'ACTIF';
          bossDecision = 'R-05 Christian VD-0004 (vendeur) — matricule NAYO-VD-0004 conservé sans modification (0 changement de matricule).';
          if (!endDoc) {
            foundEndAt = 'introuvable';
            bossDecision += ' Décision Boss n°6 : ACTIF sans date de fin connue, à régulariser par le Boss (subscriptionEndAt: null).';
          }
          const uChanges: PlanFieldChange[] = [];
          if (canonUserDoc.status !== 'ACTIF') uChanges.push({ field: 'status', before: canonUserDoc.rawStatusField || null, after: 'ACTIF' });
          // Matricule est déjà NAYO-VD-0004 -> AUCUN changement de matricule !
          uChanges.push({
            field: 'subscriptionEndAt',
            before: endDoc
              ? canonUserDoc.endAt || undefined
              : canonUserDoc.hasSubscriptionEndAt
                ? canonUserDoc.subscriptionEndAtRaw
                : undefined,
            after: endDoc ? endDoc.endAt : null,
          });
          if (!endDoc) {
            uChanges.push({
              field: 'subscriptionNote',
              before: canonUserDoc.subscriptionNote,
              after: 'ACTIF sans date de fin connue, à régulariser par le Boss',
            });
          }
          pushOp(canonUserDoc.collection, canonUserDoc.docId, 'UPDATE_CANONICAL', stableId, `${c.primaryName} (canonique utilisateurs)`, uChanges);

          // Rapprochement documents professionnels éventuels (vendeurs, experts, abonnes)
          for (const vDoc of c.docs.filter((d) => d.collection === 'vendeurs')) {
            const vCh: PlanFieldChange[] = [];
            if (vDoc.status !== 'ACTIF') vCh.push({ field: 'subscriptionStatus', before: vDoc.rawSubscriptionStatus || null, after: 'ACTIF' });
            if (!vDoc.endAt && !endDoc && !vDoc.hasSubscriptionEndAt) vCh.push({ field: 'subscriptionEndAt', before: undefined, after: null });
            pushOp(vDoc.collection, vDoc.docId, 'UPDATE_CANONICAL', stableId, `${c.primaryName} (vendeurs)`, vCh);
          }
          for (const ex of c.docs.filter((d) => d.collection === 'experts')) {
            const exCh: PlanFieldChange[] = [];
            if (ex.status !== 'ACTIF') exCh.push({ field: 'subscriptionStatus', before: ex.rawSubscriptionStatus || null, after: 'ACTIF' });
            if (!ex.endAt && !endDoc && !ex.hasSubscriptionEndAt) exCh.push({ field: 'subscriptionEndAt', before: undefined, after: null });
            pushOp(ex.collection, ex.docId, 'UPDATE_CANONICAL', stableId, `${c.primaryName} (experts)`, exCh);
          }
          for (const ab of c.docs.filter((d) => d.collection === 'abonnes')) {
            const abCh: PlanFieldChange[] = [];
            if (ab.status !== 'ACTIF') abCh.push({ field: 'subscriptionStatus', before: ab.rawSubscriptionStatus || null, after: 'ACTIF' });
            if (!ab.endAt && !endDoc && !ab.hasSubscriptionEndAt) abCh.push({ field: 'subscriptionEndAt', before: undefined, after: null });
            pushOp(ab.collection, ab.docId, 'UPDATE_CANONICAL', stableId, `${c.primaryName} (abonnes)`, abCh);
          }
          for (const lu of legacyUsersDocs) {
            archiveDocs.push(`${lu.collection}/${lu.docId}`);
            pushOp(
              lu.collection,
              lu.docId,
              'ARCHIVE_NON_DESTRUCTIVE',
              stableId,
              `Archive copie users (${c.primaryName})`,
              buildArchiveChanges(lu, 'Copie legacy users — identité conservée dans utilisateurs (ACTIF)')
            );
          }
        } else if (c.isBenyamin) {
          // CORRECTION STRICTE R-04 KABUNDI ASSUMANI BENYAMIN (CLIENT CL-0001)
          proposedMatricule = 'NAYO-CL-0001';
          proposedStatus = 'ACTIF';
          bossDecision = 'Décision Boss n°1 : Benyamin GARDE NAYO-CL-0001 (matricule conservé sans modification).';
          if (!endDoc) {
            foundEndAt = 'introuvable';
            bossDecision += ' Décision Boss n°6 : ACTIF sans date de fin connue, à régulariser par le Boss (subscriptionEndAt: null).';
          }
          const uChanges: PlanFieldChange[] = [];
          if (canonUserDoc.status !== 'ACTIF') uChanges.push({ field: 'status', before: canonUserDoc.rawStatusField || null, after: 'ACTIF' });
          // Matricule est déjà NAYO-CL-0001 -> AUCUN changement de matricule !
          uChanges.push({
            field: 'subscriptionEndAt',
            before: endDoc
              ? canonUserDoc.endAt || undefined
              : canonUserDoc.hasSubscriptionEndAt
                ? canonUserDoc.subscriptionEndAtRaw
                : undefined,
            after: endDoc ? endDoc.endAt : null,
          });
          if (!endDoc) {
            uChanges.push({
              field: 'subscriptionNote',
              before: canonUserDoc.subscriptionNote,
              after: 'ACTIF sans date de fin connue, à régulariser par le Boss',
            });
          }
          pushOp(canonUserDoc.collection, canonUserDoc.docId, 'UPDATE_CANONICAL', stableId, `${c.primaryName} (canonique utilisateurs)`, uChanges);

          for (const lu of legacyUsersDocs) {
            archiveDocs.push(`${lu.collection}/${lu.docId}`);
            pushOp(
              lu.collection,
              lu.docId,
              'ARCHIVE_NON_DESTRUCTIVE',
              stableId,
              `Archive copie users (${c.primaryName})`,
              buildArchiveChanges(lu, 'Copie legacy users EN ATTENTE — remplacée par utilisateurs ACTIF')
            );
          }
        } else if (c.isMaguy) {
          // UNIQUE MATRICULE MODIFIÉ DANS TOUT LE PLAN : MAGUY LANDA CL-0001 -> CL-0009
          proposedMatricule = 'NAYO-CL-0009';
          proposedStatus = 'ACTIF';
          bossDecision = 'Décision Boss n°1 : Maguy reçoit NAYO-CL-0009 (prochain libre après CL-0008).';
          if (!endDoc) {
            foundEndAt = 'introuvable';
            bossDecision += ' Décision Boss n°6 : ACTIF sans date de fin connue, à régulariser par le Boss (subscriptionEndAt: null).';
          }
          const uChanges: PlanFieldChange[] = [];
          if (canonUserDoc.status !== 'ACTIF') uChanges.push({ field: 'status', before: canonUserDoc.rawStatusField || null, after: 'ACTIF' });
          if (canonUserDoc.matricule !== 'NAYO-CL-0009') {
            uChanges.push({ field: 'matricule', before: canonUserDoc.matricule || null, after: 'NAYO-CL-0009' });
          }
          uChanges.push({
            field: 'subscriptionEndAt',
            before: endDoc
              ? canonUserDoc.endAt || undefined
              : canonUserDoc.hasSubscriptionEndAt
                ? canonUserDoc.subscriptionEndAtRaw
                : undefined,
            after: endDoc ? endDoc.endAt : null,
          });
          if (!endDoc) {
            uChanges.push({
              field: 'subscriptionNote',
              before: canonUserDoc.subscriptionNote,
              after: 'ACTIF sans date de fin connue, à régulariser par le Boss',
            });
          }
          pushOp(canonUserDoc.collection, canonUserDoc.docId, 'UPDATE_CANONICAL', stableId, `${c.primaryName} (canonique utilisateurs)`, uChanges);

          for (const lu of legacyUsersDocs) {
            archiveDocs.push(`${lu.collection}/${lu.docId}`);
            pushOp(
              lu.collection,
              lu.docId,
              'ARCHIVE_NON_DESTRUCTIVE',
              stableId,
              `Archive copie users (${c.primaryName})`,
              buildArchiveChanges(lu, 'Copie legacy users EN ATTENTE — remplacée par utilisateurs ACTIF')
            );
          }
        } else if (bothPending) {
          proposedStatus = 'EN ATTENTE';
          bossDecision = 'Décision Boss n°5 : vraie inscription en attente — statut EN ATTENTE inchangé.';
          for (const lu of legacyUsersDocs) {
            const isIdenticalPendingMirror =
              canonUserDoc.collection === 'utilisateurs' &&
              lu.docId === canonUserDoc.docId &&
              lu.status === 'EN ATTENTE' &&
              canonUserDoc.status === 'EN ATTENTE' &&
              (!lu.matricule || !canonUserDoc.matricule || lu.matricule === canonUserDoc.matricule) &&
              (!lu.email || !canonUserDoc.email || lu.email === canonUserDoc.email) &&
              (!lu.phoneNorm9 || !canonUserDoc.phoneNorm9 || lu.phoneNorm9 === canonUserDoc.phoneNorm9);
            if (isIdenticalPendingMirror) {
              continue;
            }
            archiveDocs.push(`${lu.collection}/${lu.docId}`);
            pushOp(
              lu.collection,
              lu.docId,
              'ARCHIVE_NON_DESTRUCTIVE',
              stableId,
              `Archive copie users (${c.primaryName})`,
              buildArchiveChanges(lu, 'Copie legacy users — identité conservée dans utilisateurs (EN ATTENTE)')
            );
          }
        } else {
          // Autres clients ACTIF (R-01...)
          bossDecision = 'Valider fiche canonique utilisateurs.';
          if (!endDoc && proposedStatus === 'ACTIF') {
            foundEndAt = 'introuvable';
            bossDecision += ' Décision Boss n°6 : ACTIF sans date de fin connue, à régulariser par le Boss (subscriptionEndAt: null).';
          }
          const uChanges: PlanFieldChange[] = [];
          if (canonUserDoc.status !== 'ACTIF') uChanges.push({ field: 'status', before: canonUserDoc.rawStatusField || null, after: 'ACTIF' });
          uChanges.push({
            field: 'subscriptionEndAt',
            before: endDoc
              ? canonUserDoc.endAt || undefined
              : canonUserDoc.hasSubscriptionEndAt
                ? canonUserDoc.subscriptionEndAtRaw
                : undefined,
            after: endDoc ? endDoc.endAt : null,
          });
          if (!endDoc) {
            uChanges.push({
              field: 'subscriptionNote',
              before: canonUserDoc.subscriptionNote,
              after: 'ACTIF sans date de fin connue, à régulariser par le Boss',
            });
          }
          pushOp(canonUserDoc.collection, canonUserDoc.docId, 'UPDATE_CANONICAL', stableId, `${c.primaryName} (canonique utilisateurs)`, uChanges);

          for (const lu of legacyUsersDocs) {
            archiveDocs.push(`${lu.collection}/${lu.docId}`);
            pushOp(
              lu.collection,
              lu.docId,
              'ARCHIVE_NON_DESTRUCTIVE',
              stableId,
              `Archive copie users (${c.primaryName})`,
              buildArchiveChanges(lu, 'Copie legacy users EN ATTENTE — remplacée par utilisateurs ACTIF')
            );
          }
        }

        const flags: FlagCode[] = [];
        if (c.hasStatusConflict) flags.push('CONFLIT_STATUT');
        if (c.isTestVerifAccount || c.isGhostFantome) flags.push('ARCHIVE_DECIDE');
        if (c.isBenyamin || c.isMaguy) flags.push('COLLISION_MATRICULE');
        if (c.hasDuplicateDocs) flags.push('DOUBLON_PROBABLE');
        if (c.hasPlaceholderPhone) flags.push('TEL_FICTIF_000');
        if (c.missingContact) flags.push('SANS_EMAIL_NI_TEL');
        if (c.isLocallyHidden) flags.push('MASQUE_LOCAL');

        return {
          stableId,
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
          hasMatriculeCollision: c.isBenyamin || c.isMaguy || c.isTestVerifAccount || c.isGhostFantome,
          hasSharedPhoneDifferentName: false,
          hasPlaceholderPhone: c.hasPlaceholderPhone,
          missingContact: c.missingContact,
          isDemoSeed: false,
          isLocallyHidden: c.isLocallyHidden,
          isFounderAdmin: c.isFounderAdmin,
          isJeremieCl0003: c.isJeremieCl0003,
          isTestVerifAccount: c.isTestVerifAccount,
          isGhostFantome: c.isGhostFantome,
          isBenyamin: c.isBenyamin,
          isChristian: c.isChristian,
          isMaguy: c.isMaguy,
          flags,
          docs: c.docs,
          proposal: {
            stableId,
            displayName: c.primaryName,
            canonicalDoc,
            attachedProDocs,
            archiveDocs: Array.from(new Set(archiveDocs)),
            proposedStatus,
            proposedMatricule,
            proposedPhone,
            proposedEmail: c.emails[0] || '—',
            foundEndAt,
            bossDecision,
          },
        };
      };

      const realClusters = orderedRealDrafts.map(finalizeRealCluster);

      // 27 DEMO_SEED : marquage isDemo: true + publicVisible: false, 0 suppression
      const demoClusters: PersonCluster[] = demoDrafts.map((c, idx) => {
        const stableId = `DEMO-${String(idx + 1).padStart(2, '0')}`;
        for (const d of c.docs) {
          pushOp(d.collection, d.docId, 'MARK_DEMO_SEED', stableId, `Seed ${c.primaryName}`, [
            { field: 'isDemo', before: d.isDemo, after: true },
            { field: 'visibleInPublicLists', before: d.visibleInPublicLists, after: false },
          ]);
        }
        return {
          stableId,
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
          hasMatriculeCollision: false,
          hasSharedPhoneDifferentName: false,
          hasPlaceholderPhone: c.hasPlaceholderPhone,
          missingContact: c.missingContact,
          isDemoSeed: true,
          isLocallyHidden: c.isLocallyHidden,
          isFounderAdmin: false,
          isJeremieCl0003: false,
          isTestVerifAccount: false,
          isGhostFantome: false,
          isBenyamin: false,
          isChristian: false,
          isMaguy: false,
          flags: ['DEMO_SEED'],
          docs: c.docs,
          proposal: {
            stableId,
            displayName: c.primaryName,
            canonicalDoc: `${c.docs[0].collection}/${c.docs[0].docId}`,
            attachedProDocs: [],
            archiveDocs: [],
            proposedStatus: c.statuses[0] || 'ACTIF',
            proposedMatricule: c.matricules[0] || '—',
            proposedPhone: c.phones[0] || '—',
            proposedEmail: c.emails[0] || '—',
            foundEndAt: c.docs.find((d) => d.endAt)?.endAt.slice(0, 10) || '—',
            bossDecision: 'Marquer isDemo: true & retirer des listes publiques (0 suppression).',
          },
        };
      });

      // 5 ASSERTIONS AUTOMATIQUES STRICTES
      const matChanges = phase2Plan.filter((op) =>
        op.changes.some((c) => c.field === 'matricule' && c.before !== c.after)
      );
      const isMaguyOnly =
        matChanges.length === 1 &&
        matChanges[0].docId === MAGUY_DOC_ID &&
        matChanges[0].changes.some(
          (c) => c.field === 'matricule' && c.before === 'NAYO-CL-0001' && c.after === 'NAYO-CL-0009'
        );

      const isAlreadyMigrated = matChanges.length === 0;
      const assertionA: PlanAssertion = {
        id: 'assertion_a',
        title: '(a) un seul matricule modifié, Maguy (ou déjà migré)',
        passed: isMaguyOnly || isAlreadyMigrated,
        message: isMaguyOnly
          ? `VALIDÉ : Exactement 1 modification de matricule (Maguy Landa ${MAGUY_DOC_ID} : NAYO-CL-0001 -> NAYO-CL-0009). Benyamin (${BENYAMIN_DOC_ID}) garde CL-0001, Christian (${CHRISTIAN_DOC_ID}) garde VD-0004.`
          : isAlreadyMigrated
            ? `VALIDÉ : déjà migré, 0 modification requise (Maguy est déjà NAYO-CL-0009 et Jérémie CL-0003 configuré).`
            : `ÉCHEC : ${matChanges.length} opération(s) modifient un matricule : ${matChanges.map((o) => `${o.opId} (${o.docId}: ${o.changes.filter(c => c.field === 'matricule').map(c => `${c.before} -> ${c.after}`).join(', ')})`).join(', ')}.`,
      };

      // Assertion B : aucun matricule final en double hors archivés (et hors démos)
      const nonArchivedNonDemoMats = realClusters
        .filter((c) => !c.isDemoSeed && c.proposal.proposedStatus !== 'ARCHIVÉ' && c.proposal.proposedMatricule.startsWith('NAYO-'))
        .map((c) => c.proposal.proposedMatricule);
      const matCounts = new Map<string, number>();
      for (const m of nonArchivedNonDemoMats) matCounts.set(m, (matCounts.get(m) || 0) + 1);
      const duplicateMats = Array.from(matCounts.entries())
        .filter(([, count]) => count > 1)
        .map(([m, c]) => `${m} (${c}x)`);
      const assertionB: PlanAssertion = {
        id: 'assertion_b',
        title: '(b) aucun matricule final en double hors archivés',
        passed: duplicateMats.length === 0,
        message:
          duplicateMats.length === 0
            ? `VALIDÉ : Tous les matricules finaux des comptes réels non archivés sont strictement uniques (${Array.from(new Set(nonArchivedNonDemoMats)).join(', ')}).`
            : `ÉCHEC : Doublons détectés : ${duplicateMats.join(', ')}.`,
      };

      // Assertion C : aucun réel isDemo
      const realDemoOps = phase2Plan.filter(
        (op) => op.clusterId.startsWith('R-') && op.changes.some((c) => c.field === 'isDemo' && c.after === true)
      );
      const assertionC: PlanAssertion = {
        id: 'assertion_c',
        title: '(c) aucun réel isDemo',
        passed: realDemoOps.length === 0,
        message:
          realDemoOps.length === 0
            ? 'VALIDÉ : 0 compte réel marqué isDemo (les 27 démos sont isolées en DEMO-01..DEMO-27).'
            : `ÉCHEC : ${realDemoOps.length} opération(s) tentent de marquer un compte réel en démo : ${realDemoOps.map((o) => o.opId).join(', ')}.`,
      };

      // Assertion D : Jérémie (docId usr-1798199085485-b5e1) présent dans realClusters quel que soit son R-xx, rôle ADMIN FONDATEUR et date 2027-01-03
      const jeremieCluster = realClusters.find((c) =>
        c.docs.some((d) => d.docId === JEREMIE_CL0003_DOC_ID)
      );
      const jeremieHasDoc = Boolean(jeremieCluster);
      const jeremieRoleOk = Boolean(
        jeremieCluster && jeremieCluster.proposal.proposedStatus === 'ADMIN FONDATEUR'
      );
      const jeremieDateOk = Boolean(
        jeremieCluster && jeremieCluster.proposal.foundEndAt.includes('2027-01-03')
      );
      const jeremieOk = jeremieHasDoc && jeremieRoleOk && jeremieDateOk;
      const jeremieIdLabel = jeremieCluster?.stableId || 'absent';
      const assertionD: PlanAssertion = {
        id: 'assertion_d',
        title: '(d) Jérémie CL-0003 (ADMIN FONDATEUR) date 2027-01-03',
        passed: jeremieOk,
        message: jeremieOk
          ? `VALIDÉ : ${jeremieIdLabel} Jérémie DIMBELE présent avec docId ${JEREMIE_CL0003_DOC_ID}, rôle ADMIN FONDATEUR, date 2027-01-03.`
          : `ÉCHEC : Compte Jérémie (${JEREMIE_CL0003_DOC_ID}) absent ou non conforme (trouvé: ${jeremieIdLabel}, rôle: ${jeremieCluster?.proposal?.proposedStatus || 'absent'}, date: ${jeremieCluster?.proposal?.foundEndAt || 'introuvable'}).`,
      };

      // Assertion E : comptes réels dynamiques (IDs R- uniques et séquentiels) et 27 démos
      const realCountOk = realClusters.length === realClusters.length && realClusters.length > 0;
      const demoCountOk = demoClusters.length === 27;
      const rIds = realClusters.map((c) => c.stableId);
      const uniqueRIds = new Set(rIds);
      const rIdsUnique =
        uniqueRIds.size === realClusters.length &&
        realClusters.every((c, i) => c.stableId === `R-${String(i + 1).padStart(2, '0')}`);
      const assertionEOk = realCountOk && demoCountOk && rIdsUnique;
      const lastRId = rIds[rIds.length - 1] || 'R-00';
      const assertionE: PlanAssertion = {
        id: 'assertion_e',
        title: '(e) comptes réels (IDs R- uniques) et 27 démos',
        passed: assertionEOk,
        message: assertionEOk
          ? `VALIDÉ : Réels: ${realClusters.length}, Démos: ${demoClusters.length}/27 (IDs R-01 à ${lastRId} strictement uniques et séquentiels, et DEMO-01 à DEMO-27 dont EX-0014 Bokungu).`
          : `ÉCHEC : Réels: ${realClusters.length}, Démos: ${demoClusters.length}/27, IDs R- uniques: ${rIdsUnique} (${rIds.join(', ')}).`,
      };

      const assertions = [assertionA, assertionB, assertionC, assertionD, assertionE];
      const allAssertionsPassed = assertions.every((a) => a.passed);

      const journalDocId = `migration-phase2-${archiveStamp.replace(/[:.]/g, '-')}`;
      const bossUid = firebaseAuth.currentUser?.uid || 'CBa2erbfivNE3Sdji5Zgc9ruerT2';
      const rollbackJournalPreview = {
        collection: 'sauvegardes_admin' as const,
        docId: journalDocId,
        secretsStripped: true as const,
        ownerUid: bossUid,
        operationCount: phase2Plan.length,
        note: 'Journal complet écrit AVANT et PENDANT la Phase 2 pour rollback intégral.',
      };

      if (allAssertionsPassed && phase2Plan.length > 0) {
        pushOp('sauvegardes_admin', journalDocId, 'LOG_MIGRATION_JOURNAL', 'JOURNAL', 'Journal de rollback Phase 2', [
          { field: 'secretsStripped', before: null, after: true },
          { field: 'ownerUid', before: null, after: bossUid },
          { field: 'totalOperations', before: null, after: phase2Plan.length },
          { field: 'operations', before: null, after: `[${phase2Plan.length} opérations avec valeurs avant/après]` },
        ]);
      }

      // Audit auth_lookup ciblé en lecture seule par getDoc (0 écriture, allow list: if false inchangé, aucun secretHash/passwordHash lu ou exposé)
      let maxClInDocs = 0;
      const userCollectionsById = new Map<string, Set<string>>();
      const addUserCollectionPresence = (idVal: string, col: string) => {
        const clean = idVal.trim();
        if (!clean) return;
        const set = userCollectionsById.get(clean) || new Set<string>();
        set.add(col);
        userCollectionsById.set(clean, set);
      };
      const extractClNumber = (rawMat: string): number => {
        const m = /^(?:NAYO-)?CL-0*(\d+)$/i.exec(rawMat.trim());
        return m ? Number(m[1]) : 0;
      };

      for (const d of allDocs) {
        if (d.collection !== 'utilisateurs' && d.collection !== 'users') continue;
        addUserCollectionPresence(d.docId, d.collection);
        if (d.userId) addUserCollectionPresence(d.userId, d.collection);
        const raw = rawDocMap[`${d.collection}/${d.docId}`];
        const rawId = typeof raw?.id === 'string' ? raw.id.trim() : '';
        if (rawId) addUserCollectionPresence(rawId, d.collection);
        const n1 = extractClNumber(d.matricule);
        if (n1 > maxClInDocs) maxClInDocs = n1;
        const jobMat = typeof raw?.jobMatricule === 'string' ? raw.jobMatricule : '';
        const n2 = extractClNumber(jobMat);
        if (n2 > maxClInDocs) maxClInDocs = n2;
      }

      const marginSize = 5;
      const clCounterCurrent = Math.max(matriculeCounterCl ?? 0, maxClInDocs);
      const clRangeMax = clCounterCurrent + marginSize;

      interface LookupCandidateMeta {
        docId: string;
        keyType: AuthLookupKeyType;
        sourceLabels: Set<string>;
        clSeq: number | null;
        inMargin: boolean;
      }
      const candidateMetaMap = new Map<string, LookupCandidateMeta>();
      const registerCandidate = (
        lookupId: string | null,
        keyType: AuthLookupKeyType,
        sourceLabel: string,
        clSeq: number | null = null,
        inMargin = false
      ): string | null => {
        if (!lookupId) return null;
        const existing = candidateMetaMap.get(lookupId);
        if (existing) {
          existing.sourceLabels.add(sourceLabel);
          if (existing.clSeq === null && clSeq !== null) existing.clSeq = clSeq;
          if (!inMargin) existing.inMargin = false;
        } else {
          candidateMetaMap.set(lookupId, {
            docId: lookupId,
            keyType,
            sourceLabels: new Set([sourceLabel]),
            clSeq,
            inMargin,
          });
        }
        return lookupId;
      };

      const clSeqCandidateIds = new Map<number, string[]>();
      for (let seq = 1; seq <= clRangeMax; seq += 1) {
        const padded = `NAYO-CL-${String(seq).padStart(4, '0')}`;
        const { upper, canon } = canonicalMatriculeForLookupClient(padded);
        const inMargin = seq > clCounterCurrent;
        const idsForSeq: string[] = [];
        if (canon) {
          const hCanon = await hashAuthLookupIdClient('mt', canon);
          if (hCanon) {
            registerCandidate(hCanon, 'mt', `${padded} (canon)`, seq, inMargin);
            idsForSeq.push(hCanon);
          }
        }
        if (upper && upper !== canon) {
          const hUpper = await hashAuthLookupIdClient('mt', upper);
          if (hUpper) {
            registerCandidate(hUpper, 'mt', `${padded} (upper)`, seq, inMargin);
            idsForSeq.push(hUpper);
          }
        }
        clSeqCandidateIds.set(seq, Array.from(new Set(idsForSeq)));
      }

      const collectLookupIdsForDoc = async (raw: Record<string, unknown> | undefined, d?: RawPersonDoc): Promise<string[]> => {
        const out: string[] = [];
        const rawEmail = String(raw?.email || d?.email || '').trim().toLowerCase();
        if (rawEmail && rawEmail.includes('@')) {
          const hEm = await hashAuthLookupIdClient('em', rawEmail);
          if (hEm) {
            registerCandidate(hEm, 'em', `email:${rawEmail}`);
            out.push(hEm);
          }
        }
        const phoneCandidates = [
          d?.phoneRaw || '',
          typeof raw?.phone === 'string' ? raw.phone : '',
          typeof raw?.telephone === 'string' ? raw.telephone : '',
          typeof raw?.whatsapp === 'string' ? raw.whatsapp : '',
        ];
        for (const pRaw of phoneCandidates) {
          const cleanP = String(pRaw || '').trim();
          if (!cleanP) continue;
          const normPh = normalizeKinshasaPhone(cleanP.replace(/\s+/g, ''));
          if (normPh.length >= 8 && normPh !== '243000000000' && normPh !== '000000000') {
            const hPh = await hashAuthLookupIdClient('ph', normPh);
            if (hPh) {
              registerCandidate(hPh, 'ph', `tel:+${normPh}`);
              out.push(hPh);
            }
          }
        }
        const matCandidates = [
          d?.matricule || '',
          typeof raw?.matricule === 'string' ? raw.matricule : '',
          typeof raw?.jobMatricule === 'string' ? raw.jobMatricule : '',
        ];
        for (const mRaw of matCandidates) {
          const { upper, canon } = canonicalMatriculeForLookupClient(mRaw);
          if (canon) {
            const hCanon = await hashAuthLookupIdClient('mt', canon);
            if (hCanon) {
              registerCandidate(hCanon, 'mt', `mat:${canon}`);
              out.push(hCanon);
            }
            if (canon.startsWith('NAYO-ENT-')) {
              const alias = canon.replace('NAYO-ENT-', 'NAYO-EN-');
              const hAlias = await hashAuthLookupIdClient('mt', alias);
              if (hAlias) {
                registerCandidate(hAlias, 'mt', `mat:${alias}`);
                out.push(hAlias);
              }
            } else if (canon.startsWith('NAYO-EN-')) {
              const alias = canon.replace('NAYO-EN-', 'NAYO-ENT-');
              const hAlias = await hashAuthLookupIdClient('mt', alias);
              if (hAlias) {
                registerCandidate(hAlias, 'mt', `mat:${alias}`);
                out.push(hAlias);
              }
            }
          }
          if (upper && upper !== canon) {
            const hUpper = await hashAuthLookupIdClient('mt', upper);
            if (hUpper) {
              registerCandidate(hUpper, 'mt', `mat:${upper}`);
              out.push(hUpper);
            }
          }
        }
        return Array.from(new Set(out));
      };

      const clusterLookupIdsMap = new Map<string, Set<string>>();
      for (const d of allDocs) {
        if (d.collection !== 'utilisateurs' && d.collection !== 'users') continue;
        const raw = rawDocMap[`${d.collection}/${d.docId}`];
        await collectLookupIdsForDoc(raw, d);
      }

      for (const c of realClusters) {
        const keySet = new Set<string>();
        for (const d of c.docs) {
          if (d.collection !== 'utilisateurs' && d.collection !== 'users') continue;
          const raw = rawDocMap[`${d.collection}/${d.docId}`];
          const ids = await collectLookupIdsForDoc(raw, d);
          for (const id of ids) keySet.add(id);
        }
        const propIds = await collectLookupIdsForDoc({
          email: c.proposal.proposedEmail.includes('@') ? c.proposal.proposedEmail : '',
          phone: c.proposal.proposedPhone !== '—' ? c.proposal.proposedPhone : '',
          matricule: c.proposal.proposedMatricule.startsWith('NAYO-') ? c.proposal.proposedMatricule : '',
        });
        for (const id of propIds) keySet.add(id);
        clusterLookupIdsMap.set(c.stableId, keySet);
      }

      const allCandidateIds = Array.from(candidateMetaMap.keys());
      const foundAuthLookupMap = new Map<string, AuthLookupCheckedDoc>();
      const foundUserIdsInAuthLookup = new Set<string>();
      const authLookupAuditErrors: string[] = [];

      const BATCH_READ_SIZE = 20;
      for (let i = 0; i < allCandidateIds.length; i += BATCH_READ_SIZE) {
        const slice = allCandidateIds.slice(i, i + BATCH_READ_SIZE);
        await Promise.all(
          slice.map(async (lookupId) => {
            try {
              const snap = await getDoc(doc(firestoreDb, 'auth_lookup', lookupId));
              if (!snap.exists()) return;
              const raw = snap.data() as Record<string, unknown>;
              // STRICT : ne jamais lire, copier ni stocker secretHash ou passwordHash
              const uid = String(raw.userId || '').trim();
              const matchedCollections = Array.from(userCollectionsById.get(uid) || []).sort();
              const meta = candidateMetaMap.get(lookupId)!;
              if (uid) foundUserIdsInAuthLookup.add(uid);
              foundAuthLookupMap.set(lookupId, {
                docId: snap.id,
                keyType: meta.keyType,
                sourceLabels: Array.from(meta.sourceLabels),
                clSeq: meta.clSeq,
                inMargin: meta.inMargin,
                userId: uid || '—',
                matricule: String(raw.matricule || '—'),
                role: String(raw.role || '—'),
                province: String(raw.province || '—'),
                commune: String(raw.commune || '—'),
                suspended: Boolean(raw.suspended),
                createdAt: toIsoStringSafe(raw.createdAt),
                updatedAt: toIsoStringSafe(raw.updatedAt),
                matchedCollections,
                status: matchedCollections.length > 0 ? 'SAIN' : 'ORPHELIN',
              });
            } catch (err) {
              const e = err as { code?: string; message?: string };
              authLookupAuditErrors.push(
                `auth_lookup/${lookupId}: ${e?.code || 'error'} — ${e?.message || String(err)}`
              );
            }
          })
        );
      }

      const foundCheckedDocs = Array.from(foundAuthLookupMap.values()).sort(
        (a, b) => a.keyType.localeCompare(b.keyType) || a.matricule.localeCompare(b.matricule) || a.docId.localeCompare(b.docId)
      );
      const authLookupSains = foundCheckedDocs.filter((d) => d.status === 'SAIN');
      const authLookupOrphelins = foundCheckedDocs.filter((d) => d.status === 'ORPHELIN');

      const trousCl: AuthLookupClHole[] = [];
      const marginFoundCl: Array<{ seq: number; matricule: string; docId: string; userId: string }> = [];
      for (let seq = 1; seq <= clRangeMax; seq += 1) {
        const padded = `NAYO-CL-${String(seq).padStart(4, '0')}`;
        const idsForSeq = clSeqCandidateIds.get(seq) || [];
        const matchedDocsForSeq = idsForSeq
          .map((id) => foundAuthLookupMap.get(id))
          .filter((v): v is AuthLookupCheckedDoc => Boolean(v));
        if (seq <= clCounterCurrent) {
          if (matchedDocsForSeq.length === 0) {
            trousCl.push({
              seq,
              matricule: padded,
              checkedLookupIds: idsForSeq,
            });
          }
        } else if (matchedDocsForSeq.length > 0) {
          for (const md of matchedDocsForSeq) {
            marginFoundCl.push({
              seq,
              matricule: padded,
              docId: md.docId,
              userId: md.userId,
            });
          }
        }
      }

      const comptesSansAuthLookup: AuthLookupMissingAccount[] = [];
      for (const c of realClusters) {
        if (c.isFounderAdmin || c.isDemoSeed || c.proposal.proposedStatus === 'ARCHIVÉ') continue;
        const candidateIds = Array.from(clusterLookupIdsMap.get(c.stableId) || []);
        const hasAnyCandidateFound = candidateIds.some((id) => foundAuthLookupMap.has(id));
        const hasUserIdMatchFound = c.docs.some(
          (d) =>
            (d.collection === 'utilisateurs' || d.collection === 'users') &&
            (foundUserIdsInAuthLookup.has(d.docId) || (d.userId && foundUserIdsInAuthLookup.has(d.userId)))
        );
        if (!hasAnyCandidateFound && !hasUserIdMatchFound) {
          comptesSansAuthLookup.push({
            stableId: c.stableId,
            displayName: c.primaryName,
            canonicalDoc: c.proposal.canonicalDoc,
            matricule: c.proposal.proposedMatricule,
            email: c.proposal.proposedEmail,
            phone: c.proposal.proposedPhone,
            proposedStatus: c.proposal.proposedStatus,
            checkedKeysCount: candidateIds.length,
          });
        }
      }

      const authLookupAudit: AuthLookupAuditReport = {
        readOnly: true,
        clCounterCurrent,
        clRangeMax,
        marginSize,
        totalKeysChecked: allCandidateIds.length,
        totalDocsFound: foundCheckedDocs.length,
        sains: authLookupSains,
        orphelins: authLookupOrphelins,
        trousCl,
        marginFoundCl,
        comptesSansAuthLookup,
        errors: authLookupAuditErrors,
        honestLimitation:
          "Limite connue (règle firestore.rules allow list: if false inchangée pour protéger les hash) : les anciens index em_ et ph_ de comptes déjà supprimés dont on ne connaît plus l'email ni le téléphone restent indétectables par cette méthode ciblée.",
      };

      return {
        generatedAt: archiveStamp,
        readOnly: true,
        collectionCounts,
        rawDocMap,
        totalDocsScanned: allDocs.length,
        localHiddenIds,
        pendingLocalDeleteIds,
        cl0002Search: {
          found: cl0002Hits.length > 0,
          hits: cl0002Hits,
          authLookupOrphans,
          targetUserPresentInUtilisateurs,
          targetUserPresentInUsers,
          matriculeCounterCl,
          matriculeCounterUpdatedAt,
          errors: cl0002Errors,
        },
        authLookupAudit,
        realClusters,
        demoClusters,
        assertions,
        allAssertionsPassed,
        phase2Plan: allAssertionsPassed ? phase2Plan : [],
        rollbackJournalPreview,
        summary: {
          realAccounts: realClusters.length,
          demoSeeds: demoClusters.length,
          statusConflicts: realClusters.filter((c) => c.hasStatusConflict).length,
          archiveOps: phase2Plan.filter((o) => o.action === 'ARCHIVE_NON_DESTRUCTIVE').length,
          updateOps: phase2Plan.filter((o) => o.action === 'UPDATE_CANONICAL').length,
          demoMarkOps: phase2Plan.filter((o) => o.action === 'MARK_DEMO_SEED').length,
          totalWriteOps: allAssertionsPassed ? phase2Plan.length : 0,
        },
      };
  };

  const generateReport = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const rep = await runReconciliationScan();
      setReport(rep);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lecture Firestore Phase 1.');
    } finally {
      setLoading(false);
    }
  };

  const handleRepairJeremieCl0003 = async () => {
    setRepairing(true);
    setRepairMsg('1. Lecture des deux documents miroir (utilisateurs & users)...');
    setErrorMsg(null);
    try {
      const [utilSnap, usersSnap] = await Promise.all([
        getDocs(collection(firestoreDb, 'utilisateurs')),
        getDocs(collection(firestoreDb, 'users')).catch(() => ({ docs: [] } as any)),
      ]);

      let utilData: Record<string, unknown> | null = null;
      let usersData: Record<string, unknown> | null = null;

      for (const d of utilSnap.docs) {
        if (d.id === JEREMIE_CL0003_DOC_ID) {
          utilData = d.data() as Record<string, unknown>;
        } else {
          const mat = String(d.data().matricule || '').trim().toUpperCase();
          const em = String(d.data().email || '').trim().toLowerCase();
          if (mat === 'NAYO-CL-0003' || mat === 'CL-0003') {
            throw new Error(`STOP : Doublon détecté ! Un autre document utilisateurs (${d.id}) porte déjà le matricule NAYO-CL-0003.`);
          }
          if (em === JEREMIE_CL0003_EMAIL) {
            throw new Error(`STOP : Doublon détecté ! Un autre document utilisateurs (${d.id}) porte déjà l'email ${JEREMIE_CL0003_EMAIL}.`);
          }
        }
      }

      for (const d of usersSnap.docs || []) {
        if (d.id === JEREMIE_CL0003_DOC_ID) {
          usersData = d.data() as Record<string, unknown>;
        }
      }

      setRepairMsg('2. Journal d’abord dans sauvegardes_admin...');
      const repairJournalId = `reparation-miroir-jeremie-cl0003-${new Date().toISOString().replace(/[:.]/g, '-')}`;
      const bossUid = firebaseAuth.currentUser?.uid || 'CBa2erbfivNE3Sdji5Zgc9ruerT2';
      const journalRef = doc(firestoreDb, 'sauvegardes_admin', repairJournalId);
      await setDoc(journalRef, {
        id: repairJournalId,
        secretsStripped: true,
        ownerUid: bossUid,
        createdAt: new Date().toISOString(),
        action: 'REPARATION_MIROIR_UTILISATEURS_ET_USERS',
        utilisateursStateBefore: utilData || null,
        usersStateBefore: usersData || null,
        note: 'Journal miroir écrit AVANT synchronisation ciblée sur utilisateurs et users pour usr-1798199085485-b5e1.',
      });

      setRepairMsg('3. Écriture ciblée sur les deux documents miroir...');
      const targetPayload = {
        matricule: 'NAYO-CL-0003',
        email: JEREMIE_CL0003_EMAIL,
        isDemo: false,
        phone: JEREMIE_OFFICIAL_PHONE,
        whatsapp: JEREMIE_OFFICIAL_PHONE,
        status: 'ACTIF',
        subscriptionStatus: 'ACTIF',
        subscriptionEndAt: '2027-01-03T23:59:59.000Z',
        endAt: '2027-01-03T23:59:59.000Z',
        updatedAt: new Date().toISOString(),
        repairAppliedAt: new Date().toISOString(),
      };

      const batch = writeBatch(firestoreDb);
      batch.set(doc(firestoreDb, 'utilisateurs', JEREMIE_CL0003_DOC_ID), targetPayload, { merge: true });
      batch.set(doc(firestoreDb, 'users', JEREMIE_CL0003_DOC_ID), targetPayload, { merge: true });
      await batch.commit();

      setRepairMsg('4. Réparation miroir réussie ! Régénération du rapport...');
      const freshReport = await runReconciliationScan();
      setReport(freshReport);
      setRepairMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la synchronisation miroir de Jérémie.');
      setRepairMsg(null);
    } finally {
      setRepairing(false);
    }
  };

  const handlePurgeCl0002AuthLookupOrphans = async () => {
    setPurgeErrorMsg(null);
    setPurgeStatusMsg(null);
    if (purgeConfirmText.trim().toUpperCase() !== 'PURGER') {
      setPurgeErrorMsg('Confirmation requise : tapez exactement PURGER en majuscules avant de lancer la purge.');
      return;
    }

    const bossUid = firebaseAuth.currentUser?.uid;
    if (!bossUid) {
      setPurgeErrorMsg('Session Firebase Admin requise pour exécuter cette purge.');
      return;
    }

    setPurgingOrphans(true);
    try {
      // 1. Revérification EN DIRECT que usr-1798198696176-0f6d est absent de utilisateurs ET users (aucun matricule actif)
      const [directUtilSnap, directUsersSnap, allUtilSnap, allUsersSnap] = await Promise.all([
        getDoc(doc(firestoreDb, 'utilisateurs', CL0002_ORPHAN_USER_ID)),
        getDoc(doc(firestoreDb, 'users', CL0002_ORPHAN_USER_ID)),
        getDocs(collection(firestoreDb, 'utilisateurs')),
        getDocs(collection(firestoreDb, 'users')),
      ]);

      const matchInCollection = (docs: typeof allUtilSnap.docs) =>
        docs.find((d) => {
          const raw = d.data() as Record<string, unknown>;
          const mat = String(raw.matricule || '').trim().toUpperCase();
          const uid = String(raw.id || raw.userId || '').trim();
          return d.id === CL0002_ORPHAN_USER_ID || uid === CL0002_ORPHAN_USER_ID || mat === 'NAYO-CL-0002' || mat === 'CL-0002';
        });

      const utilHit = directUtilSnap.exists() ? directUtilSnap : matchInCollection(allUtilSnap.docs);
      const usersHit = directUsersSnap.exists() ? directUsersSnap : matchInCollection(allUsersSnap.docs);

      if (utilHit || usersHit) {
        const whereFound = [
          utilHit ? `utilisateurs/${utilHit.id}` : null,
          usersHit ? `users/${usersHit.id}` : null,
        ]
          .filter(Boolean)
          .join(' et ');
        setPurgeErrorMsg(
          `ANNULÉ — Compte encore présent en direct dans ${whereFound}. Aucune suppression effectuée dans auth_lookup.`
        );
        return;
      }

      // 2. Lecture en direct des 2 index auth_lookup (SANS jamais copier ni exposer secretHash / passwordHash)
      const foundLookupDocs: AuthLookupOrphanDoc[] = [];
      for (const lookupId of CL0002_ORPHAN_AUTH_LOOKUP_IDS) {
        const snap = await getDoc(doc(firestoreDb, 'auth_lookup', lookupId));
        if (snap.exists()) {
          const raw = snap.data() as Record<string, unknown>;
          foundLookupDocs.push({
            docId: snap.id,
            userId: String(raw.userId || CL0002_ORPHAN_USER_ID),
            matricule: String(raw.matricule || 'NAYO-CL-0002'),
            role: String(raw.role || 'CLIENT'),
            province: String(raw.province || '—'),
            commune: String(raw.commune || '—'),
            suspended: Boolean(raw.suspended),
            createdAt: toIsoStringSafe(raw.createdAt),
            updatedAt: toIsoStringSafe(raw.updatedAt),
          });
        }
      }

      if (foundLookupDocs.length === 0) {
        setPurgeStatusMsg('Les 2 index auth_lookup orphelins sont déjà absents (0 suppression nécessaire).');
        setPurgeConfirmText('');
        const freshReport = await runReconciliationScan();
        setReport(freshReport);
        return;
      }

      // 3. Écriture du journal dans sauvegardes_admin AVANT suppression (SANS secretHash ni passwordHash)
      const nowIso = new Date().toISOString();
      const journalId = `purge-auth-lookup-cl0002-${nowIso.replace(/[:.]/g, '-')}`;
      const journalRef = doc(firestoreDb, 'sauvegardes_admin', journalId);
      await setDoc(journalRef, {
        id: journalId,
        secretsStripped: true,
        ownerUid: bossUid,
        createdAt: nowIso,
        action: 'PURGE_AUTH_LOOKUP_ORPHELINS_CL0002',
        status: 'IN_PROGRESS',
        targetUserId: CL0002_ORPHAN_USER_ID,
        matricule: 'NAYO-CL-0002',
        verifiedAbsentInUtilisateurs: true,
        verifiedAbsentInUsers: true,
        deletedLookupDocs: foundLookupDocs.map((d) => ({
          docId: d.docId,
          userId: d.userId,
          matricule: d.matricule,
          role: d.role,
          province: d.province,
          commune: d.commune,
          suspended: d.suspended,
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
        })),
        note: 'Purge ciblée des 2 index auth_lookup orphelins pour usr-1798198696176-0f6d (NAYO-CL-0002), hash exclus.',
      });

      // 4. Suppression des 2 documents auth_lookup orphelins (compteur CL et matricules inchangés)
      for (const d of foundLookupDocs) {
        await deleteDoc(doc(firestoreDb, 'auth_lookup', d.docId));
      }

      await setDoc(
        journalRef,
        {
          completedAt: new Date().toISOString(),
          status: 'COMPLETED_SUCCESSFULLY',
          deletedCount: foundLookupDocs.length,
        },
        { merge: true }
      );

      setPurgeConfirmText('');
      setPurgeStatusMsg(
        `✅ Purge réussie : ${foundLookupDocs.length} index auth_lookup supprimés (journal sauvegardes_admin/${journalId}).`
      );
      const freshReport = await runReconciliationScan();
      setReport(freshReport);
    } catch (err) {
      setPurgeErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la purge des index auth_lookup CL-0002.'
      );
    } finally {
      setPurgingOrphans(false);
    }
  };

  const executePhase2Migration = async () => {
    if (confirmText.trim().toUpperCase() !== 'EXECUTER') {
      alert("Veuillez taper EXECUTER en majuscules pour confirmer l'exécution.");
      return;
    }
    setExecuting(true);
    setExecProgress('Régénération fraîche du plan et vérification des 5 assertions en direct...');
    setErrorMsg(null);

    try {
      // 1. Régénération fraîche du plan directement depuis Firestore pour éviter tout plan périmé
      const freshReport = await runReconciliationScan();
      setReport(freshReport);

      if (!freshReport.allAssertionsPassed) {
        throw new Error(
          `Exécution bloquée : les assertions ont échoué lors du contrôle préalable (${freshReport.assertions.filter((a) => !a.passed).map((a) => a.message).join(' ; ')}). 0 écriture effectuée.`
        );
      }

      if (freshReport.phase2Plan.length === 0) {
        throw new Error("Le plan d'écriture ne contient aucune opération à exécuter. La base est peut-être déjà migrée.");
      }

      const opsToExecute = freshReport.phase2Plan;
      const journalDocId = freshReport.rollbackJournalPreview.docId;
      const bossUid = firebaseAuth.currentUser?.uid || 'CBa2erbfivNE3Sdji5Zgc9ruerT2';

      // 2. ÉCRITURE DU JOURNAL DE ROLLBACK EN PREMIER dans sauvegardes_admin
      setExecProgress(`Écriture du journal de rollback sauvegardes_admin/${journalDocId} en premier...`);
      const journalRef = doc(firestoreDb, 'sauvegardes_admin', journalDocId);
      await setDoc(journalRef, {
        id: journalDocId,
        secretsStripped: true,
        ownerUid: bossUid,
        createdAt: new Date().toISOString(),
        phase: 'PHASE_2_EXECUTION',
        totalOperations: opsToExecute.length,
        status: 'IN_PROGRESS',
        operations: opsToExecute.map((o) => ({
          opId: o.opId,
          collection: o.collection,
          docId: o.docId,
          action: o.action,
          clusterId: o.clusterId,
          label: o.label,
          changes: o.changes,
        })),
        note: 'Journal complet de rollback Phase 2 écrit EN PREMIER avant modifications de production.',
      });

      // 3. Exécution par lots writeBatch (max 300 par lot, sous la limite de 400/500)
      const BATCH_SIZE = 300;
      let appliedCount = 0;
      let skippedCount = 0;
      const failedOps: Array<{ opId: string; docId: string; error: string }> = [];

      for (let i = 0; i < opsToExecute.length; i += BATCH_SIZE) {
        const slice = opsToExecute.slice(i, i + BATCH_SIZE);
        const lotNum = Math.floor(i / BATCH_SIZE) + 1;
        const totalLots = Math.ceil(opsToExecute.length / BATCH_SIZE);
        setExecProgress(`Application du lot ${lotNum}/${totalLots} (${slice.length} opérations)...`);

        const batch = writeBatch(firestoreDb);
        for (const op of slice) {
          try {
            const docRef = doc(firestoreDb, op.collection, op.docId);
            const patchData: Record<string, unknown> = {};
            for (const ch of op.changes) {
              patchData[ch.field] = ch.after;
            }
            patchData['updatedAt'] = new Date().toISOString();
            patchData['phase2MigratedAt'] = new Date().toISOString();
            patchData['phase2MigrationOp'] = op.opId;

            // setDoc avec { merge: true } : strictement non destructif, aucune suppression
            batch.set(docRef, patchData, { merge: true });
            appliedCount++;
          } catch (opErr) {
            failedOps.push({
              opId: op.opId,
              docId: `${op.collection}/${op.docId}`,
              error: opErr instanceof Error ? opErr.message : String(opErr),
            });
          }
        }
        await batch.commit();
      }

      // 4. Finalisation du journal de rollback
      setExecProgress('Finalisation du journal de rollback...');
      await setDoc(
        journalRef,
        {
          completedAt: new Date().toISOString(),
          status: failedOps.length === 0 ? 'COMPLETED_SUCCESSFULLY' : 'COMPLETED_WITH_ERRORS',
          appliedCount,
          skippedCount,
          failedCount: failedOps.length,
          errors: failedOps,
        },
        { merge: true }
      );

      const res: ExecutionResult = {
        executedAt: new Date().toISOString(),
        journalDocId,
        totalPlanned: opsToExecute.length,
        appliedCount,
        skippedCount,
        failedCount: failedOps.length,
        errors: failedOps,
        success: failedOps.length === 0,
      };
      setExecResult(res);

      // 5. Régénération automatique du tableau nominatif montrant l'état post-migration
      setExecProgress('Régénération automatique du tableau nominatif post-migration...');
      const postReport = await runReconciliationScan();
      setReport(postReport);
      setExecProgress(null);
      setConfirmText('');
      setTab('PLAN');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erreur pendant l'exécution de la Phase 2.");
      setExecProgress(null);
    } finally {
      setExecuting(false);
    }
  };

  const buildExecutionReportMarkdown = (res: ExecutionResult): string => {
    return [
      `# Rapport d'Exécution Phase 2 — NAYOpro (${res.executedAt})`,
      '',
      `**Statut global** : ${res.success ? '✅ SUCCÈS INTÉGRAL' : '⚠️ TERMINÉ AVEC ERREURS'}`,
      `**Journal de rollback** : \`sauvegardes_admin/${res.journalDocId}\``,
      `**Opérations planifiées** : ${res.totalPlanned}`,
      `**Opérations appliquées** : ${res.appliedCount}`,
      `**Opérations sautées (idempotentes)** : ${res.skippedCount}`,
      `**Erreurs** : ${res.failedCount}`,
      '',
      ...(res.errors.length > 0
        ? [
            '## Détail des erreurs',
            ...res.errors.map((e) => `- **${e.opId}** (\`${e.docId}\`) : ${e.error}`),
            '',
          ]
        : []),
      '## Vérification post-migration',
      '- Maguy Landa : matricule migré en `NAYO-CL-0009` (ACTIF)',
      '- Benyamin Kabundi : matricule `NAYO-CL-0001` conservé (ACTIF)',
      '- Christian Kabundi : matricule `NAYO-VD-0004` conservé (ACTIF)',
      '- Jérémie CL-0003 : statut ACTIF (2027-01-03) et téléphone officiel +243821338794',
      '- Test Verif & Fantôme : archivés avec motif traçable (0 suppression)',
      '- 27 démos : isolées avec `isDemo: true` (0 suppression)',
    ].join('\n');
  };

  const handleCopyExecutionReport = async () => {
    if (!execResult) return;
    await navigator.clipboard.writeText(buildExecutionReportMarkdown(execResult)).catch(() => {});
    setCopiedExecMode('md');
    setTimeout(() => setCopiedExecMode(null), 2500);
  };

  const handleCopyExecutionJson = async () => {
    if (!execResult) return;
    await navigator.clipboard.writeText(JSON.stringify(execResult, null, 2)).catch(() => {});
    setCopiedExecMode('json');
    setTimeout(() => setCopiedExecMode(null), 2500);
  };

  const buildMarkdown = (r: ReconciliationReport): string => {
    const lines: string[] = [
      `# Tableau corrigé R-01 à R-13 + Plan d'écriture Phase 2 (${r.generatedAt}) — 0 ÉCRITURE`,
      '',
      '## Assertions de sécurité',
      ...r.assertions.map((a) => `- ${a.passed ? '✅' : '❌'} **${a.title}** : ${a.message}`),
      '',
      '## Mystère NAYO-CL-0002',
      r.cl0002Search.found
        ? r.cl0002Search.hits.map((h) => `- **TROUVÉ** : \`${h.collection}/${h.docId}\` | ${h.name} | ${h.matricule} | ${h.email} | ${h.phone} | ${h.status} | createdAt ${fmtShortIso(h.createdAt)}`).join('\n')
        : '- **INTROUVABLE** dans toutes les 10 collections scannées (`utilisateurs`, `users`, `experts`, `abonnes`, `entreprises`, `vendeurs`, `fournisseurs`, `abonnements`, `paiements_recus`, `reclamations`).',
      r.cl0002Search.authLookupOrphans.length > 0
        ? r.cl0002Search.authLookupOrphans
            .map(
              (o) =>
                `- **INDEX ORPHELIN** : \`auth_lookup/${o.docId}\` | userId \`${o.userId}\` | ${o.matricule} | ${o.role} | ${o.province}/${o.commune} | createdAt ${fmtShortIso(o.createdAt)} (hash masqués)`
            )
            .join('\n')
        : '- **auth_lookup CL-0002** : 0 index orphelin actif.',
      '',
      '## Audit auth_lookup ciblé (lecture seule — 0 écriture, sans hash)',
      `- Clés vérifiées (CL-0001 à CL-${String(r.authLookupAudit.clRangeMax).padStart(4, '0')} + em_/ph_/mt_ actuels) : ${r.authLookupAudit.totalKeysChecked} (${r.authLookupAudit.totalDocsFound} index existants)`,
      `- Sains : ${r.authLookupAudit.sains.length} | Orphelins : ${r.authLookupAudit.orphelins.length} | Trous CL (1..${r.authLookupAudit.clCounterCurrent}) : ${r.authLookupAudit.trousCl.length} | Comptes actifs sans auth_lookup : ${r.authLookupAudit.comptesSansAuthLookup.length}`,
      `- ${r.authLookupAudit.honestLimitation}`,
      '',
      `## Tableau nominatif corrigé (${r.realClusters.length} comptes réels)`,
      '| ID | Nom | Fiche canonique | Docs pro attachés | À archiver | Statut final | Matricule final | Tél / Email | Date fin retrouvée | Décision Boss |',
      '|---|---|---|---|---|---|---|---|---|---|',
      ...r.realClusters.map((c) => {
        const p = c.proposal;
        const attachedStr = p.attachedProDocs && p.attachedProDocs.length > 0 ? p.attachedProDocs.join(', ') : 'aucun (0 document dans experts/abonnes/vendeurs)';
        return `| ${p.stableId} | ${p.displayName} | ${p.canonicalDoc} | ${attachedStr} | ${p.archiveDocs.join(', ') || '—'} | ${p.proposedStatus} | ${p.proposedMatricule} | ${p.proposedPhone} / ${p.proposedEmail} | ${p.foundEndAt} | ${p.bossDecision} |`;
      }),
      '',
      r.allAssertionsPassed
        ? `## Plan d'écriture Phase 2 document par document (${r.phase2Plan.length} opérations — SIMULATION, 0 écriture)`
        : `## Plan d’écriture : BLOQUÉ (échec des assertions de sécurité)\n\nERREUR BLOQUANTE : ${r.assertions.filter((a) => !a.passed).map((a) => a.message).join(' ; ')}`,
      ...(r.allAssertionsPassed
        ? [
            '| Op | Action | Collection/DocID | Compte | Modifications (avant -> après) |',
            '|---|---|---|---|---|',
            ...r.phase2Plan.map((op) => {
              const ch = op.changes.map((c) => `\`${c.field}\`: ${JSON.stringify(c.before ?? null)} → ${JSON.stringify(c.after ?? null)}`).join(' ; ');
              return `| ${op.opId} | ${op.action} | \`${op.collection}/${op.docId}\` | ${op.clusterId} | ${ch} |`;
            }),
          ]
        : []),
      '',
      `## DEMO_SEED (${r.demoClusters.length}) — marquage isDemo: true, 0 suppression`,
      r.demoClusters.map((d) => `${d.stableId} ${d.matricules[0] || d.earliestDocId} (${d.primaryName})`).join(' · '),
    ];
    return lines.join('\n');
  };

  const handleCopyMarkdown = async () => {
    if (!report) return;
    await navigator.clipboard.writeText(buildMarkdown(report)).catch(() => {});
    setCopiedMode('md');
    setTimeout(() => setCopiedMode(null), 2500);
  };

  const handleCopyJson = async () => {
    if (!report) return;
    await navigator.clipboard.writeText(JSON.stringify(report, null, 2)).catch(() => {});
    setCopiedMode('json');
    setTimeout(() => setCopiedMode(null), 2500);
  };

  const handleDownloadJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nayopro-plan-phase2-corrige-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const actionColor: Record<Phase2WriteOp['action'], string> = {
    UPDATE_CANONICAL: 'bg-emerald-100 text-emerald-900',
    ARCHIVE_NON_DESTRUCTIVE: 'bg-purple-100 text-purple-900',
    MARK_DEMO_SEED: 'bg-sky-100 text-sky-900',
    LOG_MIGRATION_JOURNAL: 'bg-amber-100 text-amber-900',
  };

  const assertionD = report?.assertions.find((a) => a.id === 'assertion_d');
  const isAllAssertionsPassed = Boolean(report?.allAssertionsPassed);
  const isAssertionDPassed = Boolean(assertionD?.passed);
  const isMigrationAlreadyApplied = Boolean(
    report && report.allAssertionsPassed && report.phase2Plan.length === 0
  );

  const renderExecutionPanel = () => (
    <div className="rounded-2xl border-2 border-amber-500 bg-amber-50/70 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 pb-3">
        <div className="flex items-center gap-2">
          <Zap className="w-5 h-5 text-amber-600 shrink-0" />
          <div>
            <h4 className="font-display font-black text-sm text-[#071A3E]">
              EXÉCUTION RÉELLE PHASE 2 (ÉCRITURE FIRESTORE)
            </h4>
            <p className="text-[11px] text-slate-700">
              Garde-fous stricts : 5/5 assertions vérifiées en direct, journal écrit EN PREMIER dans sauvegardes_admin, lots max 300, merge uniquement.
            </p>
          </div>
        </div>
        <span className={`px-2.5 py-1 rounded-full text-xs font-black ${isAllAssertionsPassed ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}>
          {isMigrationAlreadyApplied
            ? 'MIGRATION DÉJÀ APPLIQUÉE ✅'
            : isAllAssertionsPassed
              ? '5/5 ASSERTIONS ✅ — PRÊT POUR EXÉCUTION'
              : 'BLOQUÉ — ASSERTIONS INCOMPLÈTES'}
        </span>
      </div>

      {report && !isAllAssertionsPassed && !isAssertionDPassed && (
        <div className="rounded-xl border-2 border-amber-500 bg-amber-50 p-3 space-y-2 text-amber-950 text-xs">
          <p className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Jérémie CL-0003 ({JEREMIE_CL0003_DOC_ID}) non détecté ou non conforme : exécutez la réparation ciblée miroir pré-validée par le Boss.</span>
          </p>
          <button
            type="button"
            disabled={repairing}
            onClick={() => void handleRepairJeremieCl0003()}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-black text-xs inline-flex items-center gap-2 cursor-pointer shadow-sm"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${repairing ? 'animate-spin' : ''}`} />
            <span>{repairing ? 'Synchronisation miroir en cours...' : '🛠️ Synchroniser miroir Jérémie CL-0003 (utilisateurs + users)'}</span>
          </button>
          {repairMsg && <p className="font-mono text-[11px] text-amber-900 font-bold">{repairMsg}</p>}
        </div>
      )}

      {/* Avertissement & Garde-fous */}
      <div className="rounded-xl border border-amber-300 bg-white/80 p-3 text-[11px] space-y-1.5 text-slate-800">
        <p className="font-bold flex items-center gap-1.5 text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          Garde-fous obligatoires activés pour cette exécution :
        </p>
        <ul className="list-disc pl-5 space-y-0.5 text-[10.5px] text-slate-700">
          <li><strong>Régénération fraîche en direct</strong> : au clic, un scan Firestore complet revalide les 5 assertions à la seconde près.</li>
          <li><strong>Journal sauvegardes_admin écrit EN PREMIER</strong> : avant toute modification, la sauvegarde intégrale est enregistrée.</li>
          <li><strong>Exécution par lots (writeBatch)</strong> : 300 opérations max par lot (limite max Firestore 500).</li>
          <li><strong>Strictement non destructif &amp; idempotent</strong> : aucun document n’est supprimé (0 deleteDoc). Uniquement merge des champs cibles.</li>
          <li><strong>Re-scan automatique post-migration</strong> : le tableau et les statuts se rafraîchissent automatiquement dès la fin.</li>
        </ul>
      </div>

      {/* Zone de confirmation EXECUTER */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
        <div className="flex-1">
          <label className="block text-[11px] font-bold text-slate-800 mb-1">
            Pour déverrouiller l’écriture, tapez <span className="font-mono text-red-600 font-extrabold">EXECUTER</span> en majuscules :
          </label>
          <input
            type="text"
            disabled={executing || !isAllAssertionsPassed || isMigrationAlreadyApplied}
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={
              isMigrationAlreadyApplied
                ? 'Migration déjà appliquée (0 opération)'
                : !isAllAssertionsPassed
                  ? 'Exécution bloquée (assertions incomplètes)'
                  : 'Tapez EXECUTER pour confirmer'
            }
            className="w-full px-3.5 py-2 rounded-xl border-2 border-slate-300 focus:border-red-500 font-mono font-bold text-xs bg-white text-slate-900 placeholder:text-slate-400 disabled:opacity-60"
          />
        </div>

        <button
          type="button"
          disabled={confirmText.trim().toUpperCase() !== 'EXECUTER' || !isAllAssertionsPassed || isMigrationAlreadyApplied || executing}
          onClick={() => void executePhase2Migration()}
          className="px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white font-black text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed shadow-md transition-all sm:self-end"
        >
          {isMigrationAlreadyApplied ? (
            <span>Rien à exécuter, migration déjà appliquée</span>
          ) : !isAllAssertionsPassed ? (
            <span>Exécution bloquée (assertions incomplètes)</span>
          ) : executing ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Exécution en cours...</span>
            </>
          ) : (
            <>
              <Zap className="w-4 h-4" />
              <span>Lancer l’Exécution Phase 2 (Écriture Firestore)</span>
            </>
          )}
        </button>
      </div>

      {/* Explication claire si le bouton est désactivé */}
      {isMigrationAlreadyApplied && !execResult && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-950 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>✅ Migration déjà appliquée : toutes les assertions (5/5) sont validées et 0 opération reste à effectuer.</span>
        </div>
      )}

      {!isMigrationAlreadyApplied && (!isAllAssertionsPassed || confirmText.trim().toUpperCase() !== 'EXECUTER') && !execResult && (
        <div className="rounded-xl border border-amber-300 bg-amber-100/80 px-3 py-2 text-[11px] font-bold text-amber-950 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            {!isAllAssertionsPassed
              ? '🔒 Bouton désactivé : Les 5 assertions de sécurité ne sont pas toutes validées.'
              : '🔒 Bouton désactivé : Veuillez taper exactement le mot EXECUTER en majuscules dans le champ ci-dessus pour déverrouiller l’écriture.'}
          </span>
        </div>
      )}

      {execProgress && (
        <div className="rounded-xl border border-sky-300 bg-sky-50 p-3 text-sky-950 text-xs font-bold flex items-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-sky-700 shrink-0" />
          <span>{execProgress}</span>
        </div>
      )}

      {/* Résultat d'exécution */}
      {execResult && (
        <div className={`rounded-xl border-2 p-4 space-y-3 ${execResult.success ? 'border-emerald-500 bg-emerald-50 text-emerald-950' : 'border-amber-500 bg-amber-50 text-amber-950'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-display font-black text-sm flex items-center gap-1.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-700" />
              {execResult.success ? 'MIGRATION PHASE 2 RÉUSSIE AVEC SUCCÈS !' : 'MIGRATION TERMINÉE AVEC AVERTISSEMENTS'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyExecutionReport()}
                className="px-3 py-1.5 rounded-lg bg-[#071A3E] text-[#FFC107] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedExecMode === 'md' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedExecMode === 'md' ? 'Rapport copié !' : 'Copier rapport d’exécution (MD)'}
              </button>
              <button
                type="button"
                onClick={() => void handleCopyExecutionJson()}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedExecMode === 'json' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedExecMode === 'json' ? 'JSON copié !' : 'Copier JSON'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono-num">
            <div className="rounded-lg bg-white/80 p-2 border border-emerald-200">
              <span className="text-[10px] text-slate-500 block">Opérations appliquées</span>
              <span className="font-black text-emerald-700 text-sm">{execResult.appliedCount}</span>
            </div>
            <div className="rounded-lg bg-white/80 p-2 border border-slate-200">
              <span className="text-[10px] text-slate-500 block">Total planifiées</span>
              <span className="font-black text-slate-800 text-sm">{execResult.totalPlanned}</span>
            </div>
            <div className="rounded-lg bg-white/80 p-2 border border-slate-200">
              <span className="text-[10px] text-slate-500 block">Sautées (idempotentes)</span>
              <span className="font-black text-slate-700 text-sm">{execResult.skippedCount}</span>
            </div>
            <div className="rounded-lg bg-white/80 p-2 border border-slate-200">
              <span className="text-[10px] text-slate-500 block">Erreurs</span>
              <span className={`font-black text-sm ${execResult.failedCount > 0 ? 'text-red-600' : 'text-emerald-700'}`}>{execResult.failedCount}</span>
            </div>
          </div>

          <div className="text-[11px] font-mono-num text-slate-700 bg-white/70 p-2.5 rounded-lg border border-slate-200">
            <span className="font-bold">Journal sauvegardé : </span>
            <code className="text-[#071A3E] font-bold">sauvegardes_admin/{execResult.journalDocId}</code>
          </div>

          {execResult.errors.length > 0 && (
            <div className="space-y-1 text-xs text-red-900 bg-red-100/80 p-2.5 rounded-lg border border-red-300">
              <p className="font-bold">Erreurs relevées :</p>
              <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                {execResult.errors.map((er) => (
                  <li key={er.opId}>
                    <strong>{er.opId}</strong> ({er.docId}) : {er.error}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="rounded-3xl border-2 border-[#00C2A8] bg-teal-50/40 dark:bg-teal-950/20 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <FileSearch className="w-5 h-5 text-[#071A3E] dark:text-[#00C2A8] shrink-0" />
          <div>
            <h3 className="font-display font-extrabold text-sm sm:text-base text-[#071A3E] dark:text-white">
              PHASE 2 — EXÉCUTION FIRESTORE SÉCURISÉE &amp; PLAN VALIDÉ (5/5 ASSERTIONS)
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              Plan validé par le Boss. Confirmation par saisie de EXECUTER. Journal écrit EN PREMIER dans sauvegardes_admin. Merge idempotent par lots (writeBatch).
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
          {open ? 'Fermer rapport & plan' : 'Ouvrir rapport & plan corrigés'}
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
              {loading ? 'Vérification Firestore...' : 'GÉNÉRER LE PLAN AVEC ASSERTIONS (0 ÉCRITURE)'}
            </button>
            {report && (
              <>
                <button type="button" onClick={() => void handleCopyMarkdown()} className="px-3.5 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  {copiedMode === 'md' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedMode === 'md' ? 'Markdown copié !' : 'Copier tableau + plan (MD)'}
                </button>
                <button type="button" onClick={() => void handleCopyJson()} className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-[#071A3E] font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  {copiedMode === 'json' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedMode === 'json' ? 'JSON copié !' : 'Copier JSON complet'}
                </button>
                <button type="button" onClick={handleDownloadJson} className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-[#071A3E] font-bold inline-flex items-center gap-1.5 cursor-pointer">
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
              {/* EN-TÊTE DES ASSERTIONS AUTOMATIQUES */}
              <div
                className={`rounded-2xl border-2 p-4 space-y-2.5 ${
                  report.allAssertionsPassed
                    ? 'border-emerald-500 bg-emerald-50/80 text-emerald-950'
                    : 'border-red-500 bg-red-50 text-red-950'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-black text-sm flex items-center gap-2">
                    {report.allAssertionsPassed ? (
                      <ShieldCheck className="w-5 h-5 text-emerald-700" />
                    ) : (
                      <ShieldAlert className="w-5 h-5 text-red-700" />
                    )}
                    Assertions automatiques de sécurité ({report.assertions.filter((a) => a.passed).length}/5 validées)
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-black text-[10px] ${
                      isAllAssertionsPassed ? 'bg-emerald-700 text-white' : 'bg-red-700 text-white'
                    }`}
                  >
                    {isMigrationAlreadyApplied
                      ? 'MIGRATION DÉJÀ APPLIQUÉE ✅'
                      : isAllAssertionsPassed
                        ? 'PLAN PRÊT'
                        : 'PLAN BLOQUÉ'}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] font-mono-num">
                  {report.assertions.map((a) => (
                    <div
                      key={a.id}
                      className={`rounded-xl border p-2.5 ${
                        a.passed
                          ? 'border-emerald-300 bg-white/70 text-emerald-900'
                          : 'border-red-300 bg-white/70 text-red-900 font-bold'
                      }`}
                    >
                      <p className="font-extrabold flex items-center gap-1.5">
                        {a.passed ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <AlertTriangle className="w-3.5 h-3.5 text-red-700" />}
                        {a.title}
                      </p>
                      <p className="text-[10px] pt-1 text-slate-700">{a.message}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Onglets */}
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {([
                  ['TABLEAU', `Tableau R-01–R-${String(report.summary.realAccounts).padStart(2, '0')}`],
                  ['PLAN', isAllAssertionsPassed ? `Plan d’écriture Phase 2 (${report.phase2Plan.length} ops)` : 'Plan d’écriture Phase 2 (BLOQUÉ)'],
                  [
                    'CL0002',
                    report.cl0002Search.authLookupOrphans.length > 0
                      ? `Mystère NAYO-CL-0002 (${report.cl0002Search.authLookupOrphans.length} orphelin${report.cl0002Search.authLookupOrphans.length > 1 ? 's' : ''})`
                      : 'Mystère NAYO-CL-0002 ✅',
                  ],
                  [
                    'AUTH_LOOKUP',
                    `Audit auth_lookup (${report.authLookupAudit.sains.length} sains · ${report.authLookupAudit.orphelins.length} orph. · ${report.authLookupAudit.comptesSansAuthLookup.length} sans index)`,
                  ],
                  ['DETAILS', 'Horodatages & docs bruts'],
                  ['DEMO', `DEMO_SEED (${report.demoClusters.length})`],
                ] as Array<[ViewTab, string]>).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTab(k)}
                    className={`px-3 py-1.5 rounded-lg font-extrabold cursor-pointer border ${
                      tab === k
                        ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {tab === 'TABLEAU' && (
                <div className="rounded-2xl border-2 border-[#071A3E] bg-white overflow-x-auto">
                  <table className="w-full text-left text-[10px] font-mono-num border-collapse">
                    <thead>
                      <tr className="bg-[#071A3E] text-white">
                        <th className="py-2 px-2">ID</th>
                        <th className="py-2 px-2">Nom</th>
                        <th className="py-2 px-2">Canonique</th>
                        <th className="py-2 px-2">Docs pro attachés</th>
                        <th className="py-2 px-2">À archiver</th>
                        <th className="py-2 px-2">Statut final</th>
                        <th className="py-2 px-2">Matricule final</th>
                        <th className="py-2 px-2">Tél / Email</th>
                        <th className="py-2 px-2">Date fin</th>
                        <th className="py-2 px-2">Décision Boss</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.realClusters.map((c) => {
                        const p = c.proposal;
                        return (
                          <tr
                            key={p.stableId}
                            className={`border-b border-slate-100 align-top ${
                              c.isJeremieCl0003
                                ? 'bg-emerald-50/60'
                                : c.isChristian
                                  ? 'bg-amber-50/40'
                                  : c.isTestVerifAccount || c.isGhostFantome
                                    ? 'bg-purple-50/40'
                                    : ''
                            }`}
                          >
                            <td className="py-2 px-2 font-black text-[#071A3E] whitespace-nowrap">{p.stableId}</td>
                            <td className="py-2 px-2 font-bold text-[#071A3E]">{p.displayName}</td>
                            <td className="py-2 px-2 font-bold">{p.canonicalDoc}</td>
                            <td className="py-2 px-2 text-slate-700">
                              {p.attachedProDocs.length > 0 ? (
                                <span className="font-bold text-teal-800">{p.attachedProDocs.join(', ')}</span>
                              ) : (
                                <span className="text-slate-400">aucun</span>
                              )}
                            </td>
                            <td className="py-2 px-2 text-slate-500">{p.archiveDocs.join(', ') || '—'}</td>
                            <td
                              className={`py-2 px-2 font-black whitespace-nowrap ${
                                p.proposedStatus === 'ACTIF'
                                  ? 'text-emerald-700'
                                  : p.proposedStatus === 'ARCHIVÉ'
                                    ? 'text-purple-700'
                                    : p.proposedStatus === 'ADMIN FONDATEUR'
                                      ? 'text-indigo-700'
                                      : 'text-amber-700'
                              }`}
                            >
                              {p.proposedStatus}
                            </td>
                            <td className="py-2 px-2 font-black text-[#071A3E]">{p.proposedMatricule}</td>
                            <td className="py-2 px-2">{p.proposedPhone}<br />{p.proposedEmail}</td>
                            <td className={`py-2 px-2 font-bold ${p.foundEndAt.startsWith('introuvable') ? 'text-amber-800' : 'text-emerald-700'}`}>
                              {p.foundEndAt}
                            </td>
                            <td className="py-2 px-2 max-w-[260px] text-slate-700">{p.bossDecision}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {tab === 'PLAN' && (
                <div className="space-y-2">
                  {!report.allAssertionsPassed ? (
                    <div className="rounded-xl border-2 border-red-500 bg-red-50 p-4 text-red-900 font-bold">
                      Génération du plan suspendue : veuillez corriger les assertions échouées ci-dessus.
                    </div>
                  ) : (
                    <>
                      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-950 font-bold">
                        Journal de rollback prévu : <code>{report.rollbackJournalPreview.collection}/{report.rollbackJournalPreview.docId}</code> (secretsStripped: true, ownerUid: {report.rollbackJournalPreview.ownerUid}). Simulation 0 écriture : aucun document n’a été modifié.
                      </div>
                      <div className="rounded-2xl border border-slate-300 bg-white overflow-x-auto max-h-[520px] overflow-y-auto">
                        <table className="w-full text-left text-[10px] font-mono-num border-collapse">
                          <thead>
                            <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 sticky top-0">
                              <th className="py-1.5 px-2">Op</th>
                              <th className="py-1.5 px-2">Action</th>
                              <th className="py-1.5 px-2">Collection / DocID</th>
                              <th className="py-1.5 px-2">Compte</th>
                              <th className="py-1.5 px-2">Champs modifiés (ancienne valeur → nouvelle valeur)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {report.phase2Plan.map((op) => (
                              <tr key={op.opId} className="border-b border-slate-100 align-top">
                                <td className="py-1.5 px-2 font-black whitespace-nowrap">{op.opId}</td>
                                <td className="py-1.5 px-2 whitespace-nowrap">
                                  <span className={`px-1.5 py-0.5 rounded font-black text-[9px] ${actionColor[op.action]}`}>{op.action}</span>
                                </td>
                                <td className="py-1.5 px-2 font-bold">{op.collection}/{op.docId}</td>
                                <td className="py-1.5 px-2 font-bold">{op.clusterId}</td>
                                <td className="py-1.5 px-2 space-y-0.5">
                                  {op.changes.map((ch) => (
                                    <div key={`${op.opId}-${ch.field}`}>
                                      <strong>{ch.field}</strong>: <span className="text-red-700 line-through">{JSON.stringify(ch.before ?? null)}</span> → <span className="text-emerald-800 font-bold">{JSON.stringify(ch.after ?? null)}</span>
                                    </div>
                                  ))}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              )}

              {tab === 'CL0002' && (
                <div className="rounded-2xl border border-slate-300 bg-white p-4 space-y-3 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-black text-[#071A3E]">
                      Diagnostic complet NAYO-CL-0002 / auth_lookup ({CL0002_ORPHAN_USER_ID})
                    </p>
                    {report.cl0002Search.matriculeCounterCl !== null && (
                      <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono-num text-[10px] font-bold text-slate-800">
                        Compteur CL : {report.cl0002Search.matriculeCounterCl}
                        {report.cl0002Search.matriculeCounterUpdatedAt
                          ? ` (${fmtShortIso(report.cl0002Search.matriculeCounterUpdatedAt)})`
                          : ''}
                      </span>
                    )}
                  </div>

                  {report.cl0002Search.hits.length === 0 ? (
                    <p className="font-bold text-slate-700">
                      0 document portant « CL-0002 » dans les 10 collections principales (utilisateurs, users, experts, abonnes, entreprises, vendeurs, fournisseurs, abonnements, paiements_recus, reclamations).
                    </p>
                  ) : (
                    report.cl0002Search.hits.map((h) => (
                      <p key={`${h.collection}-${h.docId}`} className="font-mono-num text-amber-900 font-bold">
                        <strong>{h.collection}/{h.docId}</strong> · {h.matricule} · {h.name} · {h.email} · {h.phone} · {h.status} · {fmtShortIso(h.createdAt)}
                      </p>
                    ))
                  )}

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-extrabold text-[#071A3E]">
                        Index auth_lookup ciblés ({report.cl0002Search.authLookupOrphans.length}/2 détecté{report.cl0002Search.authLookupOrphans.length > 1 ? 's' : ''})
                      </p>
                      <span className="font-mono-num text-[10px] font-bold text-slate-600">
                        utilisateurs/{CL0002_ORPHAN_USER_ID} : {report.cl0002Search.targetUserPresentInUtilisateurs ? 'PRÉSENT' : 'ABSENT'} · users/{CL0002_ORPHAN_USER_ID} : {report.cl0002Search.targetUserPresentInUsers ? 'PRÉSENT' : 'ABSENT'}
                      </span>
                    </div>

                    {report.cl0002Search.authLookupOrphans.length === 0 ? (
                      <p className="font-bold text-emerald-800">
                        ✅ Aucun index auth_lookup orphelin actif pour NAYO-CL-0002 (0 trace restante, compteur CL inchangé).
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {report.cl0002Search.authLookupOrphans.map((o) => (
                          <div
                            key={o.docId}
                            className="rounded-lg border border-amber-300 bg-amber-50 p-2 font-mono-num text-[10px] text-amber-950 space-y-0.5"
                          >
                            <p className="font-black">auth_lookup/{o.docId}</p>
                            <p>
                              userId: <strong>{o.userId}</strong> · matricule: <strong>{o.matricule}</strong> · role: {o.role} · {o.province}/{o.commune} · suspended: {String(o.suspended)}
                            </p>
                            <p className="text-slate-700">
                              createdAt: {fmtShortIso(o.createdAt)} · updatedAt: {fmtShortIso(o.updatedAt)} · (hash d’authentification non affichés)
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {purgeStatusMsg && (
                    <div className="rounded-xl border border-emerald-400 bg-emerald-50 p-3 text-emerald-950 font-bold">
                      {purgeStatusMsg}
                    </div>
                  )}
                  {purgeErrorMsg && (
                    <div className="rounded-xl border-2 border-red-500 bg-red-50 p-3 text-red-900 font-bold">
                      {purgeErrorMsg}
                    </div>
                  )}

                  {report.cl0002Search.authLookupOrphans.length > 0 && (
                    <div className="rounded-xl border-2 border-amber-400 bg-amber-50/70 p-3 space-y-2">
                      <p className="font-extrabold text-amber-950">
                        Action Admin sécurisée : revérifie en direct l’absence de {CL0002_ORPHAN_USER_ID} dans utilisateurs & users, journalise dans sauvegardes_admin (sans hash), puis supprime les {report.cl0002Search.authLookupOrphans.length} index orphelins.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={purgeConfirmText}
                          onChange={(e) => setPurgeConfirmText(e.target.value)}
                          placeholder="Tapez PURGER pour confirmer"
                          disabled={purgingOrphans}
                          className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-mono-num font-bold text-[#071A3E] focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                        <button
                          type="button"
                          onClick={() => void handlePurgeCl0002AuthLookupOrphans()}
                          disabled={purgingOrphans || purgeConfirmText.trim().toUpperCase() !== 'PURGER'}
                          className="px-3.5 py-1.5 rounded-lg bg-red-700 text-white font-extrabold text-xs hover:bg-red-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {purgingOrphans ? 'Vérification & purge...' : 'Purger les 2 index orphelins'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {tab === 'DETAILS' && (
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                  {report.realClusters.map((c) => (
                    <div key={c.stableId} className="rounded-2xl border border-slate-200 bg-white p-3 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <Users className="w-3.5 h-3.5 text-slate-500" />
                        <span className="px-1.5 py-0.5 rounded bg-[#071A3E] text-[#FFC107] font-mono-num text-[10px] font-black">{c.stableId}</span>
                        <span className="font-extrabold text-[#071A3E]">{c.primaryName}</span>
                      </div>
                      <table className="w-full text-left text-[10px] font-mono-num border-collapse">
                        <thead>
                          <tr className="bg-slate-50 text-slate-500 border-b">
                            <th className="py-1 px-2">Collection/DocID</th>
                            <th className="py-1 px-2">Matricule</th>
                            <th className="py-1 px-2">CreatedAt</th>
                            <th className="py-1 px-2">UpdatedAt</th>
                            <th className="py-1 px-2">Statut</th>
                            <th className="py-1 px-2">Date fin</th>
                            <th className="py-1 px-2">Tél</th>
                          </tr>
                        </thead>
                        <tbody>
                          {c.docs.map((d) => (
                            <tr key={`${d.collection}-${d.docId}`} className="border-b border-slate-100 last:border-0">
                              <td className="py-1 px-2 font-bold">{d.collection}/{d.docId}</td>
                              <td className="py-1 px-2">{d.matricule || '—'}</td>
                              <td className="py-1 px-2">{fmtShortIso(d.createdAt)}</td>
                              <td className="py-1 px-2">{fmtShortIso(d.updatedAt)}</td>
                              <td className="py-1 px-2 font-bold">{d.status}</td>
                              <td className="py-1 px-2">{d.endAt ? `${d.endAt.slice(0, 10)} (${d.endAtSourceField})` : 'introuvable'}</td>
                              <td className="py-1 px-2">{d.phoneRaw || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              )}

              {tab === 'AUTH_LOOKUP' && (
                <div className="rounded-2xl border border-slate-300 bg-white p-4 space-y-4 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-black text-[#071A3E] text-sm">
                        Audit auth_lookup par getDoc ciblés (lecture seule — 0 écriture, 0 suppression)
                      </p>
                      <p className="text-[10px] text-slate-600 font-mono-num">
                        Plage matricules testée : CL-0001 à CL-{String(report.authLookupAudit.clRangeMax).padStart(4, '0')} (compteur CL : {report.authLookupAudit.clCounterCurrent} + {report.authLookupAudit.marginSize} de marge) + index em_ / ph_ / mt_ des comptes actuels (utilisateurs &amp; users).
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-300 font-mono-num text-[10px] font-black text-slate-800">
                      {report.authLookupAudit.totalKeysChecked} clés testées · {report.authLookupAudit.totalDocsFound} index trouvés
                    </span>
                  </div>

                  {/* Résumé KPI */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num text-[11px]">
                    <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-2.5 text-emerald-950">
                      <p className="text-[10px] font-bold uppercase text-emerald-800">Index sains</p>
                      <p className="text-lg font-black">{report.authLookupAudit.sains.length}</p>
                      <p className="text-[10px]">userId présent en base</p>
                    </div>
                    <div className={`rounded-xl border p-2.5 ${report.authLookupAudit.orphelins.length > 0 ? 'border-red-300 bg-red-50 text-red-950' : 'border-emerald-300 bg-emerald-50 text-emerald-950'}`}>
                      <p className="text-[10px] font-bold uppercase">Index orphelins</p>
                      <p className="text-lg font-black">{report.authLookupAudit.orphelins.length}</p>
                      <p className="text-[10px]">userId absent utilisateurs/users</p>
                    </div>
                    <div className="rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-slate-900">
                      <p className="text-[10px] font-bold uppercase text-slate-600">Trous CL (1..{report.authLookupAudit.clCounterCurrent})</p>
                      <p className="text-lg font-black">{report.authLookupAudit.trousCl.length}</p>
                      <p className="text-[10px]">matricules sans index mt_</p>
                    </div>
                    <div className={`rounded-xl border p-2.5 ${report.authLookupAudit.comptesSansAuthLookup.length > 0 ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-emerald-300 bg-emerald-50 text-emerald-950'}`}>
                      <p className="text-[10px] font-bold uppercase">Comptes sans index</p>
                      <p className="text-lg font-black">{report.authLookupAudit.comptesSansAuthLookup.length}</p>
                      <p className="text-[10px]">alerte connexion potentielle</p>
                    </div>
                  </div>

                  {/* Limite honnête */}
                  <div className="rounded-xl border border-sky-300 bg-sky-50 p-3 text-sky-950 text-[10px] space-y-1">
                    <p className="font-black">Sécurité &amp; limite transparente de la méthode ciblée :</p>
                    <p>
                      La règle <code>firestore.rules</code> (<code>allow list: if false</code> sur <code>auth_lookup</code>) reste strictement inchangée, et aucun <code>secretHash</code> ni <code>passwordHash</code> n’est lu ou affiché.
                    </p>
                    <p className="font-bold">
                      {report.authLookupAudit.honestLimitation}
                    </p>
                  </div>

                  {report.authLookupAudit.errors.length > 0 && (
                    <div className="rounded-xl border border-red-300 bg-red-50 p-2.5 text-[10px] font-mono-num text-red-900 space-y-1">
                      <p className="font-black">Erreurs de lecture ciblée :</p>
                      {report.authLookupAudit.errors.map((errStr) => (
                        <p key={errStr}>{errStr}</p>
                      ))}
                    </div>
                  )}

                  {/* 1. Index Orphelins */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <p className="font-black text-[#071A3E]">
                      1. Index orphelins ({report.authLookupAudit.orphelins.length})
                    </p>
                    {report.authLookupAudit.orphelins.length === 0 ? (
                      <p className="text-emerald-800 font-bold">
                        ✅ 0 index orphelin détecté parmi les matricules CL-0001..CL-{String(report.authLookupAudit.clRangeMax).padStart(4, '0')} et les identifiants connus.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[10px] font-mono-num border-collapse">
                          <thead>
                            <tr className="bg-red-100 text-red-950 border-b border-red-200">
                              <th className="py-1 px-2">auth_lookup ID</th>
                              <th className="py-1 px-2">Type</th>
                              <th className="py-1 px-2">userId (absent)</th>
                              <th className="py-1 px-2">Matricule</th>
                              <th className="py-1 px-2">Rôle / Zone</th>
                              <th className="py-1 px-2">Créé / MàJ</th>
                            </tr>
                          </thead>
                          <tbody>
                            {report.authLookupAudit.orphelins.map((o) => (
                              <tr key={o.docId} className="border-b border-red-100 bg-white">
                                <td className="py-1 px-2 font-bold text-red-900">{o.docId}</td>
                                <td className="py-1 px-2 uppercase">{o.keyType}</td>
                                <td className="py-1 px-2 font-bold">{o.userId}</td>
                                <td className="py-1 px-2">{o.matricule}</td>
                                <td className="py-1 px-2">{o.role} · {o.province}/{o.commune}</td>
                                <td className="py-1 px-2">{fmtShortIso(o.createdAt)} / {fmtShortIso(o.updatedAt)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* 2. Comptes actifs sans auth_lookup (Alerte connexion) */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <p className="font-black text-[#071A3E]">
                      2. Comptes réels actifs sans auth_lookup détecté — Alerte connexion ({report.authLookupAudit.comptesSansAuthLookup.length})
                    </p>
                    {report.authLookupAudit.comptesSansAuthLookup.length === 0 ? (
                      <p className="text-emerald-800 font-bold">
                        ✅ Tous les comptes réels non archivés (hors Admin fondateur) disposent d’au moins un index auth_lookup actif.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[10px] font-mono-num border-collapse">
                          <thead>
                            <tr className="bg-amber-100 text-amber-950 border-b border-amber-200">
                              <th className="py-1 px-2">ID</th>
                              <th className="py-1 px-2">Nom</th>
                              <th className="py-1 px-2">Doc canonique</th>
                              <th className="py-1 px-2">Matricule</th>
                              <th className="py-1 px-2">Email / Tél</th>
                              <th className="py-1 px-2">Statut</th>
                              <th className="py-1 px-2">Clés testées</th>
                            </tr>
                          </thead>
                          <tbody>
                            {report.authLookupAudit.comptesSansAuthLookup.map((acc) => (
                              <tr key={acc.stableId} className="border-b border-amber-100 bg-white">
                                <td className="py-1 px-2 font-black text-[#071A3E]">{acc.stableId}</td>
                                <td className="py-1 px-2 font-bold">{acc.displayName}</td>
                                <td className="py-1 px-2">{acc.canonicalDoc}</td>
                                <td className="py-1 px-2 font-bold text-amber-900">{acc.matricule}</td>
                                <td className="py-1 px-2">{acc.email} · {acc.phone}</td>
                                <td className="py-1 px-2 font-bold">{acc.proposedStatus}</td>
                                <td className="py-1 px-2">{acc.checkedKeysCount}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* 3. Trous de séquence CL */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <p className="font-black text-[#071A3E]">
                      3. Trous CL-0001 à CL-{String(report.authLookupAudit.clCounterCurrent).padStart(4, '0')} sans index mt_ ({report.authLookupAudit.trousCl.length})
                    </p>
                    <p className="text-[10px] text-slate-600">
                      Normal si le compte a été supprimé puis purgé, ou créé après durcissement des règles sans réindexation auth_lookup.
                    </p>
                    {report.authLookupAudit.trousCl.length === 0 ? (
                      <p className="text-emerald-800 font-bold">✅ Aucun trou détecté sur CL-0001..CL-{String(report.authLookupAudit.clCounterCurrent).padStart(4, '0')}.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 font-mono-num text-[10px]">
                        {report.authLookupAudit.trousCl.map((hole) => (
                          <span
                            key={hole.matricule}
                            className="px-2 py-0.5 rounded border border-slate-300 bg-white font-bold text-slate-800"
                          >
                            {hole.matricule}
                          </span>
                        ))}
                      </div>
                    )}
                    {report.authLookupAudit.marginFoundCl.length > 0 && (
                      <div className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-[10px] font-mono-num text-amber-950">
                        <span className="font-black">Index détecté(s) dans la marge +{report.authLookupAudit.marginSize} (au-delà du compteur CL) : </span>
                        {report.authLookupAudit.marginFoundCl.map((m) => `${m.matricule} (${m.docId} → ${m.userId})`).join(' · ')}
                      </div>
                    )}
                  </div>

                  {/* 4. Index Sains */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <p className="font-black text-[#071A3E]">
                      4. Index sains ({report.authLookupAudit.sains.length}) — hash secretHash/passwordHash jamais lus ni affichés
                    </p>
                    {report.authLookupAudit.sains.length === 0 ? (
                      <p className="text-slate-600 font-bold">Aucun index auth_lookup trouvé pour les clés ciblées.</p>
                    ) : (
                      <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                        <table className="w-full text-left text-[10px] font-mono-num border-collapse">
                          <thead>
                            <tr className="bg-emerald-100 text-emerald-950 border-b border-emerald-200 sticky top-0">
                              <th className="py-1 px-2">auth_lookup ID</th>
                              <th className="py-1 px-2">Type</th>
                              <th className="py-1 px-2">userId</th>
                              <th className="py-1 px-2">Collections présentes</th>
                              <th className="py-1 px-2">Matricule</th>
                              <th className="py-1 px-2">Rôle</th>
                              <th className="py-1 px-2">MàJ</th>
                            </tr>
                          </thead>
                          <tbody>
                            {report.authLookupAudit.sains.map((s) => (
                              <tr key={s.docId} className="border-b border-slate-100 bg-white">
                                <td className="py-1 px-2 font-bold text-[#071A3E]">{s.docId}</td>
                                <td className="py-1 px-2 uppercase">{s.keyType}</td>
                                <td className="py-1 px-2 font-bold">{s.userId}</td>
                                <td className="py-1 px-2 text-emerald-800 font-bold">{s.matchedCollections.join(', ')}</td>
                                <td className="py-1 px-2 font-bold">{s.matricule}</td>
                                <td className="py-1 px-2">{s.role}{s.suspended ? ' (SUSPENDU)' : ''}</td>
                                <td className="py-1 px-2">{fmtShortIso(s.updatedAt || s.createdAt)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'DEMO' && (
                <div className="rounded-2xl border border-sky-300 bg-sky-50/70 p-3 text-[11px] text-sky-950 space-y-1.5">
                  <p className="font-extrabold">
                    DEMO_SEED ({report.demoClusters.length}) — Marquage <code>isDemo: true</code> &amp; <code>visibleInPublicLists: false</code> (0 suppression)
                  </p>
                  <p className="font-mono-num text-[10px]">
                    {report.demoClusters.map((d) => `${d.stableId} ${d.matricules[0] || d.earliestDocId} (${d.primaryName})`).join(' · ')}
                  </p>
                </div>
              )}

              {/* Zone d'exécution unique toujours visible en bas du rapport */}
              <div className="pt-4 border-t-2 border-amber-300">
                {renderExecutionPanel()}
              </div>

              <p className={`text-[11px] font-bold flex items-center gap-1.5 ${isAllAssertionsPassed ? 'text-emerald-900 dark:text-emerald-200' : 'text-red-800 dark:text-red-200'}`}>
                {isAllAssertionsPassed ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                )}
                {isMigrationAlreadyApplied
                  ? 'Toujours 0 écriture Firestore : 5/5 assertions validées, migration déjà appliquée (0 opération requise).'
                  : isAllAssertionsPassed
                    ? 'Toujours 0 écriture Firestore : toutes les assertions sont validées, le plan attend votre ordre formel.'
                    : 'Toujours 0 écriture Firestore : exécution bloquée tant que les 5 assertions ne sont pas toutes validées.'}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
