// VERROU BOSS - NE JAMAIS MODIFIER SANS ORDRE DU BOSS - Voir ADMIN_LOCK.md - Ne jamais perdre fichiers, clients, vues, visites, panneaux, TV.
import { isSeedDemoUserForFirestore } from '../../shared/seedUsers';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import type {
  AdDurationUnit,
  AdMediaItem,
  AdPresetSoundName,
  AdSoundType,
  AppSettingsConfig,
  BannerDocItem,
  BillboardAd,
  BlockedAttemptRecord,
  CategoryPriceMatrix,
  CvItem,
  DepartmentItem,
  ExchangeRates,
  ExpertProfile,
  FirestoreDemandeRecord,
  JobApplication,
  MaterialItem,
  PartnerItem,
  PaymentNumberEntry,
  QuoteRequest,
  RuntimeVersionConfig,
  SiteSettings,
  SosAlert,
  SubscriptionCategoryCode,
  SubscriptionPayment,
  SubscriptionStatus,
  UserAccount,
  PaiementRecu,
  ReclamationRecord,
  BillboardZonePricing,
  StaffPostRecord,
  EmployeeDossier,
  HierarchyReportRecord,
  EmployeePaymentRecord,
  IdentityVerificationRecord,
  PatronDelegatedAuth,
  PatronSecurityAlert,
  ControlCenterCheckItem,
  ControlCenterVerificationReport,
  FirebaseSyncCollectionResult,
  FirebaseSyncExecutionReport,
} from '../types.ts';

export const APP_SITE_VERSION = 'v3 - 30s veille';
export const DEFAULT_VEILLE_SECONDS = 30;
import {
  DEFAULT_CATEGORY_PRICING,
  DEFAULT_EXCHANGE_RATES,
  DEFAULT_PAYMENT_NUMBERS,
  normalizeRefKey,
  sanitizeCategoryPricing,
  sanitizePaymentNumbers,
} from './currencyMath.ts';
import { api, getAuthToken } from './api.ts';
import { normalizeKinshasaPhone } from './geo.ts';
import {
  ADMIN_FOUNDER_EMAIL,
  ADMIN_FOUNDER_UID,
  ensureAdminFirebaseSession,
  ensureFreshFirebaseAdminToken,
  firebaseAuth,
  firebaseStorage,
  firestoreDb,
  handleFirestoreError,
  isFirebaseAdminSignedIn,
  isFounderAdminEmail,
  OperationType,
  subscribeFirebaseAdminAuth,
  waitForFirebaseAuthReady,
} from './firebase.ts';
import { subscribeFirestoreCollectionShared } from '../hooks/useFirestoreSync.ts';

function hasAdminWriteSession(): boolean {
  return Boolean(isFirebaseAdminSignedIn() || getAuthToken());
}

async function ensureAdminFirestoreOrServerSession(): Promise<boolean> {
  await waitForFirebaseAuthReady();
  if (isFirebaseAdminSignedIn()) return true;
  if (getAuthToken()) return false;
  await ensureAdminFirebaseSession();
  return isFirebaseAdminSignedIn();
}
import {
  ClassifiedUploadError,
  classifyStorageUploadError,
  appendCacheBuster,
  COMPRESS_VIDEO_THRESHOLD_BYTES,
  compressPhotoForBillboard,
  compressVideoForUpload,
  computeAdExpirationIso,
  DEFAULT_NAYO_AD_IMAGE,
  detectMediaKindAndMime,
  EXPECTED_STORAGE_BUCKET,
  normalizeClientLink,
  preparePhotoForUpload,
  runResumableChunkedHttpUpload,
  runResumableUploadWithRetry,
  STORAGE_BILLBOARD_FOLDER,
  UploadCancelledError,
  validateAudioFile,
  validatePhotoFile,
  validateVideoFile,
} from './mediaUpload.ts';

// Noms officiels V8 / V8.2 / V9 Abonnement Capture des collections Firestore
export const COLLECTIONS = {
  publicites: 'publicites',
  panneau: 'publicites',
  campagnes: 'publicites',
  banners: 'banners',
  chunks: 'ad_media_chunks',
  partenaires: 'partenaires',
  partners: 'partners',
  experts: 'experts',
  produits: 'produits_marche',
  abonnes: 'abonnes',
  demandes: 'demandes',
  vendeurs: 'vendeurs',
  fournisseurs: 'fournisseurs',
  candidats: 'candidats_emploi',
  cvs: 'cvs',
  entreprises: 'entreprises',
  utilisateurs: 'utilisateurs',
  alertesSos: 'alertes_sos',
  meta: 'system_meta',
  parametres: 'parametres',
  settings: 'settings',
  broadcasts: 'broadcasts',
  abonnements: 'abonnements',
  referencesUtilisees: 'references_utilisees',
  tentativesBloquees: 'tentatives_bloquees',
  paiementsRecus: 'paiements_recus',
  reclamations: 'reclamations',
  postesNayopro: 'postes_nayopro',
  dossiersEmployes: 'dossiers_employes',
  codesAccesPostes: 'codes_acces_postes',
  rapportsHierarchie: 'rapports_hierarchie',
  paiementsEmployes: 'paiements_employes',
  verificationsIdentite: 'verifications_identite',
  alertesSecuritePatron: 'alertes_securite_patron',
  autorisationsPatron: 'autorisations_patron',
} as const;

export function formatHeureCongo(date: Date = new Date()): string {
  return date.toLocaleTimeString('fr-CD', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export interface PublicSubscriberItem {
  id: string;
  providerId: string;
  providerName: string;
  matricule?: string;
  accountType?: 'CLIENT' | 'PRESTATAIRE' | 'ENTREPRISE';
  accountCategory: 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE';
  profession?: string;
  province?: string;
  commune?: string;
  subscriptionStatus: SubscriptionStatus;
  subscriptionStartAt?: string;
  subscriptionEndAt?: string;
  createdAt: string;
}

export interface SystemCatalogMeta {
  adsSynced: boolean;
  partnersSynced: boolean;
  providersSynced: boolean;
  materialsSynced: boolean;
  subscribersSynced: boolean;
  companiesSynced?: boolean;
}

export interface OnlineCatalogSnapshot {
  meta: SystemCatalogMeta;
  billboardAds: BillboardAd[];
  partners: PartnerItem[];
  providers: ExpertProfile[];
  materials: MaterialItem[];
  subscribers: PublicSubscriberItem[];
  fetchedAt: string;
}

export interface ClientVerificationSnapshot {
  ads: BillboardAd[];
  partners: PartnerItem[];
  products: MaterialItem[];
  featuredExperts: ExpertProfile[];
  companies: ExpertProfile[];
  checkedAtHeure: string;
}

const CHUNK_CHAR_SIZE = 450_000;
const INLINE_MEDIA_MAX_CHARS = 100_000;
const MAX_CHUNKS_PER_MEDIA = 100;

const assembledMediaCache = new Map<string, string>();

export function clearFirestoreMediaMemoryCache(): void {
  assembledMediaCache.clear();
}

function toValidId(raw: string, prefix = 'id'): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `${prefix}_${Date.now()}`;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null) {
      out[k] = v;
    }
  }
  return out;
}

function timestampToIso(val: unknown, fallback = new Date().toISOString()): string {
  if (!val) return fallback;
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return fallback;
    }
  }
  return fallback;
}

export async function shrinkImageDataUrlIfNeeded(dataUrl: string | undefined, maxChars = 420_000): Promise<string | undefined> {
  if (!dataUrl) return undefined;
  if (dataUrl.length <= maxChars) return dataUrl;
  if (typeof document === 'undefined' || !dataUrl.startsWith('data:image/')) {
    return dataUrl.length <= 540_000 ? dataUrl : undefined;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 960;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(undefined);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        let q = 0.8;
        let out = canvas.toDataURL('image/jpeg', q);
        while (out.length > maxChars && q > 0.35) {
          q -= 0.15;
          out = canvas.toDataURL('image/jpeg', q);
        }
        resolve(out.length <= 540_000 ? out : undefined);
      } catch {
        resolve(undefined);
      }
    };
    img.onerror = () => resolve(undefined);
    img.src = dataUrl;
  });
}

async function createPublicDocWithServerTimestamps(
  collectionName: string,
  docId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const safeId = toValidId(docId, collectionName);
  const docRef = doc(firestoreDb, collectionName, safeId);
  const path = `${collectionName}/${safeId}`;
  try {
    await setDoc(docRef, {
      ...stripUndefined(payload),
      id: safeId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

async function upsertDocWithServerTimestamps(
  collectionName: string,
  docId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const safeId = toValidId(docId, collectionName);
  const docRef = doc(firestoreDb, collectionName, safeId);
  const path = `${collectionName}/${safeId}`;
  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const { id: _ignoreId, createdAt: _ignoreCreated, ...updatePatch } = payload;
      const existingData = existingSnap.data() || {};
      await updateDoc(docRef, {
        ...stripUndefined(updatePatch),
        ...(existingData.createdAt ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...stripUndefined(payload),
        id: safeId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function markCatalogSynced(patch: Partial<SystemCatalogMeta>): Promise<void> {
  const metaRef = doc(firestoreDb, COLLECTIONS.meta, 'catalog_sync');
  try {
    let base: SystemCatalogMeta = {
      adsSynced: false,
      partnersSynced: false,
      providersSynced: false,
      materialsSynced: false,
      subscribersSynced: false,
      companiesSynced: false,
    };
    const snap = await getDoc(metaRef).catch(() => null);
    if (snap && snap.exists()) {
      const d = snap.data() as Partial<SystemCatalogMeta>;
      base = {
        adsSynced: Boolean(d.adsSynced),
        partnersSynced: Boolean(d.partnersSynced),
        providersSynced: Boolean(d.providersSynced),
        materialsSynced: Boolean(d.materialsSynced),
        subscribersSynced: Boolean(d.subscribersSynced),
        companiesSynced: Boolean(d.companiesSynced),
      };
    }
    await setDoc(metaRef, {
      ...base,
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.meta}/catalog_sync`);
  }
}

export async function fetchSystemCatalogMeta(): Promise<SystemCatalogMeta> {
  const metaRef = doc(firestoreDb, COLLECTIONS.meta, 'catalog_sync');
  try {
    const snap = await getDoc(metaRef);
    if (!snap.exists()) {
      return {
        adsSynced: false,
        partnersSynced: false,
        providersSynced: false,
        materialsSynced: false,
        subscribersSynced: false,
        companiesSynced: false,
      };
    }
    const d = snap.data() as Partial<SystemCatalogMeta>;
    return {
      adsSynced: Boolean(d.adsSynced),
      partnersSynced: Boolean(d.partnersSynced),
      providersSynced: Boolean(d.providersSynced),
      materialsSynced: Boolean(d.materialsSynced),
      subscribersSynced: Boolean(d.subscribersSynced),
      companiesSynced: Boolean(d.companiesSynced),
    };
  } catch {
    return {
      adsSynced: false,
      partnersSynced: false,
      providersSynced: false,
      materialsSynced: false,
      subscribersSynced: false,
      companiesSynced: false,
    };
  }
}

// =========================================================================
// 1. PANNEAU PUBLICITAIRE (Firebase Storage + panneau_publicitaire + campagnes_publicitaires)
// =========================================================================

export function isHttpsStorageUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 2048) return '';
  const aisDevMatch = trimmed.match(/^https:\/\/(ais-dev-[^/\s<>"']+)(\/media\/panneau_publicitaire\/[a-zA-Z0-9._-]+)$/i);
  if (aisDevMatch) {
    if (typeof window !== 'undefined' && window.location?.host && window.location.host !== aisDevMatch[1]) {
      return aisDevMatch[2];
    }
    return trimmed;
  }
  if (/^https:\/\/[^\s<>"']+$/i.test(trimmed)) return trimmed;
  if (/^\/media\/panneau_publicitaire\/[a-zA-Z0-9._-]+$/i.test(trimmed)) return trimmed;
  if (/^\/(icon(-[0-9]+)?\.(png|svg|jpe?g|webp)|assets\/[a-zA-Z0-9._/-]+|src\/assets\/[a-zA-Z0-9._/-]+)(\?.*)?$/i.test(trimmed)) return trimmed;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/media\/panneau_publicitaire\/[a-zA-Z0-9._-]+$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function isUsableMediaUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  // Rejeter explicitement les liens locaux blob:, javascript: et les simples noms de fichiers
  if (/^blob:/i.test(trimmed) || /^javascript:/i.test(trimmed)) return '';
  let resolved = '';
  const aisDevMatch = trimmed.match(/^https:\/\/(ais-dev-[^/\s<>"']+)(\/media\/panneau_publicitaire\/[a-zA-Z0-9._-]+)$/i);
  if (aisDevMatch) {
    if (typeof window !== 'undefined' && window.location?.host && window.location.host !== aisDevMatch[1]) {
      resolved = aisDevMatch[2];
    } else {
      resolved = trimmed;
    }
  } else if (/^https?:\/\/[^\s<>"']+$/i.test(trimmed)) {
    resolved = trimmed;
  } else if (/^\/media\/panneau_publicitaire\/[a-zA-Z0-9._-]+$/i.test(trimmed)) {
    resolved = trimmed;
  } else if (/^\/(icon(-[0-9]+)?\.(png|svg|jpe?g|webp)|assets\/[a-zA-Z0-9._/-]+|src\/assets\/[a-zA-Z0-9._/-]+)(\?.*)?$/i.test(trimmed)) {
    resolved = trimmed;
  } else if (/^data:(image|video|audio)\/[a-z0-9.+-]+;base64,/i.test(trimmed)) {
    resolved = trimmed;
  }
  if (!resolved) return '';
  return appendCacheBuster(resolved, '3');
}

function toBoundedUrlField(val: string, fallback = ''): string {
  const clean = isUsableMediaUrl(val);
  if (!clean) return fallback;
  if (clean.startsWith('data:')) {
    return clean.length <= 2048 ? clean : fallback;
  }
  return clean.slice(0, 2048);
}

export interface UploadBillboardMediaOptions {
  onProgress?: (pct: number) => void;
  onRetryAttempt?: (attempt: number, maxRetries: number) => void;
  onStatusNotice?: (message: string) => void;
  signal?: AbortSignal;
}

export async function verifyAdminUploadAuth(): Promise<void> {
  await waitForFirebaseAuthReady();
  if (!hasAdminWriteSession()) {
    throw new ClassifiedUploadError({
      category: 'AUTH',
      message: 'Session Administrateur requise avant de lancer un envoi média.',
      isRetriable: false,
      shouldFallbackToStarter: false,
    });
  }
}

async function uploadViaStarterServerFallback(
  fileToUpload: File,
  kind: 'PHOTO' | 'VIDEO' | 'AUDIO',
  contentType: string,
  opts: UploadBillboardMediaOptions
): Promise<string> {
  opts.onStatusNotice?.(`Upload sécurisé en cours (${fileToUpload.name})...`);
  return runResumableChunkedHttpUpload({
    file: fileToUpload,
    fileName: fileToUpload.name,
    mimeType: contentType,
    kind,
    initUpload: (meta) => api.adminInitBillboardMediaUpload(meta),
    sendChunk: (chunkParams) => api.adminSendBillboardMediaChunk(chunkParams).then(() => undefined),
    completeUpload: (uploadId) => api.adminCompleteBillboardMediaUpload(uploadId),
    abortUpload: (uploadId) => api.adminAbortBillboardMediaUpload(uploadId).then(() => undefined),
    onProgress: opts.onProgress,
    onRetryAttempt: opts.onRetryAttempt,
    signal: opts.signal,
  });
}

export async function uploadBillboardMediaToStorage(
  file: File,
  progressOrOptions?: ((pct: number) => void) | UploadBillboardMediaOptions
): Promise<string> {
  const opts: UploadBillboardMediaOptions =
    typeof progressOrOptions === 'function'
      ? { onProgress: progressOrOptions }
      : progressOrOptions || {};

  const detected = detectMediaKindAndMime(file);
  if (!detected) {
    throw new Error(
      `Format refusé pour « ${file.name} ». Photo : JPG, PNG, WEBP · Vidéo : MP4, MOV, WEBM · Audio : MP3, WAV, OGG, WEBM.`
    );
  }

  let fileToUpload = file;
  let contentType = detected.mimeType;
  let uploadOpts: UploadBillboardMediaOptions = opts;

  if (detected.kind === 'PHOTO') {
    const pCheck = validatePhotoFile(file);
    if (!pCheck.ok) {
      throw new Error(pCheck.error);
    }
    fileToUpload = await compressPhotoForBillboard(file);
    contentType = fileToUpload.type || detected.mimeType;
  } else if (detected.kind === 'AUDIO') {
    const check = validateAudioFile(file);
    if (!check.ok) {
      throw new Error(check.error);
    }
    contentType = check.mimeType;
  } else {
    const check = validateVideoFile(file);
    if (!check.ok) {
      throw new Error(check.error);
    }
    contentType = check.mimeType;
    if (file.size >= COMPRESS_VIDEO_THRESHOLD_BYTES) {
      opts.onStatusNotice?.(`Optimisation HD automatique de « ${file.name} »...`);
      opts.onProgress?.(2);
      const compressedRes = await compressVideoForUpload(file, {
        signal: opts.signal,
        onProgress: (pct) => {
          const scaled = Math.min(25, Math.max(1, Math.round((pct / 100) * 25)));
          opts.onProgress?.(scaled);
        },
      });
      fileToUpload = compressedRes.file;
      if (compressedRes.wasCompressed) {
        opts.onStatusNotice?.(
          `Vidéo optimisée (${(compressedRes.originalBytes / (1024 * 1024)).toFixed(1)} Mo → ${(compressedRes.finalBytes / (1024 * 1024)).toFixed(1)} Mo), envoi en cours...`
        );
      }
      contentType = fileToUpload.type || check.mimeType;
      uploadOpts = {
        ...opts,
        onProgress: opts.onProgress
          ? (pct) => opts.onProgress?.(25 + Math.round((Math.max(0, Math.min(100, pct)) / 100) * 75))
          : undefined,
      };
    }
  }

  if (opts.signal?.aborted) {
    throw new UploadCancelledError();
  }

  await waitForFirebaseAuthReady();

  // Stockage gratuit Cloudinary (100 % sans carte bancaire, zéro Blaze, zéro /tmp Vercel).
  if (!getAuthToken()) {
    throw new ClassifiedUploadError({
      category: 'AUTH',
      message: 'Connectez-vous en Administrateur (Code + mot de passe) pour envoyer ce média.',
      isRetriable: false,
      shouldFallbackToStarter: false,
    });
  }

  // Cloudinary gratuit accepte jusqu'à 10 Mo par image : double compression sûre si une photo dépasse 9,5 Mo.
  if (detected.kind === 'PHOTO' && fileToUpload.size > 9.5 * 1024 * 1024) {
    try {
      const compactDataUrl = await fileToCompressedBannerUrl(fileToUpload, 8_000_000);
      if (compactDataUrl.startsWith('data:')) {
        const compactBlob = await fetch(compactDataUrl).then((r) => r.blob());
        const baseName = fileToUpload.name.replace(/\.[^.]+$/, '') || 'photo';
        fileToUpload = new File([compactBlob], `${baseName}.jpg`, {
          type: 'image/jpeg',
          lastModified: fileToUpload.lastModified || Date.now(),
        });
        contentType = 'image/jpeg';
      }
    } catch {
      // laisser Cloudinary valider / remonter la vraie taille
    }
  }

  try {
    uploadOpts.onStatusNotice?.(`Préparation de l'envoi Cloudinary (${fileToUpload.name})...`);
    const signed = await api.adminSignCloudinaryMediaUpload({
      fileName: fileToUpload.name,
      mimeType: contentType,
      kind: detected.kind,
      totalBytes: fileToUpload.size,
    });
    uploadOpts.onStatusNotice?.(`Envoi vers Cloudinary (${fileToUpload.name})...`);
    const uploadedUrl = await api.uploadFileToCloudinarySignedUrl({
      signed,
      file: fileToUpload,
      fileName: fileToUpload.name,
      onProgress: uploadOpts.onProgress,
      signal: uploadOpts.signal,
    });
    const safeUrl = isHttpsStorageUrl(uploadedUrl);
    if (!safeUrl) {
      throw new ClassifiedUploadError({
        category: 'BUCKET',
        message: 'URL publique Cloudinary invalide retournée.',
        isRetriable: false,
        shouldFallbackToStarter: false,
      });
    }
    opts.onProgress?.(100);
    return safeUrl;
  } catch (err) {
    if (err instanceof UploadCancelledError || opts.signal?.aborted) {
      throw new UploadCancelledError();
    }
    if (err instanceof Error && err.message === 'Upload annulé.') {
      throw new UploadCancelledError();
    }
    const rawMsg = err instanceof Error ? err.message : String(err || '');
    const httpStatus = (err as { httpStatus?: number; status?: number })?.httpStatus
      ?? (err as { status?: number })?.status;
    if (httpStatus === 401) {
      throw new ClassifiedUploadError({
        category: 'AUTH',
        message: 'Session Administrateur expirée. Reconnectez-vous pour envoyer ce média.',
        isRetriable: false,
        shouldFallbackToStarter: false,
      });
    }
    throw new ClassifiedUploadError({
      category: httpStatus === 503 || httpStatus === 404 ? 'BUCKET' : 'UNKNOWN',
      message: rawMsg || 'Envoi vers Cloudinary impossible.',
      isRetriable: false,
      shouldFallbackToStarter: false,
    });
  }
}

export async function uploadUserMediaToStorage(
  file: File,
  progressOrOptions?: ((pct: number) => void) | UploadBillboardMediaOptions
): Promise<string> {
  const opts: UploadBillboardMediaOptions =
    typeof progressOrOptions === 'function'
      ? { onProgress: progressOrOptions }
      : progressOrOptions || {};

  const detected = detectMediaKindAndMime(file);
  if (!detected) {
    throw new Error(
      `Format refusé pour « ${file.name} ». Photo : JPG, PNG, WEBP · Vidéo : MP4, MOV, WEBM · Audio : MP3, WAV, OGG, WEBM.`
    );
  }

  let fileToUpload = file;
  let contentType = detected.mimeType;
  let uploadOpts: UploadBillboardMediaOptions = opts;

  if (detected.kind === 'PHOTO') {
    const check = validatePhotoFile(file);
    if (!check.ok) throw new Error(check.error);
    opts.onProgress?.(10);
    fileToUpload = await compressPhotoForBillboard(file);
    contentType = fileToUpload.type || detected.mimeType;
    if (!getAuthToken()) {
      const inlineDataUrl = await fileToCompressedBannerUrl(fileToUpload, 240_000);
      if (inlineDataUrl) {
        opts.onProgress?.(100);
        return inlineDataUrl;
      }
    }
  } else if (detected.kind === 'AUDIO') {
    const check = validateAudioFile(file);
    if (!check.ok) throw new Error(check.error);
    contentType = check.mimeType;
  } else {
    const check = validateVideoFile(file);
    if (!check.ok) throw new Error(check.error);
    contentType = check.mimeType;
    if (file.size >= COMPRESS_VIDEO_THRESHOLD_BYTES) {
      opts.onStatusNotice?.(`Compression HD automatique de « ${file.name} »...`);
      opts.onProgress?.(2);
      const compressedRes = await compressVideoForUpload(file, {
        signal: opts.signal,
        onProgress: (pct) => {
          const scaled = Math.min(25, Math.max(1, Math.round((pct / 100) * 25)));
          opts.onProgress?.(scaled);
        },
      });
      fileToUpload = compressedRes.file;
      if (compressedRes.wasCompressed) {
        opts.onStatusNotice?.(
          `Vidéo optimisée (${(compressedRes.originalBytes / (1024 * 1024)).toFixed(1)} Mo → ${(compressedRes.finalBytes / (1024 * 1024)).toFixed(1)} Mo), envoi en cours...`
        );
      }
      contentType = fileToUpload.type || check.mimeType;
      uploadOpts = {
        ...opts,
        onProgress: opts.onProgress
          ? (pct) => opts.onProgress?.(25 + Math.round((Math.max(0, Math.min(100, pct)) / 100) * 75))
          : undefined,
      };
    }
  }

  if (opts.signal?.aborted) {
    throw new UploadCancelledError();
  }

  if (!getAuthToken()) {
    throw new ClassifiedUploadError({
      category: 'AUTH',
      message: 'Connectez-vous à votre compte NAYO PRO avant de publier un média.',
      isRetriable: false,
      shouldFallbackToStarter: false,
    });
  }

  opts.onStatusNotice?.(`Envoi sécurisé (${fileToUpload.name})...`);
  const uploadedUrl = await runResumableChunkedHttpUpload({
    file: fileToUpload,
    fileName: fileToUpload.name,
    mimeType: contentType,
    kind: detected.kind,
    initUpload: (meta) => api.initUserMediaUpload(meta),
    sendChunk: (chunkParams) => api.sendUserMediaChunk(chunkParams).then(() => undefined),
    completeUpload: (uploadId) => api.completeUserMediaUpload(uploadId),
    abortUpload: (uploadId) => api.abortUserMediaUpload(uploadId).then(() => undefined),
    onProgress: uploadOpts.onProgress,
    onRetryAttempt: uploadOpts.onRetryAttempt,
    signal: uploadOpts.signal,
  });

  const validated = isHttpsStorageUrl(uploadedUrl);
  if (!validated) {
    throw new ClassifiedUploadError({
      category: 'BUCKET',
      message: `Envoi média impossible (${uploadedUrl || 'vide'}).`,
      isRetriable: false,
      shouldFallbackToStarter: false,
    });
  }
  opts.onProgress?.(100);
  return validated;
}

interface StoredMediaItemMeta {
  id: string;
  type: 'PHOTO' | 'VIDEO';
  dataUrl: string;
  mediaUrl?: string;
  mediaId?: string;
  chunkCount?: number;
  durationSec?: number;
}

async function deleteAdChunksForCampaign(campaignId: string): Promise<void> {
  try {
    const q = query(collection(firestoreDb, COLLECTIONS.chunks), where('campaignId', '==', campaignId));
    const snap = await getDocs(q);
    await Promise.all(
      snap.docs.map((d) =>
        deleteDoc(d.ref).catch((err) => {
          handleFirestoreError(err, OperationType.DELETE, `${COLLECTIONS.chunks}/${d.id}`);
        })
      )
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${COLLECTIONS.chunks}?campaignId=${campaignId}`);
  }
}

export async function publishBillboardAdOnline(
  ad: BillboardAd,
  options: { requireGoogleAuth?: boolean } = {}
): Promise<{
  ad: BillboardAd;
  publishedAtIso: string;
  firestoreSynced: boolean;
  firestoreSyncError?: string;
}> {
  const safeAdId = toValidId(ad.id, 'ad');
  const publishedAtIso = ad.publishedAt || new Date().toISOString();
  await waitForFirebaseAuthReady().catch(() => null);
  const canUseAdminUpdate = isFirebaseAdminSignedIn();
  const hasFirebaseUser = Boolean(firebaseAuth.currentUser);

  const isDefaultPlaceholderMedia = (val: unknown): boolean =>
    typeof val === 'string' && /^\/icon(-[0-9]+)?\.(png|svg)(\?.*)?$/i.test(val.trim());
  const isRealVideoMediaUrl = (val: unknown): boolean => {
    const clean = isUsableMediaUrl(val);
    if (!clean) return false;
    return /^data:video\//i.test(clean) || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(clean) || /\/video\/upload\//i.test(clean);
  };

  // Lire le document existant AVANT toute écriture pour ne JAMAIS écraser une vraie vidéo existante par /icon-512.png
  const panneauRef = doc(firestoreDb, COLLECTIONS.panneau, safeAdId);
  const existingSnap = await getDoc(panneauRef).catch(() => null);
  const isNewDoc = !existingSnap || !existingSnap.exists();
  const existingRaw = (!isNewDoc && existingSnap?.data() ? (existingSnap.data() as Record<string, unknown>) : null);

  const existingVideoItems: StoredMediaItemMeta[] = [];
  if (existingRaw && Array.isArray(existingRaw.mediaItems)) {
    for (let i = 0; i < existingRaw.mediaItems.length; i += 1) {
      const m = existingRaw.mediaItems[i] as Record<string, unknown> | undefined;
      if (!m) continue;
      const u = isUsableMediaUrl(m.mediaUrl) || isUsableMediaUrl(m.dataUrl);
      if (u && (String(m.type || '').toUpperCase() === 'VIDEO' || isRealVideoMediaUrl(u))) {
        existingVideoItems.push({
          id: typeof m.id === 'string' && m.id.trim() ? m.id.trim() : `${safeAdId}_existing_v_${i}`,
          type: 'VIDEO',
          mediaUrl: u,
          dataUrl: u,
          ...(typeof m.durationSec === 'number' ? { durationSec: m.durationSec } : {}),
        });
      }
    }
  }
  const existingRealVideoUrl =
    (existingRaw && isRealVideoMediaUrl(existingRaw.videoUrl) ? isUsableMediaUrl(existingRaw.videoUrl) : '') ||
    (existingRaw && isRealVideoMediaUrl(existingRaw.videoDataUrl) ? isUsableMediaUrl(existingRaw.videoDataUrl) : '') ||
    (existingVideoItems[0]?.mediaUrl || existingVideoItems[0]?.dataUrl || '') ||
    (existingRaw && isRealVideoMediaUrl(existingRaw.mediaUrl) ? isUsableMediaUrl(existingRaw.mediaUrl) : '');

  const rawItems: AdMediaItem[] =
    Array.isArray(ad.mediaItems) && ad.mediaItems.length > 0
      ? ad.mediaItems.slice(0, 10)
      : [
          ...(ad.photoDataUrl ? [{ id: `${safeAdId}_p0`, type: 'PHOTO' as const, dataUrl: ad.photoDataUrl, mediaUrl: isHttpsStorageUrl(ad.photoDataUrl) || undefined }] : []),
          ...(ad.videoDataUrl
            ? [
                {
                  id: `${safeAdId}_v0`,
                  type: 'VIDEO' as const,
                  dataUrl: ad.videoDataUrl,
                  mediaUrl: isHttpsStorageUrl(ad.videoDataUrl) || undefined,
                  durationSec: ad.videoDurationSec,
                },
              ]
            : []),
          ...(ad.mediaUrl && !ad.photoDataUrl && !ad.videoDataUrl
            ? [
                {
                  id: `${safeAdId}_m0`,
                  type: (ad.mediaType === 'VIDEO' || isRealVideoMediaUrl(ad.mediaUrl) ? 'VIDEO' : 'PHOTO') as 'PHOTO' | 'VIDEO',
                  dataUrl: ad.mediaUrl,
                  mediaUrl: isHttpsStorageUrl(ad.mediaUrl) || undefined,
                  durationSec: ad.videoDurationSec,
                },
              ]
            : []),
        ];

  const storedMediaItems: StoredMediaItemMeta[] = [];

  for (let i = 0; i < rawItems.length; i += 1) {
    const item = rawItems[i];
    const safeMediaId = toValidId(item.id || `m_${i}`, `m_${i}`);
    const remoteHttps = isHttpsStorageUrl(item.mediaUrl) || isHttpsStorageUrl(item.dataUrl);
    if (remoteHttps) {
      storedMediaItems.push({
        id: safeMediaId,
        type: item.type === 'VIDEO' || isRealVideoMediaUrl(remoteHttps) ? 'VIDEO' : 'PHOTO',
        dataUrl: remoteHttps,
        mediaUrl: remoteHttps,
        ...(typeof item.durationSec === 'number' ? { durationSec: item.durationSec } : {}),
      });
      continue;
    }

    const dataUrl = isUsableMediaUrl(item.dataUrl);
    if (!dataUrl) continue;

    if (dataUrl.length <= INLINE_MEDIA_MAX_CHARS) {
      storedMediaItems.push({
        id: safeMediaId,
        type: item.type === 'VIDEO' || isRealVideoMediaUrl(dataUrl) ? 'VIDEO' : 'PHOTO',
        dataUrl,
        ...(typeof item.durationSec === 'number' ? { durationSec: item.durationSec } : {}),
      });
    } else if (item.type === 'PHOTO') {
      const compact = await shrinkImageDataUrlIfNeeded(dataUrl, 240_000);
      if (compact) {
        storedMediaItems.push({
          id: safeMediaId,
          type: 'PHOTO',
          dataUrl: compact,
        });
      }
    }
  }

  const fallbackDefaultMedia = DEFAULT_NAYO_AD_IMAGE;

  const inlinePhoto = storedMediaItems.find(
    (m) => m.type === 'PHOTO' && (m.mediaUrl || m.dataUrl) && !isDefaultPlaceholderMedia(m.mediaUrl || m.dataUrl)
  );
  const inlineVideo = storedMediaItems.find(
    (m) => (m.type === 'VIDEO' || isRealVideoMediaUrl(m.mediaUrl || m.dataUrl)) && isRealVideoMediaUrl(m.mediaUrl || m.dataUrl)
  );
  const explicitImageUrls = Array.isArray(ad.imageUrls)
    ? ad.imageUrls.map((u) => isUsableMediaUrl(u)).filter(Boolean).slice(0, 5)
    : [];
  const realExplicitImageUrls = explicitImageUrls.filter((u) => !isDefaultPlaceholderMedia(u));
  const itemImageUrls = storedMediaItems
    .filter((m) => m.type === 'PHOTO')
    .map((m) => isUsableMediaUrl(m.mediaUrl || m.dataUrl))
    .filter(Boolean)
    .slice(0, 5);
  const resolvedPhotoUrl =
    realExplicitImageUrls[0] ||
    isUsableMediaUrl(ad.imageUrl || inlinePhoto?.mediaUrl || inlinePhoto?.dataUrl || ad.photoDataUrl) ||
    fallbackDefaultMedia;
  const resolvedImageUrls =
    explicitImageUrls.length > 0
      ? explicitImageUrls
      : itemImageUrls.length > 0
        ? itemImageUrls
        : [resolvedPhotoUrl];

  let resolvedVideoUrl =
    [ad.videoUrl, inlineVideo?.mediaUrl, inlineVideo?.dataUrl, ad.videoDataUrl, ad.mediaUrl]
      .map((u) => (isRealVideoMediaUrl(u) ? isUsableMediaUrl(u) : ''))
      .find(Boolean) || '';

  // GARDE-FOU CRITIQUE : si Firestore contient déjà une vraie vidéo, ne JAMAIS l'écraser par le fallback PHOTO /icon-512.png
  if (!resolvedVideoUrl && existingRealVideoUrl) {
    resolvedVideoUrl = existingRealVideoUrl;
    const preservedItems =
      existingVideoItems.length > 0
        ? existingVideoItems
        : [
            {
              id: `${safeAdId}_preserved_v0`,
              type: 'VIDEO' as const,
              mediaUrl: existingRealVideoUrl,
              dataUrl: existingRealVideoUrl,
            },
          ];
    const nonDefaultIncoming = storedMediaItems.filter(
      (m) => !isDefaultPlaceholderMedia(m.mediaUrl || m.dataUrl) && !m.id.endsWith('-default-m')
    );
    storedMediaItems.splice(0, storedMediaItems.length, ...preservedItems, ...nonDefaultIncoming);
  }

  const resolvedAudioUrl = isUsableMediaUrl(ad.audioUrl) || '';
  const resolvedSonType: AdSoundType = ad.sonType || (resolvedAudioUrl ? 'musique' : 'vide');
  const resolvedLien = normalizeClientLink(ad.lien);
  const resolvedHasExpiration = Boolean(ad.aExpiration);
  const resolvedDatePub = (ad.datePublication || publishedAtIso).slice(0, 60);
  const resolvedDateExp = resolvedHasExpiration && ad.dateExpiration ? String(ad.dateExpiration).slice(0, 60) : '';

  if (storedMediaItems.length === 0) {
    storedMediaItems.push({
      id: `${safeAdId}-default-m`,
      type: 'PHOTO',
      mediaUrl: fallbackDefaultMedia,
      dataUrl: fallbackDefaultMedia,
    });
  }

  const hasRealPhoto = Boolean(inlinePhoto) || realExplicitImageUrls.length > 0;
  const resolvedPrimaryUrl =
    (resolvedVideoUrl && !hasRealPhoto ? resolvedVideoUrl : '') ||
    (!isDefaultPlaceholderMedia(resolvedPhotoUrl) ? resolvedPhotoUrl : '') ||
    resolvedVideoUrl ||
    isUsableMediaUrl(ad.mediaUrl) ||
    fallbackDefaultMedia;

  const canonicalType: 'externe' | 'compte' =
    ad.adType === 'externe' || ad.type === 'externe' ? 'externe' : 'compte';
  const canonicalTypeMedia: 'photo' | 'video' =
    resolvedVideoUrl
      ? 'video'
      : (storedMediaItems[0]?.type || ad.mediaType) === 'VIDEO'
        ? 'video'
        : 'photo';
  const rawIncomingStatus = String(ad.status || '').trim();
  const upperIncomingStatus = rawIncomingStatus.toUpperCase();
  const isActivePublish = !upperIncomingStatus || upperIncomingStatus === 'ACTIVE';
  const effectiveStatus = isActivePublish ? 'ACTIVE' : rawIncomingStatus;
  const canonicalStatut = isActivePublish ? 'ACTIVE' : 'inactif';
  const canonicalWhatsapp = (ad.numeroWhatsapp ?? ad.whatsappLink ?? '').trim().slice(0, 80);
  const canonicalTitle = (ad.title || ad.nomSociete || 'Campagne NAYOPRO').slice(0, 160);
  const canonicalCompanyOrAccount = (
    ad.nomSociete || ad.providerName || ad.nomCompte || 'NAYOPRO'
  ).slice(0, 160);
  const existingCanonicalDate =
    existingRaw && typeof existingRaw.date_creation === 'string' && existingRaw.date_creation.trim()
      ? existingRaw.date_creation.trim()
      : existingRaw && typeof existingRaw.date === 'string' && existingRaw.date.trim()
        ? existingRaw.date.trim()
        : '';
  const canonicalDate = (existingCanonicalDate || ad.dateCreation || ad.createdAt || publishedAtIso).slice(0, 60);
  const ownerUid = firebaseAuth.currentUser?.uid || '';

  const secretTargetingPayload = stripUndefined({
    zone_secrete: ad.zone_secrete || undefined,
    continent_secret: ad.continent_secret ? ad.continent_secret.slice(0, 60) : undefined,
    province_secrete: ad.province_secrete ? ad.province_secrete.slice(0, 100) : undefined,
    pays_secret: ad.pays_secret ? ad.pays_secret.slice(0, 100) : undefined,
    ville_secrete: ad.ville_secrete ? ad.ville_secrete.slice(0, 100) : undefined,
    allProvinces: typeof ad.allProvinces === 'boolean' ? ad.allProvinces : undefined,
  });

  // 1 SEUL document public dans publicites (SANS les 6 champs secrets de ciblage)
  const panneauPayload: Record<string, unknown> = {
    id: safeAdId,
    ownerUid,
    type: canonicalType,
    nom_societe: canonicalCompanyOrAccount,
    nom_compte: canonicalCompanyOrAccount,
    compte_id: (ad.compteId || ad.linkedUserId || ad.providerId || ownerUid || 'admin-founder').slice(0, 128),
    numero_whatsapp: canonicalWhatsapp,
    telephone: canonicalWhatsapp,
    titre: canonicalTitle,
    title: canonicalTitle,
    description: (ad.description || '').slice(0, 600),
    lien: resolvedLien,
    prix: ad.priceLabel ? ad.priceLabel.slice(0, 100) : '',
    priceLabel: ad.priceLabel ? ad.priceLabel.slice(0, 100) : undefined,
    imageUrl: toBoundedUrlField(resolvedPhotoUrl, fallbackDefaultMedia),
    imageUrls: resolvedImageUrls.map((u) => toBoundedUrlField(u)).filter(Boolean).slice(0, 5),
    videoUrl: toBoundedUrlField(resolvedVideoUrl),
    audioUrl: toBoundedUrlField(resolvedAudioUrl),
    sonType: resolvedSonType,
    sonPretLabel: ad.sonPretLabel || '',
    aExpiration: resolvedHasExpiration,
    dureeNombre: typeof ad.dureeNombre === 'number' ? ad.dureeNombre : 7,
    dureeUnite: ad.dureeUnite || 'Jours',
    datePublication: resolvedDatePub,
    dateExpiration: resolvedDateExp,
    mediaUrl: toBoundedUrlField(resolvedPrimaryUrl, fallbackDefaultMedia),
    media_url: toBoundedUrlField(resolvedPrimaryUrl, fallbackDefaultMedia),
    photoDataUrl: resolvedPhotoUrl.length <= 290_000 ? resolvedPhotoUrl : '',
    videoDataUrl: resolvedVideoUrl && resolvedVideoUrl.length <= 2048 ? resolvedVideoUrl : '',
    type_media: canonicalTypeMedia,
    mediaItems: storedMediaItems,
    mediaType: canonicalTypeMedia === 'video' ? 'VIDEO' : 'PHOTO',
    date: canonicalDate,
    date_creation: canonicalDate,
    statut: canonicalStatut,
    providerId: (ad.providerId || (canonicalType === 'externe' ? 'externe-direct' : 'admin-founder')).slice(0, 128),
    providerName: canonicalCompanyOrAccount,
    accountCategory: ad.accountCategory || (canonicalType === 'externe' ? 'ENTREPRISE' : 'EXPERT'),
    providerProvince: ad.providerProvince ? ad.providerProvince.slice(0, 80) : undefined,
    providerCommune: (ad.providerCommune || 'Gombe').slice(0, 80),
    providerRating: typeof ad.providerRating === 'number' ? ad.providerRating : 5,
    position: ad.position || 'HAUT',
    isFounderAd: canonicalType === 'externe' ? false : Boolean(ad.isFounderAd),
    whatsappLink: canonicalWhatsapp ? canonicalWhatsapp.slice(0, 300) : undefined,
    hasContact: Boolean(canonicalWhatsapp || (canonicalType === 'compte' && ad.isFounderAd)),
    targetScope: ad.targetScope || 'RDC',
    targetProvince: ad.targetProvince ? ad.targetProvince.slice(0, 80) : undefined,
    targetCommune: ad.targetCommune ? ad.targetCommune.slice(0, 80) : undefined,
    pinnedTop: Boolean(ad.pinnedTop),
    visualKey: (ad.visualKey || 'batiment').slice(0, 60),
    durationDays: typeof ad.durationDays === 'number' ? ad.durationDays : 30,
    status: effectiveStatus,
    startDate: ad.startDate ? ad.startDate.slice(0, 40) : undefined,
    endDate: ad.endDate ? ad.endDate.slice(0, 40) : undefined,
    startAt: ad.startAt ? ad.startAt.slice(0, 60) : undefined,
    endAt: ad.endAt ? ad.endAt.slice(0, 60) : undefined,
    targetBlock: ad.targetBlock || 'experts',
    publishedAtIso,
  };

  if (isNewDoc) {
    panneauPayload.vues = typeof ad.vues === 'number' ? ad.vues : (ad.vues_totales || 0);
    panneauPayload.vues_totales = typeof ad.vues_totales === 'number' ? ad.vues_totales : (ad.vues || 0);
    panneauPayload.actions_click = typeof ad.actions_click === 'number' ? ad.actions_click : (ad.clics_voir || 0);
    panneauPayload.clics_voir = typeof ad.clics_voir === 'number' ? ad.clics_voir : (ad.actions_click || 0);
    panneauPayload.actions_whatsapp = typeof ad.actions_whatsapp === 'number' ? ad.actions_whatsapp : (ad.clics_whatsapp || 0);
    panneauPayload.clics_whatsapp = typeof ad.clics_whatsapp === 'number' ? ad.clics_whatsapp : (ad.actions_whatsapp || 0);
  }

  let activeAdminUid = firebaseAuth.currentUser?.uid || '';
  if (options.requireGoogleAuth || canUseAdminUpdate) {
    const { user: freshAdminUser } = await ensureFreshFirebaseAdminToken({
      interactive: Boolean(options.requireGoogleAuth),
    });
    activeAdminUid = freshAdminUser.uid;
    panneauPayload.ownerUid = freshAdminUser.uid;
  } else if (!hasFirebaseUser) {
    throw new Error(
      `Session Google Admin (${ADMIN_FOUNDER_EMAIL}) absente ou expirée. Cliquez sur « Vérifier mon statut Admin » puis « Vider le cache & Reconnecter Admin ».`
    );
  } else if (activeAdminUid && !panneauPayload.ownerUid) {
    panneauPayload.ownerUid = activeAdminUid;
  }
  // Enregistrer les 6 champs secrets strictement côté Admin dans campagnes_publicitaires
  if (Object.keys(secretTargetingPayload).length > 0 && isFirebaseAdminSignedIn()) {
    await setDoc(
      doc(firestoreDb, 'campagnes_publicitaires', safeAdId),
      { id: safeAdId, ...secretTargetingPayload, updatedAt: serverTimestamp() },
      { merge: true }
    ).catch(() => {});
  }
  await upsertDocWithServerTimestamps(COLLECTIONS.panneau, safeAdId, panneauPayload);
  if (!isNewDoc && existingSnap?.exists() && hasAnySecretAdField((existingSnap.data() || {}) as Record<string, unknown>)) {
    await updateDoc(panneauRef, buildDeleteSecretAdFieldsPatch()).catch(() => {});
  }
  console.info('[NAYOpro Admin Publish]', {
    collection: COLLECTIONS.panneau,
    adId: safeAdId,
    uid: activeAdminUid,
    email: firebaseAuth.currentUser?.email || '',
    tokenFresh: true,
    status: panneauPayload.status,
    statut: panneauPayload.statut,
    hasVideo: Boolean(resolvedVideoUrl),
  });
  const firestoreSynced = true;
  const firestoreSyncError: string | undefined = undefined;
  if (isFirebaseAdminSignedIn()) {
    await markCatalogSynced({ adsSynced: true }).catch(() => {});
  }

  return {
    ad: {
      ...ad,
      id: safeAdId,
      lien: resolvedLien || undefined,
      imageUrl: resolvedPhotoUrl,
      imageUrls: resolvedImageUrls,
      videoUrl: resolvedVideoUrl || undefined,
      audioUrl: resolvedAudioUrl || undefined,
      sonType: resolvedSonType,
      sonPretLabel: ad.sonPretLabel || undefined,
      aExpiration: resolvedHasExpiration,
      dureeNombre: typeof ad.dureeNombre === 'number' ? ad.dureeNombre : 7,
      dureeUnite: ad.dureeUnite || 'Jours',
      datePublication: resolvedDatePub,
      dateExpiration: resolvedDateExp,
      mediaUrl: resolvedPrimaryUrl,
      photoDataUrl: resolvedPhotoUrl,
      videoDataUrl: resolvedVideoUrl || ad.videoDataUrl,
      mediaItems: storedMediaItems.map((m) => ({
        id: m.id,
        type: m.type,
        dataUrl: m.mediaUrl || m.dataUrl,
        ...(m.mediaUrl ? { mediaUrl: m.mediaUrl } : {}),
        ...(typeof m.durationSec === 'number' ? { durationSec: m.durationSec } : {}),
      })),
      publishedAt: publishedAtIso,
    },
    publishedAtIso,
    firestoreSynced,
    ...(firestoreSyncError ? { firestoreSyncError } : {}),
  };
}

export async function fetchBillboardAdByIdOnline(adId: string): Promise<BillboardAd | null> {
  const exactId = (adId || '').trim();
  if (!exactId || exactId.includes('/')) return null;

  for (const colName of [COLLECTIONS.publicites, 'panneau_publicitaire', 'campagnes_publicitaires'] as const) {
    const refDoc = doc(firestoreDb, colName, exactId);
    try {
      const snap = await getDoc(refDoc);
      if (snap.exists()) {
        let mergedRaw = (snap.data() || {}) as Record<string, unknown>;
        if (colName === COLLECTIONS.publicites && isFirebaseAdminSignedIn()) {
          const targetingSnap = await getDoc(doc(firestoreDb, 'campagnes_publicitaires', exactId)).catch(() => null);
          if (targetingSnap && targetingSnap.exists()) {
            mergedRaw = { ...mergedRaw, ...extractSecretAdFields((targetingSnap.data() || {}) as Record<string, unknown>) };
          }
        }
        return await hydrateBillboardAdFromDoc(mergedRaw, snap.id);
      }
    } catch {
      // try next collection
    }
  }

  return null;
}

export async function updateBillboardAdOnline(
  adId: string,
  patch: {
    title: string;
    description: string;
    lien?: string;
    priceLabel?: string;
    whatsappLink?: string;
    position?: BillboardAd['position'];
    status?: BillboardAd['status'];
    startDate?: string;
    endDate?: string;
    targetScope?: BillboardAd['targetScope'];
    targetProvince?: string;
    targetCommune?: string;
    zone_secrete?: BillboardAd['zone_secrete'];
    continent_secret?: string;
    province_secrete?: string;
    pays_secret?: string;
    ville_secrete?: string;
    allProvinces?: boolean;
    durationDays?: BillboardAd['durationDays'];
    pinnedTop?: boolean;
    imageUrl?: string;
    imageUrls?: string[];
    videoUrl?: string;
    audioUrl?: string;
    sonType?: AdSoundType;
    sonPretLabel?: AdPresetSoundName | '';
    aExpiration?: boolean;
    dureeNombre?: number;
    dureeUnite?: AdDurationUnit;
    datePublication?: string;
    dateExpiration?: string;
    mediaType?: BillboardAd['mediaType'];
    mediaItems?: BillboardAd['mediaItems'];
  }
): Promise<BillboardAd> {
  await waitForFirebaseAuthReady();
  const exactId = (adId || '').trim();
  if (!exactId || exactId.includes('/')) {
    throw new Error("Cette publicité n'existe plus, actualise la liste.");
  }

  const pubRef = doc(firestoreDb, COLLECTIONS.publicites, exactId);
  const panneauLegacyRef = doc(firestoreDb, 'panneau_publicitaire', exactId);
  const campagneLegacyRef = doc(firestoreDb, 'campagnes_publicitaires', exactId);

  const [pubSnap, panneauLegacySnap, campagneLegacySnap] = await Promise.all([
    getDoc(pubRef).catch(() => null),
    getDoc(panneauLegacyRef).catch(() => null),
    getDoc(campagneLegacyRef).catch(() => null),
  ]);

  const activeSnap =
    (pubSnap && pubSnap.exists() ? pubSnap : null) ||
    (panneauLegacySnap && panneauLegacySnap.exists() ? panneauLegacySnap : null) ||
    (campagneLegacySnap && campagneLegacySnap.exists() ? campagneLegacySnap : null);

  if (!activeSnap) {
    throw new Error("Cette publicité n'existe plus, actualise la liste.");
  }

  const raw = (activeSnap.data() || {}) as Record<string, unknown>;
  const existingImageUrls = Array.isArray(raw.imageUrls)
    ? (raw.imageUrls as unknown[]).map((u) => isUsableMediaUrl(u)).filter(Boolean).slice(0, 5)
    : [];
  const existingImageUrl =
    existingImageUrls[0] ||
    isUsableMediaUrl(raw.imageUrl) ||
    isUsableMediaUrl(raw.photoDataUrl) ||
    isUsableMediaUrl(raw.mediaUrl) ||
    DEFAULT_NAYO_AD_IMAGE;
  const existingMediaVideoUrl = Array.isArray(raw.mediaItems)
    ? (raw.mediaItems as Array<Record<string, unknown>>)
        .map((m) => isUsableMediaUrl(m?.mediaUrl) || isUsableMediaUrl(m?.dataUrl))
        .find((u) => /^data:video\//i.test(u) || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u) || /\/video\/upload\//i.test(u)) || ''
    : '';
  const existingVideoUrl = isUsableMediaUrl(raw.videoUrl) || isUsableMediaUrl(raw.videoDataUrl) || existingMediaVideoUrl || '';
  const existingAudioUrl = isUsableMediaUrl(raw.audioUrl) || '';

  const finalImageUrls = Array.isArray(patch.imageUrls)
    ? patch.imageUrls.map((u) => isUsableMediaUrl(u)).filter(Boolean).slice(0, 5)
    : existingImageUrls.length > 0
      ? existingImageUrls
      : [existingImageUrl];
  const finalImageUrl =
    finalImageUrls[0] ||
    isUsableMediaUrl(patch.imageUrl) ||
    (Array.isArray(patch.imageUrls) && patch.imageUrls.length === 0 ? DEFAULT_NAYO_AD_IMAGE : existingImageUrl);
  const resolvedImageUrlsForDoc = finalImageUrls.length > 0 ? finalImageUrls : [finalImageUrl];

  const finalVideoUrl =
    patch.videoUrl !== undefined
      ? patch.videoUrl === ''
        ? ''
        : isUsableMediaUrl(patch.videoUrl) || existingVideoUrl
      : existingVideoUrl;

  const finalAudioUrl =
    patch.audioUrl !== undefined
      ? patch.audioUrl === ''
        ? ''
        : isUsableMediaUrl(patch.audioUrl) || existingAudioUrl
      : existingAudioUrl;

  const nextStatus: BillboardAd['status'] =
    patch.status || (raw.status as BillboardAd['status']) || 'ACTIVE';
  const nextStatut: 'actif' | 'inactif' = nextStatus === 'ACTIVE' ? 'actif' : 'inactif';

  const finalSonType: AdSoundType =
    patch.sonType !== undefined
      ? patch.sonType
      : ((raw.sonType as AdSoundType) || (finalAudioUrl ? 'musique' : 'vide'));
  const finalSonPretLabel =
    patch.sonPretLabel !== undefined ? patch.sonPretLabel : String(raw.sonPretLabel || '');
  const finalLien =
    patch.lien !== undefined ? normalizeClientLink(patch.lien) : normalizeClientLink(raw.lien);
  const finalHasExpiration =
    typeof patch.aExpiration === 'boolean' ? patch.aExpiration : Boolean(raw.aExpiration);
  const finalDureeNombre =
    typeof patch.dureeNombre === 'number'
      ? patch.dureeNombre
      : typeof raw.dureeNombre === 'number'
        ? raw.dureeNombre
        : 7;
  const finalDureeUnite: AdDurationUnit =
    patch.dureeUnite || ((raw.dureeUnite as AdDurationUnit) || 'Jours');
  const finalDatePublication =
    patch.datePublication || (raw.datePublication ? String(raw.datePublication) : new Date().toISOString());
  const finalDateExpiration = finalHasExpiration
    ? patch.dateExpiration !== undefined
      ? patch.dateExpiration
      : String(raw.dateExpiration || '')
    : '';

  const canonicalTitle = (patch.title || String(raw.titre || raw.title || 'Annonce NAYOPRO')).trim().slice(0, 160);
  const canonicalDesc = (patch.description || '').trim().slice(0, 600);
  const canonicalPrice = (patch.priceLabel || '').trim().slice(0, 100);
  const canonicalWhatsapp = (patch.whatsappLink || '').trim().slice(0, 120);
  const hasRealPhotoUrl = resolvedImageUrlsForDoc.some((u) => !/^\/icon(-[0-9]+)?\.(png|svg)(\?.*)?$/i.test(u.trim()));
  const finalPrimaryMedia = (finalVideoUrl && !hasRealPhotoUrl ? finalVideoUrl : '') || finalImageUrl || finalVideoUrl;
  const finalMediaType: 'PHOTO' | 'VIDEO' =
    finalVideoUrl
      ? 'VIDEO'
      : patch.mediaType || 'PHOTO';

  const storedItems: StoredMediaItemMeta[] = [];
  if (Array.isArray(patch.mediaItems) && patch.mediaItems.length > 0) {
    for (let i = 0; i < patch.mediaItems.length; i += 1) {
      const m = patch.mediaItems[i];
      const url = isUsableMediaUrl(m.mediaUrl) || isUsableMediaUrl(m.dataUrl);
      if (!url) continue;
      storedItems.push({
        id: m.id || `${exactId}_m_${i}`,
        type: m.type === 'VIDEO' ? 'VIDEO' : 'PHOTO',
        dataUrl: url,
        ...(isHttpsStorageUrl(url) ? { mediaUrl: url } : {}),
        ...(typeof m.durationSec === 'number' ? { durationSec: m.durationSec } : {}),
      });
    }
  }
  if (storedItems.length === 0) {
    for (let idx = 0; idx < resolvedImageUrlsForDoc.length; idx += 1) {
      const imgUrl = resolvedImageUrlsForDoc[idx];
      storedItems.push({
        id: `${exactId}_img_${idx}`,
        type: 'PHOTO',
        dataUrl: imgUrl,
        ...(isHttpsStorageUrl(imgUrl) ? { mediaUrl: imgUrl } : {}),
      });
    }
    if (finalVideoUrl) {
      storedItems.push({
        id: `${exactId}_vid`,
        type: 'VIDEO',
        dataUrl: finalVideoUrl,
        ...(isHttpsStorageUrl(finalVideoUrl) ? { mediaUrl: finalVideoUrl } : {}),
      });
    }
  }

  const updateFields = stripUndefined({
    id: exactId,
    titre: canonicalTitle,
    title: canonicalTitle,
    description: canonicalDesc,
    lien: finalLien,
    prix: canonicalPrice,
    priceLabel: canonicalPrice || '',
    telephone: canonicalWhatsapp,
    numero_whatsapp: canonicalWhatsapp,
    whatsappLink: canonicalWhatsapp || '',
    hasContact: Boolean(canonicalWhatsapp),
    position: patch.position || (raw.position as BillboardAd['position']) || 'HAUT',
    status: nextStatus,
    statut: nextStatut,
    startDate: patch.startDate || (raw.startDate ? String(raw.startDate) : undefined),
    endDate: patch.endDate || (raw.endDate ? String(raw.endDate) : undefined),
    targetScope: patch.targetScope || (raw.targetScope as BillboardAd['targetScope']) || 'RDC',
    targetProvince: patch.targetProvince || (raw.targetProvince ? String(raw.targetProvince) : undefined),
    targetCommune: patch.targetCommune || (raw.targetCommune ? String(raw.targetCommune) : undefined),
    durationDays: patch.durationDays || (typeof raw.durationDays === 'number' ? raw.durationDays : 30),
    pinnedTop: typeof patch.pinnedTop === 'boolean' ? patch.pinnedTop : Boolean(raw.pinnedTop),
    imageUrl: toBoundedUrlField(finalImageUrl, DEFAULT_NAYO_AD_IMAGE),
    imageUrls: resolvedImageUrlsForDoc.map((u) => toBoundedUrlField(u)).filter(Boolean).slice(0, 5),
    videoUrl: toBoundedUrlField(finalVideoUrl),
    audioUrl: toBoundedUrlField(finalAudioUrl),
    sonType: finalSonType,
    sonPretLabel: finalSonPretLabel,
    aExpiration: finalHasExpiration,
    dureeNombre: finalDureeNombre,
    dureeUnite: finalDureeUnite,
    datePublication: finalDatePublication.slice(0, 60),
    dateExpiration: finalDateExpiration ? finalDateExpiration.slice(0, 60) : '',
    mediaUrl: toBoundedUrlField(finalPrimaryMedia, DEFAULT_NAYO_AD_IMAGE),
    media_url: toBoundedUrlField(finalPrimaryMedia, DEFAULT_NAYO_AD_IMAGE),
    photoDataUrl: finalImageUrl.length <= 290_000 ? finalImageUrl : '',
    videoDataUrl: finalVideoUrl && finalVideoUrl.length <= 2048 ? finalVideoUrl : '',
    mediaType: finalMediaType,
    type_media: finalMediaType === 'VIDEO' ? 'video' : 'photo',
    mediaItems: storedItems,
    ...(nextStatus === 'ACTIVE' && !raw.publishedAtIso ? { publishedAtIso: new Date().toISOString() } : {}),
    updatedAt: serverTimestamp(),
  });

  if (!isFirebaseAdminSignedIn()) {
    if (getAuthToken()) {
      return await hydrateBillboardAdFromDoc({ ...raw, ...updateFields }, exactId);
    }
  }

  const secretTargetingUpdate = stripUndefined({
    zone_secrete: patch.zone_secrete || (raw.zone_secrete as BillboardAd['zone_secrete']) || undefined,
    continent_secret: patch.continent_secret !== undefined ? patch.continent_secret : (raw.continent_secret ? String(raw.continent_secret) : undefined),
    province_secrete: patch.province_secrete !== undefined ? patch.province_secrete : (raw.province_secrete ? String(raw.province_secrete) : undefined),
    pays_secret: patch.pays_secret !== undefined ? patch.pays_secret : (raw.pays_secret ? String(raw.pays_secret) : undefined),
    ville_secrete: patch.ville_secrete !== undefined ? patch.ville_secrete : (raw.ville_secrete ? String(raw.ville_secrete) : undefined),
    allProvinces: typeof patch.allProvinces === 'boolean' ? patch.allProvinces : (typeof raw.allProvinces === 'boolean' ? raw.allProvinces : undefined),
  });

  try {
    if (Object.keys(secretTargetingUpdate).length > 0 && isFirebaseAdminSignedIn()) {
      await setDoc(
        campagneLegacyRef,
        { id: exactId, ...secretTargetingUpdate, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    if (pubSnap && pubSnap.exists()) {
      const cleanupSecrets = hasAnySecretAdField((pubSnap.data() || {}) as Record<string, unknown>)
        ? buildDeleteSecretAdFieldsPatch()
        : {};
      await updateDoc(pubRef, { ...updateFields, ...cleanupSecrets });
    } else {
      await setDoc(pubRef, {
        ...raw,
        ...updateFields,
        createdAt: raw.createdAt || serverTimestamp(),
      });
    }
    if (panneauLegacySnap && panneauLegacySnap.exists()) {
      await updateDoc(panneauLegacyRef, updateFields).catch(() => {});
    }
    if (campagneLegacySnap && campagneLegacySnap.exists()) {
      await updateDoc(campagneLegacyRef, { ...updateFields, ...secretTargetingUpdate }).catch(() => {});
    }
  } catch (err) {
    if (!getAuthToken()) {
      handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.publicites}/${exactId}`);
    }
  }

  // Règle 22 : ne JAMAIS supprimer automatiquement l'ancienne vidéo du stockage lors d'une modification — archiver sa référence
  if (existingVideoUrl && existingVideoUrl !== finalVideoUrl && isFirebaseAdminSignedIn()) {
    const archiveId = toValidId(`trash_replaced_${exactId}_${Date.now()}`, 'trash');
    await setDoc(doc(firestoreDb, 'fichiers_corbeille', archiveId), {
      id: archiveId,
      fileName: existingVideoUrl.split('/').pop()?.split('?')[0]?.slice(0, 180) || `${exactId}-old-video.mp4`,
      title: `Ancien média — ${String(updateFields.title || raw.title || exactId).slice(0, 120)}`,
      originalSource: 'publicites',
      originalDocId: exactId,
      storageProvider: /^https:\/\/res\.cloudinary\.com\//i.test(existingVideoUrl) ? 'cloudinary' : 'firebase_storage',
      storagePathOrUrl: existingVideoUrl.slice(0, 500),
      isPrivate: false,
      status: 'TRASHED',
      reason: 'Ancien média archivé automatiquement lors du remplacement (aucune perte)',
      trashedAt: new Date().toISOString(),
      trashedBy: firebaseAuth.currentUser?.email || 'Admin',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }

  await markCatalogSynced({ adsSynced: true }).catch(() => {});
  const updatedSnap = await getDoc(pubRef).catch(() => null);
  if (updatedSnap && updatedSnap.exists()) {
    return await hydrateBillboardAdFromDoc((updatedSnap.data() || {}) as Record<string, unknown>, updatedSnap.id);
  }
  return await hydrateBillboardAdFromDoc({ ...raw, ...updateFields }, exactId);
}

export async function extendBillboardAdDurationOnline(
  adId: string,
  nombre: number,
  unite: AdDurationUnit
): Promise<BillboardAd> {
  await waitForFirebaseAuthReady();
  const exactId = (adId || '').trim();
  if (!exactId || exactId.includes('/')) {
    throw new Error("Cette publicité n'existe plus, actualise la liste.");
  }
  const now = new Date();
  const safeNombre = Math.max(1, Math.min(999, Math.round(Number(nombre) || 1)));
  const nextExpirationIso = computeAdExpirationIso(now, safeNombre, unite);
  const pubRef = doc(firestoreDb, COLLECTIONS.publicites, exactId);
  const existingSnap = await getDoc(pubRef).catch(() => null);

  if (!existingSnap || !existingSnap.exists()) {
    const legacySnap = await getDoc(doc(firestoreDb, 'panneau_publicitaire', exactId)).catch(() => null);
    if (!legacySnap || !legacySnap.exists()) {
      throw new Error("Cette publicité n'existe plus, actualise la liste.");
    }
    const existingHydrated = await hydrateBillboardAdFromDoc(
      (legacySnap.data() || {}) as Record<string, unknown>,
      legacySnap.id
    );
    const res = await publishBillboardAdOnline(
      {
        ...existingHydrated,
        aExpiration: true,
        dureeNombre: safeNombre,
        dureeUnite: unite,
        datePublication: existingHydrated.datePublication || now.toISOString(),
        dateExpiration: nextExpirationIso,
        status: 'ACTIVE',
        statut: 'actif',
      },
      { requireGoogleAuth: isFirebaseAdminSignedIn() }
    );
    return res.ad;
  }

  if (!isFirebaseAdminSignedIn() && getAuthToken()) {
    return await hydrateBillboardAdFromDoc(
      {
        ...((existingSnap.data() || {}) as Record<string, unknown>),
        aExpiration: true,
        dureeNombre: safeNombre,
        dureeUnite: unite,
        dateExpiration: nextExpirationIso,
        status: 'ACTIVE',
        statut: 'actif',
      },
      exactId
    );
  }

  try {
    await updateDoc(pubRef, {
      aExpiration: true,
      dureeNombre: safeNombre,
      dureeUnite: unite,
      dateExpiration: nextExpirationIso,
      status: 'ACTIVE',
      statut: 'actif',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (!getAuthToken()) {
      handleFirestoreError(err, OperationType.UPDATE, `${COLLECTIONS.publicites}/${exactId}`);
    }
  }
  await markCatalogSynced({ adsSynced: true }).catch(() => {});
  const updatedSnap = await getDoc(pubRef).catch(() => null);
  if (updatedSnap && updatedSnap.exists()) {
    return await hydrateBillboardAdFromDoc((updatedSnap.data() || {}) as Record<string, unknown>, updatedSnap.id);
  }
  return await hydrateBillboardAdFromDoc(
    {
      ...((existingSnap.data() || {}) as Record<string, unknown>),
      aExpiration: true,
      dureeNombre: safeNombre,
      dureeUnite: unite,
      dateExpiration: nextExpirationIso,
      status: 'ACTIVE',
      statut: 'actif',
    },
    exactId
  );
}

export async function updateBillboardAdStatusOnline(ad: BillboardAd): Promise<{ publishedAtIso: string }> {
  await waitForFirebaseAuthReady();
  const exactId = (ad.id || '').trim();
  const safeAdId = exactId && !exactId.includes('/') ? exactId : toValidId(ad.id, 'ad');
  const pubRef = doc(firestoreDb, COLLECTIONS.publicites, safeAdId);
  const panneauLegacyRef = doc(firestoreDb, 'panneau_publicitaire', safeAdId);
  const campagneLegacyRef = doc(firestoreDb, 'campagnes_publicitaires', safeAdId);
  if (!isFirebaseAdminSignedIn()) {
    const res = await publishBillboardAdOnline(ad, { requireGoogleAuth: false });
    return { publishedAtIso: res.publishedAtIso };
  }
  const [existingPub, existingPanneau, existingCampagne] = await Promise.all([
    getDoc(pubRef).catch(() => null),
    getDoc(panneauLegacyRef).catch(() => null),
    getDoc(campagneLegacyRef).catch(() => null),
  ]);
  if (!existingPub || !existingPub.exists()) {
    const res = await publishBillboardAdOnline(ad, { requireGoogleAuth: false });
    return { publishedAtIso: res.publishedAtIso };
  }
  const publishedAtIso = ad.status === 'ACTIVE' ? new Date().toISOString() : (ad.publishedAt || existingPub.data()?.publishedAtIso || '');
  const nextStartAt = ad.startAt || existingPub.data()?.startAt || new Date().toISOString();
  const nextEndAt = ad.endAt || existingPub.data()?.endAt || new Date().toISOString();
  const nextStatut: 'actif' | 'inactif' = ad.status === 'ACTIVE' ? 'actif' : 'inactif';
  const statusPatch = {
    status: ad.status,
    statut: nextStatut,
    pinnedTop: Boolean(ad.pinnedTop),
    startAt: nextStartAt,
    endAt: nextEndAt,
    publishedAtIso,
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(pubRef, statusPatch);
    if (existingPanneau && existingPanneau.exists()) {
      await updateDoc(panneauLegacyRef, statusPatch).catch(() => {});
    }
    if (existingCampagne && existingCampagne.exists()) {
      await updateDoc(campagneLegacyRef, statusPatch).catch(() => {});
    }
    await markCatalogSynced({ adsSynced: true }).catch(() => {});
    return { publishedAtIso };
  } catch (err) {
    if (getAuthToken()) {
      console.warn('updateBillboardAdStatusOnline fallback notice:', err);
      return { publishedAtIso };
    }
    handleFirestoreError(err, OperationType.UPDATE, `${COLLECTIONS.publicites}/${safeAdId}`);
  }
}

function collectStorageUrlsFromAdDoc(raw: Record<string, unknown> | undefined): string[] {
  if (!raw) return [];
  const urls = new Set<string>();
  const maybeAdd = (val: unknown) => {
    if (typeof val !== 'string') return;
    const trimmed = val.trim();
    if (
      trimmed.startsWith('https://firebasestorage.googleapis.com/') ||
      trimmed.startsWith('https://storage.googleapis.com/') ||
      trimmed.startsWith('gs://') ||
      /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\//i.test(trimmed) ||
      /^https:\/\/res\.cloudinary\.com\//i.test(trimmed)
    ) {
      urls.add(trimmed);
    }
  };
  maybeAdd(raw.mediaUrl);
  maybeAdd(raw.media_url);
  maybeAdd(raw.imageUrl);
  maybeAdd(raw.videoUrl);
  maybeAdd(raw.audioUrl);
  if (Array.isArray(raw.imageUrls)) {
    raw.imageUrls.forEach(maybeAdd);
  }
  if (Array.isArray(raw.mediaItems)) {
    raw.mediaItems.forEach((m) => {
      if (m && typeof m === 'object') {
        maybeAdd((m as { mediaUrl?: unknown }).mediaUrl);
        maybeAdd((m as { dataUrl?: unknown }).dataUrl);
      }
    });
  }
  return Array.from(urls);
}

async function deleteStorageObjectsByUrls(urls: string[]): Promise<void> {
  if (!Array.isArray(urls) || urls.length === 0) return;
  await Promise.all(
    urls.map(async (rawUrl) => {
      const clean = (rawUrl || '').trim().split('?v=')[0];
      if (!clean) return;
      try {
        if (/^https:\/\/res\.cloudinary\.com\//i.test(clean)) {
          if (getAuthToken()) {
            await api.adminDeleteCloudinaryMedia({ url: clean });
          }
          return;
        }
        if (/^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\//i.test(clean)) {
          if (getAuthToken()) {
            await api.adminDeleteSupabaseMedia({ url: clean });
          }
          return;
        }
        const storageRef = ref(firebaseStorage, clean);
        await deleteObject(storageRef);
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code !== 'storage/object-not-found') {
          console.warn('Storage cleanup notice:', err);
        }
      }
    })
  );
}

const DELETED_ADS_STORAGE_KEY = 'nayopro_deleted_ad_ids';
const PENDING_FS_AD_DELETES_KEY = 'nayopro_pending_fs_ad_deletes';

export function getLocallyDeletedAdIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(DELETED_ADS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function markAdIdLocallyDeleted(adId: string): void {
  if (typeof window === 'undefined' || !adId) return;
  try {
    const existing = getLocallyDeletedAdIds();
    existing.add(adId);
    window.localStorage.setItem(DELETED_ADS_STORAGE_KEY, JSON.stringify(Array.from(existing).slice(-400)));
  } catch {
    // ignore storage quota error
  }
}

export function syncServerDeletedAdIds(ids?: string[]): void {
  if (typeof window === 'undefined' || !Array.isArray(ids) || ids.length === 0) return;
  try {
    const existing = getLocallyDeletedAdIds();
    for (const id of ids) {
      if (typeof id === 'string' && id.trim()) {
        existing.add(id.trim());
      }
    }
    window.localStorage.setItem(DELETED_ADS_STORAGE_KEY, JSON.stringify(Array.from(existing).slice(-400)));
  } catch {
    // ignore storage quota error
  }
}

function getPendingFirestoreAdDeletes(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PENDING_FS_AD_DELETES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0) : [];
  } catch {
    return [];
  }
}

function savePendingFirestoreAdDeletes(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PENDING_FS_AD_DELETES_KEY, JSON.stringify(Array.from(new Set(ids)).slice(-200)));
  } catch {
    // ignore storage quota error
  }
}

function queuePendingFirestoreAdDelete(adId: string): void {
  const clean = (adId || '').trim();
  if (!clean) return;
  const current = getPendingFirestoreAdDeletes();
  if (!current.includes(clean)) {
    savePendingFirestoreAdDeletes([...current, clean]);
  }
}

async function performFirestoreAdCleanup(
  adId: string,
  options: { permanentDestroyStorage?: boolean } = {}
): Promise<void> {
  const exactId = (adId || '').trim();
  if (!exactId) return;
  const safeAdId = !exactId.includes('/') ? exactId : toValidId(adId, 'ad');
  const targetCollections = [
    'publicites',
    'panneau_publicitaire',
    'campagnes_publicitaires',
    'banners',
  ] as const;

  const docsToInspect = await Promise.all(
    targetCollections.map(async (colName) => {
      const refDoc = doc(firestoreDb, colName, safeAdId);
      const snap = await getDoc(refDoc).catch(() => null);
      return { colName, refDoc, snap };
    })
  );

  const existingEntries = docsToInspect.filter((entry) => entry.snap && entry.snap.exists());
  const storageUrlsToCleanup = new Set<string>();
  let primarySnapshot: Record<string, unknown> | null = null;
  for (const entry of existingEntries) {
    const docData = entry.snap?.data() as Record<string, unknown> | undefined;
    if (docData && !primarySnapshot) primarySnapshot = docData;
    const urls = collectStorageUrlsFromAdDoc(docData);
    urls.forEach((u) => storageUrlsToCleanup.add(u));
  }

  // Règle 22 : si mise en corbeille (non définitif), conserver une copie dans fichiers_corbeille & préserver les fichiers médias
  if (options.permanentDestroyStorage !== true && primarySnapshot && isFirebaseAdminSignedIn()) {
    const urlsArr = Array.from(storageUrlsToCleanup);
    const firstUrl = urlsArr[0] || '';
    const trashDocId = toValidId(`trash_ad_${safeAdId}`, 'trash');
    await setDoc(doc(firestoreDb, 'fichiers_corbeille', trashDocId), {
      id: trashDocId,
      fileName:
        (firstUrl ? firstUrl.split('/').pop()?.split('?')[0] : '') ||
        `${String(primarySnapshot.title || safeAdId).slice(0, 120)}.mp4`,
      title: String(primarySnapshot.title || safeAdId).slice(0, 180),
      originalSource: 'publicites',
      originalDocId: safeAdId,
      storageProvider: /^https:\/\/res\.cloudinary\.com\//i.test(firstUrl) ? 'cloudinary' : 'firebase_storage',
      storagePathOrUrl: firstUrl.slice(0, 500),
      secondaryUrls: urlsArr.slice(0, 12),
      isPrivate: false,
      status: 'TRASHED',
      reason: 'Publicité mise en corbeille récupérable (médias conservés)',
      trashedAt: new Date().toISOString(),
      trashedBy: firebaseAuth.currentUser?.email || 'Admin',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }

  for (const colName of targetCollections) {
    const refDoc = doc(firestoreDb, colName, safeAdId);
    try {
      await deleteDoc(refDoc);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'not-found') continue;
      if (getAuthToken()) {
        queuePendingFirestoreAdDelete(exactId || safeAdId);
        console.warn('performFirestoreAdCleanup queued notice:', colName, safeAdId, err);
        continue;
      }
      handleFirestoreError(err, OperationType.DELETE, `${colName}/${safeAdId}`);
    }
  }

  // Règle 22 : les fichiers distants ne sont détruits QUE sur confirmation explicite de suppression définitive
  if (options.permanentDestroyStorage === true) {
    await deleteStorageObjectsByUrls(Array.from(storageUrlsToCleanup)).catch(() => {});
  }
  await deleteAdChunksForCampaign(safeAdId).catch(() => {});
  await markCatalogSynced({ adsSynced: true }).catch(() => {});
}

export async function permanentlyDestroyTrashMediaUrls(urls: string[]): Promise<void> {
  await deleteStorageObjectsByUrls(urls);
}

export async function flushPendingFirestoreAdDeletes(): Promise<void> {
  if (!isFirebaseAdminSignedIn()) return;
  const pending = getPendingFirestoreAdDeletes();
  if (pending.length === 0) return;
  const remaining: string[] = [];
  for (const id of pending) {
    try {
      await performFirestoreAdCleanup(id);
    } catch {
      remaining.push(id);
    }
  }
  savePendingFirestoreAdDeletes(remaining);
}

if (typeof window !== 'undefined') {
  subscribeFirebaseAdminAuth((_user, isAdmin) => {
    if (isAdmin) {
      void flushPendingFirestoreAdDeletes().catch(() => {});
      void flushPendingFirestoreUserDeletes().catch(() => {});
    }
  });
}

export async function deleteBillboardAdOnline(adId: string): Promise<void> {
  await waitForFirebaseAuthReady();
  const currentUser = firebaseAuth.currentUser;
  const exactId = (adId || '').trim();
  const safeAdId = exactId && !exactId.includes('/') ? exactId : toValidId(adId, 'ad');
  if (exactId) markAdIdLocallyDeleted(exactId);
  if (safeAdId && safeAdId !== exactId) markAdIdLocallyDeleted(safeAdId);

  if (!currentUser || !isFirebaseAdminSignedIn(currentUser)) {
    if (getAuthToken()) {
      queuePendingFirestoreAdDelete(exactId || safeAdId);
      return;
    }
    throw new Error('Session Administrateur requise pour supprimer cette publicité.');
  }

  await performFirestoreAdCleanup(exactId || safeAdId);
  savePendingFirestoreAdDeletes(
    getPendingFirestoreAdDeletes().filter((id) => id !== exactId && id !== safeAdId)
  );
}

async function hydrateBillboardAdFromDoc(raw: Record<string, unknown>, id: string): Promise<BillboardAd> {
  const storedItems = Array.isArray(raw.mediaItems) ? (raw.mediaItems as StoredMediaItemMeta[]) : [];
  const hydratedItems: AdMediaItem[] = [];

  for (const item of storedItems) {
    let resolvedUrl = isUsableMediaUrl(item.mediaUrl) || isUsableMediaUrl(item.dataUrl);
    if (!resolvedUrl && item.mediaId && typeof item.chunkCount === 'number' && item.chunkCount > 0) {
      const cacheKey = `${id}__${item.mediaId}`;
      const cached = assembledMediaCache.get(cacheKey);
      if (cached) {
        resolvedUrl = cached;
      } else {
        const chunkIndices = Array.from({ length: item.chunkCount }, (_, idx) => idx);
        const chunkDocs = await Promise.all(
          chunkIndices.map(async (idx) => {
            const chunkId = toValidId(`${id}__${item.mediaId}__${idx}`, 'chunk');
            try {
              const snap = await getDoc(doc(firestoreDb, COLLECTIONS.chunks, chunkId));
              return snap.exists() ? String(snap.data()?.chunkData || '') : '';
            } catch {
              return '';
            }
          })
        );
        const joined = isUsableMediaUrl(chunkDocs.join(''));
        if (joined) {
          resolvedUrl = joined;
          assembledMediaCache.set(cacheKey, joined);
        }
      }
    }
    if (resolvedUrl) {
      hydratedItems.push({
        id: item.id || `m_${hydratedItems.length}`,
        type: item.type === 'VIDEO' ? 'VIDEO' : 'PHOTO',
        dataUrl: resolvedUrl,
        ...(isHttpsStorageUrl(resolvedUrl) ? { mediaUrl: resolvedUrl } : {}),
        ...(typeof item.durationSec === 'number' ? { durationSec: item.durationSec } : {}),
      });
    }
  }

  const rawTopMediaUrl = isUsableMediaUrl(raw.mediaUrl || raw.media_url || raw.imageUrl);
  const rawExplicitVideoUrl = isUsableMediaUrl(raw.videoUrl || raw.videoDataUrl);
  const rawImageUrls = Array.isArray(raw.imageUrls)
    ? (raw.imageUrls as unknown[]).map((u) => isUsableMediaUrl(u)).filter(Boolean).slice(0, 5)
    : [];
  const rawExplicitPhotoUrl = rawImageUrls[0] || isUsableMediaUrl(raw.imageUrl || raw.photoDataUrl);
  if (hydratedItems.length === 0) {
    if (rawImageUrls.length > 0) {
      rawImageUrls.forEach((imgUrl, idx) => {
        hydratedItems.push({
          id: `${id}_img_${idx}`,
          type: 'PHOTO',
          dataUrl: imgUrl,
          ...(isHttpsStorageUrl(imgUrl) ? { mediaUrl: imgUrl } : {}),
        });
      });
    } else if (rawExplicitPhotoUrl) {
      hydratedItems.push({
        id: `${id}_img`,
        type: 'PHOTO',
        dataUrl: rawExplicitPhotoUrl,
        ...(isHttpsStorageUrl(rawExplicitPhotoUrl) ? { mediaUrl: rawExplicitPhotoUrl } : {}),
      });
    }
    if (rawExplicitVideoUrl) {
      hydratedItems.push({
        id: `${id}_vid`,
        type: 'VIDEO',
        dataUrl: rawExplicitVideoUrl,
        ...(isHttpsStorageUrl(rawExplicitVideoUrl) ? { mediaUrl: rawExplicitVideoUrl } : {}),
      });
    }
    if (hydratedItems.length === 0 && rawTopMediaUrl) {
      const isRealVid = /\.(mp4|webm|mov|m4v)(\?|$)/i.test(rawTopMediaUrl) || /^data:video\//i.test(rawTopMediaUrl);
      const inferredType: 'PHOTO' | 'VIDEO' = isRealVid ? 'VIDEO' : 'PHOTO';
      hydratedItems.push({
        id: `${id}_primary`,
        type: inferredType,
        dataUrl: rawTopMediaUrl,
        ...(isHttpsStorageUrl(rawTopMediaUrl) ? { mediaUrl: rawTopMediaUrl } : {}),
      });
    }
  }

  const hydratedPhotoUrls = Array.from(
    new Set([
      ...rawImageUrls,
      ...hydratedItems
        .filter((m) => m.type === 'PHOTO')
        .map((m) => isUsableMediaUrl(m.mediaUrl || m.dataUrl))
        .filter(Boolean),
    ])
  ).slice(0, 5);

  const firstPhoto =
    hydratedPhotoUrls[0] ||
    rawExplicitPhotoUrl ||
    undefined;
  const firstVideo =
    hydratedItems.find((m) => m.type === 'VIDEO')?.mediaUrl ||
    hydratedItems.find((m) => m.type === 'VIDEO')?.dataUrl ||
    rawExplicitVideoUrl ||
    undefined;
  const resolvedMediaUrl =
    rawTopMediaUrl ||
    hydratedItems[0]?.mediaUrl ||
    hydratedItems[0]?.dataUrl ||
    firstVideo ||
    firstPhoto ||
    undefined;

  const docType: 'externe' | 'compte' =
    String(raw.type || '').toLowerCase() === 'externe' || String(raw.providerId || '') === 'externe-direct'
      ? 'externe'
      : 'compte';
  const rawContact = String(raw.téléphone || raw.telephone || raw.numero_whatsapp || raw.whatsappLink || '').trim();
  const docNomSociete = raw.nom_societe ? String(raw.nom_societe) : docType === 'externe' ? String(raw.providerName || '') : undefined;
  const docNomCompte = raw.nom_compte ? String(raw.nom_compte) : docType === 'compte' ? String(raw.providerName || 'NAYOPRO') : undefined;

  const rawStatus = String(raw.status || '').trim().toUpperCase();
  const effectiveStatus = (
    rawStatus === 'EN ATTENTE' ||
    rawStatus === 'EN PAUSE' ||
    rawStatus === 'TERMINÉE' ||
    rawStatus === 'EXPIRÉE' ||
    rawStatus === 'REFUSÉE' ||
    rawStatus === 'REJETÉE' ||
    rawStatus === 'ARCHIVÉE' ||
    rawStatus === 'INACTIVE' ||
    rawStatus === 'SUSPENDUE' ||
    rawStatus === 'BLOQUÉE' ||
    rawStatus === 'BLOQUEE' ||
    rawStatus === 'BLOCKED'
      ? rawStatus
      : 'ACTIVE'
  ) as BillboardAd['status'];

  const rawStatut = String(raw.statut || '').trim().toUpperCase();
  const effectiveStatut: 'actif' | 'inactif' =
    rawStatut === 'INACTIF' || effectiveStatus !== 'ACTIVE'
      ? 'inactif'
      : 'actif';

  const fallbackDefaultMedia = DEFAULT_NAYO_AD_IMAGE;
  const effectiveMediaUrl = resolvedMediaUrl || fallbackDefaultMedia;
  const effectiveMediaItems = hydratedItems.length > 0 ? hydratedItems : [
    {
      id: `${id}-default-m`,
      type: 'PHOTO' as const,
      dataUrl: effectiveMediaUrl,
      mediaUrl: effectiveMediaUrl,
    }
  ];

  const resolvedPriceLabel = String(raw.prix || raw.priceLabel || '').trim();
  const resolvedDate = raw.date ? String(raw.date) : raw.date_creation ? String(raw.date_creation) : timestampToIso(raw.createdAt);
  const resolvedAudioUrl = isUsableMediaUrl(raw.audioUrl) || '';
  const resolvedSonType = (String(raw.sonType || '') as AdSoundType) || (resolvedAudioUrl ? 'musique' : 'vide');
  const resolvedSonPretLabel = String(raw.sonPretLabel || '') as AdPresetSoundName | '';
  const resolvedLien = normalizeClientLink(raw.lien);
  const resolvedHasExpiration = Boolean(raw.aExpiration);
  const resolvedDureeNombre = typeof raw.dureeNombre === 'number' && raw.dureeNombre > 0 ? raw.dureeNombre : 7;
  const resolvedDureeUnite = (String(raw.dureeUnite || 'Jours') as AdDurationUnit) || 'Jours';
  const resolvedDatePublication = raw.datePublication ? String(raw.datePublication) : resolvedDate;
  const resolvedDateExpiration = resolvedHasExpiration && raw.dateExpiration ? String(raw.dateExpiration) : '';

  const resolvedViews = Math.max(Number(raw.vues || 0), Number(raw.vues_totales || 0)) || 0;
  const resolvedClickClicks = Math.max(Number(raw.actions_click || 0), Number(raw.clics_voir || 0)) || 0;
  const resolvedWhatsappClicks = Math.max(Number(raw.actions_whatsapp || 0), Number(raw.clics_whatsapp || 0)) || 0;

  return {
    id,
    adType: docType,
    type: docType,
    nomSociete: docNomSociete || undefined,
    numeroWhatsapp: rawContact,
    compteId: raw.compte_id ? String(raw.compte_id) : undefined,
    nomCompte: docNomCompte || undefined,
    dateCreation: resolvedDate,
    statut: effectiveStatut,
    providerId: String(raw.providerId || (docType === 'externe' ? 'externe-direct' : 'admin-founder')),
    providerName: docNomSociete || docNomCompte || String(raw.providerName || 'NAYOPRO'),
    accountCategory: (raw.accountCategory as BillboardAd['accountCategory']) || 'EXPERT',
    providerProvince: raw.providerProvince ? String(raw.providerProvince) : undefined,
    providerCommune: String(raw.providerCommune || 'Gombe'),
    providerRating: typeof raw.providerRating === 'number' ? raw.providerRating : 5,
    title: String(raw.titre || raw.title || 'Campagne NAYOPRO'),
    description: String(raw.description || ''),
    lien: resolvedLien || undefined,
    imageUrl: firstPhoto || fallbackDefaultMedia,
    imageUrls: hydratedPhotoUrls.length > 0 ? hydratedPhotoUrls : [firstPhoto || fallbackDefaultMedia],
    videoUrl: firstVideo || undefined,
    audioUrl: resolvedAudioUrl || undefined,
    sonType: resolvedSonType,
    sonPretLabel: resolvedSonPretLabel || undefined,
    aExpiration: resolvedHasExpiration,
    dureeNombre: resolvedDureeNombre,
    dureeUnite: resolvedDureeUnite,
    datePublication: resolvedDatePublication,
    dateExpiration: resolvedDateExpiration,
    mediaUrl: effectiveMediaUrl,
    photoDataUrl: firstPhoto || fallbackDefaultMedia,
    videoDataUrl: firstVideo || undefined,
    mediaItems: effectiveMediaItems,
    mediaType:
      (raw.mediaType as BillboardAd['mediaType']) ||
      (String(raw.type_media || '').toLowerCase() === 'video' ? 'VIDEO' : effectiveMediaItems[0]?.type || 'PHOTO'),
    position: (raw.position as BillboardAd['position']) || 'HAUT',
    priceLabel: resolvedPriceLabel || undefined,
    isFounderAd: docType === 'externe' ? false : Boolean(raw.isFounderAd),
    whatsappLink: rawContact || undefined,
    hasContact: typeof raw.hasContact === 'boolean' ? raw.hasContact : Boolean(rawContact || (docType === 'compte' && raw.isFounderAd)),
    targetScope: (raw.targetScope as BillboardAd['targetScope']) || 'RDC',
    targetProvince: raw.targetProvince ? String(raw.targetProvince) : undefined,
    targetCommune: raw.targetCommune ? String(raw.targetCommune) : undefined,
    ...(raw.zone_secrete ? { zone_secrete: raw.zone_secrete as BillboardAd['zone_secrete'] } : {}),
    ...(raw.continent_secret ? { continent_secret: String(raw.continent_secret) } : {}),
    ...(raw.province_secrete ? { province_secrete: String(raw.province_secrete) } : {}),
    ...(raw.pays_secret ? { pays_secret: String(raw.pays_secret) } : {}),
    ...(raw.ville_secrete ? { ville_secrete: String(raw.ville_secrete) } : {}),
    ...(typeof raw.allProvinces === 'boolean' ? { allProvinces: raw.allProvinces } : {}),
    pinnedTop: Boolean(raw.pinnedTop),
    visualKey: String(raw.visualKey || 'batiment'),
    durationDays: (raw.durationDays as BillboardAd['durationDays']) || 30,
    amountCdf: 0,
    operator: 'M-Pesa',
    transactionRef: 'ONLINE-FIRESTORE',
    status: effectiveStatus,
    startDate: raw.startDate ? String(raw.startDate) : undefined,
    endDate: raw.endDate ? String(raw.endDate) : undefined,
    startAt: raw.startAt ? String(raw.startAt) : null,
    endAt: raw.endAt ? String(raw.endAt) : null,
    targetBlock: (raw.targetBlock as BillboardAd['targetBlock']) || 'experts',
    publishedAt: raw.publishedAtIso ? String(raw.publishedAtIso) : timestampToIso(raw.updatedAt),
    vues: resolvedViews,
    vues_totales: resolvedViews,
    actions_click: resolvedClickClicks,
    clics_voir: resolvedClickClicks,
    actions_whatsapp: resolvedWhatsappClicks,
    clics_whatsapp: resolvedWhatsappClicks,
    updatedAt: timestampToIso(raw.updatedAt) || timestampToIso(raw.createdAt),
    createdAt: timestampToIso(raw.createdAt),
  };
}

function mergeDualAdLists(panneauAds: BillboardAd[] = [], campagnesAds: BillboardAd[] = []): BillboardAd[] {
  const byId = new Map<string, BillboardAd>();
  for (const ad of (Array.isArray(campagnesAds) ? campagnesAds : [])) {
    if (ad && ad.id) byId.set(ad.id, ad);
  }
  for (const ad of (Array.isArray(panneauAds) ? panneauAds : [])) {
    // Priorité absolue à panneau_publicitaire
    if (ad && ad.id) byId.set(ad.id, ad);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const bTime = Date.parse(b.dateCreation || b.createdAt || b.startAt || '') || 0;
    const aTime = Date.parse(a.dateCreation || a.createdAt || a.startAt || '') || 0;
    return bTime - aTime;
  });
}

const SECRET_AD_FIELD_KEYS = [
  'zone_secrete',
  'continent_secret',
  'pays_secret',
  'province_secrete',
  'ville_secrete',
  'allProvinces',
] as const;

function extractSecretAdFields(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of SECRET_AD_FIELD_KEYS) {
    if (Object.prototype.hasOwnProperty.call(data, key) && data[key] !== undefined) {
      out[key] = data[key];
    }
  }
  return out;
}

function hasAnySecretAdField(data: Record<string, unknown>): boolean {
  return SECRET_AD_FIELD_KEYS.some((key) => Object.prototype.hasOwnProperty.call(data, key));
}

function buildDeleteSecretAdFieldsPatch(): Record<string, ReturnType<typeof deleteField>> {
  const patch: Record<string, ReturnType<typeof deleteField>> = {};
  for (const key of SECRET_AD_FIELD_KEYS) {
    patch[key] = deleteField();
  }
  return patch;
}

function isBillboardAdActivePublicly(raw: Record<string, unknown>): boolean {
  const st = String(raw.status || '').trim().toUpperCase();
  const rawStatut = String(raw.statut || '').trim().toUpperCase();
  if (
    rawStatut === 'INACTIF' ||
    st === 'EN ATTENTE' ||
    st === 'EXPIRÉE' ||
    st === 'TERMINÉE' ||
    st === 'REFUSÉE' ||
    st === 'REJETÉE' ||
    st === 'ARCHIVÉE' ||
    st === 'INACTIVE' ||
    st === 'EN PAUSE' ||
    st === 'SUSPENDUE' ||
    st === 'BLOQUÉE' ||
    st === 'BLOQUEE' ||
    st === 'BLOCKED'
  ) {
    return false;
  }
  return st === 'ACTIVE' || rawStatut === 'ACTIVE' || rawStatut === 'ACTIF';
}

function sortBillboardAdsForDisplay(list: BillboardAd[]): BillboardAd[] {
  return [...list].sort((a, b) => {
    const pinDiff = Number(Boolean(b.pinnedTop)) - Number(Boolean(a.pinnedTop));
    if (pinDiff !== 0) return pinDiff;
    const bTime = Date.parse(b.dateCreation || b.createdAt || b.startAt || '') || 0;
    const aTime = Date.parse(a.dateCreation || a.createdAt || a.startAt || '') || 0;
    return bTime - aTime;
  });
}

let secretAdMigrationDoneForUid = '';

/**
 * Migration silencieuse Admin (zéro suppression, zéro doublon) :
 * Déplace les 6 champs secrets de ciblage depuis `publicites/{id}` vers
 * `campagnes_publicitaires/{id}` (strictement Admin) afin que les pubs actives
 * redeviennent immédiatement lisibles sur Accueil Panneau Publicitaire et TV.
 */
export async function migratePublicitesSecretFieldsToAdminOnly(): Promise<{ migrated: number }> {
  const uid = firebaseAuth.currentUser?.uid || '';
  if (!uid || !isFirebaseAdminSignedIn()) return { migrated: 0 };
  if (secretAdMigrationDoneForUid === uid) return { migrated: 0 };

  let migrated = 0;
  try {
    const snap = await getDocs(collection(firestoreDb, COLLECTIONS.publicites));
    for (const d of snap.docs) {
      const raw = (d.data() || {}) as Record<string, unknown>;
      if (!hasAnySecretAdField(raw)) continue;
      const secretData = extractSecretAdFields(raw);
      if (Object.keys(secretData).length > 0) {
        await setDoc(
          doc(firestoreDb, 'campagnes_publicitaires', d.id),
          { id: d.id, ...secretData, updatedAt: serverTimestamp() },
          { merge: true }
        );
      }
      await updateDoc(doc(firestoreDb, COLLECTIONS.publicites, d.id), buildDeleteSecretAdFieldsPatch());
      migrated += 1;
    }
    secretAdMigrationDoneForUid = uid;
  } catch (err) {
    console.warn('migratePublicitesSecretFieldsToAdminOnly notice:', err);
  }
  return { migrated };
}

const DEMO_AD_IDS_TO_PURGE = [
  'ad-patio-restaurant',
  'ad-1',
  'ad-2',
  'ad-pending-1',
  'ad-expired-1',
  'test-pub-proof-695231',
] as const;

const DEMO_ESPACE_POST_IDS_TO_PURGE = ['esp-post-1', 'esp-post-2', 'esp-post-3'] as const;

const LOST_VIDEO_RECOVERY_IDS = ['ad-1797851446792-a0e2', 'ad-1797783879945-937d'] as const;

export function isPurgedDemoAdId(id?: string): boolean {
  if (!id) return false;
  return (
    (DEMO_AD_IDS_TO_PURGE as readonly string[]).includes(id) ||
    id.startsWith('test-pub-proof')
  );
}

let demoPurgeAndVideoRecoveryDone = false;

export async function recoverLostVideosAndPurgeDemosOnline(): Promise<{
  restoredVideos: Array<{ id: string; videoUrl: string; source: string }>;
  deletedDemoAds: string[];
  deletedDemoPosts: string[];
}> {
  const result: {
    restoredVideos: Array<{ id: string; videoUrl: string; source: string }>;
    deletedDemoAds: string[];
    deletedDemoPosts: string[];
  } = {
    restoredVideos: [],
    deletedDemoAds: [],
    deletedDemoPosts: [],
  };
  if (demoPurgeAndVideoRecoveryDone || !isFirebaseAdminSignedIn()) {
    return result;
  }
  demoPurgeAndVideoRecoveryDone = true;

  const isRealVideo = (val: unknown): string => {
    const clean = isUsableMediaUrl(val);
    if (!clean) return '';
    return /^data:video\//i.test(clean) || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(clean) || /\/video\/upload\//i.test(clean)
      ? clean
      : '';
  };

  const extractVideoFromRaw = (raw: Record<string, unknown> | undefined): string => {
    if (!raw) return '';
    const direct =
      isRealVideo(raw.videoUrl) ||
      isRealVideo(raw.videoDataUrl) ||
      isRealVideo(raw.mediaUrl) ||
      isRealVideo(raw.media_url);
    if (direct) return direct;
    if (Array.isArray(raw.mediaItems)) {
      for (const m of raw.mediaItems as Array<Record<string, unknown>>) {
        const u = isRealVideo(m?.mediaUrl) || isRealVideo(m?.dataUrl);
        if (u) return u;
      }
    }
    return '';
  };

  // ÉTAPE 2 : Chercher les vidéos originales de LE PATIO et Eloko Print dans les collections historiques accessibles Admin
  for (const adId of LOST_VIDEO_RECOVERY_IDS) {
    try {
      const pubRef = doc(firestoreDb, COLLECTIONS.publicites, adId);
      const pubSnap = await getDoc(pubRef).catch(() => null);
      const pubRaw = pubSnap?.exists() ? ((pubSnap.data() || {}) as Record<string, unknown>) : undefined;
      if (extractVideoFromRaw(pubRaw)) {
        continue; // Déjà une vraie vidéo
      }
      for (const srcCol of ['panneau_publicitaire', 'campagnes_publicitaires', 'nayo_tv_pubs', 'pubs'] as const) {
        const legacySnap = await getDoc(doc(firestoreDb, srcCol, adId)).catch(() => null);
        if (!legacySnap || !legacySnap.exists()) continue;
        const foundVideo = extractVideoFromRaw((legacySnap.data() || {}) as Record<string, unknown>);
        if (foundVideo) {
          await updateDoc(pubRef, {
            videoUrl: foundVideo,
            videoDataUrl: foundVideo.length <= 2048 ? foundVideo : '',
            mediaUrl: foundVideo,
            media_url: foundVideo,
            mediaType: 'VIDEO',
            type_media: 'video',
            mediaItems: [
              {
                id: `${adId}-video-restored`,
                type: 'VIDEO',
                mediaUrl: foundVideo,
                dataUrl: foundVideo,
              },
            ],
            updatedAt: serverTimestamp(),
          }).catch(() => {});
          result.restoredVideos.push({ id: adId, videoUrl: foundVideo, source: srcCol });
          break;
        }
      }
    } catch {
      // non-bloquant
    }
  }

  // ÉTAPE 3 : Supprimer strictement les 6 pubs de démo et les 3 posts démo dans Firestore
  for (const demoId of DEMO_AD_IDS_TO_PURGE) {
    markAdIdLocallyDeleted(demoId);
    for (const colName of [COLLECTIONS.publicites, 'panneau_publicitaire', 'campagnes_publicitaires', 'nayo_tv_pubs'] as const) {
      try {
        const refDoc = doc(firestoreDb, colName, demoId);
        const snap = await getDoc(refDoc).catch(() => null);
        if (snap && snap.exists()) {
          await deleteDoc(refDoc);
          result.deletedDemoAds.push(`${colName}/${demoId}`);
        }
      } catch {
        // ignore absent/unpermitted
      }
    }
  }

  for (const postId of DEMO_ESPACE_POST_IDS_TO_PURGE) {
    for (const colName of ['publications', 'communaute_publications'] as const) {
      try {
        const refDoc = doc(firestoreDb, colName, postId);
        const snap = await getDoc(refDoc).catch(() => null);
        if (snap && snap.exists()) {
          await deleteDoc(refDoc);
          result.deletedDemoPosts.push(`${colName}/${postId}`);
        }
      } catch {
        // ignore
      }
    }
  }

  return result;
}

export async function fetchOnlineBillboardAds(adminMode = false): Promise<BillboardAd[]> {
  try {
    const canReadAll = adminMode && isFirebaseAdminSignedIn();
    const deletedSet = getLocallyDeletedAdIds();

    if (canReadAll) {
      const [snap, targetingSnap] = await Promise.all([
        getDocs(query(collection(firestoreDb, COLLECTIONS.publicites))),
        getDocs(collection(firestoreDb, 'campagnes_publicitaires')).catch(() => null),
      ]);
      const targetingById = new Map<string, Record<string, unknown>>();
      targetingSnap?.docs?.forEach((td) => {
        targetingById.set(td.id, extractSecretAdFields((td.data() || {}) as Record<string, unknown>));
      });
      const adList = await Promise.all(
        (snap?.docs || []).map((d) => {
          const raw = (d.data() || {}) as Record<string, unknown>;
          const merged = targetingById.has(d.id) ? { ...raw, ...targetingById.get(d.id) } : raw;
          return hydrateBillboardAdFromDoc(merged, d.id);
        })
      );
      return sortBillboardAdsForDisplay(
        adList.filter((ad) => ad && ad.id && !deletedSet.has(ad.id) && !isPurgedDemoAdId(ad.id))
      );
    }

    // Lecture publique sécurisée : 2 requêtes conformes à firestore.rules (status ou statut actif, zéro champ secret)
    const [snapStatus, snapStatut] = await Promise.all([
      getDocs(query(collection(firestoreDb, COLLECTIONS.publicites), where('status', 'in', ['ACTIVE', 'active']))).catch(() => null),
      getDocs(query(collection(firestoreDb, COLLECTIONS.publicites), where('statut', 'in', ['ACTIVE', 'active', 'actif']))).catch(() => null),
    ]);
    const rawById = new Map<string, Record<string, unknown>>();
    for (const snap of [snapStatus, snapStatut]) {
      snap?.docs?.forEach((d) => {
        const raw = (d.data() || {}) as Record<string, unknown>;
        if (!hasAnySecretAdField(raw) && isBillboardAdActivePublicly(raw)) {
          rawById.set(d.id, raw);
        }
      });
    }
    const adList = await Promise.all(
      Array.from(rawById.entries()).map(([id, raw]) => hydrateBillboardAdFromDoc(raw, id))
    );
    return sortBillboardAdsForDisplay(
      adList.filter((ad) => ad && ad.id && !deletedSet.has(ad.id) && !isPurgedDemoAdId(ad.id))
    );
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'permission-denied' && !adminMode) {
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, COLLECTIONS.publicites);
    return [];
  }
}

export function subscribeOnlineBillboardAds(
  onUpdate: (ads: BillboardAd[]) => void,
  onError?: (err: Error) => void,
  limitCount = 20,
  adminMode = false
): () => void {
  let disposed = false;
  const safeLimit = Math.max(20, Math.min(500, limitCount || 20));
  let pubSeq = 0;
  const canReadAll = adminMode && isFirebaseAdminSignedIn();

  const handleListenerError = (err: unknown) => {
    if (disposed) return;
    const code = (err as { code?: string })?.code || '';
    if (code === 'unavailable' || (!canReadAll && code === 'permission-denied')) {
      if (code === 'unavailable') {
        console.warn('Firestore publicites listener temporarily offline:', err);
      }
      if (onError) onError(err instanceof Error ? err : new Error(String(err)));
      return;
    }
    try {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.publicites);
    } catch (wrapped) {
      if (onError) onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
    }
  };

  if (canReadAll) {
    const unsubPubs = subscribeFirestoreCollectionShared(
      COLLECTIONS.publicites,
      { limitCount: safeLimit },
      (payload) => {
        const seq = ++pubSeq;
        void Promise.all(
          payload.docs.map((d) => hydrateBillboardAdFromDoc(d, d.id))
        )
          .then((ads) => {
            if (disposed || seq !== pubSeq) return;
            const deletedSet = getLocallyDeletedAdIds();
            const filtered = sortBillboardAdsForDisplay(
              (Array.isArray(ads) ? ads : []).filter(
                (ad) => ad && ad.id && !deletedSet.has(ad.id) && !isPurgedDemoAdId(ad.id)
              )
            );
            onUpdate(filtered);
          })
          .catch((err) => {
            if (!disposed && onError) onError(err instanceof Error ? err : new Error(String(err)));
          });
      },
      handleListenerError
    );

    return () => {
      disposed = true;
      unsubPubs();
    };
  }

  // Visiteurs publics : 2 écouteurs temps réel conformes à firestore.rules, fusionnés sans doublons
  let docsByStatus: Record<string, unknown>[] = [];
  let docsByStatut: Record<string, unknown>[] = [];
  let receivedAny = false;

  const emitMerged = () => {
    const seq = ++pubSeq;
    const rawById = new Map<string, Record<string, unknown>>();
    for (const d of [...docsByStatus, ...docsByStatut]) {
      const id = String(d?.id || '');
      if (!id) continue;
      if (!hasAnySecretAdField(d) && isBillboardAdActivePublicly(d)) {
        rawById.set(id, d);
      }
    }
    if (!receivedAny && rawById.size === 0) return;
    void Promise.all(
      Array.from(rawById.entries()).map(([id, raw]) => hydrateBillboardAdFromDoc(raw, id))
    )
      .then((ads) => {
        if (disposed || seq !== pubSeq) return;
        const deletedSet = getLocallyDeletedAdIds();
        onUpdate(
          sortBillboardAdsForDisplay(
            ads.filter((ad) => ad && ad.id && !deletedSet.has(ad.id) && !isPurgedDemoAdId(ad.id))
          )
        );
      })
      .catch((err) => {
        if (!disposed && onError) onError(err instanceof Error ? err : new Error(String(err)));
      });
  };

  const unsubStatus = subscribeFirestoreCollectionShared(
    COLLECTIONS.publicites,
    {
      limitCount: safeLimit,
      whereClauses: [{ field: 'status', op: 'in', value: ['ACTIVE', 'active'] }],
    },
    (payload) => {
      receivedAny = true;
      docsByStatus = payload.docs;
      emitMerged();
    },
    handleListenerError
  );

  const unsubStatut = subscribeFirestoreCollectionShared(
    COLLECTIONS.publicites,
    {
      limitCount: safeLimit,
      whereClauses: [{ field: 'statut', op: 'in', value: ['ACTIVE', 'active', 'actif'] }],
    },
    (payload) => {
      receivedAny = true;
      docsByStatut = payload.docs;
      emitMerged();
    },
    handleListenerError
  );

  return () => {
    disposed = true;
    unsubStatus();
    unsubStatut();
  };
}

// =========================================================================
// 1b. PANNEAUX PUBLICITAIRES SIMPLIFIÉS (collection "banners")
// =========================================================================

export async function fileToCompressedBannerUrl(file: File, maxChars = 420_000): Promise<string> {
  const prepared = await preparePhotoForUpload(file);
  const targetFile = prepared.file;
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.readAsDataURL(targetFile);
  });
  if (!rawDataUrl) {
    throw new Error('Fichier image vide.');
  }
  const shrunk = await shrinkImageDataUrlIfNeeded(rawDataUrl, maxChars);
  if (!shrunk) {
    throw new Error('Image trop volumineuse après compression.');
  }
  return shrunk;
}

export function bannerDocToBillboardAd(b: BannerDocItem): BillboardAd {
  return {
    id: b.id,
    providerId: 'nayopro-admin',
    providerName: 'NAYOPRO',
    accountCategory: 'ENTREPRISE',
    providerCommune: 'Kinshasa',
    providerRating: 5,
    title: b.title,
    description: b.description || '',
    mediaUrl: b.photoUrl,
    photoDataUrl: b.photoUrl,
    mediaItems: [
      {
        id: `${b.id}-img`,
        type: 'PHOTO',
        dataUrl: b.photoUrl,
        ...(b.photoUrl.startsWith('https://') ? { mediaUrl: b.photoUrl } : {}),
      },
    ],
    mediaType: 'PHOTO',
    position: 'HAUT',
    isFounderAd: true,
    whatsappLink: b.whatsappLink,
    hasContact: true,
    pinnedTop: true,
    visualKey: 'batiment',
    durationDays: 30,
    amountCdf: 0,
    operator: 'M-Pesa',
    transactionRef: 'BANNERS-FIRESTORE',
    status: b.active ? 'ACTIVE' : 'EN PAUSE',
    startAt: null,
    endAt: null,
    targetBlock: 'experts',
    createdAt: b.createdAt || new Date().toISOString(),
  };
}

function bannerFromDoc(raw: Record<string, unknown>, id: string): BannerDocItem {
  return {
    id: String(raw.id || id),
    title: String(raw.title || ''),
    photoUrl: String(raw.photoUrl || ''),
    whatsappLink: raw.whatsappLink ? String(raw.whatsappLink) : undefined,
    description: raw.description ? String(raw.description) : undefined,
    order: typeof raw.order === 'number' ? raw.order : 1,
    active: raw.active !== false,
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export async function publishBannerOnline(
  banner: {
    id?: string;
    title: string;
    photoUrl: string;
    whatsappLink?: string;
    description?: string;
    order?: number;
    active?: boolean;
  },
  options: { requireGoogleAuth?: boolean } = {}
): Promise<BannerDocItem> {
  if (options.requireGoogleAuth !== false) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) {
      const safeId = toValidId(banner.id || `banner_${Date.now()}`, 'banner');
      const nowIso = new Date().toISOString();
      return {
        id: safeId,
        title: banner.title.trim().slice(0, 160),
        photoUrl: banner.photoUrl.trim(),
        whatsappLink: banner.whatsappLink?.trim() ? banner.whatsappLink.trim().slice(0, 300) : undefined,
        description: banner.description?.trim() ? banner.description.trim().slice(0, 600) : undefined,
        order: typeof banner.order === 'number' && Number.isFinite(banner.order) ? banner.order : 1,
        active: banner.active !== false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    }
  }
  const title = banner.title.trim().slice(0, 160);
  if (!title) {
    throw new Error('Veuillez saisir un titre pour le panneau publicitaire.');
  }
  let photoUrl = banner.photoUrl.trim();
  if (photoUrl.startsWith('data:image/')) {
    photoUrl = (await shrinkImageDataUrlIfNeeded(photoUrl, 450_000)) || '';
  }
  if (!photoUrl || photoUrl.length > 650_000) {
    throw new Error('Veuillez fournir une photo valide pour le panneau publicitaire.');
  }
  const safeId = toValidId(banner.id || `banner_${Date.now()}`, 'banner');
  const payload = stripUndefined({
    id: safeId,
    title,
    photoUrl,
    whatsappLink: banner.whatsappLink?.trim() ? banner.whatsappLink.trim().slice(0, 300) : undefined,
    description: banner.description?.trim() ? banner.description.trim().slice(0, 600) : undefined,
    order: typeof banner.order === 'number' && Number.isFinite(banner.order) ? banner.order : 1,
    active: banner.active !== false,
  });
  await upsertDocWithServerTimestamps(COLLECTIONS.banners, safeId, payload);
  await markCatalogSynced({ adsSynced: true }).catch(() => {});
  const nowIso = new Date().toISOString();
  return {
    id: safeId,
    title,
    photoUrl,
    whatsappLink: payload.whatsappLink as string | undefined,
    description: payload.description as string | undefined,
    order: payload.order as number,
    active: Boolean(payload.active),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function deleteBannerOnline(bannerId: string): Promise<void> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return;
  const safeId = toValidId(bannerId, 'banner');
  try {
    await deleteDoc(doc(firestoreDb, COLLECTIONS.banners, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${COLLECTIONS.banners}/${safeId}`);
  }
}

export async function fetchBannersOnline(adminMode = false): Promise<BannerDocItem[]> {
  try {
    const q = adminMode
      ? query(collection(firestoreDb, COLLECTIONS.banners))
      : query(collection(firestoreDb, COLLECTIONS.banners), where('active', '==', true));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => bannerFromDoc(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => (a.order || 1) - (b.order || 1) || Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
  } catch {
    return [];
  }
}

export function subscribeBannersOnline(
  onBanners: (banners: BannerDocItem[]) => void
): () => void {
  return subscribeFirestoreCollectionShared(
    COLLECTIONS.banners,
    { whereClauses: [{ field: 'active', op: '==', value: true }], limitCount: 100 },
    (payload) => {
      const list = payload.docs
        .map((d) => bannerFromDoc(d, d.id))
        .sort((a, b) => (a.order || 1) - (b.order || 1) || Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
      onBanners(list);
    },
    (err) => {
      console.warn('Firestore banners listener notice:', err);
    }
  );
}

// =========================================================================
// 2. PARTENAIRES OFFICIELS (partenaires + partners)
// =========================================================================

export async function publishPartnerOnline(
  partner: PartnerItem,
  options: { requireGoogleAuth?: boolean } = {}
): Promise<void> {
  if (options.requireGoogleAuth !== false) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) return;
  }
  const safeId = toValidId(partner.id, 'partner');
  const safeLogo = await shrinkImageDataUrlIfNeeded(partner.logoDataUrl, 450_000);
  const effStatus = partner.status || (partner.active ? 'ACTIF' : 'EN_PAUSE');
  const partnerPayload = {
    id: safeId,
    name: partner.name.slice(0, 140),
    subtitle: partner.subtitle ? partner.subtitle.slice(0, 200) : undefined,
    whatsapp: partner.whatsapp ? partner.whatsapp.slice(0, 240) : undefined,
    url: partner.url ? partner.url.slice(0, 300) : undefined,
    logoDataUrl: safeLogo,
    logoKey: partner.logoKey ? partner.logoKey.slice(0, 80) : undefined,
    whatsappUrl: partner.whatsappUrl ? partner.whatsappUrl.slice(0, 300) : undefined,
    active: Boolean(partner.active),
    status: effStatus,
    partnerPlan: partner.partnerPlan || 'MONTH_150K',
    partnerPriceCdf: typeof partner.partnerPriceCdf === 'number' ? partner.partnerPriceCdf : undefined,
    contractStartDate: partner.contractStartDate ? partner.contractStartDate.slice(0, 40) : undefined,
    contractEndDate: partner.contractEndDate ? partner.contractEndDate.slice(0, 40) : undefined,
    order: typeof partner.order === 'number' ? partner.order : 1,
  };
  await upsertDocWithServerTimestamps(COLLECTIONS.partners, safeId, partnerPayload);
  await upsertDocWithServerTimestamps(COLLECTIONS.partenaires, safeId, partnerPayload).catch(() => {});
  await markCatalogSynced({ partnersSynced: true });
}

export async function deletePartnerOnline(partnerId: string): Promise<void> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return;
  const safeId = toValidId(partnerId, 'partner');
  try {
    await Promise.all([
      deleteDoc(doc(firestoreDb, COLLECTIONS.partners, safeId)).catch(() => {}),
      deleteDoc(doc(firestoreDb, COLLECTIONS.partenaires, safeAdIdSafe(safeId))).catch(() => {}),
    ]);
    await markCatalogSynced({ partnersSynced: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${COLLECTIONS.partners}/${safeId}`);
  }
}

function safeAdIdSafe(v: string): string {
  return v;
}

function partnerFromDoc(raw: Record<string, unknown>, id: string): PartnerItem {
  return {
    id,
    name: String(raw.name || ''),
    subtitle: raw.subtitle ? String(raw.subtitle) : undefined,
    whatsapp: raw.whatsapp ? String(raw.whatsapp) : undefined,
    url: raw.url ? String(raw.url) : undefined,
    logoDataUrl: raw.logoDataUrl ? String(raw.logoDataUrl) : undefined,
    logoKey: raw.logoKey ? String(raw.logoKey) : undefined,
    whatsappUrl: raw.whatsappUrl ? String(raw.whatsappUrl) : undefined,
    active: Boolean(raw.active),
    status: (raw.status as PartnerItem['status']) || (raw.active ? 'ACTIF' : 'EN_PAUSE'),
    partnerPlan: (raw.partnerPlan as PartnerItem['partnerPlan']) || 'MONTH_150K',
    partnerPriceCdf: typeof raw.partnerPriceCdf === 'number' ? raw.partnerPriceCdf : undefined,
    contractStartDate: raw.contractStartDate ? String(raw.contractStartDate) : undefined,
    contractEndDate: raw.contractEndDate ? String(raw.contractEndDate) : undefined,
    order: typeof raw.order === 'number' ? raw.order : 1,
    createdAt: timestampToIso(raw.createdAt),
  };
}

export async function fetchOnlinePartners(adminMode = false): Promise<PartnerItem[]> {
  try {
    const qPartners = adminMode
      ? query(collection(firestoreDb, COLLECTIONS.partners))
      : query(collection(firestoreDb, COLLECTIONS.partners), where('active', '==', true));
    const qPartenaires = adminMode
      ? query(collection(firestoreDb, COLLECTIONS.partenaires))
      : query(collection(firestoreDb, COLLECTIONS.partenaires), where('status', '==', 'ACTIF'));

    const [partnersSnap, partenairesSnap] = await Promise.all([
      getDocs(qPartners).catch(() => null),
      getDocs(qPartenaires).catch(() => null),
    ]);

    const merged = new Map<string, PartnerItem>();
    if (partenairesSnap) {
      partenairesSnap.docs.forEach((d) => {
        merged.set(d.id, partnerFromDoc(d.data() as Record<string, unknown>, d.id));
      });
    }
    if (partnersSnap) {
      partnersSnap.docs.forEach((d) => {
        merged.set(d.id, partnerFromDoc(d.data() as Record<string, unknown>, d.id));
      });
    }
    return Array.from(merged.values()).sort((a, b) => a.order - b.order);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COLLECTIONS.partners);
  }
}

export function subscribePartnersCollectionOnline(
  onPartners: (partners: PartnerItem[]) => void
): () => void {
  let colPartners: PartnerItem[] = [];
  let colPartenaires: PartnerItem[] = [];
  const emitMerged = () => {
    const byId = new Map<string, PartnerItem>();
    for (const p of colPartenaires) byId.set(p.id, p);
    for (const p of colPartners) byId.set(p.id, p);
    onPartners(Array.from(byId.values()).sort((a, b) => a.order - b.order));
  };
  const unsub1 = subscribeFirestoreCollectionShared(
    COLLECTIONS.partners,
    { whereClauses: [{ field: 'active', op: '==', value: true }], limitCount: 100 },
    (payload) => {
      colPartners = payload.docs.map((d) => partnerFromDoc(d, d.id));
      emitMerged();
    },
    (err) => console.warn('Firestore partners listener notice:', err)
  );
  const unsub2 = subscribeFirestoreCollectionShared(
    COLLECTIONS.partenaires,
    { whereClauses: [{ field: 'status', op: '==', value: 'ACTIF' }], limitCount: 100 },
    (payload) => {
      colPartenaires = payload.docs.map((d) => partnerFromDoc(d, d.id));
      emitMerged();
    },
    (err) => console.warn('Firestore partenaires listener notice:', err)
  );
  return () => {
    unsub1();
    unsub2();
  };
}

// =========================================================================
// 3. EXPERTS / ABONNÉS / ENTREPRISES (experts, abonnes, entreprises)
// =========================================================================

export async function publishProviderAndSubscriberOnline(
  provider: ExpertProfile,
  options: { requireGoogleAuth?: boolean; isPublicSignup?: boolean } = {}
): Promise<void> {
  if (options.requireGoogleAuth !== false && !options.isPublicSignup) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) return;
  }
  const safeId = toValidId(provider.id, 'prov');
  const safeAvatar = await shrinkImageDataUrlIfNeeded(provider.avatarDataUrl || provider.photoUrl || provider.companyLogoDataUrl, 360_000);
  const safeLogo = await shrinkImageDataUrlIfNeeded(provider.companyLogoDataUrl, 320_000);
  const safeZones = Array.isArray(provider.zones)
    ? provider.zones.filter((z) => typeof z === 'string').slice(0, 30)
    : [];

  const effStatus: SubscriptionStatus = options.isPublicSignup ? 'EN ATTENTE' : (provider.subscriptionStatus || 'EN ATTENTE');
  const effVerified = options.isPublicSignup ? false : Boolean(provider.verified);

  const expertPayload: Record<string, unknown> = {
    id: safeId,
    userId: provider.userId ? provider.userId.slice(0, 128) : undefined,
    accountType: provider.accountType || 'PRESTATAIRE',
    accountCategory: provider.accountCategory || 'EXPERT',
    companyCategory: provider.companyCategory,
    matricule: provider.matricule ? provider.matricule.slice(0, 60) : undefined,
    name: provider.name.slice(0, 160),
    profession: (provider.profession || '').slice(0, 160),
    departmentId: (provider.departmentId || 'dept-01').slice(0, 80),
    province: provider.province ? provider.province.slice(0, 80) : 'Kinshasa',
    commune: (provider.commune || 'Gombe').slice(0, 80),
    quartier: provider.quartier ? provider.quartier.slice(0, 100) : undefined,
    currentProvince: provider.currentProvince ? provider.currentProvince.slice(0, 80) : 'Kinshasa',
    currentCommune: provider.currentCommune ? provider.currentCommune.slice(0, 80) : undefined,
    gpsLat: typeof provider.gpsLat === 'number' ? provider.gpsLat : undefined,
    gpsLng: typeof provider.gpsLng === 'number' ? provider.gpsLng : undefined,
    zones: safeZones,
    canTravel: typeof provider.canTravel === 'boolean' ? provider.canTravel : undefined,
    dispoNow: typeof provider.dispoNow === 'boolean' ? provider.dispoNow : undefined,
    dispoMetier: provider.dispoMetier ? provider.dispoMetier.slice(0, 120) : undefined,
    dispoUntil: provider.dispoUntil ? provider.dispoUntil.slice(0, 60) : undefined,
    deliveryToday: typeof provider.deliveryToday === 'boolean' ? provider.deliveryToday : undefined,
    stockCommune: provider.stockCommune ? provider.stockCommune.slice(0, 80) : undefined,
    stockQuantityLabel: provider.stockQuantityLabel ? provider.stockQuantityLabel.slice(0, 100) : undefined,
    priceCdf: typeof provider.priceCdf === 'number' ? provider.priceCdf : undefined,
    priceLabel: provider.priceLabel ? provider.priceLabel.slice(0, 100) : undefined,
    pricingMode: provider.pricingMode,
    websiteUrl: provider.websiteUrl ? provider.websiteUrl.slice(0, 300) : undefined,
    description: (provider.description || '').slice(0, 1000),
    verified: effVerified,
    idVerified: options.isPublicSignup ? false : Boolean(provider.idVerified),
    whatsappVerified: Boolean(provider.whatsappVerified),
    verificationTier: provider.verificationTier || 'NIVEAU_1',
    availability: provider.availability || 'Disponible',
    rating: typeof provider.rating === 'number' ? provider.rating : 5,
    reviewCount: typeof provider.reviewCount === 'number' ? provider.reviewCount : 0,
    viewsCount: typeof provider.viewsCount === 'number' ? provider.viewsCount : 0,
    requestsCount: typeof provider.requestsCount === 'number' ? provider.requestsCount : 0,
    avatarKey: (provider.avatarKey || 'batiment').slice(0, 80),
    avatarDataUrl: safeAvatar,
    photoUrl: safeAvatar,
    companyLogoDataUrl: safeLogo,
    hasContact: Boolean(provider.phone || provider.email),
    subscriptionStatus: effStatus,
    subscriptionStartAt: provider.subscriptionStartAt ? provider.subscriptionStartAt.slice(0, 60) : undefined,
    subscriptionEndAt: provider.subscriptionEndAt ? provider.subscriptionEndAt.slice(0, 60) : undefined,
  };

  const subscriberPayload: Record<string, unknown> = {
    id: safeId,
    providerId: safeId,
    providerName: provider.name.slice(0, 160),
    matricule: provider.matricule ? provider.matricule.slice(0, 60) : undefined,
    accountType: provider.accountType || 'PRESTATAIRE',
    accountCategory: provider.accountCategory || 'EXPERT',
    profession: (provider.profession || '').slice(0, 160),
    province: provider.province ? provider.province.slice(0, 80) : 'Kinshasa',
    commune: (provider.commune || 'Gombe').slice(0, 80),
    subscriptionStatus: effStatus,
    subscriptionStartAt: provider.subscriptionStartAt ? provider.subscriptionStartAt.slice(0, 60) : undefined,
    subscriptionEndAt: provider.subscriptionEndAt ? provider.subscriptionEndAt.slice(0, 60) : undefined,
  };

  if (options.isPublicSignup) {
    await createPublicDocWithServerTimestamps(COLLECTIONS.experts, safeId, expertPayload);
    await createPublicDocWithServerTimestamps(COLLECTIONS.abonnes, safeId, subscriberPayload);
  } else {
    await upsertDocWithServerTimestamps(COLLECTIONS.experts, safeId, expertPayload);
    await upsertDocWithServerTimestamps(COLLECTIONS.abonnes, safeId, subscriberPayload);
    if (provider.accountCategory === 'ENTREPRISE' || provider.accountType === 'ENTREPRISE') {
      await upsertDocWithServerTimestamps(COLLECTIONS.entreprises, safeId, {
        id: safeId,
        userId: provider.userId ? provider.userId.slice(0, 128) : undefined,
        matricule: provider.matricule ? provider.matricule.slice(0, 60) : undefined,
        name: provider.name.slice(0, 160),
        domain: (provider.profession || 'Services Entreprise').slice(0, 160),
        companyCategory: provider.companyCategory || 'SERVICE',
        commune: (provider.commune || 'Gombe').slice(0, 80),
        description: (provider.description || '').slice(0, 1000),
        offersSummary: (provider.commercialOffers || provider.servicesList || []).join(' · ').slice(0, 500),
        pricingMode: provider.pricingMode || 'NEGOTIABLE',
        priceLabel: provider.priceLabel ? provider.priceLabel.slice(0, 100) : undefined,
        websiteUrl: provider.websiteUrl ? provider.websiteUrl.slice(0, 300) : undefined,
        logoDataUrl: safeLogo || safeAvatar,
        avatarDataUrl: safeAvatar || safeLogo,
        verified: effVerified,
        rating: typeof provider.rating === 'number' ? provider.rating : 5,
        reviewCount: typeof provider.reviewCount === 'number' ? provider.reviewCount : 0,
        subscriptionStatus: effStatus,
      });
    }
    await markCatalogSynced({ providersSynced: true, subscribersSynced: true, companiesSynced: true });
  }
}

export async function deleteProviderOnline(providerId: string): Promise<void> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return;
  const exactId = (providerId || '').trim();
  const safeId = exactId && !exactId.includes('/') ? exactId : toValidId(providerId, 'prov');
  try {
    await deleteDoc(doc(firestoreDb, COLLECTIONS.experts, safeId)).catch(() => {});
    await deleteDoc(doc(firestoreDb, COLLECTIONS.abonnes, safeId)).catch(() => {});
    await deleteDoc(doc(firestoreDb, COLLECTIONS.entreprises, safeId)).catch(() => {});
    await deleteDoc(doc(firestoreDb, COLLECTIONS.vendeurs, safeId)).catch(() => {});
    await deleteDoc(doc(firestoreDb, COLLECTIONS.fournisseurs, safeId)).catch(() => {});
    await deleteDoc(doc(firestoreDb, COLLECTIONS.cvs, safeId)).catch(() => {});
    await markCatalogSynced({ providersSynced: true, subscribersSynced: true, companiesSynced: true }).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${COLLECTIONS.experts}/${safeId}`);
  }
}

const DELETED_USERS_STORAGE_KEY = 'nayopro_deleted_user_ids_v1';
const PENDING_FS_USER_DELETES_KEY = 'nayopro_pending_fs_user_deletes_v1';

export interface PendingFirestoreUserDeleteItem {
  id: string;
  phone?: string;
  email?: string;
  providerId?: string;
  matricule?: string;
  jobMatricule?: string;
}

export function getLocallyDeletedUserIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(DELETED_USERS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0));
  } catch {
    return new Set();
  }
}

export function markUserIdLocallyDeleted(userId?: string | null): void {
  const clean = (userId || '').trim();
  if (typeof window === 'undefined' || !clean) return;
  try {
    const existing = getLocallyDeletedUserIds();
    existing.add(clean);
    window.localStorage.setItem(DELETED_USERS_STORAGE_KEY, JSON.stringify(Array.from(existing).slice(-500)));
  } catch {
    // ignore storage quota errors
  }
}

export function syncServerDeletedUserIds(ids?: string[]): void {
  if (typeof window === 'undefined' || !Array.isArray(ids) || ids.length === 0) return;
  try {
    const existing = getLocallyDeletedUserIds();
    for (const id of ids) {
      if (typeof id === 'string' && id.trim()) {
        existing.add(id.trim());
      }
    }
    window.localStorage.setItem(DELETED_USERS_STORAGE_KEY, JSON.stringify(Array.from(existing).slice(-500)));
  } catch {
    // ignore storage quota errors
  }
}

function getPendingFirestoreUserDeletes(): PendingFirestoreUserDeleteItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PENDING_FS_USER_DELETES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is PendingFirestoreUserDeleteItem => Boolean(v && typeof v.id === 'string' && v.id.trim()))
      : [];
  } catch {
    return [];
  }
}

function savePendingFirestoreUserDeletes(items: PendingFirestoreUserDeleteItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PENDING_FS_USER_DELETES_KEY, JSON.stringify(items.slice(-200)));
  } catch {
    // ignore storage quota errors
  }
}

function queuePendingFirestoreUserDelete(item: PendingFirestoreUserDeleteItem): void {
  const cleanId = (item.id || '').trim();
  if (!cleanId) return;
  const current = getPendingFirestoreUserDeletes().filter((x) => x.id !== cleanId);
  current.push({
    id: cleanId,
    phone: item.phone?.trim() || undefined,
    email: item.email?.trim().toLowerCase() || undefined,
    providerId: item.providerId?.trim() || undefined,
    matricule: item.matricule?.trim() || undefined,
    jobMatricule: item.jobMatricule?.trim() || undefined,
  });
  savePendingFirestoreUserDeletes(current);
}

function buildPhoneQueryVariants(rawPhone?: string): string[] {
  const trimmed = (rawPhone || '').trim();
  if (!trimmed) return [];
  const norm = normalizeKinshasaPhone(trimmed);
  const variants = new Set<string>([trimmed, trimmed.replace(/\s+/g, '')]);
  if (norm.length >= 8) {
    variants.add(norm);
    variants.add(`+${norm}`);
    if (norm.startsWith('243') && norm.length >= 12) {
      const local9 = norm.slice(3);
      variants.add(`0${local9}`);
      variants.add(local9);
      variants.add(`+243 ${local9.slice(0, 3)} ${local9.slice(3, 6)} ${local9.slice(6)}`);
      variants.add(`+243 ${local9.slice(0, 2)} ${local9.slice(2, 5)} ${local9.slice(5, 7)} ${local9.slice(7)}`);
    }
  }
  return Array.from(variants).filter(Boolean);
}

const BOSS_PERSONAL_PHONE_CANONICAL = '243821338794';
const CLEANED_DEMO_BOSS_PHONE_STORAGE_KEY = 'nayopro_cleaned_demo_boss_phone_v1';

export function isBossPersonalPhone(raw: unknown): boolean {
  const norm = normalizeKinshasaPhone(String(raw ?? ''));
  return norm === BOSS_PERSONAL_PHONE_CANONICAL || norm.endsWith('821338794');
}

function stripBossPersonalPhone(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  return isBossPersonalPhone(s) ? '' : s;
}

function isProtectedAdminFirestoreDoc(data: Record<string, unknown> | undefined, docId: string): boolean {
  if (docId === ADMIN_FOUNDER_UID || docId === 'usr-admin-owner') return true;
  if (!data) return false;
  const roleUpper = String(data.role || '').trim().toUpperCase();
  const emailLower = String(data.email || '').trim().toLowerCase();
  return roleUpper === 'ADMIN' || (emailLower.length > 0 && isFounderAdminEmail(emailLower));
}

export async function cleanBossPhoneFromDemoFirestoreDocs(): Promise<number> {
  if (!isFirebaseAdminSignedIn()) return 0;
  try {
    if (typeof window !== 'undefined' && window.localStorage?.getItem(CLEANED_DEMO_BOSS_PHONE_STORAGE_KEY) === 'done') {
      return 0;
    }
  } catch {
    // ignore storage access issues
  }

  const targetCollections = [
    'users',
    COLLECTIONS.utilisateurs,
    COLLECTIONS.experts,
    COLLECTIONS.abonnes,
    COLLECTIONS.entreprises,
    COLLECTIONS.vendeurs,
    COLLECTIONS.fournisseurs,
    COLLECTIONS.produits,
    'publications',
    'communaute_publications',
    'espacePosts',
  ];
  const phoneFields = ['phone', 'telephone', 'whatsapp', 'whatsappLink', 'sellerPhone', 'partnerPhone', 'authorPhone'] as const;

  let updatedDocs = 0;
  try {
    for (const colName of targetCollections) {
      const snap = await getDocs(query(collection(firestoreDb, colName))).catch(() => null);
      if (!snap || snap.empty) continue;
      for (const docSnap of snap.docs) {
        const data = docSnap.data() as Record<string, unknown>;
        if (isProtectedAdminFirestoreDoc(data, docSnap.id)) continue;
        const patch: Record<string, unknown> = {};
        for (const field of phoneFields) {
          if (field in data && isBossPersonalPhone(data[field])) {
            patch[field] = '';
          }
        }
        if (Object.keys(patch).length > 0) {
          patch.updatedAt = new Date().toISOString();
          await updateDoc(doc(firestoreDb, colName, docSnap.id), patch).catch(() => {});
          updatedDocs += 1;
        }
      }
    }
    try {
      if (typeof window !== 'undefined') {
        window.localStorage?.setItem(CLEANED_DEMO_BOSS_PHONE_STORAGE_KEY, 'done');
      }
    } catch {
      // ignore storage write issues
    }
  } catch {
    // fail silently if offline or partial permissions
  }
  return updatedDocs;
}

export async function hashAuthLookupIdClient(
  prefix: 'em' | 'ph' | 'mt',
  normalizedValue: string
): Promise<string | null> {
  if (!normalizedValue) return null;
  if (typeof globalThis === 'undefined' || !globalThis.crypto?.subtle) return null;
  try {
    const encoded = new TextEncoder().encode(`nayopro-lookup:${prefix}:${normalizedValue}`);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 48);
    return `${prefix}_${hex}`;
  } catch {
    return null;
  }
}

export function canonicalMatriculeForLookupClient(code?: string | null): { upper: string; canon: string } {
  const upper = String(code || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212\uFE63\uFF0D]/g, '-')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (!upper) return { upper: '', canon: '' };
  const match = /^(?:NAYO-)?([A-Z]{2,5})-0*(\d+)$/.exec(upper);
  const canon = match ? `NAYO-${match[1]}-${Number(match[2])}` : upper;
  return { upper, canon };
}

async function performFirestoreUserCleanup(item: PendingFirestoreUserDeleteItem): Promise<number> {
  const exactId = (item.id || '').trim();
  if (!exactId) return 0;
  const safeId = !exactId.includes('/') ? exactId : toValidId(exactId, 'user');
  if (safeId === ADMIN_FOUNDER_UID || safeId === 'usr-admin-owner') {
    throw new Error('Impossible de supprimer le compte Administrateur NAYOpro.');
  }
  const cleanEmail = (item.email || '').trim().toLowerCase();
  if (cleanEmail && isFounderAdminEmail(cleanEmail)) {
    throw new Error('Impossible de supprimer le compte Administrateur NAYOpro.');
  }

  const deletedUserIds = new Set<string>([safeId]);
  if (exactId && !exactId.includes('/')) deletedUserIds.add(exactId);
  const lookupEmails = new Set<string>();
  const lookupPhones = new Set<string>();
  const lookupMatricules = new Set<string>();

  if (cleanEmail && cleanEmail.includes('@')) lookupEmails.add(cleanEmail);
  if (item.phone) lookupPhones.add(item.phone);
  if (item.matricule) lookupMatricules.add(item.matricule);
  if (item.jobMatricule) lookupMatricules.add(item.jobMatricule);

  const collectLookupSeedsFromDoc = (data: Record<string, unknown> | undefined, docId: string) => {
    if (docId) deletedUserIds.add(docId);
    if (!data) return;
    const rawId = typeof data.id === 'string' ? data.id.trim() : '';
    const rawUserId = typeof data.userId === 'string' ? data.userId.trim() : '';
    if (rawId) deletedUserIds.add(rawId);
    if (rawUserId) deletedUserIds.add(rawUserId);
    const docEmail = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
    if (docEmail && docEmail.includes('@')) lookupEmails.add(docEmail);
    for (const pField of ['phone', 'telephone', 'whatsapp'] as const) {
      const val = typeof data[pField] === 'string' ? data[pField].trim() : '';
      if (val) lookupPhones.add(val);
    }
    for (const mField of ['matricule', 'jobMatricule'] as const) {
      const val = typeof data[mField] === 'string' ? data[mField].trim() : '';
      if (val) lookupMatricules.add(val);
    }
  };

  let deletedCount = 0;
  const deleteIfNotAdmin = async (colName: string, docId: string): Promise<boolean> => {
    if (!docId || docId.includes('/')) return false;
    const refDoc = doc(firestoreDb, colName, docId);
    try {
      const snap = await getDoc(refDoc).catch(() => null);
      if (snap?.exists()) {
        const data = snap.data() as Record<string, unknown>;
        if (isProtectedAdminFirestoreDoc(data, docId)) {
          return false;
        }
        collectLookupSeedsFromDoc(data, docId);
      }
      await deleteDoc(refDoc);
      markUserIdLocallyDeleted(docId);
      deletedCount += 1;
      return true;
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'not-found') return false;
      throw err;
    }
  };

  // 1. Delete primary user docs in BOTH `users` and `utilisateurs`
  await deleteIfNotAdmin('users', safeId);
  await deleteIfNotAdmin(COLLECTIONS.utilisateurs, safeId);

  // 2. Delete any duplicate non-admin docs in `users` & `utilisateurs` matching same phone or email
  const phoneVariants = buildPhoneQueryVariants(item.phone);
  const queryFieldsByCol: Array<{ col: string; fields: Array<{ field: string; values: string[] }> }> = [
    {
      col: 'users',
      fields: [
        { field: 'telephone', values: phoneVariants },
        { field: 'phone', values: phoneVariants },
        ...(cleanEmail ? [{ field: 'email', values: [cleanEmail] }] : []),
      ],
    },
    {
      col: COLLECTIONS.utilisateurs,
      fields: [
        { field: 'phone', values: phoneVariants },
        { field: 'telephone', values: phoneVariants },
        ...(cleanEmail ? [{ field: 'email', values: [cleanEmail] }] : []),
      ],
    },
  ];

  const deletedDocPaths = new Set<string>([`users/${safeId}`, `${COLLECTIONS.utilisateurs}/${safeId}`]);
  for (const target of queryFieldsByCol) {
    for (const f of target.fields) {
      for (const val of f.values) {
        if (!val) continue;
        try {
          const snap = await getDocs(query(collection(firestoreDb, target.col), where(f.field, '==', val)));
          for (const d of snap.docs) {
            const pathKey = `${target.col}/${d.id}`;
            if (deletedDocPaths.has(pathKey)) continue;
            const dData = d.data() as Record<string, unknown>;
            if (isProtectedAdminFirestoreDoc(dData, d.id)) continue;
            collectLookupSeedsFromDoc(dData, d.id);
            await deleteDoc(d.ref);
            deletedDocPaths.add(pathKey);
            markUserIdLocallyDeleted(d.id);
            deletedCount += 1;
          }
        } catch {
          // ignore index/query hiccup on individual variant
        }
      }
    }
  }

  // 3. Delete linked provider / vendor / supplier / company / CV records
  const candidateLinkedIds = Array.from(
    new Set(
      [
        item.providerId?.trim(),
        safeId,
        `vend_${safeId}`,
        `fourn_${safeId}`,
        `ent_${safeId}`,
      ].filter((v): v is string => Boolean(v && !v.includes('/')))
    )
  );
  const linkedCols = [
    COLLECTIONS.experts,
    COLLECTIONS.abonnes,
    COLLECTIONS.entreprises,
    COLLECTIONS.vendeurs,
    COLLECTIONS.fournisseurs,
    COLLECTIONS.cvs,
    COLLECTIONS.candidats,
  ];
  for (const colName of linkedCols) {
    for (const lid of candidateLinkedIds) {
      const lRef = doc(firestoreDb, colName, lid);
      const lSnap = await getDoc(lRef).catch(() => null);
      if (lSnap?.exists()) {
        collectLookupSeedsFromDoc(lSnap.data() as Record<string, unknown>, lSnap.id);
      }
      await deleteDoc(lRef).catch(() => {});
      markUserIdLocallyDeleted(lid);
    }
    try {
      const byUserSnap = await getDocs(query(collection(firestoreDb, colName), where('userId', '==', safeId)));
      for (const d of byUserSnap.docs) {
        collectLookupSeedsFromDoc(d.data() as Record<string, unknown>, d.id);
        await deleteDoc(d.ref).catch(() => {});
        markUserIdLocallyDeleted(d.id);
        deletedCount += 1;
      }
    } catch {
      // ignore if userId field not indexed/present
    }
  }

  // 4. Delete all `auth_lookup` index entries belonging to the deleted userId(s)
  const candidateLookupIds = new Set<string>();
  for (const em of lookupEmails) {
    const id = await hashAuthLookupIdClient('em', em.trim().toLowerCase());
    if (id) candidateLookupIds.add(id);
  }
  for (const ph of lookupPhones) {
    const norm = normalizeKinshasaPhone(ph.replace(/\s+/g, ''));
    if (norm.length >= 8) {
      const id = await hashAuthLookupIdClient('ph', norm);
      if (id) candidateLookupIds.add(id);
    }
  }
  for (const mat of lookupMatricules) {
    const { upper, canon } = canonicalMatriculeForLookupClient(mat);
    if (canon) {
      const id = await hashAuthLookupIdClient('mt', canon);
      if (id) candidateLookupIds.add(id);
      if (canon.startsWith('NAYO-ENT-')) {
        const aliasId = await hashAuthLookupIdClient('mt', canon.replace('NAYO-ENT-', 'NAYO-EN-'));
        if (aliasId) candidateLookupIds.add(aliasId);
      } else if (canon.startsWith('NAYO-EN-')) {
        const aliasId = await hashAuthLookupIdClient('mt', canon.replace('NAYO-EN-', 'NAYO-ENT-'));
        if (aliasId) candidateLookupIds.add(aliasId);
      }
    }
    if (upper && upper !== canon) {
      const id = await hashAuthLookupIdClient('mt', upper);
      if (id) candidateLookupIds.add(id);
    }
  }

  for (const lookupId of candidateLookupIds) {
    try {
      const lookupRef = doc(firestoreDb, 'auth_lookup', lookupId);
      const lookupSnap = await getDoc(lookupRef).catch(() => null);
      if (!lookupSnap?.exists()) continue;
      const ownerUid = String(lookupSnap.data()?.userId || '').trim();
      if (!ownerUid || deletedUserIds.has(ownerUid)) {
        await deleteDoc(lookupRef);
        deletedCount += 1;
      }
    } catch {
      // ignore individual auth_lookup deletion hiccup
    }
  }

  await markCatalogSynced({ providersSynced: true, subscribersSynced: true, companiesSynced: true }).catch(() => {});
  return deletedCount;
}

export async function flushPendingFirestoreUserDeletes(): Promise<void> {
  if (!isFirebaseAdminSignedIn()) return;
  const pending = getPendingFirestoreUserDeletes();
  if (pending.length === 0) return;
  const remaining: PendingFirestoreUserDeleteItem[] = [];
  for (const item of pending) {
    try {
      await performFirestoreUserCleanup(item);
    } catch {
      remaining.push(item);
    }
  }
  savePendingFirestoreUserDeletes(remaining);
}

export async function deleteUserCompletelyOnline(
  item: PendingFirestoreUserDeleteItem
): Promise<{ firestoreDeleted: boolean; deletedDocsCount: number; queued: boolean }> {
  await waitForFirebaseAuthReady();
  const exactId = (item.id || '').trim();
  const safeId = exactId && !exactId.includes('/') ? exactId : toValidId(exactId, 'user');
  if (safeId === ADMIN_FOUNDER_UID || safeId === 'usr-admin-owner' || (item.email && isFounderAdminEmail(item.email))) {
    throw new Error('Impossible de supprimer le compte Administrateur NAYOpro.');
  }

  markUserIdLocallyDeleted(exactId);
  if (safeId !== exactId) markUserIdLocallyDeleted(safeId);
  if (item.providerId) markUserIdLocallyDeleted(item.providerId);

  if (!isFirebaseAdminSignedIn()) {
    try {
      await ensureAdminFirebaseSession({ interactive: false, forceTokenRefresh: true });
    } catch {
      // handled cleanly below
    }
  }

  if (!isFirebaseAdminSignedIn()) {
    if (getAuthToken()) {
      queuePendingFirestoreUserDelete({ ...item, id: safeId });
      return { firestoreDeleted: false, deletedDocsCount: 0, queued: true };
    }
    throw new Error('Session Administrateur requise pour supprimer ce compte dans Firebase.');
  }

  const deletedDocsCount = await performFirestoreUserCleanup({ ...item, id: safeId });
  savePendingFirestoreUserDeletes(
    getPendingFirestoreUserDeletes().filter((x) => x.id !== exactId && x.id !== safeId)
  );
  return { firestoreDeleted: true, deletedDocsCount, queued: false };
}

function normalizeStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.map((item) => String(item ?? '').trim()).filter(Boolean);
}

function safeFiniteNumber(val: unknown, fallback = 0): number {
  const num = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(num) ? num : fallback;
}

function providerFromDoc(raw: Record<string, unknown>, id: string): ExpertProfile {
  const safeRatingRaw = safeFiniteNumber(raw.rating, 5);
  const safeRating = safeRatingRaw >= 0 && safeRatingRaw <= 5 ? safeRatingRaw : 5;
  const rawPriceNum = raw.priceCdf === null || raw.priceCdf === undefined || raw.priceCdf === '' ? null : Number(raw.priceCdf);
  const safePriceCdf = rawPriceNum !== null && Number.isFinite(rawPriceNum) && rawPriceNum >= 0 ? rawPriceNum : null;
  const safeGpsLat = typeof raw.gpsLat === 'number' && Number.isFinite(raw.gpsLat) ? raw.gpsLat : null;
  const safeGpsLng = typeof raw.gpsLng === 'number' && Number.isFinite(raw.gpsLng) ? raw.gpsLng : null;
  const safeCommune = String(raw.commune || '').trim() || 'Gombe';
  const workPhotos = normalizeStringArray(raw.workPhotos);
  const commercialOffers = normalizeStringArray(raw.commercialOffers);
  const activities = normalizeStringArray(raw.activities);
  const servicesList = normalizeStringArray(raw.servicesList);
  const productsSummary = normalizeStringArray(raw.productsSummary);

  return {
    id,
    userId: String(raw.userId || ''),
    accountType: (raw.accountType as ExpertProfile['accountType']) || 'PRESTATAIRE',
    accountCategory: (raw.accountCategory as ExpertProfile['accountCategory']) || 'EXPERT',
    companyCategory: (raw.companyCategory as ExpertProfile['companyCategory']) || undefined,
    pricingMode: (raw.pricingMode as ExpertProfile['pricingMode']) || undefined,
    websiteUrl: raw.websiteUrl ? String(raw.websiteUrl) : undefined,
    matricule: raw.matricule ? String(raw.matricule) : undefined,
    name: String(raw.name || '').trim() || 'Expert NAYOPRO',
    profession: String(raw.profession || '').trim() || 'Prestataire',
    departmentId: String(raw.departmentId || '').trim() || 'dept-01',
    province: raw.province ? String(raw.province) : 'Kinshasa',
    commune: safeCommune,
    quartier: raw.quartier ? String(raw.quartier) : undefined,
    currentProvince: raw.currentProvince ? String(raw.currentProvince) : 'Kinshasa',
    currentCommune: raw.currentCommune ? String(raw.currentCommune) : undefined,
    gpsLat: safeGpsLat,
    gpsLng: safeGpsLng,
    zones: normalizeStringArray(raw.zones),
    canTravel: typeof raw.canTravel === 'boolean' ? raw.canTravel : undefined,
    dispoNow: typeof raw.dispoNow === 'boolean' ? raw.dispoNow : undefined,
    dispoMetier: raw.dispoMetier ? String(raw.dispoMetier) : undefined,
    dispoUntil: raw.dispoUntil ? String(raw.dispoUntil) : null,
    deliveryToday: typeof raw.deliveryToday === 'boolean' ? raw.deliveryToday : undefined,
    stockCommune: raw.stockCommune ? String(raw.stockCommune) : undefined,
    stockQuantityLabel: raw.stockQuantityLabel ? String(raw.stockQuantityLabel) : undefined,
    phone: stripBossPersonalPhone(raw.phone) || stripBossPersonalPhone(raw.whatsapp),
    whatsapp: stripBossPersonalPhone(raw.whatsapp) || stripBossPersonalPhone(raw.phone),
    email: '',
    priceCdf: safePriceCdf,
    priceLabel: String(raw.priceLabel || '').trim() || 'Sur devis',
    description: String(raw.description || ''),
    avis: raw.avis ? String(raw.avis) : undefined,
    verified: Boolean(raw.verified),
    idVerified: Boolean(raw.idVerified),
    whatsappVerified: Boolean(raw.whatsappVerified),
    verificationTier: (raw.verificationTier as ExpertProfile['verificationTier']) || 'NIVEAU_1',
    ...(workPhotos.length > 0 ? { workPhotos } : {}),
    availability: (raw.availability as ExpertProfile['availability']) || 'Disponible',
    rating: safeRating,
    reviewCount: Math.max(0, safeFiniteNumber(raw.reviewCount, 0)),
    viewsCount: Math.max(0, safeFiniteNumber(raw.viewsCount, 0)),
    requestsCount: Math.max(0, safeFiniteNumber(raw.requestsCount, 0)),
    declaredRevenueCdf: Math.max(0, safeFiniteNumber(raw.declaredRevenueCdf, 0)),
    avatarKey: String(raw.avatarKey || '').trim() || 'batiment',
    avatarDataUrl: raw.avatarDataUrl
      ? String(raw.avatarDataUrl)
      : raw.photoUrl
        ? String(raw.photoUrl)
        : raw.companyLogoDataUrl
          ? String(raw.companyLogoDataUrl)
          : undefined,
    photoUrl: raw.photoUrl ? String(raw.photoUrl) : (raw.avatarDataUrl ? String(raw.avatarDataUrl) : undefined),
    companyLogoDataUrl: raw.companyLogoDataUrl ? String(raw.companyLogoDataUrl) : undefined,
    realizations: Array.isArray(raw.realizations) ? raw.realizations : [],
    ...(commercialOffers.length > 0 ? { commercialOffers } : {}),
    ...(activities.length > 0 ? { activities } : {}),
    ...(servicesList.length > 0 ? { servicesList } : {}),
    ...(productsSummary.length > 0 ? { productsSummary } : {}),
    hasContact: Boolean(stripBossPersonalPhone(raw.phone) || stripBossPersonalPhone(raw.whatsapp)),
    subscriptionStatus: (raw.subscriptionStatus as ExpertProfile['subscriptionStatus']) || 'ACTIF',
    subscriptionStartAt: raw.subscriptionStartAt ? String(raw.subscriptionStartAt) : null,
    subscriptionEndAt: raw.subscriptionEndAt ? String(raw.subscriptionEndAt) : null,
    createdAt: timestampToIso(raw.createdAt),
  };
}

export async function publishExpertDirectOnline(input: {
  nom: string;
  domaine: string;
  photoUrl?: string;
  prix?: number | null;
  priceLabel?: string;
  avis?: string;
  whatsapp: string;
  ville?: string;
  departmentId?: string;
  description?: string;
}): Promise<ExpertProfile> {
  const safeId = toValidId(`exp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, 'exp');
  const safePhoto = await shrinkImageDataUrlIfNeeded(input.photoUrl, 400_000);
  const cleanWhatsapp = (input.whatsapp || '').replace(/\s+/g, '').slice(0, 60);
  const numericPrice = typeof input.prix === 'number' && Number.isFinite(input.prix) && input.prix >= 0 ? input.prix : null;
  const computedPriceLabel =
    (input.priceLabel || '').trim() ||
    (numericPrice !== null && numericPrice > 0 ? `${numericPrice.toLocaleString('fr-FR')} CDF` : 'Sur devis');
  const cleanVille = (input.ville || 'Kinshasa').trim().slice(0, 80) || 'Kinshasa';
  const cleanDomaine = (input.domaine || 'Expert').trim().slice(0, 160);
  const cleanAvis = (input.avis || '5/5 · Recommandé sur NAYOPRO').trim().slice(0, 400);
  const payload: Record<string, unknown> = {
    id: safeId,
    accountType: 'PRESTATAIRE',
    accountCategory: 'EXPERT',
    name: input.nom.trim().slice(0, 160),
    profession: cleanDomaine,
    departmentId: (input.departmentId || 'dept-01').slice(0, 80),
    province: cleanVille,
    commune: cleanVille,
    phone: cleanWhatsapp,
    whatsapp: cleanWhatsapp,
    priceCdf: numericPrice ?? undefined,
    priceLabel: computedPriceLabel.slice(0, 100),
    description: (input.description || cleanAvis).trim().slice(0, 1000),
    avis: cleanAvis,
    verified: false,
    whatsappVerified: Boolean(cleanWhatsapp),
    verificationTier: 'NIVEAU_1',
    availability: 'Disponible',
    rating: 5,
    reviewCount: 1,
    avatarKey: 'batiment',
    avatarDataUrl: safePhoto,
    photoUrl: safePhoto,
    hasContact: Boolean(cleanWhatsapp),
    subscriptionStatus: 'ACTIF',
  };
  await createPublicDocWithServerTimestamps(COLLECTIONS.experts, safeId, payload);
  return providerFromDoc(payload, safeId);
}

export function subscribeExpertsPaginated(
  limitCount = 20,
  onUpdate: (providers: ExpertProfile[]) => void,
  onError?: (err: Error) => void
): () => void {
  const safeLimit = Math.max(20, Math.min(500, limitCount || 20));
  return subscribeFirestoreCollectionShared(
    COLLECTIONS.experts,
    { orderByField: 'createdAt', orderDirection: 'desc', limitCount: safeLimit },
    (payload) => {
      onUpdate(
        payload.docs
          .map((d) => providerFromDoc(d, d.id))
          .filter((p) => p.subscriptionStatus === 'ACTIF')
      );
    },
    (err) => {
      console.warn('Firestore experts listener notice:', err);
      if (onError) onError(err);
    }
  );
}

export function subscribeAllExpertsOnline(
  onUpdate: (providers: ExpertProfile[]) => void,
  limitCount = 500
): () => void {
  const safeLimit = Math.max(20, Math.min(500, limitCount || 500));
  return subscribeFirestoreCollectionShared(
    COLLECTIONS.experts,
    { orderByField: 'createdAt', orderDirection: 'desc', limitCount: safeLimit },
    (payload) => {
      onUpdate(payload.docs.map((d) => providerFromDoc(d, d.id)));
    },
    (err) => {
      console.warn('Firestore admin experts listener notice:', err);
    }
  );
}

export async function fetchOnlineProviders(adminMode = false): Promise<ExpertProfile[]> {
  const path = COLLECTIONS.experts;
  try {
    const q = adminMode
      ? query(collection(firestoreDb, path))
      : query(collection(firestoreDb, path), where('subscriptionStatus', '==', 'ACTIF'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => providerFromDoc(d.data() as Record<string, unknown>, d.id));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/permission/i.test(msg) || /insufficient/i.test(msg)) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
    console.warn(`Firestore list ${path} notice:`, err);
    return [];
  }
}

export async function fetchOnlineSubscribers(adminMode = false): Promise<PublicSubscriberItem[]> {
  const path = COLLECTIONS.abonnes;
  try {
    const q = adminMode
      ? query(collection(firestoreDb, path))
      : query(collection(firestoreDb, path), where('subscriptionStatus', '==', 'ACTIF'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        providerId: String(raw.providerId || d.id),
        providerName: String(raw.providerName || ''),
        matricule: raw.matricule ? String(raw.matricule) : undefined,
        accountType: (raw.accountType as PublicSubscriberItem['accountType']) || 'PRESTATAIRE',
        accountCategory: (raw.accountCategory as PublicSubscriberItem['accountCategory']) || 'EXPERT',
        profession: raw.profession ? String(raw.profession) : undefined,
        province: raw.province ? String(raw.province) : undefined,
        commune: raw.commune ? String(raw.commune) : undefined,
        subscriptionStatus: (raw.subscriptionStatus as SubscriptionStatus) || 'ACTIF',
        subscriptionStartAt: raw.subscriptionStartAt ? String(raw.subscriptionStartAt) : undefined,
        subscriptionEndAt: raw.subscriptionEndAt ? String(raw.subscriptionEndAt) : undefined,
        createdAt: timestampToIso(raw.createdAt),
      };
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/permission/i.test(msg) || /insufficient/i.test(msg)) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
    console.warn(`Firestore list ${path} notice:`, err);
    return [];
  }
}

// =========================================================================
// 4. PRODUITS DU MARCHÉ (produits_marche)
// =========================================================================

export function isMaterialPubliclyVisible(m: Pick<MaterialItem, 'inStock' | 'statut' | 'status' | 'visible'>): boolean {
  if (m.inStock !== true) return false;
  if (m.visible !== true) return false;
  const st = String(m.statut || '').trim().toLowerCase();
  const status = String(m.status || '').trim().toLowerCase();
  return st === 'approuve' || st === 'approuvee' || status === 'approuve' || status === 'approuvee';
}

export async function publishMaterialOnline(
  material: MaterialItem,
  options: { requireGoogleAuth?: boolean; isPublicSellerPost?: boolean } = {}
): Promise<void> {
  if (options.requireGoogleAuth !== false && !options.isPublicSellerPost) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) return;
  }
  const safeId = toValidId(material.id, 'mat');
  const safePhoto = await shrinkImageDataUrlIfNeeded(material.photoDataUrl || material.photoUrl, 440_000);
  const cleanPhone = (material.whatsapp || material.sellerPhone || '').replace(/\s+/g, '').slice(0, 60);
  const rawAdminStatus = String(material.statut || material.status || 'approuve').trim().toLowerCase();
  const isApprovedAdmin = rawAdminStatus === 'approuve' || rawAdminStatus === 'approuvee';
  const resolvedVisible = options.isPublicSellerPost
    ? false
    : typeof material.visible === 'boolean'
      ? material.visible
      : Boolean(material.inStock) && isApprovedAdmin;
  const resolvedStatus = options.isPublicSellerPost ? 'en_attente' : rawAdminStatus;
  const payload: Record<string, unknown> = {
    id: safeId,
    sellerId: (material.sellerId || 'admin-market').slice(0, 128),
    name: material.name.slice(0, 160),
    category: (material.category || 'Matériaux').slice(0, 100),
    unit: (material.unit || 'Unité').slice(0, 60),
    priceCdf: typeof material.priceCdf === 'number' && material.priceCdf >= 0 ? material.priceCdf : 0,
    supplier: (material.supplier || 'NAYOPRO Marché').slice(0, 160),
    sellerPhone: cleanPhone || undefined,
    whatsapp: cleanPhone || undefined,
    photoUrl: safePhoto,
    province: material.province ? material.province.slice(0, 80) : 'Kinshasa',
    commune: (material.commune || 'Gombe').slice(0, 80),
    stockCommune: material.stockCommune ? material.stockCommune.slice(0, 80) : undefined,
    deliveryToday: typeof material.deliveryToday === 'boolean' ? material.deliveryToday : undefined,
    stockQuantityLabel: material.stockQuantityLabel ? material.stockQuantityLabel.slice(0, 100) : undefined,
    isRental: typeof material.isRental === 'boolean' ? material.isRental : undefined,
    pricePerHourCdf: typeof material.pricePerHourCdf === 'number' ? material.pricePerHourCdf : undefined,
    pricePerDayCdf: typeof material.pricePerDayCdf === 'number' ? material.pricePerDayCdf : undefined,
    cautionCdf: typeof material.cautionCdf === 'number' ? material.cautionCdf : undefined,
    photoDataUrl: safePhoto,
    visualKey: (material.visualKey || 'ciment').slice(0, 60),
    description: (material.description || '').slice(0, 800),
    inStock: Boolean(material.inStock),
    statut: resolvedStatus,
    status: resolvedStatus,
    approved: options.isPublicSellerPost ? false : typeof material.approved === 'boolean' ? material.approved : isApprovedAdmin,
    visible: resolvedVisible,
    featuredHome: options.isPublicSellerPost ? false : (typeof material.featuredHome === 'boolean' ? material.featuredHome : undefined),
    marketCategory: material.marketCategory || 'Matériaux',
  };

  if (options.isPublicSellerPost) {
    await createPublicDocWithServerTimestamps(COLLECTIONS.produits, safeId, payload);
  } else {
    await upsertDocWithServerTimestamps(COLLECTIONS.produits, safeId, payload);
    await markCatalogSynced({ materialsSynced: true });
  }
}

export async function publishProductDirectOnline(input: {
  nom: string;
  prixCdf: number;
  description: string;
  vendeur: string;
  whatsapp: string;
  photoUrl?: string;
  videoUrl?: string;
  category?: string;
  unit?: string;
  ville?: string;
}): Promise<MaterialItem> {
  const safeId = toValidId(`prod_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, 'prod');
  const safePhoto = await shrinkImageDataUrlIfNeeded(input.photoUrl, 440_000);
  const safeVideo = isUsableMediaUrl(input.videoUrl) || '';
  const cleanWhatsapp = (input.whatsapp || '').replace(/\s+/g, '').slice(0, 60);
  const cleanPrice = typeof input.prixCdf === 'number' && Number.isFinite(input.prixCdf) && input.prixCdf >= 0 ? Math.round(input.prixCdf) : 0;
  const cleanVille = (input.ville || 'Kinshasa').trim().slice(0, 80) || 'Kinshasa';
  const payload: Record<string, unknown> = {
    id: safeId,
    sellerId: `seller_${cleanWhatsapp.replace(/\D/g, '').slice(-8) || 'public'}`,
    name: input.nom.trim().slice(0, 160),
    category: (input.category || 'Boutique').slice(0, 100),
    unit: (input.unit || 'Pièce').slice(0, 60),
    priceCdf: cleanPrice,
    supplier: input.vendeur.trim().slice(0, 160),
    sellerPhone: cleanWhatsapp,
    whatsapp: cleanWhatsapp,
    photoUrl: safePhoto,
    photoDataUrl: safePhoto,
    ...(safeVideo ? { videoUrl: safeVideo, videoDataUrl: safeVideo } : {}),
    province: cleanVille,
    commune: cleanVille,
    visualKey: 'ciment',
    description: (input.description || '').trim().slice(0, 800),
    inStock: true,
    statut: 'en_attente',
    status: 'en_attente',
    approved: false,
    visible: false,
    featuredHome: false,
    marketCategory: 'Boutique',
  };
  await createPublicDocWithServerTimestamps(COLLECTIONS.produits, safeId, payload);
  return materialFromDoc(payload, safeId);
}

export function subscribeProduitsMarchePaginated(
  limitCount = 20,
  onUpdate: (materials: MaterialItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  const safeLimit = Math.max(20, Math.min(500, limitCount || 20));
  const mapByStatut = new Map<string, MaterialItem>();
  const mapByStatus = new Map<string, MaterialItem>();
  const emitMerged = () => {
    const merged = new Map<string, MaterialItem>();
    for (const [k, v] of mapByStatut.entries()) merged.set(k, v);
    for (const [k, v] of mapByStatus.entries()) {
      if (!merged.has(k)) merged.set(k, v);
    }
    const list = Array.from(merged.values())
      .filter(isMaterialPubliclyVisible)
      .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''))
      .slice(0, safeLimit);
    onUpdate(list);
  };

  const unsubStatut = subscribeFirestoreCollectionShared(
    COLLECTIONS.produits,
    {
      limitCount: safeLimit,
      whereClauses: [
        { field: 'inStock', op: '==', value: true },
        { field: 'visible', op: '==', value: true },
        { field: 'statut', op: '==', value: 'approuve' },
      ],
    },
    (payload) => {
      mapByStatut.clear();
      for (const d of payload.docs) {
        const item = materialFromDoc(d, d.id);
        mapByStatut.set(item.id, item);
      }
      emitMerged();
    },
    (err) => {
      console.warn('Firestore produits_marche listener notice:', err);
      if (onError) onError(err);
    }
  );

  const unsubStatus = subscribeFirestoreCollectionShared(
    COLLECTIONS.produits,
    {
      limitCount: safeLimit,
      whereClauses: [
        { field: 'inStock', op: '==', value: true },
        { field: 'visible', op: '==', value: true },
        { field: 'status', op: '==', value: 'approuve' },
      ],
    },
    (payload) => {
      mapByStatus.clear();
      for (const d of payload.docs) {
        const item = materialFromDoc(d, d.id);
        mapByStatus.set(item.id, item);
      }
      emitMerged();
    },
    () => {
      // ignore secondary query error safely
    }
  );

  return () => {
    unsubStatut();
    unsubStatus();
  };
}

export function subscribeAllProduitsMarcheOnline(
  onUpdate: (materials: MaterialItem[]) => void,
  limitCount = 500
): () => void {
  const safeLimit = Math.max(20, Math.min(500, limitCount || 500));
  if (!isFirebaseAdminSignedIn()) {
    return subscribeProduitsMarchePaginated(safeLimit, onUpdate);
  }
  return subscribeFirestoreCollectionShared(
    COLLECTIONS.produits,
    { orderByField: 'createdAt', orderDirection: 'desc', limitCount: safeLimit },
    (payload) => {
      onUpdate(payload.docs.map((d) => materialFromDoc(d, d.id)));
    },
    (err) => {
      console.warn('Firestore admin produits_marche listener notice:', err);
    }
  );
}

export async function deleteMaterialOnline(materialId: string): Promise<void> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return;
  const exactId = (materialId || '').trim();
  const safeId = exactId && !exactId.includes('/') ? exactId : toValidId(materialId, 'mat');
  try {
    await deleteDoc(doc(firestoreDb, COLLECTIONS.produits, safeId));
    await markCatalogSynced({ materialsSynced: true }).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${COLLECTIONS.produits}/${safeId}`);
  }
}

function materialFromDoc(raw: Record<string, unknown>, id: string): MaterialItem {
  const resolvedPhoto = raw.photoDataUrl ? String(raw.photoDataUrl) : (raw.photoUrl ? String(raw.photoUrl) : undefined);
  const cleanWa = stripBossPersonalPhone(raw.whatsapp);
  const cleanSellerPhone = stripBossPersonalPhone(raw.sellerPhone) || cleanWa;
  return {
    id,
    sellerId: String(raw.sellerId || ''),
    name: String(raw.name || ''),
    category: String(raw.category || 'Matériaux'),
    unit: String(raw.unit || 'Unité'),
    priceCdf: typeof raw.priceCdf === 'number' ? raw.priceCdf : 0,
    supplier: String(raw.supplier || ''),
    sellerPhone: cleanSellerPhone,
    whatsapp: cleanWa || cleanSellerPhone,
    province: raw.province ? String(raw.province) : 'Kinshasa',
    commune: String(raw.commune || 'Gombe'),
    stockCommune: raw.stockCommune ? String(raw.stockCommune) : undefined,
    deliveryToday: typeof raw.deliveryToday === 'boolean' ? raw.deliveryToday : undefined,
    stockQuantityLabel: raw.stockQuantityLabel ? String(raw.stockQuantityLabel) : undefined,
    isRental: typeof raw.isRental === 'boolean' ? raw.isRental : undefined,
    pricePerHourCdf: typeof raw.pricePerHourCdf === 'number' ? raw.pricePerHourCdf : undefined,
    pricePerDayCdf: typeof raw.pricePerDayCdf === 'number' ? raw.pricePerDayCdf : undefined,
    cautionCdf: typeof raw.cautionCdf === 'number' ? raw.cautionCdf : undefined,
    photoDataUrl: resolvedPhoto,
    photoUrl: resolvedPhoto,
    visualKey: (raw.visualKey as MaterialItem['visualKey']) || 'ciment',
    description: String(raw.description || ''),
    inStock: Boolean(raw.inStock),
    status: raw.status ? String(raw.status) : undefined,
    statut: raw.statut ? String(raw.statut) : undefined,
    approved: typeof raw.approved === 'boolean' ? raw.approved : undefined,
    visible: typeof raw.visible === 'boolean' ? raw.visible : undefined,
    featuredHome: typeof raw.featuredHome === 'boolean' ? raw.featuredHome : undefined,
    marketCategory: (raw.marketCategory as MaterialItem['marketCategory']) || 'Matériaux',
    createdAt: timestampToIso(raw.createdAt, ''),
  };
}

function cvFromDoc(raw: Record<string, unknown>, id: string): CvItem {
  return {
    id,
    nom: String(raw.nom || ''),
    photoUrl: raw.photoUrl ? String(raw.photoUrl) : undefined,
    metier: String(raw.metier || ''),
    experience: String(raw.experience || ''),
    whatsapp: String(raw.whatsapp || ''),
    ville: String(raw.ville || 'Kinshasa'),
    description: raw.description ? String(raw.description) : undefined,
    createdAt: timestampToIso(raw.createdAt),
  };
}

export async function publishCvOnline(input: {
  nom: string;
  photoUrl?: string;
  metier: string;
  experience: string;
  whatsapp: string;
  ville: string;
  description?: string;
}): Promise<CvItem> {
  const safeId = toValidId(`cv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, 'cv');
  const safePhoto = await shrinkImageDataUrlIfNeeded(input.photoUrl, 400_000);
  const cleanWhatsapp = (input.whatsapp || '').replace(/\s+/g, '').slice(0, 60);
  const payload: Record<string, unknown> = {
    id: safeId,
    nom: input.nom.trim().slice(0, 160),
    photoUrl: safePhoto,
    metier: input.metier.trim().slice(0, 160),
    experience: (input.experience || 'Expérience confirmée').trim().slice(0, 200),
    whatsapp: cleanWhatsapp,
    ville: (input.ville || 'Kinshasa').trim().slice(0, 100),
    description: input.description ? input.description.trim().slice(0, 600) : undefined,
  };
  await createPublicDocWithServerTimestamps(COLLECTIONS.cvs, safeId, payload);
  return cvFromDoc(payload, safeId);
}

export function subscribeCvsPaginated(
  limitCount = 20,
  onUpdate: (cvs: CvItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  const safeLimit = Math.max(20, Math.min(500, limitCount || 20));
  return subscribeFirestoreCollectionShared(
    COLLECTIONS.cvs,
    { orderByField: 'createdAt', orderDirection: 'desc', limitCount: safeLimit },
    (payload) => {
      onUpdate(payload.docs.map((d) => cvFromDoc(d, d.id)));
    },
    (err) => {
      console.warn('Firestore cvs listener notice:', err);
      if (onError) onError(err);
    }
  );
}

export async function deleteCvOnline(cvId: string): Promise<void> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return;
  const exactId = (cvId || '').trim();
  const safeId = exactId && !exactId.includes('/') ? exactId : toValidId(cvId, 'cv');
  try {
    await deleteDoc(doc(firestoreDb, COLLECTIONS.cvs, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${COLLECTIONS.cvs}/${safeId}`);
  }
}

export async function fetchOnlineMaterials(adminMode = false): Promise<MaterialItem[]> {
  const path = COLLECTIONS.produits;
  const canReadAll = adminMode && isFirebaseAdminSignedIn();
  try {
    if (canReadAll) {
      const snap = await getDocs(query(collection(firestoreDb, path)));
      return snap.docs.map((d) => materialFromDoc(d.data() as Record<string, unknown>, d.id));
    }
    const qByStatut = query(
      collection(firestoreDb, path),
      where('inStock', '==', true),
      where('visible', '==', true),
      where('statut', '==', 'approuve')
    );
    const qByStatus = query(
      collection(firestoreDb, path),
      where('inStock', '==', true),
      where('visible', '==', true),
      where('status', '==', 'approuve')
    );
    const [statutSnap, statusSnap] = await Promise.all([
      getDocs(qByStatut),
      getDocs(qByStatus).catch(() => null),
    ]);
    const merged = new Map<string, MaterialItem>();
    for (const d of statutSnap.docs) {
      const item = materialFromDoc(d.data() as Record<string, unknown>, d.id);
      merged.set(item.id, item);
    }
    if (statusSnap) {
      for (const d of statusSnap.docs) {
        if (!merged.has(d.id)) {
          merged.set(d.id, materialFromDoc(d.data() as Record<string, unknown>, d.id));
        }
      }
    }
    return Array.from(merged.values()).filter(isMaterialPubliclyVisible);
  } catch (err) {
    console.warn(`Firestore list ${path} notice:`, err);
    return [];
  }
}

// =========================================================================
// 5. INSCRIPTIONS UTILISATEURS, VENDEURS, FOURNISSEURS, CANDIDATS, ENTREPRISES, DEMANDES, SOS
// =========================================================================

export async function saveUtilisateurOnline(user: {
  id: string;
  matricule?: string;
  name: string;
  phone?: string;
  email?: string;
  countryCode?: string;
  role: 'CLIENT' | 'PRESTATAIRE' | 'ENTREPRISE';
  accountCategory?: 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE';
  profession?: string;
  whatsappVerified?: boolean;
  province?: string;
  commune: string;
  quartier?: string;
  avenue?: string;
  parcelNumber?: string;
  avatarDataUrl?: string;
  companyLogoDataUrl?: string;
  photoUrl?: string;
  status?: 'EN ATTENTE' | 'ACTIF' | 'BLOQUÉ';
}): Promise<void> {
  const safeId = toValidId(user.id, 'usr');
  const cleanPhone = user.phone?.trim() ? user.phone.trim().slice(0, 40) : undefined;
  const cleanEmail = user.email?.trim() ? user.email.trim().toLowerCase().slice(0, 160) : undefined;
  const safeAvatar = await shrinkImageDataUrlIfNeeded(
    user.avatarDataUrl || user.photoUrl || (user.role === 'ENTREPRISE' ? user.companyLogoDataUrl : undefined),
    320_000
  );
  const safeLogo = await shrinkImageDataUrlIfNeeded(user.companyLogoDataUrl, 320_000);
  await createPublicDocWithServerTimestamps(COLLECTIONS.utilisateurs, safeId, {
    id: safeId,
    matricule: user.matricule ? user.matricule.slice(0, 60) : undefined,
    name: user.name.slice(0, 160),
    phone: cleanPhone,
    email: cleanEmail,
    countryCode: user.countryCode ? user.countryCode.slice(0, 12) : undefined,
    role: user.role,
    accountCategory: user.accountCategory,
    profession: user.profession ? user.profession.slice(0, 160) : undefined,
    whatsappVerified: typeof user.whatsappVerified === 'boolean' ? user.whatsappVerified : undefined,
    province: (user.province || 'Kinshasa').slice(0, 80),
    commune: (user.commune || 'Gombe').slice(0, 80),
    quartier: user.quartier ? user.quartier.slice(0, 100) : undefined,
    avenue: user.avenue ? user.avenue.slice(0, 120) : undefined,
    parcelNumber: user.parcelNumber ? user.parcelNumber.slice(0, 40) : undefined,
    avatarDataUrl: safeAvatar,
    companyLogoDataUrl: safeLogo,
    status: user.status === 'ACTIF' || user.status === 'BLOQUÉ' ? user.status : 'EN ATTENTE',
  });
}

export async function syncUserAvatarInFirestoreOnline(
  userId: string,
  media: { avatarDataUrl?: string; companyLogoDataUrl?: string }
): Promise<void> {
  const cleanId = (userId || '').trim();
  if (!cleanId) return;
  const safeAvatar = await shrinkImageDataUrlIfNeeded(media.avatarDataUrl, 320_000);
  const safeLogo = await shrinkImageDataUrlIfNeeded(media.companyLogoDataUrl, 320_000);
  if (!safeAvatar && !safeLogo) return;
  const patch: Record<string, unknown> = {
    ...(safeAvatar ? { avatarDataUrl: safeAvatar } : {}),
    ...(safeLogo ? { companyLogoDataUrl: safeLogo } : {}),
    updatedAt: serverTimestamp(),
  };
  await Promise.all([
    setDoc(doc(firestoreDb, 'users', cleanId), patch, { merge: true }).catch(() => {}),
    setDoc(doc(firestoreDb, COLLECTIONS.utilisateurs, toValidId(cleanId, 'usr')), patch, { merge: true }).catch(() => {}),
  ]);
}

export async function syncUserPhoneEverywhereOnline(params: {
  userId?: string;
  providerId?: string;
  accountCategory?: string;
  phone: string;
}): Promise<{ synced: boolean; error?: string }> {
  const cleanPhone = String(params.phone || '').trim().slice(0, 40);
  const userId = String(params.userId || '').trim();
  const providerId = String(params.providerId || '').trim();
  if (!userId && !providerId) return { synced: false };
  const patch: Record<string, unknown> = {
    phone: cleanPhone,
    whatsapp: cleanPhone,
    updatedAt: serverTimestamp(),
  };
  const ops: Promise<unknown>[] = [];
  if (userId) {
    ops.push(setDoc(doc(firestoreDb, 'users', userId), patch, { merge: true }));
    ops.push(setDoc(doc(firestoreDb, COLLECTIONS.utilisateurs, toValidId(userId, 'usr')), patch, { merge: true }));
  }
  if (providerId) {
    const cat = String(params.accountCategory || '').toUpperCase();
    const colName =
      cat === 'ENTREPRISE'
        ? COLLECTIONS.entreprises
        : cat === 'VENDEUR'
          ? COLLECTIONS.vendeurs
          : cat === 'FOURNISSEUR'
            ? COLLECTIONS.fournisseurs
            : COLLECTIONS.experts;
    ops.push(setDoc(doc(firestoreDb, colName, toValidId(providerId, 'prv')), patch, { merge: true }));
  }
  const results = await Promise.allSettled(ops);
  const anyOk = results.some((r) => r.status === 'fulfilled');
  const firstErr = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
  if (!anyOk && firstErr) {
    return {
      synced: false,
      error: firstErr.reason instanceof Error ? firstErr.reason.message : String(firstErr.reason),
    };
  }
  return { synced: anyOk };
}

export async function saveVendeurOnline(input: {
  id: string;
  userId?: string;
  matricule?: string;
  name: string;
  phone?: string;
  shopName?: string;
  specialty?: string;
  commune: string;
  quartier?: string;
  deliveryToday?: boolean;
  avatarDataUrl?: string;
}): Promise<void> {
  const safeId = toValidId(input.id, 'vend');
  const safeAvatar = await shrinkImageDataUrlIfNeeded(input.avatarDataUrl, 320_000);
  await createPublicDocWithServerTimestamps(COLLECTIONS.vendeurs, safeId, {
    id: safeId,
    userId: input.userId ? input.userId.slice(0, 128) : undefined,
    matricule: input.matricule ? input.matricule.slice(0, 60) : undefined,
    name: input.name.slice(0, 160),
    phone: input.phone ? input.phone.slice(0, 40) : undefined,
    shopName: input.shopName ? input.shopName.slice(0, 160) : undefined,
    specialty: input.specialty ? input.specialty.slice(0, 160) : undefined,
    commune: (input.commune || 'Gombe').slice(0, 80),
    quartier: input.quartier ? input.quartier.slice(0, 100) : undefined,
    deliveryToday: Boolean(input.deliveryToday),
    avatarDataUrl: safeAvatar,
    subscriptionStatus: 'EN ATTENTE',
  });
}

export async function saveFournisseurOnline(input: {
  id: string;
  userId?: string;
  matricule?: string;
  name: string;
  phone?: string;
  companyName?: string;
  supplyDomain?: string;
  commune: string;
  stockQuantityLabel?: string;
  deliveryToday?: boolean;
  avatarDataUrl?: string;
  companyLogoDataUrl?: string;
}): Promise<void> {
  const safeId = toValidId(input.id, 'fourn');
  const safeAvatar = await shrinkImageDataUrlIfNeeded(input.avatarDataUrl, 320_000);
  const safeLogo = await shrinkImageDataUrlIfNeeded(input.companyLogoDataUrl, 320_000);
  await createPublicDocWithServerTimestamps(COLLECTIONS.fournisseurs, safeId, {
    id: safeId,
    userId: input.userId ? input.userId.slice(0, 128) : undefined,
    matricule: input.matricule ? input.matricule.slice(0, 60) : undefined,
    name: input.name.slice(0, 160),
    phone: input.phone ? input.phone.slice(0, 40) : undefined,
    companyName: input.companyName ? input.companyName.slice(0, 160) : undefined,
    supplyDomain: input.supplyDomain ? input.supplyDomain.slice(0, 160) : undefined,
    commune: (input.commune || 'Gombe').slice(0, 80),
    stockQuantityLabel: input.stockQuantityLabel ? input.stockQuantityLabel.slice(0, 120) : undefined,
    deliveryToday: Boolean(input.deliveryToday),
    avatarDataUrl: safeAvatar,
    companyLogoDataUrl: safeLogo,
    subscriptionStatus: 'EN ATTENTE',
  });
}

export async function saveCandidatEmploiOnline(candidate: {
  id: string;
  jobOfferId?: string;
  jobTitle?: string;
  fullName: string;
  phone: string;
  email: string;
  commune: string;
  desiredTrade?: string;
  experience?: string;
  motivation?: string;
  cvFileName?: string;
  cvDataUrl?: string;
  passportPhotoDataUrl?: string;
}): Promise<void> {
  const safeId = toValidId(candidate.id, 'cand');
  const safePassport = await shrinkImageDataUrlIfNeeded(candidate.passportPhotoDataUrl, 380_000);
  const safeCv =
    candidate.cvDataUrl && candidate.cvDataUrl.length <= 520_000
      ? candidate.cvDataUrl
      : undefined;

  await createPublicDocWithServerTimestamps(COLLECTIONS.candidats, safeId, {
    id: safeId,
    jobOfferId: candidate.jobOfferId ? candidate.jobOfferId.slice(0, 128) : 'candidature-spontanee',
    jobTitle: candidate.jobTitle ? candidate.jobTitle.slice(0, 160) : undefined,
    fullName: candidate.fullName.slice(0, 160),
    phone: candidate.phone.slice(0, 40),
    email: candidate.email.slice(0, 160),
    commune: (candidate.commune || 'Gombe').slice(0, 80),
    desiredTrade: candidate.desiredTrade ? candidate.desiredTrade.slice(0, 140) : undefined,
    experience: candidate.experience ? candidate.experience.slice(0, 160) : undefined,
    motivation: candidate.motivation ? candidate.motivation.slice(0, 1200) : undefined,
    cvFileName: candidate.cvFileName ? candidate.cvFileName.slice(0, 160) : undefined,
    cvDataUrl: safeCv,
    passportPhotoDataUrl: safePassport,
    status: 'NOUVEAU',
  });
}

export async function saveEntrepriseOnline(company: {
  id: string;
  userId?: string;
  matricule?: string;
  name: string;
  domain: string;
  companyCategory: 'VENTE' | 'SERVICE' | 'RECRUTEMENT';
  commune: string;
  description?: string;
  offersSummary?: string;
  pricingMode?: 'FIXED' | 'NEGOTIABLE' | 'NO_PRICE';
  priceLabel?: string;
  websiteUrl?: string;
  logoDataUrl?: string;
}): Promise<void> {
  const safeId = toValidId(company.id, 'ent');
  const safeLogo = await shrinkImageDataUrlIfNeeded(company.logoDataUrl, 400_000);
  await createPublicDocWithServerTimestamps(COLLECTIONS.entreprises, safeId, {
    id: safeId,
    userId: company.userId ? company.userId.slice(0, 128) : undefined,
    matricule: company.matricule ? company.matricule.slice(0, 60) : undefined,
    name: company.name.slice(0, 160),
    domain: company.domain.slice(0, 160),
    companyCategory: company.companyCategory,
    commune: (company.commune || 'Gombe').slice(0, 80),
    description: company.description ? company.description.slice(0, 1000) : undefined,
    offersSummary: company.offersSummary ? company.offersSummary.slice(0, 500) : undefined,
    pricingMode: company.pricingMode || 'NEGOTIABLE',
    priceLabel: company.priceLabel ? company.priceLabel.slice(0, 100) : undefined,
    websiteUrl: company.websiteUrl ? company.websiteUrl.slice(0, 300) : undefined,
    logoDataUrl: safeLogo,
    verified: false,
    rating: 5,
    reviewCount: 0,
    subscriptionStatus: 'EN ATTENTE',
  });
}

export async function fetchOnlineEntreprises(adminMode = false): Promise<ExpertProfile[]> {
  const path = COLLECTIONS.entreprises;
  try {
    const q = adminMode
      ? query(collection(firestoreDb, path))
      : query(collection(firestoreDb, path), where('subscriptionStatus', '==', 'ACTIF'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      const safeRating = safeFiniteNumber(raw.rating, 5);
      const safeCommune = String(raw.commune || '').trim() || 'Gombe';
      return {
        id: d.id,
        userId: String(raw.userId || ''),
        accountType: 'ENTREPRISE',
        accountCategory: 'ENTREPRISE',
        companyCategory: (raw.companyCategory as ExpertProfile['companyCategory']) || 'SERVICE',
        pricingMode: (raw.pricingMode as ExpertProfile['pricingMode']) || 'NEGOTIABLE',
        websiteUrl: raw.websiteUrl ? String(raw.websiteUrl) : undefined,
        matricule: raw.matricule ? String(raw.matricule) : undefined,
        name: String(raw.name || '').trim() || 'Entreprise NAYOPRO',
        profession: String(raw.domain || '').trim() || 'Entreprise',
        departmentId: String(raw.departmentId || '').trim() || 'dept-01',
        province: String(raw.province || '').trim() || 'Kinshasa',
        commune: safeCommune,
        zones: Array.isArray(raw.zones) ? normalizeStringArray(raw.zones) : [safeCommune],
        phone: stripBossPersonalPhone(raw.phone) || stripBossPersonalPhone(raw.whatsapp),
        whatsapp: stripBossPersonalPhone(raw.whatsapp) || stripBossPersonalPhone(raw.phone),
        email: '',
        priceCdf: null,
        priceLabel: String(raw.priceLabel || '').trim() || 'Prix à discuter',
        description: String(raw.description || ''),
        verified: Boolean(raw.verified),
        availability: 'Disponible',
        rating: safeRating >= 0 && safeRating <= 5 ? safeRating : 5,
        reviewCount: Math.max(0, safeFiniteNumber(raw.reviewCount, 0)),
        viewsCount: 0,
        requestsCount: 0,
        declaredRevenueCdf: 0,
        avatarKey: 'entreprise',
        avatarDataUrl: raw.logoDataUrl ? String(raw.logoDataUrl) : undefined,
        realizations: [],
        commercialOffers: raw.offersSummary ? [String(raw.offersSummary)] : [],
        hasContact: true,
        subscriptionStatus: (raw.subscriptionStatus as SubscriptionStatus) || 'ACTIF',
        subscriptionStartAt: null,
        subscriptionEndAt: null,
        createdAt: timestampToIso(raw.createdAt),
      };
    });
  } catch (err) {
    console.warn(`Firestore list ${path} notice:`, err);
    return [];
  }
}

export async function saveDemandeOnline(demande: {
  id: string;
  requestType: 'DEVIS' | 'COURSE' | 'SERVICE' | 'MATERIAUX';
  clientName: string;
  clientPhone?: string;
  providerId?: string;
  providerName?: string;
  serviceLabel?: string;
  commune: string;
  destinationText?: string;
  estimatedPriceCdf?: number;
  etaMinutes?: number;
  gpsLat?: number;
  gpsLng?: number;
  details?: string;
}): Promise<void> {
  const safeId = toValidId(demande.id, 'dem');
  await createPublicDocWithServerTimestamps(COLLECTIONS.demandes, safeId, {
    id: safeId,
    requestType: demande.requestType,
    clientName: demande.clientName.slice(0, 140),
    clientPhone: demande.clientPhone ? demande.clientPhone.slice(0, 40) : undefined,
    providerId: demande.providerId ? demande.providerId.slice(0, 128) : undefined,
    providerName: demande.providerName ? demande.providerName.slice(0, 160) : undefined,
    serviceLabel: demande.serviceLabel ? demande.serviceLabel.slice(0, 180) : undefined,
    commune: (demande.commune || 'Gombe').slice(0, 80),
    destinationText: demande.destinationText ? demande.destinationText.slice(0, 240) : undefined,
    estimatedPriceCdf: typeof demande.estimatedPriceCdf === 'number' ? demande.estimatedPriceCdf : undefined,
    etaMinutes: typeof demande.etaMinutes === 'number' ? demande.etaMinutes : undefined,
    gpsLat: typeof demande.gpsLat === 'number' ? demande.gpsLat : undefined,
    gpsLng: typeof demande.gpsLng === 'number' ? demande.gpsLng : undefined,
    details: demande.details ? demande.details.slice(0, 1200) : undefined,
    status: 'EN_ATTENTE',
  });
}

export async function fetchAdminDemandesOnline(): Promise<FirestoreDemandeRecord[]> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return [];
  const path = COLLECTIONS.demandes;
  try {
    const q = query(collection(firestoreDb, path));
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const rt = String(d.requestType || 'SERVICE');
        const requestType: FirestoreDemandeRecord['requestType'] =
          rt === 'DEVIS' || rt === 'COURSE' || rt === 'MATERIAUX' ? rt : 'SERVICE';
        const st = String(d.status || 'EN_ATTENTE');
        const status: FirestoreDemandeRecord['status'] =
          st === 'ACCEPTEE' || st === 'TERMINEE' || st === 'ANNULEE' ? st : 'EN_ATTENTE';
        return {
          id: docSnap.id,
          requestType,
          clientName: String(d.clientName || 'Client NAYOPRO'),
          clientPhone: d.clientPhone ? String(d.clientPhone) : undefined,
          providerId: d.providerId ? String(d.providerId) : undefined,
          providerName: d.providerName ? String(d.providerName) : undefined,
          serviceLabel: d.serviceLabel ? String(d.serviceLabel) : undefined,
          commune: String(d.commune || 'Gombe'),
          destinationText: d.destinationText ? String(d.destinationText) : undefined,
          estimatedPriceCdf: typeof d.estimatedPriceCdf === 'number' ? d.estimatedPriceCdf : undefined,
          etaMinutes: typeof d.etaMinutes === 'number' ? d.etaMinutes : undefined,
          details: d.details ? String(d.details) : undefined,
          status,
          createdAt: timestampToIso(d.createdAt),
        };
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/permission/i.test(msg) || /insufficient/i.test(msg)) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
    console.warn(`Firestore list ${path} notice:`, err);
    return [];
  }
}

export async function updateDemandeStatusOnline(
  demandeId: string,
  status: FirestoreDemandeRecord['status']
): Promise<void> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return;
  const safeId = toValidId(demandeId, 'dem');
  const docRef = doc(firestoreDb, COLLECTIONS.demandes, safeId);
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, {
        status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COLLECTIONS.demandes}/${safeId}`);
  }
}

export async function saveAlerteSosOnline(alerte: {
  id: string;
  reporterId?: string;
  reporterName: string;
  reporterPhone?: string;
  reporterMatricule?: string;
  accountType?: 'CLIENT' | 'PRESTATAIRE' | 'ENTREPRISE' | 'VISITEUR';
  commune: string;
  quartier?: string;
  avenue?: string;
  gpsLat?: number | null;
  gpsLng?: number | null;
  mapsUrl?: string;
  orderId?: string;
  note?: string;
}): Promise<void> {
  const safeId = toValidId(alerte.id, 'sos');
  await createPublicDocWithServerTimestamps(COLLECTIONS.alertesSos, safeId, {
    id: safeId,
    reporterId: alerte.reporterId ? alerte.reporterId.slice(0, 128) : undefined,
    reporterName: (alerte.reporterName || 'Utilisateur Kinshasa').slice(0, 160),
    reporterPhone: alerte.reporterPhone ? alerte.reporterPhone.slice(0, 40) : undefined,
    reporterMatricule: alerte.reporterMatricule ? alerte.reporterMatricule.slice(0, 60) : undefined,
    accountType: alerte.accountType || 'VISITEUR',
    commune: (alerte.commune || 'Gombe').slice(0, 80),
    quartier: alerte.quartier ? alerte.quartier.slice(0, 100) : undefined,
    avenue: alerte.avenue ? alerte.avenue.slice(0, 140) : undefined,
    gpsLat: typeof alerte.gpsLat === 'number' ? alerte.gpsLat : undefined,
    gpsLng: typeof alerte.gpsLng === 'number' ? alerte.gpsLng : undefined,
    mapsUrl: alerte.mapsUrl ? alerte.mapsUrl.slice(0, 300) : undefined,
    orderId: alerte.orderId ? alerte.orderId.slice(0, 128) : undefined,
    note: alerte.note ? alerte.note.slice(0, 600) : undefined,
    status: 'NOUVEAU',
  });
}

export async function updateAlerteSosStatusOnline(
  alerteId: string,
  status: 'NOUVEAU' | 'PRIS EN CHARGE' | 'RÉSOLU'
): Promise<void> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return;
  const safeId = toValidId(alerteId, 'sos');
  const docRef = doc(firestoreDb, COLLECTIONS.alertesSos, safeId);
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, {
        status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COLLECTIONS.alertesSos}/${safeId}`);
  }
}

export async function fetchAdminSosAlertsOnline(): Promise<Array<{
  id: string;
  reporterName: string;
  reporterPhone: string;
  reporterMatricule: string;
  commune: string;
  mapsUrl: string;
  note: string;
  status: 'NOUVEAU' | 'PRIS EN CHARGE' | 'RÉSOLU';
  createdAt: string;
}>> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return [];
  const path = COLLECTIONS.alertesSos;
  try {
    const snap = await getDocs(collection(firestoreDb, path));
    return snap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          reporterName: String(raw.reporterName || 'Utilisateur'),
          reporterPhone: String(raw.reporterPhone || ''),
          reporterMatricule: String(raw.reporterMatricule || ''),
          commune: String(raw.commune || 'Kinshasa'),
          mapsUrl: String(raw.mapsUrl || ''),
          note: String(raw.note || ''),
          status: (raw.status as 'NOUVEAU' | 'PRIS EN CHARGE' | 'RÉSOLU') || 'NOUVEAU',
          createdAt: timestampToIso(raw.createdAt),
        };
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/permission/i.test(msg) || /insufficient/i.test(msg)) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
    console.warn(`Firestore list ${path} notice:`, err);
    return [];
  }
}

export async function fetchAdminCandidatsOnline(): Promise<JobApplication[]> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return [];
  const path = COLLECTIONS.candidats;
  try {
    const snap = await getDocs(collection(firestoreDb, path));
    return snap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        jobId: String(raw.jobOfferId || 'candidature-spontanee'),
        jobTitle: String(raw.jobTitle || raw.desiredTrade || 'Candidature Emploi'),
        companyId: 'nayopro',
        companyName: 'NAYOPRO Kinshasa',
        fullName: String(raw.fullName || ''),
        whatsapp: String(raw.phone || ''),
        email: String(raw.email || ''),
        province: 'Kinshasa',
        commune: String(raw.commune || 'Gombe'),
        skills: String(raw.desiredTrade || ''),
        presentation: String(raw.motivation || ''),
        cvFileName: raw.cvFileName ? String(raw.cvFileName) : undefined,
        cvDataUrl: raw.cvDataUrl ? String(raw.cvDataUrl) : undefined,
        passportPhotoDataUrl: raw.passportPhotoDataUrl ? String(raw.passportPhotoDataUrl) : undefined,
        desiredTrade: raw.desiredTrade ? String(raw.desiredTrade) : undefined,
        experience: raw.experience ? String(raw.experience) : undefined,
        status: raw.status === 'RETENU' ? 'Acceptée' : raw.status === 'REFUSE' ? 'Refusée' : 'Envoyée',
        createdAt: timestampToIso(raw.createdAt),
      };
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/permission/i.test(msg) || /insufficient/i.test(msg)) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
    console.warn(`Firestore list ${path} notice:`, err);
    return [];
  }
}

export async function deleteFirestoreDocAdmin(collectionName: string, docId: string): Promise<void> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return;
  const safeId = toValidId(docId, collectionName);
  try {
    await deleteDoc(doc(firestoreDb, collectionName, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${collectionName}/${safeId}`);
  }
}

// =========================================================================
// 6. CHARGEMENT PUBLIC, VÉRIFICATION CLIENT & SYNCHRONISATION TOTALE
// =========================================================================

export async function fetchOnlinePublicCatalogFromServer(): Promise<OnlineCatalogSnapshot> {
  const [meta, billboardAds, partners, providers, materials, subscribers] = await Promise.all([
    fetchSystemCatalogMeta(),
    fetchOnlineBillboardAds(false),
    fetchOnlinePartners(false),
    fetchOnlineProviders(false),
    fetchOnlineMaterials(false),
    fetchOnlineSubscribers(false),
  ]);
  return {
    meta,
    billboardAds,
    partners,
    providers,
    materials,
    subscribers,
    fetchedAt: new Date().toISOString(),
  };
}

export async function verifyClientModeFromServer(): Promise<ClientVerificationSnapshot> {
  const [ads, partners, products, providers, companies] = await Promise.all([
    fetchOnlineBillboardAds(false),
    fetchOnlinePartners(false),
    fetchOnlineMaterials(false),
    fetchOnlineProviders(false),
    fetchOnlineEntreprises(false),
  ]);
  return {
    ads,
    partners,
    products: products.filter((m) => m.featuredHome !== false),
    featuredExperts: providers.filter((p) => (p.rating || 5) >= 3).slice(0, 12),
    companies,
    checkedAtHeure: formatHeureCongo(),
  };
}

export function subscribeOnlinePublicCatalog(callbacks: {
  onAds?: (ads: BillboardAd[]) => void;
  onPartners?: (partners: PartnerItem[]) => void;
  onProviders?: (providers: ExpertProfile[]) => void;
  onMaterials?: (materials: MaterialItem[]) => void;
  adsLimit?: number;
  providersLimit?: number;
  materialsLimit?: number;
}): () => void {
  const unsubs: Array<() => void> = [];
  if (callbacks.onAds) {
    unsubs.push(subscribeOnlineBillboardAds(callbacks.onAds, undefined, callbacks.adsLimit ?? 20));
  }
  if (callbacks.onPartners) {
    unsubs.push(subscribePartnersCollectionOnline(callbacks.onPartners));
  }
  if (callbacks.onProviders) {
    unsubs.push(subscribeExpertsPaginated(callbacks.providersLimit ?? 20, callbacks.onProviders));
  }
  if (callbacks.onMaterials) {
    unsubs.push(subscribeProduitsMarchePaginated(callbacks.materialsLimit ?? 20, callbacks.onMaterials));
  }
  return () => {
    unsubs.forEach((fn) => fn());
  };
}

export async function syncFullCatalogToFirestore(payload: {
  billboardAds: BillboardAd[];
  partners: PartnerItem[];
  providers: ExpertProfile[];
  materials: MaterialItem[];
  users?: UserAccount[];
  quotes?: QuoteRequest[];
  sosAlerts?: SosAlert[];
  jobApplications?: JobApplication[];
}): Promise<{
  adsCount: number;
  partnersCount: number;
  providersCount: number;
  materialsCount: number;
}> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) {
    return {
      adsCount: payload.billboardAds.length,
      partnersCount: payload.partners.length,
      providersCount: payload.providers.length,
      materialsCount: payload.materials.length,
    };
  }

  for (const ad of payload.billboardAds) {
    await publishBillboardAdOnline(ad, { requireGoogleAuth: false });
  }
  for (const partner of payload.partners) {
    await publishPartnerOnline(partner, { requireGoogleAuth: false });
  }
  for (const prov of payload.providers) {
    await publishProviderAndSubscriberOnline(prov, { requireGoogleAuth: false });
  }
  for (const mat of payload.materials) {
    await publishMaterialOnline(mat, { requireGoogleAuth: false });
  }

  // Synchroniser uniquement les vrais membres (jamais les 27 profils seed/fictifs) vers utilisateurs/
  // Les cartes publiques experts/, vendeurs/, entreprises/, produits_marche/ restent intactes ci-dessus.
  const realUsersForUtilisateurs = (payload.users || [])
    .filter((u) => u && u.role !== 'ADMIN' && !isSeedDemoUserForFirestore(u))
    .slice(0, 60);
  for (const u of realUsersForUtilisateurs) {
    const safeId = toValidId(u.id, 'usr');
    await upsertDocWithServerTimestamps(COLLECTIONS.utilisateurs, safeId, {
      id: safeId,
      matricule: u.matricule ? u.matricule.slice(0, 60) : undefined,
      name: (u.name || 'Membre').slice(0, 160),
      phone: (u.phone || '+243000000000').slice(0, 40),
      email: u.email ? u.email.slice(0, 160) : undefined,
      role: u.role,
      province: (u.province || 'Kinshasa').slice(0, 80),
      commune: (u.commune || 'Gombe').slice(0, 80),
      quartier: u.quartier ? u.quartier.slice(0, 100) : undefined,
      avenue: u.avenue ? u.avenue.slice(0, 120) : undefined,
      parcelNumber: u.parcelNumber ? u.parcelNumber.slice(0, 40) : undefined,
      status: u.suspended ? 'BLOQUÉ' : 'ACTIF',
    }).catch(() => {});
  }

  for (const q of (payload.quotes || []).slice(0, 40)) {
    const safeId = toValidId(q.id, 'dem');
    await upsertDocWithServerTimestamps(COLLECTIONS.demandes, safeId, {
      id: safeId,
      requestType: q.destinationText ? 'COURSE' : 'DEVIS',
      clientName: (q.clientName || 'Client').slice(0, 140),
      clientPhone: q.clientPhone ? q.clientPhone.slice(0, 40) : undefined,
      providerId: q.providerId ? q.providerId.slice(0, 128) : undefined,
      providerName: q.providerName ? q.providerName.slice(0, 160) : undefined,
      serviceLabel: (q.service || 'Service').slice(0, 180),
      commune: (q.commune || 'Gombe').slice(0, 80),
      destinationText: q.destinationText ? q.destinationText.slice(0, 240) : undefined,
      estimatedPriceCdf: q.estimatedPriceCdf,
      etaMinutes: q.etaMinutes,
      gpsLat: q.gpsLat,
      gpsLng: q.gpsLng,
      details: (q.details || '').slice(0, 1200),
      status: q.status === 'Terminée' ? 'TERMINEE' : q.status === 'Acceptée' ? 'ACCEPTEE' : q.status === 'Refusée' ? 'ANNULEE' : 'EN_ATTENTE',
    }).catch(() => {});
  }

  for (const s of (payload.sosAlerts || []).slice(0, 40)) {
    const safeId = toValidId(s.id, 'sos');
    await upsertDocWithServerTimestamps(COLLECTIONS.alertesSos, safeId, {
      id: safeId,
      reporterId: s.userId ? s.userId.slice(0, 128) : undefined,
      reporterName: (s.userName || 'Utilisateur').slice(0, 160),
      reporterPhone: s.userPhone ? s.userPhone.slice(0, 40) : undefined,
      reporterMatricule: s.userMatricule ? s.userMatricule.slice(0, 60) : undefined,
      accountType: 'CLIENT',
      commune: (s.commune || 'Gombe').slice(0, 80),
      quartier: s.quartier ? s.quartier.slice(0, 100) : undefined,
      avenue: s.avenue ? s.avenue.slice(0, 140) : undefined,
      gpsLat: typeof s.gpsLat === 'number' ? s.gpsLat : undefined,
      gpsLng: typeof s.gpsLng === 'number' ? s.gpsLng : undefined,
      mapsUrl: s.mapsLink ? s.mapsLink.slice(0, 300) : undefined,
      note: (s.reason || '').slice(0, 600),
      status: s.status === 'RÉSOLU' ? 'RÉSOLU' : s.status === 'EN COURS' ? 'PRIS EN CHARGE' : 'NOUVEAU',
    }).catch(() => {});
  }

  await markCatalogSynced({
    adsSynced: true,
    partnersSynced: true,
    providersSynced: true,
    materialsSynced: true,
    subscribersSynced: true,
    companiesSynced: true,
  });

  return {
    adsCount: payload.billboardAds.length,
    partnersCount: payload.partners.length,
    providersCount: payload.providers.length,
    materialsCount: payload.materials.length,
  };
}

// =========================================================================
// 6. PARAMETRES GLOBAUX FIRESTORE (TAUX DE CHANGE, REGLAGES SITE, SERVICES)
// =========================================================================

export async function saveExchangeRatesOnline(
  rates: ExchangeRates,
  options: { requireGoogleAuth?: boolean } = {}
): Promise<void> {
  if (options.requireGoogleAuth !== false) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) return;
  }
  const usd = Number(rates.usdToCdf);
  const eur = Number(rates.eurToCdf);
  if (!Number.isFinite(usd) || usd <= 0 || !Number.isFinite(eur) || eur <= 0) {
    throw new Error('Taux de change invalides.');
  }
  const updatedAtIso = rates.updatedAt || new Date().toISOString();
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'taux');
  try {
    await setDoc(refDoc, {
      id: 'taux',
      usdToCdf: Math.round(usd),
      eurToCdf: Math.round(eur),
      updatedAtIso,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.parametres}/taux`);
  }
}

export async function fetchExchangeRatesOnline(): Promise<ExchangeRates | null> {
  try {
    const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'taux');
    const snap = await getDoc(refDoc);
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    const usdToCdf = Number(d.usdToCdf);
    const eurToCdf = Number(d.eurToCdf);
    if (!Number.isFinite(usdToCdf) || usdToCdf <= 0 || !Number.isFinite(eurToCdf) || eurToCdf <= 0) {
      return null;
    }
    return {
      usdToCdf,
      eurToCdf,
      updatedAt: typeof d.updatedAtIso === 'string' ? d.updatedAtIso : timestampToIso(d.updatedAt),
    };
  } catch {
    return null;
  }
}

export function subscribeExchangeRatesOnline(
  onRates: (rates: ExchangeRates) => void
): () => void {
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'taux');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() as Record<string, unknown>;
      const usdToCdf = Number(d.usdToCdf);
      const eurToCdf = Number(d.eurToCdf);
      if (Number.isFinite(usdToCdf) && usdToCdf > 0 && Number.isFinite(eurToCdf) && eurToCdf > 0) {
        onRates({
          usdToCdf,
          eurToCdf,
          updatedAt: typeof d.updatedAtIso === 'string' ? d.updatedAtIso : timestampToIso(d.updatedAt),
        });
      }
    },
    (err) => {
      console.warn('Firestore taux listener notice:', err);
    }
  );
}

const ALLOWED_SITE_LANGS = ['fr', 'ln', 'en', 'sw', 'pt', 'es'] as const;
type ValidSiteLang = (typeof ALLOWED_SITE_LANGS)[number];

function normalizeSiteLanguage(val: unknown): ValidSiteLang {
  return ALLOWED_SITE_LANGS.includes(val as ValidSiteLang) ? (val as ValidSiteLang) : 'fr';
}

function normalizeEnabledLanguages(val: unknown, fallbackDefault: ValidSiteLang): ValidSiteLang[] {
  const arr = Array.isArray(val)
    ? Array.from(new Set(val.filter((x): x is ValidSiteLang => ALLOWED_SITE_LANGS.includes(x as ValidSiteLang))))
    : ([...ALLOWED_SITE_LANGS] as ValidSiteLang[]);
  if (arr.length === 0) return [...ALLOWED_SITE_LANGS];
  if (!arr.includes(fallbackDefault)) {
    return [fallbackDefault, ...arr].slice(0, 6);
  }
  return arr;
}

// Collection officielle "settings", document "app" (maxPriceFilter, tauxUSD, tauxEUR, priorityPhotoUrl, priorityTitle, priorityLink, defaultLanguage, enabledLanguages)
export async function saveAppSettingsDocOnline(
  config: Partial<AppSettingsConfig>,
  options: { requireGoogleAuth?: boolean } = {}
): Promise<AppSettingsConfig> {
  if (options.requireGoogleAuth !== false) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) {
      const existingFallback = await fetchAppSettingsDocOnline().catch(() => null);
      return {
        maxPriceFilter: Math.round(Number(config.maxPriceFilter ?? existingFallback?.maxPriceFilter ?? 15000)),
        tauxUSD: Math.round(Number(config.tauxUSD ?? existingFallback?.tauxUSD ?? DEFAULT_EXCHANGE_RATES.usdToCdf)),
        tauxEUR: Math.round(Number(config.tauxEUR ?? existingFallback?.tauxEUR ?? DEFAULT_EXCHANGE_RATES.eurToCdf)),
        priceExpertCdf: Math.round(Number(config.priceExpertCdf ?? existingFallback?.priceExpertCdf ?? 10000)),
        priceVendeurCdf: Math.round(Number(config.priceVendeurCdf ?? existingFallback?.priceVendeurCdf ?? 10000)),
        priceFournisseurCdf: Math.round(Number(config.priceFournisseurCdf ?? existingFallback?.priceFournisseurCdf ?? 15000)),
        priceEntrepriseCdf: Math.round(Number(config.priceEntrepriseCdf ?? existingFallback?.priceEntrepriseCdf ?? 25000)),
        mpesaNumber: (config.mpesaNumber ?? existingFallback?.mpesaNumber ?? '+243 821 338 794').trim(),
        mpesaName: (config.mpesaName ?? existingFallback?.mpesaName ?? 'NAYOPRO / Direction').trim(),
        freeUntilJanuary: config.freeUntilJanuary ?? existingFallback?.freeUntilJanuary ?? true,
        priorityPhotoUrl: config.priorityPhotoUrl ?? existingFallback?.priorityPhotoUrl,
        priorityTitle: config.priorityTitle ?? existingFallback?.priorityTitle,
        priorityLink: config.priorityLink ?? existingFallback?.priorityLink,
        defaultLanguage: normalizeSiteLanguage(config.defaultLanguage ?? existingFallback?.defaultLanguage ?? 'fr'),
        enabledLanguages: normalizeEnabledLanguages(
          config.enabledLanguages ?? existingFallback?.enabledLanguages ?? ['fr', 'ln', 'en'],
          normalizeSiteLanguage(config.defaultLanguage ?? existingFallback?.defaultLanguage ?? 'fr')
        ),
        updatedAt: new Date().toISOString(),
      };
    }
  }
  const existing = await fetchAppSettingsDocOnline();

  const maxPriceFilter = Math.round(
    Number(config.maxPriceFilter ?? existing?.maxPriceFilter ?? 15000)
  );
  const tauxUSD = Math.round(Number(config.tauxUSD ?? existing?.tauxUSD ?? DEFAULT_EXCHANGE_RATES.usdToCdf));
  const tauxEUR = Math.round(Number(config.tauxEUR ?? existing?.tauxEUR ?? DEFAULT_EXCHANGE_RATES.eurToCdf));
  const priceExpertCdf = Math.round(Number(config.priceExpertCdf ?? existing?.priceExpertCdf ?? 10000));
  const priceVendeurCdf = Math.round(Number(config.priceVendeurCdf ?? existing?.priceVendeurCdf ?? 10000));
  const priceFournisseurCdf = Math.round(Number(config.priceFournisseurCdf ?? existing?.priceFournisseurCdf ?? 15000));
  const priceEntrepriseCdf = Math.round(Number(config.priceEntrepriseCdf ?? existing?.priceEntrepriseCdf ?? 25000));
  const mpesaNumber = (config.mpesaNumber ?? existing?.mpesaNumber ?? '+243 821 338 794').trim().slice(0, 40);
  const mpesaName = (config.mpesaName ?? existing?.mpesaName ?? 'NAYOPRO / Direction').trim().slice(0, 120);
  const freeUntilJanuary = config.freeUntilJanuary ?? existing?.freeUntilJanuary ?? true;

  if (!Number.isFinite(maxPriceFilter) || maxPriceFilter <= 0) {
    throw new Error('Montant maximum du filtre prix invalide.');
  }
  if (!Number.isFinite(tauxUSD) || tauxUSD <= 0 || !Number.isFinite(tauxEUR) || tauxEUR <= 0) {
    throw new Error('Taux de change USD/EUR invalides.');
  }

  let priorityPhotoUrl =
    config.priorityPhotoUrl !== undefined ? config.priorityPhotoUrl.trim() : (existing?.priorityPhotoUrl || '');
  if (priorityPhotoUrl.startsWith('data:image/')) {
    priorityPhotoUrl = (await shrinkImageDataUrlIfNeeded(priorityPhotoUrl, 450_000)) || '';
  }
  const priorityTitle =
    config.priorityTitle !== undefined ? config.priorityTitle.trim().slice(0, 200) : (existing?.priorityTitle || '');
  const priorityLink =
    config.priorityLink !== undefined ? config.priorityLink.trim().slice(0, 500) : (existing?.priorityLink || '');

  const defaultLanguage = normalizeSiteLanguage(
    config.defaultLanguage ?? existing?.defaultLanguage ?? 'fr'
  );
  const enabledLanguages = normalizeEnabledLanguages(
    config.enabledLanguages ?? existing?.enabledLanguages ?? ['fr', 'ln', 'en'],
    defaultLanguage
  );

  const updatedAtIso = config.updatedAt || new Date().toISOString();
  const refDoc = doc(firestoreDb, COLLECTIONS.settings, 'app');
  try {
    await setDoc(
      refDoc,
      stripUndefined({
        id: 'app',
        maxPriceFilter,
        tauxUSD,
        tauxEUR,
        priceExpertCdf: Math.max(0, priceExpertCdf),
        priceVendeurCdf: Math.max(0, priceVendeurCdf),
        priceFournisseurCdf: Math.max(0, priceFournisseurCdf),
        priceEntrepriseCdf: Math.max(0, priceEntrepriseCdf),
        mpesaNumber,
        mpesaName,
        freeUntilJanuary: Boolean(freeUntilJanuary),
        ...(priorityPhotoUrl ? { priorityPhotoUrl } : { priorityPhotoUrl: '' }),
        ...(priorityTitle ? { priorityTitle } : { priorityTitle: '' }),
        ...(priorityLink ? { priorityLink } : { priorityLink: '' }),
        defaultLanguage,
        enabledLanguages,
        updatedAtIso,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.settings}/app`);
  }
  // Maintien synchronisé de parametres/taux pour compatibilité
  await saveExchangeRatesOnline(
    { usdToCdf: tauxUSD, eurToCdf: tauxEUR, updatedAt: updatedAtIso },
    { requireGoogleAuth: false }
  ).catch(() => {});

  return {
    maxPriceFilter,
    tauxUSD,
    tauxEUR,
    priceExpertCdf: Math.max(0, priceExpertCdf),
    priceVendeurCdf: Math.max(0, priceVendeurCdf),
    priceFournisseurCdf: Math.max(0, priceFournisseurCdf),
    priceEntrepriseCdf: Math.max(0, priceEntrepriseCdf),
    mpesaNumber,
    mpesaName,
    freeUntilJanuary: Boolean(freeUntilJanuary),
    priorityPhotoUrl: priorityPhotoUrl || undefined,
    priorityTitle: priorityTitle || undefined,
    priorityLink: priorityLink || undefined,
    defaultLanguage,
    enabledLanguages,
    updatedAt: updatedAtIso,
  };
}

function appSettingsFromDoc(d: Record<string, unknown>): AppSettingsConfig | null {
  const maxPriceFilter = Number(d.maxPriceFilter);
  const tauxUSD = Number(d.tauxUSD);
  const tauxEUR = Number(d.tauxEUR);
  if (
    !Number.isFinite(maxPriceFilter) || maxPriceFilter <= 0 ||
    !Number.isFinite(tauxUSD) || tauxUSD <= 0 ||
    !Number.isFinite(tauxEUR) || tauxEUR <= 0
  ) {
    return null;
  }
  const defaultLanguage = normalizeSiteLanguage(d.defaultLanguage);
  const enabledLanguages = normalizeEnabledLanguages(d.enabledLanguages, defaultLanguage);
  return {
    maxPriceFilter,
    tauxUSD,
    tauxEUR,
    priceExpertCdf: typeof d.priceExpertCdf === 'number' && Number.isFinite(d.priceExpertCdf) ? d.priceExpertCdf : 10000,
    priceVendeurCdf: typeof d.priceVendeurCdf === 'number' && Number.isFinite(d.priceVendeurCdf) ? d.priceVendeurCdf : 10000,
    priceFournisseurCdf: typeof d.priceFournisseurCdf === 'number' && Number.isFinite(d.priceFournisseurCdf) ? d.priceFournisseurCdf : 15000,
    priceEntrepriseCdf: typeof d.priceEntrepriseCdf === 'number' && Number.isFinite(d.priceEntrepriseCdf) ? d.priceEntrepriseCdf : 25000,
    mpesaNumber: typeof d.mpesaNumber === 'string' && d.mpesaNumber.trim() ? d.mpesaNumber.trim() : '+243 821 338 794',
    mpesaName: typeof d.mpesaName === 'string' && d.mpesaName.trim() ? d.mpesaName.trim() : 'NAYOPRO / Direction',
    freeUntilJanuary: typeof d.freeUntilJanuary === 'boolean' ? d.freeUntilJanuary : true,
    priorityPhotoUrl: typeof d.priorityPhotoUrl === 'string' && d.priorityPhotoUrl.trim() ? d.priorityPhotoUrl.trim() : undefined,
    priorityTitle: typeof d.priorityTitle === 'string' && d.priorityTitle.trim() ? d.priorityTitle.trim() : undefined,
    priorityLink: typeof d.priorityLink === 'string' && d.priorityLink.trim() ? d.priorityLink.trim() : undefined,
    defaultLanguage,
    enabledLanguages,
    updatedAt: typeof d.updatedAtIso === 'string' ? d.updatedAtIso : timestampToIso(d.updatedAt),
  };
}

export async function fetchAppSettingsDocOnline(): Promise<AppSettingsConfig | null> {
  try {
    const refDoc = doc(firestoreDb, COLLECTIONS.settings, 'app');
    const snap = await getDoc(refDoc);
    if (!snap.exists()) return null;
    return appSettingsFromDoc(snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

export function subscribeAppSettingsDocOnline(
  onConfig: (config: AppSettingsConfig) => void
): () => void {
  const refDoc = doc(firestoreDb, COLLECTIONS.settings, 'app');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      const cfg = appSettingsFromDoc(snap.data() as Record<string, unknown>);
      if (cfg) onConfig(cfg);
    },
    (err) => {
      console.warn('Firestore settings/app listener notice:', err);
    }
  );
}

export async function saveSiteSettingsOnline(
  settings: SiteSettings,
  options: { requireGoogleAuth?: boolean } = {}
): Promise<void> {
  if (options.requireGoogleAuth !== false) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) return;
  }
  const safeLogo = await shrinkImageDataUrlIfNeeded(settings.logoDataUrl, 240_000);
  const safeStamp = await shrinkImageDataUrlIfNeeded(settings.invoiceStampDataUrl, 200_000);
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'site_settings');
  try {
    await setDoc(refDoc, stripUndefined({
      id: 'site_settings',
      logoDataUrl: safeLogo,
      siteName: (settings.siteName || 'NAYOPRO').slice(0, 120),
      primaryColor: (settings.primaryColor || '#071A3E').slice(0, 30),
      accentColor: (settings.accentColor || '#00C2A8').slice(0, 30),
      heroTitle: (settings.heroTitle || '').slice(0, 260),
      heroSubtitle: (settings.heroSubtitle || '').slice(0, 320),
      supportWhatsapp: (settings.supportWhatsapp || '+243841150076').slice(0, 40),
      price1WeekCdf: Number(settings.price1WeekCdf) || 10000,
      price1MonthCdf: Number(settings.price1MonthCdf) || 35000,
      price3MonthsCdf: Number(settings.price3MonthsCdf) || 95000,
      commissionPercent: 0,
      inactivityDays: Number(settings.inactivityDays) || 60,
      mapEnabled: Boolean(settings.mapEnabled),
      sosEnabled: Boolean(settings.sosEnabled),
      invoiceCompanyName: settings.invoiceCompanyName ? settings.invoiceCompanyName.slice(0, 160) : undefined,
      invoiceAddress: settings.invoiceAddress ? settings.invoiceAddress.slice(0, 240) : undefined,
      invoiceWhatsapp: settings.invoiceWhatsapp ? settings.invoiceWhatsapp.slice(0, 40) : undefined,
      invoiceStampDataUrl: safeStamp,
      invoiceSignatureLabel: settings.invoiceSignatureLabel ? settings.invoiceSignatureLabel.slice(0, 160) : undefined,
      promoDiscountText: settings.promoDiscountText ? settings.promoDiscountText.slice(0, 160) : undefined,
      promoDuration: settings.promoDuration ? settings.promoDuration.slice(0, 120) : undefined,
      promoStatus: settings.promoStatus === 'EN PAUSE' ? 'EN PAUSE' : 'ACTIF',
      version_site: (settings.version_site || APP_SITE_VERSION).slice(0, 80),
      temps_veille_secondes: DEFAULT_VEILLE_SECONDS,
      updatedAt: serverTimestamp(),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.parametres}/site_settings`);
  }
}

export async function fetchSiteSettingsOnline(): Promise<Partial<SiteSettings> | null> {
  try {
    const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'site_settings');
    const snap = await getDoc(refDoc);
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    return {
      ...(d.logoDataUrl ? { logoDataUrl: String(d.logoDataUrl) } : {}),
      ...(d.siteName ? { siteName: String(d.siteName) } : {}),
      ...(d.primaryColor ? { primaryColor: String(d.primaryColor) } : {}),
      ...(d.accentColor ? { accentColor: String(d.accentColor) } : {}),
      ...(typeof d.heroTitle === 'string' ? { heroTitle: d.heroTitle } : {}),
      ...(typeof d.heroSubtitle === 'string' ? { heroSubtitle: d.heroSubtitle } : {}),
      ...(d.supportWhatsapp ? { supportWhatsapp: String(d.supportWhatsapp) } : {}),
      ...(typeof d.price1WeekCdf === 'number' ? { price1WeekCdf: d.price1WeekCdf } : {}),
      ...(typeof d.price1MonthCdf === 'number' ? { price1MonthCdf: d.price1MonthCdf } : {}),
      ...(typeof d.price3MonthsCdf === 'number' ? { price3MonthsCdf: d.price3MonthsCdf } : {}),
      ...(typeof d.inactivityDays === 'number' ? { inactivityDays: d.inactivityDays } : {}),
      ...(typeof d.mapEnabled === 'boolean' ? { mapEnabled: d.mapEnabled } : {}),
      ...(typeof d.sosEnabled === 'boolean' ? { sosEnabled: d.sosEnabled } : {}),
      ...(d.invoiceCompanyName ? { invoiceCompanyName: String(d.invoiceCompanyName) } : {}),
      ...(d.invoiceAddress ? { invoiceAddress: String(d.invoiceAddress) } : {}),
      ...(d.invoiceWhatsapp ? { invoiceWhatsapp: String(d.invoiceWhatsapp) } : {}),
      ...(d.invoiceStampDataUrl ? { invoiceStampDataUrl: String(d.invoiceStampDataUrl) } : {}),
      ...(d.invoiceSignatureLabel ? { invoiceSignatureLabel: String(d.invoiceSignatureLabel) } : {}),
      ...(d.promoDiscountText ? { promoDiscountText: String(d.promoDiscountText) } : {}),
      ...(d.promoDuration ? { promoDuration: String(d.promoDuration) } : {}),
      ...(d.promoStatus === 'EN PAUSE' || d.promoStatus === 'ACTIF' ? { promoStatus: d.promoStatus } : {}),
      ...(typeof d.version_site === 'string' ? { version_site: d.version_site } : {}),
      ...(typeof d.temps_veille_secondes === 'number'
        ? {
            temps_veille_secondes:
              d.temps_veille_secondes === 90 || d.temps_veille_secondes === 60
                ? DEFAULT_VEILLE_SECONDS
                : d.temps_veille_secondes,
          }
        : {}),
    };
  } catch {
    return null;
  }
}

export function subscribeSiteSettingsOnline(
  onSettings: (settings: Partial<SiteSettings>) => void
): () => void {
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'site_settings');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() as Record<string, unknown>;
      onSettings({
        ...(d.logoDataUrl ? { logoDataUrl: String(d.logoDataUrl) } : {}),
        ...(d.siteName ? { siteName: String(d.siteName) } : {}),
        ...(d.primaryColor ? { primaryColor: String(d.primaryColor) } : {}),
        ...(d.accentColor ? { accentColor: String(d.accentColor) } : {}),
        ...(typeof d.heroTitle === 'string' ? { heroTitle: d.heroTitle } : {}),
        ...(typeof d.heroSubtitle === 'string' ? { heroSubtitle: d.heroSubtitle } : {}),
        ...(d.supportWhatsapp ? { supportWhatsapp: String(d.supportWhatsapp) } : {}),
        ...(typeof d.price1WeekCdf === 'number' ? { price1WeekCdf: d.price1WeekCdf } : {}),
        ...(typeof d.price1MonthCdf === 'number' ? { price1MonthCdf: d.price1MonthCdf } : {}),
        ...(typeof d.price3MonthsCdf === 'number' ? { price3MonthsCdf: d.price3MonthsCdf } : {}),
        ...(typeof d.inactivityDays === 'number' ? { inactivityDays: d.inactivityDays } : {}),
        ...(typeof d.mapEnabled === 'boolean' ? { mapEnabled: d.mapEnabled } : {}),
        ...(typeof d.sosEnabled === 'boolean' ? { sosEnabled: d.sosEnabled } : {}),
        ...(d.invoiceCompanyName ? { invoiceCompanyName: String(d.invoiceCompanyName) } : {}),
        ...(d.invoiceAddress ? { invoiceAddress: String(d.invoiceAddress) } : {}),
        ...(d.invoiceWhatsapp ? { invoiceWhatsapp: String(d.invoiceWhatsapp) } : {}),
        ...(d.invoiceStampDataUrl ? { invoiceStampDataUrl: String(d.invoiceStampDataUrl) } : {}),
        ...(d.invoiceSignatureLabel ? { invoiceSignatureLabel: String(d.invoiceSignatureLabel) } : {}),
        ...(d.promoDiscountText ? { promoDiscountText: String(d.promoDiscountText) } : {}),
        ...(d.promoDuration ? { promoDuration: String(d.promoDuration) } : {}),
        ...(d.promoStatus === 'EN PAUSE' || d.promoStatus === 'ACTIF' ? { promoStatus: d.promoStatus } : {}),
        ...(typeof d.version_site === 'string' ? { version_site: d.version_site } : {}),
        ...(typeof d.temps_veille_secondes === 'number'
          ? {
              temps_veille_secondes:
                d.temps_veille_secondes === 90 || d.temps_veille_secondes === 60
                  ? DEFAULT_VEILLE_SECONDS
                  : d.temps_veille_secondes,
            }
          : {}),
      });
    },
    (err) => {
      console.warn('Firestore site_settings listener notice:', err);
    }
  );
}

function runtimeConfigFromDoc(d: Record<string, unknown>): RuntimeVersionConfig {
  const rawSec = Number(d.temps_veille_secondes);
  const tempsVeille =
    Number.isFinite(rawSec) && rawSec >= 10 && rawSec <= 3600 && rawSec !== 90 && rawSec !== 60
      ? Math.round(rawSec)
      : DEFAULT_VEILLE_SECONDS;
  const rawVer = typeof d.version_site === 'string' && d.version_site.trim() ? d.version_site.trim() : APP_SITE_VERSION;
  return {
    id: 'config',
    version_site: rawVer,
    temps_veille_secondes: tempsVeille,
    updatedAt: typeof d.updatedAtIso === 'string' ? d.updatedAtIso : timestampToIso(d.updatedAt),
  };
}

export async function saveRuntimeConfigOnline(
  cfg: { version_site?: string; temps_veille_secondes?: number } = {},
  options: { requireGoogleAuth?: boolean } = {}
): Promise<RuntimeVersionConfig> {
  if (options.requireGoogleAuth !== false) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) {
      return {
        id: 'config',
        version_site: (cfg.version_site || APP_SITE_VERSION).trim().slice(0, 80) || APP_SITE_VERSION,
        temps_veille_secondes: DEFAULT_VEILLE_SECONDS,
        updatedAt: new Date().toISOString(),
      };
    }
  }
  const versionSite = (cfg.version_site || APP_SITE_VERSION).trim().slice(0, 80) || APP_SITE_VERSION;
  const rawSec = Number(cfg.temps_veille_secondes ?? DEFAULT_VEILLE_SECONDS);
  const tempsVeilleSecondes =
    Number.isFinite(rawSec) && rawSec >= 10 && rawSec <= 3600 && rawSec !== 90 && rawSec !== 60
      ? Math.round(rawSec)
      : DEFAULT_VEILLE_SECONDS;
  const updatedAtIso = new Date().toISOString();
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'config');
  try {
    await setDoc(refDoc, {
      id: 'config',
      version_site: versionSite,
      temps_veille_secondes: tempsVeilleSecondes,
      updatedAtIso,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.parametres}/config`);
  }
  return {
    id: 'config',
    version_site: versionSite,
    temps_veille_secondes: tempsVeilleSecondes,
    updatedAt: updatedAtIso,
  };
}

export async function fetchRuntimeConfigOnline(): Promise<RuntimeVersionConfig | null> {
  try {
    const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'config');
    const snap = await getDoc(refDoc);
    if (!snap.exists()) return null;
    return runtimeConfigFromDoc(snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

export function subscribeRuntimeConfigOnline(
  onConfig: (config: RuntimeVersionConfig) => void
): () => void {
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'config');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      onConfig(runtimeConfigFromDoc(snap.data() as Record<string, unknown>));
    },
    (err) => {
      console.warn('Firestore parametres/config listener notice:', err);
    }
  );
}

export async function saveDepartmentsOnline(
  departments: DepartmentItem[],
  options: { requireGoogleAuth?: boolean } = {}
): Promise<void> {
  if (options.requireGoogleAuth !== false) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) return;
  }
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'departments');
  const serialized = departments.slice(0, 120).map((d) =>
    stripUndefined({
      id: String(d.id).slice(0, 80),
      name: String(d.name || '').slice(0, 160),
      priority: Boolean(d.priority),
      order: Number(d.order) || 0,
      iconKey: String(d.iconKey || 'tools').slice(0, 60),
      description: String(d.description || '').slice(0, 400),
      services: Array.isArray(d.services) ? d.services.slice(0, 150).map((s) => String(s).slice(0, 140)) : [],
      active: Boolean(d.active),
      phase: d.phase,
      basePriceCdf: typeof d.basePriceCdf === 'number' ? d.basePriceCdf : undefined,
      province: d.province ? String(d.province).slice(0, 80) : undefined,
      commune: d.commune ? String(d.commune).slice(0, 80) : undefined,
    })
  );
  try {
    await setDoc(refDoc, {
      id: 'departments',
      items: serialized,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.parametres}/departments`);
  }
}

function normalizeDepartmentsList(rawItems: unknown[]): DepartmentItem[] {
  return rawItems
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: String(item.id || `dept-${String(idx + 1).padStart(2, '0')}`),
      name: String(item.name || 'Service'),
      priority: Boolean(item.priority),
      order: safeFiniteNumber(item.order, idx + 1),
      iconKey: String(item.iconKey || 'wrench'),
      description: String(item.description || ''),
      services: normalizeStringArray(item.services),
      active: item.active !== false,
      ...(item.phase ? { phase: item.phase as DepartmentItem['phase'] } : {}),
      ...(typeof item.basePriceCdf === 'number' && Number.isFinite(item.basePriceCdf)
        ? { basePriceCdf: item.basePriceCdf }
        : {}),
      ...(item.province ? { province: String(item.province) } : {}),
      ...(item.commune ? { commune: String(item.commune) } : {}),
      ...(item.photoDataUrl ? { photoDataUrl: String(item.photoDataUrl) } : {}),
    }));
}

export async function fetchDepartmentsOnline(): Promise<DepartmentItem[] | null> {
  try {
    const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'departments');
    const snap = await getDoc(refDoc);
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    if (!Array.isArray(d.items) || d.items.length === 0) return null;
    const normalized = normalizeDepartmentsList(d.items);
    return normalized.length > 0 ? normalized : null;
  } catch {
    return null;
  }
}

export function subscribeDepartmentsOnline(
  onDepartments: (departments: DepartmentItem[]) => void
): () => void {
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'departments');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() as Record<string, unknown>;
      if (Array.isArray(d.items) && d.items.length > 0) {
        const normalized = normalizeDepartmentsList(d.items);
        if (normalized.length > 0) {
          onDepartments(normalized);
        }
      }
    },
    (err) => {
      console.warn('Firestore departments listener notice:', err);
    }
  );
}

// =========================================================================
// 7. COMPTEUR DE VISITES + ANNONCES DIFFUSION ADMIN
// =========================================================================

export interface VisitorStats {
  total: number;
  today: number;
  thisWeek: number;
  thisMonth: number;
  thisYear: number;
  dailyLog: Array<{ date: string; count: number }>;
  last7Days: Array<{ date: string; label: string; count: number }>;
}

export interface BroadcastMessageRecord {
  id: string;
  message: string;
  sender: string;
  createdAt: string;
}

export function buildLast7Days(dailyMap: Record<string, number>): Array<{ date: string; label: string; count: number }> {
  const days: Array<{ date: string; label: string; count: number }> = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const label = d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit' });
    days.push({
      date: dateStr,
      label,
      count: Math.max(0, Number(dailyMap[dateStr]) || 0),
    });
  }
  return days;
}

export function computeVisitorAggregates(
  totalRaw: number,
  dailyMap: Record<string, number>
): VisitorStats {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const monthPrefix = todayStr.slice(0, 7);
  const yearPrefix = todayStr.slice(0, 4);

  let thisMonth = 0;
  let thisYear = 0;
  const dailyLog: Array<{ date: string; count: number }> = [];

  for (const [dateKey, rawCount] of Object.entries(dailyMap)) {
    const c = Math.max(0, Number(rawCount) || 0);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
    dailyLog.push({ date: dateKey, count: c });
    if (dateKey.startsWith(monthPrefix)) thisMonth += c;
    if (dateKey.startsWith(yearPrefix)) thisYear += c;
  }

  dailyLog.sort((a, b) => a.date.localeCompare(b.date));
  const last7Days = buildLast7Days(dailyMap);
  const thisWeek = last7Days.reduce((acc, item) => acc + item.count, 0);
  const today = Math.max(0, Number(dailyMap[todayStr]) || 0);
  const computedSum = dailyLog.reduce((acc, item) => acc + item.count, 0);
  const total = Math.max(Number(totalRaw) || 0, computedSum);

  return {
    total,
    today,
    thisWeek,
    thisMonth,
    thisYear,
    dailyLog,
    last7Days,
  };
}

export async function recordVisitorVisit(): Promise<void> {
  try {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const statsRef = doc(firestoreDb, COLLECTIONS.meta, 'visitor_stats');
    await setDoc(
      statsRef,
      {
        total: increment(1),
        lastVisitDate: todayStr,
        dailyLog: {
          [todayStr]: increment(1),
        },
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Visitor record notice:', err);
  }
}

export async function fetchVisitorStatsStrict(): Promise<VisitorStats | null> {
  try {
    const statsRef = doc(firestoreDb, COLLECTIONS.meta, 'visitor_stats');
    const snap = await getDoc(statsRef);
    if (snap.exists()) {
      const d = snap.data() as Record<string, unknown>;
      const rawDaily = (d.dailyLog && typeof d.dailyLog === 'object' ? d.dailyLog : {}) as Record<string, number>;
      return computeVisitorAggregates(Number(d.total) || 0, rawDaily);
    }
  } catch (err) {
    console.warn('fetchVisitorStatsStrict notice:', err);
  }
  return null;
}

export async function fetchVisitorStats(): Promise<VisitorStats> {
  return (await fetchVisitorStatsStrict()) ?? computeVisitorAggregates(0, {});
}

export async function saveBroadcastMessageOnline(
  message: string,
  senderName = 'Adem NAYOPRO (Fondateur)'
): Promise<string> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  const broadcastId = `bc_${Date.now()}`;
  if (!hasFsAdmin) return broadcastId;
  await createPublicDocWithServerTimestamps(COLLECTIONS.broadcasts, broadcastId, {
    id: broadcastId,
    message: message.slice(0, 1500),
    sender: senderName.slice(0, 160),
  });
  return broadcastId;
}

export async function fetchBroadcastsOnline(): Promise<BroadcastMessageRecord[]> {
  if (!firebaseAuth.currentUser) return [];
  try {
    const q = query(collection(firestoreDb, COLLECTIONS.broadcasts));
    const snap = await getDocs(q);
    const list: BroadcastMessageRecord[] = [];
    snap.forEach((docSnap) => {
      const r = docSnap.data() as Record<string, unknown>;
      list.push({
        id: String(r.id || docSnap.id),
        message: String(r.message || ''),
        sender: String(r.sender || 'Admin'),
        createdAt: timestampToIso(r.createdAt),
      });
    });
    return list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch {
    return [];
  }
}

export async function fetchOnlineUtilisateursForAdmin(): Promise<UserAccount[]> {
  try {
    const [utilSnap, usersSnap, vendeursSnap, fournisseursSnap, entreprisesSnap, expertsSnap] = await Promise.all([
      getDocs(query(collection(firestoreDb, COLLECTIONS.utilisateurs))).catch(() => null),
      getDocs(query(collection(firestoreDb, 'users'))).catch(() => null),
      getDocs(query(collection(firestoreDb, COLLECTIONS.vendeurs))).catch(() => null),
      getDocs(query(collection(firestoreDb, COLLECTIONS.fournisseurs))).catch(() => null),
      getDocs(query(collection(firestoreDb, COLLECTIONS.entreprises))).catch(() => null),
      getDocs(query(collection(firestoreDb, COLLECTIONS.experts))).catch(() => null),
    ]);

    const pickDocPhoto = (r: Record<string, unknown>, ...keys: string[]): string | undefined => {
      for (const k of keys) {
        const v = typeof r[k] === 'string' ? (r[k] as string).trim() : '';
        if (v) return v;
      }
      return undefined;
    };

    const extraPhotoByKey = new Map<string, { avatarDataUrl?: string; companyLogoDataUrl?: string }>();
    const indexExtraPhoto = (raw: Record<string, unknown>, docId: string) => {
      const avatar = pickDocPhoto(raw, 'avatarDataUrl', 'photoUrl', 'avatarUrl', 'logoDataUrl', 'companyLogoDataUrl');
      const logo = pickDocPhoto(raw, 'companyLogoDataUrl', 'logoDataUrl');
      if (!avatar && !logo) return;
      const keys: string[] = [];
      const uid = String(raw.userId || docId || '').trim();
      const mat = String(raw.matricule || '').replace(/\s+/g, '').toUpperCase();
      const ph = normalizeKinshasaPhone(String(raw.phone || raw.telephone || raw.whatsapp || ''));
      const em = String(raw.email || '').trim().toLowerCase();
      if (uid) keys.push(`id:${uid}`);
      if (mat) keys.push(`mat:${mat}`);
      if (ph.length >= 8) keys.push(`phone:${ph}`);
      if (em) keys.push(`email:${em}`);
      for (const k of keys) {
        const prev = extraPhotoByKey.get(k);
        extraPhotoByKey.set(k, {
          avatarDataUrl: prev?.avatarDataUrl || avatar,
          companyLogoDataUrl: prev?.companyLogoDataUrl || logo,
        });
      }
    };

    for (const snap of [expertsSnap, entreprisesSnap, vendeursSnap, fournisseursSnap]) {
      for (const d of snap?.docs || []) {
        indexExtraPhoto(d.data() as Record<string, unknown>, d.id);
      }
    }

    const locallyDeletedIds = getLocallyDeletedUserIds();
    const EPOCH_ISO = '1970-01-01T00:00:00.000Z';

    const byKey = new Map<string, { account: UserAccount; updatedAtMs: number; sourceRank: number }>();

    const normalizeRole = (rawRole: unknown): UserAccount['role'] => {
      const upper = String(rawRole || '').trim().toUpperCase();
      if (upper === 'ENTREPRISE') return 'ENTREPRISE';
      if (upper === 'PRESTATAIRE' || upper === 'EXPERT' || upper === 'VENDEUR' || upper === 'FOURNISSEUR') {
        return 'PRESTATAIRE';
      }
      return 'CLIENT';
    };

    const isDemoOrAdminAccount = (id: string, email: string, name: string, rawRole: unknown) => {
      const roleUpper = String(rawRole || '').trim().toUpperCase();
      return (
        id === 'usr-client-demo' ||
        id === 'usr-admin-owner' ||
        id === ADMIN_FOUNDER_UID ||
        locallyDeletedIds.has(id) ||
        roleUpper === 'ADMIN' ||
        (email.length > 0 && isFounderAdminEmail(email)) ||
        email.toLowerCase() === 'client@test.com' ||
        /client\s*d[eé]mo/i.test(name)
      );
    };

    const isPlaceholderName = (n: string) => {
      const clean = n.trim().toLowerCase();
      return !clean || clean === 'utilisateur' || clean === 'client';
    };

    const pickStableName = (a: string, b: string, aIsNewer: boolean): string => {
      const aPlaceholder = isPlaceholderName(a);
      const bPlaceholder = isPlaceholderName(b);
      if (!aPlaceholder && bPlaceholder) return a;
      if (aPlaceholder && !bPlaceholder) return b;
      return aIsNewer ? a || b : b || a;
    };

    const resolveExtraPhotos = (acc: UserAccount): { avatarDataUrl?: string; companyLogoDataUrl?: string } => {
      const normPhone = normalizeKinshasaPhone(acc.phone || '');
      const mat = (acc.matricule || '').replace(/\s+/g, '').toUpperCase();
      const em = (acc.email || '').trim().toLowerCase();
      const candidates = [
        extraPhotoByKey.get(`id:${acc.id}`),
        mat ? extraPhotoByKey.get(`mat:${mat}`) : undefined,
        normPhone.length >= 8 ? extraPhotoByKey.get(`phone:${normPhone}`) : undefined,
        em ? extraPhotoByKey.get(`email:${em}`) : undefined,
      ].filter(Boolean) as Array<{ avatarDataUrl?: string; companyLogoDataUrl?: string }>;
      let avatar = acc.avatarDataUrl;
      let logo = acc.companyLogoDataUrl;
      for (const c of candidates) {
        if (!avatar && c.avatarDataUrl) avatar = c.avatarDataUrl;
        if (!logo && c.companyLogoDataUrl) logo = c.companyLogoDataUrl;
      }
      if (!avatar && logo) avatar = logo;
      return { avatarDataUrl: avatar, companyLogoDataUrl: logo };
    };

    const mergeRecord = (record: UserAccount, updatedAtMs: number, sourceRank: number) => {
      const sanitizedPhone = record.role === 'ADMIN' ? record.phone : stripBossPersonalPhone(record.phone);
      const normPhone = normalizeKinshasaPhone(sanitizedPhone);
      const canonicalPhone = normPhone.length >= 9 ? `+${normPhone}` : sanitizedPhone;
      const recovered = resolveExtraPhotos({ ...record, phone: canonicalPhone });
      const cleanRecord: UserAccount = {
        ...record,
        phone: canonicalPhone,
        ...(recovered.avatarDataUrl ? { avatarDataUrl: recovered.avatarDataUrl } : {}),
        ...(recovered.companyLogoDataUrl ? { companyLogoDataUrl: recovered.companyLogoDataUrl } : {}),
      };
      const normEmail = cleanRecord.email.trim().toLowerCase();
      const dedupeKey =
        normPhone.length >= 8
          ? `phone:${normPhone}`
          : normEmail
            ? `email:${normEmail}`
            : `id:${cleanRecord.id}`;
      const existing = byKey.get(dedupeKey);
      if (!existing) {
        byKey.set(dedupeKey, { account: cleanRecord, updatedAtMs, sourceRank });
        return;
      }
      const recordIsNewer =
        updatedAtMs > existing.updatedAtMs ||
        (updatedAtMs === existing.updatedAtMs && sourceRank >= existing.sourceRank);
      const prevAcc = existing.account;
      const winner = recordIsNewer ? cleanRecord : prevAcc;
      const loser = recordIsNewer ? prevAcc : cleanRecord;
      const earliestCreated =
        prevAcc.createdAt &&
        cleanRecord.createdAt &&
        prevAcc.createdAt !== EPOCH_ISO &&
        cleanRecord.createdAt !== EPOCH_ISO
          ? Date.parse(prevAcc.createdAt) <= Date.parse(cleanRecord.createdAt)
            ? prevAcc.createdAt
            : cleanRecord.createdAt
          : prevAcc.createdAt !== EPOCH_ISO
            ? prevAcc.createdAt
            : cleanRecord.createdAt;

      byKey.set(dedupeKey, {
        updatedAtMs: Math.max(existing.updatedAtMs, updatedAtMs),
        sourceRank: Math.max(existing.sourceRank, sourceRank),
        account: {
          ...loser,
          ...winner,
          id: existing.sourceRank === 2 ? prevAcc.id : winner.id,
          name: pickStableName(cleanRecord.name, prevAcc.name, recordIsNewer),
          phone: winner.phone || loser.phone,
          email: winner.email || loser.email,
          matricule: winner.matricule || loser.matricule,
          adminVisibleCode: winner.adminVisibleCode || loser.adminVisibleCode,
          avatarDataUrl: winner.avatarDataUrl || loser.avatarDataUrl || winner.companyLogoDataUrl || loser.companyLogoDataUrl,
          companyLogoDataUrl: winner.companyLogoDataUrl || loser.companyLogoDataUrl,
          createdAt: earliestCreated || EPOCH_ISO,
        },
      });
    };

    const sortedUsersDocs = [...(usersSnap?.docs || [])].sort((a, b) => a.id.localeCompare(b.id));
    for (const docSnap of sortedUsersDocs) {
      const r = docSnap.data() as Record<string, unknown>;
      const rawId = String(r.id || docSnap.id).trim();
      const rawEmail = String(r.email || '').trim().toLowerCase();
      const rawName = String(r.nom || r.name || 'Utilisateur').trim();
      if (isDemoOrAdminAccount(rawId, rawEmail, rawName, r.role)) continue;
      const adminSignedIn = isFirebaseAdminSignedIn();
      const rawCodeSecret =
        adminSignedIn && typeof r.codeSecret === 'string' && /^\d{4}$/.test(r.codeSecret.trim())
          ? r.codeSecret.trim()
          : undefined;
      const createdIso = timestampToIso(r.createdAt, EPOCH_ISO);
      const updatedIso = timestampToIso(r.updatedAt, createdIso);
      const updatedMs = Date.parse(updatedIso) || 0;
      const rawLogo = pickDocPhoto(r, 'companyLogoDataUrl', 'logoDataUrl');
      const rawAvatar = pickDocPhoto(r, 'avatarDataUrl', 'photoUrl', 'avatarUrl') || rawLogo;
      mergeRecord(
        {
          id: rawId,
          role: normalizeRole(r.role),
          name: rawName,
          email: rawEmail,
          phone: String(r.telephone || r.phone || '').trim(),
          whatsappVerified: Boolean(r.whatsappVerified),
          matricule: r.matricule ? String(r.matricule).replace(/\s+/g, '').toUpperCase() : undefined,
          ...(rawCodeSecret ? { adminVisibleCode: rawCodeSecret } : {}),
          ...(rawAvatar ? { avatarDataUrl: rawAvatar } : {}),
          ...(rawLogo ? { companyLogoDataUrl: rawLogo } : {}),
          province: String(r.province || 'Kinshasa'),
          commune: String(r.commune || 'Gombe'),
          quartier: r.quartier ? String(r.quartier) : undefined,
          avenue: r.avenue ? String(r.avenue) : undefined,
          parcelNumber: r.parcelNumber ? String(r.parcelNumber) : undefined,
          cvSummary: r.profession ? String(r.profession) : undefined,
          suspended: r.status === 'BLOQUÉ' || Boolean(r.suspended),
          createdAt: createdIso,
        },
        updatedMs,
        1
      );
    }

    const sortedUtilDocs = [...(utilSnap?.docs || [])].sort((a, b) => a.id.localeCompare(b.id));
    for (const docSnap of sortedUtilDocs) {
      const r = docSnap.data() as Record<string, unknown>;
      const rawId = String(r.id || docSnap.id).trim();
      const rawEmail = String(r.email || '').trim().toLowerCase();
      const rawName = String(r.name || r.nom || 'Utilisateur').trim();
      if (isDemoOrAdminAccount(rawId, rawEmail, rawName, r.role)) continue;
      const createdIso = timestampToIso(r.createdAt, EPOCH_ISO);
      const updatedIso = timestampToIso(r.updatedAt, createdIso);
      const updatedMs = Date.parse(updatedIso) || 0;
      const rawLogo = pickDocPhoto(r, 'companyLogoDataUrl', 'logoDataUrl');
      const rawAvatar = pickDocPhoto(r, 'avatarDataUrl', 'photoUrl', 'avatarUrl') || rawLogo;
      mergeRecord(
        {
          id: rawId,
          role: normalizeRole(r.role),
          name: rawName,
          email: rawEmail,
          phone: String(r.phone || r.telephone || '').trim(),
          whatsappVerified: r.whatsappVerified !== false,
          matricule: r.matricule ? String(r.matricule).replace(/\s+/g, '').toUpperCase() : undefined,
          ...(rawAvatar ? { avatarDataUrl: rawAvatar } : {}),
          ...(rawLogo ? { companyLogoDataUrl: rawLogo } : {}),
          province: String(r.province || 'Kinshasa'),
          commune: String(r.commune || 'Gombe'),
          quartier: r.quartier ? String(r.quartier) : undefined,
          avenue: r.avenue ? String(r.avenue) : undefined,
          parcelNumber: r.parcelNumber ? String(r.parcelNumber) : undefined,
          cvSummary: r.profession ? String(r.profession) : undefined,
          suspended: r.status === 'BLOQUÉ' || Boolean(r.suspended),
          createdAt: createdIso,
        },
        updatedMs,
        2
      );
    }

    return Array.from(byKey.values())
      .map((entry) => entry.account)
      .sort(
        (a, b) =>
          (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0) ||
          a.id.localeCompare(b.id)
      );
  } catch {
    return [];
  }
}

export async function repairFirestoreDuplicateMatriculesOnline(
  repairedEntries: Array<{ userId: string; oldMatricule?: string; newMatricule: string }>
): Promise<number> {
  if (!Array.isArray(repairedEntries) || repairedEntries.length === 0) return 0;
  let updated = 0;
  for (const item of repairedEntries) {
    const uid = String(item.userId || '').trim();
    const nextCode = String(item.newMatricule || '').trim().toUpperCase();
    if (!uid || !nextCode) continue;
    try {
      await setDoc(
        doc(firestoreDb, 'users', uid),
        { matricule: nextCode, updatedAt: serverTimestamp() },
        { merge: true }
      );
      await updateDoc(doc(firestoreDb, COLLECTIONS.utilisateurs, uid), {
        matricule: nextCode,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      updated += 1;
    } catch {
      // ignore individual permission/missing doc failures
    }
  }
  return updated;
}

export async function recoverUserByPhoneOnline(phoneQuery: string): Promise<UserAccount | null> {
  try {
    const cleaned = phoneQuery.trim().replace(/[^\d+]/g, '');
    if (!cleaned || cleaned.length < 5) return null;
    const q = query(collection(firestoreDb, COLLECTIONS.utilisateurs));
    const snap = await getDocs(q);
    let found: UserAccount | null = null;
    snap.forEach((docSnap) => {
      const r = docSnap.data() as Record<string, unknown>;
      const uPhone = (r.phone || '').toString().replace(/[^\d+]/g, '');
      if (uPhone && (uPhone.includes(cleaned) || cleaned.includes(uPhone))) {
        found = {
          id: String(r.id || docSnap.id),
          role: (r.role as UserAccount['role']) || 'CLIENT',
          name: String(r.name || 'Utilisateur'),
          email: String(r.email || ''),
          phone: String(r.phone || ''),
          whatsappVerified: r.whatsappVerified !== false,
          matricule: r.matricule ? String(r.matricule) : undefined,
          province: String(r.province || 'Kinshasa'),
          commune: String(r.commune || 'Gombe'),
          quartier: String(r.quartier || ''),
          suspended: r.status === 'BLOQUÉ',
          createdAt: timestampToIso(r.createdAt),
        };
      }
    });
    return found;
  } catch {
    return null;
  }
}

// =========================================================================
// 8. ABONNEMENT PAR CAPTURE + PRIX 3 CATÉGORIES + NUMÉROS + RÉFÉRENCES + SÉCURITÉ
// =========================================================================

export interface PricingRatesParamRecord {
  categoryPricing: CategoryPriceMatrix;
  usdToCdf: number;
  eurToCdf: number;
  freeUntilJanuary: boolean;
  updatedAt?: string;
}

function parsePricingRatesDoc(d: Record<string, unknown>): PricingRatesParamRecord {
  const usd = Number(d.usdToCdf);
  const eur = Number(d.eurToCdf);
  return {
    categoryPricing: sanitizeCategoryPricing(d.categoryPricing),
    usdToCdf: Number.isFinite(usd) && usd > 0 ? Math.round(usd) : DEFAULT_EXCHANGE_RATES.usdToCdf,
    eurToCdf: Number.isFinite(eur) && eur > 0 ? Math.round(eur) : DEFAULT_EXCHANGE_RATES.eurToCdf,
    freeUntilJanuary: typeof d.freeUntilJanuary === 'boolean' ? d.freeUntilJanuary : true,
    updatedAt: typeof d.updatedAtIso === 'string' ? d.updatedAtIso : timestampToIso(d.updatedAt),
  };
}

export async function savePricingRatesOnline(
  payload: PricingRatesParamRecord,
  options: { requireGoogleAuth?: boolean } = {}
): Promise<PricingRatesParamRecord> {
  if (options.requireGoogleAuth !== false) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) {
      return {
        categoryPricing: sanitizeCategoryPricing(payload.categoryPricing),
        usdToCdf: Math.round(Number(payload.usdToCdf)) || DEFAULT_EXCHANGE_RATES.usdToCdf,
        eurToCdf: Math.round(Number(payload.eurToCdf)) || DEFAULT_EXCHANGE_RATES.eurToCdf,
        freeUntilJanuary: Boolean(payload.freeUntilJanuary),
        updatedAt: payload.updatedAt || new Date().toISOString(),
      };
    }
  }
  const usdToCdf = Math.round(Number(payload.usdToCdf));
  const eurToCdf = Math.round(Number(payload.eurToCdf));
  if (!Number.isFinite(usdToCdf) || usdToCdf <= 0 || !Number.isFinite(eurToCdf) || eurToCdf <= 0) {
    throw new Error('Taux de change USD/EUR invalides.');
  }
  const categoryPricing = sanitizeCategoryPricing(payload.categoryPricing);
  const freeUntilJanuary = Boolean(payload.freeUntilJanuary);
  const updatedAtIso = payload.updatedAt || new Date().toISOString();
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'pricing_rates');
  try {
    await setDoc(refDoc, {
      id: 'pricing_rates',
      categoryPricing,
      usdToCdf,
      eurToCdf,
      freeUntilJanuary,
      updatedAtIso,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.parametres}/pricing_rates`);
  }
  // Maintien synchronisé de parametres/taux pour compatibilité temps réel
  await saveExchangeRatesOnline(
    { usdToCdf, eurToCdf, updatedAt: updatedAtIso },
    { requireGoogleAuth: false }
  ).catch(() => {});

  return {
    categoryPricing,
    usdToCdf,
    eurToCdf,
    freeUntilJanuary,
    updatedAt: updatedAtIso,
  };
}

export async function fetchPricingRatesOnline(): Promise<PricingRatesParamRecord | null> {
  try {
    const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'pricing_rates');
    const snap = await getDoc(refDoc);
    if (!snap.exists()) return null;
    return parsePricingRatesDoc(snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

export function subscribePricingRatesOnline(
  onUpdate: (data: PricingRatesParamRecord) => void
): () => void {
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'pricing_rates');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      onUpdate(parsePricingRatesDoc(snap.data() as Record<string, unknown>));
    },
    (err) => {
      console.warn('Firestore pricing_rates listener notice:', err);
    }
  );
}

export interface GlobalMessageRecord {
  title: string;
  subtitle: string;
  enabled: boolean;
  updatedAt?: string;
}

export function parseGlobalMessageDoc(d: Record<string, unknown>): GlobalMessageRecord {
  return {
    title: typeof d.title === 'string' && d.title.trim() ? d.title.trim() : "Période gratuite jusqu'en Janvier",
    subtitle: typeof d.subtitle === 'string' && d.subtitle.trim() ? d.subtitle.trim() : "Inscription gratuite - Abonnement payant à partir de Janvier",
    enabled: typeof d.enabled === 'boolean' ? d.enabled : true,
    updatedAt: typeof d.updatedAtIso === 'string' ? d.updatedAtIso : timestampToIso(d.updatedAt),
  };
}

export async function saveGlobalMessageOnline(
  payload: GlobalMessageRecord,
  options: { requireGoogleAuth?: boolean } = {}
): Promise<GlobalMessageRecord> {
  if (options.requireGoogleAuth !== false) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) {
      return {
        title: (payload.title || '').trim() || "Période gratuite jusqu'en Janvier",
        subtitle: (payload.subtitle || '').trim() || "Inscription gratuite - Abonnement payant à partir de Janvier",
        enabled: Boolean(payload.enabled),
        updatedAt: new Date().toISOString(),
      };
    }
  }
  const title = (payload.title || '').trim() || "Période gratuite jusqu'en Janvier";
  const subtitle = (payload.subtitle || '').trim() || "Inscription gratuite - Abonnement payant à partir de Janvier";
  const enabled = Boolean(payload.enabled);
  const updatedAtIso = new Date().toISOString();
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'global_message');
  try {
    await setDoc(refDoc, {
      id: 'global_message',
      title,
      subtitle,
      enabled,
      updatedAtIso,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.parametres}/global_message`);
  }
  return {
    title,
    subtitle,
    enabled,
    updatedAt: updatedAtIso,
  };
}

export async function fetchGlobalMessageOnline(): Promise<GlobalMessageRecord | null> {
  try {
    const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'global_message');
    const snap = await getDoc(refDoc);
    if (!snap.exists()) return null;
    return parseGlobalMessageDoc(snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

export function subscribeGlobalMessageOnline(
  onUpdate: (data: GlobalMessageRecord) => void
): () => void {
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'global_message');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      onUpdate(parseGlobalMessageDoc(snap.data() as Record<string, unknown>));
    },
    (err) => {
      console.warn('Firestore global_message listener notice:', err);
    }
  );
}

export type CountryRestrictionStatus = 'AUTHORIZED' | 'VIEW_ONLY' | 'BLOCKED_TOTAL';

export function parseCountryRestrictionsDoc(d: Record<string, unknown>): Record<string, CountryRestrictionStatus> {
  const result: Record<string, CountryRestrictionStatus> = {};
  if (d.countryStatuses && typeof d.countryStatuses === 'object') {
    const raw = d.countryStatuses as Record<string, unknown>;
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'string' && ['AUTHORIZED', 'VIEW_ONLY', 'BLOCKED_TOTAL'].includes(v)) {
        result[k.trim().toUpperCase()] = v as CountryRestrictionStatus;
      }
    }
  }
  if (Array.isArray(d.blockedCountryCodes)) {
    for (const c of d.blockedCountryCodes) {
      if (typeof c === 'string' && c.trim().length > 0) {
        const upper = c.trim().toUpperCase();
        if (!result[upper]) {
          result[upper] = 'BLOCKED_TOTAL';
        }
      }
    }
  }
  return result;
}

export async function saveCountryRestrictionsOnline(
  countryStatuses: Record<string, CountryRestrictionStatus>,
  options: { requireGoogleAuth?: boolean } = {}
): Promise<Record<string, CountryRestrictionStatus>> {
  if (options.requireGoogleAuth !== false) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) return countryStatuses;
  }
  const clean: Record<string, CountryRestrictionStatus> = {};
  for (const [k, v] of Object.entries(countryStatuses || {})) {
    if (k && ['AUTHORIZED', 'VIEW_ONLY', 'BLOCKED_TOTAL'].includes(v)) {
      clean[k.trim().toUpperCase()] = v as CountryRestrictionStatus;
    }
  }
  const updatedAtIso = new Date().toISOString();
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'pays_bloques');
  try {
    const blockedCodes = Object.entries(clean)
      .filter(([_, st]) => st === 'BLOCKED_TOTAL')
      .map(([code]) => code);
    await setDoc(refDoc, {
      id: 'pays_bloques',
      countryStatuses: clean,
      blockedCountryCodes: blockedCodes,
      updatedAtIso,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.parametres}/pays_bloques`);
  }
  return clean;
}

export async function fetchCountryRestrictionsOnline(): Promise<Record<string, CountryRestrictionStatus>> {
  try {
    const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'pays_bloques');
    const snap = await getDoc(refDoc);
    if (!snap.exists()) return {};
    return parseCountryRestrictionsDoc(snap.data() as Record<string, unknown>);
  } catch {
    return {};
  }
}

export function subscribeCountryRestrictionsOnline(
  onUpdate: (statuses: Record<string, CountryRestrictionStatus>) => void
): () => void {
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'pays_bloques');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) {
        onUpdate({});
        return;
      }
      onUpdate(parseCountryRestrictionsDoc(snap.data() as Record<string, unknown>));
    },
    (err) => {
      console.warn('Firestore pays_bloques listener notice:', err);
    }
  );
}

export function parseBlockedCountriesDoc(d: Record<string, unknown>): string[] {
  if (!Array.isArray(d.blockedCountryCodes)) return [];
  return Array.from(
    new Set(
      d.blockedCountryCodes
        .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        .map((c) => c.trim().toUpperCase())
    )
  );
}

export async function saveBlockedCountriesOnline(
  blockedCountryCodes: string[],
  options: { requireGoogleAuth?: boolean } = {}
): Promise<string[]> {
  if (options.requireGoogleAuth !== false) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) {
      return Array.from(
        new Set(
          (Array.isArray(blockedCountryCodes) ? blockedCountryCodes : [])
            .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
            .map((c) => c.trim().toUpperCase().slice(0, 8))
        )
      ).slice(0, 300);
    }
  }
  const cleanCodes = Array.from(
    new Set(
      (Array.isArray(blockedCountryCodes) ? blockedCountryCodes : [])
        .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        .map((c) => c.trim().toUpperCase().slice(0, 8))
    )
  ).slice(0, 300);
  const updatedAtIso = new Date().toISOString();
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'pays_bloques');
  try {
    await setDoc(refDoc, {
      id: 'pays_bloques',
      blockedCountryCodes: cleanCodes,
      updatedAtIso,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.parametres}/pays_bloques`);
  }
  return cleanCodes;
}

export async function fetchBlockedCountriesOnline(): Promise<string[]> {
  try {
    const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'pays_bloques');
    const snap = await getDoc(refDoc);
    if (!snap.exists()) return [];
    return parseBlockedCountriesDoc(snap.data() as Record<string, unknown>);
  } catch {
    return [];
  }
}

export function subscribeBlockedCountriesOnline(
  onUpdate: (blockedCodes: string[]) => void
): () => void {
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'pays_bloques');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) {
        onUpdate([]);
        return;
      }
      onUpdate(parseBlockedCountriesDoc(snap.data() as Record<string, unknown>));
    },
    (err) => {
      console.warn('Firestore pays_bloques listener notice:', err);
    }
  );
}

export const DEFAULT_PUB_ZONE_PRICING: BillboardZonePricing = {
  provinceCdf: 25000,
  paysCdf: 50000,
  internationalCdf: 100000,
};

export async function fetchPubZonePricingOnline(): Promise<BillboardZonePricing> {
  try {
    const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'pub_zone_pricing');
    const snap = await getDoc(refDoc);
    if (!snap.exists()) return DEFAULT_PUB_ZONE_PRICING;
    const d = snap.data() as Record<string, unknown>;
    return {
      provinceCdf: Number(d.provinceCdf) || 25000,
      paysCdf: Number(d.paysCdf) || 50000,
      internationalCdf: Number(d.internationalCdf) || 100000,
      updatedAt: timestampToIso(d.updatedAt),
    };
  } catch {
    return DEFAULT_PUB_ZONE_PRICING;
  }
}

export function subscribePubZonePricingOnline(onUpdate: (pricing: BillboardZonePricing) => void): () => void {
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'pub_zone_pricing');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_PUB_ZONE_PRICING);
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      onUpdate({
        provinceCdf: Number(d.provinceCdf) || 25000,
        paysCdf: Number(d.paysCdf) || 50000,
        internationalCdf: Number(d.internationalCdf) || 100000,
        updatedAt: timestampToIso(d.updatedAt),
      });
    },
    () => {
      onUpdate(DEFAULT_PUB_ZONE_PRICING);
    }
  );
}

export async function recordPubViewOnline(
  target: string | { pubId?: string; adId?: string; [k: string]: any }
): Promise<{ viewsCount: number; nextViews?: number }> {
  const rawId = typeof target === 'string' ? target : target.pubId || target.adId || target.id || '';
  const exactId = (rawId || '').trim();
  if (!exactId || exactId.includes('/')) {
    return { viewsCount: 0 };
  }
  const adSnapshot = typeof target === 'object' && target ? target : undefined;

  let fsOk = false;
  try {
    const refDoc = doc(firestoreDb, COLLECTIONS.publicites, exactId);
    await updateDoc(refDoc, {
      vues: increment(1),
      vues_totales: increment(1),
    });
    fsOk = true;
  } catch {
    fsOk = false;
  }

  let serverOk = false;
  let nextViews: number | undefined;
  try {
    const trackRes = await api.trackAd(exactId, 'VIEW', adSnapshot as Partial<BillboardAd> | undefined);
    if (trackRes?.ok) {
      serverOk = true;
      const serverVal = Math.max(Number(trackRes.vues || 0), Number(trackRes.vues_totales || 0));
      if (Number.isFinite(serverVal) && serverVal > 0) {
        nextViews = serverVal;
      }
    }
  } catch {
    serverOk = false;
  }

  return {
    viewsCount: fsOk || serverOk ? 1 : 0,
    ...(typeof nextViews === 'number' ? { nextViews } : {}),
  };
}

export async function recordPubActionOnline(
  adId: string,
  action: 'CLICK' | 'WHATSAPP' | 'CALL' | 'MESSAGE' | 'VIEW_PROFILE' | string
): Promise<{ ok: boolean }> {
  try {
    const exactId = (adId || '').trim();
    if (!exactId || exactId.includes('/')) {
      return { ok: false };
    }
    const refDoc = doc(firestoreDb, COLLECTIONS.publicites, exactId);
    const upper = String(action || '').toUpperCase();
    const patch: Record<string, unknown> = {
      [`actions_${upper.toLowerCase()}`]: increment(1),
    };
    if (upper === 'WHATSAPP') {
      patch.clics_whatsapp = increment(1);
    } else if (upper === 'CLICK') {
      patch.clics_voir = increment(1);
    }
    await updateDoc(refDoc, patch);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function savePubZonePricingOnline(
  pricing: BillboardZonePricing,
  options: { requireGoogleAuth?: boolean } = {}
): Promise<BillboardZonePricing> {
  if (options.requireGoogleAuth !== false) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) {
      return {
        provinceCdf: Number(pricing.provinceCdf || pricing.priceProvinceCdf) || 25000,
        paysCdf: Number(pricing.paysCdf || pricing.pricePaysCdf) || 50000,
        internationalCdf: Number(pricing.internationalCdf || pricing.priceInternationalCdf) || 100000,
        updatedAt: new Date().toISOString(),
      };
    }
  }
  const clean: BillboardZonePricing = {
    provinceCdf: Number(pricing.provinceCdf || pricing.priceProvinceCdf) || 25000,
    paysCdf: Number(pricing.paysCdf || pricing.pricePaysCdf) || 50000,
    internationalCdf: Number(pricing.internationalCdf || pricing.priceInternationalCdf) || 100000,
    updatedAt: new Date().toISOString(),
  };
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'pub_zone_pricing');
  try {
    await setDoc(refDoc, {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.parametres}/pub_zone_pricing`);
  }
  return clean;
}

export async function savePaymentNumbersOnline(
  items: PaymentNumberEntry[],
  options: { requireGoogleAuth?: boolean } = {}
): Promise<PaymentNumberEntry[]> {
  if (options.requireGoogleAuth !== false) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) {
      return sanitizePaymentNumbers(items);
    }
  }
  const cleanItems = sanitizePaymentNumbers(items).map((item, idx) =>
    stripUndefined({
      id: String(item.id).slice(0, 60),
      operator: item.operator,
      label: String(item.label || item.operator).slice(0, 80),
      phone: String(item.phone || '').slice(0, 40),
      acceptedName: String(item.acceptedName || '').slice(0, 140),
      enabled: Boolean(item.enabled),
      order: typeof item.order === 'number' ? item.order : idx + 1,
    })
  );
  const updatedAtIso = new Date().toISOString();
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'payment_numbers');
  try {
    await setDoc(refDoc, {
      id: 'payment_numbers',
      items: cleanItems,
      updatedAtIso,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COLLECTIONS.parametres}/payment_numbers`);
  }
  return sanitizePaymentNumbers(cleanItems);
}

export async function fetchPaymentNumbersOnline(): Promise<PaymentNumberEntry[] | null> {
  try {
    const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'payment_numbers');
    const snap = await getDoc(refDoc);
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    return sanitizePaymentNumbers(d.items);
  } catch {
    return null;
  }
}

export function subscribePaymentNumbersOnline(
  onUpdate: (items: PaymentNumberEntry[]) => void
): () => void {
  const refDoc = doc(firestoreDb, COLLECTIONS.parametres, 'payment_numbers');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() as Record<string, unknown>;
      onUpdate(sanitizePaymentNumbers(d.items));
    },
    (err) => {
      console.warn('Firestore payment_numbers listener notice:', err);
    }
  );
}

export interface ReferenceCheckResult {
  used: boolean;
  normalizedRef: string;
  subscriberName?: string;
  operator?: string;
  amountCdf?: number;
  usedAtIso?: string;
  abonnementId?: string;
}

export async function checkReferenceUsedOnline(rawRef: string): Promise<ReferenceCheckResult> {
  const normalizedRef = normalizeRefKey(rawRef);
  if (!normalizedRef || normalizedRef.length < 3) {
    return { used: false, normalizedRef };
  }
  const refKey = toValidId(normalizedRef, 'ref');
  const docRef = doc(firestoreDb, COLLECTIONS.referencesUtilisees, refKey);
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      return { used: false, normalizedRef };
    }
    const d = snap.data() as Record<string, unknown>;
    return {
      used: true,
      normalizedRef,
      subscriberName: String(d.subscriberName || 'Utilisateur'),
      operator: String(d.operator || ''),
      amountCdf: typeof d.amountCdf === 'number' ? d.amountCdf : Number(d.amountCdf) || 0,
      usedAtIso: typeof d.usedAtIso === 'string' ? d.usedAtIso : timestampToIso(d.createdAt),
      abonnementId: d.abonnementId ? String(d.abonnementId) : undefined,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${COLLECTIONS.referencesUtilisees}/${refKey}`);
  }
}

function abonnementFromDoc(d: Record<string, unknown>, id: string): SubscriptionPayment {
  const catCode = (d.categoryCode === 'A' || d.categoryCode === 'B' || d.categoryCode === 'C')
    ? (d.categoryCode as SubscriptionCategoryCode)
    : 'C';
  const rawStatut = d.statut ? String(d.statut) : '';
  const rawStatus = d.status ? String(d.status) : '';
  const resolvedStatus: SubscriptionPayment['status'] =
    rawStatus === 'Validé' || rawStatut === 'valide'
      ? 'Validé'
      : rawStatus === 'Rejeté' || rawStatut === 'refuse'
        ? 'Rejeté'
        : rawStatus === 'Expiré' || rawStatut === 'expire'
          ? 'Expiré'
          : 'En attente';
  const resolvedStatut: NonNullable<SubscriptionPayment['statut']> =
    resolvedStatus === 'Validé'
      ? 'valide'
      : resolvedStatus === 'Rejeté'
        ? 'refuse'
        : resolvedStatus === 'Expiré'
          ? 'expire'
          : 'en_attente';
  const refTx = String(d.referenceTransaction || d.transactionRef || '');
  const telPay = d.telephonePaiement ? String(d.telephonePaiement) : d.payerPhone ? String(d.payerPhone) : undefined;
  const telIns = d.telephoneInscription ? String(d.telephoneInscription) : undefined;
  const expId = String(d.expertId || d.providerId || '');
  const expName = String(d.nomExpert || d.providerName || '');
  const amt = Number(d.montant ?? d.amountCdf) || 0;
  const op = String(d.operateur || d.operator || 'M-Pesa') as SubscriptionPayment['operator'];
  const capUrl = d.captureUrl ? String(d.captureUrl) : d.proofDataUrl ? String(d.proofDataUrl) : undefined;
  const subDate =
    typeof d.dateSoumission === 'string' && d.dateSoumission
      ? d.dateSoumission
      : typeof d.createdAtIso === 'string'
        ? d.createdAtIso
        : timestampToIso(d.createdAt);
  return {
    id,
    providerId: expId,
    expertId: expId || undefined,
    userId: d.userId ? String(d.userId) : undefined,
    accountUserId: d.accountUserId ? String(d.accountUserId) : undefined,
    matricule: d.matricule ? String(d.matricule) : undefined,
    providerName: expName,
    nomExpert: expName || undefined,
    accountType: (d.accountType as SubscriptionPayment['accountType']) || 'PRESTATAIRE',
    accountCategory: (d.accountCategory as SubscriptionPayment['accountCategory']) || 'EXPERT',
    categoryCode: catCode,
    categoryLabel: d.categoryLabel ? String(d.categoryLabel) : undefined,
    durationDays: typeof d.durationDays === 'number' ? d.durationDays : (catCode === 'A' ? 7 : catCode === 'B' ? 15 : 30),
    operator: op,
    operateur: op,
    amountCdf: amt,
    montant: amt,
    expectedAmountCdf: typeof d.expectedAmountCdf === 'number' ? d.expectedAmountCdf : undefined,
    paidAmountCdf: Number(d.paidAmountCdf ?? amt) || 0,
    payerPhone: telPay,
    telephonePaiement: telPay,
    telephoneInscription: telIns,
    recipientPhone: d.recipientPhone ? String(d.recipientPhone) : undefined,
    recipientName: d.recipientName ? String(d.recipientName) : undefined,
    currency: (d.currency as SubscriptionPayment['currency']) || 'CDF',
    paidAmount: typeof d.paidAmount === 'number' ? d.paidAmount : undefined,
    transactionRef: refTx,
    referenceTransaction: refTx || undefined,
    proofImageName: d.proofImageName ? String(d.proofImageName) : undefined,
    proofDataUrl: capUrl,
    captureUrl: capUrl,
    proofHash: d.proofHash ? String(d.proofHash) : undefined,
    proofFileModifiedAt: typeof d.proofFileModifiedAt === 'number' ? d.proofFileModifiedAt : undefined,
    verificationStatus: (d.verificationStatus as SubscriptionPayment['verificationStatus']) || undefined,
    verificationCheckSummary: d.verificationCheckSummary ? String(d.verificationCheckSummary) : undefined,
    rejectionReason: d.rejectionReason ? String(d.rejectionReason) : undefined,
    status: resolvedStatus,
    statut: resolvedStatut,
    receiptCode: d.receiptCode ? String(d.receiptCode) : '',
    validatedAt: d.validatedAt ? String(d.validatedAt) : undefined,
    expiresAt: d.expiresAt ? String(d.expiresAt) : undefined,
    createdAt: subDate,
    dateSoumission: subDate,
    triageColor: d.triageColor as SubscriptionPayment['triageColor'],
    triageScore: typeof d.triageScore === 'number' ? d.triageScore : undefined,
    triageLabel: d.triageLabel ? String(d.triageLabel) : undefined,
    ocrSummary: d.ocrSummary ? String(d.ocrSummary) : undefined,
    matchedPaiementRecuId: d.matchedPaiementRecuId ? String(d.matchedPaiementRecuId) : undefined,
    submissionMode: d.submissionMode as SubscriptionPayment['submissionMode'],
  };
}

export async function createAbonnementOnline(
  payment: SubscriptionPayment,
  options: { adminDirectValidate?: boolean } = {}
): Promise<{ id: string }> {
  if (options.adminDirectValidate) {
    const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
    if (!hasFsAdmin) return { id: toValidId(payment.id, 'abo') };
  }
  const safeId = toValidId(payment.id, 'abo');
  const rawRef = payment.referenceTransaction || payment.transactionRef || '';
  const normalizedRef = normalizeRefKey(rawRef).slice(0, 80);
  if (normalizedRef.length < 3) {
    throw new Error('Référence de transaction invalide (minimum 3 caractères).');
  }
  const fbUser = firebaseAuth.currentUser;
  const refKey = toValidId(normalizedRef, 'ref');
  if (fbUser) {
    const existingCheck = await checkReferenceUsedOnline(normalizedRef);
    if (existingCheck.used) {
      throw new Error(
        `REF_ALREADY_USED:${existingCheck.subscriberName || 'Membre'}:${existingCheck.usedAtIso || ''}`
      );
    }
  }

  const safeProofUrl = await shrinkImageDataUrlIfNeeded(payment.captureUrl || payment.proofDataUrl, 450_000);
  const createdAtIso = payment.dateSoumission || payment.createdAt || new Date().toISOString();
  const effStatus: SubscriptionPayment['status'] =
    options.adminDirectValidate && payment.status === 'Validé' ? 'Validé' : 'En attente';
  const effStatut: 'en_attente' | 'valide' = effStatus === 'Validé' ? 'valide' : 'en_attente';
  const expertId = String(payment.expertId || payment.providerId || payment.accountUserId || payment.userId || '').slice(0, 128);
  const nomExpert = String(payment.nomExpert || payment.providerName || 'Membre').slice(0, 160);
  const telPaiement = String(payment.telephonePaiement || payment.payerPhone || '').trim().slice(0, 40);
  const telInscription = String(payment.telephoneInscription || '').trim().slice(0, 40);
  const amountVal = Math.max(100, Math.round(Number(payment.montant ?? payment.amountCdf) || 3000));
  const opVal = String(payment.operateur || payment.operator || 'M-Pesa').slice(0, 40);
  const appUserId = String(payment.accountUserId || payment.userId || '').trim().slice(0, 128);

  const aboPayload = stripUndefined({
    id: safeId,
    providerId: expertId || 'unknown',
    expertId: expertId || 'unknown',
    userId: fbUser ? fbUser.uid : undefined,
    accountUserId: appUserId || undefined,
    matricule: payment.matricule ? String(payment.matricule).slice(0, 64) : undefined,
    providerName: nomExpert,
    nomExpert,
    accountType: payment.accountType || 'PRESTATAIRE',
    accountCategory: payment.accountCategory || 'EXPERT',
    categoryCode: payment.categoryCode || 'C',
    categoryLabel: payment.categoryLabel ? String(payment.categoryLabel).slice(0, 64) : undefined,
    durationDays: typeof payment.durationDays === 'number' ? payment.durationDays : undefined,
    operator: opVal,
    operateur: opVal,
    amountCdf: amountVal,
    montant: amountVal,
    expectedAmountCdf: typeof payment.expectedAmountCdf === 'number' ? Math.round(payment.expectedAmountCdf) : undefined,
    paidAmountCdf: Math.max(0, Math.round(Number(payment.paidAmountCdf ?? amountVal) || 0)),
    payerPhone: telPaiement || undefined,
    telephonePaiement: telPaiement || undefined,
    telephoneInscription: telInscription || undefined,
    recipientPhone: payment.recipientPhone ? String(payment.recipientPhone).slice(0, 40) : undefined,
    recipientName: payment.recipientName ? String(payment.recipientName).slice(0, 160) : undefined,
    currency: 'CDF',
    paidAmount: typeof payment.paidAmount === 'number' ? Math.round(payment.paidAmount) : undefined,
    transactionRef: normalizedRef,
    referenceTransaction: normalizedRef,
    proofImageName: payment.proofImageName ? String(payment.proofImageName).slice(0, 140) : undefined,
    proofDataUrl: safeProofUrl || undefined,
    captureUrl: safeProofUrl || undefined,
    proofHash: payment.proofHash ? String(payment.proofHash).slice(0, 128) : undefined,
    proofFileModifiedAt: typeof payment.proofFileModifiedAt === 'number' ? payment.proofFileModifiedAt : undefined,
    verificationStatus: payment.verificationStatus || 'CORRECT',
    verificationCheckSummary: payment.verificationCheckSummary
      ? String(payment.verificationCheckSummary).slice(0, 300)
      : undefined,
    rejectionReason: payment.rejectionReason ? String(payment.rejectionReason).slice(0, 300) : undefined,
    status: effStatus,
    statut: effStatut,
    receiptCode: payment.receiptCode ? String(payment.receiptCode).slice(0, 64) : undefined,
    validatedAt: effStatus === 'Validé' && payment.validatedAt ? String(payment.validatedAt).slice(0, 64) : undefined,
    expiresAt: effStatus === 'Validé' && payment.expiresAt ? String(payment.expiresAt).slice(0, 64) : undefined,
    submissionMode: payment.submissionMode || (safeProofUrl ? 'SCREENSHOT' : 'MANUAL_REF'),
    conditionsAccepted: typeof payment.conditionsAccepted === 'boolean' ? payment.conditionsAccepted : undefined,
    conditionsAcceptedAt: payment.conditionsAcceptedAt ? String(payment.conditionsAcceptedAt).slice(0, 64) : undefined,
    triageColor: payment.triageColor || undefined,
    triageScore: typeof payment.triageScore === 'number' ? payment.triageScore : undefined,
    triageLabel: payment.triageLabel ? String(payment.triageLabel).slice(0, 120) : undefined,
    ocrSummary: payment.ocrSummary ? String(payment.ocrSummary).slice(0, 400) : undefined,
    screenshotWidth: typeof payment.screenshotWidth === 'number' ? payment.screenshotWidth : undefined,
    screenshotHeight: typeof payment.screenshotHeight === 'number' ? payment.screenshotHeight : undefined,
    createdAtIso: createdAtIso.slice(0, 64),
    dateSoumission: createdAtIso.slice(0, 64),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const aboDoc = doc(firestoreDb, COLLECTIONS.abonnements, safeId);
  try {
    if (fbUser) {
      const batch = writeBatch(firestoreDb);
      const refDoc = doc(firestoreDb, COLLECTIONS.referencesUtilisees, refKey);
      batch.set(
        refDoc,
        stripUndefined({
          id: refKey,
          normalizedRef,
          operator: opVal,
          subscriberName: nomExpert,
          categoryCode: payment.categoryCode || 'C',
          amountCdf: Math.max(0, Math.round(Number(payment.paidAmountCdf ?? amountVal) || 0)),
          usedAtIso: createdAtIso.slice(0, 64),
          abonnementId: safeId,
          createdAt: serverTimestamp(),
        })
      );
      batch.set(aboDoc, aboPayload);
      await batch.commit();
    } else {
      await setDoc(aboDoc, aboPayload);
    }
    return { id: safeId };
  } catch (err: any) {
    const code = err?.code ? `[${err.code}] ` : '';
    const msg = err?.message || String(err);
    throw new Error(`Échec écriture Firestore abonnements/${safeId} : ${code}${msg}`);
  }
}

export async function updateAbonnementDecisionOnline(
  aboId: string,
  patch: {
    status: 'Validé' | 'Rejeté' | 'Expiré';
    statut?: 'valide' | 'refuse' | 'expire';
    verificationStatus?: 'CORRECT' | 'REJETÉE';
    verificationCheckSummary?: string;
    rejectionReason?: string;
    validatedAt?: string;
    expiresAt?: string;
    triageColor?: string;
    matchedPaiementRecuId?: string;
    [key: string]: any;
  }
): Promise<void> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return;
  const safeId = toValidId(aboId, 'abo');
  const docRef = doc(firestoreDb, COLLECTIONS.abonnements, safeId);
  const derivedStatut =
    patch.statut ||
    (patch.status === 'Validé' ? 'valide' : patch.status === 'Rejeté' ? 'refuse' : 'expire');
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    await updateDoc(
      docRef,
      stripUndefined({
        ...patch,
        statut: derivedStatut,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COLLECTIONS.abonnements}/${safeId}`);
  }
}

export async function fetchAbonnementsOnline(): Promise<SubscriptionPayment[]> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return [];
  const path = COLLECTIONS.abonnements;
  try {
    const snap = await getDocs(collection(firestoreDb, path));
    return snap.docs
      .map((d) => abonnementFromDoc(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/permission/i.test(msg) || /insufficient/i.test(msg)) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
    console.warn(`Firestore list ${path} notice:`, err);
    return [];
  }
}

export function subscribeAbonnementsOnline(
  onList: (payments: SubscriptionPayment[]) => void
): () => void {
  return subscribeFirestoreCollectionShared(
    COLLECTIONS.abonnements,
    { limitCount: 250 },
    (payload) => {
      const list = payload.docs
        .map((d) => abonnementFromDoc(d, d.id))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      onList(list);
    },
    (err) => {
      console.warn('Firestore abonnements listener notice:', err);
    }
  );
}

export async function lookupReferenceOnline(
  rawRef: string
): Promise<{
  referenceCheck: ReferenceCheckResult;
  matchingAbonnements: SubscriptionPayment[];
}> {
  const referenceCheck = await checkReferenceUsedOnline(rawRef);
  let matchingAbonnements: SubscriptionPayment[] = [];
  try {
    if (!isFirebaseAdminSignedIn()) {
      return { referenceCheck, matchingAbonnements: [] };
    }
    const norm = normalizeRefKey(rawRef);
    const snap = await getDocs(collection(firestoreDb, COLLECTIONS.abonnements));
    matchingAbonnements = snap.docs
      .map((d) => abonnementFromDoc(d.data() as Record<string, unknown>, d.id))
      .filter((p) => normalizeRefKey(p.transactionRef) === norm);
  } catch {
    matchingAbonnements = [];
  }
  return { referenceCheck, matchingAbonnements };
}

export async function createBlockedAttemptOnline(attempt: BlockedAttemptRecord): Promise<void> {
  const safeId = toValidId(attempt.id, 'blk');
  await createPublicDocWithServerTimestamps(COLLECTIONS.tentativesBloquees, safeId, {
    id: safeId,
    userId: attempt.userId ? String(attempt.userId).slice(0, 128) : undefined,
    userName: String(attempt.userName || 'Utilisateur').slice(0, 160),
    userPhone: String(attempt.userPhone || '').slice(0, 40),
    accountCategory: attempt.accountCategory,
    operator: String(attempt.operator || 'M-Pesa').slice(0, 40),
    transactionRef: String(attempt.transactionRef || '').slice(0, 80),
    paidAmountCdf: typeof attempt.paidAmountCdf === 'number' ? Math.round(attempt.paidAmountCdf) : undefined,
    recipientPhone: attempt.recipientPhone ? String(attempt.recipientPhone).slice(0, 40) : undefined,
    reasonCode: attempt.reasonCode,
    detail: String(attempt.detail || 'Tentative de fraude bloquée').slice(0, 600),
    reviewed: false,
    createdAtIso: attempt.createdAt || new Date().toISOString(),
  });
}

function blockedAttemptFromDoc(d: Record<string, unknown>, id: string): BlockedAttemptRecord {
  return {
    id,
    userId: d.userId ? String(d.userId) : undefined,
    userName: String(d.userName || 'Utilisateur'),
    userPhone: String(d.userPhone || ''),
    accountCategory: d.accountCategory as BlockedAttemptRecord['accountCategory'],
    operator: String(d.operator || ''),
    transactionRef: String(d.transactionRef || ''),
    paidAmountCdf: typeof d.paidAmountCdf === 'number' ? d.paidAmountCdf : undefined,
    recipientPhone: d.recipientPhone ? String(d.recipientPhone) : undefined,
    reasonCode: (d.reasonCode as BlockedAttemptRecord['reasonCode']) || 'PIRACY_ATTEMPT',
    detail: String(d.detail || ''),
    reviewed: Boolean(d.reviewed),
    createdAt: typeof d.createdAtIso === 'string' ? d.createdAtIso : timestampToIso(d.createdAt),
  };
}

export function subscribeBlockedAttemptsOnline(
  onList: (attempts: BlockedAttemptRecord[]) => void
): () => void {
  return subscribeFirestoreCollectionShared(
    COLLECTIONS.tentativesBloquees,
    { limitCount: 250 },
    (payload) => {
      const list = payload.docs
        .map((d) => blockedAttemptFromDoc(d, d.id))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      onList(list);
    },
    (err) => {
      console.warn('Firestore tentatives_bloquees listener notice:', err);
    }
  );
}

export async function markBlockedAttemptReviewedOnline(attemptId: string): Promise<void> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return;
  const safeId = toValidId(attemptId, 'blk');
  const docRef = doc(firestoreDb, COLLECTIONS.tentativesBloquees, safeId);
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    await updateDoc(docRef, {
      reviewed: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COLLECTIONS.tentativesBloquees}/${safeId}`);
  }
}

function paiementRecuFromDoc(data: Record<string, unknown>, id: string): PaiementRecu {
  const refTx = String(data.referenceTransaction || data.transactionRef || data.reference || '');
  const amt = Number(data.montant ?? data.amountCdf) || 0;
  const op = String(data.operateur || data.operator || 'M-Pesa');
  const payPhone = data.telephonePaiement
    ? String(data.telephonePaiement)
    : data.numeroPayeur
      ? String(data.numeroPayeur)
      : data.senderPhone
        ? String(data.senderPhone)
        : undefined;
  const insPhone = data.telephoneInscription ? String(data.telephoneInscription) : undefined;
  const created = data.createdAt ? timestampToIso(data.createdAt) : new Date().toISOString();
  return {
    id,
    operator: op,
    operateur: op,
    transactionRef: refTx,
    referenceTransaction: refTx || undefined,
    reference: refTx || undefined,
    amountCdf: amt,
    montant: amt,
    senderPhone: payPhone,
    numeroPayeur: payPhone,
    telephonePaiement: payPhone,
    telephoneInscription: insPhone,
    senderName: data.senderName ? String(data.senderName) : data.nomExpert ? String(data.nomExpert) : undefined,
    nomExpert: data.nomExpert ? String(data.nomExpert) : undefined,
    expertId: data.expertId ? String(data.expertId) : undefined,
    abonnementId: data.abonnementId ? String(data.abonnementId) : data.matchedAbonnementId ? String(data.matchedAbonnementId) : undefined,
    matchedAbonnementId: data.matchedAbonnementId ? String(data.matchedAbonnementId) : data.abonnementId ? String(data.abonnementId) : undefined,
    recipientPhone: data.recipientPhone ? String(data.recipientPhone) : undefined,
    receivedAtIso: String(data.receivedAtIso || data.dateValidation || created),
    dateValidation: data.dateValidation ? String(data.dateValidation) : undefined,
    rawSmsText: data.rawSmsText ? String(data.rawSmsText) : data.rawMessage ? String(data.rawMessage) : undefined,
    rawMessage: data.rawMessage ? String(data.rawMessage) : undefined,
    source: (data.source as PaiementRecu['source']) || 'SMS_WEBHOOK',
    createdAt: created,
  };
}

export async function fetchPaiementsRecusOnline(): Promise<PaiementRecu[]> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return [];
  try {
    const snap = await getDocs(collection(firestoreDb, COLLECTIONS.paiementsRecus));
    return snap.docs
      .map((d) => paiementRecuFromDoc(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/permission/i.test(msg) || /insufficient/i.test(msg)) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.paiementsRecus);
    }
    console.warn(`Firestore list ${COLLECTIONS.paiementsRecus} notice:`, err);
    return [];
  }
}

export function subscribePaiementsRecusOnline(onList: (items: PaiementRecu[]) => void): () => void {
  return subscribeFirestoreCollectionShared(
    COLLECTIONS.paiementsRecus,
    { limitCount: 250 },
    (payload) => {
      const list = payload.docs
        .map((data) => paiementRecuFromDoc(data, data.id))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      onList(list);
    },
    (err) => {
      console.warn('paiements_recus snapshot notice:', err);
    }
  );
}

export async function savePaiementRecuOnline(item: PaiementRecu): Promise<void> {
  const safeId = toValidId(item.id, 'sms');
  const nowIso = new Date().toISOString();
  const refTx = item.referenceTransaction || item.transactionRef || item.reference || '';
  const payPhone = item.telephonePaiement || item.numeroPayeur || item.senderPhone || undefined;
  const amt = Number(item.montant ?? item.amountCdf) || 0;
  const op = item.operateur || item.operator || 'M-Pesa';
  await upsertDocWithServerTimestamps(COLLECTIONS.paiementsRecus, safeId, {
    ...item,
    id: safeId,
    operator: op,
    operateur: op,
    transactionRef: refTx,
    referenceTransaction: refTx || undefined,
    reference: refTx || undefined,
    amountCdf: amt,
    montant: amt,
    senderPhone: payPhone,
    numeroPayeur: payPhone,
    telephonePaiement: payPhone,
    receivedAtIso: item.receivedAtIso || item.dateValidation || nowIso,
    dateValidation: item.dateValidation || (item.source === 'validation_manuelle_admin' ? nowIso : undefined),
  });
}

export async function fetchReclamationsOnline(): Promise<ReclamationRecord[]> {
  const hasFsAdmin = await ensureAdminFirestoreOrServerSession();
  if (!hasFsAdmin) return [];
  try {
    const snap = await getDocs(collection(firestoreDb, COLLECTIONS.reclamations));
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          providerId: String(data.providerId || ''),
          providerName: String(data.providerName || ''),
          providerPhone: data.providerPhone ? String(data.providerPhone) : undefined,
          transactionRef: String(data.transactionRef || ''),
          operator: String(data.operator || 'M-Pesa'),
          amountCdf: Number(data.amountCdf) || 0,
          proofDataUrl: data.proofDataUrl ? String(data.proofDataUrl) : undefined,
          subscriberName: data.subscriberName ? String(data.subscriberName) : undefined,
          submissionDate: String(data.submissionDate || timestampToIso(data.createdAt)),
          verdict: (data.verdict as any) || 'ROUGE',
          adminVerdictNote: data.adminVerdictNote ? String(data.adminVerdictNote) : undefined,
          reviewed: Boolean(data.reviewed),
          approved: Boolean(data.approved),
          createdAt: timestampToIso(data.createdAt),
          updatedAt: data.updatedAt ? timestampToIso(data.updatedAt) : undefined,
        };
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/permission/i.test(msg) || /insufficient/i.test(msg)) {
      handleFirestoreError(err, OperationType.LIST, COLLECTIONS.reclamations);
    }
    console.warn(`Firestore list ${COLLECTIONS.reclamations} notice:`, err);
    return [];
  }
}

export async function saveReclamationOnline(rec: ReclamationRecord): Promise<void> {
  const safeId = toValidId(rec.id, 'rec');
  await upsertDocWithServerTimestamps(COLLECTIONS.reclamations, safeId, {
    ...rec,
    id: safeId,
    submissionDate: rec.submissionDate || new Date().toISOString(),
  });
}

export function subscribeReclamationsOnline(onList: (items: ReclamationRecord[]) => void): () => void {
  return subscribeFirestoreCollectionShared(
    COLLECTIONS.reclamations,
    { limitCount: 250 },
    (payload) => {
      const list = payload.docs
        .map((data) => ({
          id: data.id,
          providerId: String(data.providerId || ''),
          providerName: String(data.providerName || ''),
          providerPhone: data.providerPhone ? String(data.providerPhone) : undefined,
          transactionRef: String(data.transactionRef || ''),
          operator: String(data.operator || 'M-Pesa'),
          amountCdf: Number(data.amountCdf) || 0,
          proofDataUrl: data.proofDataUrl ? String(data.proofDataUrl) : undefined,
          subscriberName: data.subscriberName ? String(data.subscriberName) : undefined,
          submissionDate: String(data.submissionDate || timestampToIso(data.createdAt)),
          verdict: (data.verdict as any) || 'ROUGE',
          adminVerdictNote: data.adminVerdictNote ? String(data.adminVerdictNote) : undefined,
          reviewed: Boolean(data.reviewed),
          approved: Boolean(data.approved),
          createdAt: timestampToIso(data.createdAt),
          updatedAt: data.updatedAt ? timestampToIso(data.updatedAt) : undefined,
        }))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      onList(list);
    },
    (err) => {
      console.warn('reclamations snapshot notice:', err);
    }
  );
}

export async function runRealFirebaseVerificationOnline(): Promise<ControlCenterVerificationReport> {
  const checkedAt = new Date().toISOString();
  const checkedAtHeure = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Africa/Kinshasa',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date());

  const checks: ControlCenterCheckItem[] = [];
  let firebaseProjectId = '';
  let firestoreDatabaseId = 'NON_DEFINIE';

  // 1. Contrôles serveur réels (session Boss, config Firebase, firestore.rules, base serveur, stockage médias Cloudinary)
  try {
    const serverRes = await api.adminVerifyFirebaseServer();
    firebaseProjectId = serverRes.firebaseProjectId || '';
    firestoreDatabaseId = serverRes.firestoreDatabaseId || 'NON_DEFINIE';
    if (Array.isArray(serverRes.checks)) {
      checks.push(...serverRes.checks);
    }
  } catch (err) {
    checks.push({
      id: 'server_boss_session',
      label: 'Vérification serveur & session Boss',
      category: 'SESSION',
      status: 'ECHEC',
      summary: 'Échec de l’appel serveur /api/admin/control-center/verify-firebase.',
      reason: err instanceof Error ? err.message : 'Erreur réseau ou session Boss invalide',
      checkedAt,
    });
  }

  // 2. Session Firebase Auth côté navigateur
  await waitForFirebaseAuthReady().catch(() => {});
  const fbUser = firebaseAuth.currentUser;
  const fbIsBoss = isFirebaseAdminSignedIn();
  checks.push(
    fbIsBoss
      ? {
          id: 'firebase_auth_boss',
          label: 'Session Firebase Auth (Boss)',
          category: 'SESSION',
          status: 'REUSSI',
          summary: `Connecté sur Firebase Auth (${fbUser?.email || ADMIN_FOUNDER_EMAIL})`,
          detail: `UID : ${fbUser?.uid || ADMIN_FOUNDER_UID}`,
          checkedAt,
        }
      : {
          id: 'firebase_auth_boss',
          label: 'Session Firebase Auth (Boss)',
          category: 'SESSION',
          status: 'NON_VERIFIE',
          summary: fbUser
            ? `Session Firebase Auth non-Boss (${fbUser.email || fbUser.uid})`
            : 'Non connecté à Firebase Auth dans ce navigateur (session serveur Boss active).',
          reason:
            'Les lectures publiques Firestore fonctionnent, mais l’écriture/lecture des collections privées Boss (sauvegardes_admin, paiements) nécessite une connexion Google Firebase Boss.',
          checkedAt,
        }
  );

  // 3. Connexion réelle Firestore (lecture directe serveur, sans cache)
  const connT0 = Date.now();
  try {
    const pingPromise = getDocFromServer(doc(firestoreDb, 'test', 'connection'));
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Délai dépassé (8s) lors de la connexion à Firestore')), 8000)
    );
    const snap = await Promise.race([pingPromise, timeoutPromise]);
    const latencyMs = Date.now() - connT0;
    checks.push({
      id: 'firestore_live_connection',
      label: 'Connexion Firestore en direct',
      category: 'CONNEXION',
      status: 'REUSSI',
      summary: `Connexion Firestore active (${latencyMs} ms)`,
      detail: snap.exists()
        ? 'Lecture directe serveur réussie sur test/connection.'
        : 'Serveur Firestore joint en direct (test/connection vérifié sans erreur réseau).',
      latencyMs,
      checkedAt,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    checks.push({
      id: 'firestore_live_connection',
      label: 'Connexion Firestore en direct',
      category: 'CONNEXION',
      status: 'ECHEC',
      summary: 'Connexion directe au serveur Firestore échouée.',
      reason: msg,
      latencyMs: Date.now() - connT0,
      checkedAt,
    });
  }

  // 4. Lecture réelle des collections critiques Firestore
  const criticalCollections: Array<{ name: string; label: string; bossOnly: boolean }> = [
    { name: COLLECTIONS.publicites, label: 'publicites', bossOnly: false },
    { name: COLLECTIONS.experts, label: 'experts', bossOnly: false },
    { name: COLLECTIONS.produits, label: 'produits_marche', bossOnly: false },
    { name: COLLECTIONS.utilisateurs, label: 'utilisateurs', bossOnly: true },
    { name: COLLECTIONS.paiementsRecus, label: 'paiements_recus', bossOnly: true },
    { name: 'sauvegardes_admin', label: 'sauvegardes_admin', bossOnly: true },
  ];

  const colT0 = Date.now();
  const okCols: string[] = [];
  const failedCols: string[] = [];
  const skippedBossCols: string[] = [];

  for (const col of criticalCollections) {
    try {
      const q =
        !fbIsBoss && col.name === COLLECTIONS.produits
          ? query(
              collection(firestoreDb, col.name),
              where('inStock', '==', true),
              where('visible', '==', true),
              where('statut', '==', 'approuve'),
              limit(5)
            )
          : !fbIsBoss && col.name === COLLECTIONS.publicites
            ? query(collection(firestoreDb, col.name), where('status', '==', 'ACTIVE'), limit(5))
            : !fbIsBoss && col.name === COLLECTIONS.experts
              ? query(collection(firestoreDb, col.name), where('subscriptionStatus', '==', 'ACTIF'), limit(5))
              : query(collection(firestoreDb, col.name), limit(5));
      const snap = await Promise.race([
        getDocsFromServer(q),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 7000)),
      ]);
      okCols.push(`${col.label} (${snap.size} lu${snap.size > 1 ? 's' : ''})`);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const rawMsg = err instanceof Error ? err.message : String(err);
      if (col.bossOnly && !fbIsBoss && (code === 'permission-denied' || /permission/i.test(rawMsg))) {
        skippedBossCols.push(`${col.label} (protégée par règles Boss — Firebase Auth Boss requis)`);
      } else {
        failedCols.push(`${col.label} (${code || rawMsg})`);
      }
    }
  }

  const colLatency = Date.now() - colT0;
  if (failedCols.length > 0) {
    checks.push({
      id: 'firestore_critical_collections',
      label: 'Lecture des collections critiques Firestore',
      category: 'COLLECTIONS',
      status: 'ECHEC',
      summary: `${okCols.length}/${criticalCollections.length} lues · ${failedCols.length} en erreur`,
      detail: okCols.length > 0 ? `Lues : ${okCols.join(', ')}` : undefined,
      reason: failedCols.join(' · '),
      latencyMs: colLatency,
      checkedAt,
    });
  } else if (skippedBossCols.length > 0) {
    checks.push({
      id: 'firestore_critical_collections',
      label: 'Lecture des collections critiques Firestore',
      category: 'COLLECTIONS',
      status: 'NON_VERIFIE',
      summary: `${okCols.length}/${criticalCollections.length} collections publiques lues · ${skippedBossCols.length} collection(s) privée(s) non vérifiée(s)`,
      detail: `Lues : ${okCols.join(', ')}`,
      reason: skippedBossCols.join(' · '),
      latencyMs: colLatency,
      checkedAt,
    });
  } else {
    checks.push({
      id: 'firestore_critical_collections',
      label: 'Lecture des collections critiques Firestore',
      category: 'COLLECTIONS',
      status: 'REUSSI',
      summary: `${okCols.length}/${criticalCollections.length} collections critiques lues en direct`,
      detail: okCols.join(' · '),
      latencyMs: colLatency,
      checkedAt,
    });
  }

  const passedCount = checks.filter((c) => c.status === 'REUSSI').length;
  const failedCount = checks.filter((c) => c.status === 'ECHEC').length;
  const unverifiedCount = checks.filter((c) => c.status === 'NON_VERIFIE').length;
  const totalCount = checks.length;
  const percentVerified = totalCount > 0 ? Math.round((passedCount / totalCount) * 100) : 0;

  let overallStatus: ControlCenterVerificationReport['overallStatus'] = 'NON_VERIFIE';
  if (totalCount === 0) {
    overallStatus = 'NON_VERIFIE';
  } else if (failedCount > 0) {
    overallStatus = 'ECHEC';
  } else if (unverifiedCount > 0) {
    overallStatus = 'PARTIEL';
  } else if (passedCount === totalCount) {
    overallStatus = 'VERIFIE';
  }

  return {
    checkedAt,
    checkedAtHeure,
    overallStatus,
    passedCount,
    failedCount,
    unverifiedCount,
    totalCount,
    percentVerified,
    checks,
    firebaseProjectId,
    firestoreDatabaseId,
  };
}

export async function verifyFirebaseCollectionsReadyOnline(): Promise<ControlCenterVerificationReport> {
  return runRealFirebaseVerificationOnline();
}

export async function syncFullCatalogToFirestoreVerified(payload: {
  billboardAds: BillboardAd[];
  partners: PartnerItem[];
  providers: ExpertProfile[];
  materials: MaterialItem[];
  users?: UserAccount[];
  quotes?: QuoteRequest[];
  sosAlerts?: SosAlert[];
  preSyncBackupFilename?: string;
  preSyncBackupVerified: boolean;
}): Promise<FirebaseSyncExecutionReport> {
  const executedAt = new Date().toISOString();
  const executedAtHeure = formatHeureCongo();

  await waitForFirebaseAuthReady().catch(() => {});
  const hasFirebaseBossAuth = isFirebaseAdminSignedIn();
  if (!hasFirebaseBossAuth) {
    return {
      ok: false,
      executedAt,
      executedAtHeure,
      preSyncBackupFilename: payload.preSyncBackupFilename,
      preSyncBackupVerified: payload.preSyncBackupVerified,
      totalAttempted: 0,
      totalWritten: 0,
      totalFailed: 0,
      collections: [],
      errors: [
        'Session Firebase Auth Boss absente dans ce navigateur. Aucune écriture effectuée vers Firebase (zéro faux succès). Connectez le compte Google Boss ou relancez après connexion Firebase.',
      ],
      summaryMessage:
        'Synchronisation bloquée : aucune session Firebase Auth Boss active (0 document écrit, sauvegarde préalable conservée).',
    };
  }

  const results: FirebaseSyncCollectionResult[] = [];
  const globalErrors: string[] = [];

  const runBatch = async <T>(
    collectionName: string,
    label: string,
    items: T[],
    writer: (item: T) => Promise<void>
  ): Promise<void> => {
    const colResult: FirebaseSyncCollectionResult = {
      collection: collectionName,
      label,
      attempted: items.length,
      written: 0,
      failed: 0,
      verifiedReadable: false,
      errors: [],
    };
    for (const item of items) {
      try {
        await writer(item);
        colResult.written += 1;
      } catch (err) {
        colResult.failed += 1;
        const msg = err instanceof Error ? err.message : String(err);
        if (colResult.errors.length < 5) colResult.errors.push(msg);
      }
    }
    try {
      const verifySnap = await getDocsFromServer(query(collection(firestoreDb, collectionName), limit(1)));
      colResult.verifiedReadable = verifySnap.size > 0 || items.length === 0;
    } catch (err) {
      colResult.verifiedReadable = false;
      const msg = err instanceof Error ? err.message : String(err);
      colResult.errors.push(`Relecture post-synchro échouée : ${msg}`);
    }
    if (colResult.errors.length > 0) {
      globalErrors.push(`${label} : ${colResult.errors[0]}`);
    }
    results.push(colResult);
  };

  // Écriture non destructive (fusion uniquement, aucune suppression silencieuse)
  await runBatch(COLLECTIONS.publicites, 'Publicités actives', payload.billboardAds, async (ad) => {
    await publishBillboardAdOnline(ad, { requireGoogleAuth: false });
  });

  await runBatch(COLLECTIONS.partenaires, 'Partenaires officiels', payload.partners, async (partner) => {
    await publishPartnerOnline(partner, { requireGoogleAuth: false });
  });

  await runBatch(COLLECTIONS.experts, 'Prestataires / Experts', payload.providers, async (prov) => {
    await publishProviderAndSubscriberOnline(prov, { requireGoogleAuth: false });
  });

  await runBatch(COLLECTIONS.produits, 'Produits du Marché', payload.materials, async (mat) => {
    await publishMaterialOnline(mat, { requireGoogleAuth: false });
  });

  // Exclure les comptes Admin ET les 27 profils seed/fictifs pour empêcher toute réinjection dans utilisateurs/
  const nonAdminRealUsers = (payload.users || []).filter(
    (u) => u && u.role !== 'ADMIN' && !isSeedDemoUserForFirestore(u)
  );
  await runBatch(COLLECTIONS.utilisateurs, 'Membres réels (hors Admin et seed)', nonAdminRealUsers, async (u) => {
    const safeId = toValidId(u.id, 'usr');
    await upsertDocWithServerTimestamps(COLLECTIONS.utilisateurs, safeId, {
      id: safeId,
      matricule: u.matricule ? u.matricule.slice(0, 60) : undefined,
      name: (u.name || 'Membre').slice(0, 160),
      phone: (u.phone || '+243000000000').slice(0, 40),
      email: u.email ? u.email.slice(0, 160) : undefined,
      role: u.role,
      province: (u.province || 'Kinshasa').slice(0, 80),
      commune: (u.commune || 'Gombe').slice(0, 80),
      quartier: u.quartier ? u.quartier.slice(0, 100) : undefined,
      avenue: u.avenue ? u.avenue.slice(0, 120) : undefined,
      parcelNumber: u.parcelNumber ? u.parcelNumber.slice(0, 40) : undefined,
      status: u.suspended ? 'BLOQUÉ' : 'ACTIF',
    });
  });

  await runBatch(COLLECTIONS.demandes, 'Demandes & Devis', payload.quotes || [], async (q) => {
    const safeId = toValidId(q.id, 'dem');
    await upsertDocWithServerTimestamps(COLLECTIONS.demandes, safeId, {
      id: safeId,
      requestType: q.destinationText ? 'COURSE' : 'DEVIS',
      clientName: (q.clientName || 'Client').slice(0, 140),
      clientPhone: q.clientPhone ? q.clientPhone.slice(0, 40) : undefined,
      providerId: q.providerId ? q.providerId.slice(0, 128) : undefined,
      providerName: q.providerName ? q.providerName.slice(0, 160) : undefined,
      serviceLabel: (q.service || 'Service').slice(0, 180),
      commune: (q.commune || 'Gombe').slice(0, 80),
      destinationText: q.destinationText ? q.destinationText.slice(0, 240) : undefined,
      estimatedPriceCdf: q.estimatedPriceCdf,
      etaMinutes: q.etaMinutes,
      gpsLat: q.gpsLat,
      gpsLng: q.gpsLng,
      details: (q.details || '').slice(0, 1200),
      status:
        q.status === 'Terminée'
          ? 'TERMINEE'
          : q.status === 'Acceptée'
            ? 'ACCEPTEE'
            : q.status === 'Refusée'
              ? 'ANNULEE'
              : 'EN_ATTENTE',
    });
  });

  await runBatch(COLLECTIONS.alertesSos, 'Alertes SOS', payload.sosAlerts || [], async (s) => {
    const safeId = toValidId(s.id, 'sos');
    await upsertDocWithServerTimestamps(COLLECTIONS.alertesSos, safeId, {
      id: safeId,
      reporterId: s.userId ? s.userId.slice(0, 128) : undefined,
      reporterName: (s.userName || 'Utilisateur').slice(0, 160),
      reporterPhone: s.userPhone ? s.userPhone.slice(0, 40) : undefined,
      reporterMatricule: s.userMatricule ? s.userMatricule.slice(0, 60) : undefined,
      accountType: 'CLIENT',
      commune: (s.commune || 'Gombe').slice(0, 80),
      quartier: s.quartier ? s.quartier.slice(0, 100) : undefined,
      avenue: s.avenue ? s.avenue.slice(0, 140) : undefined,
      gpsLat: typeof s.gpsLat === 'number' ? s.gpsLat : undefined,
      gpsLng: typeof s.gpsLng === 'number' ? s.gpsLng : undefined,
      mapsUrl: s.mapsLink ? s.mapsLink.slice(0, 300) : undefined,
      note: (s.reason || '').slice(0, 600),
      status: s.status === 'RÉSOLU' ? 'RÉSOLU' : s.status === 'EN COURS' ? 'PRIS EN CHARGE' : 'NOUVEAU',
    });
  });

  await runBatch(
    COLLECTIONS.parametres,
    'Configuration site',
    [{ version_site: APP_SITE_VERSION, temps_veille_secondes: DEFAULT_VEILLE_SECONDS }],
    async (cfg) => {
      await saveRuntimeConfigOnline(cfg, { requireGoogleAuth: false });
    }
  );

  const totalAttempted = results.reduce((sum, r) => sum + r.attempted, 0);
  const totalWritten = results.reduce((sum, r) => sum + r.written, 0);
  const totalFailed = results.reduce((sum, r) => sum + r.failed, 0);
  const ok = totalFailed === 0 && globalErrors.length === 0;

  return {
    ok,
    executedAt,
    executedAtHeure,
    preSyncBackupFilename: payload.preSyncBackupFilename,
    preSyncBackupVerified: payload.preSyncBackupVerified,
    totalAttempted,
    totalWritten,
    totalFailed,
    collections: results,
    errors: globalErrors,
    summaryMessage: ok
      ? `Synchronisation Firebase réussie (${executedAtHeure}) : ${totalWritten}/${totalAttempted} document(s) écrits et relus, 0 échec.`
      : `Synchronisation terminée avec erreurs (${executedAtHeure}) : ${totalWritten}/${totalAttempted} écrits, ${totalFailed} échec(s).`,
  };
}

export async function saveIdentityVerificationOnline(
  record: IdentityVerificationRecord
): Promise<void> {
  const safeId = toValidId(record.id, 'idv');
  try {
    const shrunkId = await shrinkImageDataUrlIfNeeded(record.idDocPhotoUrl, 450_000);
    const shrunkDip = record.diplomaDocUrl ? await shrinkImageDataUrlIfNeeded(record.diplomaDocUrl, 450_000) : undefined;
    await createPublicDocWithServerTimestamps(COLLECTIONS.verificationsIdentite, safeId, {
      ...record,
      id: safeId,
      idDocPhotoUrl: shrunkId || record.idDocPhotoUrl.slice(0, 450_000),
      ...(shrunkDip ? { diplomaDocUrl: shrunkDip } : {}),
    });
  } catch (err) {
    console.warn('saveIdentityVerificationOnline notice:', err);
  }
}

export async function syncBossHierarchyRecordsOnline(params: {
  posts?: StaffPostRecord[];
  dossiers?: EmployeeDossier[];
  reports?: HierarchyReportRecord[];
  payments?: EmployeePaymentRecord[];
  delegatedAuth?: PatronDelegatedAuth;
  securityAlerts?: PatronSecurityAlert[];
}): Promise<void> {
  if (!isFirebaseAdminSignedIn()) return;
  try {
    if (params.delegatedAuth) {
      await upsertDocWithServerTimestamps(COLLECTIONS.autorisationsPatron, 'default', {
        ...params.delegatedAuth,
        id: 'default',
      });
    }
    if (Array.isArray(params.posts)) {
      for (const post of params.posts.slice(0, 40)) {
        await upsertDocWithServerTimestamps(COLLECTIONS.postesNayopro, post.id, { ...post });
      }
    }
    if (Array.isArray(params.dossiers)) {
      for (const dos of params.dossiers.slice(0, 40)) {
        await upsertDocWithServerTimestamps(COLLECTIONS.dossiersEmployes, dos.id, {
          id: dos.id,
          postId: dos.postId,
          fullName: dos.fullName,
          roleCode: dos.roleCode,
          educationLevel: dos.educationLevel,
          status: dos.status,
        });
      }
    }
    if (Array.isArray(params.reports)) {
      for (const rep of params.reports.slice(0, 40)) {
        await upsertDocWithServerTimestamps(COLLECTIONS.rapportsHierarchie, rep.id, {
          id: rep.id,
          authorDossierId: rep.authorDossierId,
          authorRoleCode: rep.authorRoleCode,
          targetRoleCode: rep.targetRoleCode,
          title: rep.title,
          summary: rep.summary.slice(0, 3500),
          status: rep.status,
        });
      }
    }
    if (Array.isArray(params.payments)) {
      for (const pay of params.payments.slice(0, 40)) {
        await upsertDocWithServerTimestamps(COLLECTIONS.paiementsEmployes, pay.id, {
          id: pay.id,
          dossierId: pay.dossierId,
          amountCdf: pay.amountCdf,
          motif: pay.motif,
          mode: pay.mode,
          proofOrReference: pay.proofOrReference,
        });
      }
    }
    if (Array.isArray(params.securityAlerts)) {
      for (const al of params.securityAlerts.slice(0, 30)) {
        await upsertDocWithServerTimestamps(COLLECTIONS.alertesSecuritePatron, al.id, {
          id: al.id,
          actorName: al.actorName,
          actorRoleCode: al.actorRoleCode,
          attemptedAction: al.attemptedAction,
          severity: al.severity,
          acknowledged: al.acknowledged,
        });
      }
    }
  } catch (err) {
    console.warn('syncBossHierarchyRecordsOnline notice:', err);
  }
}

export async function syncTestAccountInFirestoreOnline(params: {
  userId?: string;
  matricule?: string;
  email?: string;
  phone?: string;
  newCode?: string;
  unblock?: boolean;
  role?: string;
  status?: string;
  tableNumber?: string;
  formulaId?: string;
  allowInteractiveAuth?: boolean;
}): Promise<{
  synced: boolean;
  docId?: string;
  exactMatricule?: string;
  verifiedCodeSecret?: string;
  error?: string;
}> {
  await waitForFirebaseAuthReady();
  if (!isFirebaseAdminSignedIn()) {
    if (params.allowInteractiveAuth === false) {
      return {
        synced: false,
        error: `Connexion Google Admin (${ADMIN_FOUNDER_EMAIL}) requise pour enregistrer dans Firestore.`,
      };
    }
    try {
      await ensureAdminFirebaseSession({
        interactive: true,
        preferPopupImmediately: false,
        forceTokenRefresh: true,
      });
    } catch (authErr) {
      return {
        synced: false,
        error:
          authErr instanceof Error
            ? authErr.message
            : `Connexion Google Admin (${ADMIN_FOUNDER_EMAIL}) requise pour enregistrer dans Firestore.`,
      };
    }
  }

  try {
    await ensureFreshFirebaseAdminToken({
      interactive: params.allowInteractiveAuth !== false,
    });
  } catch (tokErr) {
    return {
      synced: false,
      error:
        tokErr instanceof Error
          ? tokErr.message
          : 'Session Firebase Admin expirée. Reconnectez Google Admin.',
    };
  }

  const cleanMatricule = (params.matricule || '')
    .replace(/[\u200B-\u200D\uFEFF\s]+/g, '')
    .toUpperCase();
  const cleanUserId = (params.userId || '').trim();
  const cleanEmail = (params.email || '').trim().toLowerCase();
  const cleanPhone = (params.phone || '').replace(/[\u200B-\u200D\uFEFF\s]+/g, '');
  const cleanCode = (params.newCode || '').replace(/\s+/g, '');
  if (cleanCode && !/^\d{4}$/.test(cleanCode)) {
    throw new Error('Le Code Secret doit contenir exactement 4 chiffres.');
  }

  try {
    let targetDocId = '';
    let existingData: Record<string, unknown> | null = null;

    if (cleanUserId && !cleanUserId.includes('/')) {
      const directSnap = await getDoc(doc(firestoreDb, 'users', cleanUserId));
      if (directSnap.exists()) {
        targetDocId = directSnap.id;
        existingData = directSnap.data() as Record<string, unknown>;
      }
    }

    if (!targetDocId && cleanMatricule) {
      const q = query(
        collection(firestoreDb, 'users'),
        where('matricule', '==', cleanMatricule),
        limit(1)
      );
      const qSnap = await getDocs(q);
      if (!qSnap.empty) {
        const first = qSnap.docs[0];
        targetDocId = first.id;
        existingData = first.data() as Record<string, unknown>;
      }
    }

    if (!targetDocId && cleanEmail && cleanEmail.includes('@')) {
      const qEmail = query(
        collection(firestoreDb, 'users'),
        where('email', '==', cleanEmail),
        limit(1)
      );
      const qSnap = await getDocs(qEmail);
      if (!qSnap.empty) {
        const first = qSnap.docs[0];
        targetDocId = first.id;
        existingData = first.data() as Record<string, unknown>;
      }
    }

    if (!targetDocId && cleanPhone.replace(/\D/g, '').length >= 8) {
      const phoneCandidates = Array.from(
        new Set([cleanPhone, cleanPhone.startsWith('+') ? cleanPhone.slice(1) : `+${cleanPhone}`])
      );
      for (const candidatePhone of phoneCandidates) {
        const qPhone = query(
          collection(firestoreDb, 'users'),
          where('telephone', '==', candidatePhone),
          limit(1)
        );
        const qSnap = await getDocs(qPhone);
        if (!qSnap.empty) {
          const first = qSnap.docs[0];
          targetDocId = first.id;
          existingData = first.data() as Record<string, unknown>;
          break;
        }
      }
    }

    if (!targetDocId || !existingData) {
      return {
        synced: false,
        error: 'Document utilisateur introuvable dans la collection Firestore users.',
      };
    }

    // Protection absolue du Compte Moteur Fondateur
    const existingEmail = String(existingData.email || '').trim().toLowerCase();
    const existingRole = String(existingData.role || '').trim().toUpperCase();
    if (
      targetDocId === 'usr-admin-owner' ||
      existingRole === 'ADMIN' ||
      existingRole === 'SUPER-ADMIN' ||
      existingRole === 'FONDATEUR' ||
      isFounderAdminEmail(existingEmail)
    ) {
      return { synced: false, error: 'Compte Moteur Fondateur protégé.' };
    }

    const patch: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (cleanCode) {
      patch.codeSecret = cleanCode;
    }
    if (params.unblock) {
      patch.status = params.status || 'ACTIF';
      patch.suspended = false;
    } else if (params.status) {
      patch.status = params.status;
    }
    if (params.role) {
      patch.role = params.role;
    }
    if (params.tableNumber) {
      patch.tableNumber = params.tableNumber;
    }
    if (params.formulaId) {
      patch.formulaId = params.formulaId;
    }

    const userDocRef = doc(firestoreDb, 'users', targetDocId);
    await updateDoc(userDocRef, patch);

    // Vérification immédiate depuis le serveur Firestore que codeSecret est bien enregistré
    const verifySnap = await getDocFromServer(userDocRef);
    const verifiedData = (verifySnap.data() || {}) as Record<string, unknown>;
    const verifiedCode = String(verifiedData.codeSecret || '').trim();
    if (cleanCode && verifiedCode !== cleanCode) {
      return {
        synced: false,
        docId: targetDocId,
        error: 'La vérification Firestore après écriture n’a pas confirmé le nouveau codeSecret.',
      };
    }

    const exactMatricule = String(verifiedData.matricule || existingData.matricule || cleanMatricule)
      .replace(/[\u200B-\u200D\uFEFF\s]+/g, '')
      .toUpperCase();
    return {
      synced: true,
      docId: targetDocId,
      exactMatricule,
      verifiedCodeSecret: verifiedCode || undefined,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err || '');
    console.warn('syncTestAccountInFirestoreOnline notice:', err);
    return {
      synced: false,
      error: rawMsg || 'Erreur lors de la mise à jour Firestore users.',
    };
  }
}

export { DEFAULT_CATEGORY_PRICING, DEFAULT_PAYMENT_NUMBERS };




