import {
  collection,
  doc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import {
  firebaseAuth,
  firestoreDb,
  handleFirestoreError,
  isFirebaseAdminSignedIn,
  OperationType,
  waitForFirebaseAuthReady,
} from './firebase.ts';
import {
  computeRule15BackupCounts,
  countsMatchExactly,
  describeBackupTrigger,
  findSensitiveKeysDeep,
  type BackupCategoryCounts,
  type PlatformBackupRecord,
} from './backupModel.ts';
import { stripSecretsDeep } from './safeBackupUtils.ts';

const CLOUD_BACKUP_COLLECTION = 'sauvegardes_admin';
const CLOUD_BACKUP_CHUNKS_COLLECTION = 'sauvegardes_admin_chunks';
const MAX_INLINE_CHARS = 580_000;
const CHUNK_CHAR_SIZE = 580_000;

function sanitizeCloudBackupId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/\.json$/i, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 110);
  return cleaned || `backup_${Date.now()}`;
}

export async function isCloudBackupSessionReady(): Promise<boolean> {
  await waitForFirebaseAuthReady();
  return isFirebaseAdminSignedIn();
}

export async function saveBackupToFirestoreAndVerify(
  backupMeta: PlatformBackupRecord,
  rawSanitizedPayload: Record<string, unknown>
): Promise<{
  ok: boolean;
  verified: boolean;
  cloudDocId?: string;
  cloudVerifiedAt?: string;
  reReadCounts?: BackupCategoryCounts;
  reason?: string;
}> {
  await waitForFirebaseAuthReady();
  const uid = firebaseAuth.currentUser?.uid;
  if (!uid || !isFirebaseAdminSignedIn()) {
    return {
      ok: false,
      verified: false,
      reason: 'Session Google Boss Firebase non active — sauvegarde conservée sur le serveur local uniquement.',
    };
  }

  const cleanPayload = stripSecretsDeep(rawSanitizedPayload);
  const sensitive = findSensitiveKeysDeep(cleanPayload);
  if (sensitive.length > 0) {
    return {
      ok: false,
      verified: false,
      reason: `Blocage sécurité : champ sensible détecté (${sensitive[0]}).`,
    };
  }

  const expectedCounts = computeRule15BackupCounts(cleanPayload);
  const serialized = JSON.stringify(cleanPayload);
  const cloudDocId = sanitizeCloudBackupId(backupMeta.filename || backupMeta.id);

  try {
    let chunkCount = 0;
    let inlineJson: string | undefined;

    if (serialized.length <= MAX_INLINE_CHARS) {
      inlineJson = serialized;
    } else {
      const totalChunks = Math.ceil(serialized.length / CHUNK_CHAR_SIZE);
      chunkCount = totalChunks;
      for (let i = 0; i < totalChunks; i++) {
        const slice = serialized.slice(i * CHUNK_CHAR_SIZE, (i + 1) * CHUNK_CHAR_SIZE);
        const chunkId = `${cloudDocId}_c${i}`;
        try {
          await setDoc(doc(firestoreDb, CLOUD_BACKUP_CHUNKS_COLLECTION, chunkId), {
            id: chunkId,
            backupId: cloudDocId,
            index: i,
            totalChunks,
            data: slice,
            ownerUid: uid,
            createdAt: backupMeta.createdAt,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `${CLOUD_BACKUP_CHUNKS_COLLECTION}/${chunkId}`);
        }
      }
    }

    const docPayload: Record<string, unknown> = {
      id: cloudDocId,
      filename: backupMeta.filename,
      type: backupMeta.type,
      trigger: backupMeta.trigger,
      triggerLabel: backupMeta.triggerLabel,
      status: 'reussie',
      verified: true,
      secretsStripped: true,
      sizeBytes: new Blob([serialized]).size,
      sha256: backupMeta.sha256 || '',
      chunkCount,
      counts: expectedCounts,
      createdAt: backupMeta.createdAt,
      verifiedAt: new Date().toISOString(),
      ownerUid: uid,
    };
    if (inlineJson !== undefined) {
      docPayload.payloadJson = inlineJson;
    }

    try {
      await setDoc(doc(firestoreDb, CLOUD_BACKUP_COLLECTION, cloudDocId), docPayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `${CLOUD_BACKUP_COLLECTION}/${cloudDocId}`);
    }

    // Règle d'or #5 : relecture obligatoire depuis le serveur Firestore pour PROUVER l'écriture permanente
    let snap;
    try {
      snap = await getDocFromServer(doc(firestoreDb, CLOUD_BACKUP_COLLECTION, cloudDocId));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `${CLOUD_BACKUP_COLLECTION}/${cloudDocId}`);
    }
    if (!snap.exists()) {
      return {
        ok: false,
        verified: false,
        cloudDocId,
        reason: 'Document Firestore introuvable lors de la relecture de vérification.',
      };
    }

    const metaData = snap.data() as Record<string, unknown>;
    let reconstructedJson = '';
    if (Number(metaData.chunkCount || 0) === 0 && typeof metaData.payloadJson === 'string') {
      reconstructedJson = metaData.payloadJson;
    } else {
      const total = Number(metaData.chunkCount || 0);
      if (total <= 0) {
        return {
          ok: false,
          verified: false,
          cloudDocId,
          reason: 'Charge utile absente du document Firestore relu.',
        };
      }
      const parts: string[] = [];
      for (let i = 0; i < total; i++) {
        const chunkId = `${cloudDocId}_c${i}`;
        const cSnap = await getDocFromServer(doc(firestoreDb, CLOUD_BACKUP_CHUNKS_COLLECTION, chunkId));
        if (!cSnap.exists() || typeof cSnap.data()?.data !== 'string') {
          return {
            ok: false,
            verified: false,
            cloudDocId,
            reason: `Morceau Firestore #${i + 1}/${total} introuvable lors de la relecture.`,
          };
        }
        parts.push(String(cSnap.data().data));
      }
      reconstructedJson = parts.join('');
    }

    const parsedBack = JSON.parse(reconstructedJson) as Record<string, unknown>;
    const reReadCounts = computeRule15BackupCounts(parsedBack);
    const match = countsMatchExactly(expectedCounts, reReadCounts);
    if (!match.ok) {
      return {
        ok: false,
        verified: false,
        cloudDocId,
        reReadCounts,
        reason: `Écart détecté lors de la relecture Firestore : ${match.diffs.join(' ; ')}.`,
      };
    }

    const cloudVerifiedAt = new Date().toISOString();
    return {
      ok: true,
      verified: true,
      cloudDocId,
      cloudVerifiedAt,
      reReadCounts,
    };
  } catch (err) {
    return {
      ok: false,
      verified: false,
      reason: err instanceof Error ? err.message : 'Erreur lors de la réplication Firestore.',
    };
  }
}

export async function listCloudBackupsFromFirestore(): Promise<{
  available: boolean;
  backups: PlatformBackupRecord[];
  error?: string;
}> {
  await waitForFirebaseAuthReady();
  if (!isFirebaseAdminSignedIn()) {
    return {
      available: false,
      backups: [],
      error: 'Connectez la session Google Boss Firebase pour lister les sauvegardes permanentes Firestore.',
    };
  }
  try {
    let snap;
    try {
      const orderedQuery = query(
        collection(firestoreDb, CLOUD_BACKUP_COLLECTION),
        orderBy('createdAt', 'desc'),
        limit(30)
      );
      snap = await getDocs(orderedQuery);
    } catch {
      const fallbackQuery = query(
        collection(firestoreDb, CLOUD_BACKUP_COLLECTION),
        limit(30)
      );
      snap = await getDocs(fallbackQuery);
    }
    const list: PlatformBackupRecord[] = snap.docs
      .map((d): PlatformBackupRecord => {
        const data = d.data() as Record<string, unknown>;
        const rawTrigger = String(data.trigger || 'MANUEL_ADMIN');
        const trig = describeBackupTrigger(rawTrigger);
        const rawCounts = (data.counts && typeof data.counts === 'object'
          ? data.counts
          : {}) as Partial<BackupCategoryCounts>;
        const counts: BackupCategoryCounts = {
          membres: Number(rawCounts.membres || 0),
          providers: Number(rawCounts.providers || 0),
          photosMembres: Number(rawCounts.photosMembres || 0),
          paiements: Number(rawCounts.paiements || 0),
          abonnementsPayments: Number(rawCounts.abonnementsPayments || 0),
          employeePayments: Number(rawCounts.employeePayments || 0),
          historiques: Number(rawCounts.historiques || 0),
          adminLogs: Number(rawCounts.adminLogs || 0),
          traceabilityJournal: Number(rawCounts.traceabilityJournal || 0),
          conversations: Number(rawCounts.conversations || 0),
          callLogs: Number(rawCounts.callLogs || 0),
          reviews: Number(rawCounts.reviews || 0),
          devis: Number(rawCounts.devis || 0),
          factures: Number(rawCounts.factures || 0),
          commandes: Number(rawCounts.commandes || 0),
          publicites: Number(rawCounts.publicites || 0),
          candidatures: Number(rawCounts.candidatures || 0),
          demandes: Number(rawCounts.demandes || 0),
        };
        return {
          id: d.id,
          filename: String(data.filename || `${d.id}.json`),
          createdAt: String(data.createdAt || ''),
          type: data.type === 'automatique' ? 'automatique' : trig.type,
          trigger: rawTrigger,
          triggerLabel: String(data.triggerLabel || trig.label),
          status:
            data.status === 'echouee' || data.status === 'incomplete' ? data.status : 'reussie',
          failureReason: typeof data.failureReason === 'string' ? data.failureReason : undefined,
          verified: Boolean(data.verified),
          verifiedAt: typeof data.verifiedAt === 'string' ? data.verifiedAt : undefined,
          sizeBytes: Number(data.sizeBytes || 0),
          sha256: String(data.sha256 || ''),
          secretsStripped: Boolean(data.secretsStripped ?? true),
          storageLayer: 'firestore_cloud' as const,
          counts,
          cloudDocId: d.id,
          cloudVerifiedAt: typeof data.verifiedAt === 'string' ? data.verifiedAt : undefined,
        };
      })
      .sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
    return { available: true, backups: list };
  } catch (err) {
    return {
      available: false,
      backups: [],
      error: err instanceof Error ? err.message : 'Lecture Firestore sauvegardes_admin impossible.',
    };
  }
}

export async function loadCloudBackupPayload(cloudDocId: string): Promise<{
  ok: boolean;
  payload?: Record<string, unknown>;
  counts?: BackupCategoryCounts;
  record?: PlatformBackupRecord;
  error?: string;
}> {
  await waitForFirebaseAuthReady();
  if (!isFirebaseAdminSignedIn()) {
    return { ok: false, error: 'Session Google Boss Firebase requise pour lire cette sauvegarde Cloud.' };
  }
  try {
    const snap = await getDocFromServer(doc(firestoreDb, CLOUD_BACKUP_COLLECTION, cloudDocId));
    if (!snap.exists()) {
      return { ok: false, error: 'Sauvegarde introuvable dans Firestore.' };
    }
    const meta = snap.data() as Record<string, unknown>;
    let jsonText = '';
    const chunkCount = Number(meta.chunkCount || 0);
    if (chunkCount === 0 && typeof meta.payloadJson === 'string') {
      jsonText = meta.payloadJson;
    } else if (chunkCount > 0) {
      const parts: string[] = [];
      for (let i = 0; i < chunkCount; i++) {
        const cSnap = await getDocFromServer(
          doc(firestoreDb, CLOUD_BACKUP_CHUNKS_COLLECTION, `${cloudDocId}_c${i}`)
        );
        if (!cSnap.exists() || typeof cSnap.data()?.data !== 'string') {
          return { ok: false, error: `Morceau Cloud #${i + 1}/${chunkCount} manquant.` };
        }
        parts.push(String(cSnap.data().data));
      }
      jsonText = parts.join('');
    } else {
      return { ok: false, error: 'Contenu vide dans Firestore.' };
    }

    const parsed = stripSecretsDeep(JSON.parse(jsonText) as Record<string, unknown>);
    const counts = computeRule15BackupCounts(parsed);
    const rawTrigger = String(meta.trigger || 'MANUEL_ADMIN');
    const trig = describeBackupTrigger(rawTrigger);
    return {
      ok: true,
      payload: parsed,
      counts,
      record: {
        id: cloudDocId,
        filename: String(meta.filename || `${cloudDocId}.json`),
        createdAt: String(meta.createdAt || ''),
        type: meta.type === 'automatique' ? 'automatique' : trig.type,
        trigger: rawTrigger,
        triggerLabel: String(meta.triggerLabel || trig.label),
        status: meta.status === 'echouee' || meta.status === 'incomplete' ? meta.status : 'reussie',
        verified: Boolean(meta.verified),
        verifiedAt: typeof meta.verifiedAt === 'string' ? meta.verifiedAt : undefined,
        sizeBytes: Number(meta.sizeBytes || new Blob([jsonText]).size),
        sha256: String(meta.sha256 || ''),
        secretsStripped: true,
        storageLayer: 'firestore_cloud',
        counts,
        cloudDocId,
        cloudVerifiedAt: typeof meta.verifiedAt === 'string' ? meta.verifiedAt : undefined,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erreur lecture sauvegarde Firestore.',
    };
  }
}
