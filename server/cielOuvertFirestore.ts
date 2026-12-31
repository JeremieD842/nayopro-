import type { Request } from 'express';
import {
  normalizeCielOuvertSchedulePayload,
} from '../shared/cielOuvertWindow.ts';
import type {
  CielOuvertFormulaId,
  CielOuvertOrderRecord,
  CielOuvertProduct,
  CielOuvertScheduleConfig,
  CielOuvertTableRecord,
  CielOuvertVideoItem,
} from '../src/types.ts';
import {
  firestoreCommitWithServiceAccount,
  firestoreGetDocumentWithServiceAccount,
  firestoreListCollectionPageWithServiceAccount,
  firestoreRunStructuredQueryWithServiceAccount,
  hasFirebaseServiceAccountConfigured,
  type FirestoreRestDocument,
  type ServiceAccountCommitErrorCode,
} from './firebaseServiceAccount.ts';
import { readServerFirebaseConfig } from './serverContext.ts';
import { getDefaultCielOuvertSchedule, saveDatabase, type DatabaseState } from './store.ts';

export const CIEL_OUVERT_FIRESTORE_COLLECTION = 'parametres';
export const CIEL_OUVERT_FIRESTORE_DOC_ID = 'ciel_ouvert';
export const CIEL_OUVERT_TABLES_COLLECTION = 'ciel_ouvert_tables';
export const CIEL_OUVERT_ORDERS_COLLECTION = 'ciel_ouvert_orders';

type FirestoreRestValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

function jsToFirestoreValue(val: unknown): FirestoreRestValue | undefined {
  if (val === undefined) return undefined;
  if (val === null) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { integerValue: '0' };
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    const values = val
      .map((item) => jsToFirestoreValue(item))
      .filter((item): item is FirestoreRestValue => item !== undefined);
    return { arrayValue: { values } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreRestValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const converted = jsToFirestoreValue(v);
      if (converted !== undefined) {
        fields[k] = converted;
      }
    }
    return { mapValue: { fields } };
  }
  return undefined;
}

function firestoreValueToJs(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  if ('stringValue' in obj) return String(obj.stringValue ?? '');
  if ('booleanValue' in obj) return Boolean(obj.booleanValue);
  if ('integerValue' in obj) {
    const n = Number(obj.integerValue);
    return Number.isFinite(n) ? n : 0;
  }
  if ('doubleValue' in obj) {
    const n = Number(obj.doubleValue);
    return Number.isFinite(n) ? n : 0;
  }
  if ('nullValue' in obj) return null;
  if ('timestampValue' in obj) return String(obj.timestampValue ?? '');
  if ('arrayValue' in obj) {
    const arr = (obj.arrayValue as { values?: unknown[] } | undefined)?.values;
    return Array.isArray(arr) ? arr.map((v) => firestoreValueToJs(v)) : [];
  }
  if ('mapValue' in obj) {
    const fields = (obj.mapValue as { fields?: Record<string, unknown> } | undefined)?.fields || {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      const converted = firestoreValueToJs(v);
      if (converted !== undefined) {
        out[k] = converted;
      }
    }
    return out;
  }
  return undefined;
}

export function cielOuvertScheduleToFirestoreFields(
  schedule: CielOuvertScheduleConfig
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: CIEL_OUVERT_FIRESTORE_DOC_ID,
    enabled: Boolean(schedule.enabled),
    mode: schedule.enabled ? (schedule.mode === 'PROGRAMME' ? 'PROGRAMME' : 'OUVERT') : 'FERME',
    dailyStartTime: schedule.dailyStartTime || '08:00',
    dailyEndTime: schedule.dailyEndTime || '22:00',
    startDateIso: schedule.startDateIso || new Date().toISOString().slice(0, 10),
    durationDays: Math.max(1, Math.min(30, Math.round(Number(schedule.durationDays) || 7))),
    title: schedule.title || 'Grand Marché Ciel Ouvert NAYOpro',
    subtitle: schedule.subtitle || '',
    bannerText: schedule.bannerText || 'MARCHÉ CIEL OUVERT - EN DIRECT',
    commissionPercent: Number(schedule.commissionPercent ?? 0) || 0,
    priceCurrency: schedule.priceCurrency || 'USD',
    formulaPriceCurrencies: schedule.formulaPriceCurrencies || {
      '2H': 'USD',
      '6H': 'USD',
      '10H': 'USD',
      '24H': 'USD',
    },
    formulaPrices: schedule.formulaPrices || schedule.formulaPricesUsd,
    formulaPricesUsd: schedule.formulaPricesUsd,
    formulaLimits: schedule.formulaLimits || {},
    updatedAt: schedule.updatedAt || new Date().toISOString(),
    updatedBy: schedule.updatedBy || 'Boss NAYO PRO',
  };

  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    const fsVal = jsToFirestoreValue(v);
    if (fsVal !== undefined) {
      fields[k] = fsVal;
    }
  }
  return fields;
}

export function cielOuvertScheduleFromFirestoreDoc(
  doc: FirestoreRestDocument | null | undefined,
  fallback?: CielOuvertScheduleConfig
): CielOuvertScheduleConfig | null {
  if (!doc || !doc.fields || typeof doc.fields !== 'object') return null;
  const plain: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields)) {
    const jsVal = firestoreValueToJs(v);
    if (jsVal !== undefined) {
      plain[k] = jsVal;
    }
  }
  if (typeof plain.enabled !== 'boolean') return null;
  return normalizeCielOuvertSchedulePayload(plain, fallback);
}

export interface ReadCielOuvertFirestoreResult {
  ok: boolean;
  exists: boolean;
  schedule: CielOuvertScheduleConfig | null;
  source: 'firestore' | 'not_found' | 'error';
  error?: string;
}

let inFlightFirestoreRead: Promise<ReadCielOuvertFirestoreResult> | null = null;

async function fetchPublicParametresDoc(
  fbCfg: { projectId: string; databaseId: string; apiKey: string },
  timeoutMs = 5000
): Promise<{
  ok: boolean;
  exists: boolean;
  document: FirestoreRestDocument | null;
  message: string;
}> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fbCfg.projectId)}/databases/${encodeURIComponent(fbCfg.databaseId)}/documents/${CIEL_OUVERT_FIRESTORE_COLLECTION}/${CIEL_OUVERT_FIRESTORE_DOC_ID}?key=${encodeURIComponent(fbCfg.apiKey)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'Cache-Control': 'no-cache' },
      signal: controller.signal,
    });
    if (res.ok) {
      const doc = (await res.json().catch(() => null)) as FirestoreRestDocument | null;
      return { ok: true, exists: Boolean(doc?.name), document: doc, message: 'OK' };
    }
    if (res.status === 404) {
      return { ok: true, exists: false, document: null, message: 'NOT_FOUND' };
    }
    return {
      ok: false,
      exists: false,
      document: null,
      message: `Erreur lecture Firestore (HTTP ${res.status}).`,
    };
  } catch (err) {
    return {
      ok: false,
      exists: false,
      document: null,
      message: err instanceof Error ? err.message : 'Erreur réseau lecture Firestore.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function readCielOuvertScheduleFromFirestore(
  fallback?: CielOuvertScheduleConfig
): Promise<ReadCielOuvertFirestoreResult> {
  if (inFlightFirestoreRead) {
    return inFlightFirestoreRead;
  }

  const task = (async (): Promise<ReadCielOuvertFirestoreResult> => {
    const fbCfg = readServerFirebaseConfig();
    if (!fbCfg) {
      return {
        ok: false,
        exists: false,
        schedule: null,
        source: 'error',
        error: 'Configuration projet Firebase manquante sur le serveur.',
      };
    }

    let docRes: {
      ok: boolean;
      exists: boolean;
      document: FirestoreRestDocument | null;
      message: string;
    };

    if (hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
      const saRes = await firestoreGetDocumentWithServiceAccount({
        projectId: fbCfg.projectId,
        databaseId: fbCfg.databaseId,
        collectionId: CIEL_OUVERT_FIRESTORE_COLLECTION,
        documentId: CIEL_OUVERT_FIRESTORE_DOC_ID,
        timeoutMs: 5000,
      });
      if (saRes.ok) {
        docRes = saRes;
      } else {
        // Repli lecture publique (règle parametres allow get: isPublicSafeDoc) si SA indisponible
        docRes = await fetchPublicParametresDoc(fbCfg, 5000);
      }
    } else {
      docRes = await fetchPublicParametresDoc(fbCfg, 5000);
    }

    if (!docRes.ok) {
      return {
        ok: false,
        exists: false,
        schedule: null,
        source: 'error',
        error: docRes.message,
      };
    }

    if (!docRes.exists || !docRes.document) {
      return {
        ok: true,
        exists: false,
        schedule: null,
        source: 'not_found',
      };
    }

    const parsed = cielOuvertScheduleFromFirestoreDoc(docRes.document, fallback);
    if (!parsed) {
      return {
        ok: true,
        exists: false,
        schedule: null,
        source: 'not_found',
      };
    }

    return {
      ok: true,
      exists: true,
      schedule: parsed,
      source: 'firestore',
    };
  })();

  inFlightFirestoreRead = task;
  try {
    return await task;
  } finally {
    if (inFlightFirestoreRead === task) {
      inFlightFirestoreRead = null;
    }
  }
}

export async function resolveAuthoritativeCielOuvertSchedule(
  db: DatabaseState
): Promise<{
  schedule: CielOuvertScheduleConfig;
  source: 'firestore' | 'fallback_not_found' | 'fallback_error';
}> {
  const localFallback = db.cielOuvertSchedule || getDefaultCielOuvertSchedule();
  const fsRes = await readCielOuvertScheduleFromFirestore(localFallback);
  if (fsRes.exists && fsRes.schedule) {
    // Miroir RAM non-autoritaire aligné sur Firestore (jamais d'écriture disque sur GET)
    db.cielOuvertSchedule = fsRes.schedule;
    return { schedule: fsRes.schedule, source: 'firestore' };
  }
  return {
    schedule: localFallback,
    source: fsRes.source === 'not_found' ? 'fallback_not_found' : 'fallback_error',
  };
}

export function extractFirebaseIdTokenFromRequest(req: Request): string | undefined {
  const raw = req.headers['x-firebase-id-token'];
  const token = Array.isArray(raw) ? raw[0] : raw;
  if (typeof token !== 'string') return undefined;
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > 8192) return undefined;
  return trimmed;
}

async function firestoreCommitWithBearerToken(params: {
  projectId: string;
  databaseId: string;
  bearerToken: string;
  writes: Array<Record<string, unknown>>;
  timeoutMs?: number;
}): Promise<{
  ok: boolean;
  code: 'OK' | ServiceAccountCommitErrorCode;
  httpStatus: number;
  message: string;
}> {
  const { projectId, databaseId, bearerToken, writes, timeoutMs = 6000 } = params;
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents:commit`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(commitUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearerToken}`,
      },
      signal: controller.signal,
      body: JSON.stringify({ writes }),
    });
    if (res.ok) {
      return { ok: true, code: 'OK', httpStatus: res.status, message: 'OK' };
    }
    const errJson = (await res.json().catch(() => null)) as {
      error?: { status?: string; message?: string };
    } | null;
    const fsStatus = String(errJson?.error?.status || '').toUpperCase();
    if (res.status === 403 || fsStatus === 'PERMISSION_DENIED') {
      return {
        ok: false,
        code: 'PERMISSION_DENIED',
        httpStatus: 403,
        message: 'Permission Firestore refusée. Reconnectez Google Admin Boss.',
      };
    }
    if (res.status === 401 || fsStatus === 'UNAUTHENTICATED') {
      return {
        ok: false,
        code: 'UNAUTHENTICATED',
        httpStatus: 401,
        message: 'Jeton Firebase expiré ou non valide. Reconnectez Google Admin Boss.',
      };
    }
    return {
      ok: false,
      code: 'FIRESTORE_ERROR',
      httpStatus: res.status,
      message: `Erreur Firestore (HTTP ${res.status}${fsStatus ? ` ${fsStatus}` : ''}).`,
    };
  } catch {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      httpStatus: 503,
      message: 'Erreur réseau ou expiration lors de la confirmation Firestore.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function writeCielOuvertScheduleToFirestore(
  schedule: CielOuvertScheduleConfig,
  options: { firebaseIdToken?: string } = {}
): Promise<{
  ok: boolean;
  code: 'OK' | ServiceAccountCommitErrorCode | 'FIREBASE_CONFIG_MISSING';
  httpStatus: number;
  confirmedAtIso?: string;
  error?: string;
}> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    return {
      ok: false,
      code: 'FIREBASE_CONFIG_MISSING',
      httpStatus: 503,
      error: 'Configuration Firebase manquante sur le serveur — écriture Firestore impossible.',
    };
  }

  const docName = `projects/${fbCfg.projectId}/databases/${fbCfg.databaseId}/documents/${CIEL_OUVERT_FIRESTORE_COLLECTION}/${CIEL_OUVERT_FIRESTORE_DOC_ID}`;
  const fields = cielOuvertScheduleToFirestoreFields(schedule);
  const writes: Array<Record<string, unknown>> = [
    {
      update: {
        name: docName,
        fields,
      },
    },
  ];

  // 1. Voie principale : Compte de Service serveur
  if (hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    const commitRes = await firestoreCommitWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      writes,
      timeoutMs: 6500,
    });
    if (commitRes.ok) {
      inFlightFirestoreRead = null;
      return {
        ok: true,
        code: 'OK',
        httpStatus: 200,
        confirmedAtIso: new Date().toISOString(),
      };
    }
    // Si SA configuré mais rejeté et jeton Boss Google fourni en secours, tenter avec le jeton Boss
    if (!options.firebaseIdToken) {
      return {
        ok: false,
        code: commitRes.code,
        httpStatus: commitRes.httpStatus || 503,
        error: `Enregistrement Firestore non confirmé : ${commitRes.message}`,
      };
    }
  }

  // 2. Voie de secours : Jeton Firebase Auth du Boss vérifié par les règles Firestore (isAdmin())
  if (options.firebaseIdToken) {
    const tokenRes = await firestoreCommitWithBearerToken({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      bearerToken: options.firebaseIdToken,
      writes,
      timeoutMs: 6500,
    });
    if (tokenRes.ok) {
      inFlightFirestoreRead = null;
      return {
        ok: true,
        code: 'OK',
        httpStatus: 200,
        confirmedAtIso: new Date().toISOString(),
      };
    }
    return {
      ok: false,
      code: tokenRes.code,
      httpStatus: tokenRes.httpStatus || 503,
      error: `Enregistrement Firestore non confirmé : ${tokenRes.message}`,
    };
  }

  return {
    ok: false,
    code: 'SERVICE_ACCOUNT_MISSING',
    httpStatus: 503,
    error:
      'Enregistrement Firestore non confirmé : Compte de Service absent côté serveur et aucune session Google Admin active.',
  };
}

// =========================================================================
// PERSISTANCE & HYDRATATION MULTI-CONTENEURS DES TABLES ET COMMANDES CIEL OUVERT
// =========================================================================

const MAX_FIRESTORE_DOC_SERIALIZED_BYTES = 880_000;
const localTableVersionMs = new Map<string, number>();
const localOrderVersionMs = new Map<string, number>();
const inFlightTableReads = new Map<string, Promise<CielOuvertTableRecord | null>>();
let inFlightTablesSync: Promise<void> | null = null;
let inFlightOrdersSync: Promise<void> | null = null;

function parseIsoMs(raw: unknown): number {
  if (typeof raw !== 'string' || !raw.trim()) return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function advanceCounterFromPrefixedCode(
  db: DatabaseState,
  key: 'TBL' | 'COCMD' | 'COFAC',
  code: string | undefined,
  re: RegExp
): void {
  if (!code || !db.matriculeCounters) return;
  const m = re.exec(code.trim().toUpperCase());
  if (!m) return;
  const n = Number(m[1]);
  if (Number.isFinite(n) && n > (db.matriculeCounters[key] || 0)) {
    db.matriculeCounters[key] = n;
  }
}

function buildCompactTablePayload(
  table: CielOuvertTableRecord,
  updatedAtIso: string
): Record<string, unknown> {
  const basePayload = (
    photosOverride?: string[],
    videosOverride?: CielOuvertVideoItem[],
    productsOverride?: CielOuvertProduct[]
  ): Record<string, unknown> => ({
    id: table.id,
    tableNumber: table.tableNumber,
    userId: table.userId,
    providerId: table.providerId || '',
    sellerName: table.sellerName,
    sellerMatricule: table.sellerMatricule,
    sellerPhone: table.sellerPhone,
    sellerEmail: table.sellerEmail || '',
    sellerPhotoUrl: table.sellerPhotoUrl,
    voterCardRef: table.voterCardRef,
    province: table.province,
    commune: table.commune,
    formulaId: table.formulaId,
    formulaLabel: table.formulaLabel,
    durationDays: Number(table.durationDays) || 1,
    maxPhotos: Number(table.maxPhotos) || 5,
    maxVideos: Number(table.maxVideos) || 1,
    maxLiveMinutes: Number(table.maxLiveMinutes) || 120,
    usedLiveMinutes: Number(table.usedLiveMinutes) || 0,
    pricePaidUsd: Number(table.pricePaidUsd) || 0,
    pricePaidCdf: Number(table.pricePaidCdf) || 0,
    isFreeFounderReservation: Boolean(table.isFreeFounderReservation),
    conditionsAccepted: Boolean(table.conditionsAccepted),
    conditionsAcceptedAt: table.conditionsAcceptedAt || '',
    operator: table.operator || '',
    transactionRef: table.transactionRef || '',
    paymentStatus: table.paymentStatus || 'EN ATTENTE',
    validatedAt: table.validatedAt || '',
    validatedBy: table.validatedBy || '',
    activationSource: table.activationSource || '',
    status: table.status,
    assignedAt: table.assignedAt,
    expiresAt: table.expiresAt,
    photos: photosOverride ?? (Array.isArray(table.photos) ? table.photos : []),
    videos: videosOverride ?? (Array.isArray(table.videos) ? table.videos : []),
    products: productsOverride ?? (Array.isArray(table.products) ? table.products : []),
    likesCount: Number(table.likesCount) || 0,
    followersCount: Number(table.followersCount) || 0,
    followerUserIds: Array.isArray(table.followerUserIds) ? table.followerUserIds : [],
    isLiveNow: Boolean(table.isLiveNow),
    liveStartedAt: table.liveStartedAt ?? null,
    liveTitle: table.liveTitle || '',
    updatedAt: updatedAtIso,
  });

  const full = basePayload();
  const fullSize = Buffer.byteLength(JSON.stringify(full), 'utf8');
  if (fullSize <= MAX_FIRESTORE_DOC_SERIALIZED_BYTES) {
    return full;
  }

  // Si un média inline data: base64 dépasse la limite Firestore (1 Mio), préserver toutes les URLs HTTPS et métadonnées
  const compactVideos = (Array.isArray(table.videos) ? table.videos : []).map((v) => ({
    ...v,
    videoUrl:
      typeof v.videoUrl === 'string' && v.videoUrl.startsWith('data:') && v.videoUrl.length > 40_000
        ? ''
        : v.videoUrl,
  }));
  const step1 = basePayload(undefined, compactVideos);
  if (Buffer.byteLength(JSON.stringify(step1), 'utf8') <= MAX_FIRESTORE_DOC_SERIALIZED_BYTES) {
    return step1;
  }

  const compactPhotos = (Array.isArray(table.photos) ? table.photos : []).filter(
    (p) => !(typeof p === 'string' && p.startsWith('data:') && p.length > 120_000)
  );
  const compactProducts = (Array.isArray(table.products) ? table.products : []).map((p) => ({
    ...p,
    photoUrl:
      typeof p.photoUrl === 'string' && p.photoUrl.startsWith('data:') && p.photoUrl.length > 120_000
        ? undefined
        : p.photoUrl,
  }));
  return basePayload(compactPhotos, compactVideos, compactProducts);
}

export function cielOuvertTableToFirestoreFields(
  table: CielOuvertTableRecord,
  updatedAtIso = new Date().toISOString()
): Record<string, unknown> {
  const payload = buildCompactTablePayload(table, updatedAtIso);
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    const fsVal = jsToFirestoreValue(v);
    if (fsVal !== undefined) {
      fields[k] = fsVal;
    }
  }
  return fields;
}

export function cielOuvertTableFromFirestoreDoc(
  doc: FirestoreRestDocument | null | undefined
): (CielOuvertTableRecord & { _fsUpdatedAtMs?: number }) | null {
  if (!doc || !doc.fields || typeof doc.fields !== 'object') return null;
  const plain: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields)) {
    const jsVal = firestoreValueToJs(v);
    if (jsVal !== undefined) {
      plain[k] = jsVal;
    }
  }
  const id = typeof plain.id === 'string' ? plain.id.trim() : '';
  const tableNumber = typeof plain.tableNumber === 'string' ? plain.tableNumber.trim() : '';
  const userId = typeof plain.userId === 'string' ? plain.userId.trim() : '';
  if (!id || !tableNumber || !userId) return null;

  const rawFormula = String(plain.formulaId || '2H').trim().toUpperCase();
  const formulaId: CielOuvertFormulaId =
    rawFormula === '2H' || rawFormula === '6H' || rawFormula === '10H' || rawFormula === '24H'
      ? rawFormula
      : '2H';

  const rawStatus = String(plain.status || 'ACTIF').trim().toUpperCase();
  const status: CielOuvertTableRecord['status'] =
    rawStatus === 'EN ATTENTE' || rawStatus === 'ACTIF' || rawStatus === 'EXPIRE' || rawStatus === 'SUSPENDU'
      ? (rawStatus as CielOuvertTableRecord['status'])
      : 'ACTIF';

  const rawPayStatus = String(plain.paymentStatus || '').trim().toUpperCase();
  const paymentStatus: CielOuvertTableRecord['paymentStatus'] | undefined =
    rawPayStatus === 'PAYÉ' || rawPayStatus === 'EN ATTENTE' || rawPayStatus === 'REFUSÉ'
      ? (rawPayStatus as CielOuvertTableRecord['paymentStatus'])
      : undefined;

  const photos = Array.isArray(plain.photos)
    ? plain.photos.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    : [];

  const videos: CielOuvertVideoItem[] = Array.isArray(plain.videos)
    ? plain.videos
        .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
        .map((v) => ({
          id: String(v.id || ''),
          title: String(v.title || 'Vidéo Stand'),
          videoUrl: String(v.videoUrl || ''),
          createdAt: String(v.createdAt || new Date().toISOString()),
        }))
        .filter((v) => Boolean(v.id && v.videoUrl))
    : [];

  const products: CielOuvertProduct[] = Array.isArray(plain.products)
    ? plain.products
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .map((p) => {
          const stockRaw = p.stockQuantity;
          const stockQuantity =
            stockRaw === null || stockRaw === undefined || stockRaw === ''
              ? null
              : Math.max(0, Math.round(Number(stockRaw) || 0));
          return {
            id: String(p.id || ''),
            name: String(p.name || ''),
            priceCdf: Math.max(0, Math.round(Number(p.priceCdf) || 0)),
            description: typeof p.description === 'string' && p.description ? p.description : undefined,
            photoUrl: typeof p.photoUrl === 'string' && p.photoUrl ? p.photoUrl : undefined,
            stockQuantity,
            soldQuantity: Math.max(0, Math.round(Number(p.soldQuantity) || 0)),
            createdAt: String(p.createdAt || new Date().toISOString()),
            updatedAt: String(p.updatedAt || new Date().toISOString()),
          };
        })
        .filter((p) => Boolean(p.id && p.name))
    : [];

  const followerUserIds = Array.isArray(plain.followerUserIds)
    ? plain.followerUserIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    : [];

  const fsUpdatedAtMs = parseIsoMs(plain.updatedAt) || parseIsoMs(doc.updateTime) || parseIsoMs(plain.assignedAt);

  const table: CielOuvertTableRecord & { _fsUpdatedAtMs?: number } = {
    id,
    tableNumber,
    userId,
    providerId: typeof plain.providerId === 'string' && plain.providerId ? plain.providerId : undefined,
    sellerName: String(plain.sellerName || ''),
    sellerMatricule: String(plain.sellerMatricule || ''),
    sellerPhone: String(plain.sellerPhone || ''),
    sellerEmail: typeof plain.sellerEmail === 'string' && plain.sellerEmail ? plain.sellerEmail : undefined,
    sellerPhotoUrl: String(plain.sellerPhotoUrl || ''),
    voterCardRef: String(plain.voterCardRef || ''),
    province: String(plain.province || 'Kinshasa'),
    commune: String(plain.commune || 'Gombe'),
    formulaId,
    formulaLabel: String(plain.formulaLabel || `Formule ${formulaId}`),
    durationDays: Math.max(1, Math.round(Number(plain.durationDays) || 1)),
    maxPhotos: Math.max(1, Math.round(Number(plain.maxPhotos) || 5)),
    maxVideos: Math.max(0, Math.round(Number(plain.maxVideos) || 0)),
    maxLiveMinutes: Math.max(0, Number(plain.maxLiveMinutes) || 0),
    usedLiveMinutes: Math.max(0, Number(plain.usedLiveMinutes) || 0),
    pricePaidUsd: Math.max(0, Number(plain.pricePaidUsd) || 0),
    pricePaidCdf: Math.max(0, Number(plain.pricePaidCdf) || 0),
    isFreeFounderReservation: Boolean(plain.isFreeFounderReservation),
    conditionsAccepted: Boolean(plain.conditionsAccepted),
    conditionsAcceptedAt: String(plain.conditionsAcceptedAt || ''),
    operator: typeof plain.operator === 'string' && plain.operator ? plain.operator : undefined,
    transactionRef: typeof plain.transactionRef === 'string' && plain.transactionRef ? plain.transactionRef : undefined,
    paymentStatus,
    validatedAt: typeof plain.validatedAt === 'string' && plain.validatedAt ? plain.validatedAt : undefined,
    validatedBy: typeof plain.validatedBy === 'string' && plain.validatedBy ? plain.validatedBy : undefined,
    activationSource:
      typeof plain.activationSource === 'string' && plain.activationSource
        ? (plain.activationSource as CielOuvertTableRecord['activationSource'])
        : undefined,
    status,
    assignedAt: String(plain.assignedAt || new Date().toISOString()),
    expiresAt: String(plain.expiresAt || new Date().toISOString()),
    photos,
    videos,
    products,
    likesCount: Math.max(0, Math.round(Number(plain.likesCount) || 0)),
    followersCount: Math.max(0, Math.round(Number(plain.followersCount) || 0)),
    followerUserIds,
    isLiveNow: Boolean(plain.isLiveNow),
    liveStartedAt: typeof plain.liveStartedAt === 'string' && plain.liveStartedAt ? plain.liveStartedAt : null,
    liveTitle: typeof plain.liveTitle === 'string' && plain.liveTitle ? plain.liveTitle : undefined,
  };
  Object.defineProperty(table, '_fsUpdatedAtMs', {
    value: fsUpdatedAtMs,
    enumerable: false,
    configurable: true,
    writable: true,
  });
  return table;
}

export function cielOuvertOrderToFirestoreFields(
  order: CielOuvertOrderRecord,
  updatedAtIso = new Date().toISOString()
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: order.id,
    orderNumber: order.orderNumber,
    tableId: order.tableId,
    tableNumber: order.tableNumber,
    sellerUserId: order.sellerUserId,
    sellerName: order.sellerName,
    sellerMatricule: order.sellerMatricule || '',
    sellerPhone: order.sellerPhone || '',
    productId: order.productId,
    productName: order.productName,
    quantity: Math.max(1, Math.round(Number(order.quantity) || 1)),
    unitPriceCdf: Math.max(0, Math.round(Number(order.unitPriceCdf) || 0)),
    totalAmountCdf: Math.max(0, Math.round(Number(order.totalAmountCdf) || 0)),
    remainingAfterOrder: order.remainingAfterOrder ?? null,
    buyerUserId: order.buyerUserId || '',
    buyerName: order.buyerName,
    buyerPhone: order.buyerPhone,
    operator: order.operator,
    transactionRef: order.transactionRef,
    paymentStatus: order.paymentStatus,
    pickupCode: order.pickupCode,
    codeStatus: order.codeStatus,
    invoiceId: order.invoiceId,
    invoiceNumber: order.invoiceNumber,
    createdAt: order.createdAt,
    paidAt: order.paidAt || '',
    validatedAt: order.validatedAt || '',
    validatedBy: order.validatedBy || '',
    validationSource: order.validationSource || '',
    verifiedAt: order.verifiedAt || '',
    verifiedByName: order.verifiedByName || '',
    updatedAt: updatedAtIso,
  };
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    const fsVal = jsToFirestoreValue(v);
    if (fsVal !== undefined) {
      fields[k] = fsVal;
    }
  }
  return fields;
}

export function cielOuvertOrderFromFirestoreDoc(
  doc: FirestoreRestDocument | null | undefined
): (CielOuvertOrderRecord & { _fsUpdatedAtMs?: number }) | null {
  if (!doc || !doc.fields || typeof doc.fields !== 'object') return null;
  const plain: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields)) {
    const jsVal = firestoreValueToJs(v);
    if (jsVal !== undefined) {
      plain[k] = jsVal;
    }
  }
  const id = typeof plain.id === 'string' ? plain.id.trim() : '';
  const tableId = typeof plain.tableId === 'string' ? plain.tableId.trim() : '';
  const pickupCode = typeof plain.pickupCode === 'string' ? plain.pickupCode.trim() : '';
  if (!id || !tableId || !pickupCode) return null;

  const rawPay = String(plain.paymentStatus || 'EN ATTENTE').trim().toUpperCase();
  const paymentStatus: CielOuvertOrderRecord['paymentStatus'] =
    rawPay === 'PAYÉ' || rawPay === 'REFUSÉ' ? (rawPay as CielOuvertOrderRecord['paymentStatus']) : 'EN ATTENTE';

  const rawCodeStatus = String(plain.codeStatus || 'VALIDE').trim().toUpperCase();
  const codeStatus: CielOuvertOrderRecord['codeStatus'] =
    rawCodeStatus === 'UTILISÉ' ? 'UTILISÉ' : 'VALIDE';

  const remRaw = plain.remainingAfterOrder;
  const remainingAfterOrder =
    remRaw === null || remRaw === undefined || remRaw === ''
      ? null
      : Math.max(0, Math.round(Number(remRaw) || 0));

  const fsUpdatedAtMs =
    parseIsoMs(plain.updatedAt) ||
    parseIsoMs(plain.verifiedAt) ||
    parseIsoMs(plain.validatedAt) ||
    parseIsoMs(doc.updateTime) ||
    parseIsoMs(plain.createdAt);

  const order: CielOuvertOrderRecord & { _fsUpdatedAtMs?: number } = {
    id,
    orderNumber: String(plain.orderNumber || ''),
    tableId,
    tableNumber: String(plain.tableNumber || ''),
    sellerUserId: String(plain.sellerUserId || ''),
    sellerName: String(plain.sellerName || ''),
    sellerMatricule: typeof plain.sellerMatricule === 'string' && plain.sellerMatricule ? plain.sellerMatricule : undefined,
    sellerPhone: typeof plain.sellerPhone === 'string' && plain.sellerPhone ? plain.sellerPhone : undefined,
    productId: String(plain.productId || ''),
    productName: String(plain.productName || ''),
    quantity: Math.max(1, Math.round(Number(plain.quantity) || 1)),
    unitPriceCdf: Math.max(0, Math.round(Number(plain.unitPriceCdf) || 0)),
    totalAmountCdf: Math.max(0, Math.round(Number(plain.totalAmountCdf) || 0)),
    remainingAfterOrder,
    buyerUserId: typeof plain.buyerUserId === 'string' && plain.buyerUserId ? plain.buyerUserId : undefined,
    buyerName: String(plain.buyerName || ''),
    buyerPhone: String(plain.buyerPhone || ''),
    operator: String(plain.operator || ''),
    transactionRef: String(plain.transactionRef || ''),
    paymentStatus,
    pickupCode,
    codeStatus,
    invoiceId: String(plain.invoiceId || ''),
    invoiceNumber: String(plain.invoiceNumber || ''),
    createdAt: String(plain.createdAt || new Date().toISOString()),
    paidAt: String(plain.paidAt || ''),
    validatedAt: typeof plain.validatedAt === 'string' && plain.validatedAt ? plain.validatedAt : undefined,
    validatedBy: typeof plain.validatedBy === 'string' && plain.validatedBy ? plain.validatedBy : undefined,
    validationSource:
      plain.validationSource === 'ADMIN_MANUAL' || plain.validationSource === 'AUTO_PAIEMENT'
        ? plain.validationSource
        : undefined,
    verifiedAt: typeof plain.verifiedAt === 'string' && plain.verifiedAt ? plain.verifiedAt : undefined,
    verifiedByName: typeof plain.verifiedByName === 'string' && plain.verifiedByName ? plain.verifiedByName : undefined,
  };
  Object.defineProperty(order, '_fsUpdatedAtMs', {
    value: fsUpdatedAtMs,
    enumerable: false,
    configurable: true,
    writable: true,
  });
  return order;
}

export function upsertCielOuvertTableIntoDb(
  db: DatabaseState,
  remote: CielOuvertTableRecord & { _fsUpdatedAtMs?: number }
): CielOuvertTableRecord {
  if (!Array.isArray(db.cielOuvertTables)) {
    db.cielOuvertTables = [];
  }
  advanceCounterFromPrefixedCode(db, 'TBL', remote.tableNumber, /^TBL-0*(\d+)$/);

  const idx = db.cielOuvertTables.findIndex((t) => t.id === remote.id);
  if (idx === -1) {
    db.cielOuvertTables.unshift(remote);
    if (remote._fsUpdatedAtMs) {
      localTableVersionMs.set(remote.id, remote._fsUpdatedAtMs);
    }
    return remote;
  }

  const local = db.cielOuvertTables[idx];
  const localVersion = localTableVersionMs.get(remote.id) || 0;
  const remoteVersion = remote._fsUpdatedAtMs || 0;

  if (localVersion > remoteVersion && remoteVersion > 0) {
    // Le conteneur local possède une version plus récente en cours d'écriture
    return local;
  }

  // Fusion protectrice : conserver les minutes consommées maximales et les vidéos inline locales si absentes à distance
  const mergedUsedLiveMinutes = Math.max(Number(local.usedLiveMinutes) || 0, Number(remote.usedLiveMinutes) || 0);
  const localVideosById = new Map((local.videos || []).map((v) => [v.id, v]));
  const mergedVideos = (remote.videos || []).map((v) => {
    if (!v.videoUrl && localVideosById.get(v.id)?.videoUrl) {
      return { ...v, videoUrl: localVideosById.get(v.id)!.videoUrl };
    }
    return v;
  });

  const merged: CielOuvertTableRecord = {
    ...remote,
    usedLiveMinutes: mergedUsedLiveMinutes,
    videos: mergedVideos.length > 0 ? mergedVideos : remote.videos,
  };
  db.cielOuvertTables[idx] = merged;
  if (remoteVersion > 0) {
    localTableVersionMs.set(remote.id, remoteVersion);
  }
  return merged;
}

export function upsertCielOuvertOrderIntoDb(
  db: DatabaseState,
  remote: CielOuvertOrderRecord & { _fsUpdatedAtMs?: number }
): CielOuvertOrderRecord {
  if (!Array.isArray(db.cielOuvertOrders)) {
    db.cielOuvertOrders = [];
  }
  advanceCounterFromPrefixedCode(db, 'COCMD', remote.orderNumber, /^(?:TEST-)?(?:NAYO-)?COCMD-0*(\d+)$/);
  advanceCounterFromPrefixedCode(db, 'COFAC', remote.invoiceNumber, /^(?:TEST-)?(?:NAYO-)?COFAC-0*(\d+)$/);

  const idx = db.cielOuvertOrders.findIndex((o) => o.id === remote.id);
  if (idx === -1) {
    db.cielOuvertOrders.unshift(remote);
    if (remote._fsUpdatedAtMs) {
      localOrderVersionMs.set(remote.id, remote._fsUpdatedAtMs);
    }
    return remote;
  }

  const local = db.cielOuvertOrders[idx];
  const localVersion = localOrderVersionMs.get(remote.id) || 0;
  const remoteVersion = remote._fsUpdatedAtMs || 0;

  if (localVersion > remoteVersion && remoteVersion > 0) {
    return local;
  }

  const merged: CielOuvertOrderRecord = {
    ...remote,
    codeStatus: local.codeStatus === 'UTILISÉ' || remote.codeStatus === 'UTILISÉ' ? 'UTILISÉ' : 'VALIDE',
    paymentStatus:
      local.paymentStatus === 'PAYÉ' || remote.paymentStatus === 'PAYÉ'
        ? 'PAYÉ'
        : remote.paymentStatus,
    verifiedAt: remote.verifiedAt || local.verifiedAt,
    verifiedByName: remote.verifiedByName || local.verifiedByName,
  };
  db.cielOuvertOrders[idx] = merged;
  if (remoteVersion > 0) {
    localOrderVersionMs.set(remote.id, remoteVersion);
  }
  return merged;
}

export async function writeCielOuvertTableToFirestore(
  table: CielOuvertTableRecord
): Promise<{
  ok: boolean;
  code: 'OK' | ServiceAccountCommitErrorCode | 'FIREBASE_CONFIG_MISSING';
  httpStatus: number;
  error?: string;
}> {
  const updatedAtIso = new Date().toISOString();
  localTableVersionMs.set(table.id, Date.parse(updatedAtIso) || Date.now());

  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    return { ok: false, code: 'FIREBASE_CONFIG_MISSING', httpStatus: 503, error: 'Config Firebase manquante.' };
  }
  if (!hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    return { ok: false, code: 'SERVICE_ACCOUNT_MISSING', httpStatus: 503, error: 'Compte de Service absent.' };
  }

  const docName = `projects/${fbCfg.projectId}/databases/${fbCfg.databaseId}/documents/${CIEL_OUVERT_TABLES_COLLECTION}/${encodeURIComponent(table.id)}`;
  const fields = cielOuvertTableToFirestoreFields(table, updatedAtIso);
  const res = await firestoreCommitWithServiceAccount({
    projectId: fbCfg.projectId,
    databaseId: fbCfg.databaseId,
    writes: [{ update: { name: docName, fields } }],
    timeoutMs: 7000,
  });
  if (!res.ok) {
    console.warn(`[CielOuvert] Échec écriture Firestore table ${table.id} (${table.tableNumber}):`, res.code, res.message);
  }
  return res;
}

export async function writeCielOuvertTablesBatchToFirestore(
  tables: CielOuvertTableRecord[],
  options?: { onlyIfMissing?: boolean }
): Promise<{ ok: boolean; count: number }> {
  if (!Array.isArray(tables) || tables.length === 0) return { ok: true, count: 0 };
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg || !hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    return { ok: false, count: 0 };
  }

  const onlyIfMissing = Boolean(options?.onlyIfMissing);
  const updatedAtIso = new Date().toISOString();
  const updatedMs = Date.parse(updatedAtIso) || Date.now();
  let committed = 0;

  const buildWrite = (table: CielOuvertTableRecord): Record<string, unknown> => {
    const docName = `projects/${fbCfg.projectId}/databases/${fbCfg.databaseId}/documents/${CIEL_OUVERT_TABLES_COLLECTION}/${encodeURIComponent(table.id)}`;
    const writeObj: Record<string, unknown> = {
      update: {
        name: docName,
        fields: cielOuvertTableToFirestoreFields(table, updatedAtIso),
      },
    };
    if (onlyIfMissing) {
      writeObj.currentDocument = { exists: false };
    }
    return writeObj;
  };

  for (let i = 0; i < tables.length; i += 25) {
    const slice = tables.slice(i, i + 25);
    if (!onlyIfMissing) {
      for (const table of slice) {
        localTableVersionMs.set(table.id, updatedMs);
      }
    }
    const writes = slice.map(buildWrite);
    const res = await firestoreCommitWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      writes,
      timeoutMs: 7500,
    });
    if (res.ok) {
      for (const table of slice) {
        localTableVersionMs.set(table.id, updatedMs);
      }
      committed += slice.length;
    } else if (onlyIfMissing && res.code === 'ALREADY_EXISTS') {
      // Un document du lot existe déjà à distance : on écrit un par un ceux qui manquent réellement sans écraser les autres
      if (slice.length > 1) {
        for (const table of slice) {
          const singleRes = await firestoreCommitWithServiceAccount({
            projectId: fbCfg.projectId,
            databaseId: fbCfg.databaseId,
            writes: [buildWrite(table)],
            timeoutMs: 6000,
          });
          if (singleRes.ok) {
            localTableVersionMs.set(table.id, updatedMs);
            committed += 1;
          }
        }
      }
    } else {
      console.warn('[CielOuvert] Échec batch Firestore tables:', res.code, res.message);
    }
  }
  return { ok: onlyIfMissing || committed === tables.length, count: committed };
}

export async function writeCielOuvertOrdersBatchToFirestore(
  orders: CielOuvertOrderRecord[],
  options?: { onlyIfMissing?: boolean }
): Promise<{ ok: boolean; count: number }> {
  if (!Array.isArray(orders) || orders.length === 0) return { ok: true, count: 0 };
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg || !hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    return { ok: false, count: 0 };
  }

  const onlyIfMissing = Boolean(options?.onlyIfMissing);
  const updatedAtIso = new Date().toISOString();
  const updatedMs = Date.parse(updatedAtIso) || Date.now();
  let committed = 0;

  const buildWrite = (order: CielOuvertOrderRecord): Record<string, unknown> => {
    const docName = `projects/${fbCfg.projectId}/databases/${fbCfg.databaseId}/documents/${CIEL_OUVERT_ORDERS_COLLECTION}/${encodeURIComponent(order.id)}`;
    const writeObj: Record<string, unknown> = {
      update: {
        name: docName,
        fields: cielOuvertOrderToFirestoreFields(order, updatedAtIso),
      },
    };
    if (onlyIfMissing) {
      writeObj.currentDocument = { exists: false };
    }
    return writeObj;
  };

  for (let i = 0; i < orders.length; i += 25) {
    const slice = orders.slice(i, i + 25);
    if (!onlyIfMissing) {
      for (const order of slice) {
        localOrderVersionMs.set(order.id, updatedMs);
      }
    }
    const writes = slice.map(buildWrite);
    const res = await firestoreCommitWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      writes,
      timeoutMs: 7500,
    });
    if (res.ok) {
      for (const order of slice) {
        localOrderVersionMs.set(order.id, updatedMs);
      }
      committed += slice.length;
    } else if (onlyIfMissing && res.code === 'ALREADY_EXISTS') {
      if (slice.length > 1) {
        for (const order of slice) {
          const singleRes = await firestoreCommitWithServiceAccount({
            projectId: fbCfg.projectId,
            databaseId: fbCfg.databaseId,
            writes: [buildWrite(order)],
            timeoutMs: 6000,
          });
          if (singleRes.ok) {
            localOrderVersionMs.set(order.id, updatedMs);
            committed += 1;
          }
        }
      }
    } else {
      console.warn('[CielOuvert] Échec batch Firestore commandes:', res.code, res.message);
    }
  }
  return { ok: onlyIfMissing || committed === orders.length, count: committed };
}

export async function writeCielOuvertOrderToFirestore(
  order: CielOuvertOrderRecord
): Promise<{
  ok: boolean;
  code: 'OK' | ServiceAccountCommitErrorCode | 'FIREBASE_CONFIG_MISSING';
  httpStatus: number;
  error?: string;
}> {
  const updatedAtIso = new Date().toISOString();
  localOrderVersionMs.set(order.id, Date.parse(updatedAtIso) || Date.now());

  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    return { ok: false, code: 'FIREBASE_CONFIG_MISSING', httpStatus: 503, error: 'Config Firebase manquante.' };
  }
  if (!hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    return { ok: false, code: 'SERVICE_ACCOUNT_MISSING', httpStatus: 503, error: 'Compte de Service absent.' };
  }

  const docName = `projects/${fbCfg.projectId}/databases/${fbCfg.databaseId}/documents/${CIEL_OUVERT_ORDERS_COLLECTION}/${encodeURIComponent(order.id)}`;
  const fields = cielOuvertOrderToFirestoreFields(order, updatedAtIso);
  const res = await firestoreCommitWithServiceAccount({
    projectId: fbCfg.projectId,
    databaseId: fbCfg.databaseId,
    writes: [{ update: { name: docName, fields } }],
    timeoutMs: 7000,
  });
  if (!res.ok) {
    console.warn(`[CielOuvert] Échec écriture Firestore commande ${order.id} (${order.orderNumber}):`, res.code, res.message);
  }
  return res;
}

export async function hydrateCielOuvertTableByIdFromFirestore(
  tableId: string,
  db: DatabaseState
): Promise<CielOuvertTableRecord | null> {
  const cleanId = String(tableId || '').trim();
  if (!cleanId) return null;

  const existingInFlight = inFlightTableReads.get(cleanId);
  if (existingInFlight) {
    return existingInFlight;
  }

  const task = (async (): Promise<CielOuvertTableRecord | null> => {
    const localFallback = (db.cielOuvertTables || []).find((t) => t.id === cleanId) || null;
    const fbCfg = readServerFirebaseConfig();
    if (!fbCfg || !hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
      return localFallback;
    }

    const res = await firestoreGetDocumentWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      collectionId: CIEL_OUVERT_TABLES_COLLECTION,
      documentId: cleanId,
      timeoutMs: 5000,
    });

    if (!res.ok || !res.exists || !res.document) {
      return localFallback;
    }

    const parsed = cielOuvertTableFromFirestoreDoc(res.document);
    if (!parsed) {
      return localFallback;
    }

    const merged = upsertCielOuvertTableIntoDb(db, parsed);
    saveDatabase(db);
    return merged;
  })();

  inFlightTableReads.set(cleanId, task);
  try {
    return await task;
  } finally {
    if (inFlightTableReads.get(cleanId) === task) {
      inFlightTableReads.delete(cleanId);
    }
  }
}

export async function syncCielOuvertTablesFromFirestore(
  db: DatabaseState
): Promise<{ synced: number; backfilled: number; ok: boolean }> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg || !hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    return { synced: 0, backfilled: 0, ok: false };
  }

  if (inFlightTablesSync) {
    await inFlightTablesSync;
    return { synced: (db.cielOuvertTables || []).length, backfilled: 0, ok: true };
  }

  let syncedCount = 0;
  let backfilledCount = 0;
  let allOk = true;
  let completedPagination = false;
  const remoteIds = new Set<string>();
  const task = (async () => {
    let pageToken: string | null = null;
    for (let page = 0; page < 20; page += 1) {
      const listRes = await firestoreListCollectionPageWithServiceAccount({
        projectId: fbCfg.projectId,
        databaseId: fbCfg.databaseId,
        collectionId: CIEL_OUVERT_TABLES_COLLECTION,
        pageSize: 50,
        pageToken,
        timeoutMs: 6000,
      });
      if (!listRes.ok) {
        allOk = false;
        break;
      }
      for (const doc of listRes.documents) {
        const parsed = cielOuvertTableFromFirestoreDoc(doc);
        if (parsed) {
          remoteIds.add(parsed.id);
          upsertCielOuvertTableIntoDb(db, parsed);
          syncedCount += 1;
        }
      }
      if (!listRes.nextPageToken) {
        completedPagination = true;
        break;
      }
      pageToken = listRes.nextPageToken;
    }

    // Reprise automatique (backfill) : pousse vers Firestore toute table locale/tmp absente de Firestore, sans jamais écraser un document distant
    if (allOk && completedPagination && Array.isArray(db.cielOuvertTables) && db.cielOuvertTables.length > 0) {
      const missingLocal = db.cielOuvertTables.filter((t) => t?.id && !remoteIds.has(t.id));
      if (missingLocal.length > 0) {
        const bf = await writeCielOuvertTablesBatchToFirestore(missingLocal, { onlyIfMissing: true });
        backfilledCount = bf.count;
      }
    }

    if (syncedCount > 0) {
      saveDatabase(db);
    }
  })();

  inFlightTablesSync = task;
  try {
    await task;
  } finally {
    if (inFlightTablesSync === task) {
      inFlightTablesSync = null;
    }
  }
  return { synced: syncedCount, backfilled: backfilledCount, ok: allOk };
}

export async function syncCielOuvertOrdersFromFirestore(
  db: DatabaseState
): Promise<{ synced: number; backfilled: number; ok: boolean }> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg || !hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    return { synced: 0, backfilled: 0, ok: false };
  }

  if (inFlightOrdersSync) {
    await inFlightOrdersSync;
    return { synced: (db.cielOuvertOrders || []).length, backfilled: 0, ok: true };
  }

  let syncedCount = 0;
  let backfilledCount = 0;
  let allOk = true;
  let completedPagination = false;
  const remoteIds = new Set<string>();
  const task = (async () => {
    let pageToken: string | null = null;
    for (let page = 0; page < 20; page += 1) {
      const listRes = await firestoreListCollectionPageWithServiceAccount({
        projectId: fbCfg.projectId,
        databaseId: fbCfg.databaseId,
        collectionId: CIEL_OUVERT_ORDERS_COLLECTION,
        pageSize: 50,
        pageToken,
        timeoutMs: 6000,
      });
      if (!listRes.ok) {
        allOk = false;
        break;
      }
      for (const doc of listRes.documents) {
        const parsed = cielOuvertOrderFromFirestoreDoc(doc);
        if (parsed) {
          remoteIds.add(parsed.id);
          upsertCielOuvertOrderIntoDb(db, parsed);
          syncedCount += 1;
        }
      }
      if (!listRes.nextPageToken) {
        completedPagination = true;
        break;
      }
      pageToken = listRes.nextPageToken;
    }

    // Reprise automatique (backfill) : pousse vers Firestore toute commande locale/tmp absente de Firestore, sans jamais écraser un document distant
    if (allOk && completedPagination && Array.isArray(db.cielOuvertOrders) && db.cielOuvertOrders.length > 0) {
      const missingLocal = db.cielOuvertOrders.filter((o) => o?.id && !remoteIds.has(o.id));
      if (missingLocal.length > 0) {
        const bf = await writeCielOuvertOrdersBatchToFirestore(missingLocal, { onlyIfMissing: true });
        backfilledCount = bf.count;
      }
    }

    if (syncedCount > 0) {
      saveDatabase(db);
    }
  })();

  inFlightOrdersSync = task;
  try {
    await task;
  } finally {
    if (inFlightOrdersSync === task) {
      inFlightOrdersSync = null;
    }
  }
  return { synced: syncedCount, backfilled: backfilledCount, ok: allOk };
}

export async function hydrateCielOuvertOrderByIdFromFirestore(
  orderId: string,
  db: DatabaseState
): Promise<CielOuvertOrderRecord | null> {
  const cleanId = String(orderId || '').trim();
  if (!cleanId) return null;
  const localFallback = (db.cielOuvertOrders || []).find((o) => o.id === cleanId) || null;
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg || !hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    return localFallback;
  }
  const res = await firestoreGetDocumentWithServiceAccount({
    projectId: fbCfg.projectId,
    databaseId: fbCfg.databaseId,
    collectionId: CIEL_OUVERT_ORDERS_COLLECTION,
    documentId: cleanId,
    timeoutMs: 5000,
  });
  if (!res.ok || !res.exists || !res.document) {
    return localFallback;
  }
  const parsed = cielOuvertOrderFromFirestoreDoc(res.document);
  if (!parsed) return localFallback;
  const merged = upsertCielOuvertOrderIntoDb(db, parsed);
  saveDatabase(db);
  return merged;
}

export async function hydrateCielOuvertOrderByCodeFromFirestore(
  rawCode: string,
  db: DatabaseState
): Promise<CielOuvertOrderRecord | null> {
  const cleanCode = String(rawCode || '').replace(/\s+/g, '').toUpperCase();
  if (!cleanCode) return null;
  const localFallback =
    (db.cielOuvertOrders || []).find((o) => o.pickupCode.toUpperCase() === cleanCode) || null;
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg || !hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    return localFallback;
  }

  const qRes = await firestoreRunStructuredQueryWithServiceAccount({
    projectId: fbCfg.projectId,
    databaseId: fbCfg.databaseId,
    collectionId: CIEL_OUVERT_ORDERS_COLLECTION,
    fieldPath: 'pickupCode',
    value: cleanCode,
    limit: 5,
    timeoutMs: 5000,
  });
  if (qRes.ok && qRes.documents.length > 0) {
    let matched: CielOuvertOrderRecord | null = null;
    for (const doc of qRes.documents) {
      const parsed = cielOuvertOrderFromFirestoreDoc(doc);
      if (parsed) {
        const merged = upsertCielOuvertOrderIntoDb(db, parsed);
        if (merged.pickupCode.toUpperCase() === cleanCode) {
          matched = merged;
        }
      }
    }
    if (matched) {
      saveDatabase(db);
      return matched;
    }
  }

  // Repli si la requête ciblée échoue ou si la casse diffère
  if (!qRes.ok) {
    await syncCielOuvertOrdersFromFirestore(db);
    return (db.cielOuvertOrders || []).find((o) => o.pickupCode.toUpperCase() === cleanCode) || localFallback;
  }

  return localFallback;
}

