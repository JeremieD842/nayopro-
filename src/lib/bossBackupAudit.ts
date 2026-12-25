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
import { stripSecretsDeep } from './safeBackupUtils.ts';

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
  provider: 'Cloudinary' | 'Firebase Storage' | 'Supabase Storage';
  sourceUrl?: string;
  referencedIn?: string[];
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
    storageProviderCounts: Record<string, number>;
    binaryMediaNotice: string;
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
    notes: string[];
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

function extractHostedMediaUrlsRecursive(
  val: unknown,
  sourceLabel: string,
  urlToRefs: Map<string, Set<string>>,
  depth = 0
): void {
  if (depth > 10 || !val) return;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (
      /^https:\/\/(res\.cloudinary\.com|firebasestorage\.googleapis\.com|storage\.googleapis\.com|[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/)/i.test(
        trimmed
      )
    ) {
      const clean = trimmed.split('?')[0];
      let refs = urlToRefs.get(clean);
      if (!refs) {
        refs = new Set<string>();
        urlToRefs.set(clean, refs);
      }
      refs.add(sourceLabel);
    }
    return;
  }
  if (Array.isArray(val)) {
    for (const item of val) {
      extractHostedMediaUrlsRecursive(item, sourceLabel, urlToRefs, depth + 1);
    }
    return;
  }
  if (typeof val === 'object') {
    for (const v of Object.values(val as Record<string, unknown>)) {
      extractHostedMediaUrlsRecursive(v, sourceLabel, urlToRefs, depth + 1);
    }
  }
}

function parseCloudinaryUrlClient(rawUrl: string): {
  bucket: string;
  fullPath: string;
  folderRoot: string;
  name: string;
} | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname.toLowerCase() !== 'res.cloudinary.com') return null;
    const match = parsed.pathname.match(/^\/([^/]+)\/(image|video|raw)\/upload\/(?:v\d+\/)?(.+)$/i);
    if (!match) return null;
    const fullPath = decodeURIComponent(match[3]).replace(/^\/+/, '');
    const parts = fullPath.split('/').filter(Boolean);
    return {
      bucket: `cloudinary:${match[1]}`,
      fullPath,
      folderRoot: parts.length > 1 ? parts[0] : 'cloudinary',
      name: parts[parts.length - 1] || fullPath,
    };
  } catch {
    return null;
  }
}

async function listStoragePrefixRecursive(
  prefixRef: StorageReference,
  visitedPaths: Set<string>,
  results: StorageInventoryEntry[],
  errors: Record<string, string>,
  onProgress?: (msg: string) => void
): Promise<'ok' | 'bucket_missing'> {
  try {
    const res = await listAll(prefixRef);
    for (const itemRef of res.items) {
      const dedupKey = `firebase:${itemRef.fullPath.toLowerCase()}`;
      if (visitedPaths.has(dedupKey)) continue;
      visitedPaths.add(dedupKey);
      const folderRoot = itemRef.fullPath.split('/')[0] || '';
      try {
        const meta = await getMetadata(itemRef);
        results.push({
          fullPath: itemRef.fullPath,
          name: meta.name || itemRef.name,
          folderRoot,
          bucket: meta.bucket || firebaseConfig.storageBucket,
          provider: 'Firebase Storage',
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
          provider: 'Firebase Storage',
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
      onProgress?.(`Inventaire Firebase Storage : ${subRef.fullPath} (${results.length} fichiers)...`);
      await listStoragePrefixRecursive(subRef, visitedPaths, results, errors, onProgress);
    }
    return 'ok';
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'storage/bucket-not-found' ||
      code === 'storage/project-not-found' ||
      /404|not found|bucket-not-found/i.test(msg)
    ) {
      return 'bucket_missing';
    }
    errors[prefixRef.fullPath || '(root)'] = msg;
    return 'ok';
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
  const discoveredMediaUrlRefs = new Map<string, Set<string>>();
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
        extractHostedMediaUrlsRecursive(serialized, `${colName}/${d.id}`, discoveredMediaUrlRefs);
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
          extractHostedMediaUrlsRecursive(entry.data, `${colName}/${singleSnap.id}`, discoveredMediaUrlRefs);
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

  // 1. Inventaire Firebase Storage (strictement lecture seule)
  const storageFiles: StorageInventoryEntry[] = [];
  const storageErrors: Record<string, string> = {};
  const storageNotes: string[] = [];
  const visitedStorageKeys = new Set<string>();

  let firebaseBucketMissing = false;
  for (const prefix of STORAGE_AUDIT_PREFIXES) {
    onProgress?.(`Inventaire Firebase Storage : /${prefix}...`);
    const status = await listStoragePrefixRecursive(
      ref(firebaseStorage, prefix),
      visitedStorageKeys,
      storageFiles,
      storageErrors,
      onProgress
    );
    if (status === 'bucket_missing') {
      firebaseBucketMissing = true;
      storageNotes.push(
        `Firebase Storage (${firebaseConfig.storageBucket}) : bucket non activé (HTTP 404) — 0 fichier. Les médias réels (vidéos/photos) sont hébergés sur Cloudinary.`
      );
      break;
    }
  }

  if (!firebaseBucketMissing) {
    for (const uid of discoveredUserIds) {
      if (!uid || !/^[a-zA-Z0-9_-]{3,128}$/.test(uid)) continue;
      onProgress?.(`Inventaire Firebase Storage : /users/${uid}...`);
      const st = await listStoragePrefixRecursive(
        ref(firebaseStorage, `users/${uid}`),
        visitedStorageKeys,
        storageFiles,
        storageErrors,
        onProgress
      );
      if (st === 'bucket_missing') break;
    }
  }

  // 2. Inventaire réel des médias hébergés (Cloudinary + Supabase + liens Firestore/Serveur vérifiés par HTTP HEAD)
  onProgress?.('Inventaire réel des médias hébergés (Cloudinary & URLs Firestore)...');
  const candidateUrls = Array.from(discoveredMediaUrlRefs.keys());
  let serverInventorySucceeded = false;
  try {
    const inv = await api.adminInventoryMediaFiles(candidateUrls);
    serverInventorySucceeded = Boolean(inv?.ok);
    for (const note of inv?.notes || []) {
      storageNotes.push(note);
    }
    for (const f of inv?.files || []) {
      const dedupKey = `${f.provider.toLowerCase()}:${f.fullPath.toLowerCase()}`;
      if (visitedStorageKeys.has(dedupKey)) continue;
      visitedStorageKeys.add(dedupKey);
      const refSet = discoveredMediaUrlRefs.get((f.sourceUrl || '').split('?')[0]);
      storageFiles.push({
        fullPath: f.fullPath,
        name: f.name,
        folderRoot: f.folderRoot,
        bucket: f.bucket,
        provider: f.provider,
        sourceUrl: f.sourceUrl,
        referencedIn: refSet ? Array.from(refSet) : undefined,
        sizeBytes: f.sizeBytes,
        contentType: f.contentType,
        timeCreated: f.timeCreated,
        updated: f.updated,
        md5Hash: f.md5Hash,
        isPrivateAdminFolder: f.isPrivateAdminFolder,
      });
    }
  } catch {
    // Repli navigateur direct sur Cloudinary (CORS Content-Length exposé) si session serveur indisponible
  }

  if (!serverInventorySucceeded && candidateUrls.length > 0) {
    for (const url of candidateUrls) {
      const parsed = parseCloudinaryUrlClient(url);
      if (!parsed) continue;
      const dedupKey = `cloudinary:${parsed.fullPath.toLowerCase()}`;
      if (visitedStorageKeys.has(dedupKey)) continue;
      try {
        const resp = await fetch(url, { method: 'HEAD' });
        if (!resp.ok) continue;
        visitedStorageKeys.add(dedupKey);
        const lastMod = resp.headers.get('last-modified') || '';
        const isoDate = lastMod && !Number.isNaN(Date.parse(lastMod)) ? new Date(lastMod).toISOString() : '';
        const refSet = discoveredMediaUrlRefs.get(url);
        storageFiles.push({
          fullPath: parsed.fullPath,
          name: parsed.name,
          folderRoot: parsed.folderRoot,
          bucket: parsed.bucket,
          provider: 'Cloudinary',
          sourceUrl: url,
          referencedIn: refSet ? Array.from(refSet) : undefined,
          sizeBytes: Number(resp.headers.get('content-length') || 0) || 0,
          contentType: resp.headers.get('content-type') || 'application/octet-stream',
          timeCreated: isoDate,
          updated: isoDate,
          md5Hash: (resp.headers.get('etag') || '').replace(/"/g, ''),
          isPrivateAdminFolder: false,
        });
      } catch {
        // Ignorer si bloqué réseau
      }
    }
  }

  storageFiles.sort((a, b) => a.fullPath.localeCompare(b.fullPath));
  const totalStorageBytes = storageFiles.reduce((acc, f) => acc + (f.sizeBytes || 0), 0);
  const storageFolderCounts: Record<string, number> = {};
  const storageProviderCounts: Record<string, number> = {};
  for (const f of storageFiles) {
    storageFolderCounts[f.folderRoot || 'root'] =
      (storageFolderCounts[f.folderRoot || 'root'] || 0) + 1;
    const prov = f.provider || 'Firebase Storage';
    storageProviderCounts[prov] = (storageProviderCounts[prov] || 0) + 1;
  }

  // Copie en lecture seule (nettoyée de tout secret) de l'état serveur Express pour comparaison/sécurité additionnelle
  let localServerSnapshot: unknown = undefined;
  let localServerCounts: Record<string, number> | undefined = undefined;
  try {
    onProgress?.('Lecture de la base serveur locale en complément...');
    const srvExport = (await api.adminExportData()) as { data?: Record<string, unknown> };
    localServerSnapshot = stripSecretsDeep(srvExport);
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
    // Non bloquant : l'export Firestore + Médias reste complet même si la session serveur diffère
  }

  const criticalKeys = [
    'users',
    'utilisateurs',
    'publications',
    'publications_ville',
    'publicites',
    'produits_marche',
    'commandes',
    'points',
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
  const binaryMediaNotice =
    'Les URLs permanentes, tailles réelles vérifiées (HTTP 200), types MIME et liens Firestore des médias (vidéos/photos Cloudinary) sont inventoriés et sauvegardés dans cet export. Les fichiers binaires vidéo lourds restent hébergés sur Cloudinary et ne sont pas copiés en binaire dans le JSON.';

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
      storageProviderCounts,
      binaryMediaNotice,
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
      notes: storageNotes,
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
    'provider',
    'fullPath',
    'folderRoot',
    'name',
    'sizeBytes',
    'contentType',
    'timeCreated',
    'updated',
    'bucket',
    'sourceUrl',
    'referencedIn',
    'isPrivateAdminFolder',
    'md5Hash',
  ];
  const rows = [
    headers.join(','),
    ...report.storage.files.map((f) =>
      [
        escapeCsv(f.provider || 'Firebase Storage'),
        escapeCsv(f.fullPath),
        escapeCsv(f.folderRoot),
        escapeCsv(f.name),
        escapeCsv(f.sizeBytes),
        escapeCsv(f.contentType),
        escapeCsv(f.timeCreated),
        escapeCsv(f.updated),
        escapeCsv(f.bucket),
        escapeCsv(f.sourceUrl || ''),
        escapeCsv((f.referencedIn || []).join(' ; ')),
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
