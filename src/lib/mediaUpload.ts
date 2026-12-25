// Shared media upload validation, conditional >10 Mo compression, resumable 3x retry engine,
// and single-video playback coordinator for Panneau Publicitaire & NAYOPRO media surfaces.

export const DEFAULT_NAYO_AD_IMAGE = '/icon-512.png';

export function resolveAdVisualImage(
  ad?: {
    title?: string;
    description?: string;
    nomSociete?: string;
    providerName?: string;
    visualKey?: string;
  } | null
): string {
  if (!ad) return 'https://images.unsplash.com/photo-1541888946425-d0fbb18f064f?auto=format&fit=crop&w=1200&q=80';
  const text = `${ad.title || ''} ${ad.description || ''} ${ad.nomSociete || ''} ${ad.providerName || ''} ${ad.visualKey || ''}`.toLowerCase();

  if (
    text.includes('patio') ||
    text.includes('restaurant') ||
    text.includes('grill') ||
    text.includes('café') ||
    text.includes('cafe') ||
    text.includes('terrasse') ||
    text.includes('repas') ||
    text.includes('food') ||
    text.includes('menu') ||
    text.includes('cuisine') ||
    text.includes('bar') ||
    text.includes('traiteur') ||
    text.includes('buffet')
  ) {
    return 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80';
  }
  if (
    text.includes('solaire') ||
    text.includes('panneau') ||
    text.includes('batterie') ||
    text.includes('onduleur') ||
    text.includes('électric') ||
    text.includes('elec') ||
    text.includes('snel') ||
    text.includes('énergie')
  ) {
    return 'https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=1200&q=80';
  }
  if (
    text.includes('bâtiment') ||
    text.includes('batiment') ||
    text.includes('construction') ||
    text.includes('maçon') ||
    text.includes('architecture') ||
    text.includes('chantier') ||
    text.includes('immeuble') ||
    text.includes('clé en main')
  ) {
    return 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1200&q=80';
  }
  if (
    text.includes('ciment') ||
    text.includes('fer') ||
    text.includes('béton') ||
    text.includes('beton') ||
    text.includes('matériaux') ||
    text.includes('materia') ||
    text.includes('sable') ||
    text.includes('gravier') ||
    text.includes('tôle')
  ) {
    return 'https://images.unsplash.com/photo-1541888946425-d0fbb18f064f?auto=format&fit=crop&w=1200&q=80';
  }
  if (
    text.includes('engin') ||
    text.includes('grue') ||
    text.includes('excavatrice') ||
    text.includes('camion') ||
    text.includes('location') ||
    text.includes('groupe') ||
    text.includes('matériel')
  ) {
    return 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1200&q=80';
  }
  if (
    text.includes('auto') ||
    text.includes('voiture') ||
    text.includes('moto') ||
    text.includes('garage') ||
    text.includes('véhicule') ||
    text.includes('transport')
  ) {
    return 'https://images.unsplash.com/photo-1486006920555-c77dce18193b?auto=format&fit=crop&w=1200&q=80';
  }
  if (
    text.includes('mode') ||
    text.includes('boutique') ||
    text.includes('habits') ||
    text.includes('vêtement') ||
    text.includes('chaussure') ||
    text.includes('électronique') ||
    text.includes('téléphone')
  ) {
    return 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1200&q=80';
  }
  return 'https://images.unsplash.com/photo-1541888946425-d0fbb18f064f?auto=format&fit=crop&w=1200&q=80';
}

export const MAX_PHOTO_BYTES = 100 * 1024 * 1024; // 100 Mo pour documents, CVs, factures et photos
export const COMPRESS_PHOTO_THRESHOLD_BYTES = 10 * 1024 * 1024; // 10 Mo
export const PHOTO_MAX_WIDTH_PX = 1600;
export const PHOTO_COMPRESSION_QUALITY = 0.85;
export const MAX_BILLBOARD_PHOTOS = 10;

export const MAX_VIDEO_BYTES = 500 * 1024 * 1024; // 500 Mo
export const COMPRESS_VIDEO_THRESHOLD_BYTES = 60 * 1024 * 1024; // 60 Mo
export const MAX_VIDEO_DURATION_SECONDS = 300; // 5 minutes

export const MAX_AUDIO_BYTES = 20 * 1024 * 1024; // 20 Mo
export const MAX_AUDIO_DURATION_SECONDS = 120; // 120 secondes

export const MAX_UPLOAD_RETRIES = 3;
export const UPLOAD_FAILED_CONNECTION_MESSAGE = 'Échec upload - Vérifie ta connexion - Réessaie';
export const MEDIA_UPLOAD_LIMIT_BANNER = 'Document/Photo max 100 Mo • Vidéo max 500 Mo • 5 min max';
export const MEDIA_ADDED_SUCCESS_MESSAGE = 'Média ajouté avec succès';
export const EXPECTED_STORAGE_BUCKET = 'nayopro-gratuit.firebasestorage.app';
export const STORAGE_BILLBOARD_FOLDER = 'panneau_publicitaire';

export const ALLOWED_PHOTO_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif']);
export const ALLOWED_VIDEO_EXTENSIONS = new Set(['mp4', 'mov', 'webm']);
export const ALLOWED_AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'ogg', 'webm', 'm4a', 'aac']);

export const BILLBOARD_FILE_INPUT_ACCEPT =
  '.jpg,.jpeg,.png,.webp,.mp4,.mov,.webm,image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm';

export const PHOTO_ONLY_INPUT_ACCEPT =
  '.jpg,.jpeg,.png,.webp,.gif,.heic,.heif,image/*';

export const AUDIO_ONLY_INPUT_ACCEPT =
  '.mp3,.wav,.ogg,.m4a,.aac,.webm,audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/aac,audio/webm';

export class UploadCancelledError extends Error {
  constructor(message = 'Upload annulé.') {
    super(message);
    this.name = 'UploadCancelledError';
  }
}

export type FirebaseStorageErrorCategory =
  | 'AUTH'
  | 'PERMISSION'
  | 'BUCKET'
  | 'NETWORK'
  | 'CANCELLED'
  | 'UNKNOWN';

export class ClassifiedUploadError extends Error {
  readonly category: FirebaseStorageErrorCategory;
  readonly isRetriable: boolean;
  readonly shouldFallbackToStarter: boolean;
  readonly rawCode?: string;

  constructor(options: {
    category: FirebaseStorageErrorCategory;
    message: string;
    isRetriable?: boolean;
    shouldFallbackToStarter?: boolean;
    rawCode?: string;
  }) {
    super(options.message);
    this.name = 'ClassifiedUploadError';
    this.category = options.category;
    this.isRetriable = Boolean(options.isRetriable);
    this.shouldFallbackToStarter = Boolean(options.shouldFallbackToStarter);
    this.rawCode = options.rawCode;
  }
}

export interface StorageErrorClassificationContext {
  bucketName?: string;
  folderName?: string;
  bytesTransferred?: number;
  isOnline?: boolean;
}

export function classifyStorageUploadError(
  err: unknown,
  context: StorageErrorClassificationContext = {}
): ClassifiedUploadError {
  if (err instanceof UploadCancelledError) {
    return new ClassifiedUploadError({
      category: 'CANCELLED',
      message: err.message,
      isRetriable: false,
      shouldFallbackToStarter: false,
    });
  }
  if (err instanceof ClassifiedUploadError) {
    return err;
  }

  const errObj = (err && typeof err === 'object' ? err : {}) as {
    code?: unknown;
    message?: unknown;
    status_?: unknown;
    httpStatus?: unknown;
    serverResponse?: unknown;
  };
  const rawCode = typeof errObj.code === 'string' ? errObj.code.toLowerCase().trim() : '';
  const rawMsg =
    err instanceof Error
      ? err.message
      : typeof errObj.message === 'string'
        ? errObj.message
        : String(err || '');
  const serverResp = typeof errObj.serverResponse === 'string' ? errObj.serverResponse : '';
  const combined = `${rawCode} ${rawMsg} ${serverResp}`.toLowerCase();
  const httpStatus =
    typeof errObj.httpStatus === 'number'
      ? errObj.httpStatus
      : typeof errObj.status_ === 'number'
        ? errObj.status_
        : undefined;

  const bucket = context.bucketName || EXPECTED_STORAGE_BUCKET;
  const folder = context.folderName || STORAGE_BILLBOARD_FOLDER;
  const isOnline =
    typeof context.isOnline === 'boolean'
      ? context.isOnline
      : typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
        ? navigator.onLine
        : true;
  const bytesTransferred = context.bytesTransferred ?? 0;

  if (rawCode === 'storage/canceled' || /upload annul|cancelled|canceled/.test(combined)) {
    return new ClassifiedUploadError({
      category: 'CANCELLED',
      message: 'Upload annulé.',
      isRetriable: false,
      shouldFallbackToStarter: false,
      rawCode,
    });
  }

  if (
    rawCode === 'storage/unauthenticated' ||
    rawCode.startsWith('auth/') ||
    httpStatus === 401 ||
    /authentification requise|session expir|session administrateur|compte google non autoris|non connecté|not authenticated|unauthenticated|popup-closed-by-user|popup-blocked|unauthorized-domain|token.*expir/.test(
      combined
    )
  ) {
    return new ClassifiedUploadError({
      category: 'AUTH',
      message: 'Session Administrateur requise pour envoyer ce média.',
      isRetriable: false,
      shouldFallbackToStarter: false,
      rawCode,
    });
  }

  if (
    rawCode === 'storage/unauthorized' ||
    httpStatus === 403 ||
    /permission-denied|permission denied|not authorized|accès refusé|access denied|insufficient permission|\b403\b|security rules|rules_version/.test(
      combined
    )
  ) {
    return new ClassifiedUploadError({
      category: 'PERMISSION',
      message: "Action impossible, vérifiez votre connexion ou contactez l'Admin.",
      isRetriable: false,
      shouldFallbackToStarter: true,
      rawCode,
    });
  }

  if (
    rawCode === 'storage/bucket-not-found' ||
    rawCode === 'storage/project-not-found' ||
    rawCode === 'storage/invalid-url' ||
    rawCode === 'storage/no-default-bucket' ||
    httpStatus === 404 ||
    /bucket-not-found|project-not-found|no default bucket|bucket introuvable|\b404\b|does not exist|cors|preflight|storage\/unknown|an unknown error occurred/.test(
      combined
    ) ||
    (rawCode === 'storage/retry-limit-exceeded' && isOnline && bytesTransferred === 0)
  ) {
    const hasReadableServerMsg =
      rawMsg &&
      !rawCode.startsWith('storage/') &&
      !/^\s*\{/.test(rawMsg) &&
      !/firebase|bucket-not-found|project-not-found|cors|preflight|an unknown error occurred/i.test(rawMsg);
    return new ClassifiedUploadError({
      category: 'BUCKET',
      message: hasReadableServerMsg ? rawMsg : 'Stockage média principal indisponible, réessayez.',
      isRetriable: false,
      shouldFallbackToStarter: true,
      rawCode,
    });
  }

  if (
    !isOnline ||
    rawCode === 'storage/retry-limit-exceeded' ||
    /failed to fetch|networkerror|err_internet_disconnected|err_network|etimedout|econnrefused|econnreset|connexion interrompue|offline/.test(
      combined
    )
  ) {
    return new ClassifiedUploadError({
      category: 'NETWORK',
      message: UPLOAD_FAILED_CONNECTION_MESSAGE,
      isRetriable: true,
      shouldFallbackToStarter: false,
      rawCode,
    });
  }

  return new ClassifiedUploadError({
    category: 'UNKNOWN',
    message: rawMsg && !/^\s*\{/.test(rawMsg) && !/\[.+\]/.test(rawMsg)
      ? rawMsg
      : 'Envoi média impossible, vérifiez votre connexion et réessayez.',
    isRetriable: true,
    shouldFallbackToStarter: isOnline && bytesTransferred === 0,
    rawCode,
  });
}

export interface DetectedMediaInfo {
  kind: 'PHOTO' | 'VIDEO' | 'AUDIO';
  ext: string;
  mimeType: string;
}

export function detectAudioKindAndMime(file: Pick<File, 'name' | 'type'>): DetectedMediaInfo | null {
  const ext = (file.name.split('.').pop() || '').toLowerCase().trim();
  const type = (file.type || '').toLowerCase().trim();

  if (
    ALLOWED_AUDIO_EXTENSIONS.has(ext) ||
    type === 'audio/mpeg' ||
    type === 'audio/mp3' ||
    type === 'audio/wav' ||
    type === 'audio/x-wav' ||
    type === 'audio/ogg' ||
    type === 'audio/mp4' ||
    type === 'audio/x-m4a' ||
    type === 'audio/aac' ||
    type === 'audio/webm' ||
    type.startsWith('audio/')
  ) {
    const resolvedExt = ALLOWED_AUDIO_EXTENSIONS.has(ext)
      ? ext
      : type.includes('wav')
        ? 'wav'
        : type.includes('ogg')
          ? 'ogg'
          : type.includes('webm')
            ? 'webm'
            : type.includes('mp4') || type.includes('m4a')
              ? 'm4a'
              : type.includes('aac')
                ? 'aac'
                : 'mp3';
    const mimeType =
      resolvedExt === 'wav'
        ? 'audio/wav'
        : resolvedExt === 'ogg'
          ? 'audio/ogg'
          : resolvedExt === 'webm'
            ? 'audio/webm'
            : resolvedExt === 'm4a'
              ? 'audio/mp4'
              : resolvedExt === 'aac'
                ? 'audio/aac'
                : 'audio/mpeg';
    return { kind: 'AUDIO', ext: resolvedExt, mimeType };
  }
  return null;
}

export function detectMediaKindAndMime(file: Pick<File, 'name' | 'type'>): DetectedMediaInfo | null {
  const ext = (file.name.split('.').pop() || '').toLowerCase().trim();
  const type = (file.type || '').toLowerCase().trim();

  if (
    type.startsWith('audio/') ||
    (ALLOWED_AUDIO_EXTENSIONS.has(ext) && ext !== 'webm') ||
    (ext === 'webm' && type.startsWith('audio/'))
  ) {
    return detectAudioKindAndMime(file);
  }

  if (
    ALLOWED_VIDEO_EXTENSIONS.has(ext) ||
    type === 'video/mp4' ||
    type === 'video/quicktime' ||
    type === 'video/webm'
  ) {
    const resolvedExt = ALLOWED_VIDEO_EXTENSIONS.has(ext)
      ? ext
      : type === 'video/quicktime'
        ? 'mov'
        : type === 'video/webm'
          ? 'webm'
          : 'mp4';
    const mimeType =
      resolvedExt === 'mov'
        ? 'video/quicktime'
        : resolvedExt === 'webm'
          ? 'video/webm'
          : 'video/mp4';
    return { kind: 'VIDEO', ext: resolvedExt, mimeType };
  }

  if (
    ALLOWED_PHOTO_EXTENSIONS.has(ext) ||
    type === 'image/jpeg' ||
    type === 'image/jpg' ||
    type === 'image/pjpeg' ||
    type === 'image/png' ||
    type === 'image/x-png' ||
    type === 'image/webp' ||
    type === 'image/gif' ||
    type === 'image/bmp' ||
    type === 'image/avif' ||
    type === 'image/heic' ||
    type === 'image/heif' ||
    type.startsWith('image/')
  ) {
    const resolvedExt = ALLOWED_PHOTO_EXTENSIONS.has(ext)
      ? ext
      : type.includes('png')
        ? 'png'
        : type.includes('webp')
          ? 'webp'
          : type.includes('gif')
            ? 'gif'
            : 'jpg';
    const mimeType =
      resolvedExt === 'png'
        ? 'image/png'
        : resolvedExt === 'webp'
          ? 'image/webp'
          : resolvedExt === 'gif'
            ? 'image/gif'
            : 'image/jpeg';
    return { kind: 'PHOTO', ext: resolvedExt, mimeType };
  }

  return null;
}

export function validatePhotoFile(
  file: Pick<File, 'name' | 'type' | 'size'>
): { ok: true; mimeType: string; ext: string } | { ok: false; error: string } {
  const detected = detectMediaKindAndMime(file);
  if (!detected || detected.kind !== 'PHOTO') {
    return {
      ok: false,
      error: `Format photo non supporté pour « ${file.name} ». Formats acceptés : JPG, PNG, WEBP.`,
    };
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return {
      ok: false,
      error: `Photo trop lourde (${(file.size / (1024 * 1024)).toFixed(1)} Mo). ${MEDIA_UPLOAD_LIMIT_BANNER}.`,
    };
  }
  return { ok: true, mimeType: detected.mimeType, ext: detected.ext };
}

export function validateVideoFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
  durationSeconds?: number
): { ok: true; mimeType: string; ext: string } | { ok: false; error: string } {
  const detected = detectMediaKindAndMime(file);
  if (!detected || detected.kind !== 'VIDEO') {
    return {
      ok: false,
      error: `Format vidéo non supporté pour « ${file.name} ». Formats acceptés : MP4, MOV, WEBM.`,
    };
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return {
      ok: false,
      error: `Vidéo trop lourde, max 5 min / 500 Mo (${(file.size / (1024 * 1024)).toFixed(1)} Mo).`,
    };
  }
  if (typeof durationSeconds === 'number' && durationSeconds > MAX_VIDEO_DURATION_SECONDS) {
    return {
      ok: false,
      error: `Vidéo trop longue, max 5 min / 500 Mo (${Math.round(durationSeconds)}s).`,
    };
  }
  return { ok: true, mimeType: detected.mimeType, ext: detected.ext };
}

export async function compressPhotoOver10MbBrowser(file: File): Promise<File> {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return file;
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Décodage image impossible.'));
      el.src = objectUrl;
    });

    const srcWidth = Math.max(1, img.naturalWidth || img.width || 1);
    const srcHeight = Math.max(1, img.naturalHeight || img.height || 1);
    const scale = srcWidth > PHOTO_MAX_WIDTH_PX ? PHOTO_MAX_WIDTH_PX / srcWidth : 1;
    const targetWidth = Math.max(1, Math.round(srcWidth * scale));
    const targetHeight = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const outMime = file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
    const outExt = outMime === 'image/webp' ? 'webp' : 'jpg';
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), outMime, PHOTO_COMPRESSION_QUALITY)
    );
    if (!blob || blob.size >= file.size) {
      return file;
    }
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
    return new File([blob], `${baseName}.${outExt}`, {
      type: outMime,
      lastModified: file.lastModified || Date.now(),
    });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface PreparedPhotoResult {
  file: File;
  wasCompressed: boolean;
  originalBytes: number;
  finalBytes: number;
}

export async function preparePhotoForUpload(
  file: File,
  customCompressor?: (input: File) => Promise<File>
): Promise<PreparedPhotoResult> {
  const check = validatePhotoFile(file);
  if (!check.ok) {
    throw new Error(check.error);
  }

  // Compresse uniquement si > 10 Mo ; si <= 10 Mo, garde la qualité originale intacte
  if (file.size <= COMPRESS_PHOTO_THRESHOLD_BYTES) {
    return {
      file,
      wasCompressed: false,
      originalBytes: file.size,
      finalBytes: file.size,
    };
  }

  const compressedFile = await (customCompressor
    ? customCompressor(file)
    : compressPhotoOver10MbBrowser(file));

  return {
    file: compressedFile,
    wasCompressed: true,
    originalBytes: file.size,
    finalBytes: compressedFile.size,
  };
}

export async function compressPhotoForBillboard(file: File): Promise<File> {
  const check = validatePhotoFile(file);
  if (!check.ok) {
    throw new Error(check.error);
  }
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function' ||
    file.size <= 250 * 1024
  ) {
    return file;
  }
  const objectUrl = URL.createObjectURL(file);
  let canvas: HTMLCanvasElement | null = null;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Décodage image impossible.'));
      el.src = objectUrl;
    });
    const maxWidth = 1400;
    const srcW = Math.max(1, img.naturalWidth || img.width || 1);
    const srcH = Math.max(1, img.naturalHeight || img.height || 1);
    const scale = srcW > maxWidth ? maxWidth / srcW : 1;
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));
    canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas!.toBlob((b) => resolve(b), 'image/jpeg', 0.82)
    );
    if (!blob || blob.size >= file.size) {
      return file;
    }
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
    return new File([blob], `${baseName}.jpg`, {
      type: 'image/jpeg',
      lastModified: file.lastModified || Date.now(),
    });
  } catch {
    return file;
  } finally {
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    URL.revokeObjectURL(objectUrl);
  }
}

export interface VideoCompressionOptions {
  thresholdBytes?: number;
  maxHeightPx?: number;
  videoBitsPerSecond?: number;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}

export interface PreparedVideoResult {
  file: File;
  wasCompressed: boolean;
  originalBytes: number;
  finalBytes: number;
}

/**
 * Compresse automatiquement les vidéos lourdes (> 60 Mo par défaut) dans le navigateur
 * sans dégrader la netteté (720p ~1.6 Mbps VP9/VP8/MP4) tout en gardant un fallback
 * sans perte vers le fichier original (jusqu'à 500 Mo) si l'encodage navigateur échoue
 * ou ne réduit pas la taille.
 */
export async function compressVideoForUpload(
  file: File,
  options: VideoCompressionOptions = {}
): Promise<PreparedVideoResult> {
  const check = validateVideoFile(file);
  if (!check.ok) {
    throw new Error(check.error);
  }
  const threshold = options.thresholdBytes ?? COMPRESS_VIDEO_THRESHOLD_BYTES;
  if (
    file.size <= threshold ||
    typeof document === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return {
      file,
      wasCompressed: false,
      originalBytes: file.size,
      finalBytes: file.size,
    };
  }

  const mimeCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  const chosenMime =
    typeof MediaRecorder.isTypeSupported === 'function'
      ? mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || ''
      : '';
  if (!chosenMime) {
    return {
      file,
      wasCompressed: false,
      originalBytes: file.size,
      finalBytes: file.size,
    };
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('Timeout chargement vidéo')), 15000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Décodage vidéo impossible'));
      };
      video.src = objectUrl;
    });

    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    if (dur > MAX_VIDEO_DURATION_SECONDS) {
      throw new Error(`Vidéo trop longue (${Math.round(dur)}s, max 5 min).`);
    }

    const captureCapable = video as HTMLVideoElement & {
      captureStream?: () => MediaStream;
      mozCaptureStream?: () => MediaStream;
    };
    const streamFn = captureCapable.captureStream || captureCapable.mozCaptureStream;
    if (typeof streamFn !== 'function') {
      return {
        file,
        wasCompressed: false,
        originalBytes: file.size,
        finalBytes: file.size,
      };
    }

    // Garder une compression rapide si le clip est <= 300s (5 min) et navigateur supporte captureStream
    const srcW = Math.max(1, video.videoWidth || 1280);
    const srcH = Math.max(1, video.videoHeight || 720);
    const maxH = options.maxHeightPx ?? 720;
    const scale = srcH > maxH ? maxH / srcH : 1;
    const targetW = Math.max(2, Math.round((srcW * scale) / 2) * 2);
    const targetH = Math.max(2, Math.round((srcH * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { file, wasCompressed: false, originalBytes: file.size, finalBytes: file.size };
    }

    const sourceStream = streamFn.call(video);
    const canvasStream = canvas.captureStream(24);
    const tracks: MediaStreamTrack[] = [
      ...canvasStream.getVideoTracks(),
      ...sourceStream.getAudioTracks(),
    ];
    const combinedStream = new MediaStream(tracks);

    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(combinedStream, {
      mimeType: chosenMime,
      videoBitsPerSecond: options.videoBitsPerSecond ?? 1_600_000,
    });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const compressedBlob = await new Promise<Blob | null>((resolve) => {
      let stopped = false;
      let rafId = 0;

      const finish = (result: Blob | null) => {
        if (stopped) return;
        stopped = true;
        if (rafId) cancelAnimationFrame(rafId);
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } catch {}
        tracks.forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
        try {
          video.pause();
        } catch {}
        resolve(result);
      };

      const onAbort = () => finish(null);
      if (options.signal) {
        if (options.signal.aborted) {
          finish(null);
          return;
        }
        options.signal.addEventListener('abort', onAbort, { once: true });
      }

      // Sécurité anti-blocage : si la compression prend plus de (durée * 1.2 + 20s) ou max 6 min, fallback original
      const maxTimeMs = Math.min(360_000, Math.max(25_000, Math.round((dur || 30) * 1200) + 20_000));
      const watchdog = window.setTimeout(() => finish(null), maxTimeMs);

      recorder.onstop = () => {
        window.clearTimeout(watchdog);
        if (options.signal) options.signal.removeEventListener('abort', onAbort);
        const typeOut = chosenMime.split(';')[0] || 'video/webm';
        const out = chunks.length > 0 ? new Blob(chunks, { type: typeOut }) : null;
        finish(out);
      };
      recorder.onerror = () => {
        window.clearTimeout(watchdog);
        finish(null);
      };

      const drawFrame = () => {
        if (stopped || video.paused || video.ended) return;
        ctx.drawImage(video, 0, 0, targetW, targetH);
        if (dur > 0 && options.onProgress) {
          const pct = Math.min(99, Math.max(1, Math.round((video.currentTime / dur) * 100)));
          options.onProgress(pct);
        }
        rafId = requestAnimationFrame(drawFrame);
      };

      video.onended = () => {
        options.onProgress?.(100);
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } catch {}
      };

      recorder.start(500);
      video.currentTime = 0;
      void video
        .play()
        .then(() => {
          drawFrame();
        })
        .catch(() => {
          window.clearTimeout(watchdog);
          finish(null);
        });
    });

    canvas.width = 0;
    canvas.height = 0;

    if (options.signal?.aborted) {
      throw new UploadCancelledError();
    }

    if (!compressedBlob || compressedBlob.size <= 1024 || compressedBlob.size >= file.size * 0.95) {
      return {
        file,
        wasCompressed: false,
        originalBytes: file.size,
        finalBytes: file.size,
      };
    }

    const outMime = compressedBlob.type || (chosenMime.includes('mp4') ? 'video/mp4' : 'video/webm');
    const outExt = outMime.includes('mp4') ? 'mp4' : 'webm';
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'video';
    const compressedFile = new File([compressedBlob], `${baseName}.${outExt}`, {
      type: outMime,
      lastModified: file.lastModified || Date.now(),
    });
    return {
      file: compressedFile,
      wasCompressed: true,
      originalBytes: file.size,
      finalBytes: compressedFile.size,
    };
  } catch (err) {
    if (err instanceof UploadCancelledError) throw err;
    if (err instanceof Error && /trop longue/i.test(err.message)) throw err;
    return {
      file,
      wasCompressed: false,
      originalBytes: file.size,
      finalBytes: file.size,
    };
  } finally {
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch {}
    URL.revokeObjectURL(objectUrl);
  }
}

export interface ResumableUploadSnapshotLike {
  bytesTransferred: number;
  totalBytes: number;
  state?: 'running' | 'paused' | 'success' | 'canceled' | 'error' | string;
}

export interface ResumableUploadTaskLike<TSnap = unknown> {
  snapshot: TSnap;
  on: (
    event: 'state_changed',
    next: (snapshot: ResumableUploadSnapshotLike) => void,
    error: (err: unknown) => void,
    complete: () => void
  ) => () => void;
  resume?: () => boolean;
  cancel: () => boolean;
}

export interface RunResumableUploadOptions<TSnap = unknown> {
  createTask: () => ResumableUploadTaskLike<TSnap>;
  resolveUrl: (snapshot: TSnap) => Promise<string>;
  onProgress?: (pct: number) => void;
  onRetryAttempt?: (attempt: number, maxRetries: number) => void;
  signal?: AbortSignal;
  maxRetries?: number;
  stallTimeoutMs?: number;
  retryDelayMs?: number;
  bucketName?: string;
  folderName?: string;
}

export async function runResumableUploadWithRetry<TSnap = unknown>(
  options: RunResumableUploadOptions<TSnap>
): Promise<string> {
  const maxRetries = Math.max(1, options.maxRetries ?? MAX_UPLOAD_RETRIES);
  const stallTimeoutMs = options.stallTimeoutMs ?? 35_000;
  const baseRetryDelayMs = options.retryDelayMs ?? 600;

  let highestPct = 0;
  let lastBytesObserved = 0;

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    if (options.signal?.aborted) {
      throw new UploadCancelledError();
    }

    lastBytesObserved = 0;

    try {
      const task = options.createTask();

      await new Promise<void>((resolve, reject) => {
        let settled = false;
        let lastBytes = -1;
        let stallTimer: ReturnType<typeof setTimeout> | null = null;
        let unsub: (() => void) | undefined;

        const cleanup = () => {
          if (stallTimer) {
            clearTimeout(stallTimer);
            stallTimer = null;
          }
          if (options.signal) {
            options.signal.removeEventListener('abort', handleAbort);
          }
          if (typeof unsub === 'function') {
            try {
              unsub();
            } catch {
              // ignore unsubscribe errors
            }
          }
        };

        const armStallWatchdog = () => {
          if (stallTimer) clearTimeout(stallTimer);
          stallTimer = setTimeout(() => {
            if (settled) return;
            settled = true;
            try {
              task.cancel();
            } catch {
              // ignore
            }
            cleanup();
            reject(new Error('Connexion interrompue pendant upload.'));
          }, stallTimeoutMs);
        };

        const handleAbort = () => {
          if (settled) return;
          settled = true;
          try {
            task.cancel();
          } catch {
            // ignore
          }
          cleanup();
          reject(new UploadCancelledError());
        };

        if (options.signal) {
          if (options.signal.aborted) {
            handleAbort();
            return;
          }
          options.signal.addEventListener('abort', handleAbort, { once: true });
        }

        armStallWatchdog();

        unsub = task.on(
          'state_changed',
          (snap) => {
            if (settled) return;
            if (options.signal?.aborted) {
              handleAbort();
              return;
            }
            // Reprise automatique si Firebase met en pause suite à une micro-coupure 4G
            if (snap.state === 'paused' && typeof task.resume === 'function') {
              try {
                task.resume();
              } catch {
                // ignore
              }
            }
            if (snap.bytesTransferred > lastBytes) {
              lastBytes = snap.bytesTransferred;
              lastBytesObserved = Math.max(lastBytesObserved, snap.bytesTransferred);
              armStallWatchdog();
            }
            if (snap.totalBytes > 0) {
              const rawPct = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
              const boundedPct = Math.min(99, Math.max(highestPct, rawPct));
              if (boundedPct !== highestPct) {
                highestPct = boundedPct;
                options.onProgress?.(boundedPct);
              }
            }
          },
          (err) => {
            if (settled) return;
            settled = true;
            cleanup();
            if (options.signal?.aborted) {
              reject(new UploadCancelledError());
              return;
            }
            reject(err instanceof Error ? err : new Error(String(err)));
          },
          () => {
            if (settled) return;
            settled = true;
            cleanup();
            resolve();
          }
        );
      });

      if (options.signal?.aborted) {
        throw new UploadCancelledError();
      }

      const url = await options.resolveUrl(task.snapshot);
      options.onProgress?.(100);
      return url;
    } catch (err) {
      if (err instanceof UploadCancelledError || options.signal?.aborted) {
        throw new UploadCancelledError();
      }
      const classified = classifyStorageUploadError(err, {
        bucketName: options.bucketName,
        folderName: options.folderName,
        bytesTransferred: lastBytesObserved,
      });
      console.error(`Firebase Storage upload attempt ${attempt}/${maxRetries} failed [${classified.category}]:`, err);

      if (classified.category === 'CANCELLED') {
        throw new UploadCancelledError();
      }

      // Les erreurs AUTH / PERMISSION / BUCKET sont déterministes : on ne gaspille pas 3 tentatives et on ne ment pas avec "Vérifie ta connexion"
      if (!classified.isRetriable) {
        throw classified;
      }

      if (attempt < maxRetries) {
        options.onRetryAttempt?.(attempt + 1, maxRetries);
        if (baseRetryDelayMs > 0) {
          await new Promise((r) => setTimeout(r, baseRetryDelayMs * attempt));
        }
        continue;
      }
      throw classified;
    }
  }

  throw new ClassifiedUploadError({
    category: 'NETWORK',
    message: UPLOAD_FAILED_CONNECTION_MESSAGE,
    isRetriable: true,
  });
}

export function validateAudioFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
  durationSeconds?: number
): { ok: true; mimeType: string; ext: string } | { ok: false; error: string } {
  const detected = detectAudioKindAndMime(file);
  if (!detected) {
    return {
      ok: false,
      error: `Format audio non supporté pour « ${file.name} ». Formats acceptés : MP3, WAV, OGG, M4A, WEBM.`,
    };
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return {
      ok: false,
      error: `Trop lourd (${(file.size / (1024 * 1024)).toFixed(1)} Mo · max 10 Mo).`,
    };
  }
  if (typeof durationSeconds === 'number' && durationSeconds > MAX_AUDIO_DURATION_SECONDS) {
    return {
      ok: false,
      error: `Trop long (${durationSeconds} sec · max ${MAX_AUDIO_DURATION_SECONDS} sec).`,
    };
  }
  return { ok: true, mimeType: detected.mimeType, ext: detected.ext };
}

export async function probeAudioDuration(file: Blob): Promise<number> {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return 10;
  }
  return new Promise((resolve) => {
    let settled = false;
    const tempUrl = URL.createObjectURL(file);
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    const finish = (dur: number) => {
      if (settled) return;
      settled = true;
      try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch {}
      try {
        URL.revokeObjectURL(tempUrl);
      } catch {}
      resolve(Number.isFinite(dur) && dur > 0 ? Math.round(dur) : 10);
    };
    const timer = setTimeout(() => finish(10), 2500);
    audio.onloadedmetadata = () => {
      clearTimeout(timer);
      if (audio.duration === Infinity) {
        audio.currentTime = 1e101;
        audio.ontimeupdate = () => {
          audio.ontimeupdate = null;
          const d = audio.duration;
          audio.currentTime = 0;
          finish(Number.isFinite(d) && d > 0 ? Math.round(d) : 10);
        };
      } else {
        finish(Math.round(audio.duration || 10));
      }
    };
    audio.onerror = () => {
      clearTimeout(timer);
      finish(10);
    };
    audio.src = tempUrl;
  });
}

export interface ChunkedHttpUploadOptions {
  file: Blob;
  fileName: string;
  mimeType: string;
  kind: 'PHOTO' | 'VIDEO' | 'AUDIO';
  initUpload: (meta: {
    fileName: string;
    mimeType: string;
    kind: 'PHOTO' | 'VIDEO' | 'AUDIO';
    totalBytes: number;
  }) => Promise<{ uploadId: string; chunkSizeHint?: number }>;
  sendChunk: (params: {
    uploadId: string;
    offset: number;
    chunk: Blob;
    signal?: AbortSignal;
  }) => Promise<void>;
  completeUpload: (uploadId: string) => Promise<{ url: string; relativeUrl?: string }>;
  abortUpload?: (uploadId: string) => Promise<void>;
  onProgress?: (pct: number) => void;
  onRetryAttempt?: (attempt: number, maxRetries: number) => void;
  signal?: AbortSignal;
  maxRetries?: number;
  retryDelayMs?: number;
}

export async function runResumableChunkedHttpUpload(
  options: ChunkedHttpUploadOptions
): Promise<string> {
  const maxRetries = Math.max(1, options.maxRetries ?? MAX_UPLOAD_RETRIES);
  const retryDelayMs = options.retryDelayMs ?? 500;
  const totalBytes = options.file.size;
  if (totalBytes <= 0) {
    throw new Error('Fichier média vide.');
  }
  if (options.signal?.aborted) {
    throw new UploadCancelledError();
  }

  const initRes = await options.initUpload({
    fileName: options.fileName,
    mimeType: options.mimeType,
    kind: options.kind,
    totalBytes,
  });

  const uploadId = initRes.uploadId;
  const defaultChunkSize =
    totalBytes <= 5 * 1024 * 1024
      ? 512 * 1024
      : totalBytes > 50 * 1024 * 1024
        ? 4 * 1024 * 1024
        : 2 * 1024 * 1024;
  const chunkSize = Math.max(64 * 1024, Math.min(4 * 1024 * 1024, initRes.chunkSizeHint || defaultChunkSize));

  const cleanupOnAbort = async () => {
    if (options.abortUpload) {
      await options.abortUpload(uploadId).catch(() => {});
    }
  };

  let offset = 0;
  let lastReportedPct = 0;

  try {
    while (offset < totalBytes) {
      if (options.signal?.aborted) {
        await cleanupOnAbort();
        throw new UploadCancelledError();
      }

      const end = Math.min(totalBytes, offset + chunkSize);
      const chunk = options.file.slice(offset, end);

      let chunkDone = false;
      for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
        if (options.signal?.aborted) {
          await cleanupOnAbort();
          throw new UploadCancelledError();
        }
        try {
          await options.sendChunk({
            uploadId,
            offset,
            chunk,
            signal: options.signal,
          });
          chunkDone = true;
          break;
        } catch (err) {
          if (err instanceof UploadCancelledError || options.signal?.aborted) {
            await cleanupOnAbort();
            throw new UploadCancelledError();
          }
          const classified = classifyStorageUploadError(err, {
            bytesTransferred: offset,
          });
          if (!classified.isRetriable) {
            await cleanupOnAbort();
            throw classified;
          }
          if (attempt < maxRetries) {
            options.onRetryAttempt?.(attempt + 1, maxRetries);
            if (retryDelayMs > 0) {
              await new Promise((r) => setTimeout(r, retryDelayMs * attempt));
            }
            continue;
          }
          await cleanupOnAbort();
          throw classified;
        }
      }

      if (!chunkDone) {
        await cleanupOnAbort();
        throw new ClassifiedUploadError({
          category: 'NETWORK',
          message: UPLOAD_FAILED_CONNECTION_MESSAGE,
        });
      }

      offset = end;
      const pct = Math.min(99, Math.max(lastReportedPct, Math.round((offset / totalBytes) * 100)));
      if (pct !== lastReportedPct) {
        lastReportedPct = pct;
        options.onProgress?.(pct);
      }
    }

    if (options.signal?.aborted) {
      await cleanupOnAbort();
      throw new UploadCancelledError();
    }

    const completed = await options.completeUpload(uploadId);
    options.onProgress?.(100);
    return completed.url || completed.relativeUrl || '';
  } catch (err) {
    if (err instanceof UploadCancelledError) throw err;
    if (err instanceof ClassifiedUploadError) throw err;
    throw classifyStorageUploadError(err, { bytesTransferred: offset });
  }
}

// ============================================================================
// Single-video & single-audio playback coordinator + Standby active state
// (1 seule source audio/vidéo joue à la fois sur tout le site)
// ============================================================================
let activePlayingVideo: HTMLVideoElement | null = null;
let activePlayingAudio: HTMLAudioElement | null = null;
let standbyCurrentlyOpen = false;
const standbyListeners = new Set<(open: boolean) => void>();

export function isStandbyActive(): boolean {
  return standbyCurrentlyOpen;
}

export function setStandbyActive(open: boolean): void {
  if (standbyCurrentlyOpen === open) return;
  standbyCurrentlyOpen = open;
  standbyListeners.forEach((fn) => {
    try {
      fn(open);
    } catch {
      // ignore
    }
  });
}

export function subscribeStandbyActive(cb: (open: boolean) => void): () => void {
  standbyListeners.add(cb);
  return () => {
    standbyListeners.delete(cb);
  };
}

export function stopActiveAdAudio(): void {
  if (activePlayingAudio) {
    try {
      activePlayingAudio.pause();
      activePlayingAudio.currentTime = 0;
    } catch {}
    activePlayingAudio = null;
  }
}

export function notifyVideoWillPlay(videoEl: HTMLVideoElement | null): void {
  if (!videoEl) return;
  stopActiveAdAudio();
  if (activePlayingVideo && activePlayingVideo !== videoEl) {
    try {
      activePlayingVideo.pause();
    } catch {
      // ignore
    }
  }
  if (typeof document !== 'undefined') {
    const allVideos = document.querySelectorAll('video');
    allVideos.forEach((other) => {
      if (other !== videoEl && !other.paused) {
        try {
          other.pause();
        } catch {
          // ignore
        }
      }
    });
  }
  activePlayingVideo = videoEl;
}

export function clearActiveVideoIfMatches(videoEl: HTMLVideoElement | null): void {
  if (videoEl && activePlayingVideo === videoEl) {
    activePlayingVideo = null;
  }
}

export function notifyAudioWillPlay(audioEl: HTMLAudioElement | null): void {
  if (!audioEl) return;
  if (typeof document !== 'undefined') {
    const allVideos = document.querySelectorAll('video');
    allVideos.forEach((vid) => {
      if (!vid.paused) {
        try {
          vid.pause();
        } catch {
          // ignore
        }
      }
    });
  }
  if (activePlayingAudio && activePlayingAudio !== audioEl) {
    try {
      activePlayingAudio.pause();
      activePlayingAudio.currentTime = 0;
    } catch {}
  }
  activePlayingAudio = audioEl;
}

export function generatePresetSoundFile(preset: 'Promo' | 'Urgent' | 'Fête'): File {
  const sampleRate = 16000;
  const notes =
    preset === 'Promo'
      ? [
          { freq: 523.25, dur: 0.16 },
          { freq: 659.25, dur: 0.16 },
          { freq: 783.99, dur: 0.22 },
          { freq: 1046.5, dur: 0.42 },
        ]
      : preset === 'Urgent'
        ? [
            { freq: 880, dur: 0.16 },
            { freq: 698.46, dur: 0.16 },
            { freq: 880, dur: 0.16 },
            { freq: 698.46, dur: 0.16 },
            { freq: 987.77, dur: 0.32 },
          ]
        : [
            { freq: 587.33, dur: 0.15 },
            { freq: 739.99, dur: 0.15 },
            { freq: 880, dur: 0.15 },
            { freq: 1174.66, dur: 0.2 },
            { freq: 1046.5, dur: 0.15 },
            { freq: 1174.66, dur: 0.35 },
          ];

  const totalSamples = notes.reduce((acc, n) => acc + Math.floor(n.dur * sampleRate), 0);
  const dataBytes = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let sampleIdx = 0;
  for (const note of notes) {
    const count = Math.floor(note.dur * sampleRate);
    for (let i = 0; i < count; i += 1) {
      const env = Math.min(1, i / 200) * Math.min(1, (count - i) / 400);
      const val = Math.sin((2 * Math.PI * note.freq * i) / sampleRate) * 0.45 * env;
      view.setInt16(44 + sampleIdx * 2, Math.max(-32767, Math.min(32767, Math.round(val * 32767))), true);
      sampleIdx += 1;
    }
  }

  const slug = preset === 'Fête' ? 'fete' : preset.toLowerCase();
  return new File([buffer], `son_pret_${slug}.wav`, { type: 'audio/wav' });
}

export function normalizeClientLink(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return '';
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed.replace(/^\/+/, '')}`;
  if (!/^https?:\/\/[^\s<>"']+\.[^\s<>"']+/i.test(withProto) && !/^https?:\/\/(localhost|127\.0\.0\.1)/i.test(withProto)) {
    return /^https?:\/\/[^\s<>"']+$/i.test(withProto) ? withProto.slice(0, 2048) : '';
  }
  return withProto.slice(0, 2048);
}

export type AdDurationUnitParam = 'Heures' | 'Jours' | 'Semaines' | 'Mois' | 'Année';

export function computeAdExpirationIso(
  baseDate: Date,
  nombreRaw: number,
  unite: AdDurationUnitParam
): string {
  const nombre = Math.max(1, Math.min(999, Math.round(Number(nombreRaw) || 1)));
  const d = new Date(baseDate.getTime());
  if (unite === 'Heures') {
    d.setTime(d.getTime() + nombre * 3_600_000);
  } else if (unite === 'Jours') {
    d.setTime(d.getTime() + nombre * 86_400_000);
  } else if (unite === 'Semaines') {
    d.setTime(d.getTime() + nombre * 7 * 86_400_000);
  } else if (unite === 'Mois') {
    d.setMonth(d.getMonth() + nombre);
  } else if (unite === 'Année') {
    d.setFullYear(d.getFullYear() + nombre);
  }
  return d.toISOString();
}

export function formatExpirationDateFr(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} à ${hh}h${min}`;
}

export function isBillboardAdExpired(
  _ad: { aExpiration?: boolean; dateExpiration?: string | null } | null | undefined,
  _nowMs: number = Date.now()
): boolean {
  // Les vidéos et publicités publiées restent pour toujours dans Firestore
  // jusqu'à suppression manuelle par l'administrateur.
  return false;
}

export function appendCacheBuster(url: string, v = '3'): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:') || /^blob:/i.test(trimmed)) return trimmed;
  const separator = trimmed.includes('?') ? '&' : '?';
  if (trimmed.includes(`v=${v}`)) return trimmed;
  return `${trimmed}${separator}v=${v}`;
}

