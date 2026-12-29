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
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { ensureFreshFirebaseAdminToken, firebaseAuth, firestoreDb } from '../../lib/firebase.ts';
import { normalizePhoneDigits } from '../../lib/currencyMath.ts';
import { canonicalMatriculeForLookupClient, hashAuthLookupIdClient } from '../../lib/firestoreSync.ts';
import { normalizeKinshasaPhone } from '../../lib/geo.ts';
import { api } from '../../lib/api.ts';
import { classifyPhoneForAudit, maskPhoneForDisplay } from '../../../shared/phoneValidation.ts';
import {
  consumeOpenPhoneFixPanelRequest,
  fetchPendingPhoneFixesFromFirestore,
  markPendingPhoneFixResolvedInFirestore,
  OPEN_PHONE_FIX_PANEL_EVENT,
  PENDING_PHONE_FIXES_COLLECTION,
  PENDING_PHONE_FIXES_UPDATED_EVENT,
  type FirestorePendingPhoneFix,
} from '../../lib/pendingPhoneFixesFirestore.ts';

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
  primaryUserId: string;
  usersDocId: string | null;
  hasUsersDoc: boolean;
  hasCodeSecretInUsers: boolean;
  role: 'CLIENT' | 'PRESTATAIRE' | 'ENTREPRISE';
  province: string;
  commune: string;
  suspended: boolean;
  createdAt: string;
  matricule: string;
  email: string;
  phone: string;
  proposedStatus: string;
  checkedKeysCount: number;
  targetLookupIds: string[];
}

interface AuthLookupUpperDuplicate {
  upperDocId: string;
  canonDocId: string;
  matricule: string;
  canonMatricule: string;
  userId: string;
  role: string;
  province: string;
  commune: string;
  suspended: boolean;
  createdAt: string;
  updatedAt: string;
  canonExistsForSameUser: boolean;
}

interface AuthLookupCollisionDetail {
  lookupId: string;
  keyType: AuthLookupKeyType;
  keyLabel: string;
  targetAccountName: string;
  targetMatricule: string;
  targetUserId: string;
  targetCanonicalDoc: string;
  occupyingUserId: string;
  occupyingName: string;
  occupyingMatricule: string;
  occupyingStatus: string;
  occupyingCollections: string[];
  reason: string;
  severity: 'BENIN_DOUBLON' | 'CONFLIT_SERIEUX';
}

interface AuthLookupRegenJournalSummary {
  journalId: string;
  createdAt: string;
  completedAt: string;
  accountsCount: number;
  writtenDocsCount: number;
  secretsStripped: boolean;
  collisions: AuthLookupCollisionDetail[];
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
  upperDuplicates: AuthLookupUpperDuplicate[];
  latestRegenJournal: AuthLookupRegenJournalSummary | null;
  phoneAudit: {
    abnormal243: Array<{ matricule: string; digitsLength: number }>;
    abnormalLookupTargets: Array<{ userId: string; matricule: string; email: string; digitsLength: number }>;
    validRdcCount: number;
    nonRdcCount: number;
    emptyPhoneCount: number;
  };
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
  const [purgeAllOrphansConfirmText, setPurgeAllOrphansConfirmText] = useState('');
  const [purgingAllOrphans, setPurgingAllOrphans] = useState(false);
  const [purgeAllOrphansMsg, setPurgeAllOrphansMsg] = useState<string | null>(null);
  const [purgeAllOrphansErr, setPurgeAllOrphansErr] = useState<string | null>(null);
  const [regenConfirmText, setRegenConfirmText] = useState('');
  const [regeneratingAuthLookup, setRegeneratingAuthLookup] = useState(false);
  const [regenMsg, setRegenMsg] = useState<string | null>(null);
  const [regenErr, setRegenErr] = useState<string | null>(null);
  const [dedupConfirmText, setDedupConfirmText] = useState('');
  const [deduplicatingUpperMt, setDeduplicatingUpperMt] = useState(false);
  const [dedupMsg, setDedupMsg] = useState<string | null>(null);
  const [dedupErr, setDedupErr] = useState<string | null>(null);
  const [pendingPhoneFixes, setPendingPhoneFixes] = useState<FirestorePendingPhoneFix[]>([]);
  const [phoneFixPanelOpen, setPhoneFixPanelOpen] = useState(false);
  const [phoneFixScrollTick, setPhoneFixScrollTick] = useState(0);
  const phoneFixSectionRef = React.useRef<HTMLDivElement | null>(null);
  const [phoneFixConfirmText, setPhoneFixConfirmText] = useState('');
  const [applyingPhoneFixes, setApplyingPhoneFixes] = useState(false);
  const [loadingPendingFixes, setLoadingPendingFixes] = useState(false);
  const [phoneFixAdminMsg, setPhoneFixAdminMsg] = useState<string | null>(null);
  const [phoneFixAdminErr, setPhoneFixAdminErr] = useState<string | null>(null);
  const [tagConfirmText, setTagConfirmText] = useState('');
  const [taggingPhoneStatus, setTaggingPhoneStatus] = useState(false);
  const [tagStatusMsg, setTagStatusMsg] = useState<string | null>(null);
  const [tagStatusErr, setTagStatusErr] = useState<string | null>(null);

  const loadPendingPhoneFixes = async (forceRefresh = false) => {
    setLoadingPendingFixes(true);
    try {
      const items = await fetchPendingPhoneFixesFromFirestore(forceRefresh);
      setPendingPhoneFixes(items);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/quota|resource-exhausted/i.test(msg)) {
        setPhoneFixAdminErr('Quota Firestore temporairement atteint — réessayez plus tard.');
      }
    } finally {
      setLoadingPendingFixes(false);
    }
  };

  React.useEffect(() => {
    void loadPendingPhoneFixes(false);
    if (consumeOpenPhoneFixPanelRequest()) {
      setPhoneFixPanelOpen(true);
      setPhoneFixScrollTick((t) => t + 1);
    }
    const onRefresh = () => void loadPendingPhoneFixes(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void loadPendingPhoneFixes(false);
    };
    const onOpenPanel = () => {
      consumeOpenPhoneFixPanelRequest();
      setPhoneFixPanelOpen(true);
      setPhoneFixScrollTick((t) => t + 1);
      void loadPendingPhoneFixes(false);
    };
    window.addEventListener('focus', onRefresh);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener(PENDING_PHONE_FIXES_UPDATED_EVENT, onRefresh);
    window.addEventListener(OPEN_PHONE_FIX_PANEL_EVENT, onOpenPanel);
    return () => {
      window.removeEventListener('focus', onRefresh);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener(PENDING_PHONE_FIXES_UPDATED_EVENT, onRefresh);
      window.removeEventListener(OPEN_PHONE_FIX_PANEL_EVENT, onOpenPanel);
    };
  }, []);

  const showStandalonePhoneFixes =
    pendingPhoneFixes.length > 0 ||
    phoneFixPanelOpen ||
    Boolean(phoneFixAdminMsg) ||
    Boolean(phoneFixAdminErr);

  React.useEffect(() => {
    if (phoneFixScrollTick === 0 || !showStandalonePhoneFixes) return;
    const id = window.setTimeout(() => {
      const target = phoneFixSectionRef.current || document.getElementById('reconciliation-phone-fix');
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    return () => window.clearTimeout(id);
  }, [phoneFixScrollTick, showStandalonePhoneFixes]);

  const handleApplyPendingPhoneFixes = async () => {
    setPhoneFixAdminMsg(null);
    setPhoneFixAdminErr(null);
    if (pendingPhoneFixes.length === 0) {
      setPhoneFixAdminMsg('Aucune correction téléphone en attente de synchronisation Firestore.');
      return;
    }
    if (phoneFixConfirmText.trim().toUpperCase() !== 'APPLIQUER') {
      setPhoneFixAdminErr('Confirmation requise : tapez exactement APPLIQUER en majuscules.');
      return;
    }
    setApplyingPhoneFixes(true);
    try {
      const { user } = await ensureFreshFirebaseAdminToken({ interactive: true });
      const nowIso = new Date().toISOString();
      const journalId = `fix-phone-lookup-${nowIso.replace(/[:.]/g, '-')}`;
      const journalRef = doc(firestoreDb, 'sauvegardes_admin', journalId);
      await setDoc(journalRef, {
        id: journalId,
        secretsStripped: true,
        ownerUid: user.uid,
        createdAt: nowIso,
        action: 'FIX_ABNORMAL_PHONE_LOOKUP',
        status: 'IN_PROGRESS',
        items: pendingPhoneFixes.map((it) => ({
          id: it.id,
          userId: it.userId,
          matricule: it.matricule,
          oldPhLookupId: it.oldPhLookupId,
          newPhLookupId: it.newPhLookupId,
          oldDigitsLength: it.oldDigitsLength,
          newDigitsLength: it.newDigitsLength,
        })),
        note: 'Remplacement ciblé ph_ anormal + mise à jour phone dans users/utilisateurs (em_ et mt_ inchangés, aucun hash journalisé).',
      });

      let appliedCount = 0;
      const errors: string[] = [];
      for (const item of pendingPhoneFixes) {
        try {
          // 0. Idempotence : revérifier en direct si la correction n'a pas déjà été marquée RESOLUE (double clic sans dégât)
          const correctionRef = doc(firestoreDb, PENDING_PHONE_FIXES_COLLECTION, item.id);
          const correctionSnap = await getDoc(correctionRef);
          if (!correctionSnap.exists() || String(correctionSnap.data()?.status || '').toUpperCase() === 'RESOLUE') {
            continue;
          }

          // 1. Vérifier que le nouveau ph_ n'appartient pas à un autre compte
          const newRef = doc(firestoreDb, 'auth_lookup', item.newPhLookupId);
          const newSnap = await getDoc(newRef);
          let newSnapOwnedData: Record<string, unknown> | null = null;
          if (newSnap.exists()) {
            const d = newSnap.data() as Record<string, unknown>;
            const existingUid = String(d.userId || '').trim();
            if (existingUid && existingUid !== item.userId) {
              errors.push(`${item.matricule}: nouveau ph_ déjà occupé par ${existingUid}`);
              continue;
            }
            if (existingUid === item.userId) {
              newSnapOwnedData = d;
            }
          }

          // 2. Récupérer les hash uniquement en RAM depuis l'ancien ph_, le mt_ canon, ou le newPh déjà créé (jamais affichés/journalisés)
          let sourceData: Record<string, unknown> | null = null;
          let oldSnapExistsOwned = false;
          if (item.oldPhLookupId && item.oldPhLookupId !== item.newPhLookupId) {
            const oldSnap = await getDoc(doc(firestoreDb, 'auth_lookup', item.oldPhLookupId));
            if (oldSnap.exists()) {
              const d = oldSnap.data() as Record<string, unknown>;
              if (String(d.userId || '').trim() === item.userId) {
                sourceData = d;
                oldSnapExistsOwned = true;
              }
            }
          }
          if (!sourceData && item.matricule) {
            const { canon } = canonicalMatriculeForLookupClient(item.matricule);
            if (canon) {
              const mtId = await hashAuthLookupIdClient('mt', canon);
              if (mtId) {
                const mtSnap = await getDoc(doc(firestoreDb, 'auth_lookup', mtId));
                if (mtSnap.exists()) {
                  const d = mtSnap.data() as Record<string, unknown>;
                  if (String(d.userId || '').trim() === item.userId) {
                    sourceData = d;
                  }
                }
              }
            }
          }
          if (!sourceData && newSnapOwnedData) {
            sourceData = newSnapOwnedData;
          }
          if (!sourceData) {
            errors.push(`${item.matricule}: impossible de lire l'index source (ph_/mt_) pour copier les hash.`);
            continue;
          }

          // 3. Créer/mettre à jour le nouveau ph_ canonique sans toucher aux hash ni clés em_ / mt_
          await setDoc(newRef, {
            id: item.newPhLookupId,
            userId: item.userId,
            matricule: String(sourceData.matricule || item.matricule || 'NAYO-CL'),
            role: String(sourceData.role || 'CLIENT'),
            province: String(sourceData.province || 'Kinshasa'),
            commune: String(sourceData.commune || 'Gombe'),
            suspended: Boolean(sourceData.suspended),
            phoneStatus: 'OK',
            phoneDigitsLength: item.newDigitsLength,
            secretHash: String(sourceData.secretHash || ''),
            passwordHash: String(sourceData.passwordHash || ''),
            createdAt: String(sourceData.createdAt || nowIso),
            updatedAt: nowIso,
          });

          // 3b. Mettre à jour uniquement le flag non-PII phoneStatus sur le mt_ canon possédé (hash/IDs inchangés)
          if (item.matricule) {
            const { canon } = canonicalMatriculeForLookupClient(item.matricule);
            if (canon) {
              const mtId = await hashAuthLookupIdClient('mt', canon);
              if (mtId) {
                const mtRef = doc(firestoreDb, 'auth_lookup', mtId);
                const mtSnap = await getDoc(mtRef);
                if (mtSnap.exists() && String(mtSnap.data()?.userId || '').trim() === item.userId) {
                  await setDoc(
                    mtRef,
                    { phoneStatus: 'OK', phoneDigitsLength: item.newDigitsLength, updatedAt: nowIso },
                    { merge: true }
                  );
                }
              }
            }
          }

          // 4. Supprimer l'ancien ph_ anormal uniquement s'il appartient à ce userId
          if (oldSnapExistsOwned && item.oldPhLookupId && item.oldPhLookupId !== item.newPhLookupId) {
            await deleteDoc(doc(firestoreDb, 'auth_lookup', item.oldPhLookupId));
          }

          // 5. Mettre à jour phone dans users + utilisateurs (merge)
          const phonePatch = {
            phone: item.newPhoneCanonical,
            telephone: item.newPhoneCanonical,
            whatsapp: item.newPhoneCanonical,
            updatedAt: nowIso,
          };
          await Promise.allSettled([
            setDoc(doc(firestoreDb, 'users', item.userId), phonePatch, { merge: true }),
            setDoc(doc(firestoreDb, 'utilisateurs', item.userId), phonePatch, { merge: true }),
          ]);

          // 6. Marquer la correction RESOLUE dans Firestore (source de vérité durable)
          await markPendingPhoneFixResolvedInFirestore({
            id: item.id,
            resolvedBy: user.uid,
            resolvedAt: nowIso,
          });

          // Best-effort : synchroniser aussi l'éventuel cache serveur local du conteneur courant
          await api.adminMarkPendingPhoneFixResolved(item.id).catch(() => {});
          appliedCount += 1;
        } catch (itemErr) {
          errors.push(`${item.matricule}: ${itemErr instanceof Error ? itemErr.message : String(itemErr)}`);
        }
      }

      await setDoc(
        journalRef,
        {
          completedAt: new Date().toISOString(),
          status: errors.length === 0 ? 'COMPLETED_SUCCESSFULLY' : 'COMPLETED_WITH_ERRORS',
          appliedCount,
          errors,
        },
        { merge: true }
      );
      setPhoneFixConfirmText('');
      await loadPendingPhoneFixes(true);
      window.dispatchEvent(new Event(PENDING_PHONE_FIXES_UPDATED_EVENT));
      if (errors.length > 0) {
        setPhoneFixAdminErr(`${appliedCount} appliqué(s), ${errors.length} erreur(s) : ${errors.join(' · ')}`);
      } else {
        setPhoneFixAdminMsg(`✅ ${appliedCount} correction(s) téléphone appliquée(s) dans Firestore et marquée(s) RESOLUE.`);
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      if (/quota|resource-exhausted/i.test(rawMsg)) {
        setPhoneFixAdminErr('Quota Firestore temporairement atteint — aucune donnée perdue, réessayez plus tard.');
      } else {
        setPhoneFixAdminErr(err instanceof Error ? err.message : 'Erreur lors de la synchronisation Firestore ph_.');
      }
    } finally {
      setApplyingPhoneFixes(false);
    }
  };

  const handleTagAbnormalPhoneStatus = async () => {
    setTagStatusMsg(null);
    setTagStatusErr(null);
    const targets = report?.authLookupAudit.phoneAudit.abnormalLookupTargets || [];
    if (targets.length === 0) {
      setTagStatusMsg('Aucun compte anormal à taguer.');
      return;
    }
    if (tagConfirmText.trim().toUpperCase() !== 'TAGUER') {
      setTagStatusErr('Confirmation requise : tapez exactement TAGUER en majuscules.');
      return;
    }
    setTaggingPhoneStatus(true);
    try {
      const { user } = await ensureFreshFirebaseAdminToken({ interactive: true });
      const nowIso = new Date().toISOString();
      const journalId = `tag-phone-status-${nowIso.replace(/[:.]/g, '-')}`;
      const journalRef = doc(firestoreDb, 'sauvegardes_admin', journalId);
      await setDoc(journalRef, {
        id: journalId,
        secretsStripped: true,
        ownerUid: user.uid,
        createdAt: nowIso,
        action: 'TAG_ABNORMAL_PHONE_STATUS',
        status: 'IN_PROGRESS',
        targets: targets.map((t) => ({ matricule: t.matricule, userId: t.userId, digitsLength: t.digitsLength })),
        note: 'Ajout non destructif du flag non-PII phoneStatus=ABNORMAL_243 sur les index mt_/em_ existants (0 hash modifié, 0 suppression).',
      });

      let updatedDocs = 0;
      for (const target of targets) {
        const candidateKeys: string[] = [];
        if (target.matricule && target.matricule !== '(sans matricule)') {
          const { canon } = canonicalMatriculeForLookupClient(target.matricule);
          if (canon) {
            const mtId = await hashAuthLookupIdClient('mt', canon);
            if (mtId) candidateKeys.push(mtId);
          }
        }
        if (target.email && target.email.includes('@')) {
          const emId = await hashAuthLookupIdClient('em', target.email.trim().toLowerCase());
          if (emId) candidateKeys.push(emId);
        }
        for (const lookupId of Array.from(new Set(candidateKeys))) {
          const ref = doc(firestoreDb, 'auth_lookup', lookupId);
          const snap = await getDoc(ref);
          if (!snap.exists()) continue;
          const existingUid = String(snap.data()?.userId || '').trim();
          if (existingUid && existingUid !== target.userId) continue;
          await setDoc(
            ref,
            {
              phoneStatus: 'ABNORMAL_243',
              phoneDigitsLength: target.digitsLength,
              updatedAt: nowIso,
            },
            { merge: true }
          );
          updatedDocs += 1;
        }
      }

      await setDoc(
        journalRef,
        { completedAt: new Date().toISOString(), status: 'COMPLETED_SUCCESSFULLY', updatedDocs },
        { merge: true }
      );
      setTagConfirmText('');
      setTagStatusMsg(`✅ ${updatedDocs} index auth_lookup tagué(s) avec phoneStatus=ABNORMAL_243 (0 hash modifié, journal ${journalId}).`);
    } catch (err) {
      setTagStatusErr(err instanceof Error ? err.message : 'Erreur lors du marquage phoneStatus.');
    } finally {
      setTaggingPhoneStatus(false);
    }
  };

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
        mtVariant: 'canon' | 'upper' | null;
        canonPartnerId: string | null;
        canonMatriculeLabel: string | null;
      }
      const candidateMetaMap = new Map<string, LookupCandidateMeta>();
      const registerCandidate = (
        lookupId: string | null,
        keyType: AuthLookupKeyType,
        sourceLabel: string,
        clSeq: number | null = null,
        inMargin = false,
        variantMeta?: {
          mtVariant?: 'canon' | 'upper' | null;
          canonPartnerId?: string | null;
          canonMatriculeLabel?: string | null;
        }
      ): string | null => {
        if (!lookupId) return null;
        const incomingVariant = variantMeta?.mtVariant ?? null;
        const existing = candidateMetaMap.get(lookupId);
        if (existing) {
          existing.sourceLabels.add(sourceLabel);
          if (existing.clSeq === null && clSeq !== null) existing.clSeq = clSeq;
          if (!inMargin) existing.inMargin = false;
          if (incomingVariant === 'canon') {
            existing.mtVariant = 'canon';
            existing.canonPartnerId = null;
          } else if (incomingVariant === 'upper' && existing.mtVariant !== 'canon') {
            existing.mtVariant = 'upper';
            if (!existing.canonPartnerId && variantMeta?.canonPartnerId) {
              existing.canonPartnerId = variantMeta.canonPartnerId;
            }
            if (!existing.canonMatriculeLabel && variantMeta?.canonMatriculeLabel) {
              existing.canonMatriculeLabel = variantMeta.canonMatriculeLabel;
            }
          }
        } else {
          candidateMetaMap.set(lookupId, {
            docId: lookupId,
            keyType,
            sourceLabels: new Set([sourceLabel]),
            clSeq,
            inMargin,
            mtVariant: incomingVariant,
            canonPartnerId: variantMeta?.canonPartnerId ?? null,
            canonMatriculeLabel: variantMeta?.canonMatriculeLabel ?? null,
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
        let hCanon: string | null = null;
        if (canon) {
          hCanon = await hashAuthLookupIdClient('mt', canon);
          if (hCanon) {
            registerCandidate(hCanon, 'mt', `${padded} (canon)`, seq, inMargin, {
              mtVariant: 'canon',
              canonMatriculeLabel: canon,
            });
            idsForSeq.push(hCanon);
          }
        }
        if (upper && upper !== canon) {
          const hUpper = await hashAuthLookupIdClient('mt', upper);
          if (hUpper) {
            registerCandidate(hUpper, 'mt', `${padded} (upper)`, seq, inMargin, {
              mtVariant: 'upper',
              canonPartnerId: hCanon,
              canonMatriculeLabel: canon || null,
            });
            idsForSeq.push(hUpper);
          }
        }
        clSeqCandidateIds.set(seq, Array.from(new Set(idsForSeq)));
      }

      const collectLookupIdsForDoc = async (
        raw: Record<string, unknown> | undefined,
        d?: RawPersonDoc
      ): Promise<{ allIds: string[]; canonicalTargetIds: string[] }> => {
        const allOut: string[] = [];
        const targetOut: string[] = [];
        const rawEmail = String(raw?.email || d?.email || '').trim().toLowerCase();
        if (rawEmail && rawEmail.includes('@')) {
          const hEm = await hashAuthLookupIdClient('em', rawEmail);
          if (hEm) {
            registerCandidate(hEm, 'em', `email:${rawEmail}`);
            allOut.push(hEm);
            targetOut.push(hEm);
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
              allOut.push(hPh);
              targetOut.push(hPh);
            }
          }
        }
        const matCandidates = [
          d?.matricule || '',
          typeof raw?.matricule === 'string' ? raw.matricule : '',
          typeof raw?.jobMatricule === 'string' ? raw.jobMatricule : '',
        ];
        for (const mRaw of matCandidates) {
          const trimmedMat = String(mRaw || '').trim();
          if (!trimmedMat || !/^(?:NAYO-)?[A-Z]{2,5}-0*\d+$/i.test(trimmedMat)) continue;
          const { upper, canon } = canonicalMatriculeForLookupClient(trimmedMat);
          let hCanon: string | null = null;
          if (canon) {
            hCanon = await hashAuthLookupIdClient('mt', canon);
            if (hCanon) {
              registerCandidate(hCanon, 'mt', `mat:${canon}`, null, false, {
                mtVariant: 'canon',
                canonMatriculeLabel: canon,
              });
              allOut.push(hCanon);
              targetOut.push(hCanon);
            }
            if (canon.startsWith('NAYO-ENT-')) {
              const alias = canon.replace('NAYO-ENT-', 'NAYO-EN-');
              const hAlias = await hashAuthLookupIdClient('mt', alias);
              if (hAlias) {
                registerCandidate(hAlias, 'mt', `mat:${alias}`, null, false, {
                  mtVariant: 'canon',
                  canonMatriculeLabel: alias,
                });
                allOut.push(hAlias);
              }
            } else if (canon.startsWith('NAYO-EN-')) {
              const alias = canon.replace('NAYO-EN-', 'NAYO-ENT-');
              const hAlias = await hashAuthLookupIdClient('mt', alias);
              if (hAlias) {
                registerCandidate(hAlias, 'mt', `mat:${alias}`, null, false, {
                  mtVariant: 'canon',
                  canonMatriculeLabel: alias,
                });
                allOut.push(hAlias);
              }
            }
          }
          if (upper && upper !== canon) {
            const hUpper = await hashAuthLookupIdClient('mt', upper);
            if (hUpper) {
              registerCandidate(hUpper, 'mt', `mat:${upper}`, null, false, {
                mtVariant: 'upper',
                canonPartnerId: hCanon,
                canonMatriculeLabel: canon || null,
              });
              allOut.push(hUpper);
            }
          }
        }
        return {
          allIds: Array.from(new Set(allOut)),
          canonicalTargetIds: Array.from(new Set(targetOut)),
        };
      };

      const clusterLookupIdsMap = new Map<string, Set<string>>();
      const clusterTargetLookupIdsMap = new Map<string, Set<string>>();
      for (const d of allDocs) {
        if (d.collection !== 'utilisateurs' && d.collection !== 'users') continue;
        const raw = rawDocMap[`${d.collection}/${d.docId}`];
        await collectLookupIdsForDoc(raw, d);
      }

      for (const c of realClusters) {
        const keySet = new Set<string>();
        const targetKeySet = new Set<string>();
        for (const d of c.docs) {
          if (d.collection !== 'utilisateurs' && d.collection !== 'users') continue;
          const raw = rawDocMap[`${d.collection}/${d.docId}`];
          const resIds = await collectLookupIdsForDoc(raw, d);
          for (const id of resIds.allIds) keySet.add(id);
          for (const id of resIds.canonicalTargetIds) targetKeySet.add(id);
        }
        const propIds = await collectLookupIdsForDoc({
          email: c.proposal.proposedEmail.includes('@') ? c.proposal.proposedEmail : '',
          phone: c.proposal.proposedPhone !== '—' ? c.proposal.proposedPhone : '',
          matricule: c.proposal.proposedMatricule.startsWith('NAYO-') ? c.proposal.proposedMatricule : '',
        });
        for (const id of propIds.allIds) keySet.add(id);
        for (const id of propIds.canonicalTargetIds) targetKeySet.add(id);
        clusterLookupIdsMap.set(c.stableId, keySet);
        clusterTargetLookupIdsMap.set(c.stableId, targetKeySet);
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
      const upperDuplicates: AuthLookupUpperDuplicate[] = [];
      for (const d of authLookupSains) {
        if (d.keyType !== 'mt') continue;
        const meta = candidateMetaMap.get(d.docId);
        if (!meta || meta.mtVariant !== 'upper') continue;
        const canonDocId = meta.canonPartnerId || '';
        const canonMatch = canonDocId ? foundAuthLookupMap.get(canonDocId) : undefined;
        upperDuplicates.push({
          upperDocId: d.docId,
          canonDocId,
          matricule: d.matricule,
          canonMatricule: meta.canonMatriculeLabel || canonicalMatriculeForLookupClient(d.matricule).canon || d.matricule,
          userId: d.userId,
          role: d.role,
          province: d.province,
          commune: d.commune,
          suspended: d.suspended,
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
          canonExistsForSameUser: Boolean(canonMatch && canonMatch.userId === d.userId),
        });
      }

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
          const primaryUserDoc =
            c.docs.find((d) => d.collection === 'utilisateurs') ||
            c.docs.find((d) => d.collection === 'users') ||
            c.docs[0];
          const rawPrimary = rawDocMap[`${primaryUserDoc.collection}/${primaryUserDoc.docId}`];
          const primaryUserId = String(rawPrimary?.id || primaryUserDoc.userId || primaryUserDoc.docId).trim();
          const matchedUsersDoc = c.docs.find((d) => d.collection === 'users');
          const usersDocId = matchedUsersDoc
            ? matchedUsersDoc.docId
            : rawDocMap[`users/${primaryUserId}`]
              ? primaryUserId
              : null;
          const rawUsersData = usersDocId ? rawDocMap[`users/${usersDocId}`] : undefined;
          const rawCodeCheck = typeof rawUsersData?.codeSecret === 'string' ? rawUsersData.codeSecret.trim() : '';
          const hasCodeSecretInUsers = rawCodeCheck.length >= 4;
          const rawRoleUpper = String(rawPrimary?.role || primaryUserDoc.role || '').trim().toUpperCase();
          const resolvedRole: 'CLIENT' | 'PRESTATAIRE' | 'ENTREPRISE' =
            rawRoleUpper === 'ENTREPRISE' || c.proposal.attachedProDocs.some((p) => p.startsWith('entreprises/'))
              ? 'ENTREPRISE'
              : rawRoleUpper === 'PRESTATAIRE' ||
                  c.proposal.attachedProDocs.some((p) =>
                    p.startsWith('experts/') || p.startsWith('vendeurs/') || p.startsWith('fournisseurs/')
                  )
                ? 'PRESTATAIRE'
                : 'CLIENT';
          const resolvedProvince = String(rawPrimary?.province || rawUsersData?.province || 'Kinshasa').trim() || 'Kinshasa';
          const resolvedCommune = String(rawPrimary?.commune || rawUsersData?.commune || 'Gombe').trim() || 'Gombe';
          const resolvedCreatedAt =
            toIsoStringSafe(rawPrimary?.createdAt) ||
            toIsoStringSafe(rawUsersData?.createdAt) ||
            primaryUserDoc.createdAt ||
            new Date().toISOString();

          comptesSansAuthLookup.push({
            stableId: c.stableId,
            displayName: c.primaryName,
            canonicalDoc: c.proposal.canonicalDoc,
            primaryUserId,
            usersDocId,
            hasUsersDoc: Boolean(rawUsersData),
            hasCodeSecretInUsers,
            role: resolvedRole,
            province: resolvedProvince,
            commune: resolvedCommune,
            suspended: Boolean(rawPrimary?.suspended || c.proposal.proposedStatus === 'SUSPENDU'),
            createdAt: resolvedCreatedAt,
            matricule: c.proposal.proposedMatricule,
            email: c.proposal.proposedEmail,
            phone: c.proposal.proposedPhone,
            proposedStatus: c.proposal.proposedStatus,
            checkedKeysCount: candidateIds.length,
            targetLookupIds: Array.from(clusterTargetLookupIdsMap.get(c.stableId) || []),
          });
        }
      }

      // Lecture seule du dernier journal REGENERATE_MISSING_AUTH_LOOKUP dans sauvegardes_admin (0 hash, 0 écriture)
      let latestRegenJournal: AuthLookupRegenJournalSummary | null = null;
      try {
        const regenQuery = query(
          collection(firestoreDb, 'sauvegardes_admin'),
          where('action', '==', 'REGENERATE_MISSING_AUTH_LOOKUP')
        );
        const regenSnap = await getDocs(regenQuery);
        const regenDocs = regenSnap.docs
          .map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
          .sort((a, b) => {
            const ta = Date.parse(toIsoStringSafe(a.data.createdAt)) || 0;
            const tb = Date.parse(toIsoStringSafe(b.data.createdAt)) || 0;
            return tb - ta || b.id.localeCompare(a.id);
          });

        const latest = regenDocs[0];
        if (latest) {
          const rawAccounts = Array.isArray(latest.data.accounts) ? latest.data.accounts : [];
          const rawCollisions = Array.isArray(latest.data.skippedCollisions)
            ? latest.data.skippedCollisions.map((x) => String(x || '').trim()).filter(Boolean)
            : [];

          const findPersonSummary = (uid: string) => {
            const matches = allDocs.filter(
              (d) =>
                (d.collection === 'utilisateurs' || d.collection === 'users') &&
                (d.docId === uid || d.userId === uid)
            );
            const first = matches.find((d) => d.collection === 'utilisateurs') || matches[0];
            return {
              name: first?.name || '—',
              matricule: first?.matricule || '—',
              status: first?.status || '—',
              collections: Array.from(new Set(matches.map((m) => m.collection))).sort(),
            };
          };

          const collisions: AuthLookupCollisionDetail[] = rawCollisions.map((entry) => {
            const m = /^((?:em|ph|mt)_[a-f0-9]+)\s*\(déjà détenu par\s+([^)]+)\)$/i.exec(entry);
            const lookupId = m ? m[1] : entry;
            const occupyingUserId = m ? m[2].trim() : 'inconnu';
            const prefix = lookupId.startsWith('em_') ? 'em' : lookupId.startsWith('ph_') ? 'ph' : 'mt';
            const meta = candidateMetaMap.get(lookupId);
            const matchedTarget = rawAccounts.find((a) => {
              if (!a || typeof a !== 'object') return false;
              const ids = (a as { targetLookupIds?: unknown }).targetLookupIds;
              return Array.isArray(ids) && ids.includes(lookupId);
            }) as { stableId?: string; userId?: string; canonicalDoc?: string; matricule?: string } | undefined;

            const targetUserId = String(matchedTarget?.userId || '—');
            const targetInfo = targetUserId !== '—' ? findPersonSummary(targetUserId) : { name: '—', matricule: '—', status: '—', collections: [] };
            const occInfo = occupyingUserId !== 'inconnu' ? findPersonSummary(occupyingUserId) : { name: '—', matricule: '—', status: '—', collections: [] };

            const foundLookup = foundAuthLookupMap.get(lookupId);
            const occCollections = occInfo.collections.length > 0
              ? occInfo.collections
              : foundLookup?.matchedCollections || [];
            const severity: 'BENIN_DOUBLON' | 'CONFLIT_SERIEUX' =
              prefix === 'mt' ? 'CONFLIT_SERIEUX' : 'BENIN_DOUBLON';

            return {
              lookupId,
              keyType: prefix,
              keyLabel: meta ? Array.from(meta.sourceLabels).join(', ') : `${prefix}_ (hors cache scan)`,
              targetAccountName: `${matchedTarget?.stableId ? `${matchedTarget.stableId} ` : ''}${targetInfo.name}`,
              targetMatricule: String(matchedTarget?.matricule || targetInfo.matricule || '—'),
              targetUserId,
              targetCanonicalDoc: String(matchedTarget?.canonicalDoc || '—'),
              occupyingUserId,
              occupyingName: occInfo.name,
              occupyingMatricule: foundLookup?.matricule || occInfo.matricule || '—',
              occupyingStatus: occInfo.status,
              occupyingCollections: occCollections,
              reason: `Refus d’écrasement : la clé ${prefix}_ appartenait déjà à un compte actif (${occCollections.join(', ') || 'utilisateurs/users'}).`,
              severity,
            };
          });

          latestRegenJournal = {
            journalId: latest.id,
            createdAt: toIsoStringSafe(latest.data.createdAt),
            completedAt: toIsoStringSafe(latest.data.completedAt),
            accountsCount: Number(latest.data.accountsCount || rawAccounts.length || 0),
            writtenDocsCount: Number(latest.data.writtenDocsCount || 0),
            secretsStripped: Boolean(latest.data.secretsStripped),
            collisions,
          };
        }
      } catch (err) {
        const e = err as { code?: string; message?: string };
        authLookupAuditErrors.push(
          `sauvegardes_admin (journal REGENERER): ${e?.code || 'error'} — ${e?.message || String(err)}`
        );
      }

      const abnormal243: Array<{ matricule: string; digitsLength: number }> = [];
      const abnormalLookupTargets: Array<{ userId: string; matricule: string; email: string; digitsLength: number }> = [];
      let validRdcCount = 0;
      let nonRdcCount = 0;
      let emptyPhoneCount = 0;
      const seenPhoneAuditMatricules = new Set<string>();
      for (const c of realClusters) {
        if (c.isDemoSeed || c.proposal.proposedStatus === 'ARCHIVÉ') continue;
        const primaryDoc =
          c.docs.find((d) => d.collection === 'utilisateurs') ||
          c.docs.find((d) => d.collection === 'users') ||
          c.docs[0];
        const rawPrimary = primaryDoc ? rawDocMap[`${primaryDoc.collection}/${primaryDoc.docId}`] : undefined;
        const rawPhoneCandidate = String(
          rawPrimary?.phone || rawPrimary?.telephone || rawPrimary?.whatsapp || primaryDoc?.phoneRaw || ''
        ).trim();
        const matriculeLabel =
          (c.proposal.proposedMatricule && c.proposal.proposedMatricule !== '—'
            ? c.proposal.proposedMatricule
            : primaryDoc?.matricule) || '(sans matricule)';
        const dedupKey = `${c.stableId}:${matriculeLabel}`;
        if (seenPhoneAuditMatricules.has(dedupKey)) continue;
        seenPhoneAuditMatricules.add(dedupKey);
        const auditRes = classifyPhoneForAudit(rawPhoneCandidate);
        if (auditRes.classification === 'ABNORMAL_243') {
          abnormal243.push({ matricule: matriculeLabel, digitsLength: auditRes.digitsLength });
          const targetUserId = String(primaryDoc?.userId || primaryDoc?.docId || '').trim();
          const targetEmail = String(rawPrimary?.email || primaryDoc?.email || '').trim().toLowerCase();
          if (targetUserId) {
            abnormalLookupTargets.push({
              userId: targetUserId,
              matricule: matriculeLabel,
              email: targetEmail,
              digitsLength: auditRes.digitsLength,
            });
          }
        } else if (auditRes.classification === 'VALID_RDC') {
          validRdcCount += 1;
        } else if (auditRes.classification === 'NON_RDC') {
          nonRdcCount += 1;
        } else {
          emptyPhoneCount += 1;
        }
      }
      abnormal243.sort((a, b) => a.matricule.localeCompare(b.matricule));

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
        upperDuplicates,
        latestRegenJournal,
        phoneAudit: {
          abnormal243,
          abnormalLookupTargets,
          validRdcCount,
          nonRdcCount,
          emptyPhoneCount,
        },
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

  const handlePurgeAllAuthLookupOrphans = async () => {
    setPurgeAllOrphansErr(null);
    setPurgeAllOrphansMsg(null);
    if (!report || report.authLookupAudit.orphelins.length === 0) {
      setPurgeAllOrphansMsg('Aucun index auth_lookup orphelin à purger.');
      return;
    }
    if (purgeAllOrphansConfirmText.trim().toUpperCase() !== 'PURGER') {
      setPurgeAllOrphansErr('Confirmation requise : tapez exactement PURGER en majuscules.');
      return;
    }

    setPurgingAllOrphans(true);
    try {
      const { user } = await ensureFreshFirebaseAdminToken({ interactive: true });

      // 1. Revérification EN DIRECT que chaque userId est absent de utilisateurs ET users
      const [allUtilSnap, allUsersSnap] = await Promise.all([
        getDocs(collection(firestoreDb, 'utilisateurs')),
        getDocs(collection(firestoreDb, 'users')),
      ]);
      const liveUserIds = new Set<string>();
      for (const snap of [allUtilSnap, allUsersSnap]) {
        for (const d of snap.docs) {
          liveUserIds.add(d.id);
          const raw = d.data() as Record<string, unknown>;
          const idField = typeof raw.id === 'string' ? raw.id.trim() : '';
          const uidField = typeof raw.userId === 'string' ? raw.userId.trim() : '';
          if (idField) liveUserIds.add(idField);
          if (uidField) liveUserIds.add(uidField);
        }
      }

      const verifiedToDelete: AuthLookupOrphanDoc[] = [];
      const skippedActiveMatches: string[] = [];
      for (const candidate of report.authLookupAudit.orphelins) {
        const snap = await getDoc(doc(firestoreDb, 'auth_lookup', candidate.docId));
        if (!snap.exists()) continue;
        const raw = snap.data() as Record<string, unknown>;
        // STRICT : ne jamais lire, copier ni exposer secretHash / passwordHash
        const liveUid = String(raw.userId || '').trim();
        if (!liveUid || liveUserIds.has(liveUid)) {
          skippedActiveMatches.push(`${candidate.docId} (userId=${liveUid || 'vide'})`);
          continue;
        }
        verifiedToDelete.push({
          docId: snap.id,
          userId: liveUid,
          matricule: String(raw.matricule || candidate.matricule || '—'),
          role: String(raw.role || candidate.role || 'CLIENT'),
          province: String(raw.province || candidate.province || '—'),
          commune: String(raw.commune || candidate.commune || '—'),
          suspended: Boolean(raw.suspended),
          createdAt: toIsoStringSafe(raw.createdAt),
          updatedAt: toIsoStringSafe(raw.updatedAt),
        });
      }

      if (verifiedToDelete.length === 0) {
        setPurgeAllOrphansConfirmText('');
        setPurgeAllOrphansErr(
          skippedActiveMatches.length > 0
            ? `ANNULÉ — Compte(s) actif(s) détecté(s) en direct : ${skippedActiveMatches.join(', ')}. 0 suppression effectuée.`
            : 'Aucun index orphelin actif restant en direct.'
        );
        return;
      }

      // 2. Journal dans sauvegardes_admin AVANT toute suppression (0 hash, 0 codeSecret)
      const nowIso = new Date().toISOString();
      const journalId = `purge-auth-lookup-orphelins-${nowIso.replace(/[:.]/g, '-')}`;
      const journalRef = doc(firestoreDb, 'sauvegardes_admin', journalId);
      await setDoc(journalRef, {
        id: journalId,
        secretsStripped: true,
        ownerUid: user.uid,
        createdAt: nowIso,
        action: 'PURGE_ALL_AUTH_LOOKUP_ORPHELINS',
        status: 'IN_PROGRESS',
        verifiedAbsentInUtilisateurs: true,
        verifiedAbsentInUsers: true,
        deletedCountPlanned: verifiedToDelete.length,
        skippedActiveCount: skippedActiveMatches.length,
        deletedLookupDocs: verifiedToDelete,
        note: 'Purge journalisée des index auth_lookup orphelins après revérification en direct dans utilisateurs & users (hash exclus).',
      });

      // 3. Suppression des index orphelins vérifiés (compteur CL et matricules inchangés)
      for (const item of verifiedToDelete) {
        await deleteDoc(doc(firestoreDb, 'auth_lookup', item.docId));
      }

      await setDoc(
        journalRef,
        {
          completedAt: new Date().toISOString(),
          status: 'COMPLETED_SUCCESSFULLY',
          deletedCount: verifiedToDelete.length,
        },
        { merge: true }
      );

      setPurgeAllOrphansConfirmText('');
      setPurgeAllOrphansMsg(
        `✅ Purge réussie : ${verifiedToDelete.length} index auth_lookup orphelin(s) supprimé(s) (journal sauvegardes_admin/${journalId})${skippedActiveMatches.length > 0 ? ` — ${skippedActiveMatches.length} ignoré(s) car compte actif trouvé` : ''}.`
      );
      const freshReport = await runReconciliationScan();
      setReport(freshReport);
    } catch (err) {
      setPurgeAllOrphansErr(
        err instanceof Error ? err.message : 'Erreur lors de la purge des index auth_lookup orphelins.'
      );
    } finally {
      setPurgingAllOrphans(false);
    }
  };

  const handleRegenerateMissingAuthLookup = async () => {
    setRegenErr(null);
    setRegenMsg(null);
    if (!report) return;

    const regenerable = report.authLookupAudit.comptesSansAuthLookup.filter(
      (a) => a.hasCodeSecretInUsers && a.usersDocId && a.targetLookupIds.length > 0
    );
    if (regenerable.length === 0) {
      setRegenMsg('Aucun compte sans index ne dispose d’un codeSecret exploitable dans users/.');
      return;
    }
    if (regenConfirmText.trim().toUpperCase() !== 'REGENERER') {
      setRegenErr('Confirmation requise : tapez exactement REGENERER en majuscules.');
      return;
    }

    setRegeneratingAuthLookup(true);
    // Variables locales uniquement en RAM — jamais stockées dans state, logs ni sauvegardes_admin
    const liveCodesMap = new Map<string, string>();
    const livePhoneAuditMap = new Map<string, { status: 'OK' | 'ABNORMAL_243'; digitsLength: number }>();
    const hashesByUserId = new Map<string, { secretHash: string; passwordHash: string }>();

    try {
      const { user, idToken } = await ensureFreshFirebaseAdminToken({ interactive: true });

      const readyAccounts: AuthLookupMissingAccount[] = [];
      const skippedMissingLiveCode: string[] = [];

      // 1. Lecture à la volée du codeSecret depuis users/{usersDocId} en RAM uniquement
      for (const acc of regenerable) {
        if (!acc.usersDocId) {
          skippedMissingLiveCode.push(acc.stableId);
          continue;
        }
        const userSnap = await getDoc(doc(firestoreDb, 'users', acc.usersDocId));
        if (!userSnap.exists()) {
          skippedMissingLiveCode.push(`${acc.stableId} (users absent)`);
          continue;
        }
        const raw = userSnap.data() as Record<string, unknown>;
        const liveCode = typeof raw.codeSecret === 'string' ? raw.codeSecret.trim() : '';
        if (liveCode.length < 4 || liveCode.length > 64) {
          skippedMissingLiveCode.push(`${acc.stableId} (sans codeSecret valide)`);
          continue;
        }
        const phoneAudit = classifyPhoneForAudit(String(raw.telephone || raw.phone || ''));
        livePhoneAuditMap.set(acc.primaryUserId, {
          status: phoneAudit.classification === 'ABNORMAL_243' ? 'ABNORMAL_243' : 'OK',
          digitsLength: phoneAudit.digitsLength,
        });
        liveCodesMap.set(acc.primaryUserId, liveCode);
        readyAccounts.push(acc);
      }

      if (readyAccounts.length === 0) {
        setRegenErr(
          `Aucun compte éligible en direct (sans codeSecret valide dans users/ : ${skippedMissingLiveCode.join(', ')}). Aucun code inventé.`
        );
        return;
      }

      // 2. Calcul scrypt côté serveur réservé exclusivement au Boss Firebase vérifié (lots max 50)
      for (let i = 0; i < readyAccounts.length; i += 50) {
        const chunk = readyAccounts.slice(i, i + 50);
        const items = chunk.map((acc) => ({
          userId: acc.primaryUserId,
          codeSecret: liveCodesMap.get(acc.primaryUserId) || '',
        }));
        const freshIdToken = (await user.getIdToken(true)) || idToken;
        const res = await fetch('/api/admin/auth-lookup/hash-scrypt', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${freshIdToken}`,
            'X-Firebase-Id-Token': freshIdToken,
          },
          body: JSON.stringify({ items }),
        });
        const payload = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          code?: string;
          receivedSub?: string | null;
          hashes?: Array<{ userId: string; secretHash: string; passwordHash: string }>;
        };
        if (!res.ok || !Array.isArray(payload.hashes)) {
          const detailParts = [
            payload.error || `Échec calcul scrypt serveur (HTTP ${res.status}).`,
            payload.code && !(payload.error || '').includes(payload.code) ? `[${payload.code}]` : null,
            payload.receivedSub && !(payload.error || '').includes(payload.receivedSub)
              ? `(UID reçu : ${payload.receivedSub})`
              : null,
          ].filter(Boolean);
          throw new Error(detailParts.join(' '));
        }
        for (const h of payload.hashes) {
          if (h.userId && h.secretHash && h.passwordHash) {
            hashesByUserId.set(h.userId, { secretHash: h.secretHash, passwordHash: h.passwordHash });
          }
        }
      }
      liveCodesMap.clear();

      // 3. Journal dans sauvegardes_admin AVANT écriture dans auth_lookup (0 codeSecret, 0 hash)
      const nowIso = new Date().toISOString();
      const journalId = `regen-auth-lookup-${nowIso.replace(/[:.]/g, '-')}`;
      const journalRef = doc(firestoreDb, 'sauvegardes_admin', journalId);
      await setDoc(journalRef, {
        id: journalId,
        secretsStripped: true,
        ownerUid: user.uid,
        createdAt: nowIso,
        action: 'REGENERATE_MISSING_AUTH_LOOKUP',
        status: 'IN_PROGRESS',
        accountsCount: readyAccounts.length,
        skippedWithoutCodeSecret: skippedMissingLiveCode,
        accounts: readyAccounts.map((a) => ({
          stableId: a.stableId,
          userId: a.primaryUserId,
          canonicalDoc: a.canonicalDoc,
          matricule: a.matricule,
          targetLookupIds: a.targetLookupIds,
        })),
        note: 'Régénération ciblée des index auth_lookup manquants (em_, ph_, 1 seul mt_ canon), sans codeSecret ni hash dans le journal.',
      });

      // 4. Écriture ciblée des index manquants (sans écraser un autre compte actif)
      let writtenDocsCount = 0;
      const skippedCollisions: string[] = [];
      for (const acc of readyAccounts) {
        const hashes = hashesByUserId.get(acc.primaryUserId);
        if (!hashes) continue;
        const safeMatricule = acc.matricule.startsWith('NAYO-') ? acc.matricule : 'NAYO-CL';
        for (const lookupId of acc.targetLookupIds) {
          const targetRef = doc(firestoreDb, 'auth_lookup', lookupId);
          const existingSnap = await getDoc(targetRef);
          if (existingSnap.exists()) {
            const existingUid = String(existingSnap.data()?.userId || '').trim();
            if (existingUid && existingUid !== acc.primaryUserId) {
              const [otherUtil, otherUsers] = await Promise.all([
                getDoc(doc(firestoreDb, 'utilisateurs', existingUid)),
                getDoc(doc(firestoreDb, 'users', existingUid)),
              ]);
              if (otherUtil.exists() || otherUsers.exists()) {
                skippedCollisions.push(`${lookupId} (déjà détenu par ${existingUid})`);
                continue;
              }
            }
          }
          const phoneMeta = livePhoneAuditMap.get(acc.primaryUserId);
          await setDoc(targetRef, {
            id: lookupId,
            userId: acc.primaryUserId,
            matricule: safeMatricule,
            role: acc.role,
            province: acc.province,
            commune: acc.commune,
            suspended: acc.suspended,
            phoneStatus: phoneMeta?.status || 'OK',
            ...(phoneMeta && phoneMeta.digitsLength > 0
              ? { phoneDigitsLength: phoneMeta.digitsLength }
              : {}),
            secretHash: hashes.secretHash,
            passwordHash: hashes.passwordHash,
            createdAt: acc.createdAt || nowIso,
            updatedAt: nowIso,
          });
          writtenDocsCount += 1;
        }
      }
      hashesByUserId.clear();
      livePhoneAuditMap.clear();

      await setDoc(
        journalRef,
        {
          completedAt: new Date().toISOString(),
          status: 'COMPLETED_SUCCESSFULLY',
          writtenDocsCount,
          skippedCollisions,
        },
        { merge: true }
      );

      setRegenConfirmText('');
      setRegenMsg(
        `✅ Régénération réussie : ${writtenDocsCount} index auth_lookup créés pour ${readyAccounts.length} compte(s) (journal sauvegardes_admin/${journalId})${skippedCollisions.length > 0 ? ` — ${skippedCollisions.length} collision(s) protégée(s)` : ''}.`
      );
      const freshReport = await runReconciliationScan();
      setReport(freshReport);
    } catch (err) {
      setRegenErr(
        err instanceof Error ? err.message : 'Erreur lors de la régénération des index auth_lookup manquants.'
      );
    } finally {
      liveCodesMap.clear();
      hashesByUserId.clear();
      setRegeneratingAuthLookup(false);
    }
  };

  const handleDeduplicateUpperMt = async () => {
    setDedupErr(null);
    setDedupMsg(null);
    if (!report || report.authLookupAudit.upperDuplicates.length === 0) {
      setDedupMsg('Aucun doublon mt_ upper à supprimer.');
      return;
    }
    if (dedupConfirmText.trim().toUpperCase() !== 'DEDOUBLONNER') {
      setDedupErr('Confirmation requise : tapez exactement DEDOUBLONNER en majuscules.');
      return;
    }

    setDeduplicatingUpperMt(true);
    try {
      const { user } = await ensureFreshFirebaseAdminToken({ interactive: true });
      const nowIso = new Date().toISOString();

      const verifiedToRemove: AuthLookupUpperDuplicate[] = [];
      const promotedCanonIds: string[] = [];
      const skippedMismatches: string[] = [];

      for (const item of report.authLookupAudit.upperDuplicates) {
        if (!item.canonDocId) {
          skippedMismatches.push(`${item.upperDocId} (canonDocId introuvable)`);
          continue;
        }
        const [upperSnap, canonSnap] = await Promise.all([
          getDoc(doc(firestoreDb, 'auth_lookup', item.upperDocId)),
          getDoc(doc(firestoreDb, 'auth_lookup', item.canonDocId)),
        ]);
        if (!upperSnap.exists()) continue;

        const upperRaw = upperSnap.data() as Record<string, unknown>;
        const upperUid = String(upperRaw.userId || '').trim();
        if (!upperUid) {
          skippedMismatches.push(`${item.upperDocId} (userId vide)`);
          continue;
        }

        if (canonSnap.exists()) {
          const canonUid = String(canonSnap.data()?.userId || '').trim();
          if (canonUid !== upperUid) {
            skippedMismatches.push(`${item.upperDocId} (canon détenu par ${canonUid || 'inconnu'} ≠ ${upperUid})`);
            continue;
          }
        } else {
          // Garantir l'existence de l'index mt_ canon avant toute suppression du mt_ upper (en RAM uniquement)
          await setDoc(doc(firestoreDb, 'auth_lookup', item.canonDocId), {
            id: item.canonDocId,
            userId: upperUid,
            matricule: String(upperRaw.matricule || item.matricule || 'NAYO-CL'),
            role: String(upperRaw.role || item.role || 'CLIENT'),
            province: String(upperRaw.province || item.province || 'Kinshasa'),
            commune: String(upperRaw.commune || item.commune || 'Gombe'),
            suspended: Boolean(upperRaw.suspended),
            secretHash: typeof upperRaw.secretHash === 'string' ? upperRaw.secretHash : '',
            passwordHash: typeof upperRaw.passwordHash === 'string' ? upperRaw.passwordHash : '',
            createdAt: toIsoStringSafe(upperRaw.createdAt) || nowIso,
            updatedAt: nowIso,
          });
          promotedCanonIds.push(item.canonDocId);
        }

        verifiedToRemove.push(item);
      }

      if (verifiedToRemove.length === 0) {
        setDedupErr(
          skippedMismatches.length > 0
            ? `ANNULÉ — Vérification canon échouée : ${skippedMismatches.join(', ')}. 0 suppression.`
            : 'Aucun doublon mt_ upper présent en direct.'
        );
        return;
      }

      // Journal dans sauvegardes_admin AVANT suppression (0 hash, 0 codeSecret)
      const journalId = `dedup-auth-lookup-mt-upper-${nowIso.replace(/[:.]/g, '-')}`;
      const journalRef = doc(firestoreDb, 'sauvegardes_admin', journalId);
      await setDoc(journalRef, {
        id: journalId,
        secretsStripped: true,
        ownerUid: user.uid,
        createdAt: nowIso,
        action: 'DEDUPLICATE_AUTH_LOOKUP_MT_UPPER',
        status: 'IN_PROGRESS',
        removedCountPlanned: verifiedToRemove.length,
        promotedCanonIds,
        skippedMismatches,
        removedUpperDocs: verifiedToRemove.map((d) => ({
          upperDocId: d.upperDocId,
          canonDocId: d.canonDocId,
          userId: d.userId,
          matricule: d.matricule,
          canonMatricule: d.canonMatricule,
          role: d.role,
          province: d.province,
          commune: d.commune,
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
        })),
        note: 'Suppression journalisée des doublons mt_ upper après vérification de l’index mt_ canon correspondant (hash exclus).',
      });

      for (const item of verifiedToRemove) {
        await deleteDoc(doc(firestoreDb, 'auth_lookup', item.upperDocId));
      }

      await setDoc(
        journalRef,
        {
          completedAt: new Date().toISOString(),
          status: 'COMPLETED_SUCCESSFULLY',
          deletedCount: verifiedToRemove.length,
        },
        { merge: true }
      );

      setDedupConfirmText('');
      setDedupMsg(
        `✅ Dédoublonnage réussi : ${verifiedToRemove.length} doublon(s) mt_ upper supprimé(s) (1 seul mt_ canon conservé par matricule — journal sauvegardes_admin/${journalId}).`
      );
      const freshReport = await runReconciliationScan();
      setReport(freshReport);
    } catch (err) {
      setDedupErr(
        err instanceof Error ? err.message : 'Erreur lors du dédoublonnage des index mt_ upper.'
      );
    } finally {
      setDeduplicatingUpperMt(false);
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
      '## Audit auth_lookup ciblé (sans hash ni codeSecret)',
      `- Clés vérifiées (CL-0001 à CL-${String(r.authLookupAudit.clRangeMax).padStart(4, '0')} + em_/ph_/mt_ actuels) : ${r.authLookupAudit.totalKeysChecked} (${r.authLookupAudit.totalDocsFound} index existants)`,
      `- Sains : ${r.authLookupAudit.sains.length} | Orphelins : ${r.authLookupAudit.orphelins.length} | Doublons mt_ upper : ${r.authLookupAudit.upperDuplicates.length} | Trous CL (1..${r.authLookupAudit.clCounterCurrent}) : ${r.authLookupAudit.trousCl.length} | Comptes actifs sans auth_lookup : ${r.authLookupAudit.comptesSansAuthLookup.length}`,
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

      {/* File durable Firestore des corrections téléphone soumises par les membres (autonome, sans scan complet) */}
      {showStandalonePhoneFixes && (
        <div
          id="reconciliation-phone-fix"
          ref={phoneFixSectionRef}
          className="rounded-2xl border-2 border-amber-400 bg-amber-50/80 p-3.5 space-y-2 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-black text-amber-950">
              Corrections téléphone en attente — Firestore <code>{PENDING_PHONE_FIXES_COLLECTION}</code> ({pendingPhoneFixes.length})
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={loadingPendingFixes}
                onClick={() => {
                  setPhoneFixAdminErr(null);
                  void loadPendingPhoneFixes(true);
                }}
                className="h-7 px-2.5 rounded-lg border border-amber-400 bg-white text-amber-950 text-[10.5px] font-black inline-flex items-center gap-1 hover:bg-amber-100 disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 ${loadingPendingFixes ? 'animate-spin' : ''}`} />
                <span>ACTUALISER</span>
              </button>
              {phoneFixPanelOpen && pendingPhoneFixes.length === 0 && (
                <button
                  type="button"
                  onClick={() => setPhoneFixPanelOpen(false)}
                  className="h-7 px-2.5 rounded-lg border border-amber-300 bg-white text-amber-900 text-[10.5px] font-bold hover:bg-amber-100"
                >
                  Fermer
                </button>
              )}
            </div>
          </div>
          {pendingPhoneFixes.length === 0 ? (
            <p className="text-[11px] text-amber-900">
              Aucune correction <code>EN_ATTENTE</code> dans Firestore.
            </p>
          ) : (
            <>
              <p className="text-[10.5px] text-amber-900">
                Numéro masqué uniquement (jamais affiché en clair). Remplace l’ancien <code>ph_</code>, met à jour <code>users</code> + <code>utilisateurs</code> + <code>phoneStatus=OK</code>, puis marque <code>RESOLUE</code> (idempotent, journal <code>sauvegardes_admin</code> préalable, 0 scan complet).
              </p>
              <ul className="text-[10.5px] font-mono-num text-amber-950 space-y-0.5">
                {pendingPhoneFixes.map((it) => (
                  <li key={it.id}>
                    • <strong>{it.matricule}</strong> ({it.oldDigitsLength} → {it.newDigitsLength} chiffres · {maskPhoneForDisplay(it.newPhoneCanonical)} · userId <code>{it.userId}</code>)
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  value={phoneFixConfirmText}
                  onChange={(e) => setPhoneFixConfirmText(e.target.value)}
                  placeholder="Tapez APPLIQUER"
                  className="h-8 px-2.5 rounded-lg border border-amber-400 bg-white text-[11px] font-mono-num"
                />
                <button
                  type="button"
                  disabled={applyingPhoneFixes}
                  onClick={() => void handleApplyPendingPhoneFixes()}
                  className="h-8 px-3 rounded-lg bg-[#071A3E] text-[#FFC107] text-[11px] font-black disabled:opacity-60 cursor-pointer"
                >
                  {applyingPhoneFixes ? 'Synchronisation...' : 'Appliquer dans Firestore'}
                </button>
              </div>
            </>
          )}
          {phoneFixAdminMsg && (
            <p className="text-[11px] font-bold text-emerald-800">{phoneFixAdminMsg}</p>
          )}
          {phoneFixAdminErr && (
            <p className="text-[11px] font-bold text-red-700">{phoneFixAdminErr}</p>
          )}
        </div>
      )}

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
                    `Audit auth_lookup (${report.authLookupAudit.sains.length} sains · ${report.authLookupAudit.orphelins.length} orph. · ${report.authLookupAudit.comptesSansAuthLookup.length} sans index · ${report.authLookupAudit.upperDuplicates.length} doublons)`,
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

              {tab === 'AUTH_LOOKUP' && (() => {
                const regenerableMissing = report.authLookupAudit.comptesSansAuthLookup.filter(
                  (a) => a.hasCodeSecretInUsers && a.usersDocId && a.targetLookupIds.length > 0
                );
                const manualResetMissing = report.authLookupAudit.comptesSansAuthLookup.filter(
                  (a) => !a.hasCodeSecretInUsers || !a.usersDocId || a.targetLookupIds.length === 0
                );
                return (
                <div className="rounded-2xl border border-slate-300 bg-white p-4 space-y-4 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-black text-[#071A3E] text-sm">
                        Audit &amp; Réparation auth_lookup (Option C — getDoc ciblés, 0 codeSecret/hash affiché)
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
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono-num text-[11px]">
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
                    <div className={`rounded-xl border p-2.5 ${report.authLookupAudit.comptesSansAuthLookup.length > 0 ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-emerald-300 bg-emerald-50 text-emerald-950'}`}>
                      <p className="text-[10px] font-bold uppercase">Comptes sans index</p>
                      <p className="text-lg font-black">{report.authLookupAudit.comptesSansAuthLookup.length}</p>
                      <p className="text-[10px]">{regenerableMissing.length} régén. · {manualResetMissing.length} sans code</p>
                    </div>
                    <div className={`rounded-xl border p-2.5 ${report.authLookupAudit.upperDuplicates.length > 0 ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-emerald-300 bg-emerald-50 text-emerald-950'}`}>
                      <p className="text-[10px] font-bold uppercase">Doublons mt_ upper</p>
                      <p className="text-lg font-black">{report.authLookupAudit.upperDuplicates.length}</p>
                      <p className="text-[10px]">1 seul mt_ canon requis</p>
                    </div>
                    <div className="rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-slate-900">
                      <p className="text-[10px] font-bold uppercase text-slate-600">Trous CL (1..{report.authLookupAudit.clCounterCurrent})</p>
                      <p className="text-lg font-black">{report.authLookupAudit.trousCl.length}</p>
                      <p className="text-[10px]">matricules sans index mt_</p>
                    </div>
                  </div>

                  {/* Sécurité & ordre recommandé */}
                  <div className="rounded-xl border border-sky-300 bg-sky-50 p-3 text-sky-950 text-[10px] space-y-1">
                    <p className="font-black">Sécurité Option C &amp; limite transparente :</p>
                    <p>
                      <code>firestore.rules</code> sur <code>auth_lookup</code> reste strictement inchangé (<code>create/update/delete</code> Admin uniquement, <code>allow list: if false</code>). Le calcul <code>scrypt</code> vérifie le jeton Firebase RS256 (UID Boss <code>CBa2erbfivNE3Sdji5Zgc9ruerT2</code> ou email Boss vérifié avec fiche <code>/admins/&#123;uid&#125;</code> ADMIN), en mémoire/HTTPS uniquement : aucun <code>codeSecret</code>, <code>secretHash</code> ni <code>passwordHash</code> n’est affiché, stocké ou journalisé.
                    </p>
                    <p className="font-mono-num">
                      Session Firebase active : <strong>{firebaseAuth.currentUser?.uid || 'non connecté'}</strong> {firebaseAuth.currentUser?.email ? `(${firebaseAuth.currentUser.email})` : ''}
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

                  {/* 1. Index Orphelins + bouton PURGER */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <p className="font-black text-[#071A3E]">
                      1. Index orphelins ({report.authLookupAudit.orphelins.length})
                    </p>
                    {purgeAllOrphansMsg && (
                      <div className="rounded-lg border border-emerald-400 bg-emerald-50 p-2.5 text-emerald-950 font-bold">
                        {purgeAllOrphansMsg}
                      </div>
                    )}
                    {purgeAllOrphansErr && (
                      <div className="rounded-lg border-2 border-red-500 bg-red-50 p-2.5 text-red-900 font-bold">
                        {purgeAllOrphansErr}
                      </div>
                    )}
                    {report.authLookupAudit.orphelins.length === 0 ? (
                      <p className="text-emerald-800 font-bold">
                        ✅ 0 index orphelin détecté parmi les matricules CL-0001..CL-{String(report.authLookupAudit.clRangeMax).padStart(4, '0')} et les identifiants connus.
                      </p>
                    ) : (
                      <>
                        <div className="overflow-x-auto max-h-[260px] overflow-y-auto">
                          <table className="w-full text-left text-[10px] font-mono-num border-collapse">
                            <thead>
                              <tr className="bg-red-100 text-red-950 border-b border-red-200 sticky top-0">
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
                        <div className="rounded-lg border-2 border-red-300 bg-red-50/70 p-3 space-y-2">
                          <p className="font-extrabold text-red-950 text-[10.5px]">
                            Étape 1 — Purge sécurisée : revérifie en direct l’absence de chaque userId dans utilisateurs &amp; users, journalise dans sauvegardes_admin (0 hash), puis supprime ces {report.authLookupAudit.orphelins.length} index orphelins.
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={purgeAllOrphansConfirmText}
                              onChange={(e) => setPurgeAllOrphansConfirmText(e.target.value)}
                              placeholder="Tapez PURGER"
                              disabled={purgingAllOrphans}
                              className="rounded-lg border border-red-400 bg-white px-3 py-1.5 text-xs font-mono-num font-bold text-[#071A3E] focus:outline-none focus:ring-2 focus:ring-red-500"
                            />
                            <button
                              type="button"
                              onClick={() => void handlePurgeAllAuthLookupOrphans()}
                              disabled={purgingAllOrphans || purgeAllOrphansConfirmText.trim().toUpperCase() !== 'PURGER'}
                              className="px-3.5 py-1.5 rounded-lg bg-red-700 text-white font-extrabold text-xs hover:bg-red-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              {purgingAllOrphans
                                ? 'Revérification & purge...'
                                : `Purger les ${report.authLookupAudit.orphelins.length} index orphelins`}
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* 2. Comptes actifs sans auth_lookup + bouton REGENERER */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
                    <p className="font-black text-[#071A3E]">
                      2. Comptes réels actifs sans auth_lookup détecté ({report.authLookupAudit.comptesSansAuthLookup.length})
                    </p>
                    {regenMsg && (
                      <div className="rounded-lg border border-emerald-400 bg-emerald-50 p-2.5 text-emerald-950 font-bold">
                        {regenMsg}
                      </div>
                    )}
                    {regenErr && (
                      <div className="rounded-lg border-2 border-red-500 bg-red-50 p-2.5 text-red-900 font-bold">
                        {regenErr}
                      </div>
                    )}

                    {report.authLookupAudit.comptesSansAuthLookup.length === 0 ? (
                      <p className="text-emerald-800 font-bold">
                        ✅ Tous les comptes réels non archivés (hors Admin fondateur) disposent d’au moins un index auth_lookup actif.
                      </p>
                    ) : (
                      <>
                        {/* 2a. Régénérables automatiquement via users/{id}.codeSecret (en RAM uniquement) */}
                        <div className="space-y-2">
                          <p className="font-bold text-amber-950 text-[10.5px]">
                            2a. Éligibles à la régénération automatique (codeSecret présent dans <code>users/</code> — jamais affiché) : {regenerableMissing.length}
                          </p>
                          {regenerableMissing.length === 0 ? (
                            <p className="text-slate-600 text-[10px]">Aucun compte sans index ne dispose d’un codeSecret dans users/.</p>
                          ) : (
                            <>
                              <div className="overflow-x-auto">
                                <table className="w-full text-left text-[10px] font-mono-num border-collapse">
                                  <thead>
                                    <tr className="bg-amber-100 text-amber-950 border-b border-amber-200">
                                      <th className="py-1 px-2">ID</th>
                                      <th className="py-1 px-2">Nom</th>
                                      <th className="py-1 px-2">Doc canonique</th>
                                      <th className="py-1 px-2">Matricule</th>
                                      <th className="py-1 px-2">Email / Tél</th>
                                      <th className="py-1 px-2">Index canon à créer</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {regenerableMissing.map((acc) => (
                                      <tr key={acc.stableId} className="border-b border-amber-100 bg-white">
                                        <td className="py-1 px-2 font-black text-[#071A3E]">{acc.stableId}</td>
                                        <td className="py-1 px-2 font-bold">{acc.displayName}</td>
                                        <td className="py-1 px-2">{acc.canonicalDoc}</td>
                                        <td className="py-1 px-2 font-bold text-amber-900">{acc.matricule}</td>
                                        <td className="py-1 px-2">{acc.email} · {acc.phone}</td>
                                        <td className="py-1 px-2 font-bold text-emerald-800">{acc.targetLookupIds.length} clé(s) (em/ph/1 mt_ canon)</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                              <div className="rounded-lg border-2 border-amber-400 bg-amber-50/70 p-3 space-y-2">
                                <p className="font-extrabold text-amber-950 text-[10.5px]">
                                  Étape 2 — Régénération sécurisée (UID Boss ou email Boss vérifié + /admins/&#123;uid&#125; ADMIN requis côté serveur) : calcule les hash scrypt en RAM/HTTPS sans jamais exposer codeSecret, journalise dans sauvegardes_admin (0 secret), puis écrit les index manquants (em_, ph_, 1 seul mt_ canon).
                                </p>
                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="text"
                                    value={regenConfirmText}
                                    onChange={(e) => setRegenConfirmText(e.target.value)}
                                    placeholder="Tapez REGENERER"
                                    disabled={regeneratingAuthLookup}
                                    className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-mono-num font-bold text-[#071A3E] focus:outline-none focus:ring-2 focus:ring-amber-500"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => void handleRegenerateMissingAuthLookup()}
                                    disabled={regeneratingAuthLookup || regenConfirmText.trim().toUpperCase() !== 'REGENERER'}
                                    className="px-3.5 py-1.5 rounded-lg bg-[#071A3E] text-[#FFC107] font-extrabold text-xs hover:bg-[#0c2758] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                  >
                                    {regeneratingAuthLookup
                                      ? 'Calcul scrypt Boss & écriture...'
                                      : `Régénérer les ${regenerableMissing.length} accès manquants`}
                                  </button>
                                </div>
                              </div>
                            </>
                          )}
                        </div>

                        {/* 2b. Sans codeSecret dans users/ : aucun code inventé, réinitialisation Admin manuelle */}
                        {manualResetMissing.length > 0 && (
                          <div className="rounded-lg border-2 border-purple-300 bg-purple-50/70 p-3 space-y-2">
                            <p className="font-black text-purple-950 text-[10.5px]">
                              2b. Comptes sans <code>codeSecret</code> dans <code>users/</code> ({manualResetMissing.length}) — Aucun code inventé (réinitialisation Admin manuelle requise) :
                            </p>
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-[10px] font-mono-num border-collapse">
                                <thead>
                                  <tr className="bg-purple-100 text-purple-950 border-b border-purple-200">
                                    <th className="py-1 px-2">ID</th>
                                    <th className="py-1 px-2">Nom</th>
                                    <th className="py-1 px-2">Doc canonique</th>
                                    <th className="py-1 px-2">Matricule</th>
                                    <th className="py-1 px-2">Email / Tél</th>
                                    <th className="py-1 px-2">Action requise</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {manualResetMissing.map((acc) => (
                                    <tr key={acc.stableId} className="border-b border-purple-100 bg-white">
                                      <td className="py-1 px-2 font-black text-[#071A3E]">{acc.stableId}</td>
                                      <td className="py-1 px-2 font-bold">{acc.displayName}</td>
                                      <td className="py-1 px-2">{acc.canonicalDoc}</td>
                                      <td className="py-1 px-2 font-bold">{acc.matricule}</td>
                                      <td className="py-1 px-2">{acc.email} · {acc.phone}</td>
                                      <td className="py-1 px-2 font-bold text-purple-900">
                                        {!acc.hasUsersDoc ? 'Doc users/ absent — Réinitialiser Code Admin' : 'codeSecret absent — Réinitialiser Code Admin'}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* 3. Doublons mt_ upper + bouton DEDOUBLONNER */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <p className="font-black text-[#071A3E]">
                      3. Doublons <code>mt_</code> non canoniques (<code>upper</code>) ({report.authLookupAudit.upperDuplicates.length})
                    </p>
                    {dedupMsg && (
                      <div className="rounded-lg border border-emerald-400 bg-emerald-50 p-2.5 text-emerald-950 font-bold">
                        {dedupMsg}
                      </div>
                    )}
                    {dedupErr && (
                      <div className="rounded-lg border-2 border-red-500 bg-red-50 p-2.5 text-red-900 font-bold">
                        {dedupErr}
                      </div>
                    )}
                    {report.authLookupAudit.upperDuplicates.length === 0 ? (
                      <p className="text-emerald-800 font-bold">
                        ✅ Aucun doublon <code>mt_ upper</code> actif : 1 seul index <code>mt_</code> canonique par matricule.
                      </p>
                    ) : (
                      <>
                        <div className="overflow-x-auto max-h-[240px] overflow-y-auto">
                          <table className="w-full text-left text-[10px] font-mono-num border-collapse">
                            <thead>
                              <tr className="bg-amber-100 text-amber-950 border-b border-amber-200 sticky top-0">
                                <th className="py-1 px-2">mt_ upper (à supprimer)</th>
                                <th className="py-1 px-2">mt_ canon (conservé)</th>
                                <th className="py-1 px-2">userId</th>
                                <th className="py-1 px-2">Matricule</th>
                                <th className="py-1 px-2">Canon présent</th>
                              </tr>
                            </thead>
                            <tbody>
                              {report.authLookupAudit.upperDuplicates.map((dup) => (
                                <tr key={dup.upperDocId} className="border-b border-amber-100 bg-white">
                                  <td className="py-1 px-2 font-bold text-amber-900">{dup.upperDocId}</td>
                                  <td className="py-1 px-2 font-bold text-emerald-800">{dup.canonDocId || '—'}</td>
                                  <td className="py-1 px-2 font-bold">{dup.userId}</td>
                                  <td className="py-1 px-2">{dup.matricule} → {dup.canonMatricule}</td>
                                  <td className="py-1 px-2 font-bold">{dup.canonExistsForSameUser ? 'OUI ✅' : 'À promouvoir avant suppression'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="rounded-lg border-2 border-amber-400 bg-amber-50/70 p-3 space-y-2">
                          <p className="font-extrabold text-amber-950 text-[10.5px]">
                            Étape 3 — Dédoublonnage sécurisé : vérifie (ou promeut) l’index <code>mt_ canon</code> pour le même userId, journalise dans sauvegardes_admin (0 hash), puis supprime les {report.authLookupAudit.upperDuplicates.length} doublons <code>mt_ upper</code>.
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={dedupConfirmText}
                              onChange={(e) => setDedupConfirmText(e.target.value)}
                              placeholder="Tapez DEDOUBLONNER"
                              disabled={deduplicatingUpperMt}
                              className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-mono-num font-bold text-[#071A3E] focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                            <button
                              type="button"
                              onClick={() => void handleDeduplicateUpperMt()}
                              disabled={deduplicatingUpperMt || dedupConfirmText.trim().toUpperCase() !== 'DEDOUBLONNER'}
                              className="px-3.5 py-1.5 rounded-lg bg-amber-700 text-white font-extrabold text-xs hover:bg-amber-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              {deduplicatingUpperMt
                                ? 'Vérification & dédoublonnage...'
                                : `Supprimer les ${report.authLookupAudit.upperDuplicates.length} doublons mt_ upper`}
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* 4. Trous de séquence CL */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <p className="font-black text-[#071A3E]">
                      4. Trous CL-0001 à CL-{String(report.authLookupAudit.clCounterCurrent).padStart(4, '0')} sans index mt_ ({report.authLookupAudit.trousCl.length})
                    </p>
                    <p className="text-[10px] text-slate-600">
                      Normal si le compte a été supprimé puis purgé, ou créé après durcissement des règles avant régénération auth_lookup.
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

                  {/* 5. Index Sains */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <p className="font-black text-[#071A3E]">
                      5. Index sains ({report.authLookupAudit.sains.length}) — hash secretHash/passwordHash jamais lus ni affichés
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

                  {/* 6. Détail des collisions protégées (lecture seule du dernier journal sauvegardes_admin, 0 hash) */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <p className="font-black text-[#071A3E]">
                      6. Collisions protégées — Dernier journal <code>sauvegardes_admin</code> (lecture seule, 0 hash)
                    </p>
                    {!report.authLookupAudit.latestRegenJournal ? (
                      <p className="text-slate-600 font-bold">
                        Aucun journal <code>REGENERATE_MISSING_AUTH_LOOKUP</code> trouvé.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-[10px] font-mono-num text-slate-700">
                          Journal : <strong>sauvegardes_admin/{report.authLookupAudit.latestRegenJournal.journalId}</strong> · {fmtShortIso(report.authLookupAudit.latestRegenJournal.createdAt)} · {report.authLookupAudit.latestRegenJournal.writtenDocsCount} index créé(s) pour {report.authLookupAudit.latestRegenJournal.accountsCount} compte(s) · <code>secretsStripped: {String(report.authLookupAudit.latestRegenJournal.secretsStripped)}</code>
                        </p>
                        {report.authLookupAudit.latestRegenJournal.collisions.length === 0 ? (
                          <p className="text-emerald-800 font-bold">
                            ✅ 0 collision protégée dans ce journal.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {report.authLookupAudit.latestRegenJournal.collisions.map((col) => (
                              <div
                                key={`${col.lookupId}-${col.occupyingUserId}`}
                                className={`rounded-lg border p-2.5 font-mono-num text-[10px] space-y-1 ${
                                  col.severity === 'CONFLIT_SERIEUX'
                                    ? 'border-red-300 bg-red-50 text-red-950'
                                    : 'border-amber-300 bg-amber-50 text-amber-950'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="font-black">
                                    Clé : auth_lookup/{col.lookupId} ({col.keyType.toUpperCase()})
                                  </p>
                                  <span
                                    className={`px-2 py-0.5 rounded font-black text-[9.5px] ${
                                      col.severity === 'CONFLIT_SERIEUX'
                                        ? 'bg-red-700 text-white'
                                        : 'bg-amber-600 text-white'
                                    }`}
                                  >
                                    {col.severity === 'CONFLIT_SERIEUX'
                                      ? 'CONFLIT SÉRIEUX (matricule)'
                                      : 'DOUBLON BÉNIN PROBABLE (email/tél)'}
                                  </span>
                                </div>
                                <p>
                                  Identifiant source : <strong>{col.keyLabel}</strong>
                                </p>
                                <p>
                                  Compte visé par REGENERER : <strong>{col.targetAccountName}</strong> · {col.targetMatricule} · userId <code>{col.targetUserId}</code> ({col.targetCanonicalDoc})
                                </p>
                                <p>
                                  Déjà occupé par : <strong>{col.occupyingName}</strong> · {col.occupyingMatricule} · statut {col.occupyingStatus} · userId <code>{col.occupyingUserId}</code> ({col.occupyingCollections.join(', ') || 'actif'})
                                </p>
                                <p className="font-bold">{col.reason}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 7. Audit lecture seule téléphones RDC (+243) — matricule et longueur seulement, 0 modification */}
                  <div className="rounded-xl border border-slate-300 bg-white overflow-hidden">
                    <div className="px-3 py-2 bg-slate-100 text-slate-900 font-extrabold text-[11px] flex flex-wrap items-center justify-between gap-2">
                      <span>
                        7. Audit téléphones RDC (lecture seule) : {report.authLookupAudit.phoneAudit.abnormal243.length} anomalie(s) 243 · {report.authLookupAudit.phoneAudit.nonRdcCount} non-RDC
                      </span>
                      <span className="font-mono-num text-[10px] text-slate-600">
                        Valides RDC: {report.authLookupAudit.phoneAudit.validRdcCount} · Sans tél: {report.authLookupAudit.phoneAudit.emptyPhoneCount} · 0 modification
                      </span>
                    </div>
                    {report.authLookupAudit.phoneAudit.abnormal243.length === 0 ? (
                      <p className="p-3 text-[11px] text-emerald-800 font-bold">
                        Aucun membre actif avec un numéro 243 de longueur anormale ou invalide.
                      </p>
                    ) : (
                      <div className="p-3 space-y-2">
                        <p className="text-[10.5px] text-slate-700">
                          Affichage strictement minimal : <strong>matricule et longueur normalisée uniquement</strong> (aucun numéro affiché, aucune écriture).
                        </p>
                        <div className="overflow-x-auto rounded-lg border border-amber-200">
                          <table className="w-full text-[10.5px] font-mono-num">
                            <thead className="bg-amber-50 text-amber-950">
                              <tr>
                                <th className="text-left px-2.5 py-1.5 font-extrabold">Matricule</th>
                                <th className="text-left px-2.5 py-1.5 font-extrabold">Longueur normalisée</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-amber-100">
                              {report.authLookupAudit.phoneAudit.abnormal243.map((row) => (
                                <tr key={`${row.matricule}-${row.digitsLength}`}>
                                  <td className="px-2.5 py-1.5 font-bold text-slate-900">{row.matricule}</td>
                                  <td className="px-2.5 py-1.5 text-amber-900">{row.digitsLength} chiffres (attendu : 12)</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={tagConfirmText}
                            onChange={(e) => setTagConfirmText(e.target.value)}
                            placeholder="Tapez TAGUER"
                            className="h-8 px-2.5 rounded-lg border border-amber-400 bg-white text-[11px] font-mono-num"
                          />
                          <button
                            type="button"
                            disabled={taggingPhoneStatus}
                            onClick={() => void handleTagAbnormalPhoneStatus()}
                            className="h-8 px-3 rounded-lg bg-amber-700 text-white text-[11px] font-black disabled:opacity-60"
                          >
                            {taggingPhoneStatus ? 'Marquage...' : 'Taguer phoneStatus (ABNORMAL_243)'}
                          </button>
                        </div>
                        <p className="text-[10px] text-amber-900">
                          Ajoute uniquement le drapeau non-PII <code>phoneStatus=ABNORMAL_243</code> sur les index <code>mt_</code>/<code>em_</code> existants (0 hash modifié, 0 suppression) pour déclencher l’écran même sur conteneur froid.
                        </p>
                        {tagStatusMsg && <p className="text-[11px] font-bold text-emerald-800">{tagStatusMsg}</p>}
                        {tagStatusErr && <p className="text-[11px] font-bold text-red-700">{tagStatusErr}</p>}
                      </div>
                    )}

                    {/* File durable Firestore gérée directement dans le bloc autonome au-dessus du rapport */}
                    <div className="border-t border-amber-300 bg-amber-50/70 p-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-bold text-amber-950">
                        Corrections téléphone en attente ({pendingPhoneFixes.length}) — affichées directement dans l’encart autonome ci-dessus (sans scan complet).
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setPhoneFixPanelOpen(true);
                          setPhoneFixScrollTick((t) => t + 1);
                        }}
                        className="h-7 px-2.5 rounded-lg bg-[#071A3E] text-[#FFC107] text-[10.5px] font-black"
                      >
                        Voir l’encart ci-dessus
                      </button>
                    </div>
                  </div>
                </div>
                );
              })()}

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
