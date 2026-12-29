import { BOSS_UID } from '../shared/boss.ts';
import {
  classifyPhoneForAudit,
  normalizeLoginIdentifierPhone,
} from '../shared/phoneValidation.ts';
import {
  firestoreCommitWithServiceAccount,
  firestoreGetDocumentWithServiceAccount,
  type FirestoreRestDocument,
} from './firebaseServiceAccount.ts';
import {
  hashLookupKey,
  normalizeCodeLoginId,
  readServerFirebaseConfig,
} from './serverContext.ts';
import { canonicalMatriculeCompareKey, hashPassword } from './store.ts';

export type GhostRepairActionId = 'ACTION_1_JEREMIE_PH' | 'ACTION_2_MAGUY_CL0009';

export const ALLOWED_GHOST_REPAIR_ACTIONS: readonly GhostRepairActionId[] = [
  'ACTION_1_JEREMIE_PH',
  'ACTION_2_MAGUY_CL0009',
] as const;

export const JEREMIE_CL0003_USER_ID = 'usr-1798199085485-b5e1';
export const JEREMIE_CL0003_MATRICULE = 'NAYO-CL-0003';
export const MAGUY_USER_ID = 'usr-1798189894754-9fc5';
export const MAGUY_OLD_MATRICULE = 'NAYO-CL-0001';
export const MAGUY_NEW_MATRICULE = 'NAYO-CL-0009';
export const BENYAMIN_USER_ID = 'usr-1798144669809-fb92';

/**
 * Registre en lecture seule des identifiants relevés dans l'Audit fantômes
 * pour les étapes suivantes (AUCUNE écriture ni suppression sur ces IDs ici).
 */
export const PENDING_GHOST_CLEANUP_REGISTRY = [
  {
    group: 'DOUBLON_MULUMBA',
    label: 'Mulumba mukengeshayi (***5787)',
    userIds: ['ZyrJShSccQS65p2wyqia', 'usr-1797857368891-792a'],
    status: 'EN_ATTENTE_GO' as const,
  },
  {
    group: 'DOUBLON_TEST_BOSS',
    label: 'TEST BOSS (***6856) — CL-0021 (retirer) / CL-0022 (garder)',
    userIds: ['usr-1798535671224-f1ca', 'usr-1798540381749-b909'],
    keepUserId: 'usr-1798540381749-b909',
    removeUserId: 'usr-1798535671224-f1ca',
    status: 'EN_ATTENTE_GO' as const,
  },
  {
    group: 'TEST_VERIF',
    label: 'Test Verif Inscription (CL-0001 collision)',
    userIds: ['usr-1798029294111-d906'],
    status: 'EN_ATTENTE_GO' as const,
  },
  {
    group: 'FANTOME_6656',
    label: 'JEREMIE ***6656 (CL-0001 collision)',
    userIds: ['usr-1798142300115-c256'],
    status: 'EN_ATTENTE_GO' as const,
  },
] as const;

export interface GhostRepairOperation {
  action: GhostRepairActionId;
  opType: 'CREATE_IF_ABSENT' | 'UPDATE_MATRICULE' | 'SKIP_ALREADY_OK' | 'BLOCKED';
  path: string;
  precondition: string;
  detail: string;
  before?: Record<string, string | boolean | null>;
  after?: Record<string, string | boolean | null>;
}

export interface GhostRepairVerificationItem {
  label: string;
  path: string;
  exists: boolean;
  matricule: string | null;
  ownerUserId: string | null;
  status: 'OK' | 'WARNING' | 'MISSING';
}

export interface GhostRepairReport {
  ok: boolean;
  mode: 'dry-run' | 'executed';
  databaseId: string;
  snapshotId: string | null;
  snapshotWritten: boolean;
  executedAt: string;
  readsCount: number;
  summary: {
    plannedWrites: number;
    appliedWrites: number;
    skippedOk: number;
    blocked: number;
  };
  operations: GhostRepairOperation[];
  verification: GhostRepairVerificationItem[];
  pendingRegistry: typeof PENDING_GHOST_CLEANUP_REGISTRY;
  error?: string;
}

function getStr(fields: Record<string, unknown> | undefined, key: string): string {
  if (!fields || !fields[key] || typeof fields[key] !== 'object') return '';
  const f = fields[key] as { stringValue?: unknown };
  return typeof f.stringValue === 'string' ? f.stringValue.trim() : '';
}

function getBool(fields: Record<string, unknown> | undefined, key: string): boolean {
  if (!fields || !fields[key] || typeof fields[key] !== 'object') return false;
  return Boolean((fields[key] as { booleanValue?: unknown }).booleanValue);
}

function maskLast4(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '—';
  return digits.length <= 4 ? `***${digits}` : `***${digits.slice(-4)}`;
}

function extractSafeSecretHashes(params: {
  expectedUserId: string;
  usersDoc: FirestoreRestDocument | null;
  fallbackLookupDocs: Array<FirestoreRestDocument | null>;
}): { secretHash: string; passwordHash: string; source: string } {
  const uFields = params.usersDoc?.fields;
  let secretHash = getStr(uFields, 'secretHash') || getStr(uFields, 'secretCodeHash');
  let passwordHash = getStr(uFields, 'passwordHash');
  let source = secretHash || passwordHash ? 'users_hash' : 'none';

  for (const doc of params.fallbackLookupDocs) {
    if (!doc?.fields) continue;
    const owner = getStr(doc.fields, 'userId');
    if (owner !== params.expectedUserId) continue;
    if (!secretHash) {
      const candidate = getStr(doc.fields, 'secretHash');
      if (candidate) {
        secretHash = candidate;
        source = source === 'none' ? 'same_owner_lookup_hash' : `${source}+lookup_hash`;
      }
    }
    if (!passwordHash) {
      const candidate = getStr(doc.fields, 'passwordHash');
      if (candidate) {
        passwordHash = candidate;
        if (source === 'none') source = 'same_owner_lookup_hash';
      }
    }
  }

  // En dernier recours, si users/ ne contient que le champ brut, on hache immédiatement en RAM (zéro clair stocké ni journalisé).
  if (!secretHash) {
    const rawCode = getStr(uFields, 'codeSecret') || getStr(uFields, 'secretCode');
    if (rawCode && rawCode.length >= 4 && rawCode.length <= 64) {
      secretHash = hashPassword(rawCode);
      source = 'users_hashed_in_ram';
    }
  }
  if (!passwordHash) {
    const rawPw = getStr(uFields, 'password');
    if (rawPw && rawPw.length >= 4 && rawPw.length <= 128) {
      passwordHash = hashPassword(rawPw);
    } else if (secretHash) {
      passwordHash = secretHash;
    }
  }
  if (!secretHash && passwordHash) {
    secretHash = passwordHash;
  }

  return { secretHash, passwordHash, source };
}

function buildLookupRestFields(params: {
  lookupId: string;
  userId: string;
  matricule: string;
  role: string;
  province: string;
  commune: string;
  suspended: boolean;
  rawPhone: string;
  secretHash: string;
  passwordHash: string;
  createdAt: string;
  nowIso: string;
}): Record<string, unknown> {
  const phoneAudit = classifyPhoneForAudit(params.rawPhone);
  return {
    id: { stringValue: params.lookupId },
    userId: { stringValue: params.userId },
    matricule: { stringValue: params.matricule },
    role: { stringValue: params.role || 'CLIENT' },
    province: { stringValue: params.province || 'Kinshasa' },
    commune: { stringValue: params.commune || 'Gombe' },
    suspended: { booleanValue: Boolean(params.suspended) },
    phoneStatus: { stringValue: phoneAudit.classification === 'ABNORMAL_243' ? 'ABNORMAL_243' : 'OK' },
    ...(phoneAudit.digitsLength > 0
      ? { phoneDigitsLength: { integerValue: String(phoneAudit.digitsLength) } }
      : {}),
    secretHash: { stringValue: params.secretHash },
    passwordHash: { stringValue: params.passwordHash },
    createdAt: { stringValue: params.createdAt || params.nowIso },
    updatedAt: { stringValue: params.nowIso },
  };
}

function toFirestoreMapSnapshot(
  entries: Array<{ path: string; exists: boolean; matricule: string | null; ownerUserId: string | null; role: string | null; maskedPhone: string | null }>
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

export async function runGhostRepairGo1Go2(params: {
  dryRun: boolean;
  actions: GhostRepairActionId[];
  executedBy: string;
}): Promise<GhostRepairReport> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    throw new Error('Configuration projet Firebase manquante sur le serveur.');
  }

  const nowIso = new Date().toISOString();
  const docRoot = `projects/${fbCfg.projectId}/databases/${fbCfg.databaseId}/documents`;
  const runAction1 = params.actions.includes('ACTION_1_JEREMIE_PH');
  const runAction2 = params.actions.includes('ACTION_2_MAGUY_CL0009');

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

  const operations: GhostRepairOperation[] = [];
  const writes: Array<Record<string, unknown>> = [];
  const snapshotBeforeEntries: Array<{
    path: string;
    exists: boolean;
    matricule: string | null;
    ownerUserId: string | null;
    role: string | null;
    maskedPhone: string | null;
  }> = [];

  const verifyPaths: Array<{ label: string; col: string; id: string; expectedOwner?: string; expectedMat?: string }> = [];

  // Garde-fou explicite sur les index CL-0001 de Benyamin (lecture seule stricte)
  const cl1CanonId = hashLookupKey('mt', 'NAYO-CL-1');
  const cl1PadId = hashLookupKey('mt', 'NAYO-CL-0001');
  const guardedCl1Ids = new Set([cl1CanonId, cl1PadId]);

  // =========================================================================
  // ACTION 1 : Créer le ph_ manquant de NAYO-CL-0003 usr-1798199085485-b5e1
  // =========================================================================
  if (runAction1) {
    const [jUsersDoc, jUtilDoc, jMtCanonDoc, jMtPadDoc] = await Promise.all([
      getDoc('users', JEREMIE_CL0003_USER_ID),
      getDoc('utilisateurs', JEREMIE_CL0003_USER_ID),
      getDoc('auth_lookup', hashLookupKey('mt', canonicalMatriculeCompareKey(JEREMIE_CL0003_MATRICULE))),
      getDoc('auth_lookup', hashLookupKey('mt', normalizeCodeLoginId(JEREMIE_CL0003_MATRICULE))),
    ]);

    const jMtCanonId = hashLookupKey('mt', canonicalMatriculeCompareKey(JEREMIE_CL0003_MATRICULE));
    const jMtPadId = hashLookupKey('mt', normalizeCodeLoginId(JEREMIE_CL0003_MATRICULE));
    const rawPhone =
      getStr(jUsersDoc?.fields, 'phone') ||
      getStr(jUsersDoc?.fields, 'telephone') ||
      getStr(jUtilDoc?.fields, 'phone') ||
      getStr(jUtilDoc?.fields, 'telephone');
    const phoneNorm = rawPhone ? normalizeLoginIdentifierPhone(rawPhone) : null;
    const phLookupId = phoneNorm?.isPhone && phoneNorm.lookupPhoneDigits
      ? hashLookupKey('ph', phoneNorm.lookupPhoneDigits)
      : '';

    verifyPaths.push(
      { label: 'Jérémie CL-0003 mt_ (canonique)', col: 'auth_lookup', id: jMtCanonId, expectedOwner: JEREMIE_CL0003_USER_ID },
      { label: 'Jérémie CL-0003 mt_ (paddé)', col: 'auth_lookup', id: jMtPadId, expectedOwner: JEREMIE_CL0003_USER_ID }
    );

    if (!jUsersDoc) {
      operations.push({
        action: 'ACTION_1_JEREMIE_PH',
        opType: 'BLOCKED',
        path: `users/${JEREMIE_CL0003_USER_ID}`,
        precondition: 'users/ présent',
        detail: `Document users/${JEREMIE_CL0003_USER_ID} introuvable.`,
      });
    } else if (!phLookupId) {
      operations.push({
        action: 'ACTION_1_JEREMIE_PH',
        opType: 'BLOCKED',
        path: `users/${JEREMIE_CL0003_USER_ID}`,
        precondition: 'téléphone valide',
        detail: 'Aucun téléphone normalisable trouvé pour NAYO-CL-0003.',
      });
    } else {
      const existingPhDoc = await getDoc('auth_lookup', phLookupId);
      const existingOwner = getStr(existingPhDoc?.fields, 'userId');
      const maskedPhone = maskLast4(rawPhone);
      verifyPaths.unshift({
        label: `Jérémie CL-0003 ph_ (${maskedPhone})`,
        col: 'auth_lookup',
        id: phLookupId,
        expectedOwner: JEREMIE_CL0003_USER_ID,
      });

      snapshotBeforeEntries.push(
        {
          path: `users/${JEREMIE_CL0003_USER_ID}`,
          exists: true,
          matricule: getStr(jUsersDoc.fields, 'matricule') || JEREMIE_CL0003_MATRICULE,
          ownerUserId: JEREMIE_CL0003_USER_ID,
          role: getStr(jUsersDoc.fields, 'role').toUpperCase() || 'CLIENT',
          maskedPhone,
        },
        {
          path: `auth_lookup/${phLookupId}`,
          exists: Boolean(existingPhDoc),
          matricule: existingPhDoc ? getStr(existingPhDoc.fields, 'matricule') || null : null,
          ownerUserId: existingOwner || null,
          role: existingPhDoc ? getStr(existingPhDoc.fields, 'role') || null : null,
          maskedPhone,
        }
      );

      if (existingPhDoc) {
        if (existingOwner === JEREMIE_CL0003_USER_ID) {
          operations.push({
            action: 'ACTION_1_JEREMIE_PH',
            opType: 'SKIP_ALREADY_OK',
            path: `auth_lookup/${phLookupId}`,
            precondition: 'exists: false',
            detail: `Index ph_ (${maskedPhone}) déjà présent et lié à ${JEREMIE_CL0003_USER_ID}.`,
            before: { exists: true, userId: existingOwner },
          });
        } else {
          operations.push({
            action: 'ACTION_1_JEREMIE_PH',
            opType: 'BLOCKED',
            path: `auth_lookup/${phLookupId}`,
            precondition: 'exists: false',
            detail: `Conflit : l'index ph_ (${maskedPhone}) appartient déjà à ${existingOwner || 'un autre compte'}. Aucun écrasement.`,
            before: { exists: true, userId: existingOwner || null },
          });
        }
      } else {
        const extracted = extractSafeSecretHashes({
          expectedUserId: JEREMIE_CL0003_USER_ID,
          usersDoc: jUsersDoc,
          fallbackLookupDocs: [jMtCanonDoc, jMtPadDoc],
        });
        if (!extracted.secretHash || !extracted.passwordHash) {
          operations.push({
            action: 'ACTION_1_JEREMIE_PH',
            opType: 'BLOCKED',
            path: `auth_lookup/${phLookupId}`,
            precondition: 'secret hash disponible',
            detail: 'Aucun hash secret exploitable trouvé dans users/ ou mt_ de CL-0003. Aucune écriture.',
          });
        } else {
          const roleUpper = (getStr(jUsersDoc.fields, 'role') || getStr(jUtilDoc?.fields, 'role') || 'CLIENT').toUpperCase();
          const roleSafe = roleUpper === 'ADMIN' ? 'CLIENT' : roleUpper;
          writes.push({
            update: {
              name: `${docRoot}/auth_lookup/${encodeURIComponent(phLookupId)}`,
              fields: buildLookupRestFields({
                lookupId: phLookupId,
                userId: JEREMIE_CL0003_USER_ID,
                matricule: JEREMIE_CL0003_MATRICULE,
                role: roleSafe,
                province: getStr(jUsersDoc.fields, 'province') || getStr(jUtilDoc?.fields, 'province') || 'Kinshasa',
                commune: getStr(jUsersDoc.fields, 'commune') || getStr(jUtilDoc?.fields, 'commune') || 'Gombe',
                suspended: getBool(jUsersDoc.fields, 'suspended'),
                rawPhone,
                secretHash: extracted.secretHash,
                passwordHash: extracted.passwordHash,
                createdAt: getStr(jUsersDoc.fields, 'createdAt') || nowIso,
                nowIso,
              }),
            },
            currentDocument: { exists: false },
          });
          operations.push({
            action: 'ACTION_1_JEREMIE_PH',
            opType: 'CREATE_IF_ABSENT',
            path: `auth_lookup/${phLookupId}`,
            precondition: 'exists: false',
            detail: `Créer ph_ (${maskedPhone}) → ${JEREMIE_CL0003_USER_ID} (${JEREMIE_CL0003_MATRICULE}), secret haché copié (${extracted.source}), zéro clair.`,
            before: { exists: false, userId: null },
            after: { exists: true, userId: JEREMIE_CL0003_USER_ID, matricule: JEREMIE_CL0003_MATRICULE },
          });
        }
      }
    }
  }

  // =========================================================================
  // ACTION 2 : Maguy Landa usr-1798189894754-9fc5 : CL-0001 -> CL-0009
  //            Garde-fou strict : JAMAIS toucher aux mt_ CL-0001 (Benyamin)
  // =========================================================================
  if (runAction2) {
    const mMtCanonId = hashLookupKey('mt', canonicalMatriculeCompareKey(MAGUY_NEW_MATRICULE)); // NAYO-CL-9
    const mMtPadId = hashLookupKey('mt', normalizeCodeLoginId(MAGUY_NEW_MATRICULE)); // NAYO-CL-0009

    const [mUsersDoc, mUtilDoc, mMtCanonDoc, mMtPadDoc, cl1CanonDoc, cl1PadDoc] = await Promise.all([
      getDoc('users', MAGUY_USER_ID),
      getDoc('utilisateurs', MAGUY_USER_ID),
      getDoc('auth_lookup', mMtCanonId),
      getDoc('auth_lookup', mMtPadId),
      getDoc('auth_lookup', cl1CanonId),
      getDoc('auth_lookup', cl1PadId),
    ]);

    const mRawPhone =
      getStr(mUsersDoc?.fields, 'phone') ||
      getStr(mUsersDoc?.fields, 'telephone') ||
      getStr(mUtilDoc?.fields, 'phone') ||
      getStr(mUtilDoc?.fields, 'telephone');
    const mMaskedPhone = maskLast4(mRawPhone);
    const mPhoneNorm = mRawPhone ? normalizeLoginIdentifierPhone(mRawPhone) : null;
    const mPhLookupId = mPhoneNorm?.isPhone && mPhoneNorm.lookupPhoneDigits
      ? hashLookupKey('ph', mPhoneNorm.lookupPhoneDigits)
      : '';
    const mPhDoc = mPhLookupId ? await getDoc('auth_lookup', mPhLookupId) : null;

    verifyPaths.push(
      { label: 'Maguy users/', col: 'users', id: MAGUY_USER_ID, expectedMat: MAGUY_NEW_MATRICULE },
      { label: 'Maguy utilisateurs/', col: 'utilisateurs', id: MAGUY_USER_ID, expectedMat: MAGUY_NEW_MATRICULE },
      { label: 'Maguy mt_ canonique (NAYO-CL-9)', col: 'auth_lookup', id: mMtCanonId, expectedOwner: MAGUY_USER_ID },
      { label: 'Maguy mt_ paddé (NAYO-CL-0009)', col: 'auth_lookup', id: mMtPadId },
      ...(mPhLookupId
        ? [{ label: `Maguy ph_ (${mMaskedPhone})`, col: 'auth_lookup', id: mPhLookupId, expectedOwner: MAGUY_USER_ID }]
        : []),
      { label: 'Garde-fou Benyamin CL-0001 mt_ (canonique)', col: 'auth_lookup', id: cl1CanonId },
      { label: 'Garde-fou Benyamin CL-0001 mt_ (paddé)', col: 'auth_lookup', id: cl1PadId }
    );

    if (!mUsersDoc && !mUtilDoc) {
      operations.push({
        action: 'ACTION_2_MAGUY_CL0009',
        opType: 'BLOCKED',
        path: `users/${MAGUY_USER_ID}`,
        precondition: 'users/ ou utilisateurs/ présent',
        detail: `Documents de Maguy (${MAGUY_USER_ID}) introuvables.`,
      });
    } else {
      snapshotBeforeEntries.push(
        {
          path: `users/${MAGUY_USER_ID}`,
          exists: Boolean(mUsersDoc),
          matricule: mUsersDoc ? getStr(mUsersDoc.fields, 'matricule') || null : null,
          ownerUserId: mUsersDoc ? MAGUY_USER_ID : null,
          role: mUsersDoc ? getStr(mUsersDoc.fields, 'role').toUpperCase() || null : null,
          maskedPhone: mMaskedPhone,
        },
        {
          path: `utilisateurs/${MAGUY_USER_ID}`,
          exists: Boolean(mUtilDoc),
          matricule: mUtilDoc ? getStr(mUtilDoc.fields, 'matricule') || null : null,
          ownerUserId: mUtilDoc ? MAGUY_USER_ID : null,
          role: mUtilDoc ? getStr(mUtilDoc.fields, 'role').toUpperCase() || null : null,
          maskedPhone: mMaskedPhone,
        },
        {
          path: `auth_lookup/${mMtCanonId}`,
          exists: Boolean(mMtCanonDoc),
          matricule: mMtCanonDoc ? getStr(mMtCanonDoc.fields, 'matricule') || null : null,
          ownerUserId: mMtCanonDoc ? getStr(mMtCanonDoc.fields, 'userId') || null : null,
          role: mMtCanonDoc ? getStr(mMtCanonDoc.fields, 'role') || null : null,
          maskedPhone: mMaskedPhone,
        },
        {
          path: `auth_lookup/${cl1CanonId}`,
          exists: Boolean(cl1CanonDoc),
          matricule: cl1CanonDoc ? getStr(cl1CanonDoc.fields, 'matricule') || null : null,
          ownerUserId: cl1CanonDoc ? getStr(cl1CanonDoc.fields, 'userId') || null : null,
          role: cl1CanonDoc ? getStr(cl1CanonDoc.fields, 'role') || null : null,
          maskedPhone: null,
        },
        {
          path: `auth_lookup/${cl1PadId}`,
          exists: Boolean(cl1PadDoc),
          matricule: cl1PadDoc ? getStr(cl1PadDoc.fields, 'matricule') || null : null,
          ownerUserId: cl1PadDoc ? getStr(cl1PadDoc.fields, 'userId') || null : null,
          role: cl1PadDoc ? getStr(cl1PadDoc.fields, 'role') || null : null,
          maskedPhone: null,
        }
      );

      // 2a. users/usr-1798189894754-9fc5 -> NAYO-CL-0009
      if (mUsersDoc) {
        const beforeMat = getStr(mUsersDoc.fields, 'matricule');
        if (beforeMat === MAGUY_NEW_MATRICULE) {
          operations.push({
            action: 'ACTION_2_MAGUY_CL0009',
            opType: 'SKIP_ALREADY_OK',
            path: `users/${MAGUY_USER_ID}`,
            precondition: 'exists: true',
            detail: `Déjà à ${MAGUY_NEW_MATRICULE}.`,
            before: { matricule: beforeMat },
          });
        } else {
          writes.push({
            update: {
              name: `${docRoot}/users/${encodeURIComponent(MAGUY_USER_ID)}`,
              fields: {
                matricule: { stringValue: MAGUY_NEW_MATRICULE },
                updatedAt: { stringValue: nowIso },
              },
            },
            updateMask: { fieldPaths: ['matricule', 'updatedAt'] },
            currentDocument: { exists: true },
          });
          operations.push({
            action: 'ACTION_2_MAGUY_CL0009',
            opType: 'UPDATE_MATRICULE',
            path: `users/${MAGUY_USER_ID}`,
            precondition: 'exists: true (updateMask matricule, updatedAt)',
            detail: `Matricule ${beforeMat || 'vide'} → ${MAGUY_NEW_MATRICULE}.`,
            before: { matricule: beforeMat || null },
            after: { matricule: MAGUY_NEW_MATRICULE },
          });
        }
      }

      // 2b. utilisateurs/usr-1798189894754-9fc5 -> NAYO-CL-0009
      if (mUtilDoc) {
        const beforeMat = getStr(mUtilDoc.fields, 'matricule');
        if (beforeMat === MAGUY_NEW_MATRICULE) {
          operations.push({
            action: 'ACTION_2_MAGUY_CL0009',
            opType: 'SKIP_ALREADY_OK',
            path: `utilisateurs/${MAGUY_USER_ID}`,
            precondition: 'exists: true',
            detail: `Déjà à ${MAGUY_NEW_MATRICULE}.`,
            before: { matricule: beforeMat },
          });
        } else {
          writes.push({
            update: {
              name: `${docRoot}/utilisateurs/${encodeURIComponent(MAGUY_USER_ID)}`,
              fields: {
                matricule: { stringValue: MAGUY_NEW_MATRICULE },
                updatedAt: { stringValue: nowIso },
              },
            },
            updateMask: { fieldPaths: ['matricule', 'updatedAt'] },
            currentDocument: { exists: true },
          });
          operations.push({
            action: 'ACTION_2_MAGUY_CL0009',
            opType: 'UPDATE_MATRICULE',
            path: `utilisateurs/${MAGUY_USER_ID}`,
            precondition: 'exists: true (updateMask matricule, updatedAt)',
            detail: `Matricule ${beforeMat || 'vide'} → ${MAGUY_NEW_MATRICULE}.`,
            before: { matricule: beforeMat || null },
            after: { matricule: MAGUY_NEW_MATRICULE },
          });
        }
      }

      // 2c. Création mt_ canonique NAYO-CL-9 si absent (jamais toucher CL-0001 de Benyamin)
      if (guardedCl1Ids.has(mMtCanonId)) {
        throw new Error('Garde-fou sécurité : tentative bloquée sur un index CL-0001.');
      }

      const mtCanonOwner = getStr(mMtCanonDoc?.fields, 'userId');
      if (mMtCanonDoc) {
        if (mtCanonOwner === MAGUY_USER_ID) {
          operations.push({
            action: 'ACTION_2_MAGUY_CL0009',
            opType: 'SKIP_ALREADY_OK',
            path: `auth_lookup/${mMtCanonId}`,
            precondition: 'exists: false',
            detail: `Index mt_ canonique (NAYO-CL-9) déjà présent pour ${MAGUY_USER_ID}.`,
            before: { exists: true, userId: mtCanonOwner },
          });
        } else {
          operations.push({
            action: 'ACTION_2_MAGUY_CL0009',
            opType: 'BLOCKED',
            path: `auth_lookup/${mMtCanonId}`,
            precondition: 'exists: false',
            detail: `Conflit : mt_ NAYO-CL-9 appartient déjà à ${mtCanonOwner || 'un autre compte'}. Aucun écrasement.`,
            before: { exists: true, userId: mtCanonOwner || null },
          });
        }
      } else {
        const extracted = extractSafeSecretHashes({
          expectedUserId: MAGUY_USER_ID,
          usersDoc: mUsersDoc,
          fallbackLookupDocs: [mPhDoc, cl1CanonDoc, cl1PadDoc],
        });
        if (!extracted.secretHash || !extracted.passwordHash) {
          operations.push({
            action: 'ACTION_2_MAGUY_CL0009',
            opType: 'BLOCKED',
            path: `auth_lookup/${mMtCanonId}`,
            precondition: 'secret hash disponible',
            detail: 'Aucun hash secret exploitable trouvé pour Maguy (users/ ou ph_). Matricule préparé, index mt_ bloqué.',
          });
        } else {
          const roleUpper = (getStr(mUsersDoc?.fields, 'role') || getStr(mUtilDoc?.fields, 'role') || 'CLIENT').toUpperCase();
          const roleSafe = roleUpper === 'ADMIN' ? 'CLIENT' : roleUpper;
          writes.push({
            update: {
              name: `${docRoot}/auth_lookup/${encodeURIComponent(mMtCanonId)}`,
              fields: buildLookupRestFields({
                lookupId: mMtCanonId,
                userId: MAGUY_USER_ID,
                matricule: MAGUY_NEW_MATRICULE,
                role: roleSafe,
                province: getStr(mUsersDoc?.fields, 'province') || getStr(mUtilDoc?.fields, 'province') || 'Kinshasa',
                commune: getStr(mUsersDoc?.fields, 'commune') || getStr(mUtilDoc?.fields, 'commune') || 'Gombe',
                suspended: getBool(mUsersDoc?.fields, 'suspended'),
                rawPhone: mRawPhone,
                secretHash: extracted.secretHash,
                passwordHash: extracted.passwordHash,
                createdAt: getStr(mUsersDoc?.fields, 'createdAt') || getStr(mUtilDoc?.fields, 'createdAt') || nowIso,
                nowIso,
              }),
            },
            currentDocument: { exists: false },
          });
          operations.push({
            action: 'ACTION_2_MAGUY_CL0009',
            opType: 'CREATE_IF_ABSENT',
            path: `auth_lookup/${mMtCanonId}`,
            precondition: 'exists: false',
            detail: `Créer mt_ canonique NAYO-CL-9 → ${MAGUY_USER_ID} (secret haché : ${extracted.source}). Index CL-0001 de Benyamin (${BENYAMIN_USER_ID}) jamais touché.`,
            before: { exists: false, userId: null },
            after: { exists: true, userId: MAGUY_USER_ID, matricule: MAGUY_NEW_MATRICULE },
          });
        }
      }
    }
  }

  // Double garde-fou absolu : aucune écriture ne peut cibler les index CL-0001 ni le doc de Benyamin
  for (const w of writes) {
    const targetName = String((w.update as { name?: string } | undefined)?.name || '');
    if (
      targetName.endsWith(`/${BENYAMIN_USER_ID}`) ||
      targetName.endsWith(`/${cl1CanonId}`) ||
      targetName.endsWith(`/${cl1PadId}`)
    ) {
      throw new Error('Garde-fou sécurité : modification interdite sur le compte ou les index CL-0001 de Benyamin.');
    }
  }

  const plannedWrites = writes.length;
  const skippedOk = operations.filter((o) => o.opType === 'SKIP_ALREADY_OK').length;
  const blocked = operations.filter((o) => o.opType === 'BLOCKED').length;

  let snapshotId: string | null = null;
  let snapshotWritten = false;
  let appliedWrites = 0;

  if (!params.dryRun && plannedWrites > 0) {
    // 1. Snapshot obligatoire AVANT toute écriture dans users/utilisateurs/auth_lookup
    snapshotId = `repair-ghosts-go1-go2-${nowIso.replace(/[:.]/g, '-')}`;
    const snapshotCommit = await firestoreCommitWithServiceAccount({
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
              action: { stringValue: 'REPAIR_GHOSTS_GO1_GO2' },
              executedBy: { stringValue: String(params.executedBy || 'Boss').slice(0, 120) },
              createdAt: { stringValue: nowIso },
              beforeState: toFirestoreMapSnapshot(snapshotBeforeEntries),
            },
          },
          currentDocument: { exists: false },
        },
      ],
      timeoutMs: 6500,
    });

    if (!snapshotCommit.ok) {
      return {
        ok: false,
        mode: 'executed',
        databaseId: fbCfg.databaseId,
        snapshotId,
        snapshotWritten: false,
        executedAt: nowIso,
        readsCount,
        summary: { plannedWrites, appliedWrites: 0, skippedOk, blocked },
        operations,
        verification: [],
        pendingRegistry: PENDING_GHOST_CLEANUP_REGISTRY,
        error: `Annulé par sécurité : impossible d'écrire le snapshot sauvegardes_admin (${snapshotCommit.message}). Aucune écriture effectuée.`,
      };
    }
    snapshotWritten = true;

    // 2. Écriture atomique des opérations validées
    const commitRes = await firestoreCommitWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      writes,
      timeoutMs: 6500,
    });
    if (!commitRes.ok) {
      return {
        ok: false,
        mode: 'executed',
        databaseId: fbCfg.databaseId,
        snapshotId,
        snapshotWritten: true,
        executedAt: nowIso,
        readsCount,
        summary: { plannedWrites, appliedWrites: 0, skippedOk, blocked },
        operations,
        verification: [],
        pendingRegistry: PENDING_GHOST_CLEANUP_REGISTRY,
        error: commitRes.message || `Échec commit Firestore (${commitRes.code}).`,
      };
    }
    appliedWrites = writes.length;
  }

  // 3. Vérification post-exécution (ou état courant en dry-run) par GET ciblés uniquement
  const verification: GhostRepairVerificationItem[] = await Promise.all(
    verifyPaths.map(async (vp) => {
      const doc = await getDoc(vp.col, vp.id);
      const exists = Boolean(doc);
      const matricule = doc ? getStr(doc.fields, 'matricule') || null : null;
      const ownerUserId = doc
        ? vp.col === 'auth_lookup'
          ? getStr(doc.fields, 'userId') || null
          : vp.id
        : null;
      let status: GhostRepairVerificationItem['status'] = exists ? 'OK' : 'MISSING';
      if (exists && vp.expectedOwner && ownerUserId !== vp.expectedOwner) {
        status = 'WARNING';
      }
      if (exists && vp.expectedMat && matricule !== vp.expectedMat) {
        status = 'WARNING';
      }
      return {
        label: vp.label,
        path: `${vp.col}/${vp.id}`,
        exists,
        matricule,
        ownerUserId,
        status,
      };
    })
  );

  return {
    ok: true,
    mode: params.dryRun ? 'dry-run' : 'executed',
    databaseId: fbCfg.databaseId,
    snapshotId,
    snapshotWritten,
    executedAt: nowIso,
    readsCount,
    summary: {
      plannedWrites,
      appliedWrites,
      skippedOk,
      blocked,
    },
    operations,
    verification,
    pendingRegistry: PENDING_GHOST_CLEANUP_REGISTRY,
  };
}
