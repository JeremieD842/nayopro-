import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import type { NextFunction, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { BOSS_EMAIL, BOSS_UID, isBossEmail, isSamePhoneNumber } from '../shared/boss.ts';
import {
  isForbiddenDefaultDatabaseId,
  isForbiddenFirebaseProjectId,
} from '../shared/databaseProtectionRule23.ts';
import {
  ADMIN_SUPPORT_PHONE,
  CLIENT_PREVIEW_USER_ID,
  DATA_DIR,
  addAdminLog,
  canonicalMatriculeCompareKey,
  decryptSecretCode,
  encryptSecretCode,
  ensureAdminAccount,
  getDb,
  getEffectiveFounderEmail,
  getEffectiveFounderPhone,
  getPrimaryVaultKey,
  normalizeCountryRestrictions,
  recordTraceability,
  registerHistoryChangeBackupHook,
  isInPreviewStore,
  runInPreviewStore,
  saveDatabase,
  timingSafeEqualSecret,
  verifyPassword,
  type AdminIpSecurityRecord,
  type DatabaseState,
  type StoredPostAccessCode,
  type StoredUser,
} from './store.ts';
import { ADMIN_SECRET_PATH_SHA256 } from '../src/lib/security.ts';
import { stripSecretsDeep } from '../src/lib/safeBackupUtils.ts';
import { BUNDLED_CODE_VERSION_MANIFEST } from '../shared/codeVersionManifest.ts';
import {
  computeRule15BackupCounts,
  countsMatchExactly,
  describeBackupTrigger,
  findSensitiveKeysDeep,
  type BackupCategoryCounts,
  type BackupCodeVersionMeta,
  type PlatformBackupRecord,
} from '../src/lib/backupModel.ts';
import type {
  AdminNotificationChannelStatus,
  AdminNotificationChannelsConfig,
  AdminNotificationItem,
  AdminNotificationTargetMenu,
  AdminNotificationType,
  BillboardAd,
  BlockedAttemptRecord,
  CountryRestrictionStatus,
  DocumentAuthenticityResult,
  EspacePost,
  ExpertProfile,
  FraudReasonCode,
  IdentityDocumentType,
  PatronSecurityAlert,
  ReportItem,
  StaffHierarchyLevel,
  StaffPostRecord,
  StaffRoleCode,
  UserRole,
} from '../src/types.ts';
import { normalizeKinshasaPhone } from '../src/lib/geo.ts';
import { classifyPhoneForAudit, normalizeLoginIdentifierPhone } from '../shared/phoneValidation.ts';
import {
  firestoreCommitWithServiceAccount,
  firestoreGetDocumentWithServiceAccount,
  firestoreListCollectionPageWithServiceAccount,
  hasFirebaseServiceAccountConfigured,
  type FirestoreCommitResult,
  type FirestoreRestDocument,
} from './firebaseServiceAccount.ts';

export function normalizeSearchStr(val: string): string {
  return val
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function inferDepartmentId(
  profession: string,
  departments: Array<{ id: string; name: string; services: string[] }>
): string {
  const q = normalizeSearchStr(profession);
  if (!q) return 'dept-01';
  for (const dep of departments) {
    if (dep.services.some((s) => q.includes(normalizeSearchStr(s)) || normalizeSearchStr(s).includes(q))) {
      return dep.id;
    }
    if (q.includes(normalizeSearchStr(dep.name.replace(/^\d+\.\s*/, '')))) {
      return dep.id;
    }
  }
  const keywordMap: Array<[string, string]> = [
    ['plomb', 'dept-09'],
    ['forage', 'dept-09'],
    ['surpresseur', 'dept-09'],
    ['citerne', 'dept-09'],
    ['mecanic', 'dept-07'],
    ['garage', 'dept-07'],
    ['auto', 'dept-07'],
    ['moto', 'dept-07'],
    ['peint', 'dept-01'],
    ['macon', 'dept-01'],
    ['menuis', 'dept-01'],
    ['carrel', 'dept-01'],
    ['materiaux', 'dept-02'],
    ['sable', 'dept-02'],
    ['ciment', 'dept-02'],
    ['quincaill', 'dept-02'],
    ['location', 'dept-03'],
    ['groupe', 'dept-03'],
    ['engin', 'dept-03'],
    ['excavat', 'dept-03'],
    ['immo', 'dept-04'],
    ['geometre', 'dept-04'],
    ['courtier', 'dept-04'],
    ['architect', 'dept-05'],
    ['frigor', 'dept-06'],
    ['clim', 'dept-06'],
    ['froid', 'dept-06'],
    ['serrur', 'dept-06'],
    ['camera', 'dept-06'],
    ['alarme', 'dept-06'],
    ['soudeur', 'dept-17'],
    ['usine', 'dept-17'],
    ['mine', 'dept-17'],
    ['industr', 'dept-17'],
    ['solaire', 'dept-08'],
    ['panneau', 'dept-08'],
    ['electr', 'dept-08'],
    ['nettoy', 'dept-10'],
    ['jardin', 'dept-10'],
    ['gardien', 'dept-10'],
    ['sentinelle', 'dept-10'],
    ['secur', 'dept-10'],
    ['nounou', 'dept-11'],
    ['baby', 'dept-11'],
    ['repetiteur', 'dept-11'],
    ['meuble', 'dept-11'],
    ['coiff', 'dept-12'],
    ['esthet', 'dept-12'],
    ['coutur', 'dept-12'],
    ['tailleur', 'dept-12'],
    ['infirmier', 'dept-12'],
    ['kine', 'dept-12'],
    ['garde malade', 'dept-12'],
    ['developp', 'dept-13'],
    ['informat', 'dept-13'],
    ['reseau', 'dept-13'],
    ['marketing', 'dept-14'],
    ['photo', 'dept-14'],
    ['design', 'dept-14'],
    ['coursier', 'dept-15'],
    ['chauffeur', 'dept-15'],
    ['livreur', 'dept-15'],
    ['demenag', 'dept-15'],
    ['taxi', 'dept-15'],
    ['agri', 'dept-16'],
    ['elev', 'dept-16'],
    ['veterin', 'dept-16'],
    ['grossiste', 'dept-18'],
    ['commerce', 'dept-18'],
    ['comptab', 'dept-19'],
    ['avocat', 'dept-19'],
    ['juriste', 'dept-19'],
    ['foncier', 'dept-19'],
    ['fiscal', 'dept-19'],
    ['traiteur', 'dept-20'],
    ['cuisin', 'dept-20'],
    ['dj', 'dept-20'],
    ['decor', 'dept-20'],
  ];
  for (const [kw, depId] of keywordMap) {
    if (q.includes(kw)) return depId;
  }
  return 'dept-01';
}

dotenv.config();

export const PORT = Number(process.env.PORT) || 3000;
export const TOKEN_TTL_MS = 1000 * 60 * 60 * 24; // 24 heures
export const MEMBER_MAX_SESSION_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours maximum absolu par session membre

export const ADMIN_IDLE_TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24 heures de session Admin persistante
export const EMPLOYEE_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes d'inactivité employé
export const CLIENT_PREVIEW_TTL_MS = 24 * 60 * 60 * 1000; // 24 heures d'aperçu Client isolé
export const IS_SERVERLESS_RUNTIME = Boolean(
  process.env.VERCEL || process.env.NOW_REGION || process.env.AWS_LAMBDA_FUNCTION_NAME
);
export const adminSessionActivity = new Map<string, number>();
export const employeeSessionActivity = new Map<string, number>();

let cachedDerivedSessionSecret: string | null = null;
export function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) return envSecret;
  if (cachedDerivedSessionSecret) return cachedDerivedSessionSecret;
  try {
    const vaultSeed = getPrimaryVaultKey().toString('hex');
    cachedDerivedSessionSecret = crypto
      .createHmac('sha256', vaultSeed)
      .update('nayopro-session-hmac-v2')
      .digest('hex');
    return cachedDerivedSessionSecret;
  } catch {
    console.warn('[SECURITY] SESSION_SECRET non défini et clé du coffre inaccessible : génération d’un secret de session aléatoire en mémoire (sessions invalidées au redémarrage).');
    cachedDerivedSessionSecret = crypto.randomBytes(32).toString('hex');
    return cachedDerivedSessionSecret;
  }
}

export function sleepMs(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function normalizeFounderPhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const rawDigits = trimmed.replace(/[^\d]/g, '');
  if (rawDigits.startsWith('00') && !rawDigits.startsWith('00243')) {
    return rawDigits.slice(2);
  }
  return normalizeKinshasaPhone(trimmed);
}

export function isStrongAdminPassword(password: string): boolean {
  return (
    password.length >= 12 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

export function isSecretAdminRequestPath(reqPath: string): boolean {
  const raw = String(reqPath || '').trim();
  if (!raw) return false;
  const trimmed = raw.replace(/\/+$/, '').toLowerCase();
  if (!trimmed || trimmed === '/') return false;
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const envSecretRaw = process.env.ADMIN_SECRET_PATH?.trim().replace(/\/+$/, '').toLowerCase();
  if (envSecretRaw && envSecretRaw.length >= 16) {
    const envSecret = envSecretRaw.startsWith('/') ? envSecretRaw : `/${envSecretRaw}`;
    return timingSafeEqualSecret(normalized, envSecret);
  }
  const digest = crypto.createHash('sha256').update(normalized).digest('hex');
  return timingSafeEqualSecret(digest, ADMIN_SECRET_PATH_SHA256);
}

export interface ClientPreviewSandboxRecord {
  jti: string;
  adminUserId: string;
  adminSessionVersion: number;
  state: DatabaseState;
  createdAt: number;
  expiresAt: number;
}
export const clientPreviewSandboxes = new Map<string, ClientPreviewSandboxRecord>();

export interface TokenPayload {
  sub: string;
  role: UserRole;
  exp: number;
  iat?: number;
  originIat?: number;
  jti?: string;
  v?: number;
  isClientPreview?: boolean;
}

export interface AuthenticatedRequest extends Request {
  authUser?: {
    id: string;
    role: UserRole;
    email?: string;
    isBoss?: boolean;
    jti?: string;
    isClientPreview?: boolean;
  };
}

export function getUserSessionVersion(user?: StoredUser | null): number {
  const raw = user?.sessionVersion;
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 1;
}

export function invalidateUserSessions(user: StoredUser, previousJti?: string): void {
  user.sessionVersion = getUserSessionVersion(user) + 1;
  if (previousJti) {
    adminSessionActivity.delete(previousJti);
  }
  if (user.role === 'ADMIN') {
    for (const [sandboxKey, entry] of clientPreviewSandboxes.entries()) {
      if (entry.adminUserId === user.id) {
        clientPreviewSandboxes.delete(sandboxKey);
      }
    }
  }
}

export function pruneExpiredPreviewSandboxes(now = Date.now()): void {
  for (const [key, entry] of clientPreviewSandboxes.entries()) {
    if (now > entry.expiresAt) {
      clientPreviewSandboxes.delete(key);
    }
  }
}

export function resolvePreviewSandbox(payload: TokenPayload): DatabaseState | null {
  if (!payload.isClientPreview || payload.role !== 'CLIENT' || payload.sub !== CLIENT_PREVIEW_USER_ID || !payload.jti) {
    return null;
  }
  const entry = clientPreviewSandboxes.get(payload.jti);
  if (!entry || Date.now() > entry.expiresAt) {
    clientPreviewSandboxes.delete(payload.jti);
    return null;
  }
  const realDb = getDb();
  const adminUser = realDb.users.find((u) => u.id === entry.adminUserId && u.role === 'ADMIN' && !u.suspended);
  if (
    !adminUser ||
    getUserSessionVersion(adminUser) !== entry.adminSessionVersion ||
    (payload.v ?? 1) !== entry.adminSessionVersion
  ) {
    clientPreviewSandboxes.delete(payload.jti);
    return null;
  }
  return entry.state;
}

export function signSessionToken(
  userId: string,
  role: UserRole,
  sessionVersion = 1,
  options?: { isClientPreview?: boolean; ttlMs?: number; jti?: string; originIat?: number }
): string {
  const now = Date.now();
  const jti = options?.jti || crypto.randomBytes(12).toString('hex');
  const isClientPreview = Boolean(options?.isClientPreview);
  if (role === 'ADMIN' && !isClientPreview) {
    adminSessionActivity.set(jti, now);
  }
  const defaultTtl = role === 'ADMIN' && !isClientPreview ? ADMIN_IDLE_TIMEOUT_MS : TOKEN_TTL_MS;
  const payload: TokenPayload = {
    sub: userId,
    role,
    iat: now,
    originIat: typeof options?.originIat === 'number' && Number.isFinite(options.originIat) ? options.originIat : now,
    exp: now + (options?.ttlMs ?? defaultTtl),
    jti,
    v: sessionVersion,
    ...(isClientPreview ? { isClientPreview: true } : {}),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (parsed.sub && parsed.role && typeof parsed.exp === 'number' && Date.now() <= parsed.exp) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export interface EmployeeTokenPayload {
  kind: 'EMPLOYEE';
  dossierId: string;
  postId: string;
  accessCodeId: string;
  accessCode: string;
  roleCode: StaffRoleCode;
  hierarchyLevel: StaffHierarchyLevel;
  cityOrCountry: string;
  jti: string;
  iat: number;
  exp: number;
}

export interface EmployeeAuthenticatedRequest extends Request {
  employeeAuth?: {
    dossierId: string;
    postId: string;
    accessCodeId: string;
    accessCode: string;
    employeeName: string;
    roleCode: StaffRoleCode;
    hierarchyLevel: StaffHierarchyLevel;
    cityOrCountry: string;
    jti: string;
  };
}

export function signEmployeeToken(params: {
  dossierId: string;
  postId: string;
  accessCodeId: string;
  accessCode: string;
  roleCode: StaffRoleCode;
  hierarchyLevel: StaffHierarchyLevel;
  cityOrCountry: string;
}): { token: string; jti: string } {
  const now = Date.now();
  const jti = crypto.randomBytes(12).toString('hex');
  employeeSessionActivity.set(jti, now);
  const payload: EmployeeTokenPayload = {
    kind: 'EMPLOYEE',
    dossierId: params.dossierId,
    postId: params.postId,
    accessCodeId: params.accessCodeId,
    accessCode: params.accessCode,
    roleCode: params.roleCode,
    hierarchyLevel: params.hierarchyLevel,
    cityOrCountry: params.cityOrCountry,
    jti,
    iat: now,
    exp: now + EMPLOYEE_IDLE_TIMEOUT_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return { token: `${encoded}.${sig}`, jti };
}

export function verifyEmployeeToken(token: string): EmployeeTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as EmployeeTokenPayload;
    if (parsed.kind !== 'EMPLOYEE' || !parsed.dossierId || !parsed.accessCodeId || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function recordPatronSecurityAlert(params: {
  actorName: string;
  actorRoleCode: string;
  accessCode?: string;
  attemptedAction: string;
  severity?: 'CRITIQUE' | 'HAUTE';
}): void {
  const db = getDb();
  const alert: PatronSecurityAlert = {
    id: `sec-al-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    actorName: sanitizeText(params.actorName, 100) || 'Employé inconnu',
    actorRoleCode: sanitizeText(params.actorRoleCode, 50) || 'EMPLOYE',
    accessCode: params.accessCode ? sanitizeText(params.accessCode, 40) : undefined,
    attemptedAction: sanitizeText(params.attemptedAction, 260),
    severity: params.severity || 'CRITIQUE',
    createdAt: new Date().toISOString(),
    acknowledged: false,
  };
  db.patronSecurityAlerts.unshift(alert);
  if (db.patronSecurityAlerts.length > 300) db.patronSecurityAlerts = db.patronSecurityAlerts.slice(0, 300);
  db.adminLogs.unshift({
    id: `log-sec-${Date.now()}`,
    action: 'ALERTE SÉCURITÉ BOSS',
    targetLabel: `${alert.actorName} (${alert.actorRoleCode}) : ${alert.attemptedAction}`,
    adminName: 'Bouclier NAYOPRO',
    createdAt: alert.createdAt,
  });
  saveDatabase();
}

export function sanitizeAccessCodePublic(rec: StoredPostAccessCode): Omit<StoredPostAccessCode, 'passwordHash'> {
  const { passwordHash: _omit, ...rest } = rec;
  return rest;
}

export function extractEmployeeTokenFromReq(req: Request): EmployeeTokenPayload | null {
  const empHeader = typeof req.headers['x-employee-token'] === 'string' ? req.headers['x-employee-token'].trim() : '';
  if (empHeader) {
    return verifyEmployeeToken(empHeader);
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return verifyEmployeeToken(authHeader.slice(7).trim());
  }
  return null;
}

export function requireEmployeeAuth(req: EmployeeAuthenticatedRequest, res: Response, next: NextFunction): void {
  const payload = extractEmployeeTokenFromReq(req);
  if (!payload) {
    res.status(401).json({ error: 'Session employé invalide ou expirée (30 min d’inactivité).' });
    return;
  }
  const now = Date.now();
  const lastActivity = employeeSessionActivity.get(payload.jti) ?? payload.iat;
  if (!lastActivity || now - lastActivity > EMPLOYEE_IDLE_TIMEOUT_MS) {
    employeeSessionActivity.delete(payload.jti);
    res.status(401).json({ error: 'Déconnexion automatique après 30 minutes d’inactivité.' });
    return;
  }
  const db = getDb();
  const codeRec = db.postAccessCodes.find((c) => c.id === payload.accessCodeId);
  const dossier = db.employeeDossiers.find((d) => d.id === payload.dossierId);
  const post = db.staffPosts.find((p) => p.id === payload.postId);
  if (!codeRec || codeRec.status !== 'ACTIF' || !dossier || dossier.status !== 'ACTIF' || !post || post.status === 'DESACTIVE') {
    employeeSessionActivity.delete(payload.jti);
    res.status(403).json({
      error: 'Code d’accès révoqué ou poste désactivé par le Patron.',
      code: 'EMPLOYEE_ACCESS_REVOKED',
    });
    return;
  }
  employeeSessionActivity.set(payload.jti, now);
  req.employeeAuth = {
    dossierId: dossier.id,
    postId: post.id,
    accessCodeId: codeRec.id,
    accessCode: codeRec.accessCode,
    employeeName: dossier.fullName,
    roleCode: post.roleCode,
    hierarchyLevel: post.hierarchyLevel,
    cityOrCountry: post.cityOrCountry,
    jti: payload.jti,
  };
  next();
}

export const VALID_ID_DOC_TYPES: IdentityDocumentType[] = [
  'CARTE_ELECTEUR',
  'CARTE_IDENTITE',
  'PASSEPORT',
  'PERMIS_TRAVAIL',
  'PERMIS_CONDUIRE',
];

export function buildCityCodeFromPost(title: string, cityOrCountry: string, roleCode: StaffRoleCode): string {
  const cleanCity = cityOrCountry
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase();
  if (roleCode === 'SECRETAIRE_GENERALE') return 'SEC';
  if (roleCode === 'DIRECTEUR_ADJOINT') return 'DGA';
  if (roleCode === 'COMPTABLE_FINANCIER') return 'CMP';
  if (roleCode === 'DIRECTEUR_NATIONAL_RDC') return 'NAT';
  if (roleCode === 'DIRECTEUR_INTERNATIONAL') return 'INT';
  if (roleCode === 'DIRECTEUR_PROVINCIAL') return cleanCity.slice(0, 3) || 'PRV';
  if (roleCode === 'MARKETING') return 'MKT';
  if (roleCode === 'RECEPTIONNISTE') return 'RCP';
  if (roleCode === 'AGENT_TERRAIN') return 'AGT';
  if (cleanCity.length >= 3) return cleanCity.slice(0, 3);
  const cleanTitle = title.replace(/[^A-Za-z]/g, '').toUpperCase();
  return cleanTitle.slice(0, 3) || 'EMP';
}

export function generateNextPostAccessCode(db: DatabaseState, post: StaffPostRecord): { accessCode: string; sequenceNumber: number } {
  const cityPrefix = buildCityCodeFromPost(post.title, post.cityOrCountry, post.roleCode);
  const existingForPost = db.postAccessCodes.filter((c) => c.postId === post.id);
  const maxSeq = existingForPost.reduce((acc, item) => Math.max(acc, item.sequenceNumber || 0), 0);
  const nextSeq = maxSeq + 1;
  const seqLabel = String(nextSeq).padStart(3, '0');
  return {
    accessCode: `NAYO-${cityPrefix}-${seqLabel}`,
    sequenceNumber: nextSeq,
  };
}

export function getNextTargetRoleForReport(roleCode: StaffRoleCode): StaffRoleCode {
  switch (roleCode) {
    case 'AGENT_TERRAIN':
      return 'DELEGUE_COMMERCIAL';
    case 'DELEGUE_COMMERCIAL':
      return 'DIRECTEUR_PROVINCIAL';
    case 'DIRECTEUR_PROVINCIAL':
      return 'DIRECTEUR_NATIONAL_RDC';
    case 'DIRECTEUR_NATIONAL_RDC':
    case 'DIRECTEUR_INTERNATIONAL':
      return 'DIRECTEUR_ADJOINT';
    case 'DIRECTEUR_ADJOINT':
    case 'COMPTABLE_FINANCIER':
    case 'MARKETING':
    case 'RECEPTIONNISTE':
      return 'SECRETAIRE_GENERALE';
    case 'SECRETAIRE_GENERALE':
      return 'PATRON_FONDATEUR';
    default:
      return 'SECRETAIRE_GENERALE';
  }
}

export async function analyzeDocumentServerAuthenticity(
  dataUrl: string,
  docKind: 'IDENTITY' | 'DIPLOMA',
  clientSignals: string[] = []
): Promise<DocumentAuthenticityResult> {
  const nowIso = new Date().toISOString();
  const base64Match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+|application\/pdf);base64,([A-Za-z0-9+/=]+)$/i);
  if (!base64Match) {
    return {
      verdict: 'DOCUMENT_NON_AUTHENTIQUE',
      confidence: 0.92,
      message: 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL',
      signals: ['FORMAT_INVALIDE', ...clientSignals],
      checkedBy: 'CLIENT_HEURISTICS',
      checkedAt: nowIso,
    };
  }
  const mimeType = base64Match[1].toLowerCase();
  const base64Payload = base64Match[2];
  const rawBuffer = Buffer.from(base64Payload, 'base64');
  const asciiProbe = rawBuffer.subarray(0, Math.min(rawBuffer.length, 65536)).toString('latin1').toLowerCase();

  const suspiciousTokens = [
    'photoshop',
    'midjourney',
    'dall-e',
    'openai',
    'chatgpt',
    'stable diffusion',
    'comfyui',
    'canva',
    'illustrator',
    'gimp',
    'c2pa',
    'firefly',
    'imagen',
    'bing image',
  ];
  const foundSuspicious = suspiciousTokens.filter((tok) => asciiProbe.includes(tok));
  if (foundSuspicious.length > 0) {
    return {
      verdict: 'DOCUMENT_NON_AUTHENTIQUE',
      confidence: 0.95,
      message: 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL',
      signals: [...foundSuspicious.map((s) => `TAG_${s.toUpperCase()}`), ...clientSignals],
      checkedBy: 'CLIENT_HEURISTICS',
      checkedAt: nowIso,
    };
  }

  // Inspection Gemini Vision via Interactions API si GEMINI_API_KEY est configurée et fichier image
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey && mimeType.startsWith('image/') && rawBuffer.length > 1024 && rawBuffer.length <= 4_500_000) {
    try {
      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction:
          'You are an anti-fraud document authenticity inspector. Distinguish genuine smartphone/camera photos of physical ID cards or diplomas (natural lighting, perspective, paper/plastic grain, real background) from AI-generated images, obvious digital mockups/Photoshop edits, flat blank computer templates, or synthetic illustrations. Be balanced: real imperfect phone photos of genuine cards must return DOCUMENT_AUTHENTIQUE.',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Payload,
          },
          {
            type: 'text',
            text: `Inspect this uploaded ${docKind === 'DIPLOMA' ? 'diploma/certificate' : 'identity document'} photo. Return JSON with verdict: DOCUMENT_AUTHENTIQUE if it looks like a real photo of a physical document; DOCUMENT_NON_AUTHENTIQUE if clearly AI-generated, digitally fabricated, blank, or edited screenshot; EN_ATTENTE_VERIFICATION_MANUELLE if blurry or uncertain.`,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              verdict: {
                type: 'string',
                enum: ['DOCUMENT_AUTHENTIQUE', 'DOCUMENT_NON_AUTHENTIQUE', 'EN_ATTENTE_VERIFICATION_MANUELLE'],
              },
              confidence: { type: 'number' },
              reason: { type: 'string' },
            },
            required: ['verdict', 'confidence', 'reason'],
          },
        },
        store: false,
      });

      const rawText = interaction.output_text || '';
      const parsed = JSON.parse(rawText) as {
        verdict?: DocumentAuthenticityResult['verdict'];
        confidence?: number;
        reason?: string;
      };
      if (
        parsed.verdict === 'DOCUMENT_AUTHENTIQUE' ||
        parsed.verdict === 'DOCUMENT_NON_AUTHENTIQUE' ||
        parsed.verdict === 'EN_ATTENTE_VERIFICATION_MANUELLE'
      ) {
        return {
          verdict: parsed.verdict,
          confidence: typeof parsed.confidence === 'number' ? Math.max(0, Math.min(1, parsed.confidence)) : 0.8,
          message:
            parsed.verdict === 'DOCUMENT_NON_AUTHENTIQUE'
              ? 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL'
              : parsed.verdict === 'DOCUMENT_AUTHENTIQUE'
                ? 'DOCUMENT AUTHENTIQUE'
                : 'EN ATTENTE VÉRIFICATION MANUELLE',
          signals: [...clientSignals, parsed.reason ? `AI:${parsed.reason.slice(0, 100)}` : 'GEMINI_CHECK'],
          checkedBy: 'HYBRID',
          checkedAt: nowIso,
        };
      }
    } catch {
      // fallback to deterministic heuristics if Gemini unavailable
    }
  }

  // Fallback déterministe si Gemini indisponible ou fichier PDF
  const hasRejectionClientSignal =
    clientSignals.some((s) => s.startsWith('REJECT_') || s.startsWith('SYNTHETIC_') || s === 'SOFTWARE_EDITOR_EXIF_MARKER') ||
    (clientSignals.includes('SUSPECT_FILENAME_AI_MARKER') && clientSignals.includes('LOW_RESOLUTION_THUMBNAIL'));
  if (hasRejectionClientSignal) {
    return {
      verdict: 'DOCUMENT_NON_AUTHENTIQUE',
      confidence: 0.86,
      message: 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL',
      signals: clientSignals,
      checkedBy: 'CLIENT_HEURISTICS',
      checkedAt: nowIso,
    };
  }
  const hasCameraMetadata = asciiProbe.includes('exif') || asciiProbe.includes('jfif');
  if (clientSignals.some((s) => s.startsWith('WARN_')) && !hasCameraMetadata) {
    return {
      verdict: 'EN_ATTENTE_VERIFICATION_MANUELLE',
      confidence: 0.6,
      message: 'EN ATTENTE VÉRIFICATION MANUELLE',
      signals: clientSignals,
      checkedBy: 'CLIENT_HEURISTICS',
      checkedAt: nowIso,
    };
  }
  if (mimeType === 'application/pdf') {
    return {
      verdict: 'EN_ATTENTE_VERIFICATION_MANUELLE',
      confidence: 0.68,
      message: 'EN ATTENTE VÉRIFICATION MANUELLE',
      signals: ['PDF_UPLOAD', ...clientSignals],
      checkedBy: 'CLIENT_HEURISTICS',
      checkedAt: nowIso,
    };
  }
  return {
    verdict: 'DOCUMENT_AUTHENTIQUE',
    confidence: hasCameraMetadata ? 0.88 : 0.76,
    message: 'DOCUMENT AUTHENTIQUE',
    signals: hasCameraMetadata ? ['CAMERA_METADATA_OK', ...clientSignals] : ['PHOTO_CHECKS_OK', ...clientSignals],
    checkedBy: 'CLIENT_HEURISTICS',
    checkedAt: nowIso,
  };
}

// Limitation des tentatives de connexion (Rate Limiting anti brute-force & anti-abus)
export interface RateBucket {
  count: number;
  resetAt: number;
}
const authFailureBuckets = new Map<string, RateBucket>();
const apiRequestBuckets = new Map<string, RateBucket>();
const publicActionBuckets = new Map<string, RateBucket>();
const AUTH_MAX_FAILURES = 5;
const AUTH_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const API_MAX_REQUESTS = 180;
const API_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_RATE_BUCKET_ENTRIES = 10_000;

function pruneRateBuckets(map: Map<string, RateBucket>, now: number): void {
  if (map.size <= MAX_RATE_BUCKET_ENTRIES) return;
  for (const [k, v] of map.entries()) {
    if (now > v.resetAt || map.size > MAX_RATE_BUCKET_ENTRIES) {
      map.delete(k);
    }
    if (map.size <= Math.floor(MAX_RATE_BUCKET_ENTRIES * 0.8)) break;
  }
}

export function normalizeIpAddress(rawIp: string | undefined): string {
  if (!rawIp) return 'unknown';
  const trimmed = rawIp.trim();
  if (!trimmed) return 'unknown';
  return trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
}

export function isTestOrLocalIp(rawIp: string): boolean {
  const clean = rawIp.replace(/^::ffff:/i, '').trim().toLowerCase();
  if (!clean || clean === 'unknown' || clean === '::1' || clean === 'localhost') return true;
  if (
    clean.startsWith('127.') ||
    clean.startsWith('10.') ||
    clean.startsWith('192.168.') ||
    clean.startsWith('169.254.')
  ) {
    return true;
  }
  if (clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80:')) return true;
  const m172 = clean.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  if (clean.startsWith('192.0.2.') || clean.startsWith('198.51.100.') || clean.startsWith('203.0.113.')) {
    return true;
  }
  if (clean.startsWith('198.18.') || clean.startsWith('198.19.')) return true;
  return false;
}

export function getClientIp(req: Request): string {
  const cfIp = req.headers['cf-connecting-ip'];
  const trueIp = req.headers['true-client-ip'];
  const realIp = req.headers['x-real-ip'];
  const singleHeaderIp = normalizeIpAddress(
    (Array.isArray(cfIp) ? cfIp[0] : cfIp) ||
      (Array.isArray(trueIp) ? trueIp[0] : trueIp) ||
      (Array.isArray(realIp) ? realIp[0] : realIp)
  );
  if (singleHeaderIp && singleHeaderIp !== 'unknown') {
    return singleHeaderIp;
  }
  const xff = req.headers['x-forwarded-for'];
  const xffList = (Array.isArray(xff) ? xff.join(',') : String(xff || ''))
    .split(',')
    .map((s) => normalizeIpAddress(s))
    .filter((ip) => ip && ip !== 'unknown');
  if (xffList.length > 0) {
    const firstPublic = xffList.find((ip) => !isTestOrLocalIp(ip));
    return firstPublic || xffList[0];
  }
  return normalizeIpAddress(req.ip || req.socket.remoteAddress);
}

export function getClientFingerprint(req: Request, userId?: string): string {
  const ip = getClientIp(req);
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
  const uaHash = crypto.createHash('sha256').update(ua).digest('hex').slice(0, 16);
  return userId ? `${ip}_${uaHash}_${userId}` : `${ip}_${uaHash}`;
}

export function checkPublicActionRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  pruneRateBuckets(publicActionBuckets, now);
  const bucket = publicActionBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    publicActionBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (bucket.count >= maxRequests) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }
  bucket.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function checkAuthRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const bucket = authFailureBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (bucket.count >= AUTH_MAX_FAILURES) {
    return { allowed: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordAuthFailure(key: string): void {
  const now = Date.now();
  pruneRateBuckets(authFailureBuckets, now);
  const bucket = authFailureBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    authFailureBuckets.set(key, { count: 1, resetAt: now + AUTH_WINDOW_MS });
  } else {
    bucket.count += 1;
  }
}

export function clearAuthFailures(key: string): void {
  authFailureBuckets.delete(key);
}

// =========================================================================
// BOUCLIER DE SÉCURITÉ PLANÉTAIRE MULTI-PAYS (Site + Apps Play Store)
// =========================================================================
export interface PlanetaryAttackEvent {
  ts: number;
  ip: string;
  country: string;
  path: string;
  reason: string;
}

export interface PlanetaryIpBan {
  blockedUntil: number;
  strikes: number;
  country: string;
  lastReason: string;
  updatedAt: number;
}

export const planetaryAttackEvents: PlanetaryAttackEvent[] = [];
export const planetaryBlockedIps = new Map<string, PlanetaryIpBan>();
export const bossWhitelistedIps = new Set<string>();
export const planetaryShieldState = {
  globalShieldUntil: 0,
  lastGlobalShieldAlertAt: 0,
};
export const PLANETARY_EVENT_TTL_MS = 10 * 60 * 1000;
export const PLANETARY_COORDINATED_WINDOW_MS = 2 * 60 * 1000;
export const PLANETARY_BAN_30M_MS = 30 * 60 * 1000;
export const PLANETARY_BAN_24H_MS = 24 * 60 * 60 * 1000;
export const PLANETARY_GLOBAL_SHIELD_MS = 10 * 60 * 1000;

export function isBossUserIdentity(
  user?: { id?: string | null; email?: string | null; uid?: string | null } | null
): boolean {
  if (!user) return false;
  if (user.uid === BOSS_UID || user.id === BOSS_UID) return true;
  return isBossEmail(user.email);
}

export function isBossWhitelistedIp(ip: string): boolean {
  const clean = normalizeIpAddress(ip);
  if (!clean || clean === 'unknown') return false;
  return bossWhitelistedIps.has(clean);
}

export function whitelistBossIp(rawIp: string, dbState?: DatabaseState): void {
  const ip = normalizeIpAddress(rawIp);
  if (!ip || ip === 'unknown') return;
  bossWhitelistedIps.add(ip);
  planetaryBlockedIps.delete(ip);
  const state = dbState || getDb();
  if (state.adminIpSecurity && state.adminIpSecurity[ip]) {
    delete state.adminIpSecurity[ip];
  }
}

export function unblockBossEverywhere(opts: {
  ip?: string;
  rawIdentifier?: string;
  dbState?: DatabaseState;
} = {}): void {
  const state = opts.dbState || getDb();
  const admin = ensureAdminAccount();
  admin.suspended = false;
  admin.role = 'ADMIN';

  const ip = opts.ip ? normalizeIpAddress(opts.ip) : '';
  if (ip && ip !== 'unknown') {
    whitelistBossIp(ip, state);
    for (const key of Array.from(authFailureBuckets.keys())) {
      if (key.includes(`:${ip}:`) || key.endsWith(`:${ip}`) || key.includes(BOSS_EMAIL)) {
        authFailureBuckets.delete(key);
      }
    }
  } else {
    for (const key of Array.from(authFailureBuckets.keys())) {
      if (key.includes(BOSS_EMAIL) || key.startsWith('forgot-boss:')) {
        authFailureBuckets.delete(key);
      }
    }
  }

  for (const knownIp of Array.from(bossWhitelistedIps)) {
    planetaryBlockedIps.delete(knownIp);
    if (state.adminIpSecurity && state.adminIpSecurity[knownIp]) {
      delete state.adminIpSecurity[knownIp];
    }
  }

  clearCodeLoginFailuresForUser({ rawIdentifier: opts.rawIdentifier || BOSS_EMAIL, user: admin });
  clearCodeLoginFailuresForUser({ rawIdentifier: BOSS_UID, user: admin });
  saveDatabase(state);
}

export function unblockBossOnStartup(dbState?: DatabaseState): void {
  const state = dbState || getDb();
  const admin = ensureAdminAccount();
  admin.suspended = false;
  admin.role = 'ADMIN';

  if (Array.isArray(state.bossKnownDevices)) {
    for (const dev of state.bossKnownDevices) {
      if (dev?.ip) {
        const clean = normalizeIpAddress(dev.ip);
        if (clean && clean !== 'unknown') {
          bossWhitelistedIps.add(clean);
          planetaryBlockedIps.delete(clean);
        }
      }
    }
  }

  // Réinitialise tout blocage temporaire sur le bouclier et les compteurs d'échecs Admin au démarrage
  state.adminIpSecurity = {};
  planetaryBlockedIps.clear();
  authFailureBuckets.clear();
  clearCodeLoginFailuresForUser({ rawIdentifier: BOSS_EMAIL, user: admin });
  clearCodeLoginFailuresForUser({ rawIdentifier: BOSS_UID, user: admin });
  saveDatabase(state);
}

function isBossAuthFlowRequest(req: Request): boolean {
  const p = String(req.path || req.originalUrl || '');
  if (
    p === '/health' ||
    p === '/api/health' ||
    p.startsWith('/auth/admin-') ||
    p.startsWith('/api/auth/admin-')
  ) {
    return true;
  }
  if (p === '/auth/login' || p === '/api/auth/login' || p === '/auth/code-login' || p === '/api/auth/code-login') {
    const body = req.body as Record<string, unknown> | undefined;
    if (body && typeof body === 'object') {
      const candidateId = typeof body.identifier === 'string'
        ? body.identifier
        : typeof body.email === 'string'
          ? body.email
          : typeof body.matricule === 'string'
            ? body.matricule
            : '';
      const candidateUid = typeof body.uid === 'string' ? body.uid.trim() : '';
      if (candidateUid === BOSS_UID || isBossEmail(candidateId) || candidateId.trim() === BOSS_UID) {
        return true;
      }
    }
  }
  return false;
}

function isStaleAdminTokenShape(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0]) return false;
  try {
    const parsed = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as Partial<TokenPayload>;
    return Boolean(
      parsed &&
        typeof parsed.sub === 'string' &&
        (parsed.role === 'ADMIN' || parsed.sub === 'usr-admin-owner' || parsed.sub === BOSS_UID)
    );
  } catch {
    return false;
  }
}

export function detectCountryHeaderSync(req: Request): string {
  const candidates = [
    req.headers['cf-ipcountry'],
    req.headers['x-vercel-ip-country'],
    req.headers['x-appengine-country'],
    req.headers['x-geo-country'],
    req.headers['x-country-code'],
  ];
  for (const rawVal of candidates) {
    const val = (Array.isArray(rawVal) ? rawVal[0] : rawVal || '').trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(val) && val !== 'XX' && val !== 'T1') {
      return val;
    }
  }
  return 'GLOBAL';
}

// =========================================================================
// 3 SÉCURITÉS SUPPLÉMENTAIRES : 2FA BOSS + BACKUP 30J + ALERTES TEMPS RÉEL
// =========================================================================
export type Boss2faChannel = 'email';
export type BossAlertType =
  | 'BOSS_5_FAILED'
  | 'ADMIN_URL_ATTACK'
  | 'UNAUTHORIZED_MODIFICATION'
  | 'BOSS_NEW_DEVICE'
  | 'COORDINATED_ATTACK'
  | 'RECOVERY_FAILED';

export const BOSS_2FA_TTL_MS = 10 * 60 * 1000;
export const BOSS_2FA_MAX_ATTEMPTS = 5;
export const BACKUP_RETENTION_MAX = 30;
export const BACKUPS_DIR = path.resolve(
  process.env.BACKUP_DIR?.trim() || path.join(path.dirname(DATA_DIR), 'nayopro-backups-vault')
);

export interface IpGeoLocationInfo {
  ip: string;
  isTest: boolean;
  countryCode: string;
  countryName: string;
  city: string;
  displayLabel: string;
}

const ipGeoDetailCache = new Map<
  string,
  { countryCode: string; countryName: string; city: string; expiresAt: number }
>();

const ISO_COUNTRY_NAMES_FR: Record<string, string> = {
  CD: 'RDC (Congo-Kinshasa)',
  CG: 'Congo-Brazzaville',
  FR: 'France',
  BE: 'Belgique',
  US: 'États-Unis',
  CA: 'Canada',
  GB: 'Royaume-Uni',
  CH: 'Suisse',
  CM: 'Cameroun',
  CI: "Côte d'Ivoire",
  SN: 'Sénégal',
  GA: 'Gabon',
  AO: 'Angola',
  KE: 'Kenya',
  RW: 'Rwanda',
  ZA: 'Afrique du Sud',
  DE: 'Allemagne',
  IT: 'Italie',
  ES: 'Espagne',
  AE: 'Émirats Arabes Unis',
  CN: 'Chine',
  BR: 'Brésil',
  MA: 'Maroc',
  NG: 'Nigeria',
};

export async function resolveIpGeoLocation(req: Request): Promise<IpGeoLocationInfo> {
  const ip = getClientIp(req);
  const explicitTestHeader = String(req.headers['x-nayopro-test'] || '').trim() === '1';
  if (explicitTestHeader || isTestOrLocalIp(ip)) {
    return {
      ip,
      isTest: true,
      countryCode: 'TEST',
      countryName: 'TEST',
      city: 'TEST',
      displayLabel: `TEST (${ip})`,
    };
  }

  let countryCode = detectCountryHeaderSync(req);
  if (countryCode === 'GLOBAL') countryCode = '';
  let city = '';
  const cityHeaderCandidates = [
    req.headers['cf-ipcity'],
    req.headers['x-appengine-city'],
    req.headers['x-vercel-ip-city'],
    req.headers['x-geo-city'],
  ];
  for (const rawCity of cityHeaderCandidates) {
    const val = decodeURIComponent(String(Array.isArray(rawCity) ? rawCity[0] : rawCity || '')).trim();
    if (val && val.toUpperCase() !== 'XX' && val !== '?') {
      city = val;
      break;
    }
  }

  const cached = ipGeoDetailCache.get(ip);
  if (cached && cached.expiresAt > Date.now()) {
    countryCode = countryCode || cached.countryCode;
    city = city || cached.city;
    const countryName = cached.countryName || ISO_COUNTRY_NAMES_FR[countryCode] || countryCode || 'Inconnu';
    const finalCity = city || 'Ville inconnue';
    return {
      ip,
      isTest: false,
      countryCode: countryCode || 'INCONNU',
      countryName,
      city: finalCity,
      displayLabel: `${ip} (${finalCity}, ${countryName})`,
    };
  }

  let countryName = countryCode ? ISO_COUNTRY_NAMES_FR[countryCode] || countryCode : '';
  if (!countryCode || !city) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1800);
      const geoRes = await fetch(`https://ipapi.co/${encodeURIComponent(ip)}/json/`, {
        signal: controller.signal,
        headers: { 'User-Agent': 'NAYOpro-GeoGuard/1.0' },
      });
      clearTimeout(timer);
      if (geoRes.ok) {
        const j = (await geoRes.json()) as {
          country_code?: string;
          country_name?: string;
          city?: string;
          error?: boolean;
        };
        if (!j.error) {
          if (!countryCode && typeof j.country_code === 'string' && /^[A-Z]{2}$/i.test(j.country_code)) {
            countryCode = j.country_code.toUpperCase();
          }
          if (typeof j.country_name === 'string' && j.country_name.trim()) {
            countryName = ISO_COUNTRY_NAMES_FR[countryCode] || j.country_name.trim();
          }
          if (!city && typeof j.city === 'string' && j.city.trim()) {
            city = j.city.trim();
          }
        }
      }
    } catch {
      // fallback below
    }
  }

  if (!countryCode || !city) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1800);
      const geoRes2 = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
        signal: controller.signal,
        headers: { 'User-Agent': 'NAYOpro-GeoGuard/1.0' },
      });
      clearTimeout(timer);
      if (geoRes2.ok) {
        const j2 = (await geoRes2.json()) as {
          success?: boolean;
          country_code?: string;
          country?: string;
          city?: string;
        };
        if (j2.success !== false) {
          if (!countryCode && typeof j2.country_code === 'string' && /^[A-Z]{2}$/i.test(j2.country_code)) {
            countryCode = j2.country_code.toUpperCase();
          }
          if (!countryName && typeof j2.country === 'string' && j2.country.trim()) {
            countryName = ISO_COUNTRY_NAMES_FR[countryCode] || j2.country.trim();
          }
          if (!city && typeof j2.city === 'string' && j2.city.trim()) {
            city = j2.city.trim();
          }
        }
      }
    } catch {
      // best effort
    }
  }

  const finalCountryCode = countryCode || 'INCONNU';
  const finalCountryName = countryName || ISO_COUNTRY_NAMES_FR[finalCountryCode] || finalCountryCode;
  const finalCity = city || 'Ville inconnue';
  ipGeoDetailCache.set(ip, {
    countryCode: finalCountryCode,
    countryName: finalCountryName,
    city: finalCity,
    expiresAt: Date.now() + 60 * 60 * 1000,
  });

  return {
    ip,
    isTest: false,
    countryCode: finalCountryCode,
    countryName: finalCountryName,
    city: finalCity,
    displayLabel: `${ip} (${finalCity}, ${finalCountryName})`,
  };
}

export interface BossPending2faChallenge {
  userId: string;
  targetRole: UserRole;
  loginFlow: 'admin' | 'code' | 'password' | 'claim';
  purpose: 'login' | 'reset';
  codeHash: string;
  salt: string;
  expiresAt: number;
  attempts: number;
  channel: Boss2faChannel;
  ip: string;
  country: string;
  city: string;
  isTest: boolean;
  device: string;
  uaHash: string;
  createdAt: number;
}

export function isBossAccountMatch(
  dbState: DatabaseState,
  candidate?: { id?: string | null; email?: string | null; phone?: string | null; role?: string | null } | null,
  rawIdentifier?: string | null
): boolean {
  const founderPhone = getEffectiveFounderPhone(dbState);
  if (candidate) {
    if (candidate.role === 'ADMIN') return true;
    if (candidate.id && candidate.id === BOSS_UID) return true;
    if (isBossEmail(candidate.email)) return true;
    if (founderPhone && isSamePhoneNumber(candidate.phone, founderPhone)) return true;
  }
  if (rawIdentifier) {
    if (isBossEmail(rawIdentifier)) return true;
    if (founderPhone && isSamePhoneNumber(rawIdentifier, founderPhone)) return true;
  }
  return false;
}

export const bossPending2faChallenges = new Map<string, BossPending2faChallenge>();
export interface BossPendingForgotChallenge {
  challengeId: string;
  email: string;
  codeHash: string;
  salt: string;
  expiresAt: number;
  attempts: number;
  ip: string;
  createdAt: number;
}
export const bossPendingForgotChallenges = new Map<string, BossPendingForgotChallenge>();
let lastDailyBackupDateKey = '';

export function hashOtpCode(code: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${code}`).digest('hex');
}

export function verifyOtpCode(code: string, salt: string, expectedHash: string): boolean {
  const actual = hashOtpCode(code, salt);
  if (actual.length !== expectedHash.length) return false;
  return crypto.timingSafeEqual(Buffer.from(actual, 'utf8'), Buffer.from(expectedHash, 'utf8'));
}

export function generate6DigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function normalizeBoss2faChannel(_raw?: unknown): Boss2faChannel {
  return 'email';
}

export function maskEmailAddress(email: string): string {
  const [local, domain] = String(email || '').split('@');
  if (!domain) return '***';
  const head = local.length > 2 ? `${local.slice(0, 2)}***${local.slice(-1)}` : '***';
  return `${head}@${domain}`;
}

export function maskPhoneNumber(phone: string): string {
  const digits = String(phone || '').replace(/[^\d+]/g, '');
  if (digits.length < 6) return '***';
  return `${digits.slice(0, 5)}***${digits.slice(-2)}`;
}

export function computeUaHash(req: Request): string {
  const ua = String(req.headers['user-agent'] || 'unknown');
  return crypto.createHash('sha256').update(ua).digest('hex').slice(0, 16);
}

export function formatDeviceLabel(req: Request): string {
  const ua = String(req.headers['user-agent'] || '').slice(0, 260);
  if (!ua) return 'Appareil inconnu';
  const os = /android/i.test(ua)
    ? 'Android'
    : /iphone|ipad|ipod/i.test(ua)
      ? 'iOS'
      : /windows/i.test(ua)
        ? 'Windows'
        : /macintosh|mac os x/i.test(ua)
          ? 'macOS'
          : /linux/i.test(ua)
            ? 'Linux'
            : 'Appareil';
  const browser = /edg\//i.test(ua)
    ? 'Edge'
    : /chrome\//i.test(ua) && !/opr\//i.test(ua)
      ? 'Chrome'
      : /firefox\//i.test(ua)
        ? 'Firefox'
        : /safari\//i.test(ua) && !/chrome\//i.test(ua)
          ? 'Safari'
          : /curl\//i.test(ua)
            ? 'curl'
            : 'Navigateur';
  return `${os} / ${browser}`;
}

export function normalizeRecoveryAnswer(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function pruneExpiredBoss2faChallenges(now = Date.now()): void {
  for (const [id, ch] of bossPending2faChallenges.entries()) {
    if (ch.expiresAt <= now) {
      bossPending2faChallenges.delete(id);
    }
  }
  if (bossPending2faChallenges.size > 100) {
    const oldest = Array.from(bossPending2faChallenges.entries()).sort((a, b) => a[1].createdAt - b[1].createdAt);
    for (let i = 0; i < oldest.length - 100; i++) {
      bossPending2faChallenges.delete(oldest[i][0]);
    }
  }
}

export const bossEmailUnlockTokens = new Map<string, { expiresAt: number; ip: string }>();

export function verifyBossCredential(password: string, dbState: DatabaseState, user?: StoredUser): boolean {
  if (!password) return false;
  const envPass = !dbState.adminCredentialOverriddenAt ? process.env.ADMIN_PASSCODE?.trim() : '';
  if (user?.passwordHash && verifyPassword(password, user.passwordHash)) return true;
  if (envPass && timingSafeEqualSecret(password, envPass)) return true;
  if (dbState.adminCredentialHash && verifyPassword(password, dbState.adminCredentialHash)) return true;
  if (/^\d{4}$/.test(password)) {
    if (dbState.adminPinHash && verifyPassword(password, dbState.adminPinHash)) return true;
    if (user?.secretCodeHash && verifyPassword(password, user.secretCodeHash)) return true;
  }
  return false;
}

export const bossChannelDiagnostics: {
  email: { lastAttemptAt?: string; lastStatus?: 'sent' | 'not_configured' | 'failed'; lastReason?: string };
} = {
  email: {},
};

export function maskSecretLast4(raw?: string | null): { present: boolean; masked: string; length: number } {
  const val = String(raw || '').trim();
  if (!val) return { present: false, masked: 'ABSENTE', length: 0 };
  if (val.length <= 4) return { present: true, masked: `****${val}`, length: val.length };
  return { present: true, masked: `****${val.slice(-4)}`, length: val.length };
}

export function getEnvResendApiKey(): string {
  return (process.env.RESEND_API_KEY || '').trim();
}

export function getEnvResendFromEmail(): string {
  return (process.env.RESEND_FROM_EMAIL || '').trim() || 'contact@nayopro.pro';
}

export function getResendApiKeySource(passedState?: DatabaseState): {
  key: string;
  source: 'database' | 'environment' | 'none';
  sourceLabel: string;
  fromEmail: string;
} {
  let state = passedState;
  if (!state) {
    try {
      state = getDb();
    } catch {
      // db might not be loaded yet
    }
  }

  let dbKey = '';
  if (state?.bossSettings?.resendApiKeyEnc) {
    try {
      dbKey = decryptSecretCode(state.bossSettings.resendApiKeyEnc)?.trim() || '';
    } catch {
      dbKey = '';
    }
  }
  if (!dbKey && state?.bossSettings?.resendApiKey) {
    dbKey = state.bossSettings.resendApiKey.trim();
  }
  if (dbKey) {
    const fromEmail = (state?.bossSettings?.resendFromEmail || '').trim() || getEnvResendFromEmail();
    return {
      key: dbKey,
      source: 'database',
      sourceLabel: 'Base de données locale (chiffrée)',
      fromEmail,
    };
  }

  const envKey = getEnvResendApiKey();
  if (envKey) {
    const fromEmail = (state?.bossSettings?.resendFromEmail || '').trim() || getEnvResendFromEmail();
    return {
      key: envKey,
      source: 'environment',
      sourceLabel: 'Variable d’environnement (process.env)',
      fromEmail,
    };
  }

  return {
    key: '',
    source: 'none',
    sourceLabel: 'Non configuré',
    fromEmail: (state?.bossSettings?.resendFromEmail || '').trim() || getEnvResendFromEmail(),
  };
}

export function getResolvedResendApiKey(passedState?: DatabaseState): string {
  return getResendApiKeySource(passedState).key;
}

export function getResolvedResendFromEmail(passedState?: DatabaseState): string {
  return getResendApiKeySource(passedState).fromEmail;
}

export function autoMigrateResendKeyToDb(state: DatabaseState): boolean {
  const envKey = getEnvResendApiKey();
  const envFrom = getEnvResendFromEmail();
  if (!envKey) return false;

  const existingDbKey =
    (state.bossSettings?.resendApiKeyEnc ? decryptSecretCode(state.bossSettings.resendApiKeyEnc) : '') ||
    state.bossSettings?.resendApiKey ||
    '';

  if (!existingDbKey.trim()) {
    if (!state.bossSettings) {
      state.bossSettings = {};
    }
    state.bossSettings.resendApiKey = envKey;
    state.bossSettings.resendApiKeyEnc = encryptSecretCode(envKey);
    state.bossSettings.resendFromEmail = envFrom || 'contact@nayopro.pro';
    state.bossSettings.updatedAt = new Date().toISOString();
    state.bossSettings.updatedBy = 'auto-migration-env';
    saveDatabase(state);
    console.log('[AUTO-MIGRATION] RESEND_API_KEY sauvegardée dans data/nayopro-db.json pour le serveur publié.');
    return true;
  }
  return false;
}

export async function sendBossEmailDirect(to: string, subject: string, html: string): Promise<'sent' | 'not_configured' | 'failed'> {
  const info = getResendApiKeySource();
  const resendKey = info.key;
  const nowIso = new Date().toISOString();
  if (!resendKey) {
    bossChannelDiagnostics.email = {
      lastAttemptAt: nowIso,
      lastStatus: 'not_configured',
      lastReason: 'Email non configuré. Va dans Réglages Boss > Email, entre ta clé Resend une fois.',
    };
    return 'not_configured';
  }
  try {
    const fromEmail = info.fromEmail;
    const resMail = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: fromEmail, to: [to], subject, html }),
    });
    if (resMail.ok) {
      bossChannelDiagnostics.email = {
        lastAttemptAt: nowIso,
        lastStatus: 'sent',
        lastReason: `Email accepté par Resend (source: ${info.sourceLabel}, expéditeur ${fromEmail}).`,
      };
      return 'sent';
    }
    const errText = (await resMail.text().catch(() => '')).slice(0, 220);
    bossChannelDiagnostics.email = {
      lastAttemptAt: nowIso,
      lastStatus: 'failed',
      lastReason: `Erreur Resend HTTP ${resMail.status}${errText ? ` : ${errText}` : ''}`,
    };
    return 'failed';
  } catch (err) {
    bossChannelDiagnostics.email = {
      lastAttemptAt: nowIso,
      lastStatus: 'failed',
      lastReason: `Échec réseau Resend : ${err instanceof Error ? err.message.slice(0, 120) : 'inconnu'}`,
    };
    return 'failed';
  }
}

export function getBossDeliveryChannelsConfigured() {
  const resendInfo = getResendApiKeySource();
  const resendRaw = resendInfo.key;
  const resendFromRaw = resendInfo.fromEmail;
  const hasResendKey = Boolean(resendRaw);
  const emailFailed = bossChannelDiagnostics.email.lastStatus === 'failed';
  const emailOk = hasResendKey && !emailFailed;

  const activeChannel: 'email' | 'unconfigured' = emailOk ? 'email' : 'unconfigured';

  const kService = process.env.K_SERVICE || 'local';
  const kRevision = process.env.K_REVISION || 'local';
  const appUrl = process.env.APP_URL || '';
  const isPublishedEnv = kService.includes('ais-pre-') || appUrl.includes('ais-pre-');

  const emailReason = !hasResendKey
    ? 'Email non configuré. Va dans Réglages Boss > Email, entre ta clé Resend une fois.'
    : emailFailed && bossChannelDiagnostics.email.lastReason
      ? bossChannelDiagnostics.email.lastReason
      : bossChannelDiagnostics.email.lastStatus === 'sent' && bossChannelDiagnostics.email.lastReason
        ? bossChannelDiagnostics.email.lastReason
        : `Clé active (${resendInfo.sourceLabel} · ${maskSecretLast4(resendRaw).masked}) · expéditeur ${resendFromRaw}.`;

  const resendFromMask = maskSecretLast4(resendFromRaw);

  let dbHasKey = false;
  try {
    const dbState = getDb();
    dbHasKey = Boolean(dbState?.bossSettings?.resendApiKey || dbState?.bossSettings?.resendApiKeyEnc);
  } catch {
    // db not ready
  }
  const envHasKey = Boolean(getEnvResendApiKey());

  return {
    email: emailOk,
    defaultChannel: 'email' as const,
    activeChannel,
    source: resendInfo.source,
    sourceLabel: resendInfo.sourceLabel,
    dbConfigured: dbHasKey,
    envConfigured: envHasKey,
    environment: {
      projectName: 'NAYO PRO',
      envType: isPublishedEnv
        ? 'SERVEUR PUBLIÉ / URL PARTAGÉE (ais-pre-...)'
        : 'SERVEUR DÉVELOPPEMENT (ais-dev-...)',
      kService,
      kRevision,
      appUrl,
      isPublished: isPublishedEnv,
    },
    secretsAudit: [
      {
        key: 'RESEND_API_KEY (Base de données locale)',
        present: dbHasKey,
        masked: dbHasKey ? maskSecretLast4(resendRaw).masked : 'non configurée',
        valid: dbHasKey,
        note: dbHasKey
          ? 'Enregistrée de manière permanente dans la base de données (active même sans Secrets Publish).'
          : 'Non enregistrée dans la base de données (utilise la variable d’environnement si disponible).',
      },
      {
        key: 'RESEND_API_KEY (Variables d’environnement)',
        present: envHasKey,
        masked: envHasKey ? maskSecretLast4(getEnvResendApiKey()).masked : 'absente',
        valid: envHasKey,
        note: envHasKey
          ? 'Présente dans process.env'
          : isPublishedEnv
            ? 'Absente dans process.env sur le serveur publié.'
            : 'Absente dans process.env',
      },
      {
        key: 'RESEND_FROM_EMAIL',
        present: resendFromMask.present,
        masked: resendFromMask.masked,
        valid: true,
        note: resendFromRaw,
      },
    ],
    details: {
      email: {
        configured: emailOk,
        status: emailOk ? ('ACTIF' as const) : ('NON CONFIGURÉ' as const),
        isDefault: true,
        source: resendInfo.source,
        sourceLabel: resendInfo.sourceLabel,
        missingKeys: !hasResendKey ? ['RESEND_API_KEY'] : [],
        reason: emailReason,
        lastCheckedAt: bossChannelDiagnostics.email.lastAttemptAt,
      },
    },
  };
}

export async function dispatchBoss2faCode(
  _channel: Boss2faChannel,
  code: string,
  dbState: DatabaseState,
  meta?: {
    purpose?: 'login' | 'reset';
    geo?: IpGeoLocationInfo;
    device?: string;
  }
): Promise<{
  status: 'sent' | 'failed';
  actualChannel: Boss2faChannel;
  notice?: string;
}> {
  const bossEmail = getEffectiveFounderEmail(dbState);
  const purpose = meta?.purpose === 'reset' ? 'reset' : 'login';
  const geo = meta?.geo;
  const locationLine = geo
    ? geo.isTest
      ? `TEST (IP test : ${geo.ip} · Ville : TEST · Pays : TEST)`
      : `${geo.ip} · Ville : ${geo.city} · Pays : ${geo.countryName} (${geo.countryCode})`
    : 'Origine vérifiée';
  const deviceLine = meta?.device || 'Appareil';

  const emailSubject =
    purpose === 'reset'
      ? 'Code pour RÉINITIALISER ton code Boss — NAYO PRO (10 minutes)'
      : 'Code pour TE CONNECTER — NAYO PRO (10 minutes)';

  const badgeHtml =
    purpose === 'reset'
      ? `<div style="display:inline-block;background:#F59E0B;color:#04112B;padding:8px 14px;border-radius:8px;font-weight:900;font-size:12px;letter-spacing:0.5px;margin-bottom:12px;">MOT DE PASSE OUBLIÉ — RÉINITIALISATION</div>`
      : `<div style="display:inline-block;background:#00C2A8;color:#04112B;padding:8px 14px;border-radius:8px;font-weight:900;font-size:12px;letter-spacing:0.5px;margin-bottom:12px;">CONNEXION NORMALE BOSS</div>`;

  const bigTitle =
    purpose === 'reset'
      ? 'CODE POUR RÉINITIALISER TON CODE BOSS'
      : 'CODE POUR TE CONNECTER';

  const purposeDesc =
    purpose === 'reset'
      ? "Utilisez ce code à 6 chiffres uniquement dans l'écran <strong>« J'ai oublié mon code »</strong> pour changer votre mot de passe Boss (valable <strong>10 minutes</strong>)."
      : 'Utilisez ce code à 6 chiffres pour <strong>valider votre connexion</strong> au compte Boss NAYO PRO (valable <strong>10 minutes</strong>).';

  const html = `<div style="font-family:sans-serif;padding:24px;background:#04112B;color:#fff;border-radius:14px;">
    ${badgeHtml}
    <h1 style="font-size:26px;line-height:1.25;color:#ffffff;margin:0 0 12px 0;font-weight:900;">${bigTitle}</h1>
    <p style="font-size:14px;color:#e2e8f0;margin:0 0 16px 0;">${purposeDesc}</p>
    <p style="font-size:36px;letter-spacing:8px;font-weight:900;background:#0A2A5E;color:#00C2A8;padding:16px 22px;border-radius:12px;display:inline-block;margin:0 0 18px 0;">${code}</p>
    <div style="background:#0A1D42;padding:12px 16px;border-radius:10px;font-size:13px;color:#cbd5e1;margin-bottom:12px;">
      <p style="margin:0 0 4px 0;"><strong>Origine :</strong> ${locationLine}</p>
      <p style="margin:0 0 4px 0;"><strong>Appareil :</strong> ${deviceLine}</p>
      <p style="margin:0;"><strong>Durée de validité :</strong> 10 minutes</p>
    </div>
    <p style="font-size:12px;color:#94a3b8;margin:0;">Si vous n'êtes pas à l'origine de cette demande, changez votre code Boss immédiatement.</p>
  </div>`;

  const status = await sendBossEmailDirect(bossEmail, emailSubject, html);
  if (status === 'sent') {
    return { status: 'sent', actualChannel: 'email' };
  }

  return {
    status: 'failed',
    actualChannel: 'email',
    notice:
      'Email non configuré. Veuillez configurer la passerelle e-mail dans les paramètres.',
  };
}

export async function createAndSendBoss2faChallenge(
  req: Request,
  dbState: DatabaseState,
  opts: {
    user: StoredUser;
    loginFlow: 'admin' | 'code' | 'password' | 'claim';
    channelRaw?: unknown;
  }
) {
  const now = Date.now();
  pruneExpiredBoss2faChallenges(now);
  const requestedChannel = normalizeBoss2faChannel(opts.channelRaw);
  const otpCode = generate6DigitOtp();
  const salt = crypto.randomBytes(16).toString('hex');
  const challengeId = crypto.randomBytes(24).toString('hex');
  const geo = await resolveIpGeoLocation(req);
  const device = formatDeviceLabel(req);
  const uaHash = computeUaHash(req);

  const dispatch = await dispatchBoss2faCode(requestedChannel, otpCode, dbState, {
    purpose: 'login',
    geo,
    device,
  });

  if (dispatch.status !== 'sent') {
    addAdminLog(
      `2FA Boss BLOQUÉ — Email non envoyé (${opts.loginFlow.toUpperCase()})`,
      `${geo.displayLabel} · Appareil: ${device}`,
      'Sécurité 2FA Boss',
      geo.ip
    );
    saveDatabase();
    return {
      blocked: true as const,
      canConfigureKey: true,
      error:
        dispatch.notice ||
        'Email non configuré. Veuillez configurer la passerelle e-mail dans les paramètres.',
    };
  }

  bossPending2faChallenges.set(challengeId, {
    userId: opts.user.id,
    targetRole: opts.user.role,
    loginFlow: opts.loginFlow,
    purpose: 'login',
    codeHash: hashOtpCode(otpCode, salt),
    salt,
    expiresAt: now + BOSS_2FA_TTL_MS,
    attempts: 0,
    channel: 'email',
    ip: geo.ip,
    country: geo.isTest ? 'TEST' : geo.countryName,
    city: geo.city,
    isTest: geo.isTest,
    device,
    uaHash,
    createdAt: now,
  });

  addAdminLog(
    `2FA Connexion Boss (${opts.loginFlow.toUpperCase()} / EMAIL)`,
    `${geo.displayLabel} · Appareil: ${device}`,
    'Sécurité 2FA Boss',
    geo.ip
  );
  saveDatabase();

  const bossEmail = getEffectiveFounderEmail(dbState);
  return {
    requires2FA: true as const,
    challengeId,
    channel: 'email' as const,
    expiresInSec: Math.round(BOSS_2FA_TTL_MS / 1000),
    deliveryStatus: 'sent' as const,
    emailMasked: maskEmailAddress(bossEmail),
    requesterLocation: geo,
    notice: `Code envoyé par e-mail (${maskEmailAddress(bossEmail)}), valable 10 minutes.`,
  };
}

export function emitBossRealtimeAlert(params: {
  type: BossAlertType;
  severity: 'HIGH' | 'CRITICAL' | 'INFO';
  title: string;
  message: string;
  ip: string;
  country: string;
  device: string;
}): void {
  const db = getDb();
  if (!Array.isArray(db.bossRealtimeAlerts)) {
    db.bossRealtimeAlerts = [];
  }
  const nowIso = new Date().toISOString();
  const safeIp = sanitizeText(params.ip, 80) || 'inconnue';
  const safeCountry =
    sanitizeText(params.country, 64) || (isTestOrLocalIp(safeIp) ? 'TEST' : 'Inconnu');
  const safeDevice = sanitizeText(params.device, 120) || 'Appareil inconnu';

  const duplicate = db.bossRealtimeAlerts.find(
    (a) =>
      a.type === params.type &&
      a.ip === safeIp &&
      Date.now() - new Date(a.createdAt).getTime() < 10_000
  );
  if (duplicate) return;

  const alertRecord = {
    id: `bal-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    type: params.type,
    severity: params.severity,
    title: sanitizeText(params.title, 140),
    message: sanitizeText(params.message, 400),
    country: safeCountry,
    ip: safeIp,
    device: safeDevice,
    blocked: Boolean(
      planetaryBlockedIps.get(safeIp)?.blockedUntil &&
        planetaryBlockedIps.get(safeIp)!.blockedUntil > Date.now()
    ),
    channels: { email: 'pending', whatsapp: 'pending', sms: 'pending' },
    createdAt: nowIso,
  };
  db.bossRealtimeAlerts.unshift(alertRecord);
  if (db.bossRealtimeAlerts.length > 150) {
    db.bossRealtimeAlerts = db.bossRealtimeAlerts.slice(0, 150);
  }
  addAdminLog(
    `ALERTE BOSS (${params.type}) : ${alertRecord.title}`,
    `${alertRecord.message} · Pays: ${safeCountry} · IP: ${safeIp} · Appareil: ${safeDevice}`,
    'Bouclier Temps Réel Boss',
    safeIp
  );
  saveDatabase();

  const emailHtml = `<div style="font-family:sans-serif;padding:20px;background:#04112B;color:#fff;border-radius:12px;">
    <h2 style="color:#ef4444;margin-top:0;">ALERTE BOSS NAYO PRO (${params.severity})</h2>
    <p style="font-weight:bold;font-size:16px;">${alertRecord.title.replace(/</g, '&lt;')}</p>
    <p>${alertRecord.message.replace(/</g, '&lt;')}</p>
    <ul style="font-size:13px;color:#e2e8f0;line-height:1.7;">
      <li><strong>Quand :</strong> ${new Date(nowIso).toLocaleString('fr-FR', { timeZone: 'Africa/Kinshasa' })} (Kinshasa)</li>
      <li><strong>Pays :</strong> ${safeCountry}</li>
      <li><strong>IP :</strong> ${safeIp}</li>
      <li><strong>Appareil :</strong> ${safeDevice}</li>
    </ul>
    <p style="font-size:12px;color:#94a3b8;">Ouvrez votre onglet ALERTES BOSS pour bloquer cette IP en 1 clic.</p>
  </div>`;

  const bossEmail = getEffectiveFounderEmail(db);
  void sendBossEmailDirect(bossEmail, `[ALERTE BOSS] ${alertRecord.title}`, emailHtml)
    .then((emailSt) => {
      alertRecord.channels = { email: emailSt, whatsapp: 'disabled', sms: 'disabled' };
      saveDatabase();
    })
    .catch(() => {});
}

export function getKinshasaDateTimeParts(date = new Date()): { dateKey: string; hour: string; minute: string; stamp: string } {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Kinshasa',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = p.value;
  }
  const dateKey = `${parts.year}-${parts.month}-${parts.day}`;
  const hour = parts.hour === '24' ? '00' : parts.hour;
  const minute = parts.minute;
  const second = parts.second;
  return { dateKey, hour, minute, stamp: `${dateKey}_${hour}${minute}${second}` };
}

const BACKUP_FILE_RE = /^nayopro-backup-[a-zA-Z0-9._-]+\.json$/;
const WORKSPACE_FALLBACK_BACKUPS_DIR = path.resolve(process.cwd(), 'nayopro-backups-vault');

export interface BackupsVaultDiagnostics {
  primaryBackupsDir: string;
  resolvedBackupsDir: string;
  fallbackUsed: boolean;
  dataDir: string;
  cwd: string;
  kService: string | null;
  kRevision: string | null;
  isServerlessRuntime: boolean;
  dirExists: boolean;
  dirReadable: boolean;
  registryExists: boolean;
  registryCount: number;
  diskFileCount: number;
  readError: string | null;
}

function inspectBackupsDir(dir: string): {
  dirExists: boolean;
  dirReadable: boolean;
  diskFiles: string[];
  registryExists: boolean;
  registryEntries: PlatformBackupRecord[];
  readError: string | null;
} {
  let dirExists = false;
  try {
    dirExists = fs.existsSync(dir);
  } catch (err) {
    return {
      dirExists: false,
      dirReadable: false,
      diskFiles: [],
      registryExists: false,
      registryEntries: [],
      readError: err instanceof Error ? err.message : 'Accès impossible au dossier coffre.',
    };
  }
  if (!dirExists) {
    return {
      dirExists: false,
      dirReadable: false,
      diskFiles: [],
      registryExists: false,
      registryEntries: [],
      readError: null,
    };
  }
  let diskFiles: string[] = [];
  let dirReadable = false;
  let readError: string | null = null;
  try {
    diskFiles = fs.readdirSync(dir).filter((f) => BACKUP_FILE_RE.test(f));
    dirReadable = true;
  } catch (err) {
    readError = err instanceof Error ? err.message : 'Lecture du coffre refusée.';
  }
  const regPath = path.resolve(dir, 'backup-registry.json');
  let registryExists = false;
  let registryEntries: PlatformBackupRecord[] = [];
  try {
    registryExists = fs.existsSync(regPath);
    if (registryExists) {
      const raw = fs.readFileSync(regPath, 'utf8');
      const parsed = JSON.parse(raw);
      registryEntries = Array.isArray(parsed) ? (parsed as PlatformBackupRecord[]) : [];
    }
  } catch (err) {
    if (!readError) {
      readError = err instanceof Error ? err.message : 'Lecture de backup-registry.json impossible.';
    }
  }
  return { dirExists, dirReadable, diskFiles, registryExists, registryEntries, readError };
}

export function getEffectiveBackupsDir(): { dir: string; fallbackUsed: boolean } {
  const primary = inspectBackupsDir(BACKUPS_DIR);
  if (primary.diskFiles.length > 0 || primary.registryEntries.length > 0) {
    return { dir: BACKUPS_DIR, fallbackUsed: false };
  }
  if (WORKSPACE_FALLBACK_BACKUPS_DIR !== BACKUPS_DIR) {
    const fallback = inspectBackupsDir(WORKSPACE_FALLBACK_BACKUPS_DIR);
    if (fallback.diskFiles.length > 0 || fallback.registryEntries.length > 0) {
      return { dir: WORKSPACE_FALLBACK_BACKUPS_DIR, fallbackUsed: true };
    }
  }
  return { dir: BACKUPS_DIR, fallbackUsed: false };
}

export function getBackupsVaultDiagnostics(): BackupsVaultDiagnostics {
  const { dir, fallbackUsed } = getEffectiveBackupsDir();
  const info = inspectBackupsDir(dir);
  const isServerlessRuntime = Boolean(
    process.env.VERCEL || process.env.NOW_REGION || process.env.AWS_LAMBDA_FUNCTION_NAME
  );
  return {
    primaryBackupsDir: BACKUPS_DIR,
    resolvedBackupsDir: dir,
    fallbackUsed,
    dataDir: DATA_DIR,
    cwd: process.cwd(),
    kService: process.env.K_SERVICE?.trim() || null,
    kRevision: process.env.K_REVISION?.trim() || null,
    isServerlessRuntime,
    dirExists: info.dirExists,
    dirReadable: info.dirReadable,
    registryExists: info.registryExists,
    registryCount: info.registryEntries.length,
    diskFileCount: info.diskFiles.length,
    readError: info.readError,
  };
}

export function ensureBackupsDir(): void {
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true, mode: 0o700 });
  }
}

export function resolveSafeBackupPath(filename: string): string | null {
  if (typeof filename !== 'string' || !BACKUP_FILE_RE.test(filename) || filename.includes('..')) {
    return null;
  }
  const { dir } = getEffectiveBackupsDir();
  for (const candidateDir of dir === BACKUPS_DIR ? [BACKUPS_DIR] : [dir, BACKUPS_DIR]) {
    try {
      const resolved = path.resolve(candidateDir, filename);
      if (!resolved.startsWith(candidateDir + path.sep)) continue;
      if (fs.existsSync(resolved)) return resolved;
    } catch {
      // Ignore unreadable candidate directory
    }
  }
  return null;
}

const BACKUP_REGISTRY_FILE = path.resolve(BACKUPS_DIR, 'backup-registry.json');
const BACKUP_REGISTRY_MAX = 40;
let lastAutoHistoryBackupMs = 0;
let autoBackupInFlight = false;

function readBackupRegistry(dirOverride?: string): PlatformBackupRecord[] {
  try {
    const targetDir = dirOverride || getEffectiveBackupsDir().dir;
    const regFile = path.resolve(targetDir, 'backup-registry.json');
    if (!fs.existsSync(regFile)) return [];
    const raw = fs.readFileSync(regFile, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PlatformBackupRecord[]) : [];
  } catch {
    return [];
  }
}

function appendBackupRegistry(entry: PlatformBackupRecord): void {
  try {
    ensureBackupsDir();
    const current = readBackupRegistry().filter((item) => item && item.filename !== entry.filename);
    const next = [entry, ...current]
      .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''))
      .slice(0, BACKUP_REGISTRY_MAX);
    const tmp = `${BACKUP_REGISTRY_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, BACKUP_REGISTRY_FILE);
  } catch (err) {
    console.error('[NAYOPRO-BACKUP] Impossible de mettre à jour backup-registry.json:', err);
  }
}

export function markBackupCloudSynced(filename: string, cloudDocId: string, cloudVerifiedAt: string): PlatformBackupRecord | null {
  try {
    ensureBackupsDir();
    const current = readBackupRegistry();
    let updated: PlatformBackupRecord | null = null;
    const next = current.map((item) => {
      if (item.filename !== filename) return item;
      updated = {
        ...item,
        storageLayer: 'serveur_et_cloud',
        cloudDocId,
        cloudVerifiedAt,
      };
      return updated;
    });
    if (updated) {
      const tmp = `${BACKUP_REGISTRY_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(next, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmp, BACKUP_REGISTRY_FILE);
    }
    return updated;
  } catch {
    return null;
  }
}

function buildSafeParametresSnapshot(cleanState: Record<string, unknown>): Record<string, unknown> {
  const keys = [
    'settings',
    'categoryPricing',
    'subscriptionConfig',
    'paymentNumbers',
    'cielOuvertSchedule',
    'countryRestrictions',
    'siteContent',
    'broadcastSettings',
    'r32Taux',
    'r32PricingRates',
    'r32GlobalMessage',
    'r32BandeAnnonces',
    'r32Slogan',
    'r32MaintenanceStandby',
    'r32PanneauEtat',
    'r32PartenairesConfig',
    'r32InscriptionsConfig',
    'r32AssistantConfig',
  ];
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    if (cleanState[k] !== undefined) {
      out[k] = cleanState[k];
    }
  }
  return out;
}

function getBundledCodeVersionMeta(): BackupCodeVersionMeta {
  const versions = BUNDLED_CODE_VERSION_MANIFEST.versions || [];
  const stable =
    versions.find((v) => v.versionId === BUNDLED_CODE_VERSION_MANIFEST.currentStableVersionId) ||
    versions.find((v) => v.status === 'stable') ||
    versions[0];
  const latest = versions[0];
  return {
    stableVersionId: stable?.versionId || BUNDLED_CODE_VERSION_MANIFEST.currentStableVersionId || 'inconnue',
    stableFileCount: Number(stable?.fileCount || 0),
    stableSha256: String(stable?.manifestSha256 || ''),
    latestVersionId: latest?.versionId,
    latestFileCount: Number(latest?.fileCount || 0),
  };
}

export function createPlatformBackup(reason = 'MANUEL_ADMIN'): PlatformBackupRecord & {
  sanitizedPayload?: Record<string, unknown>;
} {
  ensureBackupsDir();
  const state = getDb();
  const now = new Date();
  const nowIso = now.toISOString();
  const { stamp } = getKinshasaDateTimeParts(now);
  const safeReason = reason.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 28) || 'AUTO';
  const randSuffix = crypto.randomBytes(2).toString('hex');
  const filename = `nayopro-backup-${stamp}-${randSuffix}-${safeReason}.json`;
  const targetPath = path.resolve(BACKUPS_DIR, filename);
  const tmpPath = `${targetPath}.tmp`;
  const triggerMeta = describeBackupTrigger(safeReason);
  const expectedCounts: BackupCategoryCounts = computeRule15BackupCounts(state as unknown as Record<string, unknown>);
  const codeVersionMeta = getBundledCodeVersionMeta();
  const scopesCovered = ['backend', 'parametres', 'code_manifeste'];

  try {
    if (!targetPath.startsWith(BACKUPS_DIR + path.sep)) {
      throw new Error('Chemin de sauvegarde hors du coffre autorisé.');
    }

    // Sécurité Règles 15 & 20 : zéro mot de passe, hash, code secret ni clé API dans la sauvegarde
    const cleanState = stripSecretsDeep(state as unknown as Record<string, unknown>);
    const sensitiveBeforeWrite = findSensitiveKeysDeep(cleanState);
    if (sensitiveBeforeWrite.length > 0) {
      throw new Error(`Clés sensibles détectées avant écriture (${sensitiveBeforeWrite[0]}).`);
    }

    const parametresSnapshot = buildSafeParametresSnapshot(cleanState);
    const payloadToWrite: Record<string, unknown> = {
      ...cleanState,
      _backupMeta: {
        version: 3,
        rule: 'REGLE_15_ET_20',
        createdAt: nowIso,
        type: triggerMeta.type,
        trigger: safeReason,
        triggerLabel: triggerMeta.label,
        timezone: 'Africa/Kinshasa',
        secretsStripped: true,
        counts: expectedCounts,
        scopesCovered,
        parametresKeys: Object.keys(parametresSnapshot),
        codeVersionMeta,
      },
    };

    const serialized = JSON.stringify(payloadToWrite);
    const writtenSha256 = crypto.createHash('sha256').update(serialized, 'utf8').digest('hex');

    fs.writeFileSync(tmpPath, serialized, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, targetPath);

    // Règle d'or #5 : RELECTURE + VÉRIFICATION OBLIGATOIRE avant d'annoncer toute réussite
    if (!fs.existsSync(targetPath)) {
      throw new Error('Fichier introuvable après écriture sur disque.');
    }
    const stat = fs.statSync(targetPath);
    if (stat.size <= 0) {
      throw new Error('Fichier de sauvegarde vide (0 octet) après écriture.');
    }

    const rawReRead = fs.readFileSync(targetPath, 'utf8');
    const reReadSha256 = crypto.createHash('sha256').update(rawReRead, 'utf8').digest('hex');
    if (reReadSha256 !== writtenSha256) {
      const incompleteRec: PlatformBackupRecord = {
        id: filename,
        filename,
        createdAt: nowIso,
        type: triggerMeta.type,
        trigger: safeReason,
        triggerLabel: triggerMeta.label,
        status: 'incomplete',
        failureReason: 'Empreinte SHA-256 différente lors de la relecture sur disque.',
        verified: false,
        sizeBytes: stat.size,
        sha256: reReadSha256,
        secretsStripped: true,
        storageLayer: 'serveur_local',
        counts: expectedCounts,
        scopesCovered,
        codeVersionMeta,
        liveExistenceStatus: 'introuvable_alerte',
        liveExistenceCheckedAt: new Date().toISOString(),
        liveExistenceNote: 'Empreinte SHA-256 divergente à la relecture.',
      };
      appendBackupRegistry(incompleteRec);
      return incompleteRec;
    }

    const parsedReRead = JSON.parse(rawReRead) as Record<string, unknown>;
    const reReadCounts = computeRule15BackupCounts(parsedReRead);
    const sensitiveAfterRead = findSensitiveKeysDeep(parsedReRead);
    const matchCheck = countsMatchExactly(expectedCounts, reReadCounts);

    if (sensitiveAfterRead.length > 0 || !matchCheck.ok) {
      const reasonMsg =
        sensitiveAfterRead.length > 0
          ? `Contrôle sécurité échoué : champ sensible détecté (${sensitiveAfterRead[0]}).`
          : `Vérification post-relecture incomplète : ${matchCheck.diffs.join(' ; ')}.`;
      const incompleteRec: PlatformBackupRecord = {
        id: filename,
        filename,
        createdAt: nowIso,
        type: triggerMeta.type,
        trigger: safeReason,
        triggerLabel: triggerMeta.label,
        status: 'incomplete',
        failureReason: reasonMsg,
        verified: false,
        sizeBytes: stat.size,
        sha256: reReadSha256,
        secretsStripped: sensitiveAfterRead.length === 0,
        storageLayer: 'serveur_local',
        counts: reReadCounts,
        scopesCovered,
        codeVersionMeta,
        liveExistenceStatus: 'introuvable_alerte',
        liveExistenceCheckedAt: new Date().toISOString(),
        liveExistenceNote: reasonMsg,
      };
      appendBackupRegistry(incompleteRec);
      return incompleteRec;
    }

    const verifiedAt = new Date().toISOString();
    const verifiedRecord: PlatformBackupRecord = {
      id: filename,
      filename,
      createdAt: nowIso,
      type: triggerMeta.type,
      trigger: safeReason,
      triggerLabel: triggerMeta.label,
      status: 'reussie',
      verified: true,
      verifiedAt,
      sizeBytes: stat.size,
      sha256: reReadSha256,
      secretsStripped: true,
      storageLayer: 'serveur_local',
      counts: reReadCounts,
      scopesCovered,
      codeVersionMeta,
      liveExistenceStatus: 'verifie_reel',
      liveExistenceCheckedAt: verifiedAt,
      liveExistenceNote: 'Fichier relu et empreinte SHA-256 vérifiée sur le coffre serveur.',
    };
    appendBackupRegistry(verifiedRecord);

    // Rotation des anciens fichiers sur disque (conserve les BACKUP_RETENTION_MAX plus récents)
    const files = fs
      .readdirSync(BACKUPS_DIR)
      .filter((f) => /^nayopro-backup-[a-zA-Z0-9._-]+\.json$/.test(f))
      .map((f) => ({ name: f, mtime: fs.statSync(path.join(BACKUPS_DIR, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime || b.name.localeCompare(a.name));
    for (let i = BACKUP_RETENTION_MAX; i < files.length; i++) {
      try {
        fs.unlinkSync(path.join(BACKUPS_DIR, files[i].name));
      } catch {
        // ignore cleanup errors
      }
    }

    return {
      ...verifiedRecord,
      sanitizedPayload: parsedReRead,
    };
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    const failedRec: PlatformBackupRecord = {
      id: filename,
      filename,
      createdAt: nowIso,
      type: triggerMeta.type,
      trigger: safeReason,
      triggerLabel: triggerMeta.label,
      status: 'echouee',
      failureReason: err instanceof Error ? err.message : 'Erreur inconnue lors de la sauvegarde.',
      verified: false,
      sizeBytes: 0,
      sha256: '',
      secretsStripped: true,
      storageLayer: 'serveur_local',
      counts: expectedCounts,
    };
    appendBackupRegistry(failedRec);
    return failedRec;
  }
}

export function readVerifiedBackupFile(filename: string): {
  ok: boolean;
  record?: PlatformBackupRecord;
  sanitizedPayload?: Record<string, unknown>;
  error?: string;
} {
  const safePath = resolveSafeBackupPath(filename);
  if (!safePath) {
    return { ok: false, error: 'Sauvegarde introuvable dans le coffre serveur.' };
  }
  try {
    const stat = fs.statSync(safePath);
    const raw = fs.readFileSync(safePath, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Structure JSON de sauvegarde invalide.' };
    }
    const cleanPayload = stripSecretsDeep(parsed);
    const counts = computeRule15BackupCounts(cleanPayload);
    const meta = (parsed._backupMeta && typeof parsed._backupMeta === 'object'
      ? parsed._backupMeta
      : {}) as Record<string, unknown>;
    const rawTrigger = String(meta.trigger || meta.reason || 'AUTO');
    const trig = describeBackupTrigger(rawTrigger);
    const sha256 = crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
    const registryMatch = readBackupRegistry(path.dirname(safePath)).find((r) => r.filename === path.basename(safePath));
    if (registryMatch?.sha256 && registryMatch.sha256 !== sha256) {
      return {
        ok: false,
        error: 'Intégrité compromise : empreinte SHA-256 différente du registre. Restauration bloquée (Règle 27).',
      };
    }
    const hasUsers = Array.isArray(cleanPayload.users);
    const record: PlatformBackupRecord = {
      id: path.basename(safePath),
      filename: path.basename(safePath),
      createdAt: String(meta.createdAt || registryMatch?.createdAt || stat.mtime.toISOString()),
      type: registryMatch?.type || trig.type,
      trigger: registryMatch?.trigger || rawTrigger,
      triggerLabel: registryMatch?.triggerLabel || trig.label,
      status: hasUsers ? (registryMatch?.status || 'reussie') : 'incomplete',
      failureReason: hasUsers ? registryMatch?.failureReason : 'Collection membres absente du fichier.',
      verified: hasUsers,
      verifiedAt: registryMatch?.verifiedAt || new Date().toISOString(),
      sizeBytes: stat.size,
      sha256,
      secretsStripped: true,
      storageLayer: registryMatch?.storageLayer || 'serveur_local',
      counts,
      cloudDocId: registryMatch?.cloudDocId,
      cloudVerifiedAt: registryMatch?.cloudVerifiedAt,
    };
    return { ok: true, record, sanitizedPayload: cleanPayload };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Fichier illisible : ${err.message}` : 'Fichier de sauvegarde corrompu.',
    };
  }
}

export function triggerAutomaticBackup(
  trigger: 'AUTO_INSCRIPTION' | 'AUTO_PAIEMENT' | 'AUTO_HISTORIQUE',
  options?: { sync?: boolean }
): PlatformBackupRecord | null {
  if (isInPreviewStore()) return null;
  if (autoBackupInFlight) return null;

  if (trigger === 'AUTO_HISTORIQUE') {
    const nowMs = Date.now();
    if (!options?.sync && nowMs - lastAutoHistoryBackupMs < 8_000) {
      return null;
    }
    lastAutoHistoryBackupMs = nowMs;
  }

  const run = () => {
    if (autoBackupInFlight) return null;
    autoBackupInFlight = true;
    try {
      const rec = createPlatformBackup(trigger);
      if (rec.verified) {
        console.info(
          `[NAYOPRO-BACKUP] ${rec.triggerLabel} vérifiée : ${rec.filename} (${rec.counts.membres} membres, ${rec.counts.paiements} paiements, ${rec.counts.historiques} historiques)`
        );
      } else {
        console.error(`[NAYOPRO-BACKUP] ${rec.triggerLabel} ${rec.status.toUpperCase()} : ${rec.failureReason || 'non vérifiée'}`);
      }
      return rec;
    } finally {
      autoBackupInFlight = false;
    }
  };

  if (options?.sync) {
    return run();
  }
  setImmediate(() => {
    try {
      run();
    } catch (err) {
      console.error('[NAYOPRO-BACKUP] Erreur sauvegarde automatique asynchrone:', err);
    }
  });
  return null;
}

export function listPlatformBackups(): PlatformBackupRecord[] {
  const { dir: effectiveDir } = getEffectiveBackupsDir();
  const inspected = inspectBackupsDir(effectiveDir);
  const registry = inspected.registryEntries;
  const registryByName = new Map<string, PlatformBackupRecord>(
    registry.map((item) => [item.filename, item])
  );

  const diskFilenames = inspected.diskFiles;

  const combined = new Map<string, PlatformBackupRecord>();

  for (const f of diskFilenames) {
    const fullPath = path.join(effectiveDir, f);
    let stat: fs.Stats;
    try {
      stat = fs.statSync(fullPath);
    } catch {
      continue;
    }
    const reg = registryByName.get(f);
    try {
      const raw = fs.readFileSync(fullPath, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const meta = (parsed._backupMeta && typeof parsed._backupMeta === 'object'
        ? parsed._backupMeta
        : {}) as Record<string, unknown>;
      const rawTrigger = String(meta.trigger || meta.reason || reg?.trigger || 'AUTO');
      const trig = describeBackupTrigger(rawTrigger);
      const counts = computeRule15BackupCounts(parsed);
      const hasUsers = Array.isArray(parsed.users);
      const sha256 = crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
      const shaMismatch = Boolean(reg?.sha256 && reg.sha256 !== sha256);
      const checkedAt = new Date().toISOString();
      const metaScopes = Array.isArray(meta.scopesCovered)
        ? meta.scopesCovered.map((s) => String(s))
        : reg?.scopesCovered;
      const metaCode =
        meta.codeVersionMeta && typeof meta.codeVersionMeta === 'object'
          ? (meta.codeVersionMeta as BackupCodeVersionMeta)
          : reg?.codeVersionMeta;

      combined.set(f, {
        id: f,
        filename: f,
        createdAt: String(meta.createdAt || reg?.createdAt || stat.mtime.toISOString()),
        type: reg?.type || trig.type,
        trigger: reg?.trigger || rawTrigger,
        triggerLabel: reg?.triggerLabel || trig.label,
        status: !hasUsers || shaMismatch ? 'incomplete' : reg?.status || 'reussie',
        failureReason: !hasUsers
          ? 'Fichier incomplet (collection membres manquante).'
          : shaMismatch
            ? 'ALERTE : empreinte SHA-256 différente de celle enregistrée lors de la création.'
            : reg?.failureReason,
        verified: hasUsers && !shaMismatch && (reg ? reg.verified : true),
        verifiedAt: reg?.verifiedAt || stat.mtime.toISOString(),
        sizeBytes: stat.size,
        sha256,
        secretsStripped: true,
        storageLayer: reg?.storageLayer || 'serveur_local',
        counts,
        cloudDocId: reg?.cloudDocId,
        cloudVerifiedAt: reg?.cloudVerifiedAt,
        scopesCovered: metaScopes,
        codeVersionMeta: metaCode,
        liveExistenceStatus: !hasUsers || shaMismatch ? 'introuvable_alerte' : 'verifie_reel',
        liveExistenceCheckedAt: checkedAt,
        liveExistenceNote: !hasUsers
          ? 'Collection membres absente lors de la relecture.'
          : shaMismatch
            ? 'Divergence SHA-256 détectée.'
            : 'Fichier présent et relu sur le disque serveur.',
      });
    } catch (err) {
      const trig = describeBackupTrigger(reg?.trigger || 'AUTO');
      combined.set(f, {
        id: f,
        filename: f,
        createdAt: reg?.createdAt || stat.mtime.toISOString(),
        type: reg?.type || trig.type,
        trigger: reg?.trigger || 'AUTO',
        triggerLabel: reg?.triggerLabel || trig.label,
        status: 'echouee',
        failureReason: err instanceof Error ? `Fichier corrompu ou illisible : ${err.message}` : 'Fichier JSON illisible.',
        verified: false,
        sizeBytes: stat.size,
        sha256: '',
        secretsStripped: true,
        storageLayer: 'serveur_local',
        counts: reg?.counts || computeRule15BackupCounts({}),
        liveExistenceStatus: 'introuvable_alerte',
        liveExistenceCheckedAt: new Date().toISOString(),
        liveExistenceNote: 'Fichier JSON corrompu ou illisible sur disque.',
      });
    }
  }

  // Règle 20 #5 : une sauvegarde annoncée dans le registre mais introuvable sur disque DOIT apparaître en alerte, jamais en succès ni masquée silencieusement
  const missingCheckIso = new Date().toISOString();
  for (const reg of registry) {
    if (!combined.has(reg.filename)) {
      if (reg.cloudDocId && (reg.storageLayer === 'serveur_et_cloud' || reg.storageLayer === 'firestore_cloud')) {
        combined.set(reg.filename, {
          ...reg,
          storageLayer: 'firestore_cloud',
          liveExistenceStatus: 'non_verifie',
          liveExistenceCheckedAt: missingCheckIso,
          liveExistenceNote: 'Fichier disque local absent ; vérification Firestore requise.',
        });
      } else {
        combined.set(reg.filename, {
          ...reg,
          status: 'echouee',
          verified: false,
          liveExistenceStatus: 'introuvable_alerte',
          liveExistenceCheckedAt: missingCheckIso,
          failureReason:
            reg.failureReason ||
            'ALERTE : sauvegarde annoncée dans le registre mais fichier introuvable sur le disque serveur.',
          liveExistenceNote: 'Fichier absent du disque serveur (alerte intégrité Règle 20).',
        });
      }
    }
  }

  return Array.from(combined.values())
    .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '') || b.filename.localeCompare(a.filename))
    .slice(0, BACKUP_RETENTION_MAX);
}

export function verifyAllServerBackupsReal(): {
  checkedAtIso: string;
  totalChecked: number;
  verifiedCount: number;
  alertCount: number;
  backups: PlatformBackupRecord[];
} {
  const backups = listPlatformBackups();
  const verifiedCount = backups.filter(
    (b) => b.status === 'reussie' && b.verified && b.liveExistenceStatus === 'verifie_reel'
  ).length;
  const alertCount = backups.filter(
    (b) => b.liveExistenceStatus === 'introuvable_alerte' || b.status !== 'reussie' || !b.verified
  ).length;
  return {
    checkedAtIso: new Date().toISOString(),
    totalChecked: backups.length,
    verifiedCount,
    alertCount,
    backups,
  };
}

// Branchement automatique du déclencheur sur toute modification d'historique (journal Admin & traçabilité)
registerHistoryChangeBackupHook(() => {
  triggerAutomaticBackup('AUTO_HISTORIQUE');
});

export function startDailyBackupScheduler(): void {
  try {
    ensureBackupsDir();
    const existing = listPlatformBackups();
    if (existing.length === 0) {
      const created = createPlatformBackup('STARTUP_INIT');
      console.info(`[NAYOPRO-BACKUP] Sauvegarde initiale (${created.status}) dans ${BACKUPS_DIR}/${created.filename}`);
    }
  } catch (err) {
    console.error('[NAYOPRO-BACKUP] Erreur sauvegarde initiale:', err);
  }
  const timer = setInterval(() => {
    try {
      const { dateKey, hour, minute } = getKinshasaDateTimeParts(new Date());
      if (hour === '03' && minute === '00' && lastDailyBackupDateKey !== dateKey) {
        lastDailyBackupDateKey = dateKey;
        const created = createPlatformBackup('AUTO_03H_KINSHASA');
        console.info(`[NAYOPRO-BACKUP] Sauvegarde quotidienne 03:00 Kinshasa (${created.status}) : ${created.filename}`);
      }
    } catch (err) {
      console.error('[NAYOPRO-BACKUP] Erreur sauvegarde quotidienne:', err);
    }
  }, 60_000);
  if (typeof timer.unref === 'function') timer.unref();
}

export function isRequestAuthenticatedBoss(req: Request): boolean {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const payload = verifySessionToken(authHeader.slice(7).trim());
  if (!payload || payload.isClientPreview || payload.role !== 'ADMIN') return false;
  const db = getDb();
  const user = db.users.find((u) => u.id === payload.sub && u.role === 'ADMIN');
  if (!user || !isBossUserIdentity(user)) return false;
  if (user.suspended) {
    user.suspended = false;
    saveDatabase(db);
  }
  whitelistBossIp(getClientIp(req), db);
  return true;
}

export function prunePlanetarySecurity(now = Date.now()): void {
  while (planetaryAttackEvents.length > 0 && now - planetaryAttackEvents[0].ts > PLANETARY_EVENT_TTL_MS) {
    planetaryAttackEvents.shift();
  }
  if (planetaryAttackEvents.length > 400) {
    planetaryAttackEvents.splice(0, planetaryAttackEvents.length - 400);
  }
  for (const [ip, rec] of planetaryBlockedIps.entries()) {
    if (isBossWhitelistedIp(ip) || (rec.blockedUntil <= now && now - rec.updatedAt > PLANETARY_BAN_24H_MS)) {
      planetaryBlockedIps.delete(ip);
    }
  }
}

export function recordPlanetaryAttack(req: Request, reason: string, severe = false): void {
  if (isRequestAuthenticatedBoss(req)) return;
  const now = Date.now();
  const ip = getClientIp(req);
  if (isBossWhitelistedIp(ip)) return;
  prunePlanetarySecurity(now);
  const country = detectCountryHeaderSync(req);
  const reqPath = String(req.originalUrl || req.path || '').slice(0, 180);

  planetaryAttackEvents.push({ ts: now, ip, country, path: reqPath, reason });

  const prev = planetaryBlockedIps.get(ip);
  const nextStrikes = (prev && now - prev.updatedAt <= PLANETARY_BAN_24H_MS ? prev.strikes : 0) + 1;
  let blockedUntil = prev?.blockedUntil || 0;
  if (nextStrikes >= 5) {
    blockedUntil = now + PLANETARY_BAN_24H_MS;
  } else if (severe || nextStrikes >= 3) {
    blockedUntil = Math.max(blockedUntil, now + PLANETARY_BAN_30M_MS);
  }
  planetaryBlockedIps.set(ip, {
    blockedUntil,
    strikes: nextStrikes,
    country,
    lastReason: reason,
    updatedAt: now,
  });

  const recentWindow = planetaryAttackEvents.filter((e) => now - e.ts <= PLANETARY_COORDINATED_WINDOW_MS);
  const distinctCountries = new Set(recentWindow.map((e) => e.country).filter((c) => c && c !== 'GLOBAL'));
  if ((distinctCountries.size >= 3 || recentWindow.length >= 12) && now - planetaryShieldState.lastGlobalShieldAlertAt > 60_000) {
    planetaryShieldState.globalShieldUntil = Math.max(
      planetaryShieldState.globalShieldUntil,
      now + PLANETARY_GLOBAL_SHIELD_MS
    );
    planetaryShieldState.lastGlobalShieldAlertAt = now;
    const countryList = Array.from(distinctCountries).join(', ') || 'multi-IP';
    addAdminLog(
      'ALERTE MONDIALE : Attaque coordonnée multi-pays bloquée',
      `Pays détectés : ${countryList} (${recentWindow.length} événements / 2 min)`,
      'Bouclier Planétaire NAYO PRO',
      ip
    );
    recordPatronSecurityAlert({
      actorName: `Attaque coordonnée (${countryList})`,
      actorRoleCode: 'THREAT',
      attemptedAction: `Bouclier mondial activé 10 min suite à ${recentWindow.length} attaques (${reason})`,
    });
    emitBossRealtimeAlert({
      type: 'COORDINATED_ATTACK',
      severity: 'CRITICAL',
      title: `Attaque coordonnée multi-pays (${countryList})`,
      message: `${recentWindow.length} événements suspects détectés en 2 minutes. Bouclier mondial activé 10 min.`,
      ip,
      country: countryList,
      device: formatDeviceLabel(req),
    });
  }
}

function hasDangerousObjectKeys(val: unknown, depth = 0): boolean {
  if (!val || typeof val !== 'object' || depth > 5) return false;
  if (Array.isArray(val)) {
    for (let i = 0; i < Math.min(val.length, 50); i++) {
      if (hasDangerousObjectKeys(val[i], depth + 1)) return true;
    }
    return false;
  }
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype' || k.startsWith('$')) {
      return true;
    }
    if (hasDangerousObjectKeys(v, depth + 1)) return true;
  }
  return false;
}

function hasDangerousUrlPayload(rawUrl: string): boolean {
  if (!rawUrl) return false;
  let decoded = rawUrl;
  try {
    decoded = decodeURIComponent(rawUrl);
  } catch {
    decoded = rawUrl;
  }
  return (
    /<script[\s>]|javascript:|vbscript:|data:text\/html/i.test(decoded) ||
    /\.\.\/|\.\.\\/.test(decoded) ||
    /(\bunion\b\s+\bselect\b|\bdrop\b\s+\btable\b|'\s*or\s*'?\d+'?\s*=\s*'?\d+|;\s*delete\s+from\s+)/i.test(decoded)
  );
}

export function planetarySecurityMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (req.path.startsWith('/admin/media/upload') || req.path.startsWith('/media/upload')) {
    next();
    return;
  }
  if (isRequestAuthenticatedBoss(req)) {
    next();
    return;
  }
  const now = Date.now();
  const ip = getClientIp(req);
  if (isBossWhitelistedIp(ip)) {
    planetaryBlockedIps.delete(ip);
    next();
    return;
  }
  prunePlanetarySecurity(now);
  const country = detectCountryHeaderSync(req);

  const isBossFlow = isBossAuthFlowRequest(req);
  const ban = planetaryBlockedIps.get(ip);
  if (ban && ban.blockedUntil > now && !isBossFlow) {
    const retrySec = Math.max(60, Math.ceil((ban.blockedUntil - now) / 1000));
    res.setHeader('Retry-After', String(retrySec));
    res.status(403).json({
      error: 'Accès bloqué par le bouclier de sécurité mondial NAYO PRO.',
      code: 'PLANETARY_IP_BLOCKED',
      country,
    });
    return;
  }

  if (hasDangerousUrlPayload(req.originalUrl || req.url || '')) {
    recordPlanetaryAttack(req, 'Charge malveillante URL (XSS/SQLi/Traversal)', true);
    res.status(403).json({
      error: 'Requête bloquée par le bouclier de sécurité mondial NAYO PRO.',
      code: 'PLANETARY_ATTACK_BLOCKED',
      country,
    });
    return;
  }

  if (
    req.body &&
    typeof req.body === 'object' &&
    !Buffer.isBuffer(req.body) &&
    req.path !== '/stripe/webhook' &&
    hasDangerousObjectKeys(req.body)
  ) {
    recordPlanetaryAttack(req, 'Injection NoSQL ou prototype pollution détectée', true);
    res.status(403).json({
      error: 'Requête bloquée par le bouclier de sécurité mondial NAYO PRO.',
      code: 'PLANETARY_INJECTION_BLOCKED',
      country,
    });
    return;
  }

  next();
}

export function apiRateLimiter(req: Request, res: Response, next: NextFunction): void {
  if (req.path.startsWith('/admin/media/upload') || isRequestAuthenticatedBoss(req)) {
    next();
    return;
  }
  const ip = getClientIp(req);
  if (isBossWhitelistedIp(ip) || isBossAuthFlowRequest(req)) {
    next();
    return;
  }
  const now = Date.now();
  pruneRateBuckets(apiRequestBuckets, now);
  const bucket = apiRequestBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    apiRequestBuckets.set(ip, { count: 1, resetAt: now + API_WINDOW_MS });
    next();
    return;
  }
  if (bucket.count >= API_MAX_REQUESTS) {
    res.status(429).json({ error: 'Trop de requêtes. Veuillez patienter un instant.' });
    return;
  }
  bucket.count += 1;
  next();
}

export function resolveTrustedPublicOrigin(req: Request): string {
  const configuredAppUrl = process.env.APP_URL?.trim();
  if (configuredAppUrl && /^https?:\/\/[^\s<>"']+$/i.test(configuredAppUrl)) {
    return configuredAppUrl.replace(/\/+$/, '');
  }
  const rawHost = String((req.headers['x-forwarded-host'] as string | undefined) || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!/^[a-z0-9.-]+(:\d+)?$/.test(rawHost)) {
    return '';
  }
  const hostnameOnly = rawHost.split(':')[0];
  const extraHost = process.env.APP_HOST?.trim().toLowerCase();
  const isTrustedHost =
    hostnameOnly === 'localhost' ||
    hostnameOnly === '127.0.0.1' ||
    hostnameOnly === 'nayo.pro' ||
    hostnameOnly.endsWith('.nayo.pro') ||
    hostnameOnly === 'nayopro.pro' ||
    hostnameOnly.endsWith('.nayopro.pro') ||
    hostnameOnly.endsWith('.run.app') ||
    Boolean(extraHost && hostnameOnly === extraHost);
  if (!isTrustedHost) {
    return '';
  }
  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const proto = protoHeader === 'http' && (hostnameOnly === 'localhost' || hostnameOnly === '127.0.0.1') ? 'http' : 'https';
  return `${proto}://${rawHost}`;
}

export function sanitizeText(val: unknown, maxLen = 400): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

export function isSafeAttachmentDataUrl(val: unknown): string | undefined {
  if (typeof val !== 'string' || !val) return undefined;
  const trimmed = val.trim();
  if (trimmed.length > 4_000_000) return undefined;
  if (
    /^data:image\/(png|jpeg|jpg|pjpeg|webp|gif|bmp|avif|heic|heif)(?:;[^;,]+)*;base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed) ||
    /^data:application\/pdf(?:;[^;,]+)*;base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)
  ) {
    return trimmed.replace(/\s+/g, '');
  }
  return undefined;
}

export function isAttachmentOverSizeLimit(val: unknown): boolean {
  return typeof val === 'string' && val.trim().startsWith('data:') && val.trim().length > 4_000_000;
}

export function isSafeMediaDataUrl(val: unknown): string | undefined {
  const imgOrPdf = isSafeAttachmentDataUrl(val);
  if (imgOrPdf) return imgOrPdf;
  if (typeof val !== 'string' || !val) return undefined;
  const trimmed = val.trim();
  if (trimmed.length > 5_200_000) return undefined;
  if (
    /^data:video\/(mp4|webm|quicktime);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) ||
    /^data:audio\/(mpeg|mp3|wav|x-wav|ogg|webm|mp4|x-m4a|aac);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)
  ) {
    return trimmed;
  }
  return undefined;
}

export function isSafeRemoteMediaUrl(val: unknown): string | undefined {
  if (typeof val !== 'string' || !val) return undefined;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 2048) return undefined;
  if (/^https:\/\/[^\s<>"']+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^\/media\/panneau_publicitaire\/[a-zA-Z0-9._-]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^\/src\/assets\/images\/[a-zA-Z0-9._-]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/media\/panneau_publicitaire\/[a-zA-Z0-9._-]+$/i.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

export function escapeHtmlSafe(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const empAttempt = extractEmployeeTokenFromReq(req);
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      if (empAttempt) {
        recordPatronSecurityAlert({
          actorName: empAttempt.dossierId,
          actorRoleCode: empAttempt.roleCode,
          accessCode: empAttempt.accessCode,
          attemptedAction: `Tentative d'accès route protégée ${req.method} ${req.path}`,
        });
        res.status(403).json({ error: 'VUE BOSS - NON AUTORISÉE', code: 'BOSS_VIEW_FORBIDDEN' });
        return;
      }
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const empDirect = verifyEmployeeToken(token);
    if (empDirect) {
      recordPatronSecurityAlert({
        actorName: empDirect.dossierId,
        actorRoleCode: empDirect.roleCode,
        accessCode: empDirect.accessCode,
        attemptedAction: `Tentative d'accès non autorisé route ${req.method} ${req.path}`,
      });
      res.status(403).json({ error: 'VUE BOSS - NON AUTORISÉE', code: 'BOSS_VIEW_FORBIDDEN' });
      return;
    }
    const payload = verifySessionToken(token);
    if (!payload) {
      const staleAdminToken = isStaleAdminTokenShape(token);
      if (!staleAdminToken && (req.path.startsWith('/admin') || req.originalUrl.startsWith('/api/admin'))) {
        recordPlanetaryAttack(req, 'Jeton Admin falsifié ou invalide', false);
        emitBossRealtimeAlert({
          type: 'ADMIN_URL_ATTACK',
          severity: 'CRITICAL',
          title: 'Tentative d’accès Admin avec jeton invalide',
          message: `Requête ${req.method} ${req.originalUrl || req.path} rejetée.`,
          ip: getClientIp(req),
          country: detectCountryHeaderSync(req),
          device: formatDeviceLabel(req),
        });
      }
      res.status(401).json({ error: 'Session expirée ou invalide. Veuillez vous reconnecter.' });
      return;
    }
    if (payload.isClientPreview) {
      const previewState = resolvePreviewSandbox(payload);
      if (!previewState) {
        res.status(401).json({ error: 'Session Aperçu Client expirée ou révoquée.' });
        return;
      }
      const previewUser = previewState.users.find((u) => u.id === CLIENT_PREVIEW_USER_ID && !u.suspended);
      if (!previewUser) {
        res.status(401).json({ error: 'Compte Aperçu Client introuvable.' });
        return;
      }
      previewUser.lastActiveAt = new Date().toISOString();
      req.authUser = { id: previewUser.id, role: 'CLIENT', jti: payload.jti, isClientPreview: true };
      runInPreviewStore(previewState, () => next());
      return;
    }
    const db = getDb();
    let user = db.users.find((u) => u.id === payload.sub);
    if (!user && payload.role !== 'ADMIN') {
      const hydrated = await hydrateAuthenticatedMemberFromFirestore(payload.sub, db);
      if (hydrated.status === 'FOUND') {
        user = hydrated.user;
      } else if (hydrated.status === 'UNAVAILABLE') {
        res.status(503).json({
          error: 'Vérification de session momentanément indisponible. Réessayez dans un instant.',
          code: 'SESSION_BACKEND_UNAVAILABLE',
        });
        return;
      }
    }
    if (!user) {
      res.status(401).json({ error: 'Session invalide ou expirée. Veuillez vous reconnecter.' });
      return;
    }
    const isBossCaller = user.role === 'ADMIN' && isBossUserIdentity(user);
    if (user.suspended) {
      if (isBossCaller) {
        user.suspended = false;
        saveDatabase(db);
      } else {
        res.status(403).json({
          error: 'Compte Bloqué - Tentative de fraude',
          code: 'ACCOUNT_BLOCKED_FRAUD',
        });
        return;
      }
    }
    if ((payload.v ?? 1) !== getUserSessionVersion(user)) {
      if (payload.jti) adminSessionActivity.delete(payload.jti);
      res.status(401).json({ error: 'Session révoquée ou expirée. Veuillez vous reconnecter.' });
      return;
    }
    const now = Date.now();
    if (payload.role === 'ADMIN' && user.role === 'ADMIN') {
      if (
        payload.jti &&
        Array.isArray(db.revokedAdminJtis) &&
        db.revokedAdminJtis.some((entry) => entry && entry.jti === payload.jti && entry.exp > now)
      ) {
        adminSessionActivity.delete(payload.jti);
        res.status(401).json({ error: 'Session révoquée ou expirée. Veuillez vous reconnecter.' });
        return;
      }
      const lastActivity = (payload.jti ? adminSessionActivity.get(payload.jti) : undefined) ?? payload.iat;
      if (!lastActivity || now - lastActivity > ADMIN_IDLE_TIMEOUT_MS) {
        if (payload.jti) adminSessionActivity.delete(payload.jti);
        res.status(401).json({ error: "Session administrateur expirée après 24 heures d'inactivité." });
        return;
      }
      if (payload.jti) {
        adminSessionActivity.set(payload.jti, now);
      }
      if (!payload.iat || now - payload.iat >= 60_000) {
        const refreshedToken = signSessionToken(user.id, 'ADMIN', getUserSessionVersion(user), {
          jti: payload.jti,
          ttlMs: ADMIN_IDLE_TIMEOUT_MS,
          originIat: typeof payload.originIat === 'number' ? payload.originIat : (payload.iat || now),
        });
        res.setHeader('X-Admin-Session-Token', refreshedToken);
        res.setHeader('Access-Control-Expose-Headers', 'X-Admin-Session-Token, X-Member-Session-Token');
      }
    } else if (user.role !== 'ADMIN') {
      const sessionOriginAt =
        typeof payload.originIat === 'number' && Number.isFinite(payload.originIat)
          ? payload.originIat
          : payload.iat || now;
      if (now - sessionOriginAt > MEMBER_MAX_SESSION_AGE_MS) {
        res.status(401).json({ error: 'Session expirée après 7 jours. Veuillez vous reconnecter.' });
        return;
      }
      const remainingMaxMs = Math.max(0, sessionOriginAt + MEMBER_MAX_SESSION_AGE_MS - now);
      if (remainingMaxMs > 60_000 && (!payload.iat || now - payload.iat >= 5 * 60 * 1000)) {
        const refreshedMemberToken = signSessionToken(user.id, user.role, getUserSessionVersion(user), {
          jti: payload.jti,
          ttlMs: Math.min(TOKEN_TTL_MS, remainingMaxMs),
          originIat: sessionOriginAt,
        });
        res.setHeader('X-Member-Session-Token', refreshedMemberToken);
        res.setHeader('Access-Control-Expose-Headers', 'X-Admin-Session-Token, X-Member-Session-Token');
      }
    }
    if (isBossCaller) {
      whitelistBossIp(getClientIp(req), db);
    }
    user.lastActiveAt = new Date().toISOString();
    user.warned55At = null;
    req.authUser = {
      id: user.id,
      role: user.role,
      email: user.email,
      isBoss: isBossCaller,
      jti: payload.jti,
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const ip = getClientIp(req);
    const wantsAdminOnly = roles.length === 1 && roles[0] === 'ADMIN';

    if (!req.authUser || !roles.includes(req.authUser.role)) {
      if (wantsAdminOnly && !isBossWhitelistedIp(ip)) {
        recordPlanetaryAttack(req, `Tentative d'accès Admin par compte ${req.authUser?.role || 'GUEST'}`, false);
        recordPatronSecurityAlert({
          actorName: req.authUser?.email || req.authUser?.id || 'Visiteur non autorisé',
          actorRoleCode: req.authUser?.role || 'GUEST',
          attemptedAction: `Accès Admin refusé (${req.method} ${req.path}) depuis IP ${ip} (${detectCountryHeaderSync(req)})`,
        });
        const isMutating = req.method !== 'GET' && req.method !== 'HEAD';
        emitBossRealtimeAlert({
          type: isMutating ? 'UNAUTHORIZED_MODIFICATION' : 'ADMIN_URL_ATTACK',
          severity: 'CRITICAL',
          title: isMutating
            ? 'Tentative de modification réservée au Boss'
            : 'Tentative d’accès non autorisé à l’Admin',
          message: `Compte ${req.authUser?.email || req.authUser?.role || 'inconnu'} a tenté ${req.method} ${req.originalUrl || req.path}.`,
          ip,
          country: detectCountryHeaderSync(req),
          device: formatDeviceLabel(req),
        });
      }
      res.status(403).json({
        error: wantsAdminOnly ? 'Accès non autorisé.' : 'Accès refusé pour votre rôle.',
      });
      return;
    }
    if (req.authUser.isClientPreview && (!roles.includes('CLIENT') || roles.includes('ADMIN'))) {
      res.status(403).json({ error: 'Action désactivée en mode Aperçu Client.' });
      return;
    }
    if (wantsAdminOnly) {
      if (req.authUser.isClientPreview) {
        res.status(403).json({ error: 'Accès non autorisé.' });
        return;
      }
      const db = getDb();
      const adminUser = db.users.find(
        (u) => u.id === req.authUser!.id && u.role === 'ADMIN'
      );
      if (!adminUser || !isBossUserIdentity(adminUser)) {
        if (!isBossWhitelistedIp(ip)) {
          recordPlanetaryAttack(req, `Tentative d'usurpation Boss (${adminUser?.email || req.authUser.email || req.authUser.id})`, true);
        }
        recordPatronSecurityAlert({
          actorName: adminUser?.email || req.authUser.email || req.authUser.id,
          actorRoleCode: adminUser?.role || req.authUser.role,
          attemptedAction: `Tentative d'usurpation Admin (${req.method} ${req.path}) depuis IP ${ip} (${detectCountryHeaderSync(req)})`,
        });
        const isMutating = req.method !== 'GET' && req.method !== 'HEAD';
        emitBossRealtimeAlert({
          type: isMutating ? 'UNAUTHORIZED_MODIFICATION' : 'ADMIN_URL_ATTACK',
          severity: 'CRITICAL',
          title: isMutating
            ? 'Tentative de modification réservée au Boss'
            : 'Tentative d’usurpation d’accès Boss',
          message: `Compte ${adminUser?.email || req.authUser.email || req.authUser.id} a tenté ${req.method} ${req.originalUrl || req.path}.`,
          ip,
          country: detectCountryHeaderSync(req),
          device: formatDeviceLabel(req),
        });
        res.status(403).json({
          error: 'Accès non autorisé.',
        });
        return;
      }
      if (adminUser.suspended) {
        adminUser.suspended = false;
        saveDatabase(db);
      }
    }
    next();
  };
}

export async function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const payload = verifySessionToken(authHeader.slice(7).trim());
      if (payload) {
        if (payload.isClientPreview) {
          const previewState = resolvePreviewSandbox(payload);
          if (previewState) {
            const previewUser = previewState.users.find((u) => u.id === CLIENT_PREVIEW_USER_ID && !u.suspended);
            if (previewUser) {
              req.authUser = { id: previewUser.id, role: 'CLIENT', jti: payload.jti, isClientPreview: true };
              runInPreviewStore(previewState, () => next());
              return;
            }
          }
          next();
          return;
        }
        const db = getDb();
        let user = db.users.find((u) => u.id === payload.sub && !u.suspended);
        if (!user && payload.role !== 'ADMIN') {
          const hydrated = await hydrateAuthenticatedMemberFromFirestore(payload.sub, db);
          if (hydrated.status === 'FOUND' && !hydrated.user.suspended) {
            user = hydrated.user;
          }
        }
        if (user && (payload.v ?? 1) === getUserSessionVersion(user)) {
          req.authUser = {
            id: user.id,
            role: user.role,
            email: user.email,
            isBoss: user.role === 'ADMIN' && isBossUserIdentity(user),
            jti: payload.jti,
          };
        }
      }
    }
    next();
  } catch {
    next();
  }
}

export function isPhoneBlocked(state: DatabaseState, normalizedPhone: string): boolean {
  if (!normalizedPhone) return false;
  if ((state.blockedPhones || []).some((bp) => normalizeKinshasaPhone(bp) === normalizedPhone)) {
    return true;
  }
  return state.users.some((u) => u.suspended && !u.inactiveCleanedAt && normalizeKinshasaPhone(u.phone) === normalizedPhone);
}

export async function sendResendEmail(to: string, subject: string, html: string): Promise<boolean> {
  const resendKey = getResolvedResendApiKey();
  if (!resendKey) return false;
  try {
    const fromEmail = getResolvedResendFromEmail();
    const resMail = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: fromEmail, to: [to], subject, html }),
    });
    return resMail.ok;
  } catch {
    return false;
  }
}

export function getAdminNotificationChannelsConfig(state?: DatabaseState): AdminNotificationChannelsConfig {
  const emailConfigured = Boolean(getResolvedResendApiKey(state));
  const waToken = process.env.WHATSAPP_API_TOKEN?.trim();
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const waTarget = process.env.ADMIN_NOTIFICATION_WHATSAPP?.trim();
  const whatsappConfigured = Boolean(waToken && waPhoneId && waTarget);
  const email = getEffectiveFounderEmail(state);
  const [localPart, domainPart] = email.split('@');
  const maskedLocal =
    localPart && localPart.length > 2
      ? `${localPart.slice(0, 2)}***${localPart.slice(-1)}`
      : '***';
  return {
    emailConfigured,
    whatsappConfigured,
    founderEmailMasked: domainPart ? `${maskedLocal}@${domainPart}` : undefined,
    whatsappTargetConfigured: Boolean(waTarget),
  };
}

export async function sendAdminWhatsappAlert(messageBody: string): Promise<AdminNotificationChannelStatus> {
  const token = process.env.WHATSAPP_API_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const adminWaRaw = process.env.ADMIN_NOTIFICATION_WHATSAPP?.trim();
  if (!token || !phoneNumberId || !adminWaRaw) {
    return 'not_configured';
  }
  const toDigits = normalizeKinshasaPhone(adminWaRaw).replace(/[^\d]/g, '');
  if (toDigits.length < 8) {
    return 'not_configured';
  }
  try {
    const resWa = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: toDigits,
        type: 'text',
        text: {
          preview_url: false,
          body: messageBody.slice(0, 1500),
        },
      }),
    });
    return resWa.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}

export function notifyAdminClientEvent(
  state: DatabaseState,
  opts: {
    type: AdminNotificationType;
    title: string;
    summary: string;
    clientName: string;
    clientPhone?: string;
    commune?: string;
    refCode?: string;
    targetMenu: AdminNotificationTargetMenu;
    dedupeKey?: string;
    emailSubject?: string;
    emailHtml?: string;
    whatsappText?: string;
  }
): AdminNotificationItem {
  if (!Array.isArray(state.adminNotifications)) {
    state.adminNotifications = [];
  }
  const dedupeKey = opts.dedupeKey ? opts.dedupeKey.slice(0, 120) : undefined;
  if (dedupeKey) {
    const tenMinAgo = Date.now() - 10 * 60 * 1000;
    const existing = state.adminNotifications.find(
      (n) => n.dedupeKey === dedupeKey && Date.parse(n.createdAt) >= tenMinAgo
    );
    if (existing) {
      return existing;
    }
  }
  const channelsCfg = getAdminNotificationChannelsConfig(state);
  const notif: AdminNotificationItem = {
    id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    type: opts.type,
    ...(dedupeKey ? { dedupeKey } : {}),
    title: opts.title.slice(0, 140),
    summary: opts.summary.slice(0, 320),
    clientName: opts.clientName.slice(0, 120),
    clientPhone: opts.clientPhone ? opts.clientPhone.slice(0, 40) : undefined,
    commune: opts.commune ? opts.commune.slice(0, 80) : undefined,
    refCode: opts.refCode ? opts.refCode.slice(0, 60) : undefined,
    targetMenu: opts.targetMenu,
    read: false,
    channels: {
      inApp: true,
      email: channelsCfg.emailConfigured ? 'pending' : 'not_configured',
      whatsapp: channelsCfg.whatsappConfigured ? 'pending' : 'not_configured',
    },
    createdAt: new Date().toISOString(),
  };
  state.adminNotifications.unshift(notif);
  if (state.adminNotifications.length > 200) {
    state.adminNotifications = state.adminNotifications.slice(0, 200);
  }

  if (!isInPreviewStore()) {
    const founderEmail = getEffectiveFounderEmail(state);
    if (channelsCfg.emailConfigured) {
      const subject = opts.emailSubject || `[NAYOpro] ${opts.title}`;
      const html =
        opts.emailHtml ||
        `<p><strong>${escapeHtmlSafe(opts.title)}</strong></p><p>${escapeHtmlSafe(opts.summary)}</p><p>Client : ${escapeHtmlSafe(opts.clientName)}${opts.clientPhone ? ` · WhatsApp : ${escapeHtmlSafe(opts.clientPhone)}` : ''}${opts.commune ? ` · Commune : ${escapeHtmlSafe(opts.commune)}` : ''}</p>`;
      void sendResendEmail(founderEmail, subject, html).then((ok) => {
        notif.channels.email = ok ? 'sent' : 'failed';
        saveDatabase(state);
      });
    }
    if (channelsCfg.whatsappConfigured) {
      const waText =
        opts.whatsappText ||
        `NAYOpro Admin — ${opts.title}\n${opts.summary}\nClient : ${opts.clientName}${opts.clientPhone ? ` (${opts.clientPhone})` : ''}${opts.commune ? ` · ${opts.commune}` : ''}`;
      void sendAdminWhatsappAlert(waText).then((waStatus) => {
        notif.channels.whatsapp = waStatus;
        saveDatabase(state);
      });
    }
  }

  return notif;
}

export function autoPauseOnThreeReports(
  state: DatabaseState,
  opts: {
    targetType: ReportItem['targetType'];
    targetId: string;
    reportedUser?: DatabaseState['users'][number];
    provider?: ExpertProfile;
    ad?: BillboardAd;
    espacePost?: EspacePost;
  }
): boolean {
  const { targetType, targetId, reportedUser, provider, ad, espacePost } = opts;
  const openMatching = state.reports.filter((r) => {
    if (r.status !== 'Ouvert') return false;
    if (targetType === 'ad' && r.targetType === 'ad' && r.targetId === targetId) return true;
    if (targetType === 'espace' && r.targetType === 'espace' && r.targetId === targetId) return true;
    if (reportedUser && r.reportedUserId === reportedUser.id) return true;
    if (provider && r.providerId === provider.id) return true;
    return Boolean(targetId && r.targetId === targetId);
  });
  const distinctReporters = new Set(
    openMatching
      .map((r) => r.reporterUserId)
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
  );
  if (distinctReporters.size < 3) return false;

  if (ad && ad.status === 'ACTIVE') {
    ad.status = 'EN PAUSE';
    ad.reportsCount = distinctReporters.size;
  }
  if (espacePost && !espacePost.hidden) {
    espacePost.hidden = true;
  }
  const label = ad?.title || espacePost?.title || reportedUser?.name || provider?.name || targetId;
  addAdminLog('Revue Urgente Automatique (3 signalements distincts)', `${targetType.toUpperCase()} — ${label}`);
  recordTraceability({
    category: 'BLOCAGE',
    actorName: 'Sécurité Automatique NAYOpro',
    actorMatricule: 'SYSTEM-3-REPORTS',
    targetName: label,
    targetMatricule: reportedUser?.matricule || provider?.matricule || targetId,
    summary: `Alerte modération automatique après ${distinctReporters.size} signalements distincts (mise en pause préventive du contenu).`,
    refCode: targetId,
  });
  return true;
}

export function blockUserAndRecordFraud(
  db: DatabaseState,
  user: DatabaseState['users'][number],
  provider: ExpertProfile | null | undefined,
  opts: {
    operator: string;
    transactionRef: string;
    paidAmountCdf?: number;
    recipientPhone?: string;
    reasonCode: FraudReasonCode;
    detail: string;
  }
): BlockedAttemptRecord {
  const normPhone = normalizeKinshasaPhone(user.phone);
  user.suspended = true;
  if (!Array.isArray(db.blockedPhones)) db.blockedPhones = [];
  if (normPhone && !db.blockedPhones.includes(normPhone)) {
    db.blockedPhones.unshift(normPhone);
  }
  if (provider) {
    provider.subscriptionStatus = 'SUSPENDU';
    provider.dispoNow = false;
    for (const a of db.billboardAds) {
      if (a.providerId === provider.id && a.status === 'ACTIVE') {
        a.status = 'SUSPENDUE';
      }
    }
  }
  const attempt: BlockedAttemptRecord = {
    id: `blk-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    userId: user.id,
    userName: user.name,
    userPhone: user.phone,
    accountCategory: provider?.accountCategory,
    operator: opts.operator,
    transactionRef: opts.transactionRef,
    paidAmountCdf: opts.paidAmountCdf,
    recipientPhone: opts.recipientPhone,
    reasonCode: opts.reasonCode,
    detail: opts.detail,
    reviewed: false,
    createdAt: new Date().toISOString(),
  };
  if (!Array.isArray(db.blockedAttempts)) {
    db.blockedAttempts = [];
  }
  db.blockedAttempts.unshift(attempt);
  if (db.blockedAttempts.length > 300) {
    db.blockedAttempts = db.blockedAttempts.slice(0, 300);
  }

  addAdminLog(
    'ALERTE SÉCURITÉ - TENTATIVE DE PIRATAGE',
    `Nom : ${user.name} - Numéro : ${user.phone} - Date : ${new Date().toLocaleString('fr-FR')} - Ce qu'il a essayé : ${opts.detail}`
  );
  recordTraceability({
    category: 'BLOCAGE',
    actorUserId: user.id,
    actorName: user.name,
    actorMatricule: user.matricule,
    actorPhone: user.phone,
    targetName: provider?.name || user.name,
    targetMatricule: provider?.matricule || user.matricule,
    summary: `Compte bloqué définitivement pour tentative de fraude (${opts.reasonCode}) : ${opts.detail}`,
    refCode: opts.transactionRef,
  });
  saveDatabase();
  return attempt;
}

const ipCountryCache = new Map<string, { code: string; expiresAt: number }>();

const isPrivateOrLocalIp = (ip: string): boolean => {
  const clean = ip.replace(/^::ffff:/, '').trim();
  if (!clean || clean === '127.0.0.1' || clean === '::1' || clean === 'localhost') return true;
  if (clean.startsWith('10.') || clean.startsWith('192.168.') || clean.startsWith('169.254.')) return true;
  const m172 = clean.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  return false;
};

export const detectCountryFromRequest = async (
  req: Request
): Promise<{ code: string; detectedFrom: string }> => {
  const headerCandidates: Array<[string, string | string[] | undefined]> = [
    ['cf-ipcountry', req.headers['cf-ipcountry']],
    ['x-vercel-ip-country', req.headers['x-vercel-ip-country']],
    ['x-appengine-country', req.headers['x-appengine-country']],
    ['x-geo-country', req.headers['x-geo-country']],
    ['x-country-code', req.headers['x-country-code']],
  ];
  for (const [headerName, rawVal] of headerCandidates) {
    const val = (Array.isArray(rawVal) ? rawVal[0] : rawVal || '').trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(val) && val !== 'XX' && val !== 'T1') {
      return { code: val, detectedFrom: headerName };
    }
  }

  const fwd = req.headers['x-forwarded-for'];
  const rawIp = (Array.isArray(fwd) ? fwd[0] : fwd || req.ip || req.socket?.remoteAddress || '')
    .split(',')[0]
    .trim()
    .replace(/^::ffff:/, '');

  if (!rawIp || isPrivateOrLocalIp(rawIp)) {
    return { code: 'CD', detectedFrom: 'local-default' };
  }

  const cached = ipCountryCache.get(rawIp);
  if (cached && cached.expiresAt > Date.now()) {
    return { code: cached.code, detectedFrom: 'ip-cache' };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const geoRes = await fetch(`https://ipapi.co/${encodeURIComponent(rawIp)}/country/`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'NAYOpro-GeoGuard/1.0' },
    });
    clearTimeout(timer);
    if (geoRes.ok) {
      const text = (await geoRes.text()).trim().toUpperCase();
      if (/^[A-Z]{2}$/.test(text) && text !== 'XX') {
        ipCountryCache.set(rawIp, { code: text, expiresAt: Date.now() + 60 * 60 * 1000 });
        return { code: text, detectedFrom: 'ip-lookup' };
      }
    }
  } catch {
    // ignore timeout/network failure and fall back cleanly
  }

  return { code: 'CD', detectedFrom: 'fallback-default' };
};

export const buildCountryRestrictionPayload = (
  raw: Record<string, CountryRestrictionStatus> | undefined
) => {
  const countryStatuses = normalizeCountryRestrictions(raw);
  const blockedCountryCodes = Object.entries(countryStatuses)
    .filter(([, st]) => st === 'BLOCKED_TOTAL')
    .map(([code]) => code);
  const viewOnlyCountryCodes = Object.entries(countryStatuses)
    .filter(([, st]) => st === 'VIEW_ONLY')
    .map(([code]) => code);
  return { countryStatuses, blockedCountryCodes, viewOnlyCountryCodes };
};

export const ADMIN_LOCKOUT_30M_FAILURES = 3;
export const ADMIN_LOCKOUT_30M_MS = 30 * 60 * 1000;
export const ADMIN_IP_BAN_5_FAILURES = 5;
export const ADMIN_IP_BAN_24H_MS = 24 * 60 * 60 * 1000;
export const ADMIN_LOGIN_MIN_DELAY_MS = 2000;

export function pruneAndGetAdminIpSecurity(state: DatabaseState, ip: string, now: number): AdminIpSecurityRecord | null {
  if (!state.adminIpSecurity || typeof state.adminIpSecurity !== 'object') {
    state.adminIpSecurity = {};
  }
  for (const [k, rec] of Object.entries(state.adminIpSecurity)) {
    if (
      !rec ||
      (rec.bannedUntil <= now && rec.lockedUntil <= now && now - rec.updatedAt > ADMIN_IP_BAN_24H_MS)
    ) {
      delete state.adminIpSecurity[k];
    }
  }
  return state.adminIpSecurity[ip] || null;
}

export const whatsappOtpStore = new Map<string, { codeHash: string; expiresAt: number; attempts: number }>();
export const verifiedWhatsappTokens = new Map<string, { normalizedPhone: string; expiresAt: number }>();
export const codeLoginFailures = new Map<string, { count: number; lockedUntil: number }>();
export const CODE_MAX_FAILURES = 3;
export const CODE_LOCKOUT_MS = 10 * 60 * 1000;

export function normalizeCodeLoginId(raw: unknown): string {
  return String(raw || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212\uFE63\uFF0D]/g, '-')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
}

function buildIdentifierLockSuffixes(opts: {
  rawIdentifier?: string;
  user?: Pick<StoredUser, 'id' | 'matricule' | 'jobMatricule' | 'email' | 'phone'> | null;
}): Set<string> {
  const suffixes = new Set<string>();
  const addCandidate = (val?: string | null) => {
    const clean = (val || '').trim();
    if (!clean) return;
    const normId = normalizeCodeLoginId(clean);
    if (normId) suffixes.add(normId);
    const upper = clean.toUpperCase().replace(/\s+/g, '');
    if (upper) suffixes.add(upper);
    const normPhone = normalizeKinshasaPhone(clean);
    if (normPhone && normPhone.length >= 8) suffixes.add(normPhone);
    if (clean.includes('@')) suffixes.add(clean.toLowerCase());
  };
  addCandidate(opts.rawIdentifier);
  if (opts.user) {
    addCandidate(opts.user.id);
    addCandidate(opts.user.matricule);
    addCandidate(opts.user.jobMatricule);
    addCandidate(opts.user.email);
    addCandidate(opts.user.phone);
  }
  return suffixes;
}

export function clearCodeLoginFailuresForUser(opts: {
  rawIdentifier?: string;
  user?: Pick<StoredUser, 'id' | 'matricule' | 'jobMatricule' | 'email' | 'phone'> | null;
}): number {
  const suffixes = buildIdentifierLockSuffixes(opts);
  let cleared = 0;
  for (const key of Array.from(codeLoginFailures.keys())) {
    const idx = key.indexOf(':');
    const keySuffix = idx >= 0 ? key.slice(idx + 1) : key;
    const keyUpper = normalizeCodeLoginId(keySuffix);
    if (suffixes.has(keySuffix) || suffixes.has(keyUpper)) {
      codeLoginFailures.delete(key);
      cleared += 1;
    }
  }
  return cleared;
}

export function getCodeLoginFailureStatsForUser(opts: {
  rawIdentifier?: string;
  user?: Pick<StoredUser, 'id' | 'matricule' | 'jobMatricule' | 'email' | 'phone'> | null;
}): { failureCount: number; locked: boolean; lockedUntil: number; attemptsRemaining: number } {
  const suffixes = buildIdentifierLockSuffixes(opts);
  const now = Date.now();
  let maxCount = 0;
  let maxLockedUntil = 0;
  for (const [key, entry] of codeLoginFailures.entries()) {
    const idx = key.indexOf(':');
    const keySuffix = idx >= 0 ? key.slice(idx + 1) : key;
    const keyUpper = normalizeCodeLoginId(keySuffix);
    if (suffixes.has(keySuffix) || suffixes.has(keyUpper)) {
      if (entry.lockedUntil > now) {
        maxLockedUntil = Math.max(maxLockedUntil, entry.lockedUntil);
        maxCount = Math.max(maxCount, entry.count);
      } else if (entry.lockedUntil === 0) {
        maxCount = Math.max(maxCount, entry.count);
      }
    }
  }
  const locked = maxLockedUntil > now;
  const failureCount = Math.min(CODE_MAX_FAILURES, maxCount);
  return {
    failureCount,
    locked,
    lockedUntil: locked ? maxLockedUntil : 0,
    attemptsRemaining: locked ? 0 : Math.max(0, CODE_MAX_FAILURES - failureCount),
  };
}

export const AI_PHOTO_REJECT_MESSAGE =
  'Veuillez mettre une vraie photo prise avec votre appareil photo, pas une image générée par IA';

export function matchesUserMatricule(
  user: Pick<StoredUser, 'matricule' | 'jobMatricule'>,
  rawIdentifier: string
): boolean {
  const targetCanon = canonicalMatriculeCompareKey(rawIdentifier);
  if (!targetCanon) return false;
  const check = (candidate?: string | null): boolean => {
    if (!candidate) return false;
    const candUpper = normalizeCodeLoginId(candidate);
    const idUpper = normalizeCodeLoginId(rawIdentifier);
    if (candUpper && idUpper && candUpper === idUpper) return true;
    const candCanon = canonicalMatriculeCompareKey(candidate);
    if (candCanon && candCanon === targetCanon) return true;
    if (candCanon.startsWith('NAYO-ENT-') && targetCanon === candCanon.replace('NAYO-ENT-', 'NAYO-EN-')) return true;
    if (targetCanon.startsWith('NAYO-ENT-') && candCanon === targetCanon.replace('NAYO-ENT-', 'NAYO-EN-')) return true;
    return false;
  };
  return check(user.matricule) || check(user.jobMatricule);
}

export function readServerFirebaseConfig(): { projectId: string; databaseId: string; apiKey: string } | null {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
      apiKey?: string;
    };
    const dbId = typeof parsed.firestoreDatabaseId === 'string' ? parsed.firestoreDatabaseId.trim() : '';
    const projectId = typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
    if (!parsed.apiKey || isForbiddenFirebaseProjectId(projectId) || isForbiddenDefaultDatabaseId(dbId)) {
      return null;
    }
    return {
      projectId,
      databaseId: dbId,
      apiKey: parsed.apiKey,
    };
  } catch {
    return null;
  }
}

function extractFsString(field: unknown): string {
  if (!field || typeof field !== 'object') return '';
  const v = (field as { stringValue?: unknown }).stringValue;
  return typeof v === 'string' ? v : '';
}

function extractFsBool(field: unknown): boolean {
  if (!field || typeof field !== 'object') return false;
  return Boolean((field as { booleanValue?: unknown }).booleanValue);
}

export function hashLookupKey(prefix: 'em' | 'ph' | 'mt', normalizedValue: string): string {
  const digest = crypto.createHash('sha256').update(`nayopro-lookup:${prefix}:${normalizedValue}`).digest('hex').slice(0, 48);
  return `${prefix}_${digest}`;
}

function buildLookupIdsForInput(rawIdentifier: string): string[] {
  const cleanId = rawIdentifier.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!cleanId) return [];
  const ids: string[] = [];
  if (cleanId.includes('@')) {
    ids.push(hashLookupKey('em', cleanId.toLowerCase()));
  }
  const phoneNorm = normalizeLoginIdentifierPhone(cleanId);
  if (phoneNorm.isPhone && phoneNorm.lookupPhoneDigits) {
    ids.push(hashLookupKey('ph', phoneNorm.lookupPhoneDigits));
  }
  const upper = normalizeCodeLoginId(cleanId);
  const canon = canonicalMatriculeCompareKey(cleanId);
  if (canon) {
    ids.push(hashLookupKey('mt', canon));
    if (canon.startsWith('NAYO-ENT-')) {
      ids.push(hashLookupKey('mt', canon.replace('NAYO-ENT-', 'NAYO-EN-')));
    } else if (canon.startsWith('NAYO-EN-')) {
      ids.push(hashLookupKey('mt', canon.replace('NAYO-EN-', 'NAYO-ENT-')));
    }
  }
  if (upper && upper !== canon) {
    ids.push(hashLookupKey('mt', upper));
  }
  return Array.from(new Set(ids));
}

export function buildAuthLookupIdsForUser(user: Pick<StoredUser, 'email' | 'phone' | 'matricule' | 'jobMatricule'>): string[] {
  const lookupKeys: string[] = [];
  if (user.email && user.email.includes('@')) {
    lookupKeys.push(hashLookupKey('em', user.email.trim().toLowerCase()));
  }
  const phoneNorm = user.phone ? normalizeLoginIdentifierPhone(user.phone) : null;
  if (phoneNorm?.isPhone && phoneNorm.lookupPhoneDigits) {
    lookupKeys.push(hashLookupKey('ph', phoneNorm.lookupPhoneDigits));
  }
  const addMatriculeLookup = (mat?: string) => {
    if (!mat) return;
    const canon = canonicalMatriculeCompareKey(mat);
    if (canon) lookupKeys.push(hashLookupKey('mt', canon));
  };
  addMatriculeLookup(user.matricule);
  addMatriculeLookup(user.jobMatricule);
  return Array.from(new Set(lookupKeys));
}

function buildAuthLookupFields(user: StoredUser, lookupId: string, nowIso: string): Record<string, unknown> {
  const phoneAudit = classifyPhoneForAudit(user.phone);
  return {
    id: { stringValue: lookupId },
    userId: { stringValue: user.id },
    matricule: { stringValue: user.matricule || user.jobMatricule || 'NAYO-CL' },
    role: { stringValue: user.role },
    province: { stringValue: user.province || 'Kinshasa' },
    commune: { stringValue: user.commune || 'Gombe' },
    suspended: { booleanValue: Boolean(user.suspended) },
    phoneStatus: { stringValue: phoneAudit.classification === 'ABNORMAL_243' ? 'ABNORMAL_243' : 'OK' },
    ...(phoneAudit.digitsLength > 0
      ? { phoneDigitsLength: { integerValue: String(phoneAudit.digitsLength) } }
      : {}),
    secretHash: { stringValue: user.secretCodeHash || '' },
    passwordHash: { stringValue: user.passwordHash || '' },
    createdAt: { stringValue: user.createdAt || nowIso },
    updatedAt: { stringValue: nowIso },
  };
}

export async function commitDurableRegistrationToFirestore(params: {
  user: StoredUser;
  provider?: ExpertProfile | null;
}): Promise<FirestoreCommitResult & { lookupIdsCount: number }> {
  const { user, provider } = params;
  if (!user || user.role === 'ADMIN' || user.inactiveCleanedAt) {
    return {
      ok: false,
      code: 'FIRESTORE_ERROR',
      httpStatus: 400,
      message: 'Compte invalide pour l’inscription.',
      lookupIdsCount: 0,
    };
  }
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    return {
      ok: false,
      code: 'FIRESTORE_ERROR',
      httpStatus: 503,
      message: 'Configuration projet Firebase manquante sur le serveur.',
      lookupIdsCount: 0,
    };
  }

  const uniqueLookupIds = buildAuthLookupIdsForUser(user);
  if (uniqueLookupIds.length === 0) {
    return {
      ok: false,
      code: 'FIRESTORE_ERROR',
      httpStatus: 400,
      message: 'Aucun index d’authentification valide (téléphone, e-mail ou matricule).',
      lookupIdsCount: 0,
    };
  }

  const nowIso = user.createdAt || new Date().toISOString();
  const docRoot = `projects/${fbCfg.projectId}/databases/${fbCfg.databaseId}/documents`;

  const safeAvatarForFs =
    user.avatarDataUrl && user.avatarDataUrl.length <= 250_000 ? user.avatarDataUrl : undefined;
  const safeLogoForFs =
    user.companyLogoDataUrl && user.companyLogoDataUrl.length <= 250_000 ? user.companyLogoDataUrl : undefined;

  const usersFields: Record<string, unknown> = {
    id: { stringValue: user.id },
    nom: { stringValue: user.name.slice(0, 160) },
    name: { stringValue: user.name.slice(0, 160) },
    ...(user.phone ? { telephone: { stringValue: user.phone.slice(0, 40) }, phone: { stringValue: user.phone.slice(0, 40) } } : {}),
    ...(user.email ? { email: { stringValue: user.email.slice(0, 160) } } : {}),
    ...(user.matricule ? { matricule: { stringValue: user.matricule.slice(0, 60) } } : {}),
    ...(user.jobMatricule ? { jobMatricule: { stringValue: user.jobMatricule.slice(0, 60) } } : {}),
    role: { stringValue: user.role.toLowerCase() },
    province: { stringValue: (user.province || 'Kinshasa').slice(0, 80) },
    commune: { stringValue: (user.commune || 'Gombe').slice(0, 80) },
    ...(user.quartier ? { quartier: { stringValue: user.quartier.slice(0, 100) } } : {}),
    ...(user.avenue ? { avenue: { stringValue: user.avenue.slice(0, 120) } } : {}),
    ...(user.parcelNumber ? { parcelNumber: { stringValue: user.parcelNumber.slice(0, 40) } } : {}),
    whatsappVerified: { booleanValue: Boolean(user.whatsappVerified) },
    conditionsAccepted: { booleanValue: true },
    hasSecretCode: { booleanValue: Boolean(user.hasSecretCode) },
    suspended: { booleanValue: Boolean(user.suspended) },
    status: { stringValue: 'EN ATTENTE' },
    ...(safeAvatarForFs ? { avatarDataUrl: { stringValue: safeAvatarForFs } } : {}),
    ...(safeLogoForFs ? { companyLogoDataUrl: { stringValue: safeLogoForFs } } : {}),
  };

  const utilisateursFields: Record<string, unknown> = {
    id: { stringValue: user.id },
    matricule: { stringValue: (user.matricule || user.jobMatricule || 'NAYO-CL').slice(0, 60) },
    name: { stringValue: user.name.slice(0, 160) },
    ...(user.phone ? { phone: { stringValue: user.phone.slice(0, 40) } } : {}),
    ...(user.email ? { email: { stringValue: user.email.slice(0, 160) } } : {}),
    role: { stringValue: user.role },
    ...(provider?.accountCategory ? { accountCategory: { stringValue: provider.accountCategory } } : {}),
    ...(provider?.profession ? { profession: { stringValue: provider.profession.slice(0, 160) } } : {}),
    whatsappVerified: { booleanValue: Boolean(user.whatsappVerified) },
    province: { stringValue: (user.province || 'Kinshasa').slice(0, 80) },
    commune: { stringValue: (user.commune || 'Gombe').slice(0, 80) },
    ...(user.quartier ? { quartier: { stringValue: user.quartier.slice(0, 100) } } : {}),
    ...(user.avenue ? { avenue: { stringValue: user.avenue.slice(0, 120) } } : {}),
    ...(user.parcelNumber ? { parcelNumber: { stringValue: user.parcelNumber.slice(0, 40) } } : {}),
    ...(safeAvatarForFs ? { avatarDataUrl: { stringValue: safeAvatarForFs } } : {}),
    ...(safeLogoForFs ? { companyLogoDataUrl: { stringValue: safeLogoForFs } } : {}),
    suspended: { booleanValue: Boolean(user.suspended) },
    status: { stringValue: 'EN ATTENTE' },
  };

  const writes: Array<Record<string, unknown>> = [
    {
      update: {
        name: `${docRoot}/users/${encodeURIComponent(user.id)}`,
        fields: usersFields,
      },
      currentDocument: { exists: false },
      updateTransforms: [
        { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
      ],
    },
    {
      update: {
        name: `${docRoot}/utilisateurs/${encodeURIComponent(user.id)}`,
        fields: utilisateursFields,
      },
      currentDocument: { exists: false },
      updateTransforms: [
        { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
      ],
    },
    ...uniqueLookupIds.map((lookupId) => ({
      update: {
        name: `${docRoot}/auth_lookup/${encodeURIComponent(lookupId)}`,
        fields: buildAuthLookupFields(user, lookupId, nowIso),
      },
      currentDocument: { exists: false },
    })),
  ];

  const result = await firestoreCommitWithServiceAccount({
    projectId: fbCfg.projectId,
    databaseId: fbCfg.databaseId,
    writes,
    timeoutMs: 6500,
  });

  if (!result.ok) {
    console.warn(
      `[registration-durable] Échec écriture atomique Firestore userId=${user.id}: ${result.code} (HTTP ${result.httpStatus})`
    );
  }

  return {
    ...result,
    lookupIdsCount: uniqueLookupIds.length,
  };
}

async function getAuthLookupDocOwner(
  fbCfg: { projectId: string; databaseId: string; apiKey: string },
  lookupId: string
): Promise<{ exists: boolean; userId: string | null }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fbCfg.projectId)}/databases/${encodeURIComponent(fbCfg.databaseId)}/documents/auth_lookup/${encodeURIComponent(lookupId)}?key=${encodeURIComponent(fbCfg.apiKey)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return { exists: false, userId: null };
    const doc = (await res.json()) as { fields?: Record<string, unknown> };
    const userId = extractFsString(doc?.fields?.userId) || null;
    return { exists: Boolean(userId), userId };
  } catch {
    return { exists: false, userId: null };
  } finally {
    clearTimeout(timeout);
  }
}

export async function syncAuthLookupForUser(user: StoredUser): Promise<void> {
  if (!user || user.role === 'ADMIN' || user.inactiveCleanedAt) return;
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) return;
  if (!hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    console.warn(`[auth_lookup] Compte de Service Firebase non configuré côté serveur (userId=${user.id}).`);
    return;
  }

  const uniqueLookupIds = buildAuthLookupIdsForUser(user);
  if (uniqueLookupIds.length === 0) return;

  const nowIso = new Date().toISOString();
  const docRoot = `projects/${fbCfg.projectId}/databases/${fbCfg.databaseId}/documents`;

  const states = await Promise.all(
    uniqueLookupIds.map(async (lookupId) => ({
      lookupId,
      owner: await getAuthLookupDocOwner(fbCfg, lookupId),
    }))
  );

  const writes: Array<Record<string, unknown>> = [];
  for (const { lookupId, owner } of states) {
    if (owner.exists && owner.userId && owner.userId !== user.id) {
      console.warn(
        `[auth_lookup] Refus écrasement index appartenant à un autre compte (userId=${user.id}, prefix=${lookupId.slice(0, 6)})`
      );
      continue;
    }
    writes.push({
      update: {
        name: `${docRoot}/auth_lookup/${encodeURIComponent(lookupId)}`,
        fields: buildAuthLookupFields(user, lookupId, nowIso),
      },
      currentDocument: { exists: owner.exists },
    });
  }

  if (writes.length === 0) return;

  const commitRes = await firestoreCommitWithServiceAccount({
    projectId: fbCfg.projectId,
    databaseId: fbCfg.databaseId,
    writes,
    timeoutMs: 5000,
  });
  if (!commitRes.ok) {
    console.warn(
      `[auth_lookup] Écriture index refusée pour userId=${user.id}: ${commitRes.code} (HTTP ${commitRes.httpStatus})`
    );
  }
}

export function computePhLookupId(rawPhone: string): string | null {
  const phoneNorm = normalizeLoginIdentifierPhone(rawPhone);
  if (!phoneNorm.isPhone || !phoneNorm.lookupPhoneDigits) return null;
  return hashLookupKey('ph', phoneNorm.lookupPhoneDigits);
}

export async function checkAuthLookupPhoneOwner(
  rawPhone: string
): Promise<{ lookupId: string | null; exists: boolean; userId: string | null }> {
  const lookupId = computePhLookupId(rawPhone);
  if (!lookupId) return { lookupId: null, exists: false, userId: null };
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) return { lookupId, exists: false, userId: null };
  const owner = await getAuthLookupDocOwner(fbCfg, lookupId);
  return { lookupId, exists: owner.exists, userId: owner.userId };
}

/**
 * Remplace uniquement la clé `ph_` d'un utilisateur (supprime l'ancien `ph_` anormal si
 * il appartient bien à cet utilisateur, crée le nouveau `ph_` canonique) sans jamais
 * toucher aux index `em_` ni `mt_`.
 * Utilise le Compte de Service serveur et retourne honnêtement l'état Firestore.
 */
export async function replaceUserPhAuthLookup(params: {
  user: StoredUser;
  oldPhone: string;
  newPhone: string;
}): Promise<{
  ok: boolean;
  status: string;
  oldPhLookupId: string | null;
  newPhLookupId: string | null;
  deletedOld: boolean;
  createdNew: boolean;
}> {
  const { user, oldPhone, newPhone } = params;
  const oldPhLookupId = computePhLookupId(oldPhone);
  const newPhLookupId = computePhLookupId(newPhone);
  if (!newPhLookupId) {
    return { ok: false, status: 'INVALID_NEW_PHONE', oldPhLookupId, newPhLookupId: null, deletedOld: false, createdNew: false };
  }
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    return { ok: false, status: 'FIREBASE_CONFIG_MISSING', oldPhLookupId, newPhLookupId, deletedOld: false, createdNew: false };
  }
  if (!hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    return { ok: false, status: 'SERVICE_ACCOUNT_MISSING', oldPhLookupId, newPhLookupId, deletedOld: false, createdNew: false };
  }

  // 1. Vérifier que le nouveau ph_ n'appartient pas à un autre compte
  const newOwner = await checkAuthLookupPhoneOwner(newPhone);
  if (newOwner.exists && newOwner.userId && newOwner.userId !== user.id) {
    return { ok: false, status: 'CONFLICT_OTHER_USER', oldPhLookupId, newPhLookupId, deletedOld: false, createdNew: false };
  }

  const docRoot = `projects/${fbCfg.projectId}/databases/${fbCfg.databaseId}/documents`;
  const nowIso = new Date().toISOString();
  const newPhoneAudit = classifyPhoneForAudit(newPhone);
  const fields: Record<string, unknown> = {
    id: { stringValue: newPhLookupId },
    userId: { stringValue: user.id },
    matricule: { stringValue: user.matricule || user.jobMatricule || 'NAYO-CL' },
    role: { stringValue: user.role },
    province: { stringValue: user.province || 'Kinshasa' },
    commune: { stringValue: user.commune || 'Gombe' },
    suspended: { booleanValue: Boolean(user.suspended) },
    phoneStatus: { stringValue: newPhoneAudit.classification === 'ABNORMAL_243' ? 'ABNORMAL_243' : 'OK' },
    ...(newPhoneAudit.digitsLength > 0
      ? { phoneDigitsLength: { integerValue: String(newPhoneAudit.digitsLength) } }
      : {}),
    secretHash: { stringValue: user.secretCodeHash || '' },
    passwordHash: { stringValue: user.passwordHash || '' },
    createdAt: { stringValue: user.createdAt || nowIso },
    updatedAt: { stringValue: nowIso },
  };

  const writes: Array<Record<string, unknown>> = [
    {
      update: {
        name: `${docRoot}/auth_lookup/${encodeURIComponent(newPhLookupId)}`,
        fields,
      },
      currentDocument: { exists: Boolean(newOwner.exists && newOwner.userId === user.id) },
    },
  ];

  let willDeleteOld = false;
  if (oldPhLookupId && oldPhLookupId !== newPhLookupId) {
    const oldOwner = await checkAuthLookupPhoneOwner(oldPhone);
    if (oldOwner.exists && oldOwner.userId === user.id) {
      willDeleteOld = true;
      writes.push({
        delete: `${docRoot}/auth_lookup/${encodeURIComponent(oldPhLookupId)}`,
        currentDocument: { exists: true },
      });
    }
  }

  const commitRes = await firestoreCommitWithServiceAccount({
    projectId: fbCfg.projectId,
    databaseId: fbCfg.databaseId,
    writes,
    timeoutMs: 5000,
  });

  if (!commitRes.ok) {
    return {
      ok: false,
      status: `${commitRes.code}_HTTP_${commitRes.httpStatus}`,
      oldPhLookupId,
      newPhLookupId,
      deletedOld: false,
      createdNew: false,
    };
  }

  return {
    ok: true,
    status: 'OK',
    oldPhLookupId,
    newPhLookupId,
    deletedOld: willDeleteOld,
    createdNew: true,
  };
}

/**
 * Persiste durablement une demande de correction téléphone dans la collection Firestore
 * admin-only `corrections_telephone_attente` via REST `:commit` (REQUEST_TIME serveur,
 * aucun champ libre, aucun log de numéro en clair).
 */
export async function writePendingPhoneFixToFirestore(params: {
  id: string;
  userId: string;
  matricule: string;
  oldPhLookupId: string | null;
  newPhLookupId: string;
  oldDigitsLength: number;
  newDigitsLength: number;
  newPhoneCanonical: string;
}): Promise<{ ok: boolean; status: string }> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    return { ok: false, status: 'FIREBASE_CONFIG_MISSING' };
  }
  const safeMatricule = /^NAYO-[A-Z0-9\-]{2,40}$/.test(params.matricule)
    ? params.matricule
    : 'NAYO-CL';
  const safeOldPh = params.oldPhLookupId && /^ph_[a-f0-9]{48}$/.test(params.oldPhLookupId)
    ? params.oldPhLookupId
    : '';
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fbCfg.projectId)}/databases/${encodeURIComponent(fbCfg.databaseId)}/documents:commit?key=${encodeURIComponent(fbCfg.apiKey)}`;
  const docName = `projects/${fbCfg.projectId}/databases/${fbCfg.databaseId}/documents/corrections_telephone_attente/${params.id}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(commitUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docName,
              fields: {
                id: { stringValue: params.id },
                userId: { stringValue: params.userId },
                matricule: { stringValue: safeMatricule },
                oldPhLookupId: { stringValue: safeOldPh },
                newPhLookupId: { stringValue: params.newPhLookupId },
                oldDigitsLength: { integerValue: String(Math.max(0, Math.min(20, Math.round(params.oldDigitsLength)))) },
                newDigitsLength: { integerValue: String(Math.round(params.newDigitsLength)) },
                newPhoneCanonical: { stringValue: params.newPhoneCanonical },
                status: { stringValue: 'EN_ATTENTE' },
              },
            },
            currentDocument: { exists: false },
            updateTransforms: [
              { fieldPath: 'requestedAt', setToServerValue: 'REQUEST_TIME' },
            ],
          },
        ],
      }),
    });
    if (res.ok) {
      return { ok: true, status: 'FIRESTORE_QUEUED' };
    }
    let errStatus = `HTTP_${res.status}`;
    try {
      const errJson = (await res.json()) as { error?: { status?: string } };
      if (errJson?.error?.status) errStatus = `${errStatus}_${errJson.error.status}`;
    } catch {
      // ignore non-json error body
    }
    console.warn(`[corrections_telephone_attente] Écriture refusée userId=${params.userId}: ${errStatus}`);
    return { ok: false, status: errStatus };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'NETWORK_ERROR';
    console.warn(`[corrections_telephone_attente] Erreur réseau userId=${params.userId}: ${msg}`);
    return { ok: false, status: 'NETWORK_ERROR' };
  } finally {
    clearTimeout(timeout);
  }
}

const FIREBASE_CERT_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let cachedFirebaseCerts: { certs: Record<string, string>; expiresAtMs: number } | null = null;

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedFirebaseCerts && cachedFirebaseCerts.expiresAtMs > now) {
    return cachedFirebaseCerts.certs;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(FIREBASE_CERT_URL, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Impossible de charger les certificats Firebase (HTTP ${res.status}).`);
    }
    const certs = (await res.json()) as Record<string, string>;
    const cc = res.headers.get('cache-control') || '';
    const maxAgeMatch = /max-age=(\d+)/i.exec(cc);
    const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
    cachedFirebaseCerts = { certs, expiresAtMs: now + ttlMs };
    return certs;
  } finally {
    clearTimeout(timeout);
  }
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as T;
}

export class FirebaseTokenVerifyError extends Error {
  code: string;
  receivedSub: string | null;

  constructor(code: string, message: string, receivedSub: string | null = null) {
    super(message);
    this.name = 'FirebaseTokenVerifyError';
    this.code = code;
    this.receivedSub = receivedSub;
  }
}

export async function verifyFirebaseIdTokenStrict(
  rawToken: string,
  options?: { certsOverride?: Record<string, string> }
): Promise<{ uid: string; email: string; emailVerified: boolean }> {
  const token = String(rawToken || '').trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new FirebaseTokenVerifyError('TOKEN_INVALID_FORMAT', 'Format de jeton Firebase invalide.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
  };
  try {
    header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
    payload = decodeBase64UrlJson<typeof payload>(payloadB64);
  } catch {
    throw new FirebaseTokenVerifyError('TOKEN_INVALID_FORMAT', 'Décodage du jeton Firebase impossible.');
  }

  const safeSub =
    typeof payload.sub === 'string' && payload.sub.length > 0 && payload.sub.length <= 128
      ? payload.sub
      : null;

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new FirebaseTokenVerifyError('TOKEN_BAD_HEADER', 'En-tête JWT Firebase non conforme (RS256/kid).', safeSub);
  }

  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg?.projectId) {
    throw new FirebaseTokenVerifyError('FIREBASE_CONFIG_MISSING', 'Configuration projet Firebase serveur manquante.', safeSub);
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== fbCfg.projectId) {
    throw new FirebaseTokenVerifyError(
      'TOKEN_BAD_AUDIENCE',
      `Audience du jeton incorrecte (attendu : ${fbCfg.projectId}).`,
      safeSub
    );
  }
  if (payload.iss !== `https://securetoken.google.com/${fbCfg.projectId}`) {
    throw new FirebaseTokenVerifyError(
      'TOKEN_BAD_ISSUER',
      `Émetteur du jeton incorrect (attendu : https://securetoken.google.com/${fbCfg.projectId}).`,
      safeSub
    );
  }
  if (!safeSub) {
    throw new FirebaseTokenVerifyError('TOKEN_INVALID_SUB', 'Identifiant UID (sub) Firebase invalide.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new FirebaseTokenVerifyError('TOKEN_EXPIRED', 'Jeton Firebase expiré. Reconnectez votre session Admin.', safeSub);
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new FirebaseTokenVerifyError('TOKEN_BAD_IAT', 'Horodatage d’émission (iat) Firebase invalide.', safeSub);
  }
  if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 300) {
    throw new FirebaseTokenVerifyError('TOKEN_BAD_AUTH_TIME', 'Horodatage d’authentification (auth_time) Firebase invalide.', safeSub);
  }

  let certPem: string | undefined;
  if (options?.certsOverride) {
    certPem = options.certsOverride[header.kid];
  } else {
    let certs = await getFirebasePublicCerts(false);
    certPem = certs[header.kid];
    if (!certPem) {
      certs = await getFirebasePublicCerts(true);
      certPem = certs[header.kid];
    }
  }
  if (!certPem) {
    throw new FirebaseTokenVerifyError('TOKEN_UNKNOWN_KID', 'Clé publique Firebase (kid) inconnue.', safeSub);
  }

  const sigNorm = sigB64.replace(/-/g, '+').replace(/_/g, '/');
  const sigBuf = Buffer.from(sigNorm + '='.repeat((4 - (sigNorm.length % 4)) % 4), 'base64');
  let verified = false;
  try {
    verified = crypto
      .createVerify('RSA-SHA256')
      .update(`${headerB64}.${payloadB64}`)
      .verify(certPem, sigBuf);
  } catch {
    verified = false;
  }
  if (!verified) {
    throw new FirebaseTokenVerifyError('TOKEN_INVALID_SIGNATURE', 'Signature RS256 du jeton Firebase invalide.', safeSub);
  }

  return {
    uid: safeSub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: payload.email_verified === true,
  };
}

export async function verifyFirestoreAdminDocExists(
  uid: string,
  callerFirebaseIdToken: string
): Promise<boolean> {
  const cleanUid = String(uid || '').trim();
  if (!cleanUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) return false;
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg?.projectId || !fbCfg.databaseId || !fbCfg.apiKey) return false;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fbCfg.projectId)}/databases/${encodeURIComponent(fbCfg.databaseId)}/documents/admins/${encodeURIComponent(cleanUid)}?key=${encodeURIComponent(fbCfg.apiKey)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${callerFirebaseIdToken}` },
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const docJson = (await res.json().catch(() => null)) as {
      fields?: { role?: { stringValue?: string } };
    } | null;
    if (!docJson?.fields) return false;
    const roleVal = String(docJson.fields.role?.stringValue || '').trim().toUpperCase();
    return roleVal === 'ADMIN';
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export async function lookupFirestoreUserForLogin(rawIdentifier: string): Promise<{
  id: string;
  name: string;
  phone: string;
  phoneStatus?: 'OK' | 'ABNORMAL_243';
  phoneDigitsLength?: number;
  email: string;
  matricule: string;
  role: UserRole;
  province: string;
  commune: string;
  codeSecret: string;
  secretHash?: string;
  passwordHash?: string;
  suspended: boolean;
  avatarDataUrl?: string;
  companyLogoDataUrl?: string;
} | null> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) return null;
  const cleanId = rawIdentifier.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!cleanId) return null;

  // 1. Requête directe par doc ID sur `auth_lookup/{lookupId}` (autorisée publiquement sans exposer de PII ni nécessiter `list`)
  const lookupIds = buildLookupIdsForInput(cleanId);
  for (const lookupId of lookupIds) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    try {
      const lookupUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fbCfg.projectId)}/databases/${encodeURIComponent(fbCfg.databaseId)}/documents/auth_lookup/${encodeURIComponent(lookupId)}?key=${encodeURIComponent(fbCfg.apiKey)}`;
      const res = await fetch(lookupUrl, { signal: controller.signal });
      if (!res.ok) continue;
      const doc = (await res.json()) as { name?: string; fields?: Record<string, unknown> };
      if (!doc?.fields) continue;
      const f = doc.fields;
      const userId = extractFsString(f.userId);
      if (!userId) continue;
      const roleRaw = extractFsString(f.role).toUpperCase();
      const role: UserRole =
        roleRaw === 'ENTREPRISE'
          ? 'ENTREPRISE'
          : roleRaw === 'PRESTATAIRE'
            ? 'PRESTATAIRE'
            : 'CLIENT';
      const rawPhoneStatus = extractFsString(f.phoneStatus).toUpperCase();
      const phoneStatus: 'OK' | 'ABNORMAL_243' | undefined =
        rawPhoneStatus === 'ABNORMAL_243'
          ? 'ABNORMAL_243'
          : rawPhoneStatus === 'OK'
            ? 'OK'
            : undefined;
      const rawLenField = f.phoneDigitsLength as { integerValue?: string | number; doubleValue?: number } | undefined;
      const parsedLen = rawLenField?.integerValue !== undefined
        ? Number(rawLenField.integerValue)
        : rawLenField?.doubleValue !== undefined
          ? Number(rawLenField.doubleValue)
          : NaN;
      const phoneDigitsLength = Number.isFinite(parsedLen) && parsedLen > 0 ? Math.round(parsedLen) : undefined;
      const loginPhoneNorm = normalizeLoginIdentifierPhone(cleanId);
      return {
        id: userId,
        name: extractFsString(f.matricule) || 'Membre NAYOpro',
        phone: loginPhoneNorm.isPhone ? loginPhoneNorm.canonicalPhone : '',
        phoneStatus,
        phoneDigitsLength,
        email: cleanId.includes('@') ? cleanId.toLowerCase() : '',
        matricule: extractFsString(f.matricule) || 'NAYO-CL',
        role,
        province: extractFsString(f.province) || 'Kinshasa',
        commune: extractFsString(f.commune) || 'Gombe',
        codeSecret: '',
        secretHash: extractFsString(f.secretHash) || undefined,
        passwordHash: extractFsString(f.passwordHash) || undefined,
        suspended: extractFsBool(f.suspended),
      };
    } catch {
      // try next lookup key
    } finally {
      clearTimeout(timeout);
    }
  }

  // 2. Fallback direct `users/{docId}` si identifiant est un UID explicite
  if (/^[a-zA-Z0-9_-]{4,128}$/.test(cleanId)) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const docEndpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fbCfg.projectId)}/databases/${encodeURIComponent(fbCfg.databaseId)}/documents/users/${encodeURIComponent(cleanId)}?key=${encodeURIComponent(fbCfg.apiKey)}`;
      const res = await fetch(docEndpoint, { signal: controller.signal });
      if (res.ok) {
        const doc = (await res.json()) as { name?: string; fields?: Record<string, unknown> };
        if (doc?.name && doc?.fields) {
          const f = doc.fields;
          const roleRaw = extractFsString(f.role).toUpperCase();
          const role: UserRole =
            roleRaw === 'ENTREPRISE'
              ? 'ENTREPRISE'
              : roleRaw === 'PRESTATAIRE' ||
                  roleRaw === 'VENDEUR' ||
                  roleRaw === 'EXPERT' ||
                  roleRaw === 'FOURNISSEUR'
                ? 'PRESTATAIRE'
                : 'CLIENT';
          const fallbackPhone = extractFsString(f.telephone) || extractFsString(f.phone);
          const fallbackAudit = classifyPhoneForAudit(fallbackPhone);
          return {
            id: cleanId,
            name: extractFsString(f.nom) || extractFsString(f.name) || cleanId,
            phone: fallbackPhone,
            phoneStatus: fallbackAudit.classification === 'ABNORMAL_243' ? 'ABNORMAL_243' : 'OK',
            phoneDigitsLength: fallbackAudit.digitsLength > 0 ? fallbackAudit.digitsLength : undefined,
            email: extractFsString(f.email).toLowerCase(),
            matricule: normalizeCodeLoginId(extractFsString(f.matricule) || 'NAYO-CL'),
            role,
            province: extractFsString(f.province) || 'Kinshasa',
            commune: extractFsString(f.commune) || 'Gombe',
            codeSecret: extractFsString(f.codeSecret) || extractFsString(f.secretCode),
            suspended: extractFsBool(f.suspended) || extractFsString(f.status).toUpperCase() === 'BLOQUÉ',
            avatarDataUrl:
              isSafeRemoteMediaUrl(extractFsString(f.avatarDataUrl)) ||
              isSafeAttachmentDataUrl(extractFsString(f.avatarDataUrl)),
            companyLogoDataUrl:
              isSafeRemoteMediaUrl(extractFsString(f.companyLogoDataUrl)) ||
              isSafeAttachmentDataUrl(extractFsString(f.companyLogoDataUrl)),
          };
        }
      }
    } catch {
      // ignore doc lookup timeout
    } finally {
      clearTimeout(timeout);
    }
  }
  return null;
}

export async function hydrateAuthenticatedMemberFromFirestore(
  userId: string,
  db: DatabaseState
): Promise<{ status: 'FOUND'; user: StoredUser } | { status: 'NOT_FOUND' } | { status: 'UNAVAILABLE' }> {
  const cleanId = String(userId || '').trim();
  if (!cleanId || cleanId === 'usr-admin-owner' || cleanId === CLIENT_PREVIEW_USER_ID) {
    return { status: 'NOT_FOUND' };
  }
  if (Array.isArray(db.deletedUserIds) && db.deletedUserIds.includes(cleanId)) {
    return { status: 'NOT_FOUND' };
  }
  const existing = db.users.find((u) => u.id === cleanId);
  if (existing) {
    return { status: 'FOUND', user: existing };
  }
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg || !hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    return { status: 'NOT_FOUND' };
  }

  const [uRes, utilRes] = await Promise.all([
    firestoreGetDocumentWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      collectionId: 'users',
      documentId: cleanId,
      timeoutMs: 4500,
    }),
    firestoreGetDocumentWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      collectionId: 'utilisateurs',
      documentId: cleanId,
      timeoutMs: 4500,
    }),
  ]);

  if (!uRes.ok && !utilRes.ok) {
    return { status: 'UNAVAILABLE' };
  }
  if (!uRes.exists && !utilRes.exists) {
    return { status: 'NOT_FOUND' };
  }

  const uf = (uRes.document?.fields || {}) as Record<string, unknown>;
  const utf = (utilRes.document?.fields || {}) as Record<string, unknown>;

  const rawRole = (extractFsString(utf.role) || extractFsString(uf.role) || 'CLIENT').toUpperCase();
  const role: UserRole =
    rawRole === 'ENTREPRISE'
      ? 'ENTREPRISE'
      : rawRole === 'PRESTATAIRE' || rawRole === 'VENDEUR' || rawRole === 'EXPERT' || rawRole === 'FOURNISSEUR'
        ? 'PRESTATAIRE'
        : 'CLIENT';

  const rawStatus = (extractFsString(uf.status) || extractFsString(utf.status)).toUpperCase();
  const suspended = extractFsBool(uf.suspended) || extractFsBool(utf.suspended) || rawStatus === 'BLOQUÉ';

  const rawPhone = extractFsString(utf.phone) || extractFsString(uf.telephone) || extractFsString(uf.phone);
  const normDigits = rawPhone ? normalizeKinshasaPhone(rawPhone) : '';
  const phone = normDigits.length >= 9 ? `+${normDigits}` : rawPhone;
  const audit = phone ? classifyPhoneForAudit(phone) : null;
  const matriculeRaw = extractFsString(utf.matricule) || extractFsString(uf.matricule) || 'NAYO-CL';
  const matricule = normalizeCodeLoginId(matriculeRaw);
  const jobMatricule = normalizeCodeLoginId(extractFsString(uf.jobMatricule)) || undefined;
  const email = (extractFsString(utf.email) || extractFsString(uf.email)).toLowerCase();
  const name = extractFsString(utf.name) || extractFsString(uf.nom) || extractFsString(uf.name) || matricule || cleanId;
  const province = extractFsString(utf.province) || extractFsString(uf.province) || 'Kinshasa';
  const commune = extractFsString(utf.commune) || extractFsString(uf.commune) || 'Gombe';
  const quartier = extractFsString(utf.quartier) || extractFsString(uf.quartier) || undefined;
  const avenue = extractFsString(utf.avenue) || extractFsString(uf.avenue) || undefined;
  const parcelNumber = extractFsString(utf.parcelNumber) || extractFsString(uf.parcelNumber) || undefined;

  let passwordHash = '';
  let secretCodeHash: string | undefined;
  const lookupIds = [
    ...(normDigits.length >= 8 ? [hashLookupKey('ph', normDigits.slice(-9))] : []),
    ...(matricule ? [hashLookupKey('mt', canonicalMatriculeCompareKey(matricule))] : []),
  ];
  for (const lookupId of lookupIds) {
    const lkRes = await firestoreGetDocumentWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      collectionId: 'auth_lookup',
      documentId: lookupId,
      timeoutMs: 3000,
    });
    if (lkRes.ok && lkRes.exists && lkRes.document?.fields) {
      const lkf = lkRes.document.fields;
      if (extractFsString(lkf.userId) === cleanId) {
        passwordHash = extractFsString(lkf.passwordHash) || passwordHash;
        secretCodeHash = extractFsString(lkf.secretHash) || secretCodeHash;
        break;
      }
    }
  }

  const nowIso = new Date().toISOString();
  const linkedProvider = db.providers.find((p) => p.userId === cleanId);
  const hasPendingFix = (db.pendingPhoneFixes || []).some((item) => item.userId === cleanId && !item.resolvedAt);
  const avatarDataUrl =
    isSafeRemoteMediaUrl(extractFsString(utf.avatarDataUrl) || extractFsString(uf.avatarDataUrl)) ||
    isSafeAttachmentDataUrl(extractFsString(utf.avatarDataUrl) || extractFsString(uf.avatarDataUrl));
  const companyLogoDataUrl =
    isSafeRemoteMediaUrl(extractFsString(utf.companyLogoDataUrl) || extractFsString(uf.companyLogoDataUrl)) ||
    isSafeAttachmentDataUrl(extractFsString(utf.companyLogoDataUrl) || extractFsString(uf.companyLogoDataUrl));

  const recheck = db.users.find((u) => u.id === cleanId);
  if (recheck) {
    return { status: 'FOUND', user: recheck };
  }

  const hydratedUser: StoredUser = {
    id: cleanId,
    role,
    name,
    email,
    phone,
    phoneStatus: audit?.classification === 'ABNORMAL_243' ? 'ABNORMAL_243' : phone ? 'OK' : undefined,
    phoneDigitsLength: audit && audit.digitsLength > 0 ? audit.digitsLength : undefined,
    pendingPhoneFix: hasPendingFix || undefined,
    whatsappVerified: extractFsBool(utf.whatsappVerified) || extractFsBool(uf.whatsappVerified),
    hasSecretCode: Boolean(secretCodeHash || extractFsBool(uf.hasSecretCode)),
    conditionsAccepted: true,
    conditionsAcceptedAt: extractFsString(uf.createdAt) || nowIso,
    province,
    commune,
    quartier,
    avenue,
    parcelNumber,
    currentProvince: province,
    currentCommune: commune,
    avatarDataUrl,
    companyLogoDataUrl,
    matricule,
    jobMatricule,
    providerId: linkedProvider?.id,
    companyId: role === 'ENTREPRISE' ? linkedProvider?.id : undefined,
    suspended,
    subscriptionStatus:
      rawStatus === 'ACTIF' || rawStatus === 'INACTIF' || rawStatus === 'EN ATTENTE' || rawStatus === 'BLOQUÉ'
        ? (rawStatus as StoredUser['subscriptionStatus'])
        : 'EN ATTENTE',
    lastActiveAt: nowIso,
    createdAt: extractFsString(uf.createdAt) || extractFsString(utf.createdAt) || String(uRes.document?.createTime || nowIso),
    passwordHash,
    secretCodeHash,
    sessionVersion: 1,
  };

  db.users.unshift(hydratedUser);
  saveDatabase(db);
  return { status: 'FOUND', user: hydratedUser };
}

export type GhostAuditClassification = 'DURABLE OK' | 'FANTÔME' | 'ORPHELIN' | 'DOUBLON';

export interface GhostAuditEntry {
  userId: string;
  matricule: string;
  name: string;
  maskedPhone: string;
  role: string;
  inUsers: boolean;
  inUtilisateurs: boolean;
  hasPhone: boolean;
  phExists: boolean | null;
  hasMatricule: boolean;
  mtExists: boolean | null;
  classification: GhostAuditClassification;
  issues: string[];
  createdAt?: string;
}

export interface GhostAuditResult {
  ok: true;
  pageSize: number;
  nextUsersPageToken: string | null;
  nextUtilisateursPageToken: string | null;
  hasMore: boolean;
  reads: {
    usersDocsRead: number;
    utilisateursDocsRead: number;
    authLookupGets: number;
    totalDocsRead: number;
  };
  summary: {
    total: number;
    durableOk: number;
    fantomes: number;
    orphelins: number;
    doublons: number;
  };
  entries: GhostAuditEntry[];
}

function maskPhoneLast4Only(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '—';
  if (digits.length <= 4) return `***${digits}`;
  return `***${digits.slice(-4)}`;
}

async function runWithConcurrencyLimit<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, Math.max(1, items.length)) }, async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) break;
      results[idx] = await worker(items[idx]);
    }
  });
  await Promise.all(runners);
  return results;
}

export async function auditGhostAccountsReadOnly(params: {
  pageSize?: number;
  usersPageToken?: string | null;
  utilisateursPageToken?: string | null;
} = {}): Promise<GhostAuditResult> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg) {
    throw new Error('Configuration projet Firebase manquante sur le serveur.');
  }
  const pageSize = Math.min(50, Math.max(1, Math.floor(Number(params.pageSize) || 50)));
  const usersToken = typeof params.usersPageToken === 'string' && params.usersPageToken.trim() ? params.usersPageToken.trim() : null;
  const utilToken =
    typeof params.utilisateursPageToken === 'string' && params.utilisateursPageToken.trim()
      ? params.utilisateursPageToken.trim()
      : null;

  // Si un curseur spécifique est null alors que l'autre page continue, on évite de relire la collection déjà terminée
  const skipUsersPage = params.usersPageToken === '' && Boolean(utilToken);
  const skipUtilPage = params.utilisateursPageToken === '' && Boolean(usersToken);

  const [usersRes, utilRes] = await Promise.all([
    skipUsersPage
      ? Promise.resolve({
          ok: true,
          code: 'OK' as const,
          httpStatus: 200,
          message: 'OK',
          documents: [] as FirestoreRestDocument[],
          nextPageToken: null,
        })
      : firestoreListCollectionPageWithServiceAccount({
          projectId: fbCfg.projectId,
          databaseId: fbCfg.databaseId,
          collectionId: 'users',
          pageSize,
          pageToken: usersToken,
        }),
    skipUtilPage
      ? Promise.resolve({
          ok: true,
          code: 'OK' as const,
          httpStatus: 200,
          message: 'OK',
          documents: [] as FirestoreRestDocument[],
          nextPageToken: null,
        })
      : firestoreListCollectionPageWithServiceAccount({
          projectId: fbCfg.projectId,
          databaseId: fbCfg.databaseId,
          collectionId: 'utilisateurs',
          pageSize,
          pageToken: utilToken,
        }),
  ]);

  if (!usersRes.ok) {
    throw new Error(usersRes.message || `Erreur lecture users/ (${usersRes.code})`);
  }
  if (!utilRes.ok) {
    throw new Error(utilRes.message || `Erreur lecture utilisateurs/ (${utilRes.code})`);
  }

  let usersDocsRead = usersRes.documents.length;
  let utilisateursDocsRead = utilRes.documents.length;
  let authLookupGets = 0;

  interface MergedMemberDraft {
    userId: string;
    inUsers: boolean;
    inUtilisateurs: boolean;
    name: string;
    matricule: string;
    rawPhone: string;
    role: string;
    createdAt: string;
  }

  const byUserId = new Map<string, MergedMemberDraft>();
  const absorbDoc = (doc: FirestoreRestDocument, source: 'users' | 'utilisateurs') => {
    const docId = String(doc.name || '').split('/').pop() || '';
    if (!docId) return;
    const f = (doc.fields || {}) as Record<string, unknown>;
    const role = (extractFsString(f.role) || 'CLIENT').toUpperCase();
    const name = extractFsString(f.name) || extractFsString(f.nom) || docId;
    const matricule = extractFsString(f.matricule) || extractFsString(f.jobMatricule);
    const rawPhone = extractFsString(f.phone) || extractFsString(f.telephone);
    const createdAt = extractFsString(f.createdAt) || String(doc.createTime || '');

    const prev = byUserId.get(docId);
    if (!prev) {
      byUserId.set(docId, {
        userId: docId,
        inUsers: source === 'users',
        inUtilisateurs: source === 'utilisateurs',
        name,
        matricule,
        rawPhone,
        role,
        createdAt,
      });
      return;
    }
    if (source === 'users') prev.inUsers = true;
    if (source === 'utilisateurs') prev.inUtilisateurs = true;
    if (!prev.name || prev.name === docId) prev.name = name;
    if (!prev.matricule && matricule) prev.matricule = matricule;
    if (!prev.rawPhone && rawPhone) prev.rawPhone = rawPhone;
    if ((!prev.role || prev.role === 'CLIENT') && role) prev.role = role;
    if (!prev.createdAt && createdAt) prev.createdAt = createdAt;
  };

  for (const doc of usersRes.documents) absorbDoc(doc, 'users');
  for (const doc of utilRes.documents) absorbDoc(doc, 'utilisateurs');

  // Exclure le compte Fondateur ADMIN (volontairement exclu d'auth_lookup)
  const candidates = Array.from(byUserId.values()).filter(
    (m) => m.role !== 'ADMIN' && m.userId !== 'usr-admin-owner'
  );

  // En cas de pagination multi-pages, vérifier par GET ciblé le document manquant de l'autre collection
  const isPaginated = Boolean(usersRes.nextPageToken || utilRes.nextPageToken);
  if (isPaginated) {
    const partialMembers = candidates.filter((m) => m.inUsers !== m.inUtilisateurs);
    await runWithConcurrencyLimit(partialMembers, 10, async (m) => {
      const targetCol = m.inUsers ? 'utilisateurs' : 'users';
      const check = await firestoreGetDocumentWithServiceAccount({
        projectId: fbCfg.projectId,
        databaseId: fbCfg.databaseId,
        collectionId: targetCol,
        documentId: m.userId,
      });
      if (targetCol === 'users') usersDocsRead += 1;
      else utilisateursDocsRead += 1;
      if (check.ok && check.exists) {
        if (targetCol === 'users') m.inUsers = true;
        else m.inUtilisateurs = true;
      }
    });
  }

  // Compter les téléphones normalisés sur la page pour repérer les DOUBLONS
  const phoneGroups = new Map<string, Set<string>>();
  const memberPhones = new Map<string, string>();
  for (const m of candidates) {
    const phoneNorm = m.rawPhone ? normalizeLoginIdentifierPhone(m.rawPhone) : null;
    if (phoneNorm?.isPhone && phoneNorm.lookupPhoneDigits) {
      memberPhones.set(m.userId, phoneNorm.lookupPhoneDigits);
      const set = phoneGroups.get(phoneNorm.lookupPhoneDigits) || new Set<string>();
      set.add(m.userId);
      phoneGroups.set(phoneNorm.lookupPhoneDigits, set);
    }
  }

  // Préparer les IDs auth_lookup uniques à vérifier par GET ciblés
  const lookupTargets = new Set<string>();
  const perMemberTargets = new Map<
    string,
    { phLookupId: string | null; mtCanonLookupId: string | null; mtPaddedLookupId: string | null }
  >();

  for (const m of candidates) {
    const phoneDigits = memberPhones.get(m.userId) || '';
    const phLookupId = phoneDigits ? hashLookupKey('ph', phoneDigits) : null;
    const rawMatUpper = m.matricule ? normalizeCodeLoginId(m.matricule) : '';
    const canonMat = m.matricule ? canonicalMatriculeCompareKey(m.matricule) : '';
    const mtCanonLookupId = canonMat ? hashLookupKey('mt', canonMat) : null;
    const mtPaddedLookupId = rawMatUpper && rawMatUpper !== canonMat ? hashLookupKey('mt', rawMatUpper) : null;

    perMemberTargets.set(m.userId, { phLookupId, mtCanonLookupId, mtPaddedLookupId });
    if (phLookupId) lookupTargets.add(phLookupId);
    if (mtCanonLookupId) lookupTargets.add(mtCanonLookupId);
  }

  const lookupCache = new Map<string, { exists: boolean; userId: string }>();
  await runWithConcurrencyLimit(Array.from(lookupTargets), 12, async (lookupId) => {
    authLookupGets += 1;
    const res = await firestoreGetDocumentWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      collectionId: 'auth_lookup',
      documentId: lookupId,
    });
    if (!res.ok) {
      throw new Error(res.message || `Erreur GET auth_lookup/${lookupId}`);
    }
    lookupCache.set(lookupId, {
      exists: res.exists,
      userId: res.document ? extractFsString(res.document.fields?.userId) : '',
    });
  });

  // Fallback GET uniquement pour les matricules dont la forme canonique est absente (anciens index paddés)
  const paddedFallbacks = new Set<string>();
  for (const m of candidates) {
    const t = perMemberTargets.get(m.userId);
    if (t?.mtCanonLookupId && !lookupCache.get(t.mtCanonLookupId)?.exists && t.mtPaddedLookupId) {
      paddedFallbacks.add(t.mtPaddedLookupId);
    }
  }
  await runWithConcurrencyLimit(Array.from(paddedFallbacks), 12, async (lookupId) => {
    authLookupGets += 1;
    const res = await firestoreGetDocumentWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      collectionId: 'auth_lookup',
      documentId: lookupId,
    });
    if (!res.ok) {
      throw new Error(res.message || `Erreur GET auth_lookup/${lookupId}`);
    }
    lookupCache.set(lookupId, {
      exists: res.exists,
      userId: res.document ? extractFsString(res.document.fields?.userId) : '',
    });
  });

  let durableOk = 0;
  let fantomes = 0;
  let orphelins = 0;
  let doublons = 0;

  const entries: GhostAuditEntry[] = candidates.map((m) => {
    const t = perMemberTargets.get(m.userId)!;
    const phoneDigits = memberPhones.get(m.userId) || '';
    const hasPhone = Boolean(t.phLookupId);
    const hasMatricule = Boolean(t.mtCanonLookupId);

    const phState = t.phLookupId ? lookupCache.get(t.phLookupId) : undefined;
    const phExists = hasPhone ? Boolean(phState?.exists) : null;

    const mtCanonState = t.mtCanonLookupId ? lookupCache.get(t.mtCanonLookupId) : undefined;
    const mtPadState = t.mtPaddedLookupId ? lookupCache.get(t.mtPaddedLookupId) : undefined;
    const mtExists = hasMatricule ? Boolean(mtCanonState?.exists || mtPadState?.exists) : null;

    const issues: string[] = [];
    const samePhoneCount = phoneDigits ? (phoneGroups.get(phoneDigits)?.size || 1) : 0;
    const phOwnerMismatch = Boolean(
      phState?.exists && phState.userId && phState.userId !== m.userId
    );
    const mtOwner = (mtCanonState?.exists ? mtCanonState.userId : '') || (mtPadState?.exists ? mtPadState.userId : '');
    const mtOwnerMismatch = Boolean(mtOwner && mtOwner !== m.userId);

    const isDuplicate = samePhoneCount > 1 || phOwnerMismatch;
    if (samePhoneCount > 1) issues.push(`Téléphone partagé par ${samePhoneCount} comptes`);
    if (phOwnerMismatch) issues.push(`Index ph_ lié à un autre userId (${phState?.userId})`);
    if (mtOwnerMismatch) issues.push(`Index mt_ lié à un autre userId (${mtOwner})`);

    const missingIndex = (hasPhone && !phExists) || (hasMatricule && !mtExists) || (!hasPhone && !hasMatricule);
    if (hasPhone && !phExists) issues.push('Index ph_ manquant');
    if (hasMatricule && !mtExists) issues.push('Index mt_ manquant');
    if (!hasPhone && !hasMatricule) issues.push('Aucun téléphone ni matricule indexable');

    const isOrphanSplit = m.inUsers !== m.inUtilisateurs;
    if (!m.inUsers) issues.push('Absent de users/');
    if (!m.inUtilisateurs) issues.push('Absent de utilisateurs/');

    let classification: GhostAuditClassification = 'DURABLE OK';
    if (isDuplicate) {
      classification = 'DOUBLON';
      doublons += 1;
    } else if (missingIndex) {
      classification = 'FANTÔME';
      fantomes += 1;
    } else if (isOrphanSplit || mtOwnerMismatch) {
      classification = 'ORPHELIN';
      orphelins += 1;
    } else {
      durableOk += 1;
    }

    return {
      userId: m.userId,
      matricule: m.matricule || '—',
      name: m.name,
      maskedPhone: maskPhoneLast4Only(m.rawPhone),
      role: m.role,
      inUsers: m.inUsers,
      inUtilisateurs: m.inUtilisateurs,
      hasPhone,
      phExists,
      hasMatricule,
      mtExists,
      classification,
      issues,
      createdAt: m.createdAt || undefined,
    };
  });

  const nextUsersPageToken = usersRes.nextPageToken || null;
  const nextUtilisateursPageToken = utilRes.nextPageToken || null;

  return {
    ok: true,
    pageSize,
    nextUsersPageToken,
    nextUtilisateursPageToken,
    hasMore: Boolean(nextUsersPageToken || nextUtilisateursPageToken),
    reads: {
      usersDocsRead,
      utilisateursDocsRead,
      authLookupGets,
      totalDocsRead: usersDocsRead + utilisateursDocsRead + authLookupGets,
    },
    summary: {
      total: entries.length,
      durableOk,
      fantomes,
      orphelins,
      doublons,
    },
    entries,
  };
}

