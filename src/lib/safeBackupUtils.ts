/**
 * Utilitaires partagés pour la sauvegarde sans perte (Règle 11).
 * - Exporte les données sans aucun mot de passe, hash, clé API ni secret.
 * - Toute migration de champ conserve l'ancien champ en copiant sa valeur dans le nouveau.
 * - La restauration fusionne prudemment sans jamais supprimer ni écraser les données plus récentes.
 */

export interface SafeBackupCategoryCounts {
  inscriptions: number;
  paiements: number;
  historiques: number;
  tarifs: number;
  publications: number;
}

export interface SafeBackupBreakdown {
  users: number;
  providers: number;
  payments: number;
  employeePayments: number;
  adminLogs: number;
  traceabilityJournal: number;
  conversations: number;
  callLogs: number;
  reviews: number;
  tarifEntries: number;
  exchangeRateEntries: number;
  espacePosts: number;
  billboardAds: number;
  marketingPosters: number;
  jobs: number;
  materials: number;
}

export interface SafeBackupSummary {
  counts: SafeBackupCategoryCounts;
  breakdown: SafeBackupBreakdown;
  updatedAt: string;
}

export interface SafeBackupPreview {
  fileName: string;
  version: string;
  exportedAt: string | null;
  counts: SafeBackupCategoryCounts;
  breakdown: SafeBackupBreakdown;
  rawPayload: Record<string, unknown>;
}

export interface SafeRestoreVerificationResult {
  ok: boolean;
  verified: boolean;
  before: SafeBackupCategoryCounts;
  after: SafeBackupCategoryCounts;
  beforeBreakdown: SafeBackupBreakdown;
  afterBreakdown: SafeBackupBreakdown;
  missingOldUsersCount: number;
  missingOldPaymentsCount: number;
  addedRecords: number;
  keptNewerRecords: number;
  migratedFieldsCount: number;
  snapshotCreated: boolean;
  verifiedAt: string;
}

const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const SENSITIVE_KEY_EXACT = new Set([
  'admincredentialhash',
  'adminpinhash',
  'adminipsecurity',
  'boss2farecoveryanswerhash',
  'revokedadminjtis',
  'postaccesscodes',
  'passwordhash',
  'password',
  'motdepasse',
  'secretcodehash',
  'secretcodeenc',
  'codesecret',
  'adminvisiblecode',
  'resendapikey',
  'resendapikeyenc',
  'smtppass',
  'smtppassword',
  'apikey',
  'api_key',
  'privatekey',
  'private_key',
  'sessiontoken',
  'refreshtoken',
  'accesstoken',
  'unlocktoken',
  'idtoken',
  'jwt',
  'otp',
  'otpcode',
  'pinhash',
  'patrondelegatedauth',
  'bossknowndevices',
]);

export function isSensitiveBackupKey(key: string): boolean {
  const lower = String(key || '').toLowerCase();
  if (SENSITIVE_KEY_EXACT.has(lower)) return true;
  if (
    lower.endsWith('passwordhash') ||
    lower.endsWith('secretcodehash') ||
    lower.endsWith('secretcodeenc') ||
    lower.endsWith('apikeyenc') ||
    lower.endsWith('privatekey')
  ) {
    return true;
  }
  return false;
}

export function stripSecretsDeep<T>(input: T, depth = 0): T {
  if (depth > 18 || input === null || input === undefined) return input;
  if (typeof input !== 'object') return input;
  if (Array.isArray(input)) {
    return input.map((item) => stripSecretsDeep(item, depth + 1)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (UNSAFE_OBJECT_KEYS.has(key)) continue;
    if (isSensitiveBackupKey(key)) continue;
    out[key] = stripSecretsDeep(val, depth + 1);
  }
  return out as T;
}

/**
 * Règle de migration sans perte :
 * Aucun ancien champ n'est supprimé ; sa valeur est copiée dans le nouveau champ s'il est absent/vide.
 */
const LEGACY_FIELD_MAPPINGS: ReadonlyArray<readonly [string, string]> = [
  ['fullName', 'name'],
  ['phoneNumber', 'phone'],
  ['mobile', 'phone'],
  ['price', 'amountCdf'],
  ['prix', 'amountCdf'],
  ['created', 'createdAt'],
  ['updated', 'updatedAt'],
  ['dateCreation', 'createdAt'],
  ['description_fr', 'description'],
  ['ville', 'city'],
];

function isEmptyValue(val: unknown): boolean {
  return val === undefined || val === null || val === '';
}

export function migrateLegacyFieldsLossless<T extends Record<string, unknown>>(record: T): {
  migrated: T;
  migratedCount: number;
} {
  const migrated: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (UNSAFE_OBJECT_KEYS.has(key)) continue;
    migrated[key] = value;
  }
  let migratedCount = 0;
  for (const [legacyKey, canonicalKey] of LEGACY_FIELD_MAPPINGS) {
    if (
      Object.prototype.hasOwnProperty.call(migrated, legacyKey) &&
      !isEmptyValue(migrated[legacyKey]) &&
      isEmptyValue(migrated[canonicalKey])
    ) {
      migrated[canonicalKey] = migrated[legacyKey];
      migratedCount += 1;
    }
  }
  return { migrated: migrated as T, migratedCount };
}

function asArray(val: unknown): unknown[] {
  return Array.isArray(val) ? val : [];
}

function countTarifEntries(subscriptionConfig: unknown): number {
  if (!subscriptionConfig || typeof subscriptionConfig !== 'object') return 0;
  const cfg = subscriptionConfig as Record<string, unknown>;
  const matrix = cfg.categoryPricing;
  if (matrix && typeof matrix === 'object') {
    let count = 0;
    for (const roleVal of Object.values(matrix as Record<string, unknown>)) {
      if (roleVal && typeof roleVal === 'object') {
        count += Object.keys(roleVal as Record<string, unknown>).length;
      }
    }
    if (count > 0) return count;
  }
  let fallback = 0;
  for (const key of ['priceExpertCdf', 'priceVendeurCdf', 'priceFournisseurCdf', 'priceEntrepriseCdf', 'monthlyPriceCdf']) {
    if (typeof cfg[key] === 'number' && Number.isFinite(cfg[key] as number)) {
      fallback += 1;
    }
  }
  return fallback;
}

function countExchangeRateEntries(exchangeRates: unknown): number {
  if (!exchangeRates || typeof exchangeRates !== 'object') return 0;
  let count = 0;
  for (const val of Object.values(exchangeRates as Record<string, unknown>)) {
    if (typeof val === 'number' && Number.isFinite(val)) count += 1;
  }
  return count;
}

export function computeSafeBackupSummary(raw: Record<string, unknown> | null | undefined): SafeBackupSummary {
  const src = raw && typeof raw === 'object' ? raw : {};
  const users = asArray(src.users).length;
  const providers = asArray(src.providers).length;
  const payments = asArray(src.payments).length;
  const employeePayments = asArray(src.employeePayments).length;
  const adminLogs = asArray(src.adminLogs).length;
  const traceabilityJournal = asArray(src.traceabilityJournal).length;
  const conversations = asArray(src.conversations).length;
  const callLogs = asArray(src.callLogs).length;
  const reviews = asArray(src.reviews).length;
  const tarifEntries = countTarifEntries(src.subscriptionConfig);
  const exchangeRateEntries = countExchangeRateEntries(src.exchangeRates);
  const espacePosts = asArray(src.espacePosts).length;
  const billboardAds = asArray(src.billboardAds).length;
  const marketingPosters = asArray(src.marketingPosters).length;
  const jobs = asArray(src.jobs).length;
  const materials = asArray(src.materials).length;

  const breakdown: SafeBackupBreakdown = {
    users,
    providers,
    payments,
    employeePayments,
    adminLogs,
    traceabilityJournal,
    conversations,
    callLogs,
    reviews,
    tarifEntries,
    exchangeRateEntries,
    espacePosts,
    billboardAds,
    marketingPosters,
    jobs,
    materials,
  };

  return {
    counts: {
      inscriptions: users,
      paiements: payments + employeePayments,
      historiques: adminLogs + traceabilityJournal + conversations + callLogs + reviews,
      tarifs: tarifEntries + exchangeRateEntries,
      publications: espacePosts + billboardAds + marketingPosters + jobs + materials,
    },
    breakdown,
    updatedAt: new Date().toISOString(),
  };
}

export function extractRecordTimestampMs(record: unknown): number {
  if (!record || typeof record !== 'object') return 0;
  const rec = record as Record<string, unknown>;
  const candidates = [
    rec.updatedAt,
    rec.lastModifiedAt,
    rec.modifiedAt,
    rec.validatedAt,
    rec.paidAt,
    rec.lastActiveAt,
    rec.publishedAt,
    rec.createdAt,
    rec.timestamp,
    rec.at,
    rec.date,
  ];
  let best = 0;
  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      if (val > best) best = val;
    } else if (typeof val === 'string' && val.trim()) {
      const parsed = Date.parse(val);
      if (Number.isFinite(parsed) && parsed > best) best = parsed;
    }
  }
  return best;
}

export function mergeArrayLosslessById(
  existingRaw: unknown,
  incomingRaw: unknown
): {
  merged: unknown[];
  addedCount: number;
  keptNewerCount: number;
  updatedCount: number;
  migratedFieldsCount: number;
} {
  const existingArr = asArray(existingRaw);
  const incomingArr = asArray(incomingRaw);
  const result = existingArr.map((item) =>
    item && typeof item === 'object' ? { ...(item as Record<string, unknown>) } : item
  );

  const indexById = new Map<string, number>();
  for (let i = 0; i < result.length; i += 1) {
    const item = result[i];
    if (item && typeof item === 'object') {
      const id = (item as Record<string, unknown>).id;
      if (typeof id === 'string' && id.trim()) {
        indexById.set(id, i);
      }
    }
  }

  let addedCount = 0;
  let keptNewerCount = 0;
  let updatedCount = 0;
  let migratedFieldsCount = 0;

  for (const rawInc of incomingArr) {
    if (!rawInc || typeof rawInc !== 'object') continue;
    const sanitizedIncoming = stripSecretsDeep(rawInc as Record<string, unknown>);
    const { migrated: inc, migratedCount } = migrateLegacyFieldsLossless(sanitizedIncoming);
    migratedFieldsCount += migratedCount;

    const id = typeof inc.id === 'string' ? inc.id.trim() : '';
    if (!id) {
      continue;
    }

    const existingIdx = indexById.get(id);
    if (existingIdx === undefined) {
      result.push(inc);
      indexById.set(id, result.length - 1);
      addedCount += 1;
      continue;
    }

    const existingObj = result[existingIdx] as Record<string, unknown>;
    const existingTs = extractRecordTimestampMs(existingObj);
    const incomingTs = extractRecordTimestampMs(inc);

    // Ne JAMAIS écraser une donnée existante plus récente ou de même date
    if (incomingTs <= existingTs) {
      // On complète uniquement les champs absents/vides sans rien écraser
      for (const [k, v] of Object.entries(inc)) {
        if (UNSAFE_OBJECT_KEYS.has(k) || isSensitiveBackupKey(k)) continue;
        if (isEmptyValue(existingObj[k]) && !isEmptyValue(v)) {
          existingObj[k] = v;
        }
      }
      keptNewerCount += 1;
    } else {
      // La sauvegarde contient une version strictement plus récente : fusion prudente
      // qui conserve tous les secrets existants et ne vide aucun champ déjà rempli.
      const mergedObj: Record<string, unknown> = { ...existingObj };
      for (const [k, v] of Object.entries(inc)) {
        if (UNSAFE_OBJECT_KEYS.has(k) || isSensitiveBackupKey(k)) continue;
        if (!isEmptyValue(v)) {
          mergedObj[k] = v;
        }
      }
      result[existingIdx] = mergedObj;
      updatedCount += 1;
    }
  }

  return { merged: result, addedCount, keptNewerCount, updatedCount, migratedFieldsCount };
}

export function mergeConfigObjectLossless<T extends Record<string, unknown>>(
  existingObj: T | undefined | null,
  incomingObj: unknown
): T {
  const base: Record<string, unknown> =
    existingObj && typeof existingObj === 'object' ? { ...existingObj } : {};
  if (!incomingObj || typeof incomingObj !== 'object' || Array.isArray(incomingObj)) {
    return base as T;
  }
  const incClean = stripSecretsDeep(incomingObj as Record<string, unknown>);
  for (const [key, val] of Object.entries(incClean)) {
    if (UNSAFE_OBJECT_KEYS.has(key) || isSensitiveBackupKey(key)) continue;
    if (isEmptyValue(base[key]) && !isEmptyValue(val)) {
      base[key] = val;
    }
  }
  return base as T;
}

export function parseSafeBackupPreview(
  fileName: string,
  parsed: unknown
): { ok: true; preview: SafeBackupPreview } | { ok: false; error: string } {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Le fichier JSON ne contient pas un objet de sauvegarde valide.' };
  }
  const obj = parsed as Record<string, unknown>;
  const dataObj =
    obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
      ? (obj.data as Record<string, unknown>)
      : obj;

  const hasKnownCollection =
    Array.isArray(dataObj.users) ||
    Array.isArray(dataObj.providers) ||
    Array.isArray(dataObj.payments) ||
    Array.isArray(dataObj.espacePosts) ||
    Array.isArray(dataObj.billboardAds) ||
    (dataObj.subscriptionConfig && typeof dataObj.subscriptionConfig === 'object');

  if (!hasKnownCollection) {
    return {
      ok: false,
      error: 'Format de sauvegarde NAYOpro non reconnu (aucune collection valide détectée).',
    };
  }

  const summary = computeSafeBackupSummary(dataObj);
  return {
    ok: true,
    preview: {
      fileName: fileName || 'sauvegarde.json',
      version: typeof obj.version === 'string' && obj.version.trim() ? obj.version.trim() : 'NAYOpro-backup',
      exportedAt: typeof obj.exportedAt === 'string' && obj.exportedAt.trim() ? obj.exportedAt.trim() : null,
      counts: summary.counts,
      breakdown: summary.breakdown,
      rawPayload: stripSecretsDeep(obj),
    },
  };
}
