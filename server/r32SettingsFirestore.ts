import crypto from 'node:crypto';
import type { Request } from 'express';
import {
  R32_JOURNAL_COLLECTION,
  R32_PARAMETRES_COLLECTION,
  buildDefaultR32AssistantConfig,
  buildDefaultR32BandeAnnoncesConfig,
  buildDefaultR32FetesAnnoncesConfig,
  buildDefaultR32GlobalMessageConfig,
  buildDefaultR32InscriptionsConfig,
  buildDefaultR32MaintenanceStandbyConfig,
  buildDefaultR32PanneauEtatConfig,
  buildDefaultR32PartenairesConfig,
  buildDefaultR32PricingRatesConfig,
  buildDefaultR32SloganConfig,
  buildDefaultR32TauxConfig,
  formatKinshasaTimestampLabel,
  normalizeR32AssistantConfig,
  normalizeR32BandeAnnoncesConfig,
  normalizeR32FetesAnnoncesConfig,
  normalizeR32GlobalMessageConfig,
  normalizeR32InscriptionsConfig,
  normalizeR32MaintenanceStandbyConfig,
  normalizeR32PanneauEtatConfig,
  normalizeR32PartenairesConfig,
  normalizeR32PricingRatesConfig,
  normalizeR32SloganConfig,
  normalizeR32TauxConfig,
  type R32AssistantConfig,
  type R32AuditJournalEntry,
  type R32BandeAnnoncesConfig,
  type R32FetesAnnoncesConfig,
  type R32GlobalMessageConfig,
  type R32InscriptionsConfig,
  type R32MaintenanceStandbyConfig,
  type R32PanneauEtatConfig,
  type R32PartenairesConfig,
  type R32PricingRatesConfig,
  type R32SettingsBundle,
  type R32SettingsMetaEntry,
  type R32SloganConfig,
  type R32TauxConfig,
} from '../shared/r32Settings.ts';
import type { BillboardAd, PartnerItem } from '../src/types.ts';
import { extractFirebaseIdTokenFromRequest } from './cielOuvertFirestore.ts';
import {
  firestoreCommitWithServiceAccount,
  firestoreGetDocumentWithServiceAccount,
  firestoreListCollectionPageWithServiceAccount,
  hasFirebaseServiceAccountConfigured,
  type FirestoreRestDocument,
  type ServiceAccountCommitErrorCode,
} from './firebaseServiceAccount.ts';
import { readServerFirebaseConfig } from './serverContext.ts';
import type { DatabaseState } from './store.ts';

type FirestoreRestValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

const SECRET_AD_FIELD_KEYS = new Set([
  'zone_secrete',
  'continent_secret',
  'pays_secret',
  'province_secrete',
  'ville_secrete',
  'allProvinces',
]);

export interface R32ActorInfo {
  email: string;
  uid: string;
  name: string;
}

export interface R32CommitResult {
  ok: boolean;
  firestoreConfirmed: boolean;
  code: 'OK' | ServiceAccountCommitErrorCode | 'FIREBASE_CONFIG_MISSING';
  httpStatus: number;
  confirmedAtIso?: string;
  kinshasaTime?: string;
  auditEntry?: R32AuditJournalEntry;
  error?: string;
}

export function jsToFirestoreValue(val: unknown): FirestoreRestValue | undefined {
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

export function firestoreValueToJs(raw: unknown): unknown {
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

export function objectToFirestoreFields(
  obj: Record<string, unknown>,
  options: { stripSecretAdFields?: boolean } = {}
): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (options.stripSecretAdFields && SECRET_AD_FIELD_KEYS.has(k)) continue;
    const fsVal = jsToFirestoreValue(v);
    if (fsVal !== undefined) {
      fields[k] = fsVal;
    }
  }
  return fields;
}

export function firestoreDocToPlainObject(
  doc: FirestoreRestDocument | null | undefined
): Record<string, unknown> | null {
  if (!doc || !doc.fields || typeof doc.fields !== 'object') return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields)) {
    const jsVal = firestoreValueToJs(v);
    if (jsVal !== undefined) {
      out[k] = jsVal;
    }
  }
  return out;
}

export function extractR32ActorFromRequest(req: Request & { authUser?: { id?: string; email?: string; name?: string } }): R32ActorInfo {
  const email = (req.authUser?.email || 'dimbelejeremie50@gmail.com').trim().slice(0, 160);
  const uid = (req.authUser?.id || 'CBa2erbfivNE3Sdji5Zgc9ruerT2').trim().slice(0, 128);
  const name = (req.authUser?.name || 'Boss NAYO PRO').trim().slice(0, 120);
  return { email, uid, name };
}

function makeDocName(projectId: string, databaseId: string, collectionId: string, docId: string): string {
  return `projects/${projectId}/databases/${databaseId}/documents/${collectionId}/${docId}`;
}

async function fetchFirestoreDocPublicGet(
  fbCfg: { projectId: string; databaseId: string; apiKey: string },
  collectionId: string,
  docId: string,
  timeoutMs = 5000
): Promise<{ ok: boolean; exists: boolean; document: FirestoreRestDocument | null; error?: string }> {
  const keyParam = fbCfg.apiKey ? `?key=${encodeURIComponent(fbCfg.apiKey)}` : '';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fbCfg.projectId)}/databases/${encodeURIComponent(fbCfg.databaseId)}/documents/${encodeURIComponent(collectionId)}/${encodeURIComponent(docId)}${keyParam}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'GET', signal: controller.signal });
    if (res.ok) {
      const doc = (await res.json().catch(() => null)) as FirestoreRestDocument | null;
      return { ok: true, exists: Boolean(doc?.name), document: doc };
    }
    if (res.status === 404) {
      return { ok: true, exists: false, document: null };
    }
    return { ok: false, exists: false, document: null, error: `HTTP ${res.status}` };
  } catch {
    return { ok: false, exists: false, document: null, error: 'NETWORK_ERROR' };
  } finally {
    clearTimeout(timeout);
  }
}

export async function readR32DocFromFirestore(
  collectionId: string,
  docId: string,
  options: { firebaseIdToken?: string } = {}
): Promise<{ ok: boolean; exists: boolean; data: Record<string, unknown> | null; source: 'firestore' | 'not_found' | 'error' }> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    return { ok: false, exists: false, data: null, source: 'error' };
  }

  let docRes: { ok: boolean; exists: boolean; document: FirestoreRestDocument | null } | null = null;
  if (hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    const saRes = await firestoreGetDocumentWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      collectionId,
      documentId: docId,
      timeoutMs: 5000,
    });
    if (saRes.ok) {
      docRes = { ok: true, exists: saRes.exists, document: saRes.document };
    }
  }

  if (!docRes && options.firebaseIdToken) {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fbCfg.projectId)}/databases/${encodeURIComponent(fbCfg.databaseId)}/documents/${encodeURIComponent(collectionId)}/${encodeURIComponent(docId)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const r = await fetch(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${options.firebaseIdToken}` },
        signal: controller.signal,
      });
      if (r.ok) {
        const parsed = (await r.json().catch(() => null)) as FirestoreRestDocument | null;
        docRes = { ok: true, exists: Boolean(parsed?.name), document: parsed };
      } else if (r.status === 404) {
        docRes = { ok: true, exists: false, document: null };
      }
    } catch {
      // fallback to public GET below
    } finally {
      clearTimeout(timeout);
    }
  }

  if (!docRes) {
    docRes = await fetchFirestoreDocPublicGet(fbCfg, collectionId, docId, 5000);
  }

  if (!docRes.ok) {
    return { ok: false, exists: false, data: null, source: 'error' };
  }
  if (!docRes.exists || !docRes.document) {
    return { ok: true, exists: false, data: null, source: 'not_found' };
  }
  const plain = firestoreDocToPlainObject(docRes.document);
  if (!plain) {
    return { ok: true, exists: false, data: null, source: 'not_found' };
  }
  return { ok: true, exists: true, data: plain, source: 'firestore' };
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
  const { projectId, databaseId, bearerToken, writes, timeoutMs = 6500 } = params;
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
    const errJson = (await res.json().catch(() => null)) as { error?: { status?: string } } | null;
    const fsStatus = String(errJson?.error?.status || '').toUpperCase();
    if (res.status === 403 || fsStatus === 'PERMISSION_DENIED') {
      return { ok: false, code: 'PERMISSION_DENIED', httpStatus: 403, message: 'Permission Firestore refusée. Reconnectez Google Admin Boss.' };
    }
    if (res.status === 401 || fsStatus === 'UNAUTHENTICATED') {
      return { ok: false, code: 'UNAUTHENTICATED', httpStatus: 401, message: 'Jeton Firebase expiré ou non valide. Reconnectez Google Admin Boss.' };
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

async function executeAuthorizedFirestoreWrites(
  writes: Array<Record<string, unknown>>,
  options: { firebaseIdToken?: string } = {}
): Promise<{
  ok: boolean;
  code: 'OK' | ServiceAccountCommitErrorCode | 'FIREBASE_CONFIG_MISSING';
  httpStatus: number;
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

  if (hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    const commitRes = await firestoreCommitWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      writes,
      timeoutMs: 6500,
    });
    if (commitRes.ok) {
      return { ok: true, code: 'OK', httpStatus: 200 };
    }
    if (!options.firebaseIdToken) {
      return {
        ok: false,
        code: commitRes.code,
        httpStatus: commitRes.httpStatus || 503,
        error: `Enregistrement Firestore non confirmé : ${commitRes.message}`,
      };
    }
  }

  if (options.firebaseIdToken) {
    const tokenRes = await firestoreCommitWithBearerToken({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      bearerToken: options.firebaseIdToken,
      writes,
      timeoutMs: 6500,
    });
    if (tokenRes.ok) {
      return { ok: true, code: 'OK', httpStatus: 200 };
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

export function buildR32AuditJournalEntry(params: {
  settingKey: string;
  settingLabel: string;
  firestorePath: string;
  oldValue: string;
  newValue: string;
  actor: R32ActorInfo;
  source?: string;
}): R32AuditJournalEntry {
  const now = new Date();
  const createdAtIso = now.toISOString();
  const rand = crypto.randomBytes(3).toString('hex');
  const safeKey = params.settingKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'setting';
  return {
    id: `r32_${Date.now()}_${safeKey}_${rand}`.slice(0, 120),
    settingKey: params.settingKey.slice(0, 80),
    settingLabel: params.settingLabel.slice(0, 160),
    firestorePath: params.firestorePath.slice(0, 160),
    oldValue: String(params.oldValue ?? '').slice(0, 1950),
    newValue: String(params.newValue ?? '').slice(0, 1950),
    actorEmail: (params.actor.email || 'admin@nayopro.pro').slice(0, 160),
    actorUid: (params.actor.uid || 'ADMIN').slice(0, 128),
    actorName: (params.actor.name || 'Boss NAYO PRO').slice(0, 120),
    kinshasaTime: formatKinshasaTimestampLabel(now).slice(0, 80),
    createdAtIso,
    source: (params.source || 'admin_r32_api').slice(0, 64),
  };
}

export function buildR32AuditWriteOp(
  projectId: string,
  databaseId: string,
  entry: R32AuditJournalEntry
): Record<string, unknown> {
  return {
    update: {
      name: makeDocName(projectId, databaseId, R32_JOURNAL_COLLECTION, entry.id),
      fields: objectToFirestoreFields(entry as unknown as Record<string, unknown>, {
        stripSecretAdFields: true,
      }),
    },
    currentDocument: { exists: false },
  };
}

export async function appendR32AuditJournalEntry(
  params: {
    settingKey: string;
    settingLabel: string;
    firestorePath: string;
    oldValue: string;
    newValue: string;
    actor: R32ActorInfo;
    source?: string;
  },
  options: { firebaseIdToken?: string } = {}
): Promise<R32CommitResult> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    return {
      ok: false,
      firestoreConfirmed: false,
      code: 'FIREBASE_CONFIG_MISSING',
      httpStatus: 503,
      error: 'Configuration Firebase manquante sur le serveur.',
    };
  }
  const entry = buildR32AuditJournalEntry(params);
  const res = await executeAuthorizedFirestoreWrites(
    [buildR32AuditWriteOp(fbCfg.projectId, fbCfg.databaseId, entry)],
    options
  );
  if (!res.ok) {
    return {
      ok: false,
      firestoreConfirmed: false,
      code: res.code,
      httpStatus: res.httpStatus,
      error: res.error,
    };
  }
  return {
    ok: true,
    firestoreConfirmed: true,
    code: 'OK',
    httpStatus: 200,
    confirmedAtIso: entry.createdAtIso,
    kinshasaTime: entry.kinshasaTime,
    auditEntry: entry,
  };
}

export function buildFallbackR32FromDb(db: DatabaseState): Omit<R32SettingsBundle, 'loadedAtIso' | 'meta'> {
  const subs = db.subscriptionConfig;
  const rates = db.exchangeRates || { usdToCdf: 2300, eurToCdf: 2650, updatedAt: '' };
  const maintFallback = buildDefaultR32MaintenanceStandbyConfig();
  if (typeof db.siteSettings?.temps_veille_secondes === 'number' && db.siteSettings.temps_veille_secondes >= 10) {
    maintFallback.temps_veille_secondes = Math.round(db.siteSettings.temps_veille_secondes);
    maintFallback.tvConfig.standbySeconds = Math.round(db.siteSettings.temps_veille_secondes);
  }
  const bcs = Array.isArray(db.broadcasts) ? db.broadcasts.slice(0, 30) : [];
  return {
    taux: normalizeR32TauxConfig((db.r32Taux || rates) as unknown as Record<string, unknown>, buildDefaultR32TauxConfig()),
    pricing_rates: normalizeR32PricingRatesConfig(
      (db.r32PricingRates || {
        categoryPricing: subs?.categoryPricing,
        usdToCdf: rates.usdToCdf,
        eurToCdf: rates.eurToCdf,
        freeUntilJanuary: Boolean(subs?.freeUntilJanuary),
        mpesaNumber: subs?.mpesaNumber || '+243 82 13 38 794',
        mpesaName: subs?.mpesaName || 'GADI EZRA',
      }) as unknown as Record<string, unknown>,
      buildDefaultR32PricingRatesConfig()
    ),
    global_message: normalizeR32GlobalMessageConfig(
      (db.r32GlobalMessage || {
        title: "Période gratuite jusqu'en Janvier",
        subtitle: 'Inscription gratuite - Abonnement payant à partir de Janvier',
        enabled: Boolean(subs?.freeUntilJanuary),
      }) as unknown as Record<string, unknown>,
      buildDefaultR32GlobalMessageConfig()
    ),
    bande_annonces: normalizeR32BandeAnnoncesConfig(
      (db.r32BandeAnnonces || {
        latestMessage: bcs[0]?.message || '',
        items: bcs,
      }) as unknown as Record<string, unknown>,
      buildDefaultR32BandeAnnoncesConfig()
    ),
    slogan_defilant: normalizeR32SloganConfig(db.r32Slogan as unknown as Record<string, unknown> | undefined, buildDefaultR32SloganConfig()),
    maintenance_standby: normalizeR32MaintenanceStandbyConfig(db.r32MaintenanceStandby as unknown as Record<string, unknown> | undefined, maintFallback),
    panneau_etat: normalizeR32PanneauEtatConfig(db.r32PanneauEtat as unknown as Record<string, unknown> | undefined, buildDefaultR32PanneauEtatConfig()),
    partenaires_config: normalizeR32PartenairesConfig(db.r32PartenairesConfig as unknown as Record<string, unknown> | undefined, buildDefaultR32PartenairesConfig()),
    inscriptions_config: normalizeR32InscriptionsConfig(db.r32InscriptionsConfig as unknown as Record<string, unknown> | undefined, buildDefaultR32InscriptionsConfig()),
    assistant_config: normalizeR32AssistantConfig(db.r32AssistantConfig as unknown as Record<string, unknown> | undefined, buildDefaultR32AssistantConfig()),
    fetes_annonces: normalizeR32FetesAnnoncesConfig(db.r32FetesAnnonces as unknown as Record<string, unknown> | undefined, buildDefaultR32FetesAnnoncesConfig()),
  };
}

export function applyResolvedR32ToDbMirror(db: DatabaseState, bundle: R32SettingsBundle): void {
  db.r32Taux = bundle.taux;
  db.r32PricingRates = bundle.pricing_rates;
  db.r32GlobalMessage = bundle.global_message;
  db.r32BandeAnnonces = bundle.bande_annonces;
  db.r32Slogan = bundle.slogan_defilant;
  db.r32MaintenanceStandby = bundle.maintenance_standby;
  db.r32PanneauEtat = bundle.panneau_etat;
  db.r32PartenairesConfig = bundle.partenaires_config;
  db.r32InscriptionsConfig = bundle.inscriptions_config;
  db.r32AssistantConfig = bundle.assistant_config;
  if (bundle.fetes_annonces) {
    db.r32FetesAnnonces = bundle.fetes_annonces;
  }

  if (bundle.meta.taux?.exists) {
    db.exchangeRates = {
      usdToCdf: bundle.taux.usdToCdf,
      eurToCdf: bundle.taux.eurToCdf,
      updatedAt: bundle.taux.updatedAt || db.exchangeRates?.updatedAt || new Date().toISOString(),
    };
  }
  if (bundle.meta.pricing_rates?.exists && db.subscriptionConfig) {
    if (bundle.pricing_rates.categoryPricing) {
      db.subscriptionConfig.categoryPricing = bundle.pricing_rates.categoryPricing;
      db.subscriptionConfig.priceExpertCdf = bundle.pricing_rates.categoryPricing.EXPERT?.C ?? db.subscriptionConfig.priceExpertCdf;
      db.subscriptionConfig.priceVendeurCdf = bundle.pricing_rates.categoryPricing.VENDEUR?.C ?? db.subscriptionConfig.priceVendeurCdf;
      db.subscriptionConfig.priceFournisseurCdf = bundle.pricing_rates.categoryPricing.FOURNISSEUR?.C ?? db.subscriptionConfig.priceFournisseurCdf;
      db.subscriptionConfig.priceEntrepriseCdf = bundle.pricing_rates.categoryPricing.ENTREPRISE?.C ?? db.subscriptionConfig.priceEntrepriseCdf;
    }
    db.subscriptionConfig.freeUntilJanuary = bundle.pricing_rates.freeUntilJanuary;
    db.subscriptionConfig.mpesaNumber = bundle.pricing_rates.mpesaNumber;
    db.subscriptionConfig.mpesaName = bundle.pricing_rates.mpesaName;
  }
  if (bundle.meta.maintenance_standby?.exists && db.siteSettings) {
    db.siteSettings.temps_veille_secondes = bundle.maintenance_standby.temps_veille_secondes;
  }
  if (bundle.meta.bande_annonces?.exists && Array.isArray(bundle.bande_annonces.items)) {
    db.broadcasts = bundle.bande_annonces.items;
  }
}

export async function resolveAuthoritativeR32Bundle(
  db: DatabaseState,
  options: { firebaseIdToken?: string } = {}
): Promise<R32SettingsBundle> {
  const fb = buildFallbackR32FromDb(db);
  const keys = [
    'taux',
    'pricing_rates',
    'global_message',
    'bande_annonces',
    'slogan_defilant',
    'maintenance_standby',
    'panneau_etat',
    'partenaires_config',
    'inscriptions_config',
    'assistant_config',
    'fetes_annonces',
  ] as const;

  const reads = await Promise.all(
    keys.map(async (k) => ({
      key: k,
      res: await readR32DocFromFirestore(R32_PARAMETRES_COLLECTION, k, options),
    }))
  );

  const meta: Record<string, R32SettingsMetaEntry> = {};
  const byKey = new Map<string, Record<string, unknown> | null>();
  for (const r of reads) {
    meta[r.key] = {
      exists: r.res.exists,
      source: r.res.exists ? 'firestore' : r.res.source === 'not_found' ? 'fallback_not_found' : 'fallback_error',
    };
    byKey.set(r.key, r.res.data);
  }

  const bundle: R32SettingsBundle = {
    taux: normalizeR32TauxConfig(byKey.get('taux'), fb.taux),
    pricing_rates: normalizeR32PricingRatesConfig(byKey.get('pricing_rates'), fb.pricing_rates),
    global_message: normalizeR32GlobalMessageConfig(byKey.get('global_message'), fb.global_message),
    bande_annonces: normalizeR32BandeAnnoncesConfig(byKey.get('bande_annonces'), fb.bande_annonces),
    slogan_defilant: normalizeR32SloganConfig(byKey.get('slogan_defilant'), fb.slogan_defilant),
    maintenance_standby: normalizeR32MaintenanceStandbyConfig(byKey.get('maintenance_standby'), fb.maintenance_standby),
    panneau_etat: normalizeR32PanneauEtatConfig(byKey.get('panneau_etat'), fb.panneau_etat),
    partenaires_config: normalizeR32PartenairesConfig(byKey.get('partenaires_config'), fb.partenaires_config),
    inscriptions_config: normalizeR32InscriptionsConfig(byKey.get('inscriptions_config'), fb.inscriptions_config),
    assistant_config: normalizeR32AssistantConfig(byKey.get('assistant_config'), fb.assistant_config),
    fetes_annonces: normalizeR32FetesAnnoncesConfig(byKey.get('fetes_annonces'), fb.fetes_annonces),
    loadedAtIso: new Date().toISOString(),
    meta,
  };

  // Miroir RAM non-autoritaire aligné sur Firestore (jamais d'écriture disque sur GET)
  applyResolvedR32ToDbMirror(db, bundle);
  return bundle;
}

export async function commitR32DocsWithAudit(params: {
  primaryCollection?: string;
  primaryDocId: string;
  primaryPayload: Record<string, unknown>;
  companionWrites?: Array<{
    collectionId: string;
    docId: string;
    payload: Record<string, unknown>;
  }>;
  settingKey: string;
  settingLabel: string;
  oldValue: string;
  newValue: string;
  actor: R32ActorInfo;
  source?: string;
  firebaseIdToken?: string;
}): Promise<R32CommitResult> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    return {
      ok: false,
      firestoreConfirmed: false,
      code: 'FIREBASE_CONFIG_MISSING',
      httpStatus: 503,
      error: 'Configuration Firebase manquante sur le serveur — écriture Firestore impossible.',
    };
  }

  const col = params.primaryCollection || R32_PARAMETRES_COLLECTION;
  const auditEntry = buildR32AuditJournalEntry({
    settingKey: params.settingKey,
    settingLabel: params.settingLabel,
    firestorePath: `${col}/${params.primaryDocId}`,
    oldValue: params.oldValue,
    newValue: params.newValue,
    actor: params.actor,
    source: params.source,
  });

  const writes: Array<Record<string, unknown>> = [
    {
      update: {
        name: makeDocName(fbCfg.projectId, fbCfg.databaseId, col, params.primaryDocId),
        fields: objectToFirestoreFields(params.primaryPayload, { stripSecretAdFields: true }),
      },
    },
  ];

  for (const cw of params.companionWrites || []) {
    writes.push({
      update: {
        name: makeDocName(fbCfg.projectId, fbCfg.databaseId, cw.collectionId, cw.docId),
        fields: objectToFirestoreFields(cw.payload, { stripSecretAdFields: true }),
      },
    });
  }

  writes.push(buildR32AuditWriteOp(fbCfg.projectId, fbCfg.databaseId, auditEntry));

  const execRes = await executeAuthorizedFirestoreWrites(writes, {
    firebaseIdToken: params.firebaseIdToken,
  });

  if (!execRes.ok) {
    return {
      ok: false,
      firestoreConfirmed: false,
      code: execRes.code,
      httpStatus: execRes.httpStatus,
      error: execRes.error,
    };
  }

  return {
    ok: true,
    firestoreConfirmed: true,
    code: 'OK',
    httpStatus: 200,
    confirmedAtIso: auditEntry.createdAtIso,
    kinshasaTime: auditEntry.kinshasaTime,
    auditEntry,
  };
}

export async function commitAdActionToFirestore(params: {
  ad: BillboardAd;
  oldStatus: string;
  actionLabel: string;
  actor: R32ActorInfo;
  firebaseIdToken?: string;
}): Promise<R32CommitResult> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    return {
      ok: false,
      firestoreConfirmed: false,
      code: 'FIREBASE_CONFIG_MISSING',
      httpStatus: 503,
      error: 'Configuration Firebase manquante sur le serveur — écriture Firestore impossible.',
    };
  }

  const ad = params.ad;
  const nowIso = new Date().toISOString();
  const nextStatut = ad.status === 'ACTIVE' ? 'actif' : 'inactif';
  const basePayload: Record<string, unknown> = {
    id: ad.id,
    title: ad.title || 'Publicité NAYOpro',
    providerName: ad.providerName || 'NAYOpro',
    description: ad.description || '',
    lien: ad.lien || '',
    priceLabel: ad.priceLabel || '',
    position: ad.position || 'TOP',
    status: ad.status || 'EN ATTENTE',
    statut: nextStatut,
    pinnedTop: Boolean(ad.pinnedTop),
    isFounderAd: Boolean(ad.isFounderAd),
    durationDays: Number(ad.durationDays) || 30,
    startAt: ad.startAt || nowIso,
    endAt: ad.endAt || nowIso,
    whatsappLink: ad.whatsappLink || '',
    numeroWhatsapp: ad.numeroWhatsapp || ad.whatsappLink || '',
    imageUrl: ad.imageUrl || '',
    imageUrls: Array.isArray(ad.imageUrls) ? ad.imageUrls.slice(0, 10) : [],
    videoUrl: ad.videoUrl || '',
    mediaUrl: ad.mediaUrl || ad.imageUrl || '',
    publishedAt: ad.publishedAt || nowIso,
    updatedAt: ad.updatedAt || nowIso,
    createdAt: ad.createdAt || nowIso,
  };

  const fullWithSecretTargets: Record<string, unknown> = {
    ...basePayload,
    ...(ad.zone_secrete ? { zone_secrete: ad.zone_secrete } : {}),
    ...(ad.continent_secret ? { continent_secret: ad.continent_secret } : {}),
    ...(ad.pays_secret ? { pays_secret: ad.pays_secret } : {}),
    ...(ad.province_secrete ? { province_secrete: ad.province_secrete } : {}),
    ...(ad.ville_secrete ? { ville_secrete: ad.ville_secrete } : {}),
    ...(typeof ad.allProvinces === 'boolean' ? { allProvinces: ad.allProvinces } : {}),
  };

  const auditEntry = buildR32AuditJournalEntry({
    settingKey: 'panneau_pub_action',
    settingLabel: `Publicité Panneau · ${params.actionLabel}`,
    firestorePath: `publicites/${ad.id}`,
    oldValue: `${ad.title} (${params.oldStatus})`,
    newValue: `${ad.title} (${ad.status}${ad.pinnedTop ? ' · Épinglée' : ''})`,
    actor: params.actor,
    source: 'admin_ads_action',
  });

  const writes: Array<Record<string, unknown>> = [
    {
      update: {
        name: makeDocName(fbCfg.projectId, fbCfg.databaseId, 'publicites', ad.id),
        fields: objectToFirestoreFields(basePayload, { stripSecretAdFields: true }),
      },
    },
    {
      update: {
        name: makeDocName(fbCfg.projectId, fbCfg.databaseId, 'panneau_publicitaire', ad.id),
        fields: objectToFirestoreFields(fullWithSecretTargets, { stripSecretAdFields: false }),
      },
    },
    {
      update: {
        name: makeDocName(fbCfg.projectId, fbCfg.databaseId, 'campagnes_publicitaires', ad.id),
        fields: objectToFirestoreFields(fullWithSecretTargets, { stripSecretAdFields: false }),
      },
    },
    buildR32AuditWriteOp(fbCfg.projectId, fbCfg.databaseId, auditEntry),
  ];

  const execRes = await executeAuthorizedFirestoreWrites(writes, {
    firebaseIdToken: params.firebaseIdToken,
  });

  if (!execRes.ok) {
    return {
      ok: false,
      firestoreConfirmed: false,
      code: execRes.code,
      httpStatus: execRes.httpStatus,
      error: execRes.error,
    };
  }

  return {
    ok: true,
    firestoreConfirmed: true,
    code: 'OK',
    httpStatus: 200,
    confirmedAtIso: auditEntry.createdAtIso,
    kinshasaTime: auditEntry.kinshasaTime,
    auditEntry,
  };
}

export async function commitPartnerMutationToFirestore(params: {
  partner: PartnerItem;
  mode: 'upsert' | 'delete';
  oldSummary: string;
  newSummary: string;
  actionLabel: string;
  actor: R32ActorInfo;
  firebaseIdToken?: string;
}): Promise<R32CommitResult> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    return {
      ok: false,
      firestoreConfirmed: false,
      code: 'FIREBASE_CONFIG_MISSING',
      httpStatus: 503,
      error: 'Configuration Firebase manquante sur le serveur — écriture Firestore impossible.',
    };
  }

  const partner = params.partner;
  const auditEntry = buildR32AuditJournalEntry({
    settingKey: 'partenaire_item',
    settingLabel: params.actionLabel,
    firestorePath: `partenaires/${partner.id}`,
    oldValue: params.oldSummary,
    newValue: params.newSummary,
    actor: params.actor,
    source: 'admin_partners_mutation',
  });

  let writes: Array<Record<string, unknown>>;
  if (params.mode === 'delete') {
    writes = [
      { delete: makeDocName(fbCfg.projectId, fbCfg.databaseId, 'partenaires', partner.id) },
      { delete: makeDocName(fbCfg.projectId, fbCfg.databaseId, 'partners', partner.id) },
      buildR32AuditWriteOp(fbCfg.projectId, fbCfg.databaseId, auditEntry),
    ];
  } else {
    const cleanPayload: Record<string, unknown> = {
      id: partner.id,
      name: partner.name,
      subtitle: partner.subtitle || '',
      whatsapp: partner.whatsapp || '',
      whatsappUrl: partner.whatsappUrl || '',
      url: partner.url || '',
      logoDataUrl: partner.logoDataUrl || '',
      logoKey: partner.logoKey || '',
      active: Boolean(partner.active),
      status: partner.status || (partner.active ? 'ACTIF' : 'EN_PAUSE'),
      contractStartDate: partner.contractStartDate || '',
      contractEndDate: partner.contractEndDate || '',
      partnerPlan: partner.partnerPlan || 'MONTH_150K',
      partnerPriceCdf: Number(partner.partnerPriceCdf || 0),
      order: Number(partner.order || 1),
      createdAt: partner.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const fields = objectToFirestoreFields(cleanPayload, { stripSecretAdFields: true });
    writes = [
      { update: { name: makeDocName(fbCfg.projectId, fbCfg.databaseId, 'partenaires', partner.id), fields } },
      { update: { name: makeDocName(fbCfg.projectId, fbCfg.databaseId, 'partners', partner.id), fields } },
      buildR32AuditWriteOp(fbCfg.projectId, fbCfg.databaseId, auditEntry),
    ];
  }

  const execRes = await executeAuthorizedFirestoreWrites(writes, {
    firebaseIdToken: params.firebaseIdToken,
  });

  if (!execRes.ok) {
    return {
      ok: false,
      firestoreConfirmed: false,
      code: execRes.code,
      httpStatus: execRes.httpStatus,
      error: execRes.error,
    };
  }

  return {
    ok: true,
    firestoreConfirmed: true,
    code: 'OK',
    httpStatus: 200,
    confirmedAtIso: auditEntry.createdAtIso,
    kinshasaTime: auditEntry.kinshasaTime,
    auditEntry,
  };
}

export async function listR32AuditJournalFromFirestore(
  limitCount = 100,
  options: { firebaseIdToken?: string } = {}
): Promise<{
  ok: boolean;
  entries: R32AuditJournalEntry[];
  source: 'firestore_sa' | 'firestore_bearer' | 'unavailable';
  error?: string;
}> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    return { ok: false, entries: [], source: 'unavailable', error: 'Configuration Firebase manquante.' };
  }

  let docs: FirestoreRestDocument[] = [];
  let source: 'firestore_sa' | 'firestore_bearer' | 'unavailable' = 'unavailable';

  if (hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    const collected: FirestoreRestDocument[] = [];
    let pageToken: string | null = null;
    let firstOk = false;
    const maxDocs = Math.min(200, Math.max(20, limitCount));
    for (let page = 0; page < 4 && collected.length < maxDocs; page += 1) {
      const listRes = await firestoreListCollectionPageWithServiceAccount({
        projectId: fbCfg.projectId,
        databaseId: fbCfg.databaseId,
        collectionId: R32_JOURNAL_COLLECTION,
        pageSize: Math.min(50, maxDocs - collected.length),
        pageToken,
      });
      if (!listRes.ok) break;
      firstOk = true;
      collected.push(...listRes.documents);
      if (!listRes.nextPageToken) break;
      pageToken = listRes.nextPageToken;
    }
    if (firstOk) {
      docs = collected;
      source = 'firestore_sa';
    }
  }

  if (source === 'unavailable' && options.firebaseIdToken) {
    const url = new URL(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fbCfg.projectId)}/databases/${encodeURIComponent(fbCfg.databaseId)}/documents/${encodeURIComponent(R32_JOURNAL_COLLECTION)}`
    );
    url.searchParams.set('pageSize', String(Math.min(200, Math.max(20, limitCount))));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(url.toString(), {
        method: 'GET',
        headers: { Authorization: `Bearer ${options.firebaseIdToken}` },
        signal: controller.signal,
      });
      if (res.ok) {
        const json = (await res.json().catch(() => null)) as { documents?: FirestoreRestDocument[] } | null;
        docs = Array.isArray(json?.documents) ? json.documents : [];
        source = 'firestore_bearer';
      }
    } catch {
      // ignore
    } finally {
      clearTimeout(timeout);
    }
  }

  if (source === 'unavailable') {
    return {
      ok: false,
      entries: [],
      source: 'unavailable',
      error: 'Lecture Firestore journal_admin_r32 impossible sans Compte de Service ou jeton Admin Google.',
    };
  }

  const entries: R32AuditJournalEntry[] = [];
  for (const d of docs) {
    const plain = firestoreDocToPlainObject(d);
    if (!plain) continue;
    entries.push({
      id: String(plain.id || d.name.split('/').pop() || ''),
      settingKey: String(plain.settingKey || ''),
      settingLabel: String(plain.settingLabel || ''),
      firestorePath: String(plain.firestorePath || ''),
      oldValue: String(plain.oldValue ?? ''),
      newValue: String(plain.newValue ?? ''),
      actorEmail: String(plain.actorEmail || ''),
      actorUid: String(plain.actorUid || ''),
      actorName: String(plain.actorName || ''),
      kinshasaTime: String(plain.kinshasaTime || ''),
      createdAtIso: String(plain.createdAtIso || ''),
      source: plain.source ? String(plain.source) : undefined,
    });
  }

  entries.sort((a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || ''));
  return {
    ok: true,
    entries: entries.slice(0, limitCount),
    source,
  };
}

export async function seedMissingParametresToFirestore(
  db: DatabaseState,
  actor: R32ActorInfo,
  options: { firebaseIdToken?: string } = {}
): Promise<{
  ok: boolean;
  seededKeys: string[];
  skippedExistingKeys: string[];
  firestoreConfirmed: boolean;
  error?: string;
}> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    return {
      ok: false,
      seededKeys: [],
      skippedExistingKeys: [],
      firestoreConfirmed: false,
      error: 'Configuration Firebase manquante sur le serveur.',
    };
  }

  const fallback = buildFallbackR32FromDb(db);
  const candidateDocs: Array<{ key: string; label: string; payload: Record<string, unknown>; summary: string }> = [
    {
      key: 'taux',
      label: 'Taux de change (Initial)',
      payload: { ...fallback.taux, updatedAt: new Date().toISOString(), updatedBy: actor.name } as unknown as Record<string, unknown>,
      summary: `1$=${fallback.taux.usdToCdf} CDF | 1€=${fallback.taux.eurToCdf} CDF`,
    },
    {
      key: 'pricing_rates',
      label: 'Tarifs + Taux (Initial)',
      payload: { ...fallback.pricing_rates, updatedAt: new Date().toISOString(), updatedBy: actor.name } as unknown as Record<string, unknown>,
      summary: `Expert=${fallback.pricing_rates.categoryPricing?.EXPERT?.C ?? 10000} CDF`,
    },
    {
      key: 'global_message',
      label: 'Message Global (Initial)',
      payload: { ...fallback.global_message, updatedAt: new Date().toISOString(), updatedBy: actor.name } as unknown as Record<string, unknown>,
      summary: fallback.global_message.enabled ? `ACTIVÉ: ${fallback.global_message.title}` : 'DÉSACTIVÉ',
    },
    {
      key: 'bande_annonces',
      label: "Bande d'annonces (Initial)",
      payload: { ...fallback.bande_annonces, updatedAt: new Date().toISOString(), updatedBy: actor.name } as unknown as Record<string, unknown>,
      summary: `${fallback.bande_annonces.items.length} message(s)`,
    },
    {
      key: 'slogan_defilant',
      label: 'Slogan défilant (Initial)',
      payload: { ...fallback.slogan_defilant, updatedAt: new Date().toISOString(), updatedBy: actor.name } as unknown as Record<string, unknown>,
      summary: fallback.slogan_defilant.slogan,
    },
    {
      key: 'maintenance_standby',
      label: 'Maintenance / Veille TV (Initial)',
      payload: { ...fallback.maintenance_standby, updatedAt: new Date().toISOString(), updatedBy: actor.name } as unknown as Record<string, unknown>,
      summary: `Maint=${fallback.maintenance_standby.maintenanceEnabled ? 'ON' : 'OFF'} · Veille=${fallback.maintenance_standby.temps_veille_secondes}s`,
    },
    {
      key: 'panneau_etat',
      label: 'État Panneau Publicitaire (Initial)',
      payload: { ...fallback.panneau_etat, updatedAt: new Date().toISOString(), updatedBy: actor.name } as unknown as Record<string, unknown>,
      summary: fallback.panneau_etat.enabled ? 'ACTIVÉ' : 'EN PAUSE',
    },
    {
      key: 'partenaires_config',
      label: 'Bannière Partenaires (Initial)',
      payload: { ...fallback.partenaires_config, updatedAt: new Date().toISOString(), updatedBy: actor.name } as unknown as Record<string, unknown>,
      summary: fallback.partenaires_config.bannerEnabled ? 'ACTIVÉ' : 'MASQUÉ',
    },
    {
      key: 'inscriptions_config',
      label: 'Contrôle Inscriptions (Initial)',
      payload: { ...fallback.inscriptions_config, updatedAt: new Date().toISOString(), updatedBy: actor.name } as unknown as Record<string, unknown>,
      summary: 'Clients/Experts/Vendeurs/Fournisseurs/Entreprises OUVERT',
    },
    {
      key: 'assistant_config',
      label: 'Assistant NAYO (Initial)',
      payload: { ...fallback.assistant_config, updatedAt: new Date().toISOString(), updatedBy: actor.name } as unknown as Record<string, unknown>,
      summary: fallback.assistant_config.enabled ? 'ACTIVÉ' : 'DÉSACTIVÉ',
    },
  ];

  const checks = await Promise.all(
    candidateDocs.map(async (c) => ({
      cand: c,
      existing: await readR32DocFromFirestore(R32_PARAMETRES_COLLECTION, c.key, options),
    }))
  );

  const missing = checks.filter((x) => !x.existing.exists);
  const skippedExistingKeys = checks.filter((x) => x.existing.exists).map((x) => x.cand.key);

  if (missing.length === 0) {
    return {
      ok: true,
      seededKeys: [],
      skippedExistingKeys,
      firestoreConfirmed: true,
    };
  }

  const writes: Array<Record<string, unknown>> = [];
  for (const m of missing) {
    writes.push({
      update: {
        name: makeDocName(fbCfg.projectId, fbCfg.databaseId, R32_PARAMETRES_COLLECTION, m.cand.key),
        fields: objectToFirestoreFields(m.cand.payload, { stripSecretAdFields: true }),
      },
      // Sécurité R32 absolue : ne JAMAIS écraser un document Firestore déjà existant !
      currentDocument: { exists: false },
    });
    const entry = buildR32AuditJournalEntry({
      settingKey: m.cand.key,
      settingLabel: m.cand.label,
      firestorePath: `${R32_PARAMETRES_COLLECTION}/${m.cand.key}`,
      oldValue: '(absent dans Firestore)',
      newValue: m.cand.summary,
      actor,
      source: 'r32_seed_if_missing',
    });
    writes.push(buildR32AuditWriteOp(fbCfg.projectId, fbCfg.databaseId, entry));
  }

  const execRes = await executeAuthorizedFirestoreWrites(writes, options);
  if (!execRes.ok) {
    return {
      ok: false,
      seededKeys: [],
      skippedExistingKeys,
      firestoreConfirmed: false,
      error: execRes.error,
    };
  }

  return {
    ok: true,
    seededKeys: missing.map((m) => m.cand.key),
    skippedExistingKeys,
    firestoreConfirmed: true,
  };
}

export { extractFirebaseIdTokenFromRequest };
