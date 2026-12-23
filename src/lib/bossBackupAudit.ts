import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  query,
  Timestamp,
} from 'firebase/firestore';
import { getMetadata, listAll, ref, type StorageReference } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import { api } from './api.ts';
import {
  ensureAdminFirebaseSession,
  firebaseAuth,
  firebaseStorage,
  firestoreDb,
  isFirebaseAdminSignedIn,
  OperationType,
  type FirestoreErrorInfo,
} from './firebase.ts';

export const FIRESTORE_AUDIT_COLLECTIONS = [
  'admins',
  'system_meta',
  'parametres',
  'settings',
  'broadcasts',
  'categories',
  'banners',
  'partenaires',
  'partners',
  'ad_media_chunks',
  'pubs',
  'videos',
  'images',
  'publications',
  'publications_ville',
  'publicites',
  'campagnes_publicitaires',
  'panneau_publicitaire',
  'produits_marche',
  'experts',
  'entreprises',
  'abonnes',
  'cvs',
  'users',
  'utilisateurs',
  'signalements',
  'remarques_clients',
  'cms_public_contents',
  'demandes',
  'demandes_elargissement',
  'vendeurs',
  'fournisseurs',
  'candidats_emploi',
  'alertes_sos',
  'abonnements',
  'references_utilisees',
  'tentatives_bloquees',
  'verifications_identite',
  'paiements_recus',
  'reclamations',
  'admin_private_vault',
  'postes_nayopro',
  'dossiers_employes',
  'codes_acces_postes',
  'rapports_hierarchie',
  'paiements_employes',
  'alertes_securite_patron',
  'autorisations_patron',
  'auteurs',
  'livres',
  'livres_vues',
  'livres_vues_stats',
  'nayo_tv_pubs',
  'notifications_auteurs',
  'communaute_publications',
  'communaute_groupes',
  'communaute_membres_groupes',
  'communaute_commentaires',
  'marche_services',
  'assistant_messages',
  'conditions',
  'langues',
  'commandes',
  'points',
] as const;

export const STORAGE_AUDIT_PREFIXES = [
  'panneau_publicitaire',
  'publications',
  'pubs',
  'images',
  'videos',
  'audios',
  'cms_public',
  'admin_private',
  'products',
  'orders',
  'public',
  'uploads',
] as const;

export interface FirestoreExportDocEntry {
  id: string;
  data: Record<string, unknown>;
}

export interface StorageInventoryEntry {
  fullPath: string;
  name: string;
  folderRoot: string;
  bucket: string;
  sizeBytes: number;
  contentType: string;
  timeCreated: string;
  updated: string;
  md5Hash: string;
  isPrivateAdminFolder: boolean;
}

export interface SampleReadProof {
  connectionTestOk: boolean;
  connectionTestNote: string;
  sampleCollection: string;
  sampleDocId: string;
  sampleKeys: string[];
  verifiedAtIso: string;
}

export interface BossCompleteBackupReport {
  meta: {
    backupFilename: string;
    storageInventoryFilename: string;
    generatedAtIso: string;
    generatedAtKinshasa: string;
    projectId: string;
    firestoreDatabaseId: string;
    storageBucket: string;
    bossEmail: string;
    bossUid: string;
    readOnly: true;
  };
  proofs: {
    totalCollectionsScanned: number;
    nonEmptyCollectionsCount: number;
    failedCollectionsCount: number;
    totalFirestoreDocuments: number;
    totalStorageFiles: number;
    totalStorageBytes: number;
    criticalCounts: Record<string, number>;
    collectionCounts: Record<string, number>;
    storageFolderCounts: Record<string, number>;
    sampleReadProof: SampleReadProof;
    localServerCounts?: Record<string, number>;
  };
  firestore: {
    collections: Record<string, FirestoreExportDocEntry[]>;
    errors: Record<string, string>;
  };
  storage: {
    files: StorageInventoryEntry[];
    errors: Record<string, string>;
  };
  localServerSnapshot?: unknown;
}

function serializeFirestoreValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (val instanceof Timestamp) {
    return { __type: 'Timestamp', iso: val.toDate().toISOString() };
  }
  if (
    typeof val === 'object' &&
    typeof (val as { toDate?: () => Date }).toDate === 'function'
  ) {
    try {
      return {
        __type: 'Timestamp',
        iso: (val as { toDate: () => Date }).toDate().toISOString(),
      };
    } catch {
      return String(val);
    }
  }
  if (Array.isArray(val)) {
    return val.map((item) => serializeFirestoreValue(item));
  }
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = serializeFirestoreValue(v);
    }
    return out;
  }
  return val;
}

function buildStructuredFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: firebaseAuth.currentUser?.uid,
      email: firebaseAuth.currentUser?.email,
      emailVerified: firebaseAuth.currentUser?.emailVerified,
      isAnonymous: firebaseAuth.currentUser?.isAnonymous,
      tenantId: firebaseAuth.currentUser?.tenantId,
      providerInfo:
        firebaseAuth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
  };
}

function formatKinshasaTimestamp(date: Date): { fileStamp: string; display: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Kinshasa',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  return {
    fileStamp: `${get('year')}-${get('month')}-${get('day')}_${get('hour')}${get('minute')}${get('second')}`,
    display: `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}:${get('second')} (Kinshasa UTC+1)`,
  };
}

async function listStoragePrefixRecursive(
  prefixRef: StorageReference,
  visitedPaths: Set<string>,
  results: StorageInventoryEntry[],
  errors: Record<string, string>,
  onProgress?: (msg: string) => void
): Promise<void> {
  try {
    const res = await listAll(prefixRef);
    for (const itemRef of res.items) {
      if (visitedPaths.has(itemRef.fullPath)) continue;
      visitedPaths.add(itemRef.fullPath);
      const folderRoot = itemRef.fullPath.split('/')[0] || '';
      try {
        const meta = await getMetadata(itemRef);
        results.push({
          fullPath: itemRef.fullPath,
          name: meta.name || itemRef.name,
          folderRoot,
          bucket: meta.bucket || firebaseConfig.storageBucket,
          sizeBytes: Number(meta.size || 0),
          contentType: meta.contentType || 'application/octet-stream',
          timeCreated: meta.timeCreated || '',
          updated: meta.updated || '',
          md5Hash: meta.md5Hash || '',
          isPrivateAdminFolder: folderRoot === 'admin_private',
        });
      } catch (metaErr) {
        results.push({
          fullPath: itemRef.fullPath,
          name: itemRef.name,
          folderRoot,
          bucket: firebaseConfig.storageBucket,
          sizeBytes: 0,
          contentType: 'metadata-unreadable',
          timeCreated: '',
          updated: '',
          md5Hash: '',
          isPrivateAdminFolder: folderRoot === 'admin_private',
        });
        errors[`meta:${itemRef.fullPath}`] =
          metaErr instanceof Error ? metaErr.message : String(metaErr);
      }
    }
    for (const subRef of res.prefixes) {
      onProgress?.(`Inventaire Storage : ${subRef.fullPath} (${results.length} fichiers)...`);
      await listStoragePrefixRecursive(subRef, visitedPaths, results, errors, onProgress);
    }
  } catch (err) {
    errors[prefixRef.fullPath || '(root)'] =
      err instanceof Error ? err.message : String(err);
  }
}

export async function runBossReadOnlyBackupAndInventory(
  onProgress?: (step: string) => void
): Promise<BossCompleteBackupReport> {
  onProgress?.('Vérification de la session Boss Google authentifiée...');
  const bossUser = await ensureAdminFirebaseSession({
    interactive: true,
    forceTokenRefresh: true,
  });
  if (!isFirebaseAdminSignedIn(bossUser)) {
    throw new Error('Action réservée strictement à la session Boss authentifiée.');
  }

  const now = new Date();
  const { fileStamp, display: kinshasaDisplay } = formatKinshasaTimestamp(now);
  const backupFilename = `NAYOPRO-firestore-storage-backup-${fileStamp}.json`;
  const storageInventoryFilename = `NAYOPRO-storage-inventory-${fileStamp}.csv`;

  const collectionsData: Record<string, FirestoreExportDocEntry[]> = {};
  const collectionCounts: Record<string, number> = {};
  const firestoreErrors: Record<string, string> = {};
  let totalFirestoreDocuments = 0;

  // Test de connectivité serveur Firestore (read-only)
  let connectionTestOk = false;
  let connectionTestNote = '';
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
    connectionTestOk = true;
    connectionTestNote = 'Lecture serveur Firestore (test/connection) réussie.';
  } catch (err) {
    connectionTestNote = err instanceof Error ? err.message : String(err);
  }

  const discoveredUserIds = new Set<string>([bossUser.uid]);
  let sampleCollection = '';
  let sampleDocId = '';
  let sampleKeys: string[] = [];

  for (let i = 0; i < FIRESTORE_AUDIT_COLLECTIONS.length; i += 1) {
    const colName = FIRESTORE_AUDIT_COLLECTIONS[i];
    onProgress?.(
      `Lecture Firestore (${i + 1}/${FIRESTORE_AUDIT_COLLECTIONS.length}) : ${colName}...`
    );
    try {
      const snap = await getDocs(query(collection(firestoreDb, colName), limit(2500)));
      const docsList: FirestoreExportDocEntry[] = snap.docs.map((d) => {
        const serialized = serializeFirestoreValue(d.data()) as Record<string, unknown>;
        if (colName === 'users' || colName === 'utilisateurs') {
          discoveredUserIds.add(d.id);
          if (typeof serialized.uid === 'string' && serialized.uid.trim()) {
            discoveredUserIds.add(serialized.uid.trim());
          }
          if (typeof serialized.ownerUid === 'string' && serialized.ownerUid.trim()) {
            discoveredUserIds.add(serialized.ownerUid.trim());
          }
        }
        return {
          id: d.id,
          data: serialized,
        };
      });
      collectionsData[colName] = docsList;
      collectionCounts[colName] = docsList.length;
      totalFirestoreDocuments += docsList.length;

      if (!sampleDocId && docsList.length > 0) {
        sampleCollection = colName;
        sampleDocId = docsList[0].id;
        sampleKeys = Object.keys(docsList[0].data).slice(0, 12);
      }
    } catch (err) {
      const info = buildStructuredFirestoreError(err, OperationType.LIST, colName);
      console.warn('Backup Firestore read notice:', JSON.stringify(info));
      collectionsData[colName] = [];
      collectionCounts[colName] = 0;
      firestoreErrors[colName] = info.error;
    }
  }

  // Vérification spécifique des documents actuels nommés s'ils existent hors liste ou pour preuve d'échantillon
  for (const [colName, docId] of [
    ['panneau_publicitaire', 'actuel'],
    ['nayo_tv_pubs', 'actuel'],
  ] as const) {
    if (!collectionsData[colName]?.some((d) => d.id === docId)) {
      try {
        const singleSnap = await getDoc(doc(firestoreDb, colName, docId));
        if (singleSnap.exists()) {
          const entry: FirestoreExportDocEntry = {
            id: singleSnap.id,
            data: serializeFirestoreValue(singleSnap.data()) as Record<string, unknown>,
          };
          collectionsData[colName] = [...(collectionsData[colName] || []), entry];
          collectionCounts[colName] = collectionsData[colName].length;
          totalFirestoreDocuments += 1;
          if (!sampleDocId) {
            sampleCollection = colName;
            sampleDocId = singleSnap.id;
            sampleKeys = Object.keys(entry.data).slice(0, 12);
          }
        }
      } catch {
        // Ignoré si déjà signalé au scan collection
      }
    }
  }

  // Inventaire Firebase Storage (strictement lecture seule : listAll + getMetadata)
  const storageFiles: StorageInventoryEntry[] = [];
  const storageErrors: Record<string, string> = {};
  const visitedStoragePaths = new Set<string>();

  for (const prefix of STORAGE_AUDIT_PREFIXES) {
    onProgress?.(`Inventaire Firebase Storage : /${prefix}...`);
    await listStoragePrefixRecursive(
      ref(firebaseStorage, prefix),
      visitedStoragePaths,
      storageFiles,
      storageErrors,
      onProgress
    );
  }

  // Scanner aussi /users/<uid> découverts (car la racine /users/{userId} dépend du userId)
  for (const uid of discoveredUserIds) {
    if (!uid || !/^[a-zA-Z0-9_-]{3,128}$/.test(uid)) continue;
    onProgress?.(`Inventaire Firebase Storage : /users/${uid}...`);
    await listStoragePrefixRecursive(
      ref(firebaseStorage, `users/${uid}`),
      visitedStoragePaths,
      storageFiles,
      storageErrors,
      onProgress
    );
  }

  storageFiles.sort((a, b) => a.fullPath.localeCompare(b.fullPath));
  const totalStorageBytes = storageFiles.reduce((acc, f) => acc + (f.sizeBytes || 0), 0);
  const storageFolderCounts: Record<string, number> = {};
  for (const f of storageFiles) {
    storageFolderCounts[f.folderRoot || 'root'] =
      (storageFolderCounts[f.folderRoot || 'root'] || 0) + 1;
  }

  // Copie en lecture seule de l'état serveur Express pour comparaison/sécurité additionnelle
  let localServerSnapshot: unknown = undefined;
  let localServerCounts: Record<string, number> | undefined = undefined;
  try {
    onProgress?.('Lecture de la base serveur locale en complément...');
    const srvExport = (await api.adminExportData()) as { data?: Record<string, unknown> };
    localServerSnapshot = srvExport;
    const rawData = (srvExport?.data && typeof srvExport.data === 'object'
      ? srvExport.data
      : srvExport) as Record<string, unknown>;
    if (rawData && typeof rawData === 'object') {
      localServerCounts = {};
      for (const [k, v] of Object.entries(rawData)) {
        if (Array.isArray(v)) localServerCounts[k] = v.length;
      }
    }
  } catch {
    // Non bloquant : l'export Firestore + Storage reste complet même si la session serveur diffère
  }

  const criticalKeys = [
    'users',
    'utilisateurs',
    'publications',
    'publications_ville',
    'publicites',
    'produits_marche',
    'commandes',
    'demandes',
    'abonnements',
    'paiements_recus',
    'parametres',
    'settings',
    'communaute_publications',
    'communaute_groupes',
    'communaute_commentaires',
    'admin_private_vault',
    'cms_public_contents',
    'livres',
    'auteurs',
    'experts',
    'entreprises',
  ];
  const criticalCounts: Record<string, number> = {};
  for (const k of criticalKeys) {
    criticalCounts[k] = collectionCounts[k] ?? 0;
  }

  const nonEmptyCollectionsCount = Object.values(collectionCounts).filter((c) => c > 0).length;

  onProgress?.('Sauvegarde et inventaire prêts.');

  return {
    meta: {
      backupFilename,
      storageInventoryFilename,
      generatedAtIso: now.toISOString(),
      generatedAtKinshasa: kinshasaDisplay,
      projectId: firebaseConfig.projectId,
      firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
      storageBucket: firebaseConfig.storageBucket,
      bossEmail: bossUser.email || '',
      bossUid: bossUser.uid,
      readOnly: true,
    },
    proofs: {
      totalCollectionsScanned: FIRESTORE_AUDIT_COLLECTIONS.length,
      nonEmptyCollectionsCount,
      failedCollectionsCount: Object.keys(firestoreErrors).length,
      totalFirestoreDocuments,
      totalStorageFiles: storageFiles.length,
      totalStorageBytes,
      criticalCounts,
      collectionCounts,
      storageFolderCounts,
      sampleReadProof: {
        connectionTestOk,
        connectionTestNote,
        sampleCollection: sampleCollection || 'test',
        sampleDocId: sampleDocId || 'connection',
        sampleKeys,
        verifiedAtIso: now.toISOString(),
      },
      localServerCounts,
    },
    firestore: {
      collections: collectionsData,
      errors: firestoreErrors,
    },
    storage: {
      files: storageFiles,
      errors: storageErrors,
    },
    localServerSnapshot,
  };
}

export function triggerDownloadJsonReport(report: BossCompleteBackupReport): void {
  const jsonStr = JSON.stringify(report, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = report.meta.backupFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function triggerDownloadStorageCsv(report: BossCompleteBackupReport): void {
  const escapeCsv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = [
    'fullPath',
    'folderRoot',
    'name',
    'sizeBytes',
    'contentType',
    'timeCreated',
    'updated',
    'bucket',
    'isPrivateAdminFolder',
    'md5Hash',
  ];
  const rows = [
    headers.join(','),
    ...report.storage.files.map((f) =>
      [
        escapeCsv(f.fullPath),
        escapeCsv(f.folderRoot),
        escapeCsv(f.name),
        escapeCsv(f.sizeBytes),
        escapeCsv(f.contentType),
        escapeCsv(f.timeCreated),
        escapeCsv(f.updated),
        escapeCsv(f.bucket),
        escapeCsv(f.isPrivateAdminFolder ? 'OUI_ADMIN_ONLY' : 'NON'),
        escapeCsv(f.md5Hash),
      ].join(',')
    ),
  ];
  const blob = new Blob([`\uFEFF${rows.join('\n')}`], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = report.meta.storageInventoryFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
