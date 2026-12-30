import type { Request } from 'express';
import {
  normalizeCielOuvertSchedulePayload,
} from '../shared/cielOuvertWindow.ts';
import type { CielOuvertScheduleConfig } from '../src/types.ts';
import {
  firestoreCommitWithServiceAccount,
  firestoreGetDocumentWithServiceAccount,
  hasFirebaseServiceAccountConfigured,
  type FirestoreRestDocument,
  type ServiceAccountCommitErrorCode,
} from './firebaseServiceAccount.ts';
import { readServerFirebaseConfig } from './serverContext.ts';
import { getDefaultCielOuvertSchedule, type DatabaseState } from './store.ts';

export const CIEL_OUVERT_FIRESTORE_COLLECTION = 'parametres';
export const CIEL_OUVERT_FIRESTORE_DOC_ID = 'ciel_ouvert';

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
