import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import {
  deleteObject,
  getBlob,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import type {
  AdminPrivateVaultItem,
  CmsContentType,
  CmsMediaType,
  CmsPublicContent,
  CmsPublicStatus,
  FileTrashRecord,
  VaultItemCategory,
  VaultItemStatus,
} from '../types.ts';
import {
  ensureAdminFirebaseSession,
  firebaseStorage,
  firestoreDb,
  handleFirestoreError,
  isFirebaseAdminSignedIn,
  OperationType,
} from './firebase.ts';
import {
  detectMaliciousPayload,
  sanitizeSafeHttpUrl,
  sanitizeUserInput,
  validateSafeUploadFileName,
} from './security.ts';

export const CMS_COLLECTIONS = {
  publicContents: 'cms_public_contents',
  privateVault: 'admin_private_vault',
  fileTrash: 'fichiers_corbeille',
  fileMetadata: 'fichiers_metadonnees',
} as const;

export const CMS_STORAGE_FOLDERS = {
  public: 'cms_public',
  private: 'admin_private',
} as const;

const ALLOWED_PUBLIC_EXTENSIONS = [
  'jpg', 'jpeg', 'png', 'webp',
  'mp4', 'mov', 'webm',
  'mp3', 'wav', 'ogg', 'aac', 'm4a',
  'pdf',
];

const ALLOWED_PRIVATE_EXTENSIONS = [
  'pdf', 'txt', 'csv', 'json', 'zip', 'doc', 'docx', 'xls', 'xlsx',
  'jpg', 'jpeg', 'png', 'webp',
  'mp4', 'mov', 'webm',
  'mp3', 'wav', 'ogg', 'aac', 'm4a',
];

function timestampToIso(val: unknown): string | undefined {
  if (!val) return undefined;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return undefined;
    }
  }
  if (typeof val === 'string') return val;
  return undefined;
}

export function buildSafeCmsId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'cms';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  return `${cleanPrefix}_${Date.now().toString(36)}_${rand}`.slice(0, 128);
}

function sanitizeFileSegment(fileName: string): string {
  const cleaned = fileName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .slice(0, 120);
  return cleaned || `file_${Date.now()}`;
}

function inferMimeType(file: File): string {
  if (file.type && file.type.trim()) return file.type.trim().toLowerCase();
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const map: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    webm: 'video/webm',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    aac: 'audio/aac',
    m4a: 'audio/mp4',
    pdf: 'application/pdf',
    txt: 'text/plain',
    csv: 'text/csv',
    json: 'application/json',
    zip: 'application/zip',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };
  return map[ext] || 'application/octet-stream';
}

function assertCleanText(val: string, fieldLabel: string): void {
  const check = detectMaliciousPayload(val);
  if (check.malicious) {
    throw new Error(`${fieldLabel} rejeté par la sécurité : ${check.reason || 'contenu interdit'}`);
  }
}

function mapCmsDoc(id: string, raw: DocumentData): CmsPublicContent {
  return {
    id,
    contentType: (raw.contentType as CmsContentType) || 'ANNOUNCEMENT',
    title: String(raw.title || ''),
    summary: typeof raw.summary === 'string' ? raw.summary : undefined,
    body: typeof raw.body === 'string' ? raw.body : undefined,
    category: typeof raw.category === 'string' ? raw.category : undefined,
    priceLabel: typeof raw.priceLabel === 'string' ? raw.priceLabel : undefined,
    ctaLabel: typeof raw.ctaLabel === 'string' ? raw.ctaLabel : undefined,
    ctaUrl: typeof raw.ctaUrl === 'string' ? raw.ctaUrl : undefined,
    whatsappLink: typeof raw.whatsappLink === 'string' ? raw.whatsappLink : undefined,
    mediaType: (raw.mediaType as CmsMediaType) || 'NONE',
    mediaUrls: Array.isArray(raw.mediaUrls) ? raw.mediaUrls.filter((u): u is string => typeof u === 'string') : [],
    thumbnailUrl: typeof raw.thumbnailUrl === 'string' ? raw.thumbnailUrl : undefined,
    storagePaths: Array.isArray(raw.storagePaths) ? raw.storagePaths.filter((s): s is string => typeof s === 'string') : undefined,
    tags: Array.isArray(raw.tags) ? raw.tags.filter((t): t is string => typeof t === 'string') : undefined,
    status: (raw.status as CmsPublicStatus) || 'DRAFT',
    visibility: 'PUBLIC',
    pinnedTop: raw.pinnedTop === true,
    order: typeof raw.order === 'number' ? raw.order : 0,
    publishedAt: timestampToIso(raw.publishedAt) ?? null,
    archivedAt: timestampToIso(raw.archivedAt) ?? null,
    authorUid: String(raw.authorUid || ''),
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

function sortCmsPublicItems(items: CmsPublicContent[]): CmsPublicContent[] {
  return [...items].sort((a, b) => {
    const pinDiff = (b.pinnedTop ? 1 : 0) - (a.pinnedTop ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    const orderDiff = (a.order ?? 0) - (b.order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    const dateA = Date.parse(a.publishedAt || a.updatedAt || a.createdAt || '') || 0;
    const dateB = Date.parse(b.publishedAt || b.updatedAt || b.createdAt || '') || 0;
    return dateB - dateA;
  });
}

function mapVaultDoc(id: string, raw: DocumentData): AdminPrivateVaultItem {
  return {
    id,
    title: String(raw.title || ''),
    category: (raw.category as VaultItemCategory) || 'CONFIDENTIAL_DOC',
    notes: typeof raw.notes === 'string' ? raw.notes : undefined,
    referenceCode: typeof raw.referenceCode === 'string' ? raw.referenceCode : undefined,
    storagePath: typeof raw.storagePath === 'string' ? raw.storagePath : undefined,
    fileName: typeof raw.fileName === 'string' ? raw.fileName : undefined,
    mimeType: typeof raw.mimeType === 'string' ? raw.mimeType : undefined,
    sizeBytes: typeof raw.sizeBytes === 'number' ? raw.sizeBytes : undefined,
    sha256: typeof raw.sha256 === 'string' ? raw.sha256 : undefined,
    tags: Array.isArray(raw.tags) ? raw.tags.filter((t): t is string => typeof t === 'string') : undefined,
    status: (raw.status as VaultItemStatus) || 'PRIVATE',
    visibility: 'ADMIN_ONLY',
    ownerUid: String(raw.ownerUid || ''),
    archivedAt: timestampToIso(raw.archivedAt) ?? null,
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

function sortVaultItems(items: AdminPrivateVaultItem[]): AdminPrivateVaultItem[] {
  return [...items].sort((a, b) => {
    const dateA = Date.parse(a.updatedAt || a.createdAt || '') || 0;
    const dateB = Date.parse(b.updatedAt || b.createdAt || '') || 0;
    return dateB - dateA;
  });
}

// ---------------------------------------------------------------------------
// 1. LECTURE PUBLIQUE TEMPS RÉEL (uniquement status == 'PUBLISHED')
// ---------------------------------------------------------------------------
export function subscribePublishedCmsContents(
  onData: (items: CmsPublicContent[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = CMS_COLLECTIONS.publicContents;
  const q = query(
    collection(firestoreDb, path),
    where('status', '==', 'PUBLISHED'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapCmsDoc(d.id, d.data()))
        .filter((item) => item.status === 'PUBLISHED');
      onData(sortCmsPublicItems(list));
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function fetchPublishedCmsContents(): Promise<CmsPublicContent[]> {
  const path = CMS_COLLECTIONS.publicContents;
  try {
    const q = query(
      collection(firestoreDb, path),
      where('status', '==', 'PUBLISHED'),
      limit(60)
    );
    const snap = await getDocs(q);
    return sortCmsPublicItems(
      snap.docs.map((d) => mapCmsDoc(d.id, d.data())).filter((i) => i.status === 'PUBLISHED')
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------------------------
// 2. GESTION ADMIN CMS PUBLIC (cms_public_contents + Storage /cms_public/)
// ---------------------------------------------------------------------------
export async function fetchAdminCmsContents(): Promise<CmsPublicContent[]> {
  await ensureAdminFirebaseSession();
  const path = CMS_COLLECTIONS.publicContents;
  try {
    const q = query(collection(firestoreDb, path), limit(200));
    const snap = await getDocs(q);
    return sortCmsPublicItems(snap.docs.map((d) => mapCmsDoc(d.id, d.data())));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeAdminCmsContents(
  onData: (items: CmsPublicContent[]) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!isFirebaseAdminSignedIn()) {
    return () => {};
  }
  const path = CMS_COLLECTIONS.publicContents;
  const q = query(collection(firestoreDb, path), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(sortCmsPublicItems(snap.docs.map((d) => mapCmsDoc(d.id, d.data()))));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function uploadCmsPublicFile(
  contentId: string,
  file: File,
  onProgress?: (pct: number) => void,
  cmsStatus: CmsPublicStatus = 'PUBLISHED'
): Promise<{ storagePath: string; downloadUrl: string; mediaKind: 'PHOTO' | 'VIDEO' | 'OTHER' }> {
  await ensureAdminFirebaseSession();
  if (cmsStatus !== 'PUBLISHED') {
    throw new Error(
      'Sécurité CMS : un contenu DRAFT ou ARCHIVED ne peut jamais être téléversé dans /cms_public/. Passez le statut sur PUBLISHED ou utilisez le Coffre Privé.'
    );
  }
  const safeCheck = validateSafeUploadFileName(file.name, ALLOWED_PUBLIC_EXTENSIONS);
  if (!safeCheck.valid) {
    throw new Error(safeCheck.reason || 'Format de fichier non autorisé pour le CMS public.');
  }
  const mime = inferMimeType(file);
  if (mime.startsWith('image/') && file.size > 50 * 1024 * 1024) {
    throw new Error('Image trop volumineuse (max 50 Mo).');
  }
  if (mime.startsWith('video/') && file.size > 500 * 1024 * 1024) {
    throw new Error('Vidéo trop volumineuse (max 500 Mo).');
  }
  if (mime.startsWith('audio/') && file.size > 10 * 1024 * 1024) {
    throw new Error('Audio trop volumineux (max 10 Mo).');
  }
  if (mime === 'application/pdf' && file.size > 50 * 1024 * 1024) {
    throw new Error('PDF public trop volumineux (max 50 Mo).');
  }
  if (file.size <= 0 || file.size > 500 * 1024 * 1024) {
    throw new Error('Taille de fichier invalide (1 octet à 500 Mo max).');
  }

  const cleanId = contentId.replace(/[^a-zA-Z0-9_-]/g, '') || buildSafeCmsId('cms');
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  const storagePath = `${CMS_STORAGE_FOLDERS.public}/${cleanId}/${Date.now()}_${randomSuffix}_${sanitizeFileSegment(file.name)}`;
  const storageRef = ref(firebaseStorage, storagePath);

  await new Promise<void>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: mime,
      cacheControl: 'public,max-age=86400',
      customMetadata: {
        cmsStatus: 'PUBLISHED',
        visibility: 'PUBLIC',
        confidential: 'false',
      },
    });
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => reject(err),
      () => resolve()
    );
  });

  // getDownloadURL est autorisé uniquement pour l'espace public /cms_public/
  const downloadUrl = await getDownloadURL(storageRef);
  const mediaKind = mime.startsWith('video/') ? 'VIDEO' : mime.startsWith('image/') ? 'PHOTO' : 'OTHER';
  return { storagePath, downloadUrl, mediaKind };
}

export interface SaveCmsPublicInput {
  id?: string;
  contentType: CmsContentType;
  title: string;
  summary?: string;
  body?: string;
  category?: string;
  priceLabel?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  whatsappLink?: string;
  mediaType?: CmsMediaType;
  mediaUrls?: string[];
  thumbnailUrl?: string;
  storagePaths?: string[];
  tags?: string[];
  status: CmsPublicStatus;
  pinnedTop?: boolean;
  order?: number;
}

export async function saveCmsPublicContent(
  input: SaveCmsPublicInput,
  isExistingUpdate = false
): Promise<CmsPublicContent> {
  const adminUser = await ensureAdminFirebaseSession();
  const id = (input.id && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id)) ? input.id : buildSafeCmsId('cms');
  const title = sanitizeUserInput(input.title, 180);
  if (!title) {
    throw new Error('Le titre du contenu est obligatoire.');
  }
  assertCleanText(title, 'Titre');

  const summary = sanitizeUserInput(input.summary || '', 500);
  const body = sanitizeUserInput(input.body || '', 5000);
  assertCleanText(summary, 'Résumé');
  assertCleanText(body, 'Description');

  const category = sanitizeUserInput(input.category || '', 100);
  const priceLabel = sanitizeUserInput(input.priceLabel || '', 80);
  const ctaLabel = sanitizeUserInput(input.ctaLabel || '', 80);
  const ctaUrl = input.ctaUrl ? sanitizeSafeHttpUrl(input.ctaUrl, { defaultHttps: true }) : '';
  const whatsappLink = input.whatsappLink ? sanitizeSafeHttpUrl(input.whatsappLink, { defaultHttps: true }) : '';
  const thumbnailUrl = input.thumbnailUrl ? sanitizeSafeHttpUrl(input.thumbnailUrl) : '';

  const mediaUrls = (input.mediaUrls || [])
    .map((u) => sanitizeSafeHttpUrl(u))
    .filter(Boolean)
    .slice(0, 10);

  const storagePaths = (input.storagePaths || [])
    .map((s) => s.trim())
    .filter((s) => s.startsWith(`${CMS_STORAGE_FOLDERS.public}/`) && s.length <= 400)
    .slice(0, 10);

  const tags = (input.tags || [])
    .map((t) => sanitizeUserInput(t, 40))
    .filter(Boolean)
    .slice(0, 15);

  const status: CmsPublicStatus =
    input.status === 'PUBLISHED' || input.status === 'ARCHIVED' ? input.status : 'DRAFT';

  const docPath = `${CMS_COLLECTIONS.publicContents}/${id}`;
  const docRef = doc(firestoreDb, CMS_COLLECTIONS.publicContents, id);

  try {
    if (!isExistingUpdate) {
      const payload: Record<string, unknown> = {
        id,
        contentType: input.contentType,
        title,
        mediaType: input.mediaType || (mediaUrls.length > 0 ? 'PHOTO' : 'NONE'),
        mediaUrls,
        status,
        visibility: 'PUBLIC',
        pinnedTop: Boolean(input.pinnedTop),
        order: typeof input.order === 'number' && Number.isFinite(input.order) ? input.order : 0,
        authorUid: adminUser.uid,
        publishedAt: status === 'PUBLISHED' ? serverTimestamp() : null,
        archivedAt: status === 'ARCHIVED' ? serverTimestamp() : null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (summary) payload.summary = summary;
      if (body) payload.body = body;
      if (category) payload.category = category;
      if (priceLabel) payload.priceLabel = priceLabel;
      if (ctaLabel) payload.ctaLabel = ctaLabel;
      if (ctaUrl) payload.ctaUrl = ctaUrl;
      if (whatsappLink) payload.whatsappLink = whatsappLink;
      if (thumbnailUrl) payload.thumbnailUrl = thumbnailUrl;
      if (storagePaths.length > 0) payload.storagePaths = storagePaths;
      if (tags.length > 0) payload.tags = tags;

      await setDoc(docRef, payload);
    } else {
      const updatePayload: Record<string, unknown> = {
        contentType: input.contentType,
        title,
        summary,
        body,
        category,
        priceLabel,
        ctaLabel,
        ctaUrl,
        whatsappLink,
        mediaType: input.mediaType || (mediaUrls.length > 0 ? 'PHOTO' : 'NONE'),
        mediaUrls,
        thumbnailUrl,
        storagePaths,
        tags,
        status,
        pinnedTop: Boolean(input.pinnedTop),
        order: typeof input.order === 'number' && Number.isFinite(input.order) ? input.order : 0,
        publishedAt: status === 'PUBLISHED' ? serverTimestamp() : null,
        archivedAt: status === 'ARCHIVED' ? serverTimestamp() : null,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(docRef, updatePayload);
    }
  } catch (err) {
    handleFirestoreError(err, isExistingUpdate ? OperationType.UPDATE : OperationType.CREATE, docPath);
  }

  return {
    id,
    contentType: input.contentType,
    title,
    summary: summary || undefined,
    body: body || undefined,
    category: category || undefined,
    priceLabel: priceLabel || undefined,
    ctaLabel: ctaLabel || undefined,
    ctaUrl: ctaUrl || undefined,
    whatsappLink: whatsappLink || undefined,
    mediaType: input.mediaType || (mediaUrls.length > 0 ? 'PHOTO' : 'NONE'),
    mediaUrls,
    thumbnailUrl: thumbnailUrl || undefined,
    storagePaths: storagePaths.length > 0 ? storagePaths : undefined,
    tags: tags.length > 0 ? tags : undefined,
    status,
    visibility: 'PUBLIC',
    pinnedTop: Boolean(input.pinnedTop),
    order: typeof input.order === 'number' ? input.order : 0,
    authorUid: adminUser.uid,
    updatedAt: new Date().toISOString(),
  };
}

export async function updateCmsContentStatus(
  item: CmsPublicContent,
  nextStatus: CmsPublicStatus
): Promise<void> {
  await ensureAdminFirebaseSession();
  const docPath = `${CMS_COLLECTIONS.publicContents}/${item.id}`;
  try {
    await updateDoc(doc(firestoreDb, CMS_COLLECTIONS.publicContents, item.id), {
      status: nextStatus,
      publishedAt: nextStatus === 'PUBLISHED' ? serverTimestamp() : null,
      archivedAt: nextStatus === 'ARCHIVED' ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteCmsPublicContent(item: CmsPublicContent): Promise<FileTrashRecord> {
  const adminUser = await ensureAdminFirebaseSession();
  const docPath = `${CMS_COLLECTIONS.publicContents}/${item.id}`;
  const trashId = buildSafeCmsId('trash_cms');
  const firstStoragePath = item.storagePaths?.[0] || item.mediaUrls?.[0] || '';
  const fileName =
    (firstStoragePath ? firstStoragePath.split('/').pop()?.split('?')[0] : '') ||
    `${item.title.slice(0, 120) || item.id}`;
  const trashRecord: FileTrashRecord = {
    id: trashId,
    fileName,
    title: item.title,
    originalSource: 'cms_public',
    originalDocId: item.id,
    storageProvider: firstStoragePath.startsWith('cms_public/') ? 'firebase_storage' : 'inline_data',
    storagePathOrUrl: firstStoragePath || undefined,
    secondaryUrls: item.storagePaths && item.storagePaths.length > 0 ? item.storagePaths : item.mediaUrls,
    isPrivate: false,
    snapshotPayload: item as unknown as Record<string, unknown>,
    status: 'TRASHED',
    reason: 'Contenu CMS déplacé vers la corbeille récupérable (média conservé)',
    trashedAt: new Date().toISOString(),
    trashedBy: adminUser.email || adminUser.uid,
  };
  try {
    await setDoc(doc(firestoreDb, CMS_COLLECTIONS.fileTrash, trashId), {
      ...trashRecord,
      updatedAt: serverTimestamp(),
    });
    await deleteDoc(doc(firestoreDb, CMS_COLLECTIONS.publicContents, item.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
  // Règle 22 : aucune suppression Storage automatique — le fichier reste intact pour restauration possible
  return trashRecord;
}

// ---------------------------------------------------------------------------
// 3. COFFRE PRIVÉ ADMINISTRATEUR (admin_private_vault + /admin_private/)
//    ZÉRO getDownloadURL() — lecture authentifiée via getBlob() uniquement
// ---------------------------------------------------------------------------
export async function fetchAdminPrivateVault(): Promise<AdminPrivateVaultItem[]> {
  await ensureAdminFirebaseSession();
  const path = CMS_COLLECTIONS.privateVault;
  try {
    const q = query(collection(firestoreDb, path), limit(200));
    const snap = await getDocs(q);
    return sortVaultItems(snap.docs.map((d) => mapVaultDoc(d.id, d.data())));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeAdminPrivateVault(
  onData: (items: AdminPrivateVaultItem[]) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!isFirebaseAdminSignedIn()) {
    return () => {};
  }
  const path = CMS_COLLECTIONS.privateVault;
  const q = query(collection(firestoreDb, path), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(sortVaultItems(snap.docs.map((d) => mapVaultDoc(d.id, d.data()))));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

async function computeFileSha256Hex(file: File): Promise<string | undefined> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle || file.size > 40 * 1024 * 1024) {
      return undefined;
    }
    const buf = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return undefined;
  }
}

export async function uploadAdminPrivateFile(
  docId: string,
  file: File,
  onProgress?: (pct: number) => void
): Promise<{
  storagePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256?: string;
}> {
  await ensureAdminFirebaseSession();
  const safeCheck = validateSafeUploadFileName(file.name, ALLOWED_PRIVATE_EXTENSIONS);
  if (!safeCheck.valid) {
    throw new Error(safeCheck.reason || 'Format non autorisé dans le coffre privé.');
  }
  const mimeType = inferMimeType(file);
  if (file.size <= 0 || file.size > 500 * 1024 * 1024) {
    throw new Error('Fichier confidentiel limité entre 1 octet et 500 Mo.');
  }
  if (mimeType.startsWith('image/') && file.size > 50 * 1024 * 1024) {
    throw new Error('Image confidentielle limitée à 50 Mo.');
  }

  const cleanId = docId.replace(/[^a-zA-Z0-9_-]/g, '') || buildSafeCmsId('vault');
  const safeFileName = sanitizeFileSegment(file.name);
  const storagePath = `${CMS_STORAGE_FOLDERS.private}/${cleanId}/${Date.now()}_${safeFileName}`;
  const storageRef = ref(firebaseStorage, storagePath);

  const sha256 = await computeFileSha256Hex(file);

  await new Promise<void>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: mimeType,
      cacheControl: 'private, no-store, max-age=0',
      customMetadata: {
        visibility: 'ADMIN_ONLY',
        confidential: 'true',
      },
    });
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => reject(err),
      () => resolve()
    );
  });

  // IMPORTANT SÉCURITÉ : Ne jamais appeler getDownloadURL() ici pour ne créer aucun lien permanent.
  return {
    storagePath,
    fileName: file.name.slice(0, 255),
    mimeType: mimeType.slice(0, 120),
    sizeBytes: Math.round(file.size),
    sha256,
  };
}

export async function fetchAdminPrivateFileBlob(storagePath: string): Promise<Blob> {
  await ensureAdminFirebaseSession();
  if (!/^admin_private\/[a-zA-Z0-9_-]+\/.+$/.test(storagePath)) {
    throw new Error('Chemin de fichier privé invalide.');
  }
  const fileRef = ref(firebaseStorage, storagePath);
  return await getBlob(fileRef);
}

export interface SavePrivateVaultInput {
  id?: string;
  title: string;
  category: VaultItemCategory;
  notes?: string;
  referenceCode?: string;
  storagePath?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  sha256?: string;
  tags?: string[];
  status: VaultItemStatus;
}

export async function saveAdminPrivateVaultItem(
  input: SavePrivateVaultInput,
  isExistingUpdate = false
): Promise<AdminPrivateVaultItem> {
  const adminUser = await ensureAdminFirebaseSession();
  const id = (input.id && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id)) ? input.id : buildSafeCmsId('vault');
  const title = sanitizeUserInput(input.title, 200);
  if (!title) {
    throw new Error('Le titre du document privé est obligatoire.');
  }
  assertCleanText(title, 'Titre');

  const notes = sanitizeUserInput(input.notes || '', 10000);
  assertCleanText(notes, 'Notes');
  const referenceCode = sanitizeUserInput(input.referenceCode || '', 100);

  const storagePath = input.storagePath?.trim();
  if (storagePath && !/^admin_private\/[a-zA-Z0-9_-]+\/.+$/.test(storagePath)) {
    throw new Error('Chemin Storage privé invalide.');
  }

  const tags = (input.tags || [])
    .map((t) => sanitizeUserInput(t, 40))
    .filter(Boolean)
    .slice(0, 15);

  const status: VaultItemStatus = input.status === 'ARCHIVED' ? 'ARCHIVED' : 'PRIVATE';
  const docPath = `${CMS_COLLECTIONS.privateVault}/${id}`;
  const docRef = doc(firestoreDb, CMS_COLLECTIONS.privateVault, id);

  try {
    if (!isExistingUpdate) {
      const payload: Record<string, unknown> = {
        id,
        title,
        category: input.category,
        status,
        visibility: 'ADMIN_ONLY',
        ownerUid: adminUser.uid,
        archivedAt: status === 'ARCHIVED' ? serverTimestamp() : null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (notes) payload.notes = notes;
      if (referenceCode) payload.referenceCode = referenceCode;
      if (storagePath) payload.storagePath = storagePath.slice(0, 400);
      if (input.fileName) payload.fileName = input.fileName.slice(0, 255);
      if (input.mimeType) payload.mimeType = input.mimeType.slice(0, 120);
      if (typeof input.sizeBytes === 'number' && Number.isInteger(input.sizeBytes) && input.sizeBytes > 0) {
        payload.sizeBytes = input.sizeBytes;
      }
      if (input.sha256) payload.sha256 = input.sha256.slice(0, 128);
      if (tags.length > 0) payload.tags = tags;

      await setDoc(docRef, payload);
    } else {
      const updatePayload: Record<string, unknown> = {
        title,
        category: input.category,
        notes,
        referenceCode,
        tags,
        status,
        archivedAt: status === 'ARCHIVED' ? serverTimestamp() : null,
        updatedAt: serverTimestamp(),
      };
      if (storagePath) {
        updatePayload.storagePath = storagePath.slice(0, 400);
        if (input.fileName) updatePayload.fileName = input.fileName.slice(0, 255);
        if (input.mimeType) updatePayload.mimeType = input.mimeType.slice(0, 120);
        if (typeof input.sizeBytes === 'number' && Number.isInteger(input.sizeBytes) && input.sizeBytes > 0) {
          updatePayload.sizeBytes = input.sizeBytes;
        }
        if (input.sha256) updatePayload.sha256 = input.sha256.slice(0, 128);
      }
      await updateDoc(docRef, updatePayload);
    }
  } catch (err) {
    handleFirestoreError(err, isExistingUpdate ? OperationType.UPDATE : OperationType.CREATE, docPath);
  }

  return {
    id,
    title,
    category: input.category,
    notes: notes || undefined,
    referenceCode: referenceCode || undefined,
    storagePath,
    fileName: input.fileName,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    sha256: input.sha256,
    tags: tags.length > 0 ? tags : undefined,
    status,
    visibility: 'ADMIN_ONLY',
    ownerUid: adminUser.uid,
    updatedAt: new Date().toISOString(),
  };
}

export async function updateVaultItemStatus(
  item: AdminPrivateVaultItem,
  nextStatus: VaultItemStatus
): Promise<void> {
  await ensureAdminFirebaseSession();
  const docPath = `${CMS_COLLECTIONS.privateVault}/${item.id}`;
  try {
    await updateDoc(doc(firestoreDb, CMS_COLLECTIONS.privateVault, item.id), {
      status: nextStatus,
      archivedAt: nextStatus === 'ARCHIVED' ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, docPath);
  }
}

export async function deleteAdminPrivateVaultItem(item: AdminPrivateVaultItem): Promise<FileTrashRecord> {
  const adminUser = await ensureAdminFirebaseSession();
  const docPath = `${CMS_COLLECTIONS.privateVault}/${item.id}`;
  const trashId = buildSafeCmsId('trash_vault');
  const trashRecord: FileTrashRecord = {
    id: trashId,
    fileName: item.fileName || item.title || item.id,
    title: item.title,
    originalSource: 'admin_private_vault',
    originalDocId: item.id,
    storageProvider: 'firebase_storage',
    storagePathOrUrl: item.storagePath,
    mimeType: item.mimeType,
    sizeBytes: item.sizeBytes,
    sha256: item.sha256,
    isPrivate: true,
    snapshotPayload: item as unknown as Record<string, unknown>,
    status: 'TRASHED',
    reason: 'Document privé déplacé dans la corbeille récupérable (fichier /admin_private/ conservé)',
    trashedAt: new Date().toISOString(),
    trashedBy: adminUser.email || adminUser.uid,
  };
  try {
    await setDoc(doc(firestoreDb, CMS_COLLECTIONS.fileTrash, trashId), {
      ...trashRecord,
      updatedAt: serverTimestamp(),
    });
    await deleteDoc(doc(firestoreDb, CMS_COLLECTIONS.privateVault, item.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
  // Règle 22 : le fichier privé dans /admin_private/ reste conservé tant qu'une suppression définitive n'est pas confirmée
  return trashRecord;
}

export async function fetchFirestoreFileTrash(): Promise<FileTrashRecord[]> {
  await ensureAdminFirebaseSession();
  const q = query(collection(firestoreDb, CMS_COLLECTIONS.fileTrash), limit(200));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => {
      const data = d.data() || {};
      return {
        id: d.id,
        fileName: String(data.fileName || d.id),
        title: String(data.title || data.fileName || d.id),
        originalSource: (data.originalSource || 'autre') as FileTrashRecord['originalSource'],
        originalDocId: String(data.originalDocId || d.id),
        storageProvider: (data.storageProvider || 'firebase_storage') as FileTrashRecord['storageProvider'],
        storagePathOrUrl: typeof data.storagePathOrUrl === 'string' ? data.storagePathOrUrl : undefined,
        secondaryUrls: Array.isArray(data.secondaryUrls) ? data.secondaryUrls.map(String) : undefined,
        mimeType: typeof data.mimeType === 'string' ? data.mimeType : undefined,
        sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : undefined,
        sha256: typeof data.sha256 === 'string' ? data.sha256 : undefined,
        isPrivate: Boolean(data.isPrivate),
        snapshotPayload:
          data.snapshotPayload && typeof data.snapshotPayload === 'object'
            ? (data.snapshotPayload as Record<string, unknown>)
            : undefined,
        status: data.status === 'RESTORED' ? 'RESTORED' : 'TRASHED',
        reason: typeof data.reason === 'string' ? data.reason : undefined,
        trashedAt: typeof data.trashedAt === 'string' ? data.trashedAt : new Date().toISOString(),
        trashedBy: typeof data.trashedBy === 'string' ? data.trashedBy : 'Admin',
        restoredAt: typeof data.restoredAt === 'string' ? data.restoredAt : undefined,
      } satisfies FileTrashRecord;
    })
    .sort((a, b) => Date.parse(b.trashedAt) - Date.parse(a.trashedAt));
}

export async function restoreFirestoreTrashItem(item: FileTrashRecord): Promise<void> {
  await ensureAdminFirebaseSession();
  const snap = item.snapshotPayload;
  if (item.originalSource === 'cms_public' && snap) {
    await setDoc(doc(firestoreDb, CMS_COLLECTIONS.publicContents, item.originalDocId), {
      ...snap,
      id: item.originalDocId,
      updatedAt: serverTimestamp(),
    });
  } else if (item.originalSource === 'admin_private_vault' && snap) {
    await setDoc(doc(firestoreDb, CMS_COLLECTIONS.privateVault, item.originalDocId), {
      ...snap,
      id: item.originalDocId,
      status: 'PRIVATE',
      updatedAt: serverTimestamp(),
    });
  } else if (item.originalSource === 'publicites' && snap) {
    await setDoc(doc(firestoreDb, 'publicites', item.originalDocId), {
      ...snap,
      id: item.originalDocId,
      updatedAt: serverTimestamp(),
    });
  }
  await updateDoc(doc(firestoreDb, CMS_COLLECTIONS.fileTrash, item.id), {
    status: 'RESTORED',
    restoredAt: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  });
}

export async function permanentlyDeleteFirestoreTrashItem(
  item: FileTrashRecord,
  confirmedName: string
): Promise<void> {
  await ensureAdminFirebaseSession();
  const cleanConfirm = confirmedName.trim();
  if (!cleanConfirm || (cleanConfirm !== item.fileName && cleanConfirm !== item.title)) {
    throw new Error(`Confirmation explicite requise : saisissez « ${item.fileName} » pour confirmer la suppression définitive.`);
  }
  const candidatePaths = [
    ...(item.storagePathOrUrl ? [item.storagePathOrUrl] : []),
    ...(Array.isArray(item.secondaryUrls) ? item.secondaryUrls : []),
  ];
  for (const sp of candidatePaths) {
    if (
      sp.startsWith(`${CMS_STORAGE_FOLDERS.public}/`) ||
      sp.startsWith(`${CMS_STORAGE_FOLDERS.private}/`)
    ) {
      await deleteObject(ref(firebaseStorage, sp)).catch(() => {});
    }
  }
  await deleteDoc(doc(firestoreDb, CMS_COLLECTIONS.fileTrash, item.id));
}

