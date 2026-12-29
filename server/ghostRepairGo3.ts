import { BOSS_UID } from '../shared/boss.ts';
import { normalizeLoginIdentifierPhone } from '../shared/phoneValidation.ts';
import { SEED_UTILISATEURS_IDS, SEED_UTILISATEURS_ID_SET } from '../shared/seedUsers.ts';
import {
  firestoreCommitWithServiceAccount,
  firestoreGetDocumentWithServiceAccount,
  firestoreListCollectionPageWithServiceAccount,
  type FirestoreRestDocument,
} from './firebaseServiceAccount.ts';
import {
  BENYAMIN_USER_ID,
  JEREMIE_CL0003_USER_ID,
  MAGUY_USER_ID,
} from './ghostRepair.ts';
import {
  hashLookupKey,
  normalizeCodeLoginId,
  readServerFirebaseConfig,
} from './serverContext.ts';
import { canonicalMatriculeCompareKey } from './store.ts';

export type GhostGo3ActionId =
  | 'GO3_1_DELETE_TEST_BOSS_CL0021'
  | 'GO3_2_DELETE_TESTS_CL0001'
  | 'GO3_3_MERGE_MULUMBA'
  | 'GO3_4_DELETE_SEED_UTILISATEURS';

export const ALLOWED_GHOST_GO3_ACTIONS: readonly GhostGo3ActionId[] = [
  'GO3_1_DELETE_TEST_BOSS_CL0021',
  'GO3_2_DELETE_TESTS_CL0001',
  'GO3_3_MERGE_MULUMBA',
  'GO3_4_DELETE_SEED_UTILISATEURS',
] as const;

export const TEST_BOSS_CL0021_REMOVE_ID = 'usr-1798535671224-f1ca';
export const TEST_BOSS_CL0021_MATRICULE = 'NAYO-CL-0021';
export const TEST_BOSS_CL0022_KEEP_ID = 'usr-1798540381749-b909';
export const TEST_BOSS_CL0022_MATRICULE = 'NAYO-CL-0022';

export const TEST_VERIF_REMOVE_ID = 'usr-1798029294111-d906';
export const JEREMIE_6656_REMOVE_ID = 'usr-1798142300115-c256';

export const MULUMBA_KEEP_ID = 'usr-1797857368891-792a';
export const MULUMBA_REMOVE_ID = 'ZyrJShSccQS65p2wyqia';

export const PROTECTED_ACCOUNT_IDS: ReadonlySet<string> = new Set([
  'usr-admin-owner',
  BENYAMIN_USER_ID,
  JEREMIE_CL0003_USER_ID,
  MAGUY_USER_ID,
  TEST_BOSS_CL0022_KEEP_ID,
  MULUMBA_KEEP_ID,
]);

const MULUMBA_REF_COLLECTIONS = [
  { id: 'demandes', label: 'Devis / Demandes' },
  { id: 'paiements_recus', label: 'Paiements reçus' },
  { id: 'abonnements', label: 'Abonnements / Factures' },
  { id: 'reclamations', label: 'Réclamations' },
  { id: 'alertes_sos', label: 'Alertes SOS' },
  { id: 'verifications_identite', label: 'Vérifications identité' },
] as const;

const REF_SCAN_PAGE_SIZE = 50;
const REF_SCAN_MAX_PAGES = 3;

export interface GhostGo3Operation {
  action: GhostGo3ActionId;
  opType:
    | 'DELETE_DOC'
    | 'DELETE_INDEX_IF_OWNED'
    | 'CREATE_DOC_COPY'
    | 'REPOINT_INDEX'
    | 'KEEP_PROTECTED'
    | 'SKIP_ABSENT'
    | 'SKIP_ALREADY_OK'
    | 'BLOCKED';
  path: string;
  precondition: string;
  detail: string;
  targetOwnerId?: string | null;
}

export interface MulumbaReferenceCheckItem {
  collection: string;
  label: string;
  docsScanned: number;
  truncated: boolean;
  oldIdHits: string[];
  keepIdHits: string[];
  error?: string;
}

export interface MulumbaMergePlan {
  keepId: string;
  removeId: string;
  rationale: string;
  keepUsersExists: boolean;
  keepUtilisateursExists: boolean;
  removeUsersExists: boolean;
  removeUtilisateursExists: boolean;
  matricule: string | null;
  maskedPhone: string;
  phIndexPath: string | null;
  phOwnerBefore: string | null;
  phAction: 'KEEP_ON_TARGET' | 'REPOINT_TO_KEEP' | 'MISSING' | 'CONFLICT_OTHER';
  mtIndexPaths: Array<{ path: string; ownerBefore: string | null; action: 'KEEP_ON_TARGET' | 'REPOINT_TO_KEEP' | 'MISSING' | 'CONFLICT_OTHER' }>;
  references: MulumbaReferenceCheckItem[];
  hasBlockingOldIdRefs: boolean;
}

export interface SeedCleanupSummary {
  expectedSeedCount: number;
  presentInUtilisateursCount: number;
  absentInUtilisateursCount: number;
  publicCollectionsProtected: readonly string[];
  antiReinjectionActive: boolean;
  antiReinjectionTargets: readonly string[];
  seedIds: readonly string[];
}

export interface GhostGo3Report {
  ok: boolean;
  mode: 'dry-run' | 'executed';
  databaseId: string;
  executionLockedReason: string | null;
  snapshotId: string | null;
  snapshotWritten: boolean;
  executedAt: string;
  readsCount: number;
  summary: {
    plannedDeletes: number;
    plannedCopies: number;
    plannedRepoints: number;
    appliedWrites: number;
    skippedOrProtected: number;
    blocked: number;
  };
  operations: GhostGo3Operation[];
  mulumbaPlan: MulumbaMergePlan | null;
  seedSummary: SeedCleanupSummary | null;
  error?: string;
}

function getDocIdFromName(name: string): string {
  const parts = String(name || '').split('/');
  return parts[parts.length - 1] || '';
}

function getStr(fields: Record<string, unknown> | undefined, key: string): string {
  if (!fields || !fields[key] || typeof fields[key] !== 'object') return '';
  const f = fields[key] as { stringValue?: unknown };
  return typeof f.stringValue === 'string' ? f.stringValue.trim() : '';
}

function maskLast4(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '—';
  return digits.length <= 4 ? `***${digits}` : `***${digits.slice(-4)}`;
}

function findStringMatchesInFirestoreValue(val: unknown, targets: Set<string>): string[] {
  const hits = new Set<string>();
  const walk = (node: unknown, depth: number) => {
    if (!node || typeof node !== 'object' || depth > 5) return;
    const obj = node as Record<string, unknown>;
    if (typeof obj.stringValue === 'string') {
      const s = obj.stringValue.trim();
      if (targets.has(s)) hits.add(s);
      return;
    }
    if (obj.mapValue && typeof obj.mapValue === 'object') {
      const fields = (obj.mapValue as { fields?: Record<string, unknown> }).fields;
      if (fields && typeof fields === 'object') {
        for (const v of Object.values(fields)) walk(v, depth + 1);
      }
      return;
    }
    if (obj.arrayValue && typeof obj.arrayValue === 'object') {
      const values = (obj.arrayValue as { values?: unknown[] }).values;
      if (Array.isArray(values)) {
        for (const v of values) walk(v, depth + 1);
      }
    }
  };
  walk(val, 0);
  return Array.from(hits);
}

function buildSafeUserCopyFields(
  sourceFields: Record<string, unknown>,
  keepId: string,
  nowIso: string
): Record<string, unknown> {
  const blockedRawSecretKeys = new Set(['codeSecret', 'secretCode', 'password', 'plainCode']);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(sourceFields)) {
    if (blockedRawSecretKeys.has(k)) continue;
    out[k] = v;
  }
  out.id = { stringValue: keepId };
  out.mergedFromUserId = { stringValue: MULUMBA_REMOVE_ID };
  out.mergedAt = { stringValue: nowIso };
  out.updatedAt = { stringValue: nowIso };
  return out;
}

function toSnapshotEntries(
  entries: Array<{
    path: string;
    exists: boolean;
    matricule: string | null;
    ownerUserId: string | null;
    role: string | null;
    maskedPhone: string | null;
  }>
): Record<string, unknown> {
  return {
    arrayValue: {
      values: entries.map((e) => ({
        mapValue: {
          fields: {
            path: { stringValue: e.path },
            exists: { booleanValue: e.exists },
            matricule: { stringValue: e.matricule || '' },
            ownerUserId: { stringValue: e.ownerUserId || '' },
            role: { stringValue: e.role || '' },
            maskedPhone: { stringValue: e.maskedPhone || '—' },
          },
        },
      })),
    },
  };
}

export async function runGhostCleanupGo3(params: {
  dryRun: boolean;
  confirmGo3Execution?: boolean;
  actions: GhostGo3ActionId[];
  executedBy: string;
}): Promise<GhostGo3Report> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    throw new Error('Configuration projet Firebase manquante sur le serveur.');
  }

  // Verrou Boss strict : tant que confirmGo3Execution !== true, toute exécution reste forcée en dry-run.
  const effectiveDryRun = params.dryRun || params.confirmGo3Execution !== true;
  const executionLockedReason =
    !params.dryRun && params.confirmGo3Execution !== true
      ? 'Validation explicite du Boss requise (confirmGo3Execution: true) avant toute suppression GO 3.'
      : null;

  const nowIso = new Date().toISOString();
  const docRoot = `projects/${fbCfg.projectId}/databases/${fbCfg.databaseId}/documents`;

  const run1 = params.actions.includes('GO3_1_DELETE_TEST_BOSS_CL0021');
  const run2 = params.actions.includes('GO3_2_DELETE_TESTS_CL0001');
  const run3 = params.actions.includes('GO3_3_MERGE_MULUMBA');
  const run4 = params.actions.includes('GO3_4_DELETE_SEED_UTILISATEURS');

  let readsCount = 0;
  const getDoc = async (collectionId: string, documentId: string): Promise<FirestoreRestDocument | null> => {
    readsCount += 1;
    const res = await firestoreGetDocumentWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      collectionId,
      documentId,
    });
    if (!res.ok) {
      throw new Error(res.message || `Erreur GET ${collectionId}/${documentId} (${res.code})`);
    }
    return res.exists ? res.document : null;
  };

  const operations: GhostGo3Operation[] = [];
  const writes: Array<Record<string, unknown>> = [];
  const snapshotBeforeEntries: Array<{
    path: string;
    exists: boolean;
    matricule: string | null;
    ownerUserId: string | null;
    role: string | null;
    maskedPhone: string | null;
  }> = [];

  const recordSnap = (path: string, doc: FirestoreRestDocument | null, fallbackOwner?: string | null) => {
    const rawPhone = getStr(doc?.fields, 'phone') || getStr(doc?.fields, 'telephone');
    snapshotBeforeEntries.push({
      path,
      exists: Boolean(doc),
      matricule: doc ? getStr(doc.fields, 'matricule') || null : null,
      ownerUserId: doc ? getStr(doc.fields, 'userId') || fallbackOwner || null : null,
      role: doc ? getStr(doc.fields, 'role').toUpperCase() || null : null,
      maskedPhone: rawPhone ? maskLast4(rawPhone) : null,
    });
  };

  // Identifiants protégés absolus (Benyamin CL-0001, TEST BOSS CL-0022, Jérémie CL-0003, Maguy, Boss Admin, Mulumba keep)
  const cl1CanonId = hashLookupKey('mt', 'NAYO-CL-1');
  const cl1PadId = hashLookupKey('mt', 'NAYO-CL-0001');
  const cl22CanonId = hashLookupKey('mt', canonicalMatriculeCompareKey(TEST_BOSS_CL0022_MATRICULE));
  const cl22PadId = hashLookupKey('mt', normalizeCodeLoginId(TEST_BOSS_CL0022_MATRICULE));
  const guardedLookupIds = new Set<string>([cl1CanonId, cl1PadId, cl22CanonId, cl22PadId]);

  const queueOwnedLookupDelete = (
    action: GhostGo3ActionId,
    lookupId: string,
    doc: FirestoreRestDocument | null,
    expectedOwnerId: string,
    label: string
  ) => {
    if (!doc) {
      operations.push({
        action,
        opType: 'SKIP_ABSENT',
        path: `auth_lookup/${lookupId}`,
        precondition: `userId == ${expectedOwnerId}`,
        detail: `${label} absent.`,
      });
      return;
    }
    const owner = getStr(doc.fields, 'userId');
    if (guardedLookupIds.has(lookupId) || PROTECTED_ACCOUNT_IDS.has(owner)) {
      operations.push({
        action,
        opType: 'KEEP_PROTECTED',
        path: `auth_lookup/${lookupId}`,
        precondition: 'index protégé',
        detail: `${label} protégé (appartient à ${owner || 'compte protégé'}) — intouché.`,
        targetOwnerId: owner || null,
      });
      return;
    }
    if (owner !== expectedOwnerId) {
      operations.push({
        action,
        opType: 'KEEP_PROTECTED',
        path: `auth_lookup/${lookupId}`,
        precondition: `userId == ${expectedOwnerId}`,
        detail: `${label} conservé : appartient à ${owner || 'un autre compte'} (pas à ${expectedOwnerId}).`,
        targetOwnerId: owner || null,
      });
      return;
    }
    recordSnap(`auth_lookup/${lookupId}`, doc, owner);
    writes.push({
      delete: `${docRoot}/auth_lookup/${encodeURIComponent(lookupId)}`,
      currentDocument: { exists: true },
    });
    operations.push({
      action,
      opType: 'DELETE_INDEX_IF_OWNED',
      path: `auth_lookup/${lookupId}`,
      precondition: `exists: true & userId == ${expectedOwnerId}`,
      detail: `Supprimer ${label} pointant vers ${expectedOwnerId}.`,
      targetOwnerId: owner,
    });
  };

  // =========================================================================
  // 3.1 TEST BOSS CL-0021 (supprimer) vs CL-0022 (garder + ph_)
  // =========================================================================
  if (run1) {
    const cl21CanonId = hashLookupKey('mt', canonicalMatriculeCompareKey(TEST_BOSS_CL0021_MATRICULE));
    const cl21PadId = hashLookupKey('mt', normalizeCodeLoginId(TEST_BOSS_CL0021_MATRICULE));

    const [u21, ut21, mt21Canon, mt21Pad, u22, ut22, mt22Canon, mt22Pad] = await Promise.all([
      getDoc('users', TEST_BOSS_CL0021_REMOVE_ID),
      getDoc('utilisateurs', TEST_BOSS_CL0021_REMOVE_ID),
      getDoc('auth_lookup', cl21CanonId),
      getDoc('auth_lookup', cl21PadId),
      getDoc('users', TEST_BOSS_CL0022_KEEP_ID),
      getDoc('utilisateurs', TEST_BOSS_CL0022_KEEP_ID),
      getDoc('auth_lookup', cl22CanonId),
      getDoc('auth_lookup', cl22PadId),
    ]);

    for (const [col, doc] of [
      ['users', u21],
      ['utilisateurs', ut21],
    ] as const) {
      if (doc) {
        recordSnap(`${col}/${TEST_BOSS_CL0021_REMOVE_ID}`, doc, TEST_BOSS_CL0021_REMOVE_ID);
        writes.push({
          delete: `${docRoot}/${col}/${encodeURIComponent(TEST_BOSS_CL0021_REMOVE_ID)}`,
          currentDocument: { exists: true },
        });
        operations.push({
          action: 'GO3_1_DELETE_TEST_BOSS_CL0021',
          opType: 'DELETE_DOC',
          path: `${col}/${TEST_BOSS_CL0021_REMOVE_ID}`,
          precondition: 'exists: true',
          detail: `Supprimer TEST BOSS CL-0021 (${col}/).`,
          targetOwnerId: TEST_BOSS_CL0021_REMOVE_ID,
        });
      } else {
        operations.push({
          action: 'GO3_1_DELETE_TEST_BOSS_CL0021',
          opType: 'SKIP_ABSENT',
          path: `${col}/${TEST_BOSS_CL0021_REMOVE_ID}`,
          precondition: 'exists: true',
          detail: `Déjà absent de ${col}/.`,
        });
      }
    }

    queueOwnedLookupDelete('GO3_1_DELETE_TEST_BOSS_CL0021', cl21CanonId, mt21Canon, TEST_BOSS_CL0021_REMOVE_ID, 'mt_ NAYO-CL-21');
    queueOwnedLookupDelete('GO3_1_DELETE_TEST_BOSS_CL0021', cl21PadId, mt21Pad, TEST_BOSS_CL0021_REMOVE_ID, 'mt_ NAYO-CL-0021');

    // Vérifier CL-0022 et son ph_ (strictement gardés)
    const phone22 =
      getStr(u22?.fields, 'phone') ||
      getStr(u22?.fields, 'telephone') ||
      getStr(ut22?.fields, 'phone') ||
      getStr(ut22?.fields, 'telephone');
    const phone22Norm = phone22 ? normalizeLoginIdentifierPhone(phone22) : null;
    const ph22Id = phone22Norm?.isPhone && phone22Norm.lookupPhoneDigits ? hashLookupKey('ph', phone22Norm.lookupPhoneDigits) : '';
    const ph22Doc = ph22Id ? await getDoc('auth_lookup', ph22Id) : null;
    if (ph22Id) guardedLookupIds.add(ph22Id);

    operations.push({
      action: 'GO3_1_DELETE_TEST_BOSS_CL0021',
      opType: 'KEEP_PROTECTED',
      path: `users/${TEST_BOSS_CL0022_KEEP_ID}`,
      precondition: 'gardé',
      detail: `CL-0022 conservé (users: ${u22 ? '✓' : '✗'}, utilisateurs: ${ut22 ? '✓' : '✗'}, mt_ canon: ${mt22Canon ? '✓' : '✗'}, mt_ paddé: ${mt22Pad ? '✓' : '✗'}).`,
      targetOwnerId: TEST_BOSS_CL0022_KEEP_ID,
    });
    if (ph22Id) {
      const phOwner = getStr(ph22Doc?.fields, 'userId');
      operations.push({
        action: 'GO3_1_DELETE_TEST_BOSS_CL0021',
        opType: phOwner === TEST_BOSS_CL0022_KEEP_ID ? 'KEEP_PROTECTED' : 'BLOCKED',
        path: `auth_lookup/${ph22Id}`,
        precondition: `ph_ gardé sur ${TEST_BOSS_CL0022_KEEP_ID}`,
        detail:
          phOwner === TEST_BOSS_CL0022_KEEP_ID
            ? `Index ph_ (${maskLast4(phone22)}) conservé sur CL-0022.`
            : `Attention : ph_ (${maskLast4(phone22)}) pointe vers ${phOwner || 'absent'} au lieu de CL-0022.`,
        targetOwnerId: phOwner || null,
      });
    }
  }

  // =========================================================================
  // 3.2 Supprimer Test Verif Inscription & JEREMIE ***6656 (garde-fou Benyamin CL-0001)
  // =========================================================================
  if (run2) {
    const targets = [
      { id: TEST_VERIF_REMOVE_ID, label: 'Test Verif Inscription' },
      { id: JEREMIE_6656_REMOVE_ID, label: 'JEREMIE DIMBELE ***6656' },
    ];
    const [cl1CanonDoc, cl1PadDoc] = await Promise.all([
      getDoc('auth_lookup', cl1CanonId),
      getDoc('auth_lookup', cl1PadId),
    ]);

    for (const target of targets) {
      const [uDoc, utDoc] = await Promise.all([
        getDoc('users', target.id),
        getDoc('utilisateurs', target.id),
      ]);
      for (const [col, doc] of [
        ['users', uDoc],
        ['utilisateurs', utDoc],
      ] as const) {
        if (doc) {
          recordSnap(`${col}/${target.id}`, doc, target.id);
          writes.push({
            delete: `${docRoot}/${col}/${encodeURIComponent(target.id)}`,
            currentDocument: { exists: true },
          });
          operations.push({
            action: 'GO3_2_DELETE_TESTS_CL0001',
            opType: 'DELETE_DOC',
            path: `${col}/${target.id}`,
            precondition: 'exists: true',
            detail: `Supprimer ${target.label} (${col}/).`,
            targetOwnerId: target.id,
          });
        } else {
          operations.push({
            action: 'GO3_2_DELETE_TESTS_CL0001',
            opType: 'SKIP_ABSENT',
            path: `${col}/${target.id}`,
            precondition: 'exists: true',
            detail: `${target.label} absent de ${col}/.`,
          });
        }
      }

      const rawPhone =
        getStr(uDoc?.fields, 'phone') ||
        getStr(uDoc?.fields, 'telephone') ||
        getStr(utDoc?.fields, 'phone') ||
        getStr(utDoc?.fields, 'telephone');
      const phoneNorm = rawPhone ? normalizeLoginIdentifierPhone(rawPhone) : null;
      if (phoneNorm?.isPhone && phoneNorm.lookupPhoneDigits) {
        const phId = hashLookupKey('ph', phoneNorm.lookupPhoneDigits);
        const phDoc = await getDoc('auth_lookup', phId);
        queueOwnedLookupDelete('GO3_2_DELETE_TESTS_CL0001', phId, phDoc, target.id, `ph_ ${target.label} (${maskLast4(rawPhone)})`);
      }

      const rawEmail = (getStr(uDoc?.fields, 'email') || getStr(utDoc?.fields, 'email')).toLowerCase();
      if (rawEmail && rawEmail.includes('@')) {
        const emId = hashLookupKey('em', rawEmail);
        const emDoc = await getDoc('auth_lookup', emId);
        queueOwnedLookupDelete('GO3_2_DELETE_TESTS_CL0001', emId, emDoc, target.id, `em_ ${target.label}`);
      }
    }

    // Contrôle explicite Benyamin CL-0001 intouché
    operations.push({
      action: 'GO3_2_DELETE_TESTS_CL0001',
      opType: 'KEEP_PROTECTED',
      path: `auth_lookup/${cl1CanonId}`,
      precondition: 'Benyamin CL-0001 protégé',
      detail: `Index mt_ NAYO-CL-1 protégé (userId : ${getStr(cl1CanonDoc?.fields, 'userId') || 'absent'}). Jamais touché.`,
      targetOwnerId: getStr(cl1CanonDoc?.fields, 'userId') || null,
    });
    operations.push({
      action: 'GO3_2_DELETE_TESTS_CL0001',
      opType: 'KEEP_PROTECTED',
      path: `auth_lookup/${cl1PadId}`,
      precondition: 'Benyamin CL-0001 protégé',
      detail: `Index mt_ NAYO-CL-0001 protégé (userId : ${getStr(cl1PadDoc?.fields, 'userId') || 'absent'}). Jamais touché.`,
      targetOwnerId: getStr(cl1PadDoc?.fields, 'userId') || null,
    });
  }

  // =========================================================================
  // 3.3 Mulumba ***5787 : proposition de fusion exacte + contrôle références
  // =========================================================================
  let mulumbaPlan: MulumbaMergePlan | null = null;
  if (run3) {
    const [keepUsersDoc, keepUtilDoc, remUsersDoc, remUtilDoc] = await Promise.all([
      getDoc('users', MULUMBA_KEEP_ID),
      getDoc('utilisateurs', MULUMBA_KEEP_ID),
      getDoc('users', MULUMBA_REMOVE_ID),
      getDoc('utilisateurs', MULUMBA_REMOVE_ID),
    ]);

    const matricule =
      getStr(keepUtilDoc?.fields, 'matricule') ||
      getStr(remUsersDoc?.fields, 'matricule') ||
      getStr(keepUsersDoc?.fields, 'matricule') ||
      getStr(remUtilDoc?.fields, 'matricule') ||
      null;
    const rawPhone =
      getStr(keepUtilDoc?.fields, 'phone') ||
      getStr(keepUtilDoc?.fields, 'telephone') ||
      getStr(remUsersDoc?.fields, 'phone') ||
      getStr(remUsersDoc?.fields, 'telephone') ||
      getStr(keepUsersDoc?.fields, 'phone') ||
      '';
    const maskedPhone = maskLast4(rawPhone);
    const phoneNorm = rawPhone ? normalizeLoginIdentifierPhone(rawPhone) : null;
    const phId = phoneNorm?.isPhone && phoneNorm.lookupPhoneDigits ? hashLookupKey('ph', phoneNorm.lookupPhoneDigits) : '';
    const phDoc = phId ? await getDoc('auth_lookup', phId) : null;
    const phOwnerBefore = phDoc ? getStr(phDoc.fields, 'userId') || null : null;

    let phAction: MulumbaMergePlan['phAction'] = 'MISSING';
    if (phDoc) {
      if (phOwnerBefore === MULUMBA_KEEP_ID) phAction = 'KEEP_ON_TARGET';
      else if (phOwnerBefore === MULUMBA_REMOVE_ID) phAction = 'REPOINT_TO_KEEP';
      else phAction = 'CONFLICT_OTHER';
    }

    const mtCandidates = matricule
      ? Array.from(new Set([canonicalMatriculeCompareKey(matricule), normalizeCodeLoginId(matricule)].filter(Boolean)))
      : [];
    const mtIndexPaths: MulumbaMergePlan['mtIndexPaths'] = [];
    for (const key of mtCandidates) {
      const mtId = hashLookupKey('mt', key);
      const mtDoc = await getDoc('auth_lookup', mtId);
      const ownerBefore = mtDoc ? getStr(mtDoc.fields, 'userId') || null : null;
      let action: 'KEEP_ON_TARGET' | 'REPOINT_TO_KEEP' | 'MISSING' | 'CONFLICT_OTHER' = 'MISSING';
      if (mtDoc) {
        if (ownerBefore === MULUMBA_KEEP_ID) action = 'KEEP_ON_TARGET';
        else if (ownerBefore === MULUMBA_REMOVE_ID) action = 'REPOINT_TO_KEEP';
        else action = 'CONFLICT_OTHER';
      }
      mtIndexPaths.push({ path: `auth_lookup/${mtId}`, ownerBefore, action });

      if (action === 'REPOINT_TO_KEEP') {
        recordSnap(`auth_lookup/${mtId}`, mtDoc, ownerBefore);
        writes.push({
          update: {
            name: `${docRoot}/auth_lookup/${encodeURIComponent(mtId)}`,
            fields: {
              userId: { stringValue: MULUMBA_KEEP_ID },
              updatedAt: { stringValue: nowIso },
            },
          },
          updateMask: { fieldPaths: ['userId', 'updatedAt'] },
          currentDocument: { exists: true },
        });
        operations.push({
          action: 'GO3_3_MERGE_MULUMBA',
          opType: 'REPOINT_INDEX',
          path: `auth_lookup/${mtId}`,
          precondition: `exists: true & userId == ${MULUMBA_REMOVE_ID}`,
          detail: `Repointer mt_ (${key}) de ${MULUMBA_REMOVE_ID} → ${MULUMBA_KEEP_ID}.`,
          targetOwnerId: MULUMBA_KEEP_ID,
        });
      }
    }

    // Copie users/ZyrJShSccQS65p2wyqia -> users/usr-1797857368891-792a si absent
    if (!keepUsersDoc && remUsersDoc?.fields) {
      recordSnap(`users/${MULUMBA_KEEP_ID}`, null, MULUMBA_KEEP_ID);
      recordSnap(`users/${MULUMBA_REMOVE_ID}`, remUsersDoc, MULUMBA_REMOVE_ID);
      writes.push({
        update: {
          name: `${docRoot}/users/${encodeURIComponent(MULUMBA_KEEP_ID)}`,
          fields: buildSafeUserCopyFields(remUsersDoc.fields, MULUMBA_KEEP_ID, nowIso),
        },
        currentDocument: { exists: false },
      });
      operations.push({
        action: 'GO3_3_MERGE_MULUMBA',
        opType: 'CREATE_DOC_COPY',
        path: `users/${MULUMBA_KEEP_ID}`,
        precondition: 'exists: false',
        detail: `Copier les champs sûrs (sans secret en clair) de users/${MULUMBA_REMOVE_ID} vers users/${MULUMBA_KEEP_ID}.`,
        targetOwnerId: MULUMBA_KEEP_ID,
      });
    } else if (keepUsersDoc) {
      operations.push({
        action: 'GO3_3_MERGE_MULUMBA',
        opType: 'SKIP_ALREADY_OK',
        path: `users/${MULUMBA_KEEP_ID}`,
        precondition: 'exists: false',
        detail: `users/${MULUMBA_KEEP_ID} existe déjà (conservé tel quel).`,
        targetOwnerId: MULUMBA_KEEP_ID,
      });
    } else {
      operations.push({
        action: 'GO3_3_MERGE_MULUMBA',
        opType: 'BLOCKED',
        path: `users/${MULUMBA_KEEP_ID}`,
        precondition: `users/${MULUMBA_REMOVE_ID} présent`,
        detail: `Source users/${MULUMBA_REMOVE_ID} introuvable pour copie vers users/${MULUMBA_KEEP_ID}.`,
      });
    }

    // Repointage éventuel du ph_ (normalement déjà sur usr-1797857368891-792a)
    if (phId) {
      if (phAction === 'KEEP_ON_TARGET') {
        operations.push({
          action: 'GO3_3_MERGE_MULUMBA',
          opType: 'KEEP_PROTECTED',
          path: `auth_lookup/${phId}`,
          precondition: `userId == ${MULUMBA_KEEP_ID}`,
          detail: `ph_ (${maskedPhone}) déjà rattaché à l'ID conservé ${MULUMBA_KEEP_ID} — aucun repointage nécessaire.`,
          targetOwnerId: MULUMBA_KEEP_ID,
        });
      } else if (phAction === 'REPOINT_TO_KEEP') {
        recordSnap(`auth_lookup/${phId}`, phDoc, phOwnerBefore);
        writes.push({
          update: {
            name: `${docRoot}/auth_lookup/${encodeURIComponent(phId)}`,
            fields: {
              userId: { stringValue: MULUMBA_KEEP_ID },
              updatedAt: { stringValue: nowIso },
            },
          },
          updateMask: { fieldPaths: ['userId', 'updatedAt'] },
          currentDocument: { exists: true },
        });
        operations.push({
          action: 'GO3_3_MERGE_MULUMBA',
          opType: 'REPOINT_INDEX',
          path: `auth_lookup/${phId}`,
          precondition: `exists: true & userId == ${MULUMBA_REMOVE_ID}`,
          detail: `Repointer ph_ (${maskedPhone}) de ${MULUMBA_REMOVE_ID} → ${MULUMBA_KEEP_ID}.`,
          targetOwnerId: MULUMBA_KEEP_ID,
        });
      } else if (phAction === 'CONFLICT_OTHER') {
        operations.push({
          action: 'GO3_3_MERGE_MULUMBA',
          opType: 'BLOCKED',
          path: `auth_lookup/${phId}`,
          precondition: 'propriétaire attendu Mulumba',
          detail: `Conflit : ph_ (${maskedPhone}) appartient à ${phOwnerBefore || 'un tiers'}.`,
          targetOwnerId: phOwnerBefore,
        });
      }
    }

    // Contrôle borné des références (devis/demandes, paiements_recus, abonnements/factures, réclamations, SOS, verifications_identite)
    const refTargets = new Set<string>([MULUMBA_REMOVE_ID, MULUMBA_KEEP_ID]);
    const references: MulumbaReferenceCheckItem[] = [];
    for (const colMeta of MULUMBA_REF_COLLECTIONS) {
      let pageToken: string | null = null;
      let docsScanned = 0;
      let truncated = false;
      const oldIdHits: string[] = [];
      const keepIdHits: string[] = [];
      let colError: string | undefined;

      for (let page = 0; page < REF_SCAN_MAX_PAGES; page += 1) {
        const res = await firestoreListCollectionPageWithServiceAccount({
          projectId: fbCfg.projectId,
          databaseId: fbCfg.databaseId,
          collectionId: colMeta.id,
          pageSize: REF_SCAN_PAGE_SIZE,
          pageToken,
        });
        if (!res.ok) {
          colError = res.message;
          break;
        }
        readsCount += res.documents.length;
        docsScanned += res.documents.length;
        for (const d of res.documents) {
          const matches = findStringMatchesInFirestoreValue({ mapValue: { fields: d.fields || {} } }, refTargets);
          const docId = getDocIdFromName(d.name);
          if (matches.includes(MULUMBA_REMOVE_ID)) oldIdHits.push(docId);
          if (matches.includes(MULUMBA_KEEP_ID)) keepIdHits.push(docId);
        }
        if (!res.nextPageToken) {
          pageToken = null;
          break;
        }
        pageToken = res.nextPageToken;
        if (page === REF_SCAN_MAX_PAGES - 1) truncated = true;
      }

      references.push({
        collection: colMeta.id,
        label: colMeta.label,
        docsScanned,
        truncated,
        oldIdHits,
        keepIdHits,
        ...(colError ? { error: colError } : {}),
      });
    }

    const hasBlockingOldIdRefs = references.some((r) => r.oldIdHits.length > 0);

    // Suppression de l'ancien doublon uniquement si aucune référence bloquante sur l'ancien ID
    for (const [col, doc] of [
      ['users', remUsersDoc],
      ['utilisateurs', remUtilDoc],
    ] as const) {
      if (!doc) {
        operations.push({
          action: 'GO3_3_MERGE_MULUMBA',
          opType: 'SKIP_ABSENT',
          path: `${col}/${MULUMBA_REMOVE_ID}`,
          precondition: 'exists: true',
          detail: `Ancien ID déjà absent de ${col}/.`,
        });
      } else if (hasBlockingOldIdRefs) {
        operations.push({
          action: 'GO3_3_MERGE_MULUMBA',
          opType: 'BLOCKED',
          path: `${col}/${MULUMBA_REMOVE_ID}`,
          precondition: '0 référence active sur ancien ID',
          detail: `Suppression bloquée : des références devis/paiements/abonnements pointent encore vers ${MULUMBA_REMOVE_ID} (voir tableau références).`,
          targetOwnerId: MULUMBA_REMOVE_ID,
        });
      } else {
        recordSnap(`${col}/${MULUMBA_REMOVE_ID}`, doc, MULUMBA_REMOVE_ID);
        writes.push({
          delete: `${docRoot}/${col}/${encodeURIComponent(MULUMBA_REMOVE_ID)}`,
          currentDocument: { exists: true },
        });
        operations.push({
          action: 'GO3_3_MERGE_MULUMBA',
          opType: 'DELETE_DOC',
          path: `${col}/${MULUMBA_REMOVE_ID}`,
          precondition: 'exists: true & copie users/ faite & 0 référence active',
          detail: `Supprimer l'ancien doublon ${col}/${MULUMBA_REMOVE_ID} après copie vers ${MULUMBA_KEEP_ID}.`,
          targetOwnerId: MULUMBA_REMOVE_ID,
        });
      }
    }

    mulumbaPlan = {
      keepId: MULUMBA_KEEP_ID,
      removeId: MULUMBA_REMOVE_ID,
      rationale:
        `Conserver ${MULUMBA_KEEP_ID} (format canonique usr-..., déjà présent dans utilisateurs/ et propriétaire du ph_ actif) et copier uniquement les champs sûrs depuis users/${MULUMBA_REMOVE_ID} avant suppression de l'ancien ID.`,
      keepUsersExists: Boolean(keepUsersDoc),
      keepUtilisateursExists: Boolean(keepUtilDoc),
      removeUsersExists: Boolean(remUsersDoc),
      removeUtilisateursExists: Boolean(remUtilDoc),
      matricule,
      maskedPhone,
      phIndexPath: phId ? `auth_lookup/${phId}` : null,
      phOwnerBefore,
      phAction,
      mtIndexPaths,
      references,
      hasBlockingOldIdRefs,
    };
  }

  // =========================================================================
  // 3.4 Seed : supprimer les 27 profils fictifs de utilisateurs/ UNIQUEMENT
  // =========================================================================
  let seedSummary: SeedCleanupSummary | null = null;
  if (run4) {
    let presentCount = 0;
    let absentCount = 0;
    // Requêtes GET ciblées bornées par paquets de 9 (3 salves parallèles)
    for (let i = 0; i < SEED_UTILISATEURS_IDS.length; i += 9) {
      const chunk = SEED_UTILISATEURS_IDS.slice(i, i + 9);
      const docs = await Promise.all(chunk.map((id) => getDoc('utilisateurs', id)));
      for (let j = 0; j < chunk.length; j += 1) {
        const seedId = chunk[j];
        const doc = docs[j];
        if (!SEED_UTILISATEURS_ID_SET.has(seedId) || PROTECTED_ACCOUNT_IDS.has(seedId)) {
          throw new Error(`Garde-fou seed : ID non autorisé détecté (${seedId}).`);
        }
        if (doc) {
          presentCount += 1;
          recordSnap(`utilisateurs/${seedId}`, doc, seedId);
          writes.push({
            delete: `${docRoot}/utilisateurs/${encodeURIComponent(seedId)}`,
            currentDocument: { exists: true },
          });
          operations.push({
            action: 'GO3_4_DELETE_SEED_UTILISATEURS',
            opType: 'DELETE_DOC',
            path: `utilisateurs/${seedId}`,
            precondition: 'exists: true (utilisateurs/ uniquement)',
            detail: `Retirer le profil fictif ${getStr(doc.fields, 'matricule') || seedId} de utilisateurs/ sans toucher aux cartes publiques.`,
            targetOwnerId: seedId,
          });
        } else {
          absentCount += 1;
        }
      }
    }

    if (absentCount > 0) {
      operations.push({
        action: 'GO3_4_DELETE_SEED_UTILISATEURS',
        opType: 'SKIP_ABSENT',
        path: 'utilisateurs/<seed>',
        precondition: `${absentCount} profil(s) seed déjà absents`,
        detail: `${absentCount} / ${SEED_UTILISATEURS_IDS.length} profils seed déjà absents de utilisateurs/.`,
      });
    }

    seedSummary = {
      expectedSeedCount: SEED_UTILISATEURS_IDS.length,
      presentInUtilisateursCount: presentCount,
      absentInUtilisateursCount: absentCount,
      publicCollectionsProtected: ['experts', 'vendeurs', 'entreprises', 'fournisseurs', 'produits_marche', 'abonnes'],
      antiReinjectionActive: true,
      antiReinjectionTargets: ['syncFullCatalogToFirestore', 'syncFullCatalogToFirestoreVerified'],
      seedIds: SEED_UTILISATEURS_IDS,
    };
  }

  // Double garde-fou absolu : aucune écriture ne peut toucher un compte protégé ou un index CL-0001 / CL-0022
  for (const w of writes) {
    const rawName = String(
      (w.delete as string | undefined) ||
        (w.update as { name?: string } | undefined)?.name ||
        ''
    );
    for (const protectedId of PROTECTED_ACCOUNT_IDS) {
      // Autoriser uniquement create/copy vers users/MULUMBA_KEEP_ID ou repoint index vers MULUMBA_KEEP_ID
      const isAllowedMulumbaCreate =
        protectedId === MULUMBA_KEEP_ID &&
        Boolean(w.update) &&
        rawName.endsWith(`/users/${MULUMBA_KEEP_ID}`);
      if (!isAllowedMulumbaCreate && rawName.endsWith(`/${protectedId}`) && w.delete) {
        throw new Error(`Garde-fou sécurité GO 3 : suppression interdite sur le compte protégé ${protectedId}.`);
      }
    }
    for (const guardedId of guardedLookupIds) {
      if (rawName.endsWith(`/${guardedId}`)) {
        throw new Error(`Garde-fou sécurité GO 3 : écriture/suppression interdite sur l'index protégé ${guardedId}.`);
      }
    }
  }

  const plannedDeletes = operations.filter((o) => o.opType === 'DELETE_DOC' || o.opType === 'DELETE_INDEX_IF_OWNED').length;
  const plannedCopies = operations.filter((o) => o.opType === 'CREATE_DOC_COPY').length;
  const plannedRepoints = operations.filter((o) => o.opType === 'REPOINT_INDEX').length;
  const skippedOrProtected = operations.filter(
    (o) => o.opType === 'SKIP_ABSENT' || o.opType === 'SKIP_ALREADY_OK' || o.opType === 'KEEP_PROTECTED'
  ).length;
  const blocked = operations.filter((o) => o.opType === 'BLOCKED').length;

  let snapshotId: string | null = null;
  let snapshotWritten = false;
  let appliedWrites = 0;

  // Exécution réelle future UNIQUEMENT si dryRun === false ET confirmGo3Execution === true
  if (!effectiveDryRun && writes.length > 0) {
    snapshotId = `cleanup-go3-${nowIso.replace(/[:.]/g, '-')}`;
    const snapRes = await firestoreCommitWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      writes: [
        {
          update: {
            name: `${docRoot}/sauvegardes_admin/${encodeURIComponent(snapshotId)}`,
            fields: {
              id: { stringValue: snapshotId },
              ownerUid: { stringValue: BOSS_UID },
              secretsStripped: { booleanValue: true },
              action: { stringValue: 'CLEANUP_GHOSTS_GO3' },
              executedBy: { stringValue: String(params.executedBy || 'Boss').slice(0, 120) },
              createdAt: { stringValue: nowIso },
              beforeState: toSnapshotEntries(snapshotBeforeEntries),
            },
          },
          currentDocument: { exists: false },
        },
      ],
      timeoutMs: 6500,
    });
    if (!snapRes.ok) {
      return {
        ok: false,
        mode: 'executed',
        databaseId: fbCfg.databaseId,
        executionLockedReason: null,
        snapshotId,
        snapshotWritten: false,
        executedAt: nowIso,
        readsCount,
        summary: { plannedDeletes, plannedCopies, plannedRepoints, appliedWrites: 0, skippedOrProtected, blocked },
        operations,
        mulumbaPlan,
        seedSummary,
        error: `Annulé par sécurité : impossible d'écrire le snapshot sauvegardes_admin (${snapRes.message}). Aucune suppression effectuée.`,
      };
    }
    snapshotWritten = true;

    const commitRes = await firestoreCommitWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      writes,
      timeoutMs: 8000,
    });
    if (!commitRes.ok) {
      return {
        ok: false,
        mode: 'executed',
        databaseId: fbCfg.databaseId,
        executionLockedReason: null,
        snapshotId,
        snapshotWritten: true,
        executedAt: nowIso,
        readsCount,
        summary: { plannedDeletes, plannedCopies, plannedRepoints, appliedWrites: 0, skippedOrProtected, blocked },
        operations,
        mulumbaPlan,
        seedSummary,
        error: commitRes.message || `Échec commit Firestore GO 3 (${commitRes.code}).`,
      };
    }
    appliedWrites = writes.length;
  }

  return {
    ok: true,
    mode: effectiveDryRun ? 'dry-run' : 'executed',
    databaseId: fbCfg.databaseId,
    executionLockedReason,
    snapshotId,
    snapshotWritten,
    executedAt: nowIso,
    readsCount,
    summary: {
      plannedDeletes,
      plannedCopies,
      plannedRepoints,
      appliedWrites,
      skippedOrProtected,
      blocked,
    },
    operations,
    mulumbaPlan,
    seedSummary,
  };
}
