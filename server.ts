import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import { BOSS_EMAIL, BOSS_UID, isBossEmail, isSamePhoneNumber, normalizeBossEmail } from './shared/boss.ts';
import {
  ADMIN_SUPPORT_PHONE,
  CLIENT_PREVIEW_USER_ID,
  DATA_DIR,
  FOUNDER_ADMIN_EMAIL,
  addAdminLog,
  computeAdminDailySeries,
  computePlatformStats,
  computeSecurityAlerts,
  createIsolatedPreviewState,
  decryptSecretCode,
  detectSuspectWords,
  encryptSecretCode,
  ensureAdminAccount,
  expireOutdatedSubscriptions,
  generateNextMatricule,
  getDb,
  getEffectiveFounderEmail,
  getEffectiveFounderPhone,
  getMachineryExpiryAlerts,
  getPartnerExpiryAlerts,
  getPrimaryVaultKey,
  hashPassword,
  isInPreviewStore,
  recordTraceability,
  resolveBillboardAds,
  restoreDatabaseFromBackup,
  runInPreviewStore,
  runInactivityCleanup,
  sanitizePublicEspacePost,
  sanitizePublicMaterial,
  sanitizePublicProvider,
  sanitizeUser,
  sanitizeUserForAdmin,
  saveDatabase,
  timingSafeEqualSecret,
  verifyPassword,
  CIEL_OUVERT_FORMULA_DEFS,
  DEFAULT_CIEL_OUVERT_PRICES_USD,
  computeCielOuvertMarketWindow,
  convertCurrencyAmountToUsd,
  getCielOuvertDailyWindowMinutes,
  getCielOuvertFormulasList,
  getDefaultCielOuvertLimits,
  getDefaultCielOuvertSchedule,
  getEffectiveCielOuvertFormulaDef,
  normalizeCountryRestrictions,
  sanitizePublicCielOuvertTable,
  type AdminIpSecurityRecord,
  type DatabaseState,
  type MatriculePrefix,
  type StoredPostAccessCode,
  type StoredUser,
} from './server/store.ts';
import { ADMIN_SECRET_PATH_SHA256 } from './src/lib/security.ts';
import type {
  AccountCategory,
  AdComment,
  AdCommentReply,
  AdMediaItem,
  AdMediaType,
  AdPlanDays,
  AdPosition,
  AdminNotificationChannelStatus,
  AdminNotificationChannelsConfig,
  AdminNotificationItem,
  AdminNotificationTargetMenu,
  AdminNotificationType,
  BillboardAd,
  BlockedAttemptRecord,
  CategoryPriceMatrix,
  ContactMessageRecord,
  ConversationMessage,
  ConversationThread,
  CountryRestrictionStatus,
  CurrencyCode,
  EspacePost,
  EspacePostType,
  ExpertProfile,
  FounderDurationKey,
  FraudReasonCode,
  InvoiceRecord,
  JobOffer,
  JobOfferType,
  MachineryItem,
  MachineryRental,
  MarketingPoster,
  MaterialItem,
  MaterialOrderStatus,
  MaterialVisualKey,
  PartnerItem,
  PartnerStatus,
  PaymentNumberEntry,
  PaymentOperator,
  PosterFormat,
  PosterTemplate,
  ProblemRequest,
  QuoteRequest,
  RegistrationDraft,
  ReportItem,
  SosAlert,
  SubscriptionCategoryCode,
  SubscriptionPayment,
  SubscriptionStatus,
  UrgentBroadcast,
  UserRole,
  WaitingDemand,
  DocumentAuthenticityResult,
  EmployeeActivityLog,
  EmployeeDossier,
  EmployeePaymentRecord,
  HierarchyReportRecord,
  IdentityDocumentType,
  IdentityVerificationRecord,
  PatronSecurityAlert,
  StaffHierarchyLevel,
  StaffPostRecord,
  StaffPostScope,
  StaffRoleCode,
  CielOuvertFormulaId,
  CielOuvertLiveComment,
  CielOuvertLiveSessionSummary,
  CielOuvertOrderRecord,
  CielOuvertProduct,
  CielOuvertTableRecord,
} from './src/types.ts';
import { AD_PRICING, BRAND_INFO, DRC_PROVINCES, PROBLEM_PHOTO_DEPARTMENTS, isExpertVerifiedStrict } from './src/data/kinshasaData.ts';
import {
  CATEGORY_CODES,
  SUBSCRIPTION_CATEGORIES,
  convertFromCdf,
  extractCdfFromLabel,
  findCategoryForAmount,
  formatDateTimeExactCongo,
  getCategoryPriceForProfile,
  getOperatorsForCurrency,
  getSubscriptionPriceForCategory,
  matchesOfficialRecipient,
  normalizePhoneDigits,
  normalizeRefKey,
  resolvePaymentNumbers,
  resolveSubscriptionConfig,
  sanitizeCategoryPricing,
  sanitizePaymentNumbers,
  validateOperatorReferenceFormat,
} from './src/lib/currencyMath.ts';
import {
  estimateDrivingMinutes,
  getCommuneCoords,
  getNeighboringCommunes,
  getProviderCoords,
  haversineDistanceKm,
  normalizeKinshasaPhone,
} from './src/lib/geo.ts';

function normalizeSearchStr(val: string): string {
  return val
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function inferDepartmentId(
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

const PORT = Number(process.env.PORT) || 3000;
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24; // 24 heures

const ADMIN_IDLE_TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24 heures de session Admin persistante
const EMPLOYEE_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes d'inactivité employé
const CLIENT_PREVIEW_TTL_MS = 24 * 60 * 60 * 1000; // 24 heures d'aperçu Client isolé
const IS_SERVERLESS_RUNTIME = Boolean(
  process.env.VERCEL || process.env.NOW_REGION || process.env.AWS_LAMBDA_FUNCTION_NAME
);
const adminSessionActivity = new Map<string, number>();
const employeeSessionActivity = new Map<string, number>();

let cachedDerivedSessionSecret: string | null = null;
function getSessionSecret(): string {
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
    cachedDerivedSessionSecret = crypto
      .createHash('sha256')
      .update('nayopro-session-fallback-2026')
      .digest('hex');
    return cachedDerivedSessionSecret;
  }
}

function sleepMs(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeFounderPhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const rawDigits = trimmed.replace(/[^\d]/g, '');
  if (rawDigits.startsWith('00') && !rawDigits.startsWith('00243')) {
    return rawDigits.slice(2);
  }
  return normalizeKinshasaPhone(trimmed);
}

function isStrongAdminPassword(password: string): boolean {
  return (
    password.length >= 12 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

function isSecretAdminRequestPath(reqPath: string): boolean {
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

interface ClientPreviewSandboxRecord {
  jti: string;
  adminUserId: string;
  adminSessionVersion: number;
  state: DatabaseState;
  createdAt: number;
  expiresAt: number;
}
const clientPreviewSandboxes = new Map<string, ClientPreviewSandboxRecord>();

interface TokenPayload {
  sub: string;
  role: UserRole;
  exp: number;
  iat?: number;
  jti?: string;
  v?: number;
  isClientPreview?: boolean;
}

interface AuthenticatedRequest extends Request {
  authUser?: {
    id: string;
    role: UserRole;
    email?: string;
    isBoss?: boolean;
    jti?: string;
    isClientPreview?: boolean;
  };
}

function getUserSessionVersion(user?: StoredUser | null): number {
  const raw = user?.sessionVersion;
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 1;
}

function invalidateUserSessions(user: StoredUser, previousJti?: string): void {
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

function pruneExpiredPreviewSandboxes(now = Date.now()): void {
  for (const [key, entry] of clientPreviewSandboxes.entries()) {
    if (now > entry.expiresAt) {
      clientPreviewSandboxes.delete(key);
    }
  }
}

function resolvePreviewSandbox(payload: TokenPayload): DatabaseState | null {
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

function signSessionToken(
  userId: string,
  role: UserRole,
  sessionVersion = 1,
  options?: { isClientPreview?: boolean; ttlMs?: number; jti?: string }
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
    exp: now + (options?.ttlMs ?? defaultTtl),
    jti,
    v: sessionVersion,
    ...(isClientPreview ? { isClientPreview: true } : {}),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.sub || !parsed.role || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface EmployeeTokenPayload {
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

interface EmployeeAuthenticatedRequest extends Request {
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

function signEmployeeToken(params: {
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

function verifyEmployeeToken(token: string): EmployeeTokenPayload | null {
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

function recordPatronSecurityAlert(params: {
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

function sanitizeAccessCodePublic(rec: StoredPostAccessCode): Omit<StoredPostAccessCode, 'passwordHash'> {
  const { passwordHash: _omit, ...rest } = rec;
  return rest;
}

function extractEmployeeTokenFromReq(req: Request): EmployeeTokenPayload | null {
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

function requireEmployeeAuth(req: EmployeeAuthenticatedRequest, res: Response, next: NextFunction): void {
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

const VALID_ID_DOC_TYPES: IdentityDocumentType[] = [
  'CARTE_ELECTEUR',
  'CARTE_IDENTITE',
  'PASSEPORT',
  'PERMIS_TRAVAIL',
  'PERMIS_CONDUIRE',
];

function buildCityCodeFromPost(title: string, cityOrCountry: string, roleCode: StaffRoleCode): string {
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

function generateNextPostAccessCode(db: DatabaseState, post: StaffPostRecord): { accessCode: string; sequenceNumber: number } {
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

function getNextTargetRoleForReport(roleCode: StaffRoleCode): StaffRoleCode {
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

async function analyzeDocumentServerAuthenticity(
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
interface RateBucket {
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

function normalizeIpAddress(rawIp: string | undefined): string {
  if (!rawIp) return 'unknown';
  const trimmed = rawIp.trim();
  if (!trimmed) return 'unknown';
  return trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
}

function isTestOrLocalIp(rawIp: string): boolean {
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
  // RFC 5737 TEST-NET ranges (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24)
  if (clean.startsWith('192.0.2.') || clean.startsWith('198.51.100.') || clean.startsWith('203.0.113.')) {
    return true;
  }
  if (clean.startsWith('198.18.') || clean.startsWith('198.19.')) return true;
  return false;
}

function getClientIp(req: Request): string {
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

function getClientFingerprint(req: Request, userId?: string): string {
  const ip = getClientIp(req);
  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
  const uaHash = crypto.createHash('sha256').update(ua).digest('hex').slice(0, 16);
  return userId ? `${ip}_${uaHash}_${userId}` : `${ip}_${uaHash}`;
}

function checkPublicActionRateLimit(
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

function checkAuthRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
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

function recordAuthFailure(key: string): void {
  const now = Date.now();
  pruneRateBuckets(authFailureBuckets, now);
  const bucket = authFailureBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    authFailureBuckets.set(key, { count: 1, resetAt: now + AUTH_WINDOW_MS });
  } else {
    bucket.count += 1;
  }
}

function clearAuthFailures(key: string): void {
  authFailureBuckets.delete(key);
}

// =========================================================================
// BOUCLIER DE SÉCURITÉ PLANÉTAIRE MULTI-PAYS (Site + Apps Play Store)
// Détecte et bloque les attaques depuis n'importe quel pays du monde,
// y compris les attaques coordonnées multi-pays, sans JAMAIS bloquer le Boss.
// =========================================================================
interface PlanetaryAttackEvent {
  ts: number;
  ip: string;
  country: string;
  path: string;
  reason: string;
}

interface PlanetaryIpBan {
  blockedUntil: number;
  strikes: number;
  country: string;
  lastReason: string;
  updatedAt: number;
}

const planetaryAttackEvents: PlanetaryAttackEvent[] = [];
const planetaryBlockedIps = new Map<string, PlanetaryIpBan>();
let globalShieldUntil = 0;
let lastGlobalShieldAlertAt = 0;
const PLANETARY_EVENT_TTL_MS = 10 * 60 * 1000;
const PLANETARY_COORDINATED_WINDOW_MS = 2 * 60 * 1000;
const PLANETARY_BAN_30M_MS = 30 * 60 * 1000;
const PLANETARY_BAN_24H_MS = 24 * 60 * 60 * 1000;
const PLANETARY_GLOBAL_SHIELD_MS = 10 * 60 * 1000;

function detectCountryHeaderSync(req: Request): string {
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
type Boss2faChannel = 'email';
type BossAlertType =
  | 'BOSS_5_FAILED'
  | 'ADMIN_URL_ATTACK'
  | 'UNAUTHORIZED_MODIFICATION'
  | 'BOSS_NEW_DEVICE'
  | 'COORDINATED_ATTACK'
  | 'RECOVERY_FAILED';

const BOSS_2FA_TTL_MS = 10 * 60 * 1000;
const BOSS_2FA_MAX_ATTEMPTS = 5;
const BACKUP_RETENTION_MAX = 30;
const BACKUPS_DIR = path.resolve(
  process.env.BACKUP_DIR?.trim() || path.join(path.dirname(DATA_DIR), 'nayopro-backups-vault')
);

interface IpGeoLocationInfo {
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

async function resolveIpGeoLocation(req: Request): Promise<IpGeoLocationInfo> {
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

interface BossPending2faChallenge {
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

function isBossAccountMatch(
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

const bossPending2faChallenges = new Map<string, BossPending2faChallenge>();
interface BossPendingForgotChallenge {
  challengeId: string;
  email: string;
  codeHash: string;
  salt: string;
  expiresAt: number;
  attempts: number;
  ip: string;
  createdAt: number;
}
const bossPendingForgotChallenges = new Map<string, BossPendingForgotChallenge>();
let lastDailyBackupDateKey = '';

function hashOtpCode(code: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${code}`).digest('hex');
}

function verifyOtpCode(code: string, salt: string, expectedHash: string): boolean {
  const actual = hashOtpCode(code, salt);
  if (actual.length !== expectedHash.length) return false;
  return crypto.timingSafeEqual(Buffer.from(actual, 'utf8'), Buffer.from(expectedHash, 'utf8'));
}

function generate6DigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function normalizeBoss2faChannel(_raw?: unknown): Boss2faChannel {
  return 'email';
}

function maskEmailAddress(email: string): string {
  const [local, domain] = String(email || '').split('@');
  if (!domain) return '***';
  const head = local.length > 2 ? `${local.slice(0, 2)}***${local.slice(-1)}` : '***';
  return `${head}@${domain}`;
}

function maskPhoneNumber(phone: string): string {
  const digits = String(phone || '').replace(/[^\d+]/g, '');
  if (digits.length < 6) return '***';
  return `${digits.slice(0, 5)}***${digits.slice(-2)}`;
}

function computeUaHash(req: Request): string {
  const ua = String(req.headers['user-agent'] || 'unknown');
  return crypto.createHash('sha256').update(ua).digest('hex').slice(0, 16);
}

function formatDeviceLabel(req: Request): string {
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

function normalizeRecoveryAnswer(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function pruneExpiredBoss2faChallenges(now = Date.now()): void {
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

const bossEmailUnlockTokens = new Map<string, { expiresAt: number; ip: string }>();

function verifyBossCredential(password: string, dbState: DatabaseState, user?: StoredUser): boolean {
  if (!password) return false;
  const envPass = !dbState.adminCredentialOverriddenAt ? process.env.ADMIN_PASSCODE?.trim() : '';
  const envPin = process.env.ADMIN_PIN?.trim();
  if (user?.passwordHash && verifyPassword(password, user.passwordHash)) return true;
  if (envPass && timingSafeEqualSecret(password, envPass)) return true;
  if (dbState.adminCredentialHash && verifyPassword(password, dbState.adminCredentialHash)) return true;
  if (/^\d{4}$/.test(password)) {
    if (envPin && timingSafeEqualSecret(password, envPin)) return true;
    if (dbState.adminPinHash && verifyPassword(password, dbState.adminPinHash)) return true;
    if (user?.secretCodeHash && verifyPassword(password, user.secretCodeHash)) return true;
  }
  return false;
}

const bossChannelDiagnostics: {
  email: { lastAttemptAt?: string; lastStatus?: 'sent' | 'not_configured' | 'failed'; lastReason?: string };
} = {
  email: {},
};

function maskSecretLast4(raw?: string | null): { present: boolean; masked: string; length: number } {
  const val = String(raw || '').trim();
  if (!val) return { present: false, masked: 'ABSENTE', length: 0 };
  if (val.length <= 4) return { present: true, masked: `****${val}`, length: val.length };
  return { present: true, masked: `****${val.slice(-4)}`, length: val.length };
}

function getEnvResendApiKey(): string {
  return (
    process.env.RESEND_API_KEY ||
    process.env.RESEND_KEY ||
    process.env.RESEND_TOKEN ||
    process.env.RESEND_SECRET ||
    process.env.RESEND_API_TOKEN ||
    process.env.VITE_RESEND_API_KEY ||
    ''
  ).trim();
}

function getEnvResendFromEmail(): string {
  return (
    process.env.RESEND_FROM_EMAIL ||
    process.env.RESEND_FROM ||
    process.env.RESEND_EMAIL ||
    process.env.VITE_RESEND_FROM_EMAIL ||
    ''
  ).trim() || 'contact@nayopro.pro';
}

function getResendApiKeySource(passedState?: DatabaseState): {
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

  // 1. Priorité absolue : Base de données (chiffrée AES-256-GCM ou plain)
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

  // 2. Priorité secondaire : Variable d'environnement (process.env)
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

function getResolvedResendApiKey(passedState?: DatabaseState): string {
  return getResendApiKeySource(passedState).key;
}

function getResolvedResendFromEmail(passedState?: DatabaseState): string {
  return getResendApiKeySource(passedState).fromEmail;
}

function autoMigrateResendKeyToDb(state: DatabaseState): boolean {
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

async function sendBossEmailDirect(to: string, subject: string, html: string): Promise<'sent' | 'not_configured' | 'failed'> {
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

function getBossDeliveryChannelsConfigured() {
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

  const resendMask = maskSecretLast4(resendRaw);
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

async function dispatchBoss2faCode(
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
      'Email non configuré. Va dans Réglages Boss > Email, entre ta clé Resend une fois.',
  };
}

async function createAndSendBoss2faChallenge(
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
        'Email non configuré. Va dans Réglages Boss > Email, entre ta clé Resend une fois.',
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
    notice: `Code envoyé par Email à ${bossEmail}, valable 10 minutes. Va ouvrir ton Email pour voir le code.`,
  };
}

function emitBossRealtimeAlert(params: {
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

  // Anti-spam: éviter de dupliquer exactement le même type + IP en moins de 10s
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

  const summaryText = [
    `[ALERTE SÉCURITÉ BOSS NAYO PRO - ${params.severity}]`,
    alertRecord.title,
    alertRecord.message,
    `Quand : ${new Date(nowIso).toLocaleString('fr-FR', { timeZone: 'Africa/Kinshasa' })} (Kinshasa)`,
    `Pays : ${safeCountry}`,
    `IP : ${safeIp}`,
    `Appareil : ${safeDevice}`,
  ].join('\n');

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

function getKinshasaDateTimeParts(date = new Date()): { dateKey: string; hour: string; minute: string; stamp: string } {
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

function ensureBackupsDir(): void {
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true, mode: 0o700 });
  }
}

function resolveSafeBackupPath(filename: string): string | null {
  if (typeof filename !== 'string' || !/^nayopro-backup-[a-zA-Z0-9._-]+\.json$/.test(filename) || filename.includes('..')) {
    return null;
  }
  ensureBackupsDir();
  const resolved = path.resolve(BACKUPS_DIR, filename);
  if (!resolved.startsWith(BACKUPS_DIR + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  return resolved;
}

function createPlatformBackup(reason = 'MANUAL'): {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  counts: {
    users: number;
    providers: number;
    orders: number;
    cielOuvertOrders: number;
    blockedCountries: number;
  };
} {
  ensureBackupsDir();
  const state = getDb();
  const now = new Date();
  const { stamp } = getKinshasaDateTimeParts(now);
  const safeReason = reason.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 28) || 'AUTO';
  const filename = `nayopro-backup-${stamp}-${safeReason}.json`;
  const targetPath = path.resolve(BACKUPS_DIR, filename);
  const tmpPath = `${targetPath}.tmp`;

  const blockedCountries = Object.values(state.countryRestrictions || {}).filter(
    (s) => s === 'VIEW_ONLY' || s === 'BLOCKED_TOTAL'
  ).length;
  const counts = {
    users: Array.isArray(state.users) ? state.users.length : 0,
    providers: Array.isArray(state.providers) ? state.providers.length : 0,
    orders: Array.isArray(state.materialOrders) ? state.materialOrders.length : 0,
    cielOuvertOrders: Array.isArray(state.cielOuvertOrders) ? state.cielOuvertOrders.length : 0,
    blockedCountries,
  };

  const payload = {
    ...state,
    _backupMeta: {
      version: 1,
      createdAt: now.toISOString(),
      reason: safeReason,
      timezone: 'Africa/Kinshasa',
      counts,
    },
  };
  const serialized = JSON.stringify(payload);
  fs.writeFileSync(tmpPath, serialized, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, targetPath);
  const stat = fs.statSync(targetPath);

  // Conserver strictement les 30 dernières sauvegardes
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

  return { filename, sizeBytes: stat.size, createdAt: now.toISOString(), counts };
}

function listPlatformBackups() {
  ensureBackupsDir();
  const files = fs
    .readdirSync(BACKUPS_DIR)
    .filter((f) => /^nayopro-backup-[a-zA-Z0-9._-]+\.json$/.test(f))
    .map((f) => {
      const fullPath = path.join(BACKUPS_DIR, f);
      const stat = fs.statSync(fullPath);
      let createdAt = stat.mtime.toISOString();
      let reason = 'AUTO';
      let counts = { users: 0, providers: 0, orders: 0, cielOuvertOrders: 0, blockedCountries: 0 };
      try {
        const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as Partial<DatabaseState> & {
          _backupMeta?: { createdAt?: string; reason?: string; counts?: typeof counts };
        };
        if (parsed._backupMeta?.createdAt) createdAt = parsed._backupMeta.createdAt;
        if (parsed._backupMeta?.reason) reason = parsed._backupMeta.reason;
        if (parsed._backupMeta?.counts) {
          counts = parsed._backupMeta.counts;
        } else {
          counts = {
            users: Array.isArray(parsed.users) ? parsed.users.length : 0,
            providers: Array.isArray(parsed.providers) ? parsed.providers.length : 0,
            orders: Array.isArray(parsed.materialOrders) ? parsed.materialOrders.length : 0,
            cielOuvertOrders: Array.isArray(parsed.cielOuvertOrders) ? parsed.cielOuvertOrders.length : 0,
            blockedCountries: Object.values(parsed.countryRestrictions || {}).filter(
              (s) => s === 'VIEW_ONLY' || s === 'BLOCKED_TOTAL'
            ).length,
          };
        }
      } catch {
        // leave defaults
      }
      return {
        filename: f,
        createdAt,
        sizeBytes: stat.size,
        reason,
        counts,
        mtime: stat.mtimeMs,
      };
    })
    .sort((a, b) => b.mtime - a.mtime || b.filename.localeCompare(a.filename))
    .slice(0, BACKUP_RETENTION_MAX)
    .map(({ mtime: _omit, ...rest }) => rest);
  return files;
}

function startDailyBackupScheduler(): void {
  try {
    ensureBackupsDir();
    const existing = listPlatformBackups();
    if (existing.length === 0) {
      const created = createPlatformBackup('STARTUP_INIT');
      console.info(`[NAYOPRO-BACKUP] Sauvegarde initiale créée dans ${BACKUPS_DIR}/${created.filename}`);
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
        console.info(`[NAYOPRO-BACKUP] Sauvegarde quotidienne 03:00 Kinshasa créée : ${created.filename}`);
      }
    } catch (err) {
      console.error('[NAYOPRO-BACKUP] Erreur sauvegarde quotidienne:', err);
    }
  }, 60_000);
  if (typeof timer.unref === 'function') timer.unref();
}

function isRequestAuthenticatedBoss(req: Request): boolean {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const payload = verifySessionToken(authHeader.slice(7).trim());
  if (!payload || payload.isClientPreview || payload.role !== 'ADMIN') return false;
  const db = getDb();
  const user = db.users.find((u) => u.id === payload.sub && u.role === 'ADMIN' && !u.suspended);
  return Boolean(user && isBossEmail(user.email));
}

function prunePlanetarySecurity(now = Date.now()): void {
  while (planetaryAttackEvents.length > 0 && now - planetaryAttackEvents[0].ts > PLANETARY_EVENT_TTL_MS) {
    planetaryAttackEvents.shift();
  }
  if (planetaryAttackEvents.length > 400) {
    planetaryAttackEvents.splice(0, planetaryAttackEvents.length - 400);
  }
  for (const [ip, rec] of planetaryBlockedIps.entries()) {
    if (rec.blockedUntil <= now && now - rec.updatedAt > PLANETARY_BAN_24H_MS) {
      planetaryBlockedIps.delete(ip);
    }
  }
}

function recordPlanetaryAttack(req: Request, reason: string, severe = false): void {
  // Ne jamais pénaliser la session vérifiée du Boss mondial
  if (isRequestAuthenticatedBoss(req)) return;
  const now = Date.now();
  prunePlanetarySecurity(now);
  const ip = getClientIp(req);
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

  // Détection d'attaque coordonnée mondiale (>= 3 pays distincts en 2 minutes)
  const recentWindow = planetaryAttackEvents.filter((e) => now - e.ts <= PLANETARY_COORDINATED_WINDOW_MS);
  const distinctCountries = new Set(recentWindow.map((e) => e.country).filter((c) => c && c !== 'GLOBAL'));
  if ((distinctCountries.size >= 3 || recentWindow.length >= 12) && now - lastGlobalShieldAlertAt > 60_000) {
    globalShieldUntil = Math.max(globalShieldUntil, now + PLANETARY_GLOBAL_SHIELD_MS);
    lastGlobalShieldAlertAt = now;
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

function planetarySecurityMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (req.path.startsWith('/admin/media/upload') || req.path.startsWith('/media/upload')) {
    next();
    return;
  }
  // Boss mondial authentifié (dimbelejeremie50@gmail.com) : accès total depuis TOUS les pays
  if (isRequestAuthenticatedBoss(req)) {
    next();
    return;
  }
  const now = Date.now();
  prunePlanetarySecurity(now);
  const ip = getClientIp(req);
  const country = detectCountryHeaderSync(req);

  const ban = planetaryBlockedIps.get(ip);
  if (ban && ban.blockedUntil > now) {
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

  if (req.body && typeof req.body === 'object' && hasDangerousObjectKeys(req.body)) {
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

function apiRateLimiter(req: Request, res: Response, next: NextFunction): void {
  if (req.path.startsWith('/admin/media/upload')) {
    next();
    return;
  }
  const ip = getClientIp(req);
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

function resolveTrustedPublicOrigin(req: Request): string {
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

function sanitizeText(val: unknown, maxLen = 400): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

function isSafeAttachmentDataUrl(val: unknown): string | undefined {
  if (typeof val !== 'string' || !val) return undefined;
  const trimmed = val.trim();
  if (trimmed.length > 2_800_000) return undefined; // ~2 Mo base64
  if (
    /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) ||
    /^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/i.test(trimmed)
  ) {
    return trimmed;
  }
  return undefined;
}

function isSafeMediaDataUrl(val: unknown): string | undefined {
  const imgOrPdf = isSafeAttachmentDataUrl(val);
  if (imgOrPdf) return imgOrPdf;
  if (typeof val !== 'string' || !val) return undefined;
  const trimmed = val.trim();
  if (trimmed.length > 5_200_000) return undefined; // ~3.8 Mo vidéo/audio courte
  if (
    /^data:video\/(mp4|webm|quicktime);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) ||
    /^data:audio\/(mpeg|mp3|wav|x-wav|ogg|webm|mp4|x-m4a|aac);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)
  ) {
    return trimmed;
  }
  return undefined;
}

function isSafeRemoteMediaUrl(val: unknown): string | undefined {
  if (typeof val !== 'string' || !val) return undefined;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 2048) return undefined;
  if (/^https:\/\/[^\s<>"']+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^\/media\/panneau_publicitaire\/[a-zA-Z0-9._-]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/media\/panneau_publicitaire\/[a-zA-Z0-9._-]+$/i.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

function escapeHtmlSafe(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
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
    if (req.path.startsWith('/admin') || req.originalUrl.startsWith('/api/admin')) {
      recordPlanetaryAttack(req, 'Jeton Admin falsifié ou invalide', true);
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
  const user = db.users.find((u) => u.id === payload.sub);
  if (!user) {
    res.status(401).json({ error: 'Session invalide ou expirée. Veuillez vous reconnecter.' });
    return;
  }
  if (user.suspended) {
    res.status(403).json({
      error: 'Compte Bloqué - Tentative de fraude',
      code: 'ACCOUNT_BLOCKED_FRAUD',
    });
    return;
  }
  if ((payload.v ?? 1) !== getUserSessionVersion(user)) {
    if (payload.jti) adminSessionActivity.delete(payload.jti);
    res.status(401).json({ error: 'Session révoquée ou expirée. Veuillez vous reconnecter.' });
    return;
  }
  if (payload.role === 'ADMIN' && user.role === 'ADMIN') {
    const now = Date.now();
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
      });
      res.setHeader('X-Admin-Session-Token', refreshedToken);
      res.setHeader('Access-Control-Expose-Headers', 'X-Admin-Session-Token');
    }
  }
  user.lastActiveAt = new Date().toISOString();
  user.warned55At = null;
  req.authUser = {
    id: user.id,
    role: user.role,
    email: user.email,
    isBoss: user.role === 'ADMIN' && isBossEmail(user.email),
    jti: payload.jti,
  };
  next();
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const ip = getClientIp(req);
    const wantsAdminOnly = roles.length === 1 && roles[0] === 'ADMIN';

    if (!req.authUser || !roles.includes(req.authUser.role)) {
      if (wantsAdminOnly) {
        recordPlanetaryAttack(req, `Tentative d'accès Admin par compte ${req.authUser?.role || 'GUEST'}`, true);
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
        error: wantsAdminOnly
          ? 'Accès strictement réservé au Boss NAYO PRO (dimbelejeremie50@gmail.com).'
          : 'Accès refusé pour votre rôle.',
      });
      return;
    }
    if (req.authUser.isClientPreview && (!roles.includes('CLIENT') || roles.includes('ADMIN'))) {
      res.status(403).json({ error: 'Action désactivée en mode Aperçu Client.' });
      return;
    }
    if (wantsAdminOnly) {
      if (req.authUser.isClientPreview) {
        res.status(403).json({ error: 'Accès strictement réservé au Boss NAYO PRO.' });
        return;
      }
      const db = getDb();
      const adminUser = db.users.find(
        (u) => u.id === req.authUser!.id && u.role === 'ADMIN' && !u.suspended
      );
      // ORDRE SUPRÊME : seul l'email canonique dimbelejeremie50@gmail.com est Boss MONDIAL.
      // Jamais bloqué par un changement de numéro, pays ou adresse IP en voyage.
      if (!adminUser || !isBossEmail(adminUser.email)) {
        recordPlanetaryAttack(req, `Tentative d'usurpation Boss (${adminUser?.email || req.authUser.email || req.authUser.id})`, true);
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
          error: 'Accès strictement réservé au Boss NAYO PRO (dimbelejeremie50@gmail.com).',
        });
        return;
      }
    }
    next();
  };
}

function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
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
      const user = db.users.find((u) => u.id === payload.sub && !u.suspended);
      if (user && (payload.v ?? 1) === getUserSessionVersion(user)) {
        req.authUser = { id: user.id, role: user.role, jti: payload.jti };
      }
    }
  }
  next();
}

export async function createApp(
  options: { includeFrontend?: boolean; httpServer?: http.Server } = {}
): Promise<express.Express> {
  const { includeFrontend = true, httpServer } = options;
  const app = express();
  const trustProxyEnv = process.env.TRUST_PROXY?.trim();
  if (trustProxyEnv === 'false' || trustProxyEnv === '0') {
    app.set('trust proxy', false);
  } else if (trustProxyEnv && /^\d+$/.test(trustProxyEnv)) {
    app.set('trust proxy', Number(trustProxyEnv));
  } else {
    app.set('trust proxy', 1);
  }
  app.disable('x-powered-by');

  try {
    const initialDb = getDb();
    ensureAdminAccount();
    autoMigrateResendKeyToDb(initialDb);
  } catch (err) {
    console.error('Erreur initialisation db/migration:', err);
  }

  // Redirection HTTPS en production & en-têtes de sécurité stricts
  app.use((req, res, next) => {
    if (
      process.env.NODE_ENV === 'production' &&
      req.headers['x-forwarded-proto'] === 'http' &&
      (req.method === 'GET' || req.method === 'HEAD') &&
      !req.path.startsWith('/api')
    ) {
      const host = req.headers.host;
      if (host) {
        res.redirect(301, `https://${host}${req.originalUrl}`);
        return;
      }
    }
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
    if (isSecretAdminRequestPath(req.path)) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    }
    next();
  });

  const LARGE_JSON_PREFIXES = [
    '/api/admin/data/import',
    '/api/admin/ads',
    '/api/admin/posters',
    '/api/admin/site-settings',
    '/api/admin/partners',
    '/api/admin/materials',
    '/api/provider/ads',
    '/api/provider/subscription-proof',
    '/api/provider/level2-verify',
    '/api/seller/products',
    '/api/quotes',
    '/api/problem-requests',
    '/api/espace',
    '/api/jobs/',
    '/api/ciel-ouvert',
    '/api/admin/ciel-ouvert',
  ];
  const standardJsonParser = express.json({ limit: '2mb' });
  const largeJsonParser = express.json({ limit: '60mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/admin/media/upload/chunk' || req.path === '/api/media/upload/chunk') {
      next();
      return;
    }
    // Compatibilité Vercel/proxy si le corps JSON a déjà été lu en amont
    if (req.body !== undefined && req.readableEnded) {
      if (typeof req.body === 'string' && req.body.trim()) {
        try {
          req.body = JSON.parse(req.body);
        } catch {
          res.status(400).json({ error: 'Corps JSON invalide.' });
          return;
        }
      }
      next();
      return;
    }
    const useLarge = LARGE_JSON_PREFIXES.some((prefix) => req.path.startsWith(prefix));
    (useLarge ? largeJsonParser : standardJsonParser)(req, res, (err) => {
      if (err) {
        const status = (err as { status?: number; type?: string }).status === 413 || (err as { type?: string }).type === 'entity.too.large' ? 413 : 400;
        res.status(status).json({
          error: status === 413 ? 'Charge utile trop volumineuse.' : 'Corps JSON invalide.',
        });
        return;
      }
      next();
    });
  });
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    next();
  });
  app.use('/api', planetarySecurityMiddleware);
  app.use('/api', apiRateLimiter);

  function isPhoneBlocked(state: DatabaseState, normalizedPhone: string): boolean {
    if (!normalizedPhone) return false;
    if ((state.blockedPhones || []).some((bp) => normalizeKinshasaPhone(bp) === normalizedPhone)) {
      return true;
    }
    return state.users.some((u) => u.suspended && !u.inactiveCleanedAt && normalizeKinshasaPhone(u.phone) === normalizedPhone);
  }

  async function sendResendEmail(to: string, subject: string, html: string): Promise<boolean> {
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

  function getAdminNotificationChannelsConfig(state?: DatabaseState): AdminNotificationChannelsConfig {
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

  async function sendAdminWhatsappAlert(messageBody: string): Promise<AdminNotificationChannelStatus> {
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

  function notifyAdminClientEvent(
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
      emailSubject?: string;
      emailHtml?: string;
      whatsappText?: string;
    }
  ): AdminNotificationItem {
    if (!Array.isArray(state.adminNotifications)) {
      state.adminNotifications = [];
    }
    const channelsCfg = getAdminNotificationChannelsConfig(state);
    const notif: AdminNotificationItem = {
      id: `notif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      type: opts.type,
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
        email: channelsCfg.emailConfigured ? 'failed' : 'not_configured',
        whatsapp: channelsCfg.whatsappConfigured ? 'failed' : 'not_configured',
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

  function autoPauseOnThreeReports(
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

    // Prévention du sabotage : seuls le contenu ciblé (pub / publication Espace) est mis en pause en attente de revue Admin,
    // sans suspendre automatiquement le compte utilisateur ni son abonnement avant décision du Fondateur.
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

  function blockUserAndRecordFraud(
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

  // ========================
  // SANTÉ SERVEUR (HEALTHCHECK)
  // ========================
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      status: 'healthy',
      service: 'nayopro-api',
      timestamp: new Date().toISOString(),
    });
  });

  // ========================
  // PUBLIC CATALOG & DATA
  // ========================
  app.get('/api/public/bootstrap', (_req, res) => {
    const db = getDb();
    const todayIso = new Date().toISOString().slice(0, 10);
    // RÈGLE D'OR : Seuls les profils ACTIFS sont visibles aux clients (sans avenue ni numéro de parcelle ni téléphone brut)
    const activeProviders = db.providers
      .filter((p) => p.subscriptionStatus === 'ACTIF')
      .map(sanitizePublicProvider);
    const activeSellerIds = new Set(activeProviders.map((p) => p.id));
    const visibleMaterials = db.materials
      .filter((m) => activeSellerIds.has(m.sellerId))
      .map(sanitizePublicMaterial);
    const validatedJobs = db.jobs.filter((j) => j.status === 'VALIDÉE');
    const publicReviews = db.reviews.filter((r) => !r.hidden);
    const activeDepartments = db.departments.filter((d) => d.active).sort((a, b) => a.order - b.order);
    const visibleAds = resolveBillboardAds(db, true);
    const activePartners = (db.partners || [])
      .filter((p) => {
        const effStatus: PartnerStatus = p.status || (p.active ? 'ACTIF' : 'EN_PAUSE');
        if (!p.active || effStatus !== 'ACTIF') return false;
        if (p.contractEndDate && p.contractEndDate < todayIso) return false;
        return true;
      })
      .sort((a, b) => a.order - b.order);
    const safeSiteSettings = { ...db.siteSettings };
    if ((safeSiteSettings.heroSubtitle || '').trim().toLowerCase().startsWith('oza na posa ya moto ya musala')) {
      safeSiteSettings.heroSubtitle = 'Trouvez un expert vérifié, matériaux ou emploi près de chez vous.';
    }

    res.json({
      departments: activeDepartments,
      providers: activeProviders,
      materials: visibleMaterials,
      machineryFleet: db.machineryFleet || [],
      jobs: validatedJobs,
      reviews: publicReviews,
      billboardAds: visibleAds,
      deletedBillboardAdIds: Array.isArray(db.deletedBillboardAdIds) ? db.deletedBillboardAdIds : [],
      espacePosts: (db.espacePosts || []).filter((p) => !p.hidden).map(sanitizePublicEspacePost),
      partners: activePartners,
      subscriptionConfig: resolveSubscriptionConfig(db.subscriptionConfig),
      siteSettings: safeSiteSettings,
      exchangeRates: db.exchangeRates,
    });
  });

  app.post('/api/public/visit', optionalAuth, (req: AuthenticatedRequest, res) => {
    const fp = getClientFingerprint(req, req.authUser?.id);
    const visitLimit = checkPublicActionRateLimit(`visit:${fp}`, 1, 5000);
    if (!visitLimit.allowed) {
      res.json({ ok: true, deduplicated: true });
      return;
    }
    const db = getDb();
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (!db.visitorStats || typeof db.visitorStats !== 'object') {
      db.visitorStats = { total: 0, dailyLog: {} };
    }
    if (!db.visitorStats.dailyLog || typeof db.visitorStats.dailyLog !== 'object') {
      db.visitorStats.dailyLog = {};
    }
    db.visitorStats.total = (Number(db.visitorStats.total) || 0) + 1;
    db.visitorStats.dailyLog[todayStr] = (Number(db.visitorStats.dailyLog[todayStr]) || 0) + 1;
    saveDatabase();
    res.json({ ok: true });
  });

  app.get('/api/public/broadcasts', (_req, res) => {
    const db = getDb();
    res.json({ broadcasts: db.broadcasts || [] });
  });

  // =========================================================================
  // CONTRÔLE D'ACCÈS PAR PAYS (3 NIVEAUX : AUTHORIZED / VIEW_ONLY / BLOCKED_TOTAL)
  // Détection par IP / en-têtes proxy avant le choix manuel du pays.
  // =========================================================================
  const ipCountryCache = new Map<string, { code: string; expiresAt: number }>();

  const isPrivateOrLocalIp = (ip: string): boolean => {
    const clean = ip.replace(/^::ffff:/, '').trim();
    if (!clean || clean === '127.0.0.1' || clean === '::1' || clean === 'localhost') return true;
    if (clean.startsWith('10.') || clean.startsWith('192.168.') || clean.startsWith('169.254.')) return true;
    const m172 = clean.match(/^172\.(\d+)\./);
    if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
    return false;
  };

  const detectCountryFromRequest = async (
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

  const buildCountryRestrictionPayload = (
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

  app.get('/api/public/country-access', async (req, res) => {
    const db = getDb();
    const { code: detectedCountryCode, detectedFrom } = await detectCountryFromRequest(req);
    const payload = buildCountryRestrictionPayload(db.countryRestrictions);
    const status: CountryRestrictionStatus =
      payload.countryStatuses[detectedCountryCode] || 'AUTHORIZED';
    res.json({
      detectedCountryCode,
      detectedFrom,
      status,
      ...payload,
    });
  });

  app.get('/api/admin/boss-verify', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    res.json({
      ok: true,
      isBoss: true,
      email: BOSS_EMAIL,
      scope: 'GLOBAL',
      country: detectCountryHeaderSync(req),
      ip: getClientIp(req),
      verifiedAt: new Date().toISOString(),
    });
  });

  app.get('/api/admin/planetary-security', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const now = Date.now();
    prunePlanetarySecurity(now);
    const blockedIps = Array.from(planetaryBlockedIps.entries())
      .filter(([, rec]) => rec.blockedUntil > now)
      .map(([ip, rec]) => ({ ip, ...rec }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
    const recentAttacks = [...planetaryAttackEvents].reverse().slice(0, 100);
    const countriesSeen = Array.from(new Set(planetaryAttackEvents.map((e) => e.country)));
    res.json({
      ok: true,
      bossGlobalAccess: true,
      bossCountry: detectCountryHeaderSync(req),
      globalShieldActive: globalShieldUntil > now,
      globalShieldUntil: globalShieldUntil > now ? globalShieldUntil : null,
      blockedIpsCount: blockedIps.length,
      blockedIps,
      countriesSeen,
      recentAttacks,
    });
  });

  // =========================================================================
  // SAUVEGARDES AUTOMATIQUES (DOSSIER SÉPARÉ, 30 DERNIERS JOURS) — BOSS ONLY
  // =========================================================================
  app.get('/api/admin/backups/list', requireAuth, requireRole('ADMIN'), (_req, res) => {
    try {
      const backups = listPlatformBackups();
      res.json({
        ok: true,
        backupDirName: path.basename(BACKUPS_DIR),
        scheduleLabel: 'Chaque jour à 03:00 (heure de Kinshasa)',
        retentionMax: BACKUP_RETENTION_MAX,
        backups,
      });
    } catch (err) {
      console.error('backups/list error:', err);
      res.status(500).json({ error: 'Impossible de lire les sauvegardes.' });
    }
  });

  app.post('/api/admin/backups/create', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    try {
      const created = createPlatformBackup('MANUAL_BOSS');
      addAdminLog(
        'Sauvegarde manuelle créée',
        `${created.filename} (${Math.round(created.sizeBytes / 1024)} Ko)`,
        'Boss NAYO PRO',
        getClientIp(req)
      );
      saveDatabase();
      res.json({ ok: true, ...created });
    } catch (err) {
      console.error('backups/create error:', err);
      res.status(500).json({ error: 'Impossible de créer la sauvegarde.' });
    }
  });

  app.get('/api/admin/backups/:filename/download', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const filename = String(req.params.filename || '');
    const safePath = resolveSafeBackupPath(filename);
    if (!safePath) {
      res.status(404).json({ error: 'Sauvegarde introuvable.' });
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(safePath)}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(safePath);
  });

  app.post('/api/admin/backups/:filename/restore', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const filename = String(req.params.filename || '');
    const safePath = resolveSafeBackupPath(filename);
    if (!safePath) {
      res.status(404).json({ error: 'Sauvegarde introuvable.' });
      return;
    }
    try {
      const raw = fs.readFileSync(safePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState> & { _backupMeta?: unknown };
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.users)) {
        res.status(400).json({ error: 'Fichier de sauvegarde invalide.' });
        return;
      }
      const preRestore = createPlatformBackup('PRE_RESTORE');
      delete parsed._backupMeta;
      restoreDatabaseFromBackup(parsed);
      addAdminLog(
        'Restauration de sauvegarde effectuée',
        `Restauré depuis ${path.basename(safePath)} (sécurité préalable : ${preRestore.filename})`,
        'Boss NAYO PRO',
        getClientIp(req)
      );
      saveDatabase();
      res.json({
        ok: true,
        restoredFrom: path.basename(safePath),
        preRestoreBackup: preRestore.filename,
      });
    } catch (err) {
      console.error('backups/restore error:', err);
      res.status(500).json({ error: 'Erreur lors de la restauration de la sauvegarde.' });
    }
  });

  // =========================================================================
  // ALERTES TEMPS RÉEL BOSS + BLOCAGE IP 1 CLIC + QUESTION SECRÈTE 2FA
  // =========================================================================
  app.get('/api/admin/boss-alerts', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    const now = Date.now();
    prunePlanetarySecurity(now);
    const blockedIps = Array.from(planetaryBlockedIps.entries())
      .filter(([, rec]) => rec.blockedUntil > now)
      .map(([ip, rec]) => ({
        ip,
        country: rec.country,
        blockedUntil: rec.blockedUntil,
        strikes: rec.strikes,
        lastReason: rec.lastReason,
      }))
      .sort((a, b) => b.blockedUntil - a.blockedUntil);

    const blockedSet = new Set(blockedIps.map((b) => b.ip));
    const alerts = (db.bossRealtimeAlerts || []).map((a) => ({
      ...a,
      blocked: Boolean(
        a.blocked ||
          blockedSet.has(a.ip) ||
          (db.adminIpSecurity?.[a.ip]?.bannedUntil && db.adminIpSecurity[a.ip].bannedUntil > now)
      ),
    }));

    const emailInfo = getResendApiKeySource(db);
    const emailMask = maskSecretLast4(emailInfo.key);
    const dbHasKey = Boolean(db?.bossSettings?.resendApiKey || db?.bossSettings?.resendApiKeyEnc);
    const envHasKey = Boolean(getEnvResendApiKey());

    res.json({
      ok: true,
      recoveryQuestion: db.boss2faRecoveryQuestion || 'Quel est le nom de votre plateforme mondiale ?',
      recoveryAnswerConfigured: Boolean(db.boss2faRecoveryAnswerHash),
      channels: getBossDeliveryChannelsConfigured(),
      bossEmailSettings: {
        source: emailInfo.source,
        sourceLabel: emailInfo.sourceLabel,
        hasKey: Boolean(emailInfo.key),
        maskedKey: emailMask.masked,
        fromEmail: emailInfo.fromEmail,
        dbConfigured: dbHasKey,
        envConfigured: envHasKey,
        updatedAt: db.bossSettings?.updatedAt || null,
        updatedBy: db.bossSettings?.updatedBy || null,
      },
      alerts,
      blockedIps,
    });
  });

  app.post('/api/admin/boss-alerts/test-channels', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const db = getDb();
    const bossEmail = getEffectiveFounderEmail(db);
    const geo = await resolveIpGeoLocation(req);
    const when = new Date().toLocaleString('fr-FR', { timeZone: 'Africa/Kinshasa' });
    const testHtml = `<div style="font-family:sans-serif;padding:20px;background:#04112B;color:#fff;border-radius:12px;">
      <h2 style="color:#00C2A8;margin-top:0;">TEST DIAGNOSTIC EMAIL BOSS — NAYO PRO</h2>
      <p>Ce message confirme que l'envoi Email Resend fonctionne bien depuis ce serveur.</p>
      <p style="font-size:13px;color:#cbd5e1;"><strong>Date :</strong> ${when} (Kinshasa)<br/><strong>Origine :</strong> ${geo.displayLabel}</p>
    </div>`;

    const emailStatus = await sendBossEmailDirect(bossEmail, '[TEST DIAGNOSTIC] NAYO PRO — Canal Email OK', testHtml);

    const channels = getBossDeliveryChannelsConfigured();
    res.json({
      ok: true,
      results: {
        email: { status: emailStatus, reason: channels.details.email.reason },
      },
      channels,
    });
  });

  app.post('/api/admin/boss-alerts/block-ip', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const bossIp = getClientIp(req);
    const targetIp = sanitizeText(req.body?.ip, 80);
    const alertId = typeof req.body?.alertId === 'string' ? req.body.alertId : '';
    if (!targetIp || targetIp === 'inconnue' || targetIp === 'GLOBAL') {
      res.status(400).json({ error: 'Adresse IP invalide.' });
      return;
    }
    if (targetIp === bossIp) {
      res.status(400).json({ error: 'Protection active : impossible de bloquer votre propre adresse IP actuelle.' });
      return;
    }
    const now = Date.now();
    const blockedUntil = now + PLANETARY_BAN_24H_MS;
    const db = getDb();
    const matchedAlert = alertId ? (db.bossRealtimeAlerts || []).find((a) => a.id === alertId) : undefined;
    const country = matchedAlert?.country || 'GLOBAL';

    planetaryBlockedIps.set(targetIp, {
      blockedUntil,
      strikes: 10,
      country,
      lastReason: 'Bloqué manuellement par le Boss en 1 clic',
      updatedAt: now,
    });
    if (!db.adminIpSecurity || typeof db.adminIpSecurity !== 'object') {
      db.adminIpSecurity = {};
    }
    db.adminIpSecurity[targetIp] = {
      failures: ADMIN_IP_BAN_5_FAILURES,
      lockedUntil: blockedUntil,
      bannedUntil: blockedUntil,
      updatedAt: now,
    };
    if (Array.isArray(db.bossRealtimeAlerts)) {
      for (const a of db.bossRealtimeAlerts) {
        if (a.ip === targetIp || (alertId && a.id === alertId)) {
          a.blocked = true;
        }
      }
    }
    addAdminLog('Blocage IP manuel Boss (1 clic)', `IP ${targetIp} (${country}) bloquée 24h`, 'Boss NAYO PRO', bossIp);
    saveDatabase();
    res.json({ ok: true, ip: targetIp, blockedUntil });
  });

  app.put('/api/admin/2fa-recovery', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const question = sanitizeText(req.body?.question, 200);
    const answerRaw = normalizeRecoveryAnswer(req.body?.answer);
    if (question.length < 8) {
      res.status(400).json({ error: 'La question secrète doit contenir au moins 8 caractères.' });
      return;
    }
    if (answerRaw.length < 3) {
      res.status(400).json({ error: 'La réponse secrète doit contenir au moins 3 caractères.' });
      return;
    }
    const db = getDb();
    db.boss2faRecoveryQuestion = question;
    db.boss2faRecoveryAnswerHash = hashPassword(answerRaw);
    addAdminLog('Question secrète de récupération 2FA mise à jour', 'Boss NAYO PRO', 'Boss NAYO PRO', getClientIp(req));
    saveDatabase();
    res.json({ ok: true, question });
  });

  // =========================================================================
  // RÉGLAGES EMAIL BOSS (BASE DE DONNÉES EN PRIORITÉ 1, ENV EN PRIORITÉ 2)
  // =========================================================================

  app.get('/api/admin/boss-email-settings', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    const info = getResendApiKeySource(db);
    const mask = maskSecretLast4(info.key);
    const dbHasKey = Boolean(db?.bossSettings?.resendApiKey || db?.bossSettings?.resendApiKeyEnc);
    const envHasKey = Boolean(getEnvResendApiKey());

    res.json({
      ok: true,
      source: info.source,
      sourceLabel: info.sourceLabel,
      hasKey: Boolean(info.key),
      maskedKey: mask.masked,
      keyLength: mask.length,
      fromEmail: info.fromEmail,
      dbConfigured: dbHasKey,
      envConfigured: envHasKey,
      updatedAt: db.bossSettings?.updatedAt || null,
      updatedBy: db.bossSettings?.updatedBy || null,
    });
  });

  app.put('/api/admin/boss-email-settings', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const rawKey = typeof req.body?.resendApiKey === 'string' ? req.body.resendApiKey.trim() : '';
    const rawFrom = typeof req.body?.resendFromEmail === 'string' ? req.body.resendFromEmail.trim() : '';

    if (!db.bossSettings) {
      db.bossSettings = {};
    }

    if (rawKey && !rawKey.startsWith('****')) {
      if (rawKey.length < 10) {
        res.status(400).json({ error: 'Clé API Resend invalide (doit faire au moins 10 caractères).' });
        return;
      }
      db.bossSettings.resendApiKey = rawKey;
      db.bossSettings.resendApiKeyEnc = encryptSecretCode(rawKey);
    }

    if (rawFrom) {
      if (!rawFrom.includes('@')) {
        res.status(400).json({ error: 'Adresse Email expéditeur invalide.' });
        return;
      }
      db.bossSettings.resendFromEmail = rawFrom;
    }

    db.bossSettings.updatedAt = new Date().toISOString();
    db.bossSettings.updatedBy = req.authUser?.id ? 'boss' : 'admin';
    saveDatabase(db);

    addAdminLog(
      'Réglages Email Boss mis à jour en base de données',
      `Expéditeur: ${db.bossSettings.resendFromEmail || 'contact@nayopro.pro'}`,
      'Configuration Boss',
      getClientIp(req)
    );

    const info = getResendApiKeySource(db);
    const mask = maskSecretLast4(info.key);
    res.json({
      ok: true,
      message: 'Réglages Email Boss enregistrés dans la base de données avec succès !',
      source: info.source,
      sourceLabel: info.sourceLabel,
      hasKey: Boolean(info.key),
      maskedKey: mask.masked,
      fromEmail: info.fromEmail,
      updatedAt: db.bossSettings.updatedAt,
    });
  });

  app.post('/api/admin/boss-email-settings/test', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const bossEmail = getEffectiveFounderEmail(db);
    const info = getResendApiKeySource(db);
    if (!info.key) {
      res.status(400).json({
        error: 'Aucune clé API Resend n’est configurée (ni en base de données, ni en variable d’environnement).',
      });
      return;
    }

    const geo = await resolveIpGeoLocation(req);
    const when = new Date().toLocaleString('fr-FR', { timeZone: 'Africa/Kinshasa' });
    const testHtml = `<div style="font-family:sans-serif;padding:22px;background:#04112B;color:#fff;border-radius:12px;">
      <h2 style="color:#00C2A8;margin-top:0;">TEST EMAIL BOSS NAYO PRO — RÉGLAGES EN BASE</h2>
      <p>Félicitations Boss ! L'envoi d'emails via Resend fonctionne parfaitement.</p>
      <div style="background:#0A1D42;padding:12px 16px;border-radius:10px;font-size:13px;color:#cbd5e1;margin-bottom:12px;">
        <p style="margin:0 0 4px 0;"><strong>Source de la clé :</strong> ${info.sourceLabel} (${maskSecretLast4(info.key).masked})</p>
        <p style="margin:0 0 4px 0;"><strong>Expéditeur :</strong> ${info.fromEmail}</p>
        <p style="margin:0 0 4px 0;"><strong>Destinataire :</strong> ${bossEmail}</p>
        <p style="margin:0 0 4px 0;"><strong>Date Kinshasa :</strong> ${when}</p>
        <p style="margin:0;"><strong>Origine :</strong> ${geo.displayLabel}</p>
      </div>
      <p style="font-size:12px;color:#94a3b8;margin:0;">NAYO PRO — Plateforme Mondiale des Experts du Congo & de la Diaspora</p>
    </div>`;

    const status = await sendBossEmailDirect(bossEmail, '[TEST CONFIRMATION] NAYO PRO — Réglages Email opérationnels', testHtml);
    if (status === 'sent') {
      res.json({
        ok: true,
        message: `Email test envoyé avec succès à ${bossEmail} !`,
        details: {
          to: bossEmail,
          from: info.fromEmail,
          source: info.sourceLabel,
        },
      });
    } else {
      res.status(502).json({
        error: bossChannelDiagnostics.email.lastReason || 'Échec de l’envoi de l’email test via Resend.',
      });
    }
  });

  // =========================================================================
  // DÉBLOCAGE D'URGENCE DE LA CLÉ EMAIL (ÉCRAN DE CONNEXION SANS BLOCAGE 2FA)
  // =========================================================================

  app.post('/api/auth/admin-email-setup-unlock', (req, res) => {
    const ip = getClientIp(req);
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isBossEmail(email)) {
      res.status(403).json({ error: 'Accès réservé exclusivement au compte Boss.' });
      return;
    }

    const db = getDb();
    const bossUser = db.users.find((u) => isBossEmail(u.email));
    const valid = verifyBossCredential(password, db, bossUser);

    if (!valid) {
      res.status(401).json({ error: 'Code ou mot de passe Boss incorrect.' });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    bossEmailUnlockTokens.set(token, {
      expiresAt: Date.now() + 15 * 60 * 1000,
      ip,
    });

    res.json({
      ok: true,
      unlockToken: token,
      message: 'Déblocage réussi. Vous pouvez maintenant enregistrer la clé Resend.',
    });
  });

  app.put('/api/auth/admin-email-setup', (req, res) => {
    const unlockToken = typeof req.body?.unlockToken === 'string' ? req.body.unlockToken.trim() : '';
    const rawKey = typeof req.body?.resendApiKey === 'string' ? req.body.resendApiKey.trim() : '';
    const rawFrom = typeof req.body?.resendFromEmail === 'string' ? req.body.resendFromEmail.trim() : '';

    if (!unlockToken || !bossEmailUnlockTokens.has(unlockToken)) {
      res.status(401).json({ error: 'Session de déblocage expirée ou invalide. Veuillez ressaisir votre code Boss.' });
      return;
    }

    const rec = bossEmailUnlockTokens.get(unlockToken)!;
    if (Date.now() > rec.expiresAt) {
      bossEmailUnlockTokens.delete(unlockToken);
      res.status(401).json({ error: 'Session de déblocage expirée.' });
      return;
    }

    if (!rawKey || rawKey.length < 10) {
      res.status(400).json({ error: 'Clé API Resend invalide (doit contenir au moins 10 caractères).' });
      return;
    }

    const db = getDb();
    if (!db.bossSettings) {
      db.bossSettings = {};
    }

    db.bossSettings.resendApiKey = rawKey;
    db.bossSettings.resendApiKeyEnc = encryptSecretCode(rawKey);
    db.bossSettings.resendFromEmail = (rawFrom && rawFrom.includes('@')) ? rawFrom : 'contact@nayopro.pro';
    db.bossSettings.updatedAt = new Date().toISOString();
    db.bossSettings.updatedBy = 'boss-emergency-setup';
    saveDatabase(db);

    bossEmailUnlockTokens.delete(unlockToken);

    addAdminLog(
      'Clé Resend enregistrée en base via déblocage d’urgence Boss',
      `Expéditeur: ${db.bossSettings.resendFromEmail}`,
      'Configuration Secours Boss',
      getClientIp(req)
    );

    res.json({
      ok: true,
      message: 'Clé Resend enregistrée avec succès dans la base de données ! Vous pouvez maintenant vous connecter.',
    });
  });

  app.get('/api/admin/country-restrictions', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    res.json({
      ok: true,
      ...buildCountryRestrictionPayload(db.countryRestrictions),
    });
  });

  app.put('/api/admin/country-restrictions', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const ip = getClientIp(req);
    const body = (req.body || {}) as {
      countryCode?: unknown;
      status?: unknown;
      countryStatuses?: unknown;
    };

    const nextMap: Record<string, CountryRestrictionStatus> = normalizeCountryRestrictions(
      db.countryRestrictions
    );

    if (body.countryStatuses && typeof body.countryStatuses === 'object' && !Array.isArray(body.countryStatuses)) {
      const incoming = normalizeCountryRestrictions(body.countryStatuses as Record<string, unknown>);
      db.countryRestrictions = incoming;
    } else if (typeof body.countryCode === 'string' && typeof body.status === 'string') {
      const code = body.countryCode.trim().toUpperCase();
      const status = body.status.trim().toUpperCase();
      if (!/^[A-Z]{2,3}$/.test(code)) {
        res.status(400).json({ error: 'Code pays invalide.' });
        return;
      }
      if (status !== 'AUTHORIZED' && status !== 'VIEW_ONLY' && status !== 'BLOCKED_TOTAL') {
        res.status(400).json({ error: 'Statut invalide (AUTHORIZED | VIEW_ONLY | BLOCKED_TOTAL).' });
        return;
      }
      if (status === 'AUTHORIZED') {
        delete nextMap[code];
      } else {
        nextMap[code] = status;
      }
      db.countryRestrictions = nextMap;
    } else {
      res.status(400).json({ error: 'Paramètres invalides.' });
      return;
    }

    const adminRecord = db.users.find((u) => u.id === req.authUser?.id);
    addAdminLog(
      'COUNTRY_RESTRICTIONS_UPDATED',
      typeof body.countryCode === 'string'
        ? `${body.countryCode.trim().toUpperCase()} -> ${String(body.status).trim().toUpperCase()}`
        : `${Object.keys(db.countryRestrictions || {}).length} pays restreint(s)`,
      adminRecord?.email || BOSS_EMAIL,
      ip
    );
    saveDatabase();

    res.json({
      ok: true,
      updatedBy: BOSS_EMAIL,
      ip,
      ...buildCountryRestrictionPayload(db.countryRestrictions),
    });
  });

  // REDIRECTION PRIVÉE WHATSAPP / APPEL NORMAL (ne jamais exposer les vrais numéros dans le DOM public)
  app.get('/api/contact/go/:kind/:id', optionalAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const isAdminCaller = req.authUser?.role === 'ADMIN' && !req.authUser?.isClientPreview;
    const kind = sanitizeText(req.params.kind, 20).toLowerCase();
    const id = sanitizeText(req.params.id, 80);
    const channel = sanitizeText(req.query.channel, 20).toLowerCase() === 'tel' ? 'tel' : 'whatsapp';
    const text = sanitizeText(req.query.text, 400);

    let rawPhone = '';

    if (kind === 'provider') {
      const prov = db.providers.find((p) => p.id === id);
      if (!prov || (!isAdminCaller && prov.subscriptionStatus !== 'ACTIF')) {
        res.status(404).json({ error: 'Prestataire introuvable ou indisponible.' });
        return;
      }
      if (channel === 'tel' && prov.availability === 'Occupé') {
        res.status(409).json({ error: 'Expert actuellement occupé.' });
        return;
      }
      rawPhone = prov.phone;
    } else if (kind === 'material') {
      const mat = db.materials.find((m) => m.id === id);
      if (!mat) {
        res.status(404).json({ error: 'Produit introuvable.' });
        return;
      }
      const seller = db.providers.find((p) => p.id === mat.sellerId);
      if (seller && !isAdminCaller && seller.subscriptionStatus !== 'ACTIF') {
        res.status(404).json({ error: 'Vendeur temporairement indisponible.' });
        return;
      }
      rawPhone = seller?.phone || mat.sellerPhone || '';
    } else if (kind === 'espace') {
      const post = (db.espacePosts || []).find((p) => p.id === id);
      if (!post || (!isAdminCaller && post.hidden)) {
        res.status(404).json({ error: 'Publication introuvable ou masquée.' });
        return;
      }
      const owner = db.users.find((u) => u.id === post.authorUserId);
      if (owner?.suspended && !isAdminCaller) {
        res.status(404).json({ error: 'Contact indisponible.' });
        return;
      }
      rawPhone = owner?.phone || post.authorPhone || '';
    } else if (kind === 'ad') {
      const ad = db.billboardAds.find((a) => a.id === id);
      if (!ad || (!isAdminCaller && ad.status !== 'ACTIVE')) {
        res.status(404).json({ error: 'Publicité introuvable ou inactive.' });
        return;
      }
      const prov = ad.providerId ? db.providers.find((p) => p.id === ad.providerId) : undefined;
      const linkedUser = ad.linkedUserId ? db.users.find((u) => u.id === ad.linkedUserId) : undefined;
      if (!isAdminCaller && ((prov && prov.subscriptionStatus === 'SUSPENDU') || linkedUser?.suspended)) {
        res.status(404).json({ error: 'Contact annonceur temporairement suspendu.' });
        return;
      }
      rawPhone =
        ad.isFounderAd || ad.providerId === 'admin-founder'
          ? ad.whatsappLink || db.siteSettings?.supportWhatsapp || ADMIN_SUPPORT_PHONE
          : prov?.phone || linkedUser?.phone || ad.whatsappLink || db.siteSettings?.supportWhatsapp || ADMIN_SUPPORT_PHONE;
    } else {
      res.status(400).json({ error: 'Type de contact invalide.' });
      return;
    }

    const fallbackPhone = db.siteSettings?.supportWhatsapp || ADMIN_SUPPORT_PHONE;
    const effectiveRaw = (rawPhone || fallbackPhone).trim();
    let waDigits = effectiveRaw.replace(/[^\d]/g, '');
    if (waDigits.startsWith('0') && waDigits.length === 10) {
      waDigits = `243${waDigits.slice(1)}`;
    } else if (!waDigits || waDigits.length < 8) {
      waDigits = BRAND_INFO.phoneRaw;
    }

    if (channel === 'tel') {
      res.redirect(302, `tel:+${waDigits}`);
      return;
    }
    const msgParam = text ? `?text=${encodeURIComponent(text)}` : '';
    res.redirect(302, `https://wa.me/${waDigits}${msgParam}`);
  });

  const contactIntentCache = new Map<string, number>();

  app.post('/api/contact/intent', optionalAuth, (req: AuthenticatedRequest, res) => {
    const prefetch = req.headers['sec-purpose'] || req.headers['purpose'];
    if (prefetch) {
      res.json({ ok: true });
      return;
    }
    const db = getDb();
    const kind = sanitizeText(req.body?.kind, 20).toLowerCase();
    const id = sanitizeText(req.body?.id, 80);
    const channel = sanitizeText(req.body?.channel, 20).toLowerCase() === 'tel' ? 'tel' : 'whatsapp';
    const sourceBlock = sanitizeText(req.body?.sourceBlock, 40) || kind;

    const ip = getClientIp(req);
    const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
    const visitorKey = `${ip}_${crypto.createHash('sha256').update(ua).digest('hex').slice(0, 16)}`;
    const intentKey = `${kind}_${id}_${channel}_${visitorKey}`;
    const now = Date.now();
    if (now - (contactIntentCache.get(intentKey) || 0) < 3000) {
      res.json({ ok: true });
      return;
    }
    contactIntentCache.set(intentKey, now);
    if (contactIntentCache.size > 5000) {
      const oldest = contactIntentCache.keys().next().value;
      if (oldest) contactIntentCache.delete(oldest);
    }

    let targetName = 'NAYOpro';
    let targetMatricule = 'NAYO-PRO';
    let service = 'Contact direct';
    let targetProviderId: string | undefined;

    if (kind === 'provider') {
      const prov = db.providers.find((p) => p.id === id);
      if (prov) {
        targetName = prov.name;
        targetMatricule = prov.matricule || 'NAYO-EX';
        service = prov.profession;
        targetProviderId = prov.id;
      }
    } else if (kind === 'material') {
      const mat = db.materials.find((m) => m.id === id);
      if (mat) {
        const seller = db.providers.find((p) => p.id === mat.sellerId);
        targetName = seller?.name || mat.supplier;
        targetMatricule = seller?.matricule || 'NAYO-VD';
        service = mat.name;
        targetProviderId = seller?.id;
      }
    } else if (kind === 'espace') {
      const post = (db.espacePosts || []).find((p) => p.id === id);
      if (post) {
        targetName = post.authorName;
        targetMatricule = post.authorMatricule || 'NAYO-CL';
        service = post.title;
      }
    } else if (kind === 'ad') {
      const ad = db.billboardAds.find((a) => a.id === id);
      if (ad) {
        targetName = ad.isFounderAd ? 'NAYOpro' : ad.providerName;
        targetMatricule = ad.linkedClientMatricule || 'NAYO-PUB';
        service = ad.title;
      }
    } else {
      res.json({ ok: true });
      return;
    }

    const caller = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const nowIso = new Date().toISOString();
    if (channel === 'tel') {
      if (!Array.isArray(db.callLogs)) db.callLogs = [];
      db.callLogs.unshift({
        id: `call-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        callerUserId: caller?.id,
        callerName: caller?.name || 'Visiteur NAYOpro',
        callerMatricule: caller?.matricule || 'VISITEUR',
        targetProviderId,
        targetName,
        targetMatricule,
        service,
        sourceBlock,
        createdAt: nowIso,
      });
    }
    recordTraceability({
      category: kind === 'ad' ? 'PUB' : 'APPEL',
      actorUserId: caller?.id,
      actorName: caller?.name || 'Visiteur NAYOpro',
      actorMatricule: caller?.matricule || 'VISITEUR',
      actorPhone: caller?.phone,
      targetName,
      targetMatricule,
      summary: `${channel === 'tel' ? 'Appel normal' : 'Contact WhatsApp'} vers ${targetName} (${targetMatricule}) — ${service} [${sourceBlock}].`,
      refCode: id,
    });
    saveDatabase();
    res.json({ ok: true });
  });

  app.post('/api/providers/:id/view', optionalAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const provider = db.providers.find((p) => p.id === req.params.id && p.subscriptionStatus === 'ACTIF');
    if (!provider) {
      res.status(404).json({ error: 'Profil non disponible.' });
      return;
    }
    const fp = getClientFingerprint(req, req.authUser?.id);
    const viewLimit = checkPublicActionRateLimit(`prov-view:${provider.id}:${fp}`, 1, 15 * 60 * 1000);
    if (!viewLimit.allowed) {
      res.json({ viewsCount: provider.viewsCount, deduplicated: true });
      return;
    }
    provider.viewsCount += 1;
    saveDatabase();
    res.json({ viewsCount: provider.viewsCount });
  });

  // ========================
  // AUTHENTICATION & SECURITY
  // ========================
  const ADMIN_LOCKOUT_30M_FAILURES = 3;
  const ADMIN_LOCKOUT_30M_MS = 30 * 60 * 1000;
  const ADMIN_IP_BAN_5_FAILURES = 5;
  const ADMIN_IP_BAN_24H_MS = 24 * 60 * 60 * 1000;
  const ADMIN_LOGIN_MIN_DELAY_MS = 2000;

  function pruneAndGetAdminIpSecurity(state: DatabaseState, ip: string, now: number): AdminIpSecurityRecord | null {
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

  app.get('/api/auth/admin-status', (req, res) => {
    try {
      const db = getDb();
      const ip = getClientIp(req);
      const now = Date.now();
      const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
      const sec = pruneAndGetAdminIpSecurity(db, ip, now);
      let blockedTier: '30m' | '24h' | undefined;
      let retryUntil: number | undefined;
      if (sec && sec.bannedUntil > now) {
        blockedTier = '24h';
        retryUntil = sec.bannedUntil;
      } else if (sec && sec.lockedUntil > now) {
        blockedTier = '30m';
        retryUntil = sec.lockedUntil;
      }
      res.json({
        configured: envConfigured || Boolean(db.adminCredentialHash),
        envOverride: envConfigured,
        ...(blockedTier ? { blockedTier, retryUntil } : {}),
      });
    } catch (err) {
      console.error('admin-status error:', err);
      res.status(500).json({ error: 'Erreur vérification statut administrateur.' });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const payload = verifySessionToken(authHeader.slice(7).trim());
      if (payload?.isClientPreview) {
        if (payload.jti) {
          clientPreviewSandboxes.delete(payload.jti);
        }
      } else if (payload) {
        if (payload.jti) {
          adminSessionActivity.delete(payload.jti);
        }
        const db = getDb();
        const now = Date.now();
        let dirty = false;
        if (payload.role === 'ADMIN' && payload.jti) {
          const currentRevoked = Array.isArray(db.revokedAdminJtis)
            ? db.revokedAdminJtis.filter((r) => r && r.exp > now)
            : [];
          if (!currentRevoked.some((r) => r.jti === payload.jti)) {
            currentRevoked.push({ jti: payload.jti, exp: payload.exp });
          }
          db.revokedAdminJtis = currentRevoked;
          dirty = true;
        }
        const user = db.users.find((u) => u.id === payload.sub);
        if (user && (payload.v ?? 1) === getUserSessionVersion(user)) {
          // En environnement serverless (/tmp isolé par instance), ne pas incrémenter sessionVersion lors d'une
          // déconnexion simple afin d'éviter un décalage 401 entre conteneurs après reconnexion.
          if (!IS_SERVERLESS_RUNTIME) {
            user.sessionVersion = getUserSessionVersion(user) + 1;
            dirty = true;
          }
          if (user.role === 'ADMIN') {
            for (const [sandboxKey, entry] of clientPreviewSandboxes.entries()) {
              if (entry.adminUserId === user.id) {
                clientPreviewSandboxes.delete(sandboxKey);
              }
            }
          }
        }
        if (dirty) {
          saveDatabase(db);
        }
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser?.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    res.json({ user: sanitizeUser(user), provider });
  });

  // OTP WhatsApp en mémoire (1 numéro WhatsApp = 1 compte) & Verrouillage Code Secret (3 essais -> 10 min)
  const whatsappOtpStore = new Map<string, { codeHash: string; expiresAt: number; attempts: number }>();
  const verifiedWhatsappTokens = new Map<string, { normalizedPhone: string; expiresAt: number }>();
  const codeLoginFailures = new Map<string, { count: number; lockedUntil: number }>();
  const CODE_MAX_FAILURES = 3;
  const CODE_LOCKOUT_MS = 10 * 60 * 1000;

  function normalizeCodeLoginId(raw: unknown): string {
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

  function clearCodeLoginFailuresForUser(opts: {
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

  function getCodeLoginFailureStatsForUser(opts: {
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

  app.post('/api/auth/whatsapp-send-code', (req, res) => {
    const ip = getClientIp(req);
    const rateKey = `wa-otp:${ip}`;
    const limit = checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({ error: 'Trop de demandes de code WhatsApp. Patientez quelques minutes.' });
      return;
    }

    const phone = sanitizeText(req.body?.phone, 40);
    const normalizedPhone = normalizeKinshasaPhone(phone);
    if (normalizedPhone.length < 9) {
      recordAuthFailure(rateKey);
      res.status(400).json({ error: 'Numéro WhatsApp invalide (ex: +243 812 345 678).' });
      return;
    }

    const hasLiveGateway = Boolean(process.env.WHATSAPP_API_TOKEN?.trim());
    const allowSandboxPreview =
      process.env.NODE_ENV !== 'production' &&
      process.env.ENABLE_WHATSAPP_SANDBOX_PREVIEW?.trim().toLowerCase() === 'true';
    if (!hasLiveGateway && !allowSandboxPreview) {
      res.status(503).json({
        error: 'Service OTP WhatsApp temporairement indisponible (passerelle WhatsApp non configurée).',
      });
      return;
    }

    const mode = sanitizeText(req.body?.mode, 20) || 'register';
    const db = getDb();
    if (mode === 'register' && isPhoneBlocked(db, normalizedPhone)) {
      res.status(403).json({ error: 'Ce numéro WhatsApp a été bloqué définitivement par la sécurité NAYOpro.' });
      return;
    }
    const existing = db.users.find((u) => normalizeKinshasaPhone(u.phone) === normalizedPhone && !u.inactiveCleanedAt);
    if (mode === 'register' && existing) {
      res.status(409).json({ error: '1 WhatsApp = 1 compte. Ce numéro est déjà inscrit sur NAYOpro.' });
      return;
    }
    if (mode === 'forgot' && !existing) {
      res.status(404).json({ error: 'Aucun compte NAYOpro trouvé avec ce numéro WhatsApp.' });
      return;
    }

    const now = Date.now();
    for (const [k, entry] of whatsappOtpStore.entries()) {
      if (now > entry.expiresAt) whatsappOtpStore.delete(k);
    }
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const codeHash = crypto.createHash('sha256').update(otpCode).digest('hex');
    whatsappOtpStore.set(normalizedPhone, {
      codeHash,
      expiresAt: now + 10 * 60 * 1000,
      attempts: 0,
    });

    res.json({
      ok: true,
      normalizedPhone,
      expiresInSec: 600,
      ...(allowSandboxPreview && !hasLiveGateway ? { sandboxCode: otpCode } : {}),
      message: hasLiveGateway
        ? 'Un code de vérification WhatsApp à 6 chiffres vient d’être envoyé sur votre numéro.'
        : `Mode Aperçu Local : votre code de vérification WhatsApp est ${otpCode}.`,
    });
  });

  app.post('/api/auth/whatsapp-verify-code', (req, res) => {
    const ip = getClientIp(req);
    const phone = sanitizeText(req.body?.phone, 40);
    const normalizedPhone = normalizeKinshasaPhone(phone);
    const rateKey = `wa-verify:${ip}:${normalizedPhone || 'empty'}`;
    const limit = checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({ error: 'Trop de tentatives de vérification OTP. Patientez quelques minutes.' });
      return;
    }

    const code = sanitizeText(req.body?.code, 12).replace(/\s+/g, '');
    const record = whatsappOtpStore.get(normalizedPhone);
    if (!record || Date.now() > record.expiresAt) {
      recordAuthFailure(rateKey);
      res.status(400).json({ error: 'Code WhatsApp expiré ou introuvable. Demandez un nouveau code.' });
      return;
    }
    if (record.attempts >= 5) {
      whatsappOtpStore.delete(normalizedPhone);
      recordAuthFailure(rateKey);
      res.status(429).json({ error: 'Trop de tentatives erronées. Demandez un nouveau code.' });
      return;
    }
    const candidateHash = crypto.createHash('sha256').update(code).digest('hex');
    if (!timingSafeEqualSecret(candidateHash, record.codeHash)) {
      record.attempts += 1;
      recordAuthFailure(rateKey);
      res.status(400).json({ error: 'Code WhatsApp incorrect.' });
      return;
    }

    whatsappOtpStore.delete(normalizedPhone);
    clearAuthFailures(rateKey);
    const now = Date.now();
    for (const [k, entry] of verifiedWhatsappTokens.entries()) {
      if (now > entry.expiresAt) verifiedWhatsappTokens.delete(k);
    }
    const verificationToken = crypto.randomBytes(24).toString('hex');
    verifiedWhatsappTokens.set(verificationToken, {
      normalizedPhone,
      expiresAt: now + 30 * 60 * 1000,
    });
    res.json({ ok: true, verificationToken, normalizedPhone });
  });

  // SAUVEGARDE AUTOMATIQUE BROUILLON INSCRIPTION INCOMPLÈTE (VISIBLE CHEZ L'ADMIN)
  app.post('/api/auth/registration-draft', (req, res) => {
    const ip = getClientIp(req);
    const draftLimit = checkPublicActionRateLimit(`reg-draft:${ip}`, 15, 10 * 60 * 1000);
    if (!draftLimit.allowed) {
      res.setHeader('Retry-After', String(draftLimit.retryAfterSec));
      res.status(429).json({ error: 'Trop de sauvegardes de brouillon. Réessayez dans un instant.' });
      return;
    }
    const db = getDb();
    const name = sanitizeText(req.body?.name, 100);
    const phone = sanitizeText(req.body?.phone, 40);
    const normalizedPhone = normalizeKinshasaPhone(phone);
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60);
    const accountChoice = sanitizeText(req.body?.accountChoice, 20).toUpperCase() || 'CLIENT';
    const profession = sanitizeText(req.body?.profession, 100) || undefined;
    const stepLabel = sanitizeText(req.body?.stepLabel, 80) || 'Formulaire commencé';

    if (name.length < 2 && normalizedPhone.length < 6) {
      res.json({ ok: true, skipped: true });
      return;
    }
    if (normalizedPhone && db.users.some((u) => !u.inactiveCleanedAt && normalizeKinshasaPhone(u.phone) === normalizedPhone)) {
      res.json({ ok: true, alreadyRegistered: true });
      return;
    }

    if (!Array.isArray(db.registrationDrafts)) db.registrationDrafts = [];
    const now = new Date().toISOString();
    const existing = db.registrationDrafts.find(
      (d) =>
        (normalizedPhone.length >= 8 && normalizeKinshasaPhone(d.phone || '') === normalizedPhone) ||
        (!normalizedPhone && name && d.name === name && d.commune === commune)
    );
    let draft: RegistrationDraft;
    if (existing) {
      existing.name = name || existing.name;
      existing.phone = phone || existing.phone;
      existing.province = province || existing.province;
      existing.commune = commune || existing.commune;
      existing.accountChoice = accountChoice || existing.accountChoice;
      existing.profession = profession || existing.profession;
      existing.stepLabel = stepLabel;
      existing.updatedAt = now;
      draft = existing;
    } else {
      draft = {
        id: `draft-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        name: name || 'Visiteur en cours',
        phone: phone || undefined,
        province,
        commune: commune || undefined,
        accountChoice,
        profession,
        stepLabel,
        createdAt: now,
        updatedAt: now,
      };
      db.registrationDrafts.unshift(draft);
      if (db.registrationDrafts.length > 100) {
        db.registrationDrafts = db.registrationDrafts.slice(0, 100);
      }
    }
    saveDatabase();
    res.json({ ok: true, draftId: draft.id });
  });

  const AI_PHOTO_REJECT_MESSAGE =
    'Veuillez mettre une vraie photo prise avec votre appareil photo, pas une image générée par IA';

  function readServerFirebaseConfig(): { projectId: string; databaseId: string; apiKey: string } | null {
    try {
      const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
      if (!fs.existsSync(cfgPath)) return null;
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
        apiKey?: string;
      };
      if (!parsed.projectId || !parsed.firestoreDatabaseId || !parsed.apiKey) return null;
      return {
        projectId: parsed.projectId,
        databaseId: parsed.firestoreDatabaseId,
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

  async function lookupFirestoreUserForLogin(rawIdentifier: string): Promise<{
    id: string;
    name: string;
    phone: string;
    email: string;
    matricule: string;
    role: UserRole;
    province: string;
    commune: string;
    codeSecret: string;
    suspended: boolean;
    avatarDataUrl?: string;
    companyLogoDataUrl?: string;
  } | null> {
    const fbCfg = readServerFirebaseConfig();
    if (!fbCfg) return null;
    const cleanId = rawIdentifier.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    if (!cleanId) return null;

    const normalizedMatricule = normalizeCodeLoginId(cleanId);
    const candidates: Array<{ field: string; value: string }> = [
      { field: 'matricule', value: normalizedMatricule },
    ];
    const phoneNoSpaces = cleanId.replace(/\s+/g, '');
    if (phoneNoSpaces.replace(/\D/g, '').length >= 8) {
      candidates.push({ field: 'telephone', value: phoneNoSpaces });
      const normPhone = normalizeKinshasaPhone(phoneNoSpaces);
      if (normPhone && normPhone !== phoneNoSpaces) {
        candidates.push({ field: 'telephone', value: normPhone });
      }
      if (normPhone && !normPhone.startsWith('+') && normPhone.length >= 9) {
        candidates.push({ field: 'telephone', value: `+${normPhone}` });
      }
    }
    if (cleanId.includes('@')) {
      candidates.push({ field: 'email', value: cleanId.toLowerCase() });
    }

    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fbCfg.projectId)}/databases/${encodeURIComponent(fbCfg.databaseId)}/documents:runQuery?key=${encodeURIComponent(fbCfg.apiKey)}`;

    for (const c of candidates) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: 'users' }],
              where: {
                fieldFilter: {
                  field: { fieldPath: c.field },
                  op: 'EQUAL',
                  value: { stringValue: c.value },
                },
              },
              limit: 1,
            },
          }),
        });
        if (!res.ok) continue;
        const rows = (await res.json()) as Array<{
          document?: { name?: string; fields?: Record<string, unknown> };
        }>;
        const doc = Array.isArray(rows) ? rows.find((r) => r.document?.name && r.document?.fields)?.document : undefined;
        if (!doc || !doc.name || !doc.fields) continue;
        const docId = doc.name.split('/').pop() || '';
        if (!docId) continue;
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
        // Never allow ADMIN elevation from public Firestore users collection
        return {
          id: docId,
          name: extractFsString(f.nom) || extractFsString(f.name) || cleanId,
          phone: extractFsString(f.telephone) || extractFsString(f.phone),
          email: extractFsString(f.email).toLowerCase(),
          matricule: extractFsString(f.matricule) || 'NAYO-CL',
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
      } catch {
        // ignore network timeout on one candidate and try next
      } finally {
        clearTimeout(timeout);
      }
    }

    if (/^[a-zA-Z0-9_-]{4,128}$/.test(cleanId)) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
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
            return {
              id: cleanId,
              name: extractFsString(f.nom) || extractFsString(f.name) || cleanId,
              phone: extractFsString(f.telephone) || extractFsString(f.phone),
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

  app.post('/api/auth/register', (req, res) => {
    const ip = getClientIp(req);
    const rateKey = `reg:${ip}`;
    const limit = checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({ error: 'Trop de tentatives. Réessayez dans quelques minutes.' });
      return;
    }

    const db = getDb();
    const requestedRole = sanitizeText(req.body?.role, 20) as UserRole;
    if (requestedRole && requestedRole !== 'CLIENT') {
      res.status(400).json({
        error:
          "Inscription unifiée NAYOpro : inscrivez-vous d'abord ici et choisissez votre type de profil.",
      });
      return;
    }

    if (req.body?.conditionsAccepted !== true) {
      res.status(400).json({ error: "Veuillez cocher « J'ai lu et j'accepte les Conditions NAYOpro »." });
      return;
    }

    const name = sanitizeText(req.body?.name, 100);
    const phone = sanitizeText(req.body?.phone, 40);
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    if (email && isBossEmail(email)) {
      recordPlanetaryAttack(req, 'Tentative usurpation email Boss à l’inscription', true);
      res.status(403).json({
        error: 'Cette adresse email est réservée au Boss fondateur NAYO PRO.',
      });
      return;
    }
    const normalizedPhone = phone ? normalizeKinshasaPhone(phone) : '';
    const hasValidPhone = normalizedPhone.length >= 8;
    const hasValidEmail = Boolean(email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || 'Gombe';
    const quartier = sanitizeText(req.body?.quartier, 80);
    const avenue = sanitizeText(req.body?.avenue, 100);
    const parcelNumber = sanitizeText(req.body?.parcelNumber, 40);
    const secretCode = sanitizeText(req.body?.secretCode, 10).replace(/\s+/g, '');
    const password = typeof req.body?.password === 'string' && req.body.password.length >= 4
      ? req.body.password
      : secretCode;
    const verificationToken = sanitizeText(req.body?.verificationToken, 100);
    const avatarDataUrl =
      isSafeRemoteMediaUrl(req.body?.avatarDataUrl) || isSafeAttachmentDataUrl(req.body?.avatarDataUrl);
    const companyLogoDataUrl =
      isSafeRemoteMediaUrl(req.body?.companyLogoDataUrl) || isSafeAttachmentDataUrl(req.body?.companyLogoDataUrl);

    if (req.body?.avatarAuthenticity?.isAiSuspected === true || req.body?.logoAuthenticity?.isAiSuspected === true) {
      res.status(400).json({ error: AI_PHOTO_REJECT_MESSAGE });
      return;
    }

    if (secretCode && !/^\d{4}$/.test(secretCode)) {
      res.status(400).json({ error: 'Le Code Secret doit contenir exactement 4 chiffres (ex: 4829).' });
      return;
    }

    if (name.length < 2 || (!hasValidPhone && !hasValidEmail) || !province || !commune || (!secretCode && password.length < 4)) {
      recordAuthFailure(rateKey);
      res.status(400).json({
        error:
          'Veuillez remplir votre Nom complet, Téléphone OU Email, Province, Commune et votre Code Secret à 4 chiffres.',
      });
      return;
    }

    if (hasValidPhone && isPhoneBlocked(db, normalizedPhone)) {
      res.status(403).json({
        error: "Ce numéro WhatsApp a été bloqué définitivement pour sécurité. Impossible de créer un compte.",
      });
      return;
    }

    let whatsappVerified = false;
    if (verificationToken && hasValidPhone) {
      const vt = verifiedWhatsappTokens.get(verificationToken);
      if (!vt || Date.now() > vt.expiresAt || vt.normalizedPhone !== normalizedPhone) {
        res.status(400).json({ error: 'Vérification WhatsApp expirée. Veuillez revérifier votre numéro.' });
        return;
      }
      verifiedWhatsappTokens.delete(verificationToken);
      whatsappVerified = true;
    }

    if (hasValidPhone && db.users.some((u) => !u.inactiveCleanedAt && u.phone && normalizeKinshasaPhone(u.phone) === normalizedPhone)) {
      res.status(409).json({ error: '1 WhatsApp = 1 compte. Un compte existe déjà avec ce numéro WhatsApp.' });
      return;
    }
    if (hasValidEmail && db.users.some((u) => !u.inactiveCleanedAt && u.email && u.email.toLowerCase() === email)) {
      res.status(409).json({ error: '1 E-mail = 1 compte. Un compte existe déjà avec cette adresse e-mail.' });
      return;
    }

    const accountChoiceRaw = sanitizeText(req.body?.accountChoice, 20).toUpperCase();
    const accountChoice: 'CLIENT' | 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE' | 'CV' =
      accountChoiceRaw === 'EXPERT' ||
      accountChoiceRaw === 'VENDEUR' ||
      accountChoiceRaw === 'FOURNISSEUR' ||
      accountChoiceRaw === 'ENTREPRISE' ||
      accountChoiceRaw === 'CV'
        ? (accountChoiceRaw as 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE' | 'CV')
        : 'CLIENT';

    if (accountChoice === 'ENTREPRISE' && !companyLogoDataUrl) {
      res.status(400).json({ error: "Le logo de l'entreprise est obligatoire pour créer un compte ENTREPRISE." });
      return;
    }
    if (accountChoice === 'FOURNISSEUR' && !avatarDataUrl) {
      res.status(400).json({ error: 'Votre photo personnelle est obligatoire pour créer un compte FOURNISSEUR.' });
      return;
    }
    if (accountChoice === 'VENDEUR' && !avatarDataUrl) {
      res.status(400).json({ error: 'Votre photo de profil est obligatoire pour créer un compte VENDEUR.' });
      return;
    }
    if (accountChoice === 'EXPERT' && !avatarDataUrl) {
      res.status(400).json({ error: 'Votre photo de profil est obligatoire pour créer un compte EXPERT.' });
      return;
    }

    const now = new Date().toISOString();
    const userId = `usr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const rawLat = Number(req.body?.gpsLat);
    const rawLng = Number(req.body?.gpsLng);
    const gpsLat = Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 ? Number(rawLat.toFixed(5)) : null;
    const gpsLng = Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180 ? Number(rawLng.toFixed(5)) : null;
    const canTravel = Boolean(req.body?.canTravel);

    let role: UserRole = 'CLIENT';
    let matricule = generateNextMatricule('CL');
    let jobMatricule: string | undefined;
    let jobStatus: 'EN ATTENTE' | 'ACTIF' | undefined;
    let provider: ExpertProfile | null = null;
    const cvSummary = sanitizeText(req.body?.cvSummary, 500) || undefined;

    if (accountChoice === 'CV') {
      jobMatricule = generateNextMatricule('CV');
      matricule = jobMatricule;
      jobStatus = 'EN ATTENTE';
    } else if (
      accountChoice === 'EXPERT' ||
      accountChoice === 'VENDEUR' ||
      accountChoice === 'FOURNISSEUR' ||
      accountChoice === 'ENTREPRISE'
    ) {
      const cat: AccountCategory = accountChoice;
      role = cat === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE';
      const prefix: MatriculePrefix =
        cat === 'ENTREPRISE' ? 'EN' : cat === 'VENDEUR' ? 'VD' : cat === 'FOURNISSEUR' ? 'FO' : 'EX';
      matricule = generateNextMatricule(prefix);
      const profession =
        sanitizeText(req.body?.profession, 100) ||
        (cat === 'ENTREPRISE'
          ? 'Entreprise de Services'
          : cat === 'FOURNISSEUR'
            ? 'Fournisseur Grossiste'
            : cat === 'VENDEUR'
              ? 'Vendeur Matériaux'
              : 'Expert Indépendant');
      const departmentId = sanitizeText(req.body?.departmentId, 60) || inferDepartmentId(profession, db.departments);
      const providerId = `${cat === 'ENTREPRISE' ? 'comp' : cat === 'VENDEUR' ? 'ven' : cat === 'FOURNISSEUR' ? 'fou' : 'exp'}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const idDocTypeRaw = sanitizeText(req.body?.idDocType, 40).toUpperCase() as IdentityDocumentType;
      const idDocType: IdentityDocumentType = VALID_ID_DOC_TYPES.includes(idDocTypeRaw)
        ? idDocTypeRaw
        : 'CARTE_ELECTEUR';
      const idDocPhotoUrl = isSafeAttachmentDataUrl(req.body?.idDocPhotoUrl) || isSafeRemoteMediaUrl(req.body?.idDocPhotoUrl);
      const diplomaDocUrl = isSafeAttachmentDataUrl(req.body?.diplomaDocUrl) || isSafeRemoteMediaUrl(req.body?.diplomaDocUrl);
      const clientAuthVerdict = req.body?.documentAuthenticity as DocumentAuthenticityResult | undefined;
      if (idDocPhotoUrl && clientAuthVerdict?.verdict === 'DOCUMENT_NON_AUTHENTIQUE') {
        res.status(400).json({
          error: 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL',
        });
        return;
      }
      const diplomaAuthentic = Boolean(
        cat === 'EXPERT' &&
          diplomaDocUrl &&
          req.body?.diplomaAuthenticity?.verdict !== 'DOCUMENT_NON_AUTHENTIQUE'
      );

      const createdProvider: ExpertProfile = {
        id: providerId,
        userId,
        accountType: role,
        accountCategory: cat,
        matricule,
        name,
        profession,
        departmentId,
        province,
        commune,
        quartier: quartier || undefined,
        currentProvince: province,
        currentCommune: commune,
        canTravel,
        dispoNow: false,
        gpsLat,
        gpsLng,
        zones: [commune],
        phone,
        email: '',
        priceCdf: null,
        priceLabel: 'Prix sur devis',
        description: sanitizeText(req.body?.description, 400) || `${profession} disponible à ${commune} (${province}).`,
        verified: diplomaAuthentic,
        idVerified: false,
        whatsappVerified,
        verificationTier: diplomaAuthentic ? 'NIVEAU_2' : 'NIVEAU_1',
        idDocumentDataUrl: idDocPhotoUrl || undefined,
        regulatedCertDataUrl: diplomaDocUrl || undefined,
        availability: 'Disponible',
        rating: 0,
        reviewCount: 0,
        viewsCount: 0,
        requestsCount: 0,
        declaredRevenueCdf: 0,
        avatarKey: cat === 'EXPERT' ? 'plombier' : 'entreprise',
        avatarDataUrl: cat === 'ENTREPRISE' ? companyLogoDataUrl || avatarDataUrl : avatarDataUrl,
        companyLogoDataUrl: companyLogoDataUrl || (cat === 'ENTREPRISE' ? avatarDataUrl : undefined),
        realizations: [],
        subscriptionStatus: 'EN ATTENTE',
        subscriptionStartAt: null,
        subscriptionEndAt: null,
        createdAt: now,
      };
      provider = createdProvider;
      db.providers.unshift(createdProvider);
      if (idDocPhotoUrl) {
        db.identityVerifications.unshift({
          id: `idv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          userId,
          providerId: createdProvider.id,
          matricule,
          fullName: name,
          phone,
          accountType: cat,
          province,
          commune,
          addressExact: [quartier, avenue, parcelNumber].filter(Boolean).join(', ') || commune,
          idDocType,
          idDocPhotoUrl,
          diplomaDocUrl: diplomaDocUrl || undefined,
          diplomaAutoVerified: diplomaAuthentic,
          authenticity: clientAuthVerdict || {
            verdict: 'EN_ATTENTE_VERIFICATION_MANUELLE',
            confidence: 0.75,
            message: 'EN ATTENTE VÉRIFICATION MANUELLE',
            signals: ['SIGNUP_UPLOAD'],
            checkedBy: 'CLIENT_HEURISTICS',
            checkedAt: now,
          },
          status: 'EN_ATTENTE',
          submittedAt: now,
          updatedAt: now,
        });
      }
    }

    const newUser: StoredUser = {
      id: userId,
      role,
      name,
      email: hasValidEmail ? email : '',
      phone: hasValidPhone ? phone : '',
      whatsappVerified,
      hasSecretCode: Boolean(secretCode),
      conditionsAccepted: true,
      conditionsAcceptedAt: now,
      province,
      commune,
      quartier: quartier || undefined,
      avenue: avenue || undefined,
      parcelNumber: parcelNumber || undefined,
      currentProvince: province,
      currentCommune: commune,
      canTravel,
      gpsLat,
      gpsLng,
      avatarDataUrl: accountChoice === 'ENTREPRISE' ? companyLogoDataUrl || avatarDataUrl : avatarDataUrl,
      companyLogoDataUrl: companyLogoDataUrl || (accountChoice === 'ENTREPRISE' ? avatarDataUrl : undefined),
      matricule,
      jobMatricule,
      jobStatus,
      cvSummary,
      providerId: provider?.id,
      companyId: accountChoice === 'ENTREPRISE' ? provider?.id : undefined,
      suspended: false,
      lastActiveAt: now,
      createdAt: now,
      passwordHash: hashPassword(password),
      secretCodeHash: secretCode ? hashPassword(secretCode) : undefined,
      secretCodeEnc: secretCode ? encryptSecretCode(secretCode) : undefined,
      sessionVersion: 1,
    };

    db.users.unshift(newUser);
    if (Array.isArray(db.registrationDrafts)) {
      db.registrationDrafts = db.registrationDrafts.filter(
        (d) => !(d.phone && normalizeKinshasaPhone(d.phone) === normalizedPhone)
      );
    }
    recordTraceability({
      category: 'INSCRIPTION',
      actorUserId: newUser.id,
      actorName: newUser.name,
      actorMatricule: newUser.matricule,
      actorPhone: newUser.phone,
      province,
      commune,
      quartier: quartier || undefined,
      avenue: avenue || undefined,
      parcelNumber: parcelNumber || undefined,
      gpsLat,
      gpsLng,
      summary: `Inscription ${accountChoice} (${matricule}) — Conditions NAYOpro acceptées (${now})${whatsappVerified ? ' · WhatsApp vérifié' : ''}.`,
      refCode: matricule,
    });
    notifyAdminClientEvent(db, {
      type: 'INSCRIPTION',
      title: `Nouvelle inscription ${accountChoice} (${matricule})`,
      summary: `${newUser.name} (${province} / ${commune}) vient de créer un compte ${accountChoice}.`,
      clientName: newUser.name,
      clientPhone: newUser.phone,
      commune,
      refCode: matricule,
      targetMenu: 'members',
    });
    saveDatabase();
    clearAuthFailures(rateKey);

    const token = signSessionToken(newUser.id, newUser.role, getUserSessionVersion(newUser));
    res.status(201).json({
      token,
      user: sanitizeUser(newUser),
      provider: provider ? sanitizePublicProvider(provider) : null,
    });
  });

  app.post('/api/auth/code-login', async (req, res) => {
    const ip = getClientIp(req);
    const rawIdentifier = sanitizeText(req.body?.identifier || req.body?.phone || req.body?.matricule || req.body?.email, 160);
    const identifierUpper = normalizeCodeLoginId(rawIdentifier);
    const identifierLower = rawIdentifier.trim().toLowerCase();
    const normalizedPhone = normalizeKinshasaPhone(rawIdentifier);
    const secretCode = sanitizeText(req.body?.secretCode, 10).replace(/\s+/g, '');
    const canonicalLockId =
      normalizedPhone.length >= 8
        ? normalizedPhone
        : rawIdentifier.includes('@')
          ? identifierLower
          : identifierUpper || 'empty';
    const lockKey = `${ip}:${canonicalLockId}`;
    const existingLock = codeLoginFailures.get(lockKey);
    const now = Date.now();
    if (existingLock && existingLock.lockedUntil > now) {
      const remainingMin = Math.max(1, Math.ceil((existingLock.lockedUntil - now) / 60000));
      res.status(429).json({
        error: `Compte bloqué 10 minutes après 3 codes secrets erronés. Réessayez dans ${remainingMin} min.`,
      });
      return;
    }

    if (!rawIdentifier || !/^\d{4}$/.test(secretCode)) {
      res.status(400).json({ error: 'Entrez votre téléphone / email / Code Matricule et votre Code Secret à 4 chiffres.' });
      return;
    }

    const db = getDb();
    let user = db.users.find(
      (u) =>
        !u.inactiveCleanedAt &&
        ((u.matricule && normalizeCodeLoginId(u.matricule) === identifierUpper) ||
          (u.jobMatricule && normalizeCodeLoginId(u.jobMatricule) === identifierUpper) ||
          (u.email && rawIdentifier.includes('@') && u.email.toLowerCase() === identifierLower) ||
          (normalizedPhone.length >= 8 && u.phone && isSamePhoneNumber(u.phone, rawIdentifier)))
    );

    const isBossCandidate = isBossAccountMatch(db, user, rawIdentifier);
    if (!user && isBossCandidate) {
      user = ensureAdminAccount();
    }

    let firestoreCodeVerified = false;
    let firestoreMatchedUser = false;
    if (!user) {
      // Fallback sécurisé côté serveur : vérifier le compte existant directement dans Firestore `users`
      const fsUser = await lookupFirestoreUserForLogin(rawIdentifier);
      if (fsUser) {
        firestoreMatchedUser = true;
        if (fsUser.suspended) {
          res.status(403).json({
            error: `Ce compte est bloqué par la sécurité NAYOpro. Contactez l'Administrateur NAYOpro : ${BRAND_INFO.phoneDisplay}.`,
          });
          return;
        }
        if (fsUser.codeSecret && timingSafeEqualSecret(fsUser.codeSecret, secretCode)) {
          firestoreCodeVerified = true;
        }
        const existingById = db.users.find((u) => u.id === fsUser.id);
        if (existingById) {
          user = existingById;
        } else if (firestoreCodeVerified) {
          const nowIso = new Date().toISOString();
          const syncedUser: StoredUser = {
            id: fsUser.id,
            role: fsUser.role,
            name: fsUser.name,
            email: fsUser.email,
            phone: fsUser.phone,
            whatsappVerified: false,
            hasSecretCode: true,
            conditionsAccepted: true,
            conditionsAcceptedAt: nowIso,
            province: fsUser.province,
            commune: fsUser.commune,
            currentProvince: fsUser.province,
            currentCommune: fsUser.commune,
            avatarDataUrl: fsUser.avatarDataUrl,
            companyLogoDataUrl: fsUser.companyLogoDataUrl,
            matricule: fsUser.matricule,
            suspended: false,
            lastActiveAt: nowIso,
            createdAt: nowIso,
            passwordHash: hashPassword(secretCode),
            secretCodeHash: hashPassword(secretCode),
            secretCodeEnc: encryptSecretCode(secretCode),
            sessionVersion: 1,
          };
          db.users.unshift(syncedUser);
          user = syncedUser;
        }
      }
    }

    if (!user && !firestoreMatchedUser) {
      const notFoundMsg = rawIdentifier.includes('@')
        ? 'Email non trouvé.'
        : normalizedPhone.length >= 8
          ? 'Numéro non trouvé.'
          : 'Identifiant ou Code Matricule non trouvé.';
      res.status(401).json({ error: notFoundMsg, reason: 'IDENTIFIER_NOT_FOUND' });
      return;
    }

    let validSecret = Boolean(
      firestoreCodeVerified || (user?.secretCodeHash && verifyPassword(secretCode, user.secretCodeHash))
    );

    if (!validSecret && isBossAccountMatch(db, user, rawIdentifier)) {
      const envPin = process.env.ADMIN_PIN?.trim();
      const envPass = !db.adminCredentialOverriddenAt ? process.env.ADMIN_PASSCODE?.trim() : '';
      if (
        (envPin && timingSafeEqualSecret(secretCode, envPin)) ||
        (envPass && timingSafeEqualSecret(secretCode, envPass)) ||
        (db.adminPinHash && verifyPassword(secretCode, db.adminPinHash)) ||
        (db.adminCredentialHash && verifyPassword(secretCode, db.adminCredentialHash)) ||
        (user?.passwordHash && verifyPassword(secretCode, user.passwordHash))
      ) {
        validSecret = true;
      } else {
        const fsBossUser = await lookupFirestoreUserForLogin(rawIdentifier);
        if (fsBossUser?.codeSecret && timingSafeEqualSecret(fsBossUser.codeSecret, secretCode)) {
          validSecret = true;
        }
      }
    }

    if (!user || !validSecret) {
      const prev = codeLoginFailures.get(lockKey);
      const count = (prev && prev.lockedUntil <= now ? prev.count : 0) + 1;
      if (count >= CODE_MAX_FAILURES) {
        codeLoginFailures.set(lockKey, { count, lockedUntil: now + CODE_LOCKOUT_MS });
        res.status(429).json({
          error: '3 tentatives incorrectes : accès bloqué pendant 10 minutes pour votre sécurité.',
          reason: 'WRONG_CODE',
        });
        return;
      }
      codeLoginFailures.set(lockKey, { count, lockedUntil: 0 });
      res.status(401).json({
        error: `Code incorrect (${CODE_MAX_FAILURES - count} essai(s) restant(s)).`,
        reason: 'WRONG_CODE',
      });
      return;
    }

    if (user.suspended && !isBossAccountMatch(db, user, rawIdentifier)) {
      res.status(403).json({
        error: `Ce compte est bloqué par la sécurité NAYOpro. Contactez l'Administrateur NAYOpro : ${BRAND_INFO.phoneDisplay}.`,
      });
      return;
    }
    if (user.suspended && isBossAccountMatch(db, user, rawIdentifier)) {
      user.suspended = false;
    }

    codeLoginFailures.delete(lockKey);
    clearCodeLoginFailuresForUser({ rawIdentifier, user });
    user.lastActiveAt = new Date().toISOString();
    user.warned55At = null;
    saveDatabase();

    if (isBossAccountMatch(db, user, rawIdentifier)) {
      if (!rawIdentifier.includes('@')) {
        res.status(401).json({
          error: `Connexion Boss par Email uniquement (${BOSS_EMAIL}).`,
        });
        return;
      }
      const challengePayload = await createAndSendBoss2faChallenge(req, db, {
        user,
        loginFlow: 'code',
        channelRaw: req.body?.channel,
      });
      if ('blocked' in challengePayload) {
        res.status(503).json({
          error: challengePayload.error,
          emailConfigured: false,
          blocked: true,
        });
        return;
      }
      res.json(challengePayload);
      return;
    }

    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    const token = signSessionToken(user.id, user.role, getUserSessionVersion(user));
    res.json({ token, user: sanitizeUser(user), provider });
  });

  app.post('/api/auth/forgot-secret-code', (req, res) => {
    const ip = getClientIp(req);
    const phone = sanitizeText(req.body?.phone, 40);
    const normalizedPhone = normalizeKinshasaPhone(phone);
    const rateKey = `forgot-secret:${ip}:${normalizedPhone || 'empty'}`;
    const limit = checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({ error: 'Trop de tentatives de réinitialisation. Patientez quelques minutes.' });
      return;
    }

    const verificationToken = sanitizeText(req.body?.verificationToken, 100);
    if (normalizedPhone.length < 9) {
      recordAuthFailure(rateKey);
      res.status(400).json({ error: 'Numéro WhatsApp invalide.' });
      return;
    }

    const hasLiveGateway = Boolean(process.env.WHATSAPP_API_TOKEN?.trim());
    const allowSandboxPreview =
      process.env.NODE_ENV !== 'production' &&
      process.env.ENABLE_WHATSAPP_SANDBOX_PREVIEW?.trim().toLowerCase() === 'true';
    if (!hasLiveGateway && !allowSandboxPreview) {
      res.status(503).json({
        error: 'Réinitialisation automatique indisponible (passerelle WhatsApp non configurée). Contactez l’Administrateur.',
      });
      return;
    }

    const db = getDb();
    const user = db.users.find(
      (u) => u.role !== 'ADMIN' && !u.inactiveCleanedAt && normalizeKinshasaPhone(u.phone) === normalizedPhone
    );
    if (!user) {
      recordAuthFailure(rateKey);
      res.status(404).json({ error: 'Aucun compte associé à ce numéro WhatsApp.' });
      return;
    }

    if (!verificationToken) {
      recordAuthFailure(rateKey);
      res.status(400).json({ error: 'Vérification OTP WhatsApp obligatoire avant réinitialisation.' });
      return;
    }
    const vt = verifiedWhatsappTokens.get(verificationToken);
    if (!vt || Date.now() > vt.expiresAt || vt.normalizedPhone !== normalizedPhone) {
      recordAuthFailure(rateKey);
      res.status(400).json({ error: 'Vérification WhatsApp invalide ou expirée.' });
      return;
    }
    verifiedWhatsappTokens.delete(verificationToken);
    clearAuthFailures(rateKey);

    const requestedCode = sanitizeText(req.body?.newSecretCode, 10).replace(/\s+/g, '');
    const newSecretCode = /^\d{4}$/.test(requestedCode)
      ? requestedCode
      : String(crypto.randomInt(1000, 10000));
    user.secretCodeHash = hashPassword(newSecretCode);
    user.secretCodeEnc = encryptSecretCode(newSecretCode);
    user.hasSecretCode = true;
    user.lastActiveAt = new Date().toISOString();
    invalidateUserSessions(user);
    const matUpper = (user.matricule || '').toUpperCase();
    const jobMatUpper = (user.jobMatricule || '').toUpperCase();
    for (const key of codeLoginFailures.keys()) {
      if ((matUpper && key.endsWith(`:${matUpper}`)) || (jobMatUpper && key.endsWith(`:${jobMatUpper}`))) {
        codeLoginFailures.delete(key);
      }
    }
    saveDatabase();

    res.json({
      ok: true,
      matricule: user.matricule || user.jobMatricule || '',
      ...(allowSandboxPreview && !hasLiveGateway ? { newSecretCode } : {}),
      message: hasLiveGateway
        ? `Votre nouveau Code Secret à 4 chiffres a été envoyé sur votre WhatsApp (${user.phone}).`
        : `Mode Aperçu Local : nouveau Code Secret généré pour ${user.matricule} (${newSecretCode}).`,
    });
  });

  // LOCALISATION AUTO-GPS & BOUTON "JE SUIS DISPO MAINTENANT"
  app.post('/api/location/ping', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    const currentProvince = sanitizeText(req.body?.currentProvince, 60) || user.currentProvince || user.province || 'Kinshasa';
    const currentCommune = sanitizeText(req.body?.currentCommune, 60) || user.currentCommune || user.commune;
    const rawLat = Number(req.body?.gpsLat);
    const rawLng = Number(req.body?.gpsLng);
    const hasCoords = Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 && Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180;

    user.currentProvince = currentProvince;
    user.currentCommune = currentCommune;
    if (hasCoords) {
      user.gpsLat = Number(rawLat.toFixed(5));
      user.gpsLng = Number(rawLng.toFixed(5));
    }
    user.lastActiveAt = new Date().toISOString();

    let provider: ExpertProfile | null = null;
    if (user.providerId) {
      provider = db.providers.find((p) => p.id === user.providerId) || null;
      if (provider) {
        provider.currentProvince = currentProvince;
        provider.currentCommune = currentCommune;
        if (hasCoords) {
          provider.gpsLat = Number(rawLat.toFixed(5));
          provider.gpsLng = Number(rawLng.toFixed(5));
        }
      }
    }
    saveDatabase();
    res.json({ user: sanitizeUser(user), provider });
  });

  app.post('/api/provider/dispo', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider) {
      res.status(404).json({ error: 'Profil prestataire introuvable.' });
      return;
    }

    const dispoNow = Boolean(req.body?.dispoNow);
    const currentProvince = sanitizeText(req.body?.currentProvince, 60) || provider.currentProvince || provider.province || 'Kinshasa';
    const currentCommune = sanitizeText(req.body?.currentCommune, 60) || provider.currentCommune || provider.commune;
    const dispoMetier = sanitizeText(req.body?.dispoMetier, 100) || provider.profession;
    const durationRaw = sanitizeText(req.body?.duration, 20) || '3h';
    let durationMs = 3 * 3600000;
    if (durationRaw === '1h') durationMs = 3600000;
    else if (durationRaw === 'today' || durationRaw === '12h') durationMs = 12 * 3600000;

    provider.dispoNow = dispoNow;
    provider.dispoMetier = dispoMetier;
    provider.currentProvince = currentProvince;
    provider.currentCommune = currentCommune;
    provider.dispoUntil = dispoNow ? new Date(Date.now() + durationMs).toISOString() : null;
    provider.availability = dispoNow ? 'Disponible' : 'Occupé';
    if (typeof req.body?.canTravel === 'boolean') provider.canTravel = req.body.canTravel;
    if (typeof req.body?.deliveryToday === 'boolean') provider.deliveryToday = req.body.deliveryToday;
    if (typeof req.body?.stockCommune === 'string') provider.stockCommune = sanitizeText(req.body.stockCommune, 60);
    if (typeof req.body?.stockQuantityLabel === 'string') provider.stockQuantityLabel = sanitizeText(req.body.stockQuantityLabel, 100);

    if (user) {
      user.currentProvince = currentProvince;
      user.currentCommune = currentCommune;
    }

    saveDatabase();
    res.json({ provider });
  });

  // RECHERCHE INTELLIGENTE À 3 NIVEAUX (JAMAIS VIDE)
  app.get('/api/search/smart', (req, res) => {
    const db = getDb();
    const qRaw = sanitizeText(req.query.q, 100);
    const q = normalizeSearchStr(qRaw);
    const province = sanitizeText(req.query.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.query.commune, 60);
    const category = sanitizeText(req.query.category, 60);
    const typeFilter = sanitizeText(req.query.type, 20).toUpperCase(); // EXPERT | VENDEUR | ENTREPRISE
    const userLat = Number(req.query.userLat);
    const userLng = Number(req.query.userLng);
    const origin =
      Number.isFinite(userLat) && Number.isFinite(userLng)
        ? { lat: userLat, lng: userLng }
        : getCommuneCoords(commune || undefined, province !== 'all' ? province : 'Kinshasa');

    const activeProviders = db.providers.filter((p) => p.subscriptionStatus === 'ACTIF');
    const sellerMaterialsMap = new Map<string, string>();
    for (const mat of db.materials) {
      const prev = sellerMaterialsMap.get(mat.sellerId) || '';
      sellerMaterialsMap.set(mat.sellerId, `${prev} ${mat.name} ${mat.category} ${mat.description}`);
    }

    const matchesQueryAndCat = (p: ExpertProfile): boolean => {
      if (typeFilter && ['EXPERT', 'VENDEUR', 'ENTREPRISE'].includes(typeFilter) && p.accountCategory !== typeFilter) {
        return false;
      }
      if (category && category !== 'all' && p.departmentId !== category) {
        return false;
      }
      if (!q) return true;
      const haystack = normalizeSearchStr(
        [
          p.name,
          p.profession,
          p.dispoMetier || '',
          p.description,
          p.commune,
          p.currentCommune || '',
          ...(p.servicesList || []),
          ...(p.productsSummary || []),
          sellerMaterialsMap.get(p.id) || '',
        ].join(' ')
      );
      return q.split(/\s+/).every((tok) => haystack.includes(tok));
    };

    const filtered = activeProviders.filter(matchesQueryAndCat);
    const neighbors = commune && commune !== 'all' ? getNeighboringCommunes(commune, province) : [];
    const neighborSet = new Set(neighbors.map((n) => n.toLowerCase()));

    const scoreProvider = (p: ExpertProfile) => {
      const coords = getProviderCoords(p);
      const distanceKm = Math.round(haversineDistanceKm(origin, coords) * 10) / 10;
      const etaMinutes = estimateDrivingMinutes(distanceKm);
      const effProvince = p.currentProvince || p.province || 'Kinshasa';
      const effCommune = p.currentCommune || p.commune;
      const sameCommune = Boolean(commune && commune !== 'all' && effCommune.toLowerCase() === commune.toLowerCase());
      return {
        provider: sanitizePublicProvider(p),
        distanceKm,
        etaMinutes,
        sameCommune,
        effProvince,
        effCommune,
      };
    };

    const sortBucket = (a: ReturnType<typeof scoreProvider>, b: ReturnType<typeof scoreProvider>) => {
      const aDispoHere = (a.sameCommune && a.provider.dispoNow) ? 1 : 0;
      const bDispoHere = (b.sameCommune && b.provider.dispoNow) ? 1 : 0;
      if (aDispoHere !== bDispoHere) return bDispoHere - aDispoHere;
      const aDispo = a.provider.dispoNow ? 1 : 0;
      const bDispo = b.provider.dispoNow ? 1 : 0;
      if (aDispo !== bDispo) return bDispo - aDispo;
      if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
      return b.provider.rating - a.provider.rating;
    };

    const scored = filtered.map(scoreProvider);
    const level1: typeof scored = [];
    const level2: typeof scored = [];
    const level3: typeof scored = [];

    for (const item of scored) {
      const sameProv = province === 'all' || item.effProvince.toLowerCase() === province.toLowerCase();
      if (commune && commune !== 'all') {
        if (sameProv && item.effCommune.toLowerCase() === commune.toLowerCase()) {
          level1.push(item);
        } else if (sameProv && neighborSet.has(item.effCommune.toLowerCase())) {
          level2.push(item);
        } else if (sameProv || item.provider.canTravel) {
          level3.push(item);
        }
      } else if (sameProv) {
        level1.push(item);
      } else if (item.provider.canTravel) {
        level3.push(item);
      }
    }

    level1.sort(sortBucket);
    level2.sort(sortBucket);
    level3.sort(sortBucket);

    res.json({
      level1,
      level2,
      level3,
      neighborsChecked: neighbors,
      totalFound: level1.length + level2.length + level3.length,
    });
  });

  app.patch('/api/client/profile', requireAuth, requireRole('CLIENT'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    if (typeof req.body?.quartier === 'string') {
      user.quartier = sanitizeText(req.body.quartier, 80);
    }
    if (typeof req.body?.province === 'string' && req.body.province.trim()) {
      user.province = sanitizeText(req.body.province, 60);
    }
    if (typeof req.body?.commune === 'string' && req.body.commune.trim()) {
      user.commune = sanitizeText(req.body.commune, 60);
    }
    if (typeof req.body?.gpsLat === 'number' && typeof req.body?.gpsLng === 'number') {
      const lat = req.body.gpsLat;
      const lng = req.body.gpsLng;
      if (Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lng) && lng >= -180 && lng <= 180) {
        user.gpsLat = Number(lat.toFixed(5));
        user.gpsLng = Number(lng.toFixed(5));
      }
    }
    if (req.body?.photoAuthenticity?.isAiSuspected === true || req.body?.logoAuthenticity?.isAiSuspected === true) {
      res.status(400).json({ error: AI_PHOTO_REJECT_MESSAGE });
      return;
    }
    const avatarDataUrl =
      isSafeRemoteMediaUrl(req.body?.avatarDataUrl) ||
      isSafeAttachmentDataUrl(req.body?.avatarDataUrl);
    if (avatarDataUrl) {
      user.avatarDataUrl = avatarDataUrl;
      if (user.providerId) {
        const prov = db.providers.find((p) => p.id === user.providerId);
        if (prov) prov.avatarDataUrl = avatarDataUrl;
      }
    }
    const companyLogoDataUrl =
      isSafeRemoteMediaUrl(req.body?.companyLogoDataUrl) ||
      isSafeAttachmentDataUrl(req.body?.companyLogoDataUrl);
    if (companyLogoDataUrl) {
      user.companyLogoDataUrl = companyLogoDataUrl;
      if (user.providerId) {
        const prov = db.providers.find((p) => p.id === user.providerId);
        if (prov) prov.companyLogoDataUrl = companyLogoDataUrl;
      }
    }
    saveDatabase();
    res.json({ user: sanitizeUser(user) });
  });

  // ÉTAPE 2 OBLIGATOIRE : Un Client inscrit peut devenir Expert, Vendeur Marché ou Entreprise
  app.post('/api/client/upgrade', requireAuth, requireRole('CLIENT'), (req: AuthenticatedRequest, res) => {
    if (req.authUser?.isClientPreview) {
      res.status(403).json({ error: 'Action désactivée en mode Aperçu Client.' });
      return;
    }
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte Client introuvable.' });
      return;
    }
    if (user.role !== 'CLIENT') {
      res.status(400).json({ error: 'Votre compte possède déjà un profil professionnel ou administrateur.' });
      return;
    }

    if (req.body?.conditionsAccepted === false) {
      res.status(400).json({ error: "Veuillez accepter les Conditions NAYOpro pour passer au compte professionnel." });
      return;
    }
    const targetRaw = sanitizeText(req.body?.targetType, 20).toUpperCase();
    if (targetRaw !== 'EXPERT' && targetRaw !== 'VENDEUR' && targetRaw !== 'FOURNISSEUR' && targetRaw !== 'ENTREPRISE') {
      res.status(400).json({ error: 'Type de compte invalide (EXPERT, VENDEUR, FOURNISSEUR ou ENTREPRISE).' });
      return;
    }
    const accountCategory: AccountCategory = targetRaw as AccountCategory;
    const nextRole: UserRole = accountCategory === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE';
    const prefix: MatriculePrefix =
      accountCategory === 'ENTREPRISE'
        ? 'EN'
        : accountCategory === 'VENDEUR'
          ? 'VD'
          : accountCategory === 'FOURNISSEUR'
            ? 'FO'
            : 'EX';

    const displayName = sanitizeText(req.body?.name, 100) || user.name;
    const province = sanitizeText(req.body?.province, 60) || user.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user.commune;
    const quartier = sanitizeText(req.body?.quartier, 80);
    const profession =
      sanitizeText(req.body?.profession, 100) ||
      (accountCategory === 'ENTREPRISE'
        ? 'Entreprise de Services'
        : accountCategory === 'FOURNISSEUR'
          ? 'Fournisseur Grossiste'
          : accountCategory === 'VENDEUR'
            ? 'Vendeur Matériaux'
            : 'Expert Indépendant');

    if (!profession || !province || !commune) {
      res.status(400).json({ error: 'Veuillez renseigner votre métier/activité, Province et Ville / Commune.' });
      return;
    }

    const departmentId = sanitizeText(req.body?.departmentId, 60) || inferDepartmentId(profession, db.departments);
    const description =
      sanitizeText(req.body?.description, 800) ||
      `${accountCategory === 'ENTREPRISE' ? 'Entreprise' : accountCategory === 'VENDEUR' ? 'Vendeur' : 'Expert'} actif sur NAYOpro (${province} · ${commune}).`;
    const priceInput = sanitizeText(req.body?.priceLabel, 60);
    const numericPrice = Number(req.body?.priceCdf);
    const rawLat = Number(req.body?.gpsLat);
    const rawLng = Number(req.body?.gpsLng);
    const gpsLat = Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 ? Number(rawLat.toFixed(5)) : null;
    const gpsLng = Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180 ? Number(rawLng.toFixed(5)) : null;
    const zonesRaw = Array.isArray(req.body?.zones) ? req.body.zones : [commune];
    const zones = zonesRaw.map((z: unknown) => sanitizeText(z, 40)).filter(Boolean);

    const now = new Date().toISOString();
    const matricule = generateNextMatricule(prefix);
    const providerId = `${
      accountCategory === 'ENTREPRISE' ? 'comp' : accountCategory === 'VENDEUR' ? 'ven' : 'exp'
    }-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;

    const idDocTypeRaw = sanitizeText(req.body?.idDocType, 40).toUpperCase() as IdentityDocumentType;
    const idDocType: IdentityDocumentType = VALID_ID_DOC_TYPES.includes(idDocTypeRaw)
      ? idDocTypeRaw
      : 'CARTE_ELECTEUR';
    const idDocPhotoUrl = isSafeAttachmentDataUrl(req.body?.idDocPhotoUrl) || isSafeRemoteMediaUrl(req.body?.idDocPhotoUrl);
    const diplomaDocUrl = isSafeAttachmentDataUrl(req.body?.diplomaDocUrl) || isSafeRemoteMediaUrl(req.body?.diplomaDocUrl);
    const upgradeAvatarUrl =
      isSafeRemoteMediaUrl(req.body?.avatarDataUrl) ||
      isSafeAttachmentDataUrl(req.body?.avatarDataUrl) ||
      user.avatarDataUrl;
    const upgradeLogoUrl =
      isSafeRemoteMediaUrl(req.body?.companyLogoDataUrl) ||
      isSafeAttachmentDataUrl(req.body?.companyLogoDataUrl) ||
      user.companyLogoDataUrl;
    if (req.body?.avatarAuthenticity?.isAiSuspected === true || req.body?.logoAuthenticity?.isAiSuspected === true) {
      res.status(400).json({ error: AI_PHOTO_REJECT_MESSAGE });
      return;
    }
    if (accountCategory === 'ENTREPRISE' && !upgradeLogoUrl) {
      res.status(400).json({ error: "Le logo de l'entreprise est obligatoire pour finaliser le profil ENTREPRISE." });
      return;
    }
    if (accountCategory === 'FOURNISSEUR' && !upgradeAvatarUrl) {
      res.status(400).json({ error: 'Votre photo personnelle est obligatoire pour finaliser le profil FOURNISSEUR.' });
      return;
    }
    if (accountCategory === 'VENDEUR' && !upgradeAvatarUrl) {
      res.status(400).json({ error: 'Votre photo de profil est obligatoire pour finaliser le profil VENDEUR.' });
      return;
    }
    if (accountCategory === 'EXPERT' && !upgradeAvatarUrl) {
      res.status(400).json({ error: 'Votre photo de profil est obligatoire pour finaliser le profil EXPERT.' });
      return;
    }
    const clientAuthVerdict = req.body?.documentAuthenticity as DocumentAuthenticityResult | undefined;
    if (idDocPhotoUrl && clientAuthVerdict?.verdict === 'DOCUMENT_NON_AUTHENTIQUE') {
      res.status(400).json({
        error: 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL',
      });
      return;
    }
    const diplomaAuthentic = Boolean(
      accountCategory === 'EXPERT' &&
        diplomaDocUrl &&
        req.body?.diplomaAuthenticity?.verdict !== 'DOCUMENT_NON_AUTHENTIQUE'
    );

    const provider: ExpertProfile = {
      id: providerId,
      userId: user.id,
      accountType: nextRole,
      accountCategory,
      matricule,
      name: displayName,
      profession,
      departmentId,
      province,
      commune,
      quartier: quartier || undefined,
      gpsLat,
      gpsLng,
      zones: zones.length > 0 ? zones : [commune],
      phone: user.phone,
      email: '',
      priceCdf: Number.isFinite(numericPrice) && numericPrice > 0 ? numericPrice : null,
      priceLabel:
        priceInput ||
        (Number.isFinite(numericPrice) && numericPrice > 0
          ? `${numericPrice.toLocaleString('fr-FR')} CDF`
          : 'Prix sur devis'),
      description,
      verified: diplomaAuthentic,
      idVerified: false,
      verificationTier: diplomaAuthentic ? 'NIVEAU_2' : 'NIVEAU_1',
      idDocumentDataUrl: idDocPhotoUrl || undefined,
      regulatedCertDataUrl: diplomaDocUrl || undefined,
      availability: 'Disponible',
      rating: 0,
      reviewCount: 0,
      viewsCount: 0,
      requestsCount: 0,
      declaredRevenueCdf: 0,
      avatarKey: accountCategory === 'EXPERT' ? 'plombier' : 'entreprise',
      avatarDataUrl: accountCategory === 'ENTREPRISE' ? upgradeLogoUrl || upgradeAvatarUrl : upgradeAvatarUrl,
      companyLogoDataUrl: upgradeLogoUrl || (accountCategory === 'ENTREPRISE' ? upgradeAvatarUrl : undefined),
      activities:
        accountCategory === 'ENTREPRISE' && sanitizeText(req.body?.activities, 200)
          ? sanitizeText(req.body?.activities, 200)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
      servicesList:
        accountCategory === 'ENTREPRISE' && sanitizeText(req.body?.servicesList, 200)
          ? sanitizeText(req.body?.servicesList, 200)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
      productsSummary:
        accountCategory === 'ENTREPRISE' && sanitizeText(req.body?.productsSummary, 200)
          ? sanitizeText(req.body?.productsSummary, 200)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
      commercialOffers:
        accountCategory === 'ENTREPRISE' && sanitizeText(req.body?.commercialOffer, 200)
          ? [sanitizeText(req.body?.commercialOffer, 200)]
          : [],
      realizations: [],
      // RÈGLE D'OR : EN ATTENTE jusqu'au paiement & activation par l'Administrateur NAYOpro
      subscriptionStatus: 'EN ATTENTE',
      subscriptionStartAt: null,
      subscriptionEndAt: null,
      createdAt: now,
    };

    db.providers.unshift(provider);
    if (idDocPhotoUrl) {
      db.identityVerifications.unshift({
        id: `idv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userId: user.id,
        providerId: provider.id,
        matricule,
        fullName: displayName,
        phone: user.phone,
        accountType: accountCategory,
        province,
        commune,
        addressExact: quartier || commune,
        idDocType,
        idDocPhotoUrl,
        diplomaDocUrl: diplomaDocUrl || undefined,
        diplomaAutoVerified: diplomaAuthentic,
        authenticity: clientAuthVerdict || {
          verdict: 'EN_ATTENTE_VERIFICATION_MANUELLE',
          confidence: 0.75,
          message: 'EN ATTENTE VÉRIFICATION MANUELLE',
          signals: ['UPGRADE_UPLOAD'],
          checkedBy: 'CLIENT_HEURISTICS',
          checkedAt: now,
        },
        status: 'EN_ATTENTE',
        submittedAt: now,
        updatedAt: now,
      });
    }
    user.role = nextRole;
    user.name = displayName;
    user.province = province;
    user.commune = commune;
    user.matricule = matricule;
    user.providerId = provider.id;
    user.companyId = accountCategory === 'ENTREPRISE' ? provider.id : undefined;
    if (upgradeAvatarUrl) user.avatarDataUrl = upgradeAvatarUrl;
    if (upgradeLogoUrl) user.companyLogoDataUrl = upgradeLogoUrl;
    else if (accountCategory === 'ENTREPRISE' && upgradeAvatarUrl) user.companyLogoDataUrl = upgradeAvatarUrl;

    saveDatabase();
    const token = signSessionToken(user.id, user.role, getUserSessionVersion(user));
    res.status(201).json({
      token,
      user: sanitizeUser(user),
      provider,
    });
  });

  app.post('/api/client/job-applicant', requireAuth, requireRole('CLIENT'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    if (!user.jobMatricule) {
      user.jobMatricule = generateNextMatricule('CV');
      user.jobStatus = 'EN ATTENTE';
      saveDatabase();
    }
    res.json({
      user: sanitizeUser(user),
      jobMatricule: user.jobMatricule,
      jobStatus: user.jobStatus || 'EN ATTENTE',
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const ip = getClientIp(req);
    const identifier = sanitizeText(req.body?.identifier || req.body?.email || req.body?.phone, 160);
    const normalizedPhone = normalizeKinshasaPhone(identifier);
    const identifierLower = identifier.trim().toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rateKey = `login:${ip}:${normalizedPhone || identifierLower || 'empty'}`;
    const limit = checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({
        error: `Trop de tentatives de connexion. Réessayez dans ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
      });
      return;
    }

    const db = getDb();
    // Reconnaissance unifiée : téléphone 243... / +243... / 00243... / 08... OU email
    let user = db.users.find(
      (u) =>
        (normalizedPhone.length >= 8 && u.phone && isSamePhoneNumber(u.phone, identifier)) ||
        (identifier.includes('@') && u.email && u.email.toLowerCase() === identifierLower)
    );
    const isBossCandidate = isBossAccountMatch(db, user, identifier);
    if (!user && isBossCandidate) {
      user = ensureAdminAccount();
    }

    if (!user) {
      recordAuthFailure(rateKey);
      res.status(401).json({
        error: identifier.includes('@') ? 'Email non trouvé.' : 'Numéro non trouvé.',
        reason: 'IDENTIFIER_NOT_FOUND',
      });
      return;
    }

    let validPass = Boolean(user.passwordHash && verifyPassword(password, user.passwordHash));
    if (!validPass && isBossCandidate && password.length > 0) {
      const envPass = !db.adminCredentialOverriddenAt ? process.env.ADMIN_PASSCODE?.trim() : '';
      const envPin = process.env.ADMIN_PIN?.trim();
      if (
        (envPass && timingSafeEqualSecret(password, envPass)) ||
        (db.adminCredentialHash && verifyPassword(password, db.adminCredentialHash)) ||
        (/^\d{4}$/.test(password) && envPin && timingSafeEqualSecret(password, envPin)) ||
        (/^\d{4}$/.test(password) && db.adminPinHash && verifyPassword(password, db.adminPinHash)) ||
        (/^\d{4}$/.test(password) && user.secretCodeHash && verifyPassword(password, user.secretCodeHash))
      ) {
        validPass = true;
      }
    }

    if (!validPass) {
      recordAuthFailure(rateKey);
      res.status(401).json({ error: 'Code incorrect.', reason: 'WRONG_CODE' });
      return;
    }
    if (user.suspended && !isBossCandidate) {
      res.status(403).json({
        error: `Ce compte est bloqué par la sécurité NAYOpro. Contactez l'Administrateur NAYOpro : ${BRAND_INFO.phoneDisplay}.`,
      });
      return;
    }
    if (user.suspended && isBossCandidate) {
      user.suspended = false;
      saveDatabase();
    }

    clearAuthFailures(rateKey);

    if (isBossAccountMatch(db, user, identifier)) {
      if (!identifier.includes('@')) {
        res.status(401).json({
          error: `Connexion Boss par Email uniquement (${BOSS_EMAIL}).`,
        });
        return;
      }
      const challengePayload = await createAndSendBoss2faChallenge(req, db, {
        user,
        loginFlow: 'password',
        channelRaw: req.body?.channel,
      });
      if ('blocked' in challengePayload) {
        res.status(503).json({
          error: challengePayload.error,
          emailConfigured: false,
          blocked: true,
        });
        return;
      }
      res.json(challengePayload);
      return;
    }

    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    const token = signSessionToken(user.id, user.role, getUserSessionVersion(user));
    res.json({ token, user: sanitizeUser(user), provider });
  });

  // Accès démonstration rapide strictement désactivé en production et désactivé par défaut hors tests locaux
  app.post('/api/auth/demo-session', (req, res) => {
    const isDemoAllowed =
      process.env.NODE_ENV !== 'production' &&
      process.env.ENABLE_DEMO_SESSION?.trim().toLowerCase() === 'true';
    if (!isDemoAllowed) {
      res.status(403).json({ error: 'La connexion de démonstration sans mot de passe est désactivée.' });
      return;
    }
    const persona = sanitizeText(req.body?.persona, 30);
    const db = getDb();
    let targetUserId = '';
    if (persona === 'EXPERT_PENDING') targetUserId = 'usr-exp-p1';
    else if (persona === 'ENTREPRISE_PENDING') targetUserId = 'usr-comp-p1';
    else if (persona === 'PRESTATAIRE') targetUserId = 'usr-exp-1';
    else if (persona === 'VENDEUR') targetUserId = 'usr-ven-1';
    else if (persona === 'ENTREPRISE') targetUserId = 'usr-comp-1';
    else {
      res.status(400).json({ error: 'Profil démo non autorisé.' });
      return;
    }

    const user = db.users.find((u) => u.id === targetUserId && u.role !== 'ADMIN');
    if (!user || user.suspended) {
      res.status(404).json({ error: 'Profil démo indisponible.' });
      return;
    }
    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    const token = signSessionToken(user.id, user.role, getUserSessionVersion(user));
    res.json({ token, user: sanitizeUser(user), provider });
  });

  // Configuration initiale sécurisée des accès Admin (WhatsApp Fondateur + Mot de passe très fort uniquement)
  app.post('/api/auth/admin-claim', async (req, res) => {
    const startedAt = Date.now();
    try {
      const ip = getClientIp(req);
      const rateKey = `admin-claim:${ip}`;
      const limit = checkAuthRateLimit(rateKey);
      if (!limit.allowed) {
        await sleepMs(Math.max(0, ADMIN_LOGIN_MIN_DELAY_MS - (Date.now() - startedAt)));
        res.setHeader('Retry-After', String(limit.retryAfterSec));
        res.status(429).json({ error: 'Trop de tentatives. Réessayez plus tard.' });
        return;
      }

      const db = getDb();
      const envPass = process.env.ADMIN_PASSCODE?.trim();
      if (envPass || db.adminCredentialHash) {
        recordAuthFailure(rateKey);
        await sleepMs(Math.max(0, ADMIN_LOGIN_MIN_DELAY_MS - (Date.now() - startedAt)));
        res.status(403).json({ error: 'Le compte Administrateur est déjà configuré.' });
        return;
      }

      const expectedClaimToken = process.env.ADMIN_CLAIM_TOKEN?.trim();
      const providedClaimToken = sanitizeText(req.body?.claimToken, 200);
      if (process.env.NODE_ENV === 'production' && !expectedClaimToken) {
        await sleepMs(Math.max(0, ADMIN_LOGIN_MIN_DELAY_MS - (Date.now() - startedAt)));
        res.status(403).json({
          error: 'Initialisation Admin verrouillée en production. Configurez ADMIN_PASSCODE ou ADMIN_CLAIM_TOKEN dans Secrets.',
        });
        return;
      }
      if (expectedClaimToken && (!providedClaimToken || !timingSafeEqualSecret(providedClaimToken, expectedClaimToken))) {
        recordAuthFailure(rateKey);
        await sleepMs(Math.max(0, ADMIN_LOGIN_MIN_DELAY_MS - (Date.now() - startedAt)));
        res.status(403).json({ error: "Jeton d'initialisation Admin invalide ou manquant." });
        return;
      }

      const submittedPhone = normalizeFounderPhone(req.body?.whatsapp ?? req.body?.phone);
      const expectedPhone = normalizeFounderPhone(getEffectiveFounderPhone(db));
      const phoneValid = Boolean(submittedPhone && expectedPhone && timingSafeEqualSecret(submittedPhone, expectedPhone));
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!phoneValid || !isStrongAdminPassword(password)) {
        recordAuthFailure(rateKey);
        await sleepMs(Math.max(0, ADMIN_LOGIN_MIN_DELAY_MS - (Date.now() - startedAt)));
        res.status(400).json({
          error:
            'Numéro WhatsApp Fondateur invalide ou mot de passe trop faible (min. 12 caractères avec majuscules, minuscules, chiffres et symbole).',
        });
        return;
      }

      const hashed = hashPassword(password);
      db.adminCredentialHash = hashed;
      const admin = ensureAdminAccount();
      admin.passwordHash = hashed;
      addAdminLog('Configuration initiale sécurité Admin', admin.phone);
      saveDatabase();
      clearAuthFailures(rateKey);

      const challengePayload = await createAndSendBoss2faChallenge(req, db, {
        user: admin,
        loginFlow: 'claim',
        channelRaw: req.body?.channel,
      });
      await sleepMs(Math.max(0, ADMIN_LOGIN_MIN_DELAY_MS - (Date.now() - startedAt)));
      if ('blocked' in challengePayload) {
        res.status(503).json({
          error: challengePayload.error,
          emailConfigured: false,
          blocked: true,
        });
        return;
      }
      res.status(201).json(challengePayload);
    } catch (err) {
      console.error('admin-claim error:', err);
      await sleepMs(Math.max(0, ADMIN_LOGIN_MIN_DELAY_MS - (Date.now() - startedAt)));
      res.status(500).json({ error: 'Erreur lors de la configuration Admin.' });
    }
  });

  // CONNEXION ADMIN SÉCURISÉE (Numéro 243.../+243.../00243.../08... OU Email Boss dimbelejeremie50@gmail.com + Code)
  // Délai 2s obligatoire par tentative · 3 échecs = blocage 30 min · 5 échecs = bannissement IP 24h · Diagnostic clair
  app.post('/api/auth/admin-login', async (req, res) => {
    const startedAt = Date.now();
    const waitRemainingDelay = async () => {
      const elapsed = Date.now() - startedAt;
      if (elapsed < ADMIN_LOGIN_MIN_DELAY_MS) {
        await sleepMs(ADMIN_LOGIN_MIN_DELAY_MS - elapsed);
      }
    };

    try {
      const ip = getClientIp(req);
      const now = Date.now();
      const db = getDb();
      const existingSec = pruneAndGetAdminIpSecurity(db, ip, now);

      if (existingSec && existingSec.bannedUntil > now) {
        const retrySec = Math.max(60, Math.ceil((existingSec.bannedUntil - now) / 1000));
        await waitRemainingDelay();
        res.setHeader('Retry-After', String(retrySec));
        res.status(403).json({
          error:
            "Accès bloqué pendant 24 heures suite à plusieurs tentatives échouées. Utilisez « J'ai oublié mon code » (Email Boss + 2FA) pour débloquer immédiatement.",
          bannedUntil: existingSec.bannedUntil,
          blockTier: '24h',
        });
        return;
      }

      if (existingSec && existingSec.lockedUntil > now) {
        const nextFailures = (existingSec.failures || ADMIN_LOCKOUT_30M_FAILURES) + 1;
        const whenStr = new Date().toLocaleString('fr-FR');
        if (!db.adminIpSecurity || typeof db.adminIpSecurity !== 'object') {
          db.adminIpSecurity = {};
        }
        if (nextFailures >= ADMIN_IP_BAN_5_FAILURES) {
          const bannedUntil = now + ADMIN_IP_BAN_24H_MS;
          db.adminIpSecurity[ip] = {
            failures: nextFailures,
            lockedUntil: bannedUntil,
            bannedUntil,
            updatedAt: now,
          };
          const country = detectCountryHeaderSync(req);
          const device = formatDeviceLabel(req);
          addAdminLog('Alerte Sécurité : IP bannie 24h (5 échecs Admin)', `IP ${ip} (${country}, ${whenStr})`);
          recordTraceability({
            category: 'BLOCAGE',
            actorName: 'Sécurité Admin NAYOpro',
            actorMatricule: 'ADMIN-SEC',
            summary: `5 tentatives Admin échouées depuis IP ${ip} (${country}) le ${whenStr} -> IP bloquée 24 heures.`,
            refCode: 'ADMIN-BAN-24H',
          });
          emitBossRealtimeAlert({
            type: 'BOSS_5_FAILED',
            severity: 'CRITICAL',
            title: '5 tentatives échouées sur le compte Boss',
            message: `L'adresse IP ${ip} a été bloquée 24h après 5 mots de passe incorrects sur la connexion Boss.`,
            ip,
            country,
            device,
          });
          saveDatabase();
          await waitRemainingDelay();
          res.setHeader('Retry-After', String(Math.ceil(ADMIN_IP_BAN_24H_MS / 1000)));
          res.status(403).json({
            error:
              "Accès bloqué pendant 24 heures suite à 5 tentatives échouées. Utilisez « J'ai oublié mon code » (Email Boss + 2FA) pour débloquer immédiatement.",
            bannedUntil,
            blockTier: '24h',
          });
          return;
        }
        db.adminIpSecurity[ip] = {
          ...existingSec,
          failures: nextFailures,
          updatedAt: now,
        };
        saveDatabase();
        const retrySec = Math.max(60, Math.ceil((existingSec.lockedUntil - now) / 1000));
        await waitRemainingDelay();
        res.setHeader('Retry-After', String(retrySec));
        res.status(429).json({
          error:
            "Accès bloqué pendant 30 minutes suite à plusieurs tentatives échouées. Utilisez « J'ai oublié mon code » (Email Boss + 2FA) si besoin.",
          lockedUntil: existingSec.lockedUntil,
          blockTier: '30m',
        });
        return;
      }

      const rawIdentifier = sanitizeText(req.body?.identifier ?? req.body?.email, 160);
      const adminUserInDb = ensureAdminAccount();
      const expectedEmail = getEffectiveFounderEmail(db);

      const identifierMatchesFounder = Boolean(
        rawIdentifier &&
          rawIdentifier.includes('@') &&
          (isBossEmail(rawIdentifier) || normalizeBossEmail(rawIdentifier) === expectedEmail.toLowerCase())
      );

      const recordFailedAttemptAndRespond = async (
        status401Message: string,
        reason: 'IDENTIFIER_NOT_FOUND' | 'WRONG_CODE'
      ) => {
        if (!db.adminIpSecurity || typeof db.adminIpSecurity !== 'object') {
          db.adminIpSecurity = {};
        }
        const prevFailures =
          existingSec && now - existingSec.updatedAt <= ADMIN_IP_BAN_24H_MS ? existingSec.failures : 0;
        const nextFailures = prevFailures + 1;
        const whenStr = new Date().toLocaleString('fr-FR');

        if (nextFailures >= ADMIN_IP_BAN_5_FAILURES) {
          const bannedUntil = now + ADMIN_IP_BAN_24H_MS;
          db.adminIpSecurity[ip] = {
            failures: nextFailures,
            lockedUntil: bannedUntil,
            bannedUntil,
            updatedAt: now,
          };
          addAdminLog('Alerte Sécurité : IP bannie 24h (5 échecs Admin)', `IP ${ip} (${whenStr})`);
          recordTraceability({
            category: 'BLOCAGE',
            actorName: 'Sécurité Admin NAYOpro',
            actorMatricule: 'ADMIN-SEC',
            summary: `5 tentatives Admin échouées depuis IP ${ip} le ${whenStr} -> IP bloquée 24 heures.`,
            refCode: 'ADMIN-BAN-24H',
          });
          emitBossRealtimeAlert({
            type: 'BOSS_5_FAILED',
            severity: 'CRITICAL',
            title: '5 tentatives échouées sur le compte Boss',
            message: `L'adresse IP ${ip} a été bloquée 24h après 5 mots de passe incorrects sur la connexion Boss.`,
            ip,
            country: detectCountryHeaderSync(req),
            device: formatDeviceLabel(req),
          });
          saveDatabase();
          await waitRemainingDelay();
          res.setHeader('Retry-After', String(Math.ceil(ADMIN_IP_BAN_24H_MS / 1000)));
          res.status(403).json({
            error:
              "Accès bloqué pendant 24 heures suite à 5 tentatives échouées. Utilisez « J'ai oublié mon code » (Email Boss + 2FA) pour débloquer immédiatement.",
            bannedUntil,
            blockTier: '24h',
          });
          return;
        }

        if (nextFailures === ADMIN_LOCKOUT_30M_FAILURES) {
          const lockedUntil = now + ADMIN_LOCKOUT_30M_MS;
          db.adminIpSecurity[ip] = {
            failures: nextFailures,
            lockedUntil,
            bannedUntil: 0,
            updatedAt: now,
          };
          addAdminLog('Alerte Sécurité : 3 échecs connexion Admin', `IP ${ip} — bloqué 30 min (${whenStr})`);
          recordTraceability({
            category: 'BLOCAGE',
            actorName: 'Sécurité Admin NAYOpro',
            actorMatricule: 'ADMIN-SEC',
            summary: `3 tentatives Admin échouées depuis IP ${ip} le ${whenStr} -> accès bloqué 30 minutes.`,
            refCode: 'ADMIN-LOCK-30M',
          });
          saveDatabase();
          await waitRemainingDelay();
          res.setHeader('Retry-After', String(Math.ceil(ADMIN_LOCKOUT_30M_MS / 1000)));
          res.status(429).json({
            error:
              "Accès bloqué pendant 30 minutes suite à 3 essais ratés. Utilisez « J'ai oublié mon code » si besoin.",
            lockedUntil,
            blockTier: '30m',
          });
          return;
        }

        db.adminIpSecurity[ip] = {
          failures: nextFailures,
          lockedUntil: 0,
          bannedUntil: 0,
          updatedAt: now,
        };
        saveDatabase();
        await waitRemainingDelay();
        res.status(401).json({ error: status401Message, reason });
      };

      if (!identifierMatchesFounder) {
        await recordFailedAttemptAndRespond(
          rawIdentifier && !rawIdentifier.includes('@')
            ? 'Connexion Boss par Email uniquement (dimbelejeremie50@gmail.com).'
            : 'Email non trouvé.',
          'IDENTIFIER_NOT_FOUND'
        );
        return;
      }

      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const envPass = !db.adminCredentialOverriddenAt ? process.env.ADMIN_PASSCODE?.trim() : '';
      const envPin = process.env.ADMIN_PIN?.trim();
      let validPass = false;
      if (password.length > 0) {
        if (envPass && timingSafeEqualSecret(password, envPass)) {
          validPass = true;
        } else if (db.adminCredentialHash && verifyPassword(password, db.adminCredentialHash)) {
          validPass = true;
        } else if (adminUserInDb.passwordHash && verifyPassword(password, adminUserInDb.passwordHash)) {
          validPass = true;
        } else if (/^\d{4}$/.test(password)) {
          if (envPin && timingSafeEqualSecret(password, envPin)) validPass = true;
          else if (db.adminPinHash && verifyPassword(password, db.adminPinHash)) validPass = true;
          else if (adminUserInDb.secretCodeHash && verifyPassword(password, adminUserInDb.secretCodeHash)) validPass = true;
        }
      }

      if (!validPass) {
        await recordFailedAttemptAndRespond('Code incorrect.', 'WRONG_CODE');
        return;
      }

      // Identifiant + 1er code valides -> DOUBLE VÉRIFICATION (2FA) OBLIGATOIRE POUR LE BOSS UNIQUEMENT
      if (db.adminIpSecurity && db.adminIpSecurity[ip]) {
        delete db.adminIpSecurity[ip];
      }
      clearCodeLoginFailuresForUser({ rawIdentifier, user: adminUserInDb });
      const challengePayload = await createAndSendBoss2faChallenge(req, db, {
        user: adminUserInDb,
        loginFlow: 'admin',
        channelRaw: req.body?.channel,
      });

      await waitRemainingDelay();
      if ('blocked' in challengePayload) {
        res.status(503).json({
          error: challengePayload.error,
          emailConfigured: false,
          blocked: true,
        });
        return;
      }
      res.json(challengePayload);
    } catch (err) {
      console.error('admin-login error:', err);
      await waitRemainingDelay();
      res.status(500).json({ error: 'Erreur lors de la vérification serveur.' });
    }
  });

  async function finalizeBossLoginWithDeviceCheck(
    req: Request,
    res: Response,
    methodLabel: string,
    target?: { userId: string; targetRole: UserRole }
  ): Promise<void> {
    const db = getDb();
    const geo = await resolveIpGeoLocation(req);
    const ip = geo.ip;
    const country = geo.isTest ? 'TEST' : `${geo.city}, ${geo.countryName}`;
    const device = formatDeviceLabel(req);
    const uaHash = computeUaHash(req);
    const nowIso = new Date().toISOString();

    if (db.adminIpSecurity && db.adminIpSecurity[ip]) {
      delete db.adminIpSecurity[ip];
    }
    if (!Array.isArray(db.bossKnownDevices)) {
      db.bossKnownDevices = [];
    }
    const existingDevice = db.bossKnownDevices.find(
      (d) => d.country === country && d.ip === ip && d.uaHash === uaHash
    );
    if (!existingDevice && db.bossKnownDevices.length > 0 && !geo.isTest) {
      emitBossRealtimeAlert({
        type: 'BOSS_NEW_DEVICE',
        severity: 'HIGH',
        title: 'Connexion Boss depuis un nouvel appareil / pays / IP',
        message: `Connexion réussie (${methodLabel}) depuis ${geo.displayLabel}, ${device}.`,
        ip,
        country,
        device,
      });
    }
    if (existingDevice) {
      existingDevice.lastSeen = nowIso;
    } else {
      db.bossKnownDevices.unshift({
        ip,
        country,
        uaHash,
        deviceLabel: device,
        firstSeen: nowIso,
        lastSeen: nowIso,
      });
      if (db.bossKnownDevices.length > 50) {
        db.bossKnownDevices = db.bossKnownDevices.slice(0, 50);
      }
    }

    const targetUser =
      (target && target.userId ? db.users.find((u) => u.id === target.userId) : null) ||
      ensureAdminAccount();
    const finalRole: UserRole = target?.targetRole || targetUser.role || 'ADMIN';
    const token = signSessionToken(targetUser.id, finalRole, getUserSessionVersion(targetUser));
    const provider =
      finalRole !== 'ADMIN' && targetUser.providerId
        ? db.providers.find((p) => p.id === targetUser.providerId) || null
        : null;
    addAdminLog(`Connexion Boss sécurisée (${methodLabel})`, `${geo.displayLabel} · ${device}`, targetUser.name, ip);
    saveDatabase();
    res.json({ token, user: sanitizeUser(targetUser), provider });
  }

  app.post('/api/auth/admin-2fa/verify', async (req, res) => {
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
    const rawCode = String(req.body?.code || '').replace(/\D/g, '').trim();
    if (!challengeId || rawCode.length !== 6) {
      res.status(400).json({ error: 'Entrez le code à 6 chiffres reçu.' });
      return;
    }
    pruneExpiredBoss2faChallenges();
    const challenge = bossPending2faChallenges.get(challengeId);
    if (!challenge) {
      res.status(401).json({ error: 'Code expiré ou session de vérification invalide. Reconnectez-vous.' });
      return;
    }
    if (Date.now() > challenge.expiresAt) {
      bossPending2faChallenges.delete(challengeId);
      res.status(401).json({ error: 'Ce code a expiré (10 minutes). Demandez un nouveau code.' });
      return;
    }
    if (!verifyOtpCode(rawCode, challenge.salt, challenge.codeHash)) {
      challenge.attempts += 1;
      if (challenge.attempts >= BOSS_2FA_MAX_ATTEMPTS) {
        bossPending2faChallenges.delete(challengeId);
        const geo = await resolveIpGeoLocation(req);
        emitBossRealtimeAlert({
          type: 'BOSS_5_FAILED',
          severity: 'CRITICAL',
          title: '5 codes 2FA Boss incorrects',
          message: `Défi 2FA annulé après 5 essais incorrects (${geo.displayLabel}).`,
          ip: geo.ip,
          country: geo.isTest ? 'TEST' : `${geo.city}, ${geo.countryName}`,
          device: formatDeviceLabel(req),
        });
        res.status(403).json({ error: 'Trop de codes incorrects. Reconnectez-vous depuis le début.' });
        return;
      }
      res.status(401).json({
        error: `Code 2FA incorrect (${BOSS_2FA_MAX_ATTEMPTS - challenge.attempts} essai(s) restant(s)).`,
      });
      return;
    }
    const target = { userId: challenge.userId, targetRole: challenge.targetRole };
    bossPending2faChallenges.delete(challengeId);
    await finalizeBossLoginWithDeviceCheck(
      req,
      res,
      `2FA ${challenge.loginFlow.toUpperCase()} / ${challenge.channel.toUpperCase()}`,
      target
    );
  });

  app.post('/api/auth/admin-2fa/resend', async (req, res) => {
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
    const requestedChannel = normalizeBoss2faChannel(req.body?.channel);
    pruneExpiredBoss2faChallenges();
    const challenge = bossPending2faChallenges.get(challengeId);
    if (!challenge) {
      res.status(401).json({ error: 'Session de vérification expirée. Reconnectez-vous.' });
      return;
    }
    const db = getDb();
    const geo = await resolveIpGeoLocation(req);
    const device = formatDeviceLabel(req);
    const newCode = generate6DigitOtp();
    const newSalt = crypto.randomBytes(16).toString('hex');

    const dispatch = await dispatchBoss2faCode(requestedChannel, newCode, db, {
      purpose: challenge.purpose || 'login',
      geo,
      device,
    });
    if (dispatch.status !== 'sent') {
      bossPending2faChallenges.delete(challengeId);
      res.status(503).json({
        error:
          dispatch.notice ||
          'Email non configuré. Va dans Réglages Boss > Email, entre ta clé Resend une fois.',
        emailConfigured: false,
        canConfigureKey: true,
        blocked: true,
      });
      return;
    }

    challenge.codeHash = hashOtpCode(newCode, newSalt);
    challenge.salt = newSalt;
    challenge.expiresAt = Date.now() + BOSS_2FA_TTL_MS;
    challenge.attempts = 0;
    challenge.ip = geo.ip;
    challenge.country = geo.isTest ? 'TEST' : geo.countryName;
    challenge.city = geo.city;
    challenge.isTest = geo.isTest;
    challenge.channel = 'email';
    const bossEmail = getEffectiveFounderEmail(db);
    res.json({
      ok: true,
      channel: 'email' as const,
      expiresInSec: Math.round(BOSS_2FA_TTL_MS / 1000),
      deliveryStatus: 'sent',
      requesterLocation: geo,
      notice: `Nouveau code envoyé par Email à ${bossEmail}, valable 10 minutes. Va ouvrir ton Email pour voir le code.`,
    });
  });

  app.post('/api/auth/admin-2fa/recover', async (req, res) => {
    const geo = await resolveIpGeoLocation(req);
    const ip = geo.ip;
    const now = Date.now();
    const db = getDb();
    const existingSec = pruneAndGetAdminIpSecurity(db, ip, now);
    if (existingSec && existingSec.bannedUntil > now) {
      res.status(403).json({ error: 'Accès bloqué pendant 24 heures suite à trop de tentatives.' });
      return;
    }
    const emailInput = String(req.body?.email || '').trim().toLowerCase();
    const answerInput = normalizeRecoveryAnswer(req.body?.answer);
    if (!isBossEmail(emailInput)) {
      emitBossRealtimeAlert({
        type: 'RECOVERY_FAILED',
        severity: 'HIGH',
        title: 'Tentative de récupération 2FA avec mauvais email',
        message: `Email saisi non autorisé : ${sanitizeText(emailInput, 80) || '(vide)'}.`,
        ip,
        country: geo.isTest ? 'TEST' : `${geo.city}, ${geo.countryName}`,
        device: formatDeviceLabel(req),
      });
      res.status(403).json({ error: 'Seul l’email du Boss (dimbelejeremie50@gmail.com) peut récupérer l’accès 2FA.' });
      return;
    }
    if (!db.boss2faRecoveryAnswerHash) {
      res.status(400).json({
        error: 'Aucune réponse secrète n’est encore enregistrée. Connectez-vous avec 2FA puis configurez-la dans Alertes Boss.',
      });
      return;
    }
    if (!answerInput || !verifyPassword(answerInput, db.boss2faRecoveryAnswerHash)) {
      if (!db.adminIpSecurity || typeof db.adminIpSecurity !== 'object') {
        db.adminIpSecurity = {};
      }
      const nextFailures = (existingSec?.failures || 0) + 1;
      const bannedUntil = nextFailures >= ADMIN_IP_BAN_5_FAILURES ? now + ADMIN_IP_BAN_24H_MS : 0;
      db.adminIpSecurity[ip] = {
        failures: nextFailures,
        lockedUntil: bannedUntil,
        bannedUntil,
        updatedAt: now,
      };
      emitBossRealtimeAlert({
        type: 'RECOVERY_FAILED',
        severity: bannedUntil ? 'CRITICAL' : 'HIGH',
        title: 'Réponse secrète 2FA Boss incorrecte',
        message: `Tentative de récupération échouée (${nextFailures}/5).`,
        ip,
        country: geo.isTest ? 'TEST' : `${geo.city}, ${geo.countryName}`,
        device: formatDeviceLabel(req),
      });
      saveDatabase();
      await sleepMs(1200);
      res.status(401).json({ error: 'Réponse secrète incorrecte.' });
      return;
    }
    await finalizeBossLoginWithDeviceCheck(req, res, 'RÉCUPÉRATION QUESTION SECRÈTE');
  });

  app.get('/api/auth/admin-recovery-info', (_req, res) => {
    const db = getDb();
    res.json({
      question: db.boss2faRecoveryQuestion || 'Quel est le nom de votre plateforme mondiale ?',
      answerConfigured: Boolean(db.boss2faRecoveryAnswerHash),
      emailMasked: maskEmailAddress(getEffectiveFounderEmail(db)),
    });
  });

  app.post('/api/auth/admin-recovery-setup', async (req, res) => {
    const geo = await resolveIpGeoLocation(req);
    const ip = geo.ip;
    const rateKey = `recovery-setup:${ip}`;
    const limit = checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({
        error: `Trop de tentatives. Patientez ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
      });
      return;
    }

    const db = getDb();
    if (db.boss2faRecoveryAnswerHash) {
      res.status(403).json({
        error: 'Une question secrète est déjà enregistrée. Modifiez-la depuis Alertes Boss après connexion.',
      });
      return;
    }

    const emailInput = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const question = sanitizeText(req.body?.question, 180);
    const answerRaw = normalizeRecoveryAnswer(req.body?.answer);

    if (!isBossEmail(emailInput)) {
      recordAuthFailure(rateKey);
      res.status(403).json({ error: 'Seul l’email officiel du Boss (dimbelejeremie50@gmail.com) est autorisé.' });
      return;
    }

    const bossUser = db.users.find((u) => isBossEmail(u.email));
    if (!verifyBossCredential(password, db, bossUser)) {
      recordAuthFailure(rateKey);
      await sleepMs(800);
      res.status(401).json({ error: 'Code ou mot de passe Boss incorrect.' });
      return;
    }

    if (!question || question.length < 5) {
      res.status(400).json({ error: 'La question secrète doit contenir au moins 5 caractères.' });
      return;
    }
    if (!answerRaw || answerRaw.length < 3) {
      res.status(400).json({ error: 'La réponse secrète doit contenir au moins 3 caractères.' });
      return;
    }

    db.boss2faRecoveryQuestion = question;
    db.boss2faRecoveryAnswerHash = hashPassword(answerRaw);
    addAdminLog(
      'Question secrète de secours Boss définie',
      'Configuration initiale depuis Accès secours',
      'Boss NAYO PRO',
      ip
    );
    saveDatabase(db);

    res.json({
      ok: true,
      question,
      answerConfigured: true,
      emailMasked: maskEmailAddress(getEffectiveFounderEmail(db)),
      message: 'Question secrète enregistrée avec succès.',
    });
  });

  app.post('/api/auth/admin-forgot-code/start', async (req, res) => {
    const geo = await resolveIpGeoLocation(req);
    const ip = geo.ip;
    const device = formatDeviceLabel(req);
    const rateKey = `forgot-boss:${ip}`;
    const limit = checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({
        error: `Trop de demandes de réinitialisation. Patientez ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
      });
      return;
    }

    const db = getDb();
    const emailInput = String(req.body?.email || '').trim().toLowerCase();
    if (!isBossEmail(emailInput)) {
      recordAuthFailure(rateKey);
      emitBossRealtimeAlert({
        type: 'RECOVERY_FAILED',
        severity: 'HIGH',
        title: "Tentative « J'ai oublié mon code » avec mauvais email",
        message: `Email non autorisé : ${sanitizeText(emailInput, 80) || '(vide)'}.`,
        ip,
        country: geo.isTest ? 'TEST' : `${geo.city}, ${geo.countryName}`,
        device,
      });
      res.status(403).json({
        error: `Seul l'email officiel du Boss (${BOSS_EMAIL}) est autorisé pour cette récupération.`,
      });
      return;
    }

    const answerConfigured = Boolean(db.boss2faRecoveryAnswerHash);
    if (answerConfigured && db.boss2faRecoveryAnswerHash) {
      const answerInput = normalizeRecoveryAnswer(req.body?.answer);
      if (!answerInput || !verifyPassword(answerInput, db.boss2faRecoveryAnswerHash)) {
        recordAuthFailure(rateKey);
        emitBossRealtimeAlert({
          type: 'RECOVERY_FAILED',
          severity: 'HIGH',
          title: 'Question secrète incorrecte (code oublié Boss)',
          message: `Réponse invalide depuis ${geo.displayLabel}.`,
          ip,
          country: geo.isTest ? 'TEST' : `${geo.city}, ${geo.countryName}`,
          device,
        });
        await sleepMs(900);
        res.status(401).json({ error: 'Réponse à la question secrète incorrecte.' });
        return;
      }
    }

    const now = Date.now();
    for (const [id, item] of bossPendingForgotChallenges.entries()) {
      if (item.expiresAt <= now) bossPendingForgotChallenges.delete(id);
    }

    const bossEmail = getEffectiveFounderEmail(db);
    const code = generate6DigitOtp();
    const salt = crypto.randomBytes(16).toString('hex');
    const challengeId = crypto.randomBytes(24).toString('hex');

    const dispatch = await dispatchBoss2faCode('email', code, db, {
      purpose: 'reset',
      geo,
      device,
    });

    if (dispatch.status !== 'sent') {
      addAdminLog(
        "Demande « J'ai oublié mon code » Boss BLOQUÉE (Email non envoyé)",
        `${geo.displayLabel} · Appareil: ${device}`,
        BOSS_EMAIL,
        ip
      );
      saveDatabase();
      res.status(503).json({
        error:
          dispatch.notice ||
          'Email non configuré. Va dans Réglages Boss > Email, entre ta clé Resend une fois.',
        emailConfigured: false,
        canConfigureKey: true,
        blocked: true,
      });
      return;
    }

    bossPendingForgotChallenges.set(challengeId, {
      challengeId,
      email: bossEmail,
      codeHash: hashOtpCode(code, salt),
      salt,
      expiresAt: now + BOSS_2FA_TTL_MS,
      attempts: 0,
      ip,
      createdAt: now,
    });

    addAdminLog(
      "Demande « J'ai oublié mon code » Boss (2FA Email)",
      `email:sent · ${geo.displayLabel}`,
      BOSS_EMAIL,
      ip
    );
    saveDatabase();
    res.json({
      ok: true,
      challengeId,
      channel: 'email' as const,
      emailMasked: maskEmailAddress(bossEmail),
      expiresInSec: Math.round(BOSS_2FA_TTL_MS / 1000),
      deliveryStatus: 'sent',
      answerConfigured,
      requesterLocation: geo,
      notice: `Code pour RÉINITIALISER ton code Boss envoyé par Email à ${bossEmail}, valable 10 minutes. Va ouvrir ton Email pour voir le code.`,
    });
  });

  app.post('/api/auth/admin-forgot-code/complete', async (req, res) => {
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
    const rawCode = String(req.body?.code || '').replace(/\D/g, '').trim();
    const newCode = typeof req.body?.newCode === 'string' ? req.body.newCode.trim() : '';
    const newSecretAnswer = typeof req.body?.newSecretAnswer === 'string' ? req.body.newSecretAnswer.trim() : '';

    if (!challengeId || rawCode.length !== 6) {
      res.status(400).json({ error: 'Entrez le code à 6 chiffres reçu sur votre Email.' });
      return;
    }
    if (newCode.length < 4 || newCode.length > 128) {
      res.status(400).json({ error: 'Le nouveau code doit contenir au moins 4 caractères (ou 4 chiffres).' });
      return;
    }

    const challenge = bossPendingForgotChallenges.get(challengeId);
    if (!challenge) {
      res.status(401).json({ error: 'Session expirée ou invalide. Recommencez.' });
      return;
    }
    if (Date.now() > challenge.expiresAt) {
      bossPendingForgotChallenges.delete(challengeId);
      res.status(401).json({ error: 'Ce code a expiré (10 minutes). Demandez un nouveau code.' });
      return;
    }
    if (!verifyOtpCode(rawCode, challenge.salt, challenge.codeHash)) {
      challenge.attempts += 1;
      if (challenge.attempts >= BOSS_2FA_MAX_ATTEMPTS) {
        bossPendingForgotChallenges.delete(challengeId);
        res.status(403).json({ error: 'Trop de codes incorrects. Recommencez.' });
        return;
      }
      res.status(401).json({
        error: `Code 2FA incorrect (${BOSS_2FA_MAX_ATTEMPTS - challenge.attempts} essai(s) restant(s)).`,
      });
      return;
    }

    bossPendingForgotChallenges.delete(challengeId);
    const db = getDb();
    const ip = getClientIp(req);
    const hashed = hashPassword(newCode);
    db.adminCredentialHash = hashed;
    db.adminCredentialOverriddenAt = new Date().toISOString();
    const admin = ensureAdminAccount();
    admin.passwordHash = hashed;
    admin.suspended = false;
    if (/^\d{4}$/.test(newCode)) {
      db.adminPinHash = hashed;
      admin.secretCodeHash = hashed;
      admin.secretCodeEnc = encryptSecretCode(newCode);
      admin.hasSecretCode = true;
    }
    if (newSecretAnswer.length >= 2) {
      db.boss2faRecoveryAnswerHash = hashPassword(normalizeRecoveryAnswer(newSecretAnswer));
    }
    if (db.adminIpSecurity && db.adminIpSecurity[ip]) {
      delete db.adminIpSecurity[ip];
    }
    planetaryBlockedIps.delete(ip);
    clearCodeLoginFailuresForUser({ rawIdentifier: admin.phone, user: admin });
    clearCodeLoginFailuresForUser({ rawIdentifier: BOSS_EMAIL, user: admin });
    invalidateUserSessions(admin);
    addAdminLog('Code Boss réinitialisé via Email + 2FA', admin.phone, admin.name, ip);
    saveDatabase();

    await finalizeBossLoginWithDeviceCheck(req, res, 'RÉINITIALISATION CODE + 2FA EMAIL', {
      userId: admin.id,
      targetRole: 'ADMIN',
    });
  });

  app.post('/api/admin/change-password', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    try {
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      if (!isStrongAdminPassword(newPassword)) {
        res.status(400).json({
          error:
            'Le nouveau mot de passe Admin doit contenir au moins 12 caractères avec majuscules, minuscules, chiffres et caractère spécial.',
        });
        return;
      }
      if (process.env.ADMIN_PASSCODE?.trim()) {
        res.status(400).json({
          error: 'Le mot de passe ADMIN_PASSCODE est défini dans Settings → Secrets. Modifiez-le dans Secrets.',
        });
        return;
      }
      const db = getDb();
      if (!db.adminCredentialHash || !verifyPassword(currentPassword, db.adminCredentialHash)) {
        res.status(401).json({ error: 'Mot de passe actuel incorrect.' });
        return;
      }
      const hashed = hashPassword(newPassword);
      db.adminCredentialHash = hashed;
      const admin = ensureAdminAccount();
      admin.passwordHash = hashed;
      invalidateUserSessions(admin, req.authUser?.jti);
      addAdminLog('Modification mot de passe Fondateur', admin.phone);
      saveDatabase();
      const freshToken = signSessionToken(admin.id, 'ADMIN', getUserSessionVersion(admin));
      res.json({ ok: true, token: freshToken, message: 'Mot de passe Admin modifié avec succès.' });
    } catch (err) {
      console.error('admin/change-password error:', err);
      res.status(500).json({ error: 'Erreur lors de la modification du mot de passe Admin.' });
    }
  });

  app.patch('/api/admin/credentials', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const envPass = process.env.ADMIN_PASSCODE?.trim();
      const validCurrent = envPass
        ? timingSafeEqualSecret(currentPassword, envPass)
        : Boolean(db.adminCredentialHash && verifyPassword(currentPassword, db.adminCredentialHash));
      if (!validCurrent) {
        res.status(401).json({ error: 'Mot de passe actuel incorrect.' });
        return;
      }

      const newWhatsappRaw = sanitizeText(req.body?.newWhatsapp ?? req.body?.newPhone, 40);
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (newWhatsappRaw) {
        if (process.env.ADMIN_PHONE?.trim()) {
          res.status(400).json({ error: 'ADMIN_PHONE est défini dans Secrets ; modifiez-le dans Secrets.' });
          return;
        }
        const normPhone = normalizeFounderPhone(newWhatsappRaw);
        if (normPhone.length < 8) {
          res.status(400).json({ error: 'Numéro WhatsApp du Fondateur invalide.' });
          return;
        }
        db.adminPhoneOverride = newWhatsappRaw;
      }

      if (newPassword) {
        if (!isStrongAdminPassword(newPassword)) {
          res.status(400).json({
            error:
              'Le nouveau mot de passe Admin doit contenir au moins 12 caractères avec majuscules, minuscules, chiffres et caractère spécial.',
          });
          return;
        }
        if (envPass) {
          res.status(400).json({ error: 'ADMIN_PASSCODE est défini dans Secrets ; modifiez-le dans Secrets.' });
          return;
        }
        db.adminCredentialHash = hashPassword(newPassword);
      }

      const admin = ensureAdminAccount();
      if (db.adminCredentialHash) admin.passwordHash = db.adminCredentialHash;
      let freshToken: string | undefined;
      if (newWhatsappRaw || newPassword) {
        invalidateUserSessions(admin, req.authUser?.jti);
        freshToken = signSessionToken(admin.id, 'ADMIN', getUserSessionVersion(admin));
      }
      addAdminLog('Mise à jour Identifiants Admin Fondateur', admin.phone);
      saveDatabase();
      res.json({
        ok: true,
        ...(freshToken ? { token: freshToken } : {}),
        adminPhone: getEffectiveFounderPhone(db),
        logs: db.adminLogs,
        message: 'Identifiants Administrateur mis à jour.',
      });
    } catch (err) {
      console.error('admin/credentials error:', err);
      res.status(500).json({ error: 'Erreur lors de la mise à jour des identifiants.' });
    }
  });

  // ========================
  // CLIENT: DEVIS, COMMANDES, AVIS, SIGNALEMENTS
  // ========================
  app.get('/api/my/orders', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const quotes = db.quotes.filter((q) => q.clientId === userId);
    const materialOrders = db.materialOrders.filter((m) => m.clientId === userId);
    const applications = db.applications.filter((a) => a.candidateUserId === userId);
    const invoices = (db.invoices || []).filter((inv) => inv.clientId === userId);
    const demands = (db.waitingDemands || []).filter((d) => d.userId === userId);
    res.json({ quotes, materialOrders, applications, invoices, demands });
  });

  app.post('/api/quotes', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    expireOutdatedSubscriptions();
    const providerId = sanitizeText(req.body?.providerId, 60);
    const primaryProvider = db.providers.find((p) => p.id === providerId && p.subscriptionStatus === 'ACTIF');
    if (!primaryProvider) {
      res.status(403).json({ error: 'Ce prestataire n’est pas actif actuellement et ne peut pas recevoir de demande.' });
      return;
    }

    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    if (primaryProvider.userId === user.id || (user.providerId && user.providerId === primaryProvider.id)) {
      res.status(403).json({ error: 'Vous ne pouvez pas envoyer une demande de devis à votre propre profil.' });
      return;
    }

    const service = sanitizeText(req.body?.service, 140) || primaryProvider.profession;
    const problemCategory = sanitizeText(req.body?.problemCategory, 100) || service;
    const problemChecklist = Array.isArray(req.body?.problemChecklist)
      ? req.body.problemChecklist.map((c: unknown) => sanitizeText(c, 80)).filter(Boolean).slice(0, 8)
      : [];
    const urgencyRaw = sanitizeText(req.body?.urgency, 20);
    const urgency: QuoteRequest['urgency'] =
      urgencyRaw === 'Urgente' || urgencyRaw === "Aujourd'hui" ? urgencyRaw : 'Normale';
    const province = sanitizeText(req.body?.province, 60) || user.province || primaryProvider.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user.commune;
    const quartier = sanitizeText(req.body?.quartier, 80) || user.quartier || '';
    const avenue = sanitizeText(req.body?.avenue, 100) || user.avenue || '';
    const address = sanitizeText(req.body?.address, 200) || `${commune}${quartier ? ` · Q/${quartier}` : ''}`;
    const details = sanitizeText(req.body?.details, 800);
    const desiredDate = sanitizeText(req.body?.desiredDate, 40) || new Date().toISOString().slice(0, 10);
    const budgetCdf = sanitizeText(req.body?.budgetCdf, 80) || 'À discuter';
    const photoName = sanitizeText(req.body?.photoName, 120) || undefined;
    const photosDataUrls = Array.isArray(req.body?.photosDataUrls)
      ? req.body.photosDataUrls.map((p: unknown) => isSafeAttachmentDataUrl(p)).filter((v: string | undefined): v is string => Boolean(v)).slice(0, 4)
      : [];
    const videoDataUrl = isSafeMediaDataUrl(req.body?.videoDataUrl);
    const dispatchToTopDispo = Boolean(req.body?.dispatchToTopDispo);

    if (!service || !details) {
      res.status(400).json({ error: 'Veuillez préciser le problème et les détails de votre demande.' });
      return;
    }

    const targetProviders: ExpertProfile[] = [primaryProvider];
    if (dispatchToTopDispo) {
      const origin = getCommuneCoords(commune, province);
      const nearbyDispo = db.providers
        .filter(
          (p) =>
            p.id !== primaryProvider.id &&
            p.userId !== user.id &&
            p.id !== user.providerId &&
            p.subscriptionStatus === 'ACTIF' &&
            p.accountCategory === primaryProvider.accountCategory &&
            (p.departmentId === primaryProvider.departmentId || p.dispoNow)
        )
        .sort((a, b) => {
          const da = haversineDistanceKm(origin, getProviderCoords(a)) - (a.dispoNow ? 5 : 0);
          const dbDist = haversineDistanceKm(origin, getProviderCoords(b)) - (b.dispoNow ? 5 : 0);
          return da - dbDist;
        })
        .slice(0, 3);
      targetProviders.push(...nearbyDispo);
    }

    const quoteGroupId = `grp-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const createdQuotes: QuoteRequest[] = [];
    const nowIso = new Date().toISOString();

    for (const prov of targetProviders) {
      const quoteNumber = generateNextMatricule('DEV');
      const quote: QuoteRequest = {
        id: `qt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        quoteGroupId,
        quoteNumber,
        clientId: user.id,
        clientName: user.name,
        clientMatricule: user.matricule || 'NAYO-CL-0000',
        clientPhone: user.phone,
        providerId: prov.id,
        providerName: prov.name,
        providerMatricule: prov.matricule,
        service,
        problemCategory,
        problemChecklist,
        urgency,
        province,
        commune,
        quartier: quartier || undefined,
        avenue: avenue || undefined,
        address,
        details,
        photoName,
        photosDataUrls,
        videoDataUrl,
        desiredDate,
        budgetCdf,
        status: 'En attente',
        locked: false,
        createdAt: nowIso,
      };
      db.quotes.unshift(quote);
      prov.requestsCount += 1;
      createdQuotes.push(quote);

      const partnerUser = db.users.find((u) => u.id === prov.userId);
      const quoteText = `Demande de devis ${quoteNumber} (${urgency}) : ${service} (${province} · ${commune}). ${details}`;
      const matchedKeywords = detectSuspectWords(quoteText);
      const existingConv = db.conversations.find(
        (c) => c.clientUserId === user.id && c.partnerUserId === prov.userId
      );
      const msg: ConversationMessage = {
        id: `msg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        senderUserId: user.id,
        senderName: user.name,
        senderRole: user.role,
        senderMatricule: user.matricule || 'NAYO-CL-0000',
        text: quoteText,
        suspectFlagged: matchedKeywords.length > 0,
        matchedKeywords,
        createdAt: nowIso,
      };
      if (existingConv) {
        existingConv.messages.push(msg);
        existingConv.lastMessageAt = nowIso;
        if (matchedKeywords.length > 0) {
          existingConv.hasSuspectWords = true;
          existingConv.suspectKeywords = Array.from(new Set([...existingConv.suspectKeywords, ...matchedKeywords]));
        }
      } else {
        db.conversations.unshift({
          id: `conv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          clientUserId: user.id,
          clientName: user.name,
          clientMatricule: user.matricule || 'NAYO-CL-0000',
          clientPhone: user.phone,
          partnerUserId: prov.userId,
          partnerProviderId: prov.id,
          partnerName: prov.name,
          partnerMatricule: prov.matricule || partnerUser?.matricule || 'NAYO-EX-0000',
          partnerPhone: prov.phone,
          partnerCategory: prov.accountCategory,
          subject: service,
          contextType: prov.accountCategory,
          messages: [msg],
          reported: false,
          reportCount: 0,
          hasSuspectWords: matchedKeywords.length > 0,
          suspectKeywords: matchedKeywords,
          lastMessageAt: nowIso,
          createdAt: nowIso,
        });
      }
    }

    recordTraceability({
      category: 'DEVIS',
      actorUserId: user.id,
      actorName: user.name,
      actorMatricule: user.matricule,
      actorPhone: user.phone,
      targetName: primaryProvider.name,
      targetMatricule: primaryProvider.matricule,
      province,
      commune,
      quartier: quartier || undefined,
      avenue: avenue || undefined,
      summary: `Devis envoyé (${createdQuotes.length} prestataire(s)) : ${service} — ${urgency}.`,
      refCode: createdQuotes[0].quoteNumber,
    });
    notifyAdminClientEvent(db, {
      type: 'DEVIS',
      title: `Nouveau devis ${createdQuotes[0].quoteNumber} (${urgency})`,
      summary: `${user.name} demande « ${service} » auprès de ${primaryProvider.name} (${commune}).`,
      clientName: user.name,
      clientPhone: user.phone,
      commune,
      refCode: createdQuotes[0].quoteNumber,
      targetMenu: 'quotes',
    });

    saveDatabase();
    res.status(201).json({ quote: createdQuotes[0], dispatchedQuotes: createdQuotes, quoteGroupId });
  });

  // RÉPONSE OFFICIELLE PRESTATAIRE AU DEVIS
  app.post('/api/quotes/:id/respond', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    const quote = db.quotes.find((q) => q.id === req.params.id);
    if (!provider || !quote || quote.providerId !== provider.id) {
      res.status(404).json({ error: 'Demande de devis introuvable.' });
      return;
    }
    if (quote.locked) {
      res.status(403).json({ error: 'Ce devis est déjà accepté et verrouillé.' });
      return;
    }

    const description = sanitizeText(req.body?.description, 600);
    const quantity = Math.max(1, Number(req.body?.quantity) || 1);
    const unitPriceCdf = Number(req.body?.unitPriceCdf);
    const totalInput = Number(req.body?.totalCdf);
    const totalCdf =
      Number.isFinite(totalInput) && totalInput > 0
        ? Math.round(totalInput)
        : Number.isFinite(unitPriceCdf) && unitPriceCdf > 0
          ? Math.round(quantity * unitPriceCdf)
          : 0;
    const estimatedDate = sanitizeText(req.body?.estimatedDate, 60) || quote.desiredDate;

    if (!description || totalCdf <= 0) {
      res.status(400).json({ error: 'Description détaillée et montant total valides requis.' });
      return;
    }

    const quoteNumber = quote.quoteNumber || generateNextMatricule('DEV');
    quote.quoteNumber = quoteNumber;
    quote.proposal = {
      quoteNumber,
      description,
      quantity,
      unitPriceCdf: Number.isFinite(unitPriceCdf) && unitPriceCdf > 0 ? Math.round(unitPriceCdf) : Math.round(totalCdf / quantity),
      totalCdf,
      estimatedDate,
      respondedAt: new Date().toISOString(),
    };
    quote.status = 'Proposé';
    saveDatabase();
    res.json({ quote });
  });

  // DÉCISION CLIENT SUR DEVIS (ACCEPTER -> VERROUILLE + FACTURE / REFUSER / NÉGOCIER)
  app.patch('/api/quotes/:id/client-decision', requireAuth, requireRole('CLIENT'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const quote = db.quotes.find((q) => q.id === req.params.id);
    if (!user || !quote || quote.clientId !== user.id) {
      res.status(404).json({ error: 'Devis introuvable.' });
      return;
    }
    if (quote.locked) {
      res.status(403).json({ error: 'Ce devis est verrouillé après acceptation et ne peut plus être modifié.' });
      return;
    }

    const decision = sanitizeText(req.body?.decision, 20).toUpperCase();
    const negotiationNote = sanitizeText(req.body?.negotiationNote, 300);
    const paymentMethodRaw = sanitizeText(req.body?.paymentMethod, 40) as InvoiceRecord['paymentMethod'];
    const paymentMethod: InvoiceRecord['paymentMethod'] =
      paymentMethodRaw || 'Mobile Money';

    let invoice: InvoiceRecord | null = null;
    if (decision === 'ACCEPTER') {
      quote.status = 'Acceptée';
      quote.locked = true;
      const provider = db.providers.find((p) => p.id === quote.providerId);
      const amountCdf = quote.proposal?.totalCdf || extractCdfFromLabel(quote.budgetCdf) || 50000;
      const invoiceNumber = generateNextMatricule('FAC');
      invoice = {
        id: `fac-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        invoiceNumber,
        quoteId: quote.id,
        clientId: user.id,
        clientName: user.name,
        clientMatricule: user.matricule || 'NAYO-CL-0000',
        clientPhone: user.phone,
        providerId: quote.providerId,
        providerName: quote.providerName,
        providerMatricule: quote.providerMatricule || provider?.matricule || 'NAYO-EX-0000',
        providerPhone: provider?.phone || '',
        service: quote.service,
        description: quote.proposal?.description || quote.details,
        amountCdf,
        currency: 'CDF',
        paymentMethod,
        tvaApplicable: false,
        beforePhotos: quote.photosDataUrls || [],
        afterPhotos: [],
        locked: true,
        disputeFlagged: false,
        createdAt: new Date().toISOString(),
      };
      db.invoices.unshift(invoice);
      quote.invoiceId = invoice.id;
      recordTraceability({
        category: 'FACTURE',
        actorUserId: user.id,
        actorName: user.name,
        actorMatricule: user.matricule,
        actorPhone: user.phone,
        targetName: quote.providerName,
        targetMatricule: invoice.providerMatricule,
        province: quote.province,
        commune: quote.commune,
        quartier: quote.quartier,
        avenue: quote.avenue,
        summary: `Devis ${quote.quoteNumber || quote.id} accepté & verrouillé -> Facture ${invoiceNumber} (${amountCdf.toLocaleString('fr-FR')} CDF — TVA non applicable).`,
        refCode: invoiceNumber,
      });
    } else if (decision === 'REFUSER') {
      quote.status = 'Refusée';
    } else if (decision === 'NEGOCIER') {
      quote.status = 'Négociation';
      if (quote.proposal) {
        quote.proposal.negotiationNote = negotiationNote || 'Souhaite discuter du tarif.';
      }
    } else {
      res.status(400).json({ error: 'Décision invalide (ACCEPTER, REFUSER ou NEGOCIER).' });
      return;
    }

    saveDatabase();
    res.json({ quote, invoice });
  });

  // FACTURES OFFICIELLES VERROUILLÉES (NAYO-FAC-XXX — TVA NON APPLICABLE)
  app.get('/api/my/invoices', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    const list =
      user.role === 'ADMIN'
        ? db.invoices || []
        : (db.invoices || []).filter((inv) => inv.clientId === user.id || (user.providerId && inv.providerId === user.providerId));
    res.json({ invoices: list });
  });

  app.post('/api/invoices', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider) {
      res.status(404).json({ error: 'Profil prestataire introuvable.' });
      return;
    }
    const quoteId = sanitizeText(req.body?.quoteId, 60) || undefined;
    const linkedQuote = quoteId ? db.quotes.find((q) => q.id === quoteId && q.providerId === provider.id) : undefined;
    const clientMatriculeInput = sanitizeText(req.body?.clientMatricule, 30).toUpperCase();
    const clientUser = linkedQuote
      ? db.users.find((u) => u.id === linkedQuote.clientId)
      : clientMatriculeInput
        ? db.users.find((u) => u.matricule?.toUpperCase() === clientMatriculeInput)
        : undefined;

    const service = sanitizeText(req.body?.service, 140) || linkedQuote?.service || provider.profession;
    const description = sanitizeText(req.body?.description, 500) || linkedQuote?.proposal?.description || linkedQuote?.details || service;
    const amountCdf = Math.round(Number(req.body?.amountCdf) || linkedQuote?.proposal?.totalCdf || 0);
    const currencyRaw = sanitizeText(req.body?.currency, 10).toUpperCase();
    const currency: CurrencyCode = currencyRaw === 'USD' ? 'USD' : currencyRaw === 'EUR' ? 'EUR' : 'CDF';
    const paymentMethod = (sanitizeText(req.body?.paymentMethod, 40) || 'Mobile Money') as InvoiceRecord['paymentMethod'];
    const beforePhotos = Array.isArray(req.body?.beforePhotos)
      ? req.body.beforePhotos.map((p: unknown) => isSafeAttachmentDataUrl(p)).filter((v: string | undefined): v is string => Boolean(v)).slice(0, 3)
      : linkedQuote?.photosDataUrls || [];
    const afterPhotos = Array.isArray(req.body?.afterPhotos)
      ? req.body.afterPhotos.map((p: unknown) => isSafeAttachmentDataUrl(p)).filter((v: string | undefined): v is string => Boolean(v)).slice(0, 3)
      : [];

    if (amountCdf <= 0 || !service) {
      res.status(400).json({ error: 'Service et montant valides requis pour émettre la facture.' });
      return;
    }

    const invoiceNumber = generateNextMatricule('FAC');
    const invoice: InvoiceRecord = {
      id: `fac-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      invoiceNumber,
      quoteId: linkedQuote?.id,
      clientId: clientUser?.id || linkedQuote?.clientId || 'client-direct',
      clientName: clientUser?.name || linkedQuote?.clientName || sanitizeText(req.body?.clientName, 80) || 'Client NAYOpro',
      clientMatricule: clientUser?.matricule || linkedQuote?.clientMatricule || clientMatriculeInput || 'NAYO-CL-DIRECT',
      clientPhone: clientUser?.phone || linkedQuote?.clientPhone || sanitizeText(req.body?.clientPhone, 30) || '',
      providerId: provider.id,
      providerName: provider.name,
      providerMatricule: provider.matricule || 'NAYO-EX-0000',
      providerPhone: provider.phone,
      service,
      description,
      amountCdf,
      currency,
      paymentMethod,
      tvaApplicable: false,
      beforePhotos,
      afterPhotos,
      locked: true,
      disputeFlagged: false,
      createdAt: new Date().toISOString(),
    };
    db.invoices.unshift(invoice);
    if (linkedQuote) {
      linkedQuote.invoiceId = invoice.id;
      linkedQuote.locked = true;
      if (linkedQuote.status !== 'Terminée') linkedQuote.status = 'Terminée';
    }
    provider.declaredRevenueCdf += amountCdf;

    recordTraceability({
      category: 'FACTURE',
      actorUserId: user?.id,
      actorName: provider.name,
      actorMatricule: provider.matricule,
      actorPhone: provider.phone,
      targetName: invoice.clientName,
      targetMatricule: invoice.clientMatricule,
      province: provider.province,
      commune: provider.commune,
      summary: `Facture officielle ${invoiceNumber} générée (${amountCdf.toLocaleString('fr-FR')} CDF — TVA non applicable).`,
      refCode: invoiceNumber,
    });
    saveDatabase();
    res.status(201).json({ invoice });
  });

  app.patch('/api/invoices/:id', requireAuth, (_req, res) => {
    res.status(403).json({
      error: 'Sécurité NAYOpro : une facture officielle est verrouillée et ne peut jamais être modifiée.',
    });
  });

  app.delete('/api/invoices/:id', requireAuth, (_req, res) => {
    res.status(403).json({
      error: 'Sécurité NAYOpro : une facture officielle est verrouillée et ne peut jamais être supprimée.',
    });
  });

  app.post('/api/invoices/:id/dispute', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const invoice = (db.invoices || []).find((inv) => inv.id === req.params.id);
    if (!user || !invoice) {
      res.status(404).json({ error: 'Facture introuvable.' });
      return;
    }
    if (invoice.clientId !== user.id && invoice.providerId !== user.providerId && user.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const reason = sanitizeText(req.body?.reason, 400);
    if (reason.length < 4) {
      res.status(400).json({ error: 'Expliquez brièvement le motif du litige.' });
      return;
    }
    invoice.disputeFlagged = true;
    invoice.disputeReason = reason;
    invoice.disputeAt = new Date().toISOString();

    const report: ReportItem = {
      id: `rep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      targetType: 'invoice',
      targetId: invoice.id,
      providerId: invoice.providerId,
      providerName: invoice.providerName,
      reporterName: user.name,
      reporterUserId: user.id,
      reporterMatricule: user.matricule,
      reporterPhone: user.phone,
      reportedUserName: invoice.providerName,
      reportedUserMatricule: invoice.providerMatricule,
      severity: 'urgent',
      reason: `Litige Facture ${invoice.invoiceNumber} : ${reason}`,
      status: 'Ouvert',
      createdAt: new Date().toISOString(),
    };
    db.reports.unshift(report);
    recordTraceability({
      category: 'FACTURE',
      actorUserId: user.id,
      actorName: user.name,
      actorMatricule: user.matricule,
      actorPhone: user.phone,
      targetName: invoice.providerName,
      targetMatricule: invoice.providerMatricule,
      summary: `Litige signalé sur facture ${invoice.invoiceNumber} : ${reason}`,
      refCode: invoice.invoiceNumber,
    });
    saveDatabase();
    res.status(201).json({ invoice, report });
  });

  // DEMANDES EN ATTENTE & PING PRESTATAIRES DISPO (OUI / NON)
  app.post('/api/demands', optionalAuth, (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    const demandLimit = checkPublicActionRateLimit(`demands:${ip}`, 8, 15 * 60 * 1000);
    if (!demandLimit.allowed) {
      res.setHeader('Retry-After', String(demandLimit.retryAfterSec));
      res.status(429).json({ error: 'Trop de demandes envoyées. Réessayez dans quelques minutes.' });
      return;
    }
    const db = getDb();
    const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const query = sanitizeText(req.body?.query, 240);
    const service = sanitizeText(req.body?.service, 100) || query || 'Service général';
    const province = sanitizeText(req.body?.province, 60) || user?.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user?.commune || 'Gombe';
    const userName = sanitizeText(req.body?.userName, 80) || user?.name || 'Visiteur NAYOpro';
    const userPhone = sanitizeText(req.body?.userPhone, 40) || user?.phone || '';
    const urgent = Boolean(req.body?.urgent);

    if (!query || query.length < 3 || normalizeKinshasaPhone(userPhone).length < 8) {
      res.status(400).json({ error: 'Indiquez votre besoin (min. 3 caractères) et un numéro WhatsApp valide.' });
      return;
    }

    const demand: WaitingDemand = {
      id: `dem-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      userId: user?.id,
      userName,
      userMatricule: user?.matricule,
      userPhone,
      query,
      service,
      province,
      commune,
      urgent,
      status: 'En attente',
      createdAt: new Date().toISOString(),
    };
    db.waitingDemands.unshift(demand);
    db.assistantMetrics.pendingDemandsCreated += 1;
    if (!Array.isArray(db.assistantMetrics.missingServiceRequests)) {
      db.assistantMetrics.missingServiceRequests = [];
    }
    const existingMissing = db.assistantMetrics.missingServiceRequests.find(
      (m) => m.label.toLowerCase() === service.toLowerCase()
    );
    if (existingMissing) {
      existingMissing.count += 1;
      existingMissing.lastCommune = commune;
      existingMissing.lastRequestedAt = demand.createdAt;
    } else if (db.assistantMetrics.missingServiceRequests.length < 500) {
      db.assistantMetrics.missingServiceRequests.unshift({
        id: `ms-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        label: service,
        count: 1,
        lastCommune: commune,
        lastRequestedAt: demand.createdAt,
        addedToCatalog: false,
      });
    }

    // Ping aux prestataires DISPO les plus proches
    const origin = getCommuneCoords(commune, province);
    const qNorm = normalizeSearchStr(service);
    const targets = db.providers
      .filter((p) => p.subscriptionStatus === 'ACTIF' && (p.dispoNow || (p.currentProvince || p.province) === province))
      .sort((a, b) => {
        const aMatch = normalizeSearchStr(`${a.profession} ${a.dispoMetier || ''}`).includes(qNorm) ? 1 : 0;
        const bMatch = normalizeSearchStr(`${b.profession} ${b.dispoMetier || ''}`).includes(qNorm) ? 1 : 0;
        if (aMatch !== bMatch) return bMatch - aMatch;
        return haversineDistanceKm(origin, getProviderCoords(a)) - haversineDistanceKm(origin, getProviderCoords(b));
      })
      .slice(0, 5);

    const broadcast: UrgentBroadcast = {
      id: `brd-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      demandId: demand.id,
      clientName: userName,
      service,
      province,
      commune,
      targetProviderIds: targets.map((t) => t.id),
      responses: [],
      createdAt: new Date().toISOString(),
    };
    db.urgentBroadcasts.unshift(broadcast);
    notifyAdminClientEvent(db, {
      type: 'DEMANDE',
      title: `Nouvelle demande client : ${service}`,
      summary: `${userName} (${province} / ${commune}) : ${query.slice(0, 140)}`,
      clientName: userName,
      clientPhone: userPhone,
      commune,
      refCode: demand.id,
      targetMenu: 'assistant',
    });
    saveDatabase();
    res.status(201).json({ demand, broadcast, pingedCount: targets.length });
  });

  // TRAÇABILITÉ APPELS NORMAUX + MODE ILLETTRÉ ANALYTICS
  app.post('/api/calls/log', optionalAuth, (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    const callLimit = checkPublicActionRateLimit(`calls-log:${ip}`, 25, 10 * 60 * 1000);
    if (!callLimit.allowed) {
      res.setHeader('Retry-After', String(callLimit.retryAfterSec));
      res.status(429).json({ error: 'Trop d’appels journalisés sur cette connexion.' });
      return;
    }
    const db = getDb();
    const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const targetProviderId = sanitizeText(req.body?.providerId, 60) || undefined;
    const prov = targetProviderId ? db.providers.find((p) => p.id === targetProviderId) : undefined;
    const targetName = sanitizeText(req.body?.targetName, 120) || prov?.name || 'Direction NAYOpro';
    const targetMatricule = sanitizeText(req.body?.targetMatricule, 40) || prov?.matricule || 'NAYO-PRO';
    const service = sanitizeText(req.body?.service, 120) || prov?.profession || 'Assistance';
    const sourceBlock = sanitizeText(req.body?.sourceBlock, 40) || 'site';

    const now = new Date();
    const callerName = user?.name || sanitizeText(req.body?.callerName, 80) || 'Visiteur NAYOpro';
    const callerMatricule = user?.matricule || 'VISITEUR';
    const entry = {
      id: `call-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      callerUserId: user?.id,
      callerName,
      callerMatricule,
      targetProviderId: prov?.id || targetProviderId,
      targetName,
      targetMatricule,
      service,
      sourceBlock,
      createdAt: now.toISOString(),
    };
    if (!Array.isArray(db.callLogs)) db.callLogs = [];
    db.callLogs.unshift(entry);
    if (db.callLogs.length > 500) db.callLogs = db.callLogs.slice(0, 500);

    const hhmm = `${String(now.getHours()).padStart(2, '0')}h${String(now.getMinutes()).padStart(2, '0')}`;
    recordTraceability({
      category: 'APPEL',
      actorUserId: user?.id,
      actorName: callerName,
      actorMatricule: callerMatricule,
      actorPhone: user?.phone,
      targetName,
      targetMatricule,
      province: user?.province || prov?.province,
      commune: user?.commune || prov?.commune,
      summary: `Client ${callerMatricule} a appelé ${targetName} (${targetMatricule}) à ${hhmm} pour ${service} [${sourceBlock}].`,
      refCode: targetMatricule,
    });
    saveDatabase();
    res.status(201).json({ ok: true, call: entry });
  });

  app.post('/api/analytics/assist-mode', optionalAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const event = sanitizeText(req.body?.event, 40);
    if (!db.assistantMetrics) {
      db.assistantMetrics = { totalConversations: 0, helpedCount: 0, pendingDemandsCreated: 0 };
    }
    if (event === 'voice_search') {
      db.assistantMetrics.voiceSearchCount = (db.assistantMetrics.voiceSearchCount || 0) + 1;
    } else if (event === 'photo_search') {
      db.assistantMetrics.photoSearchCount = (db.assistantMetrics.photoSearchCount || 0) + 1;
    } else if (event === 'voice_register') {
      db.assistantMetrics.voiceRegisterCount = (db.assistantMetrics.voiceRegisterCount || 0) + 1;
    } else if (event === 'ux_feedback') {
      const note = sanitizeText(req.body?.note, 300);
      if (note.length >= 3) {
        if (!Array.isArray(db.assistantMetrics.uxFeedbackNotes)) db.assistantMetrics.uxFeedbackNotes = [];
        const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
        db.assistantMetrics.uxFeedbackNotes.unshift({
          id: `ux-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          authorName: user?.name || 'Utilisateur NAYOpro',
          note,
          createdAt: new Date().toISOString(),
        });
      }
    }
    db.assistantMetrics.lastUsedAt = new Date().toISOString();
    saveDatabase();
    res.json({ ok: true, assistantMetrics: db.assistantMetrics });
  });

  app.post('/api/demands/:id/respond', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    const demand = db.waitingDemands.find((d) => d.id === req.params.id);
    if (!provider || !demand) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }
    const answer = sanitizeText(req.body?.answer, 10).toUpperCase() === 'OUI' ? 'OUI' : 'NON';
    const broadcast = db.urgentBroadcasts.find((b) => b.demandId === demand.id);
    if (broadcast) {
      const existingIdx = broadcast.responses.findIndex((r) => r.providerId === provider.id);
      const entry = {
        providerId: provider.id,
        providerName: provider.name,
        providerMatricule: provider.matricule || 'NAYO-EX-0000',
        answer: answer as 'OUI' | 'NON',
        respondedAt: new Date().toISOString(),
      };
      if (existingIdx >= 0) broadcast.responses[existingIdx] = entry;
      else broadcast.responses.push(entry);
    }
    if (answer === 'OUI' && demand.status === 'En attente') {
      demand.status = 'Prise en charge';
      demand.acceptedByProviderId = provider.id;
      demand.acceptedByProviderName = provider.name;
    }
    saveDatabase();
    res.json({ demand, broadcast });
  });

  app.post('/api/material-orders', optionalAuth, (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    const ordLimit = checkPublicActionRateLimit(`mat-order:${ip}`, 10, 15 * 60 * 1000);
    if (!ordLimit.allowed) {
      res.setHeader('Retry-After', String(ordLimit.retryAfterSec));
      res.status(429).json({ error: 'Trop de commandes soumises. Patientez quelques minutes.' });
      return;
    }
    const db = getDb();
    const materialId = sanitizeText(req.body?.materialId, 60);
    const material = db.materials.find((m) => m.id === materialId);
    if (!material) {
      res.status(404).json({ error: 'Matériau introuvable.' });
      return;
    }
    if (material.inStock === false) {
      res.status(409).json({ error: 'Ce matériau est actuellement en rupture de stock.' });
      return;
    }
    const rawQty = Number(req.body?.quantity);
    const quantity = Number.isFinite(rawQty) ? Math.max(1, Math.min(500, Math.round(rawQty))) : 1;
    const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const province = sanitizeText(req.body?.province, 60) || material.province || user?.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user?.commune || 'Gombe';
    const clientName = sanitizeText(req.body?.clientName, 100) || user?.name || 'Client NAYOpro';
    const clientPhone = sanitizeText(req.body?.clientPhone, 40) || user?.phone || '';
    if (normalizeKinshasaPhone(clientPhone).length < 8) {
      res.status(400).json({ error: 'Numéro WhatsApp client valide requis pour commander.' });
      return;
    }
    const orderNumber = generateNextMatricule('CMD');
    const nowIso = new Date().toISOString();

    const order = {
      id: `ord-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      orderNumber,
      clientId: user?.id,
      clientName,
      clientMatricule: user?.matricule,
      clientPhone,
      materialId: material.id,
      materialName: material.name,
      quantity,
      unitPriceCdf: material.priceCdf,
      totalCdf: quantity * material.priceCdf,
      province,
      commune,
      status: 'EN ATTENTE' as MaterialOrderStatus,
      updatedAt: nowIso,
      createdAt: nowIso,
    };
    db.materialOrders.unshift(order);
    recordTraceability({
      category: 'DEVIS',
      actorUserId: user?.id,
      actorName: clientName,
      actorMatricule: user?.matricule || orderNumber,
      actorPhone: clientPhone,
      targetName: material.supplier,
      province,
      commune,
      summary: `Commande Matériaux ${orderNumber} : ${quantity}x ${material.name} (${order.totalCdf.toLocaleString('fr-FR')} CDF).`,
      refCode: orderNumber,
    });
    notifyAdminClientEvent(db, {
      type: 'COMMANDE',
      title: `Nouvelle commande ${orderNumber}`,
      summary: `${quantity}x ${material.name} (${order.totalCdf.toLocaleString('fr-FR')} CDF) — ${province} / ${commune}`,
      clientName,
      clientPhone,
      commune,
      refCode: orderNumber,
      targetMenu: 'orders-market',
    });
    saveDatabase();
    res.status(201).json({ order });
  });

  app.post('/api/machinery/:id/request-rent', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const machine = (db.machineryFleet || []).find((m) => m.id === req.params.id);
    if (!machine) {
      res.status(404).json({ error: 'Engin introuvable.' });
      return;
    }
    if (machine.status === 'EN MAINTENANCE') {
      res.status(400).json({ error: 'Cet engin est actuellement en maintenance.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(401).json({ error: 'Compte utilisateur introuvable.' });
      return;
    }
    const activeRentalsCount = (db.machineryRentals || []).filter(
      (r) => r.clientUserId === user.id && r.status === 'EN COURS'
    ).length;
    const pendingRequestsCount = (db.waitingDemands || []).filter(
      (d) => d.userId === user.id && d.status === 'En attente' && d.service.startsWith('Location Engin :')
    ).length;
    if (activeRentalsCount + pendingRequestsCount >= 2) {
      res.status(429).json({ error: 'Vous avez déjà 2 demandes ou locations d’engins actives.' });
      return;
    }
    const startDate = sanitizeText(req.body?.startDate, 20);
    const endDate = sanitizeText(req.body?.endDate, 20);
    const clientName = sanitizeText(req.body?.clientName, 100) || user.name || 'Client NAYOpro';
    const clientPhone = sanitizeText(req.body?.clientPhone, 40) || user.phone || '';
    const province = sanitizeText(req.body?.province, 60) || machine.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user.commune || machine.commune;
    const notes = sanitizeText(req.body?.notes, 240) || undefined;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate) {
      res.status(400).json({ error: 'Dates de location invalides (YYYY-MM-DD).' });
      return;
    }
    if (normalizeKinshasaPhone(clientPhone).length < 8) {
      res.status(400).json({ error: 'Numéro WhatsApp valide requis pour réserver cet engin.' });
      return;
    }
    const hasConflict = (db.machineryRentals || []).some(
      (r) => r.machineryId === machine.id && r.status === 'EN COURS' && r.startDate <= endDate && r.endDate >= startDate
    );
    if (hasConflict) {
      res.status(409).json({ error: `Conflit de calendrier : ${machine.name} est déjà loué sur ces dates.` });
      return;
    }
    const startMs = Date.parse(`${startDate}T00:00:00Z`);
    const endMs = Date.parse(`${endDate}T00:00:00Z`);
    const totalDays = Math.min(180, Math.max(1, Math.round((endMs - startMs) / 86400000) + 1));
    const rentalNumber = generateNextMatricule('LOC');
    const nowIso = new Date().toISOString();
    const demand: WaitingDemand = {
      id: `dem-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      userId: user.id,
      userName: clientName,
      userMatricule: user.matricule,
      userPhone: clientPhone,
      query: `${rentalNumber} · ${machine.name} du ${startDate} au ${endDate} (${totalDays} j · ${(totalDays * machine.pricePerDayCdf).toLocaleString('fr-FR')} CDF)${notes ? ` — ${notes}` : ''}`,
      service: `Location Engin : ${machine.name}`,
      province,
      commune,
      urgent: false,
      status: 'En attente',
      createdAt: nowIso,
    };
    if (!Array.isArray(db.waitingDemands)) db.waitingDemands = [];
    db.waitingDemands.unshift(demand);

    const rentalPreview: MachineryRental = {
      id: `loc-req-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      rentalNumber,
      machineryId: machine.id,
      machineryName: machine.name,
      clientUserId: user.id,
      clientName,
      clientMatricule: user.matricule,
      clientPhone,
      startDate,
      endDate,
      totalDays,
      totalCdf: totalDays * machine.pricePerDayCdf,
      province,
      commune,
      notes,
      status: 'EN COURS',
      createdAt: nowIso,
    };
    addAdminLog('Demande Location Engin (En attente validation)', `${rentalNumber} · ${machine.name} (${startDate} -> ${endDate})`);
    notifyAdminClientEvent(db, {
      type: 'RESERVATION',
      title: `Réservation engin ${rentalNumber} (${machine.name})`,
      summary: `${clientName} demande du ${startDate} au ${endDate} (${totalDays} j · ${(totalDays * machine.pricePerDayCdf).toLocaleString('fr-FR')} CDF) à ${commune}.`,
      clientName,
      clientPhone,
      commune,
      refCode: rentalNumber,
      targetMenu: 'machinery',
    });
    saveDatabase();
    res.status(201).json({ rental: rentalPreview, pendingApproval: true, demand, machinery: machine });
  });

  app.post('/api/reviews', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const providerId = sanitizeText(req.body?.providerId, 60);
    const provider = db.providers.find((p) => p.id === providerId && p.subscriptionStatus === 'ACTIF');
    if (!provider) {
      res.status(404).json({ error: 'Prestataire actif introuvable.' });
      return;
    }
    const rating = Math.round(Number(req.body?.rating));
    const comment = sanitizeText(req.body?.comment, 500);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5 || comment.length < 3) {
      res.status(400).json({ error: 'Note entre 1 et 5 étoiles et commentaire requis.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.authUser!.id)!;
    if (provider.userId === user.id || (user.providerId && user.providerId === provider.id)) {
      res.status(403).json({ error: 'Vous ne pouvez pas publier un avis sur votre propre profil.' });
      return;
    }
    const review = {
      id: `rev-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      providerId: provider.id,
      providerName: provider.name,
      clientId: user.id,
      clientName: user.name,
      rating,
      comment,
      hidden: false,
      reported: false,
      createdAt: new Date().toISOString(),
    };
    db.reviews.unshift(review);

    const visibleReviews = db.reviews.filter((r) => r.providerId === provider.id && !r.hidden);
    provider.reviewCount = visibleReviews.length;
    provider.rating =
      visibleReviews.length > 0
        ? Math.round((visibleReviews.reduce((s, r) => s + r.rating, 0) / visibleReviews.length) * 10) / 10
        : 0;
    saveDatabase();
    res.status(201).json({ review, provider });
  });

  app.post('/api/reports', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const rawType = sanitizeText(req.body?.targetType, 30);
    const targetType: ReportItem['targetType'] =
      rawType === 'review' || rawType === 'conversation' || rawType === 'user' || rawType === 'ad' || rawType === 'espace' || rawType === 'invoice'
        ? (rawType as ReportItem['targetType'])
        : 'provider';
    const targetId = sanitizeText(req.body?.targetId, 60);
    const providerId = sanitizeText(req.body?.providerId, 60);
    const conversationId = sanitizeText(req.body?.conversationId, 60);
    const reportedUserIdInput = sanitizeText(req.body?.reportedUserId, 60);
    const reason = sanitizeText(req.body?.reason, 400);

    const ad = targetType === 'ad' ? db.billboardAds.find((a) => a.id === targetId) : undefined;
    const conv = conversationId ? db.conversations.find((c) => c.id === conversationId) : undefined;
    const provider = providerId
      ? db.providers.find((p) => p.id === providerId)
      : ad?.providerId
        ? db.providers.find((p) => p.id === ad.providerId)
        : conv?.partnerProviderId
          ? db.providers.find((p) => p.id === conv.partnerProviderId)
          : undefined;

    if ((!provider && !conv && !reportedUserIdInput && !ad) || reason.length < 4) {
      res.status(400).json({ error: 'Motif de signalement requis (min. 4 caractères).' });
      return;
    }

    const reporterUser = db.users.find((u) => u.id === req.authUser!.id);
    if (!reporterUser) {
      res.status(401).json({ error: 'Compte utilisateur introuvable.' });
      return;
    }
    if (conv && req.authUser!.role !== 'ADMIN' && conv.clientUserId !== reporterUser.id && conv.partnerUserId !== reporterUser.id) {
      res.status(403).json({ error: 'Accès refusé à cette conversation.' });
      return;
    }

    let reportedUser = reportedUserIdInput ? db.users.find((u) => u.id === reportedUserIdInput) : undefined;
    if (!reportedUser && conv) {
      const otherId = conv.clientUserId === reporterUser.id ? conv.partnerUserId : conv.clientUserId;
      reportedUser = db.users.find((u) => u.id === otherId);
    }
    if (!reportedUser && ad?.linkedUserId) {
      reportedUser = db.users.find((u) => u.id === ad.linkedUserId);
    }
    if (!reportedUser && provider) {
      reportedUser = db.users.find((u) => u.id === provider.userId);
    }

    if (reportedUser?.id === reporterUser.id || (provider && provider.userId === reporterUser.id)) {
      res.status(400).json({ error: 'Vous ne pouvez pas vous signaler vous-même.' });
      return;
    }

    const resolvedTargetId = targetId || ad?.id || conv?.id || provider?.id || reportedUser?.id || '';
    const alreadyReported = db.reports.some(
      (r) =>
        r.status === 'Ouvert' &&
        r.reporterUserId === reporterUser.id &&
        r.targetType === targetType &&
        r.targetId === resolvedTargetId
    );
    if (alreadyReported) {
      res.status(409).json({ error: 'Vous avez déjà transmis un signalement ouvert pour cet élément.' });
      return;
    }

    if (targetType === 'review') {
      const rev = db.reviews.find((r) => r.id === targetId);
      if (rev) rev.reported = true;
    }
    if (conv) {
      conv.reported = true;
      conv.reportCount = (conv.reportCount || 0) + 1;
    }
    if (ad) {
      ad.reportsCount = (ad.reportsCount || 0) + 1;
    }

    const matchedReasonKeywords = detectSuspectWords(reason);
    const report: ReportItem = {
      id: `rep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      targetType,
      targetId: resolvedTargetId,
      providerId: provider?.id || '',
      providerName: ad ? ad.title : reportedUser?.name || provider?.name || conv?.partnerName || 'Utilisateur NAYOpro',
      reporterName: reporterUser.name,
      reporterUserId: reporterUser.id,
      reporterMatricule: reporterUser.matricule || 'NAYO-CL-0000',
      reporterPhone: reporterUser.phone,
      reportedUserId: reportedUser?.id,
      reportedUserName: reportedUser?.name || provider?.name || ad?.providerName,
      reportedUserMatricule: reportedUser?.matricule || provider?.matricule || ad?.linkedClientMatricule,
      conversationId: conv?.id,
      severity:
        targetType === 'conversation' || matchedReasonKeywords.length > 0 || Boolean(conv?.hasSuspectWords)
          ? 'urgent'
          : 'normal',
      reason,
      status: 'Ouvert',
      createdAt: new Date().toISOString(),
    };
    db.reports.unshift(report);
    const autoPaused = autoPauseOnThreeReports(db, {
      targetType,
      targetId: resolvedTargetId,
      reportedUser,
      provider,
      ad,
    });
    saveDatabase();
    res.status(201).json({ report, autoPaused });
  });

  // ========================
  // CONVERSATIONS SÉCURISÉES CLIENT <-> EXPERT / VENDEUR / ENTREPRISE
  // ========================
  app.get('/api/conversations', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const uid = req.authUser!.id;
    const list =
      req.authUser!.role === 'ADMIN'
        ? db.conversations
        : db.conversations.filter((c) => c.clientUserId === uid || c.partnerUserId === uid);
    const sorted = [...list].sort((a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt));
    res.json({ conversations: sorted });
  });

  app.post('/api/conversations', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const sender = db.users.find((u) => u.id === req.authUser!.id);
    if (!sender) {
      res.status(404).json({ error: 'Compte utilisateur introuvable.' });
      return;
    }

    const partnerProviderId = sanitizeText(req.body?.partnerProviderId, 60);
    const partnerUserIdInput = sanitizeText(req.body?.partnerUserId, 60);
    const provider = partnerProviderId ? db.providers.find((p) => p.id === partnerProviderId) : undefined;
    const partnerUser = provider
      ? db.users.find((u) => u.id === provider.userId)
      : db.users.find((u) => u.id === partnerUserIdInput);

    if (!provider && !partnerUser) {
      res.status(404).json({ error: 'Destinataire introuvable.' });
      return;
    }

    const partnerUid = partnerUser?.id || provider?.userId || partnerUserIdInput;
    if (partnerUid === sender.id) {
      res.status(400).json({ error: 'Impossible de démarrer une conversation avec vous-même.' });
      return;
    }

    const contextRaw = sanitizeText(req.body?.contextType, 20).toUpperCase();
    const contextType: ConversationThread['contextType'] =
      contextRaw === 'MARCHE' || contextRaw === 'VENDEUR' || contextRaw === 'ENTREPRISE' || contextRaw === 'EMPLOI'
        ? (contextRaw as ConversationThread['contextType'])
        : provider?.accountCategory || 'EXPERT';

    const subject =
      sanitizeText(req.body?.subject, 140) ||
      (provider ? `${provider.profession} — ${provider.name}` : 'Discussion NAYOpro');
    const initialMessage = sanitizeText(req.body?.initialMessage, 800);

    let conv = db.conversations.find(
      (c) =>
        (c.clientUserId === sender.id && c.partnerUserId === partnerUid) ||
        (c.clientUserId === partnerUid && c.partnerUserId === sender.id)
    );

    const nowIso = new Date().toISOString();
    if (!conv) {
      conv = {
        id: `conv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        clientUserId: sender.id,
        clientName: sender.name,
        clientMatricule: sender.matricule || 'NAYO-CL-0000',
        clientPhone: sender.phone,
        partnerUserId: partnerUid,
        partnerProviderId: provider?.id,
        partnerName: provider?.name || partnerUser?.name || 'Partenaire NAYOpro',
        partnerMatricule: provider?.matricule || partnerUser?.matricule || 'NAYO-EX-0000',
        partnerPhone: provider?.phone || partnerUser?.phone || '',
        partnerCategory: provider?.accountCategory || 'CLIENT',
        subject,
        contextType,
        messages: [],
        reported: false,
        reportCount: 0,
        hasSuspectWords: false,
        suspectKeywords: [],
        lastMessageAt: nowIso,
        createdAt: nowIso,
      };
      db.conversations.unshift(conv);
    }

    if (initialMessage) {
      const matched = detectSuspectWords(initialMessage);
      const msg: ConversationMessage = {
        id: `msg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        senderUserId: sender.id,
        senderName: sender.name,
        senderRole: sender.role,
        senderMatricule: sender.matricule || 'NAYO-CL-0000',
        text: initialMessage,
        suspectFlagged: matched.length > 0,
        matchedKeywords: matched,
        createdAt: nowIso,
      };
      conv.messages.push(msg);
      conv.lastMessageAt = nowIso;
      if (matched.length > 0) {
        conv.hasSuspectWords = true;
        conv.suspectKeywords = Array.from(new Set([...conv.suspectKeywords, ...matched]));
      }
    }

    saveDatabase();
    res.status(201).json({ conversation: conv });
  });

  app.post('/api/conversations/:id/messages', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const conv = db.conversations.find((c) => c.id === req.params.id);
    if (!conv) {
      res.status(404).json({ error: 'Conversation introuvable.' });
      return;
    }
    const sender = db.users.find((u) => u.id === req.authUser!.id);
    if (!sender) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    if (conv.clientUserId !== sender.id && conv.partnerUserId !== sender.id && sender.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé à cette conversation.' });
      return;
    }

    const text = sanitizeText(req.body?.text, 800);
    if (!text) {
      res.status(400).json({ error: 'Veuillez écrire un message.' });
      return;
    }

    const matched = detectSuspectWords(text);
    const nowIso = new Date().toISOString();
    const msg: ConversationMessage = {
      id: `msg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      senderUserId: sender.id,
      senderName: sender.name,
      senderRole: sender.role,
      senderMatricule: sender.matricule || 'NAYO-CL-0000',
      text,
      suspectFlagged: matched.length > 0,
      matchedKeywords: matched,
      createdAt: nowIso,
    };

    conv.messages.push(msg);
    conv.lastMessageAt = nowIso;
    if (matched.length > 0) {
      conv.hasSuspectWords = true;
      conv.suspectKeywords = Array.from(new Set([...conv.suspectKeywords, ...matched]));
    }
    saveDatabase();
    res.status(201).json({ conversation: conv, message: msg });
  });

  // ========================
  // PRESTATAIRE & ENTREPRISE DASHBOARD + ABONNEMENT
  // ========================
  app.get('/api/provider/dashboard', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider) {
      res.status(404).json({ error: 'Profil prestataire introuvable.' });
      return;
    }
    const quotes = provider.subscriptionStatus === 'ACTIF' ? db.quotes.filter((q) => q.providerId === provider.id) : [];
    const reviews = db.reviews.filter((r) => r.providerId === provider.id && !r.hidden);
    const payments = db.payments.filter((p) => p.providerId === provider.id);
    const jobs = provider.accountType === 'ENTREPRISE' ? db.jobs.filter((j) => j.companyId === provider.id) : [];
    const applications =
      provider.accountType === 'ENTREPRISE' ? db.applications.filter((a) => a.companyId === provider.id) : [];
    const products = db.materials.filter((m) => m.sellerId === provider.id);
    const ads = db.billboardAds.filter((a) => a.providerId === provider.id);

    res.json({
      provider,
      quotes,
      reviews,
      payments,
      jobs,
      applications,
      products,
      ads,
      subscriptionConfig: resolveSubscriptionConfig(db.subscriptionConfig),
      exchangeRates: db.exchangeRates,
    });
  });

  app.post('/api/seller/products', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider || (provider.accountCategory !== 'VENDEUR' && provider.accountCategory !== 'ENTREPRISE' && provider.accountCategory !== 'EXPERT')) {
      res.status(403).json({ error: 'Réservé aux Vendeurs Marché, Locations et Entreprises.' });
      return;
    }
    const existingSellerProducts = db.materials.filter((m) => m.sellerId === provider.id);
    if (provider.subscriptionStatus !== 'ACTIF' && existingSellerProducts.length >= 1) {
      res.status(403).json({
        error: 'Niveau 1 limité à 1 produit. Activez votre compte (Niveau 2) pour publier des produits illimités.',
      });
      return;
    }
    const name = sanitizeText(req.body?.name, 120);
    const category = sanitizeText(req.body?.category, 60) || 'Matériaux';
    const unit = sanitizeText(req.body?.unit, 40) || 'Unité';
    const priceCdf = Number(req.body?.priceCdf);
    const province = sanitizeText(req.body?.province, 60) || provider.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || provider.commune;
    const stockCommune = sanitizeText(req.body?.stockCommune, 60) || commune;
    const stockQuantityLabel = sanitizeText(req.body?.stockQuantityLabel, 80) || undefined;
    const deliveryToday = Boolean(req.body?.deliveryToday);
    const isRental = Boolean(req.body?.isRental);
    const pricePerHourCdf = Number(req.body?.pricePerHourCdf) > 0 ? Math.round(Number(req.body.pricePerHourCdf)) : undefined;
    const pricePerDayCdf = Number(req.body?.pricePerDayCdf) > 0 ? Math.round(Number(req.body.pricePerDayCdf)) : undefined;
    const cautionCdf = Number(req.body?.cautionCdf) > 0 ? Math.round(Number(req.body.cautionCdf)) : undefined;
    const description = sanitizeText(req.body?.description, 300) || `Produit disponible (${province}).`;
    const visualRaw = sanitizeText(req.body?.visualKey, 20) as MaterialVisualKey;
    const allowedVisuals: MaterialVisualKey[] = [
      'sable',
      'ciment',
      'caillasse',
      'bois',
      'toles',
      'fer',
      'gravier',
      'briques',
      'peinture',
      'carrelage',
    ];
    const visualKey = allowedVisuals.includes(visualRaw) ? visualRaw : 'ciment';

    if (!name || !Number.isFinite(priceCdf) || priceCdf <= 0) {
      res.status(400).json({ error: 'Nom du produit et prix en CDF valides requis.' });
      return;
    }

    const material = {
      id: `mat-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      sellerId: provider.id,
      name,
      category,
      unit,
      priceCdf: Math.round(priceCdf),
      supplier: provider.name,
      sellerPhone: provider.phone,
      province,
      commune,
      stockCommune,
      stockQuantityLabel,
      deliveryToday,
      isRental,
      pricePerHourCdf,
      pricePerDayCdf,
      cautionCdf,
      visualKey,
      description,
      inStock: true,
    };
    db.materials.unshift(material);
    saveDatabase();
    res.status(201).json({ material });
  });

  app.patch('/api/seller/products/:id', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const mat = db.materials.find((m) => m.id === req.params.id && m.sellerId === user?.providerId);
    if (!mat) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    if (typeof req.body?.name === 'string' && sanitizeText(req.body.name, 120)) mat.name = sanitizeText(req.body.name, 120);
    if (typeof req.body?.priceCdf === 'number' && req.body.priceCdf > 0) mat.priceCdf = Math.round(req.body.priceCdf);
    if (typeof req.body?.unit === 'string' && sanitizeText(req.body.unit, 40)) mat.unit = sanitizeText(req.body.unit, 40);
    if (typeof req.body?.stockQuantityLabel === 'string') mat.stockQuantityLabel = sanitizeText(req.body.stockQuantityLabel, 80);
    if (typeof req.body?.deliveryToday === 'boolean') mat.deliveryToday = req.body.deliveryToday;
    if (typeof req.body?.inStock === 'boolean') mat.inStock = req.body.inStock;
    if (typeof req.body?.description === 'string') mat.description = sanitizeText(req.body.description, 300);
    saveDatabase();
    res.json({ material: mat });
  });

  app.delete('/api/seller/products/:id', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const idx = db.materials.findIndex((m) => m.id === req.params.id && m.sellerId === user?.providerId);
    if (idx === -1) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    db.materials.splice(idx, 1);
    saveDatabase();
    res.json({ ok: true });
  });

  // NIVEAU 2 VÉRIFICATION EXPERT / VENDEUR + CONFIRMATION PAIEMENT FACTURE PHASE 1
  app.post('/api/provider/level2-verify', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider) {
      res.status(404).json({ error: 'Profil prestataire introuvable.' });
      return;
    }
    const workPhotos = Array.isArray(req.body?.workPhotos)
      ? req.body.workPhotos.map((x: unknown) => isSafeAttachmentDataUrl(x)).filter((v: string | undefined): v is string => Boolean(v)).slice(0, 6)
      : provider.workPhotos || [];
    const idDocumentDataUrl = isSafeAttachmentDataUrl(req.body?.idDocumentDataUrl) || provider.idDocumentDataUrl;
    const verificationVideoDataUrl = isSafeMediaDataUrl(req.body?.verificationVideoDataUrl) || provider.verificationVideoDataUrl;
    const regulatedCertDataUrl = isSafeAttachmentDataUrl(req.body?.regulatedCertDataUrl) || provider.regulatedCertDataUrl;
    const vehicleDocsDataUrl = isSafeAttachmentDataUrl(req.body?.vehicleDocsDataUrl) || provider.vehicleDocsDataUrl;

    if (!idDocumentDataUrl && !verificationVideoDataUrl && workPhotos.length === 0) {
      res.status(400).json({ error: 'Ajoutez votre pièce d’identité (ou courte vidéo métier) et une photo de réalisation.' });
      return;
    }
    provider.workPhotos = workPhotos;
    provider.idDocumentDataUrl = idDocumentDataUrl;
    provider.verificationVideoDataUrl = verificationVideoDataUrl;
    provider.regulatedCertDataUrl = regulatedCertDataUrl;
    provider.vehicleDocsDataUrl = vehicleDocsDataUrl;
    provider.verificationTier = 'SOUMIS';
    saveDatabase();
    res.json({ provider, message: 'Dossier Niveau 2 envoyé au Fondateur pour badge « EXPERT VÉRIFIÉ ».' });
  });

  app.post('/api/provider/quotes/:id/confirm-payment', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    const quote = db.quotes.find((q) => q.id === req.params.id && q.providerId === provider?.id);
    if (!provider || !quote) {
      res.status(404).json({ error: 'Devis introuvable.' });
      return;
    }
    const paymentMethod = (sanitizeText(req.body?.paymentMethod, 40) || 'Espèces') as InvoiceRecord['paymentMethod'];
    const afterPhotos = Array.isArray(req.body?.afterPhotos)
      ? req.body.afterPhotos.map((x: unknown) => isSafeAttachmentDataUrl(x)).filter((v: string | undefined): v is string => Boolean(v)).slice(0, 3)
      : [];
    let invoice = quote.invoiceId ? db.invoices.find((inv) => inv.id === quote.invoiceId) || null : null;
    if (!invoice) {
      const amountCdf = quote.proposal?.totalCdf || extractCdfFromLabel(quote.budgetCdf) || 50000;
      const invoiceNumber = generateNextMatricule('FAC');
      invoice = {
        id: `fac-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        invoiceNumber,
        quoteId: quote.id,
        clientId: quote.clientId,
        clientName: quote.clientName,
        clientMatricule: quote.clientMatricule || 'NAYO-CL-0000',
        clientPhone: quote.clientPhone,
        providerId: provider.id,
        providerName: provider.name,
        providerMatricule: provider.matricule || 'NAYO-EX-0000',
        providerPhone: provider.phone,
        service: quote.service,
        description: quote.proposal?.description || quote.details,
        amountCdf,
        currency: 'CDF',
        paymentMethod,
        tvaApplicable: false,
        beforePhotos: quote.photosDataUrls || [],
        afterPhotos,
        locked: true,
        disputeFlagged: false,
        createdAt: new Date().toISOString(),
      };
      db.invoices.unshift(invoice);
      quote.invoiceId = invoice.id;
      provider.declaredRevenueCdf += amountCdf;
      recordTraceability({
        category: 'FACTURE',
        actorUserId: user?.id,
        actorName: provider.name,
        actorMatricule: provider.matricule,
        targetName: quote.clientName,
        targetMatricule: quote.clientMatricule,
        summary: `Paiement reçu confirmé (${paymentMethod}) -> Facture ${invoiceNumber} générée (TVA non applicable).`,
        refCode: invoiceNumber,
      });
    }
    quote.status = 'Terminée';
    quote.locked = true;
    saveDatabase();
    res.json({ quote, invoice, provider });
  });

  app.patch('/api/provider/availability', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider) {
      res.status(404).json({ error: 'Profil introuvable.' });
      return;
    }
    const availability = req.body?.availability === 'Occupé' ? 'Occupé' : 'Disponible';
    provider.availability = availability;
    provider.dispoNow = availability === 'Disponible';
    saveDatabase();
    res.json({ provider });
  });

  app.patch('/api/provider/profile', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider) {
      res.status(404).json({ error: 'Profil introuvable.' });
      return;
    }
    if (typeof req.body?.description === 'string') provider.description = sanitizeText(req.body.description, 800);
    if (typeof req.body?.priceLabel === 'string') provider.priceLabel = sanitizeText(req.body.priceLabel, 60);
    if (typeof req.body?.phone === 'string') provider.phone = sanitizeText(req.body.phone, 40);
    if (typeof req.body?.province === 'string') {
      provider.province = sanitizeText(req.body.province, 60);
      if (user) user.province = provider.province;
    }
    if (typeof req.body?.commune === 'string') {
      provider.commune = sanitizeText(req.body.commune, 60);
      if (user) user.commune = provider.commune;
    }
    if (typeof req.body?.quartier === 'string') provider.quartier = sanitizeText(req.body.quartier, 80);
    if (typeof req.body?.gpsLat === 'number' && typeof req.body?.gpsLng === 'number') {
      const lat = req.body.gpsLat;
      const lng = req.body.gpsLng;
      if (Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lng) && lng >= -180 && lng <= 180) {
        provider.gpsLat = Number(lat.toFixed(5));
        provider.gpsLng = Number(lng.toFixed(5));
      }
    }
    if (Array.isArray(req.body?.commercialOffers)) {
      provider.commercialOffers = req.body.commercialOffers.map((o: unknown) => sanitizeText(o, 200)).filter(Boolean).slice(0, 6);
    }
    saveDatabase();
    res.json({ provider });
  });

  app.patch('/api/provider/quotes/:id', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    const quote = db.quotes.find((q) => q.id === req.params.id);
    if (!provider || !quote || quote.providerId !== provider.id) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }
    const allowed = ['Acceptée', 'Terminée', 'Refusée'] as const;
    const status = req.body?.status;
    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'Statut invalide.' });
      return;
    }
    quote.status = status;
    if (status === 'Terminée' && Number(req.body?.revenueCdf) > 0) {
      provider.declaredRevenueCdf += Number(req.body.revenueCdf);
    }
    saveDatabase();
    res.json({ quote, provider });
  });

  app.post('/api/provider/report-fraud', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser?.isClientPreview) {
      res.status(403).json({ error: 'Action désactivée en mode Aperçu Client.' });
      return;
    }
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    const operator = sanitizeText(req.body?.operator, 40) || 'M-Pesa';
    const transactionRef = sanitizeText(req.body?.transactionRef, 80) || 'INCONNU';
    const reasonCode = (sanitizeText(req.body?.reasonCode, 40) || 'PIRACY_ATTEMPT') as FraudReasonCode;
    const detail = sanitizeText(req.body?.detail, 500) || 'Tentative de fraude détectée';
    const paidAmountCdf = typeof req.body?.paidAmountCdf === 'number' ? Number(req.body.paidAmountCdf) : undefined;
    const recipientPhone = sanitizeText(req.body?.recipientPhone, 40) || undefined;

    const attempt = blockUserAndRecordFraud(db, user, provider, {
      operator,
      transactionRef,
      paidAmountCdf,
      recipientPhone,
      reasonCode,
      detail,
    });

    res.status(403).json({
      error: 'Compte Bloqué - Tentative de fraude',
      code: 'ACCOUNT_BLOCKED_FRAUD',
      attempt,
    });
  });

  app.post('/api/provider/subscription-proof', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider || !user) {
      res.status(404).json({ error: 'Profil introuvable.' });
      return;
    }

    // PAIEMENT UNIQUEMENT EN FRANCS CONGOLAIS (CDF)
    const currencyRaw = sanitizeText(req.body?.currency, 10).toUpperCase();
    if (currencyRaw && currencyRaw !== 'CDF') {
      res.status(400).json({ error: 'Paiement en Francs Congolais uniquement (CDF).' });
      return;
    }
    const currency: CurrencyCode = 'CDF';
    const validOps: PaymentOperator[] = ['M-Pesa', 'Orange Money', 'Airtel Money'];
    const operatorRaw = (sanitizeText(req.body?.operator, 40) || 'M-Pesa') as PaymentOperator;
    if (!validOps.includes(operatorRaw)) {
      res.status(400).json({
        error: 'Paiement en CDF uniquement via Vodacom M-Pesa, Orange Money ou Airtel Money.',
      });
      return;
    }

    const resolvedCfg = resolveSubscriptionConfig(db.subscriptionConfig);
    const categoryCodeRaw = sanitizeText(req.body?.categoryCode, 5).toUpperCase();
    const categoryCode: SubscriptionCategoryCode =
      categoryCodeRaw === 'A' || categoryCodeRaw === 'B' || categoryCodeRaw === 'C' ? categoryCodeRaw : 'C';
    const catMeta = SUBSCRIPTION_CATEGORIES[categoryCode];
    const durationDays = catMeta.durationDays;

    const expectedAmountCdf = getSubscriptionPriceForCategory(resolvedCfg, provider.accountCategory, null, categoryCode);
    const paidAmountCdf = Math.round(Number(req.body?.paidAmountCdf));
    const payerPhone = sanitizeText(req.body?.payerPhone, 40);
    const recipientPhoneInput = sanitizeText(req.body?.recipientPhone, 40) || undefined;
    const recipientNameInput = sanitizeText(req.body?.recipientName, 120) || undefined;
    const transactionRef = sanitizeText(req.body?.transactionRef, 80);
    const proofImageName = sanitizeText(req.body?.proofImageName, 120) || undefined;
    const proofDataUrl = isSafeAttachmentDataUrl(req.body?.proofDataUrl);
    const rawProofHash = sanitizeText(req.body?.proofHash, 128);
    const proofFileModifiedAt = Number(req.body?.proofFileModifiedAt);
    const screenshotWidth = Number(req.body?.screenshotWidth) || 0;
    const screenshotHeight = Number(req.body?.screenshotHeight) || 0;

    if (!proofDataUrl) {
      res.status(400).json({ error: "Capture d'écran OBLIGATOIRE du SMS complet pour valider votre paiement." });
      return;
    }
    if (payerPhone.replace(/\D/g, '').length < 8) {
      res.status(400).json({ error: 'Numéro Mobile Money du payeur requis.' });
      return;
    }
    if (transactionRef.length < 3) {
      res.status(400).json({ error: 'Veuillez indiquer la référence exacte copiée depuis votre SMS.' });
      return;
    }

    const serverProofHash = crypto.createHash('sha256').update(proofDataUrl).digest('hex');
    const finalProofHash = rawProofHash || serverProofHash;
    const normRef = normalizeRefKey(transactionRef);

    // C) CAPTURE COMPLÈTE & INTÉGRITÉ
    if (
      (screenshotWidth > 0 && screenshotWidth < 220) ||
      (screenshotHeight > 0 && screenshotHeight < 220) ||
      proofDataUrl.length < 5000
    ) {
      const attempt = blockUserAndRecordFraud(db, user, provider, {
        operator: operatorRaw,
        transactionRef: normRef,
        paidAmountCdf,
        recipientPhone: recipientPhoneInput,
        reasonCode: 'INCOMPLETE_CAPTURE',
        detail: `CAPTURE INCOMPLÈTE (${screenshotWidth}x${screenshotHeight} px, taille ${proofDataUrl.length} caractères)`,
      });
      res.status(403).json({
        error: 'CAPTURE INCOMPLÈTE',
        code: 'ACCOUNT_BLOCKED_FRAUD',
        attempt,
      });
      return;
    }

    // 8. FORMAT DE RÉFÉRENCE SELON OPÉRATEUR (Vodacom DL156RYIX6L, Orange CI261127.1905.C24032, Airtel CI261201.1003.B28614)
    const refFormat = validateOperatorReferenceFormat(operatorRaw, transactionRef);
    if (!refFormat.valid) {
      const attempt = blockUserAndRecordFraud(db, user, provider, {
        operator: operatorRaw,
        transactionRef: normRef,
        paidAmountCdf,
        recipientPhone: recipientPhoneInput,
        reasonCode: 'INVALID_FORMAT',
        detail: `Format de référence SMS ${operatorRaw} invalide : "${transactionRef}". ${refFormat.expectedHint}`,
      });
      res.status(403).json({
        error: `Format de référence SMS ${operatorRaw} incorrect. ${refFormat.expectedHint}`,
        code: 'ACCOUNT_BLOCKED_FRAUD',
        attempt,
      });
      return;
    }

    // C) DESTINATAIRE : Pour Vodacom (+243 82 13 38 794 / GADI EZRA), Pour Orange (+243 85 35 96 856 / Jérémie D.)
    if (recipientPhoneInput || recipientNameInput) {
      const recipCheck = matchesOfficialRecipient(
        resolvedCfg.paymentNumbers,
        operatorRaw,
        recipientPhoneInput,
        recipientNameInput
      );
      if (!recipCheck.ok) {
        const attempt = blockUserAndRecordFraud(db, user, provider, {
          operator: operatorRaw,
          transactionRef: normRef,
          paidAmountCdf,
          recipientPhone: recipientPhoneInput,
          reasonCode: 'WRONG_RECIPIENT',
          detail: `PAIEMENT ENVOYÉ AU MAUVAIS NUMÉRO (${recipientPhoneInput || ''} ${recipientNameInput || ''})`,
        });
        res.status(403).json({
          error: 'PAIEMENT ENVOYÉ AU MAUVAIS NUMÉRO',
          code: 'ACCOUNT_BLOCKED_FRAUD',
          attempt,
        });
        return;
      }
    }

    // D) DATE : Si trop vieille (> 7 jours) -> FACTURE EXPIRÉE + BLOQUE
    if (Number.isFinite(proofFileModifiedAt) && proofFileModifiedAt > 0) {
      const ageMs = Date.now() - proofFileModifiedAt;
      if (ageMs > 7 * 86400 * 1000) {
        const attempt = blockUserAndRecordFraud(db, user, provider, {
          operator: operatorRaw,
          transactionRef: normRef,
          paidAmountCdf,
          recipientPhone: recipientPhoneInput,
          reasonCode: 'EXPIRED_RECEIPT',
          detail: 'FACTURE EXPIRÉE (> 7 jours)',
        });
        res.status(403).json({
          error: 'FACTURE EXPIRÉE',
          code: 'ACCOUNT_BLOCKED_FRAUD',
          attempt,
        });
        return;
      }
    }

    // B) RÉFÉRENCE UNIQUE (1 SEULE UTILISATION À VIE) & CAPTURE UNIQUE
    const existingUsedPayment = db.payments.find(
      (p) =>
        normalizeRefKey(p.transactionRef) === normRef ||
        (finalProofHash && p.proofHash === finalProofHash) ||
        (p.proofDataUrl && p.proofDataUrl === proofDataUrl)
    );
    if (existingUsedPayment) {
      const usedName = existingUsedPayment.providerName || 'Membre NAYOpro';
      const usedDate = existingUsedPayment.createdAt ? existingUsedPayment.createdAt.slice(0, 10) : 'date antérieure';
      const fraudMsg = `RÉFÉRENCE DÉJÀ UTILISÉE par ${usedName} le ${usedDate} - TENTATIVE DE FRAUDE`;
      const attempt = blockUserAndRecordFraud(db, user, provider, {
        operator: operatorRaw,
        transactionRef: normRef,
        paidAmountCdf,
        recipientPhone: recipientPhoneInput,
        reasonCode: 'DUPLICATE_REF',
        detail: fraudMsg,
      });
      res.status(403).json({
        error: fraudMsg,
        code: 'ACCOUNT_BLOCKED_FRAUD',
        attempt,
      });
      return;
    }

    // A) MONTANT / CATÉGORIE : Compare le MONTANT avec le PRIX DE LA CATÉGORIE CHOISIE
    if (!Number.isFinite(paidAmountCdf) || paidAmountCdf !== expectedAmountCdf) {
      const matchingOtherCategory = findCategoryForAmount(resolvedCfg, provider.accountCategory, paidAmountCdf);
      if (matchingOtherCategory) {
        const otherMeta = SUBSCRIPTION_CATEGORIES[matchingOtherCategory];
        res.status(422).json({
          code: 'CATEGORY_MISMATCH',
          chosenCategory: categoryCode,
          suggestedCategory: matchingOtherCategory,
          suggestedCategoryLabel: otherMeta.fullLabel,
          expectedAmountCdf,
          paidAmountCdf,
          message: `ATTENTION - Tu as choisi ${catMeta.fullLabel} = ${expectedAmountCdf.toLocaleString('fr-FR')} CDF, mais ta capture montre ${paidAmountCdf.toLocaleString('fr-FR')} CDF. Ce montant correspond à ${otherMeta.fullLabel} = ${paidAmountCdf.toLocaleString('fr-FR')} CDF. Veux-tu changer pour ${otherMeta.fullLabel} ?`,
        });
        return;
      }
      const prices = resolvedCfg.categoryPricing[provider.accountCategory];
      res.status(400).json({
        code: 'WRONG_AMOUNT',
        error: `MONTANT INCORRECT - Aucune catégorie ne correspond à ${paidAmountCdf ? paidAmountCdf.toLocaleString('fr-FR') : '0'} CDF. Voici les prix : Catégorie A = 1S = ${prices.A.toLocaleString('fr-FR')} CDF | Catégorie B = 15 JRS = ${prices.B.toLocaleString('fr-FR')} CDF | Catégorie C = 1 MOIS = ${prices.C.toLocaleString('fr-FR')} CDF. Choisis la bonne catégorie.`,
        prices,
      });
      return;
    }

    const verificationSummary = `MONTANT CORRECT - ${catMeta.shortLabel} confirmée`;

    const payment: SubscriptionPayment = {
      id: `pay-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      providerId: provider.id,
      userId: user.id,
      providerName: provider.name,
      accountType: provider.accountType,
      accountCategory: provider.accountCategory,
      categoryCode,
      categoryLabel: catMeta.fullLabel,
      durationDays,
      operator: operatorRaw,
      amountCdf: expectedAmountCdf,
      expectedAmountCdf,
      paidAmountCdf,
      payerPhone,
      recipientPhone: recipientPhoneInput,
      recipientName: recipientNameInput,
      currency,
      paidAmount: expectedAmountCdf,
      transactionRef: normRef,
      proofImageName,
      proofDataUrl,
      proofHash: finalProofHash,
      proofFileModifiedAt: Number.isFinite(proofFileModifiedAt) ? proofFileModifiedAt : undefined,
      verificationStatus: 'CORRECT',
      verificationCheckSummary: verificationSummary,
      status: 'En attente' as const,
      receiptCode: `NAYO-REC-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      createdAt: new Date().toISOString(),
    };

    provider.subscriptionRejectionReason = undefined;
    provider.subscriptionCategory = categoryCode;
    if (provider.subscriptionStatus !== 'ACTIF') {
      provider.subscriptionStatus = 'EN ATTENTE';
    }
    db.payments.unshift(payment);
    saveDatabase();
    res.status(201).json({
      payment,
      provider,
      message: 'MONTANT CORRECT - En attente de validation Admin',
    });
  });

  app.post('/api/provider/ads', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider) {
      res.status(404).json({ error: 'Profil introuvable.' });
      return;
    }

    const title = sanitizeText(req.body?.title, 120);
    const description = sanitizeText(req.body?.description, 260);
    const rawDays = Number(req.body?.durationDays);
    const durationDays: AdPlanDays = rawDays === 30 ? 30 : rawDays === 1 ? 1 : 7;
    const amountCdf = AD_PRICING[durationDays];
    const currencyRaw = sanitizeText(req.body?.currency, 10).toUpperCase();
    const currency: CurrencyCode = currencyRaw === 'USD' ? 'USD' : currencyRaw === 'EUR' ? 'EUR' : 'CDF';
    const validOps = getOperatorsForCurrency(currency);
    const operatorRaw = sanitizeText(req.body?.operator, 40) as PaymentOperator;
    if (!validOps.includes(operatorRaw)) {
      res.status(400).json({
        error:
          currency === 'EUR'
            ? 'Pour les paiements en €, choisissez Transfert Bancaire, Western Union ou MoneyGram.'
            : 'Pour les paiements en CDF ou $, choisissez Orange Money, Airtel Money ou M-Pesa.',
      });
      return;
    }
    const transactionRef = sanitizeText(req.body?.transactionRef, 80);
    if (!title || !description || transactionRef.length < 4) {
      res.status(400).json({ error: 'Titre de la pub, description courte et numéro de transaction requis.' });
      return;
    }

    const paidAmount = convertFromCdf(amountCdf, currency, db.exchangeRates);
    const photoDataUrl = isSafeAttachmentDataUrl(req.body?.photoDataUrl);
    const proofDataUrl = isSafeAttachmentDataUrl(req.body?.proofDataUrl);
    const proofImageName = sanitizeText(req.body?.proofImageName, 120) || undefined;
    const visualKey = sanitizeText(req.body?.visualKey, 40) || provider.avatarKey || 'entreprise';
    const targetBlock =
      provider.accountCategory === 'VENDEUR'
        ? 'market'
        : provider.accountCategory === 'ENTREPRISE'
          ? 'companies'
          : 'experts';

    const ad: BillboardAd = {
      id: `ad-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      providerId: provider.id,
      providerName: provider.name,
      accountCategory: provider.accountCategory,
      providerProvince: provider.province || 'Kinshasa',
      providerCommune: provider.commune,
      providerRating: provider.rating,
      title,
      description,
      photoDataUrl,
      mediaType: 'PHOTO',
      position: 'HAUT',
      isFounderAd: false,
      linkedUserId: user?.id,
      linkedClientMatricule: provider.matricule,
      linkedProfession: provider.profession,
      priceLabel: provider.priceLabel,
      visualKey,
      durationDays,
      amountCdf,
      currency,
      paidAmount,
      operator: operatorRaw,
      transactionRef,
      proofImageName,
      proofDataUrl,
      status: 'EN ATTENTE',
      startAt: null,
      endAt: null,
      targetBlock,
      likedBy: [],
      likesCount: 0,
      comments: [],
      createdAt: new Date().toISOString(),
    };

    db.billboardAds.unshift(ad);
    saveDatabase();
    res.status(201).json({
      ad,
      message: 'Votre demande de publicité est en attente de validation. Contact : contact@nayopro.pro',
    });
  });

  // ========================
  // PANNEAU PUBLICITAIRE INTERACTIF (J'AIME / COMMENTAIRES / RÉPONSES / TRAÇABILITÉ)
  // ========================
  app.post('/api/ads/:id/like', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const ad = db.billboardAds.find((a) => a.id === req.params.id);
    if (!ad) {
      res.status(404).json({ error: 'Publicité introuvable.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte utilisateur introuvable.' });
      return;
    }
    if (!Array.isArray(ad.likedBy)) ad.likedBy = [];
    const existingIdx = ad.likedBy.findIndex((l) => l.userId === user.id);
    let liked = false;
    if (existingIdx >= 0) {
      ad.likedBy.splice(existingIdx, 1);
      liked = false;
    } else {
      ad.likedBy.unshift({
        userId: user.id,
        userName: user.name,
        userMatricule: user.matricule || 'NAYO-CL-0000',
        likedAt: new Date().toISOString(),
      });
      liked = true;
      recordTraceability({
        category: 'PUB',
        actorUserId: user.id,
        actorName: user.name,
        actorMatricule: user.matricule,
        actorPhone: user.phone,
        targetName: ad.isFounderAd ? 'NAYOpro' : ad.providerName,
        targetMatricule: ad.linkedClientMatricule || 'NAYO-PUB',
        province: user.province,
        commune: user.commune,
        summary: `${user.name} (${user.matricule || 'Client'}) a aimé la publicité "${ad.title}".`,
        refCode: ad.id,
      });
    }
    ad.likesCount = ad.likedBy.length;
    saveDatabase();
    const resolved = resolveBillboardAds(db, false).find((a) => a.id === ad.id) || ad;
    res.json({ ad: resolved, liked });
  });

  app.post('/api/ads/:id/comment', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const ad = db.billboardAds.find((a) => a.id === req.params.id);
    if (!ad) {
      res.status(404).json({ error: 'Publicité introuvable.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte utilisateur introuvable.' });
      return;
    }
    const text = sanitizeText(req.body?.text, 500);
    if (!text) {
      res.status(400).json({ error: 'Écris ton commentaire avant d’envoyer.' });
      return;
    }
    if (!Array.isArray(ad.comments)) ad.comments = [];
    const comment: AdComment = {
      id: `adc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      authorUserId: user.id,
      authorName: user.name,
      authorMatricule: user.matricule || (user.role === 'ADMIN' ? 'ADMIN-NAYO' : 'NAYO-CL-0000'),
      authorAvatarDataUrl: user.avatarDataUrl,
      text,
      pinned: false,
      replies: [],
      createdAt: new Date().toISOString(),
    };
    ad.comments.push(comment);
    recordTraceability({
      category: 'PUB',
      actorUserId: user.id,
      actorName: user.name,
      actorMatricule: user.matricule,
      actorPhone: user.phone,
      targetName: ad.isFounderAd ? 'NAYOpro' : ad.providerName,
      targetMatricule: ad.linkedClientMatricule || 'NAYO-PUB',
      province: user.province,
      commune: user.commune,
      summary: `Commentaire sur publicité "${ad.title}" : ${text.slice(0, 120)}`,
      refCode: ad.id,
    });
    saveDatabase();
    const resolved = resolveBillboardAds(db, false).find((a) => a.id === ad.id) || ad;
    res.status(201).json({ ad: resolved, comment });
  });

  app.post('/api/ads/:id/comments/:commentId/reply', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const ad = db.billboardAds.find((a) => a.id === req.params.id);
    if (!ad || !Array.isArray(ad.comments)) {
      res.status(404).json({ error: 'Publicité ou commentaire introuvable.' });
      return;
    }
    const comment = ad.comments.find((c) => c.id === req.params.commentId);
    if (!comment) {
      res.status(404).json({ error: 'Commentaire introuvable.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte utilisateur introuvable.' });
      return;
    }
    const text = sanitizeText(req.body?.text, 400);
    if (!text) {
      res.status(400).json({ error: 'Écris ta réponse avant d’envoyer.' });
      return;
    }
    if (!Array.isArray(comment.replies)) comment.replies = [];
    const isAdmin = user.role === 'ADMIN';
    const isAdOwner = Boolean(
      (ad.linkedUserId && ad.linkedUserId === user.id) ||
        (ad.providerId && user.providerId && ad.providerId === user.providerId)
    );
    const reply: AdCommentReply = {
      id: `adr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      authorUserId: user.id,
      authorName: isAdmin ? 'Administrateur NAYOpro' : user.name,
      authorMatricule: isAdmin ? 'ADMIN-NAYO' : user.matricule || 'NAYO-CL-0000',
      authorAvatarDataUrl: user.avatarDataUrl,
      isAdmin,
      isAdOwner,
      text,
      createdAt: new Date().toISOString(),
    };
    comment.replies.push(reply);
    recordTraceability({
      category: 'PUB',
      actorUserId: user.id,
      actorName: user.name,
      actorMatricule: user.matricule,
      actorPhone: user.phone,
      targetName: ad.isFounderAd ? 'NAYOpro' : ad.providerName,
      summary: `Réponse à un commentaire sur "${ad.title}" : ${text.slice(0, 120)}`,
      refCode: ad.id,
    });
    saveDatabase();
    const resolved = resolveBillboardAds(db, false).find((a) => a.id === ad.id) || ad;
    res.status(201).json({ ad: resolved, reply });
  });

  const adViewCache = new Map<string, number>();
  const adActionCache = new Map<string, number>();

  app.post('/api/ads/:id/track', optionalAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const ad = db.billboardAds.find((a) => a.id === req.params.id);
    if (!ad) {
      res.status(404).json({ error: 'Publicité introuvable.' });
      return;
    }
    const prefetch = req.headers['sec-purpose'] || req.headers['purpose'];
    if (prefetch) {
      res.json({ ok: true, vues_totales: ad.vues_totales || 0 });
      return;
    }

    const actionRaw = sanitizeText(req.body?.action, 30).toUpperCase();
    const VALID_ACTIONS = ['VIEW', 'CLICK', 'VIEW_PROFILE', 'WHATSAPP', 'CALL', 'MESSAGE'];
    if (!VALID_ACTIONS.includes(actionRaw)) {
      res.status(400).json({ error: 'Action publicitaire invalide.' });
      return;
    }

    const visitorKey = getClientFingerprint(req, req.authUser?.id);
    const now = Date.now();

    if (actionRaw === 'VIEW') {
      const cacheKey = `${ad.id}_${visitorKey}`;
      const lastSeen = adViewCache.get(cacheKey) || 0;
      if (now - lastSeen < 6 * 3600000) {
        res.json({ ok: true, vues_totales: ad.vues_totales || 0 });
        return;
      }
      adViewCache.set(cacheKey, now);
      if (adViewCache.size > 5000) {
        const oldestKey = adViewCache.keys().next().value;
        if (oldestKey) adViewCache.delete(oldestKey);
      }

      ad.vues_totales = (Number(ad.vues_totales) || 0) + 1;
      saveDatabase();
      res.json({ ok: true, vues_totales: ad.vues_totales });
      return;
    }

    const actionCacheKey = `${ad.id}_${actionRaw}_${visitorKey}`;
    const lastActionTime = adActionCache.get(actionCacheKey) || 0;
    if (now - lastActionTime < 3000) {
      res.json({ ok: true });
      return;
    }
    adActionCache.set(actionCacheKey, now);
    if (adActionCache.size > 5000) {
      const oldestKey = adActionCache.keys().next().value;
      if (oldestKey) adActionCache.delete(oldestKey);
    }

    const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const actionLabel =
      actionRaw === 'WHATSAPP'
        ? 'Clic WhatsApp sur publicité'
        : actionRaw === 'CALL'
          ? 'Clic Appel Normal sur publicité'
          : actionRaw === 'CLICK'
            ? 'Clic lien externe sur publicité'
            : actionRaw === 'MESSAGE'
              ? 'Message sur publicité'
              : 'Ouverture profil client depuis publicité';

    recordTraceability({
      category: 'PUB',
      actorUserId: user?.id,
      actorName: user?.name || 'Visiteur NAYOpro',
      actorMatricule: user?.matricule || 'VISITEUR',
      actorPhone: user?.phone,
      targetName: ad.isFounderAd ? 'NAYOpro' : ad.providerName,
      targetMatricule: ad.linkedClientMatricule || 'NAYO-PUB',
      province: user?.province || ad.providerProvince,
      commune: user?.commune || ad.providerCommune,
      summary: `${actionLabel} "${ad.title}".`,
      refCode: ad.id,
    });
    saveDatabase();
    res.json({ ok: true });
  });

  // ========================
  // MODULE EMPLOI & STAGES (SKILLS TO JOBS)
  // ========================
  app.post('/api/jobs', requireAuth, requireRole('ENTREPRISE', 'ADMIN'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id)!;
    let companyId = 'comp-1';
    let companyName = 'Congo Bâtiment & Négoce SARL';
    let companyProvince = 'Kinshasa';

    if (user.role === 'ENTREPRISE') {
      const company = db.providers.find((p) => p.id === user.providerId);
      // Abonnement ACTIF obligatoire pour publier
      if (!company || company.subscriptionStatus !== 'ACTIF') {
        res.status(403).json({
          error: 'Abonnement entreprise ACTIF obligatoire pour publier une offre d’emploi ou de stage.',
        });
        return;
      }
      companyId = company.id;
      companyName = company.name;
      companyProvince = company.province || 'Kinshasa';
    }

    const title = sanitizeText(req.body?.title, 120);
    const typeRaw = sanitizeText(req.body?.type, 40) as JobOfferType;
    const validTypes: JobOfferType[] = ['Emploi CDI', 'CDD', 'Stage', 'Mission'];
    const province = sanitizeText(req.body?.province, 60) || companyProvince;
    const commune = sanitizeText(req.body?.commune, 60);
    const domain = sanitizeText(req.body?.domain, 80) || 'Services & Commerce';
    const salaryLabel = sanitizeText(req.body?.salaryLabel, 80) || 'À discuter';
    const rawSalaryCdf = Number(req.body?.salaryCdf);
    const salaryCdf =
      Number.isFinite(rawSalaryCdf) && rawSalaryCdf > 0
        ? Math.round(rawSalaryCdf)
        : extractCdfFromLabel(salaryLabel);
    const description = sanitizeText(req.body?.description, 1000);
    const deadline = sanitizeText(req.body?.deadline, 30);
    const positions = Math.max(1, Math.min(50, Number(req.body?.positions) || 1));
    const skillsInput = Array.isArray(req.body?.skills)
      ? req.body.skills.map((s: unknown) => sanitizeText(s, 50)).filter(Boolean)
      : sanitizeText(req.body?.skills, 250)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    if (!title || !validTypes.includes(typeRaw) || !commune || !description || !deadline) {
      res.status(400).json({ error: 'Veuillez compléter tous les champs de l’offre.' });
      return;
    }

    const job: JobOffer = {
      id: `job-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      companyId,
      companyName,
      companyLogoKey: companyName
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join(''),
      title,
      type: typeRaw,
      domain,
      province,
      commune,
      salaryCdf,
      salaryLabel: salaryLabel === 'À discuter' && salaryCdf ? `${salaryCdf.toLocaleString('fr-FR')} CDF / mois` : salaryLabel,
      description,
      skills: skillsInput.slice(0, 8),
      deadline,
      positions,
      // L'offre part en EN ATTENTE, l'ADMIN doit la valider avant publication
      status: 'EN ATTENTE',
      createdAt: new Date().toISOString(),
    };

    db.jobs.unshift(job);
    saveDatabase();
    res.status(201).json({
      job,
      message: "Offre soumise ! Elle est en attente de validation par l'Admin NAYOpro avant publication.",
    });
  });

  app.post('/api/jobs/:id/apply', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const job = db.jobs.find((j) => j.id === req.params.id && j.status === 'VALIDÉE');
    if (!job) {
      res.status(404).json({ error: 'Offre non trouvée ou non publiée.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte Client introuvable.' });
      return;
    }

    const fullName = sanitizeText(req.body?.fullName, 120) || user.name;
    const whatsapp = sanitizeText(req.body?.whatsapp, 40) || user.phone;
    const email = '';
    const province = sanitizeText(req.body?.province, 60) || user.province || job.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user.commune;
    const skills = sanitizeText(req.body?.skills, 300);
    const presentation = sanitizeText(req.body?.presentation, 1000);
    const cvFileName = sanitizeText(req.body?.cvFileName, 120) || undefined;
    const cvDataUrl = isSafeAttachmentDataUrl(req.body?.cvDataUrl);

    if (!fullName || !whatsapp || !commune || !skills || !presentation) {
      res.status(400).json({ error: 'Veuillez renseigner votre nom, WhatsApp, ville/commune, compétences et présentation.' });
      return;
    }

    if (!user.jobMatricule) {
      user.jobMatricule = generateNextMatricule('CV');
      user.jobStatus = 'EN ATTENTE';
    }

    const application = {
      id: `app-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      jobId: job.id,
      jobTitle: job.title,
      companyId: job.companyId,
      companyName: job.companyName,
      candidateUserId: user.id,
      matricule: user.jobMatricule,
      paymentStatus: user.jobStatus || ('EN ATTENTE' as const),
      fullName,
      whatsapp,
      email,
      province,
      commune,
      skills,
      presentation,
      cvFileName,
      cvDataUrl,
      status: 'Envoyée' as const,
      createdAt: new Date().toISOString(),
    };
    db.applications.unshift(application);
    db.cvLogs.unshift({
      id: `cvl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      applicationId: application.id,
      jobId: job.id,
      jobTitle: job.title,
      candidateName: fullName,
      candidateMatricule: user.jobMatricule,
      companyId: job.companyId,
      companyName: job.companyName,
      action: 'ENVOYÉ',
      createdAt: new Date().toISOString(),
    });
    recordTraceability({
      category: 'CV',
      actorUserId: user.id,
      actorName: fullName,
      actorMatricule: user.jobMatricule,
      actorPhone: whatsapp,
      targetName: job.companyName,
      province,
      commune,
      summary: `CV envoyé pour "${job.title}" (${user.jobMatricule}).`,
      refCode: user.jobMatricule,
    });
    saveDatabase();

    res.status(201).json({
      application,
      user: sanitizeUser(user),
      jobMatricule: user.jobMatricule,
      message: `Candidature envoyée avec votre Code Matricule ${user.jobMatricule}. Contactez l'Administrateur NAYOpro sur WhatsApp pour activation.`,
    });
  });

  app.post('/api/applications/:id/cv-log', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const appItem = db.applications.find((a) => a.id === req.params.id);
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!appItem || !user) {
      res.status(404).json({ error: 'Candidature introuvable.' });
      return;
    }
    const actionRaw = sanitizeText(req.body?.action, 20).toUpperCase();
    const action = actionRaw === 'CONTACTÉ' ? 'CONTACTÉ' : 'CONSULTÉ';
    const entry = {
      id: `cvl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      applicationId: appItem.id,
      jobId: appItem.jobId,
      jobTitle: appItem.jobTitle,
      candidateName: appItem.fullName,
      candidateMatricule: appItem.matricule || 'NAYO-JB-0000',
      companyId: appItem.companyId,
      companyName: appItem.companyName,
      action: action as 'CONSULTÉ' | 'CONTACTÉ',
      createdAt: new Date().toISOString(),
    };
    db.cvLogs.unshift(entry);
    recordTraceability({
      category: 'CV',
      actorUserId: user.id,
      actorName: user.name,
      actorMatricule: user.matricule,
      targetName: appItem.fullName,
      targetMatricule: appItem.matricule,
      summary: `CV ${action.toLowerCase()} par ${user.name} (${appItem.jobTitle}).`,
      refCode: appItem.matricule,
    });
    saveDatabase();
    res.status(201).json({ log: entry });
  });

  app.patch('/api/company/applications/:id', requireAuth, requireRole('ENTREPRISE', 'ADMIN'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const appItem = db.applications.find((a) => a.id === req.params.id);
    if (!appItem) {
      res.status(404).json({ error: 'Candidature introuvable.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.authUser!.id)!;
    if (user.role === 'ENTREPRISE' && appItem.companyId !== user.providerId) {
      res.status(403).json({ error: 'Accès interdit à cette candidature.' });
      return;
    }
    const status = req.body?.status === 'Acceptée' ? 'Acceptée' : req.body?.status === 'Refusée' ? 'Refusée' : null;
    if (!status) {
      res.status(400).json({ error: 'Statut invalide.' });
      return;
    }
    appItem.status = status;
    saveDatabase();
    res.json({ application: appItem });
  });

  // ========================
  // ESPACE NAYO (RÉSEAU COMMUNAUTAIRE PRO)
  // ========================
  app.get('/api/espace', optionalAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const isAdmin = req.authUser?.role === 'ADMIN';
    const rawPosts = (db.espacePosts || [])
      .filter((p) => isAdmin || !p.hidden)
      .sort((a, b) => {
        if ((b.pinned ? 1 : 0) !== (a.pinned ? 1 : 0)) return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      });
    res.json({ posts: isAdmin ? rawPosts : rawPosts.map(sanitizePublicEspacePost) });
  });

  app.post('/api/espace', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }
    const typeRaw = sanitizeText(req.body?.type, 20).toUpperCase();
    const type: EspacePostType = typeRaw === 'VENTE' || typeRaw === 'TRAVAIL' ? (typeRaw as EspacePostType) : 'DEMANDE';
    const title = sanitizeText(req.body?.title, 140);
    const description = sanitizeText(req.body?.description, 800);
    const province = sanitizeText(req.body?.province, 60) || user.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user.commune || 'Gombe';
    const quartier = sanitizeText(req.body?.quartier, 80) || user.quartier || undefined;
    const rawPrice = Number(req.body?.priceCdf);
    const priceCdf = Number.isFinite(rawPrice) && rawPrice > 0 ? Math.round(rawPrice) : null;
    const quantityLabel = sanitizeText(req.body?.quantityLabel, 80) || undefined;
    const deliveryToday = Boolean(req.body?.deliveryToday);
    const photoDataUrl =
      isSafeRemoteMediaUrl(req.body?.photoDataUrl) || isSafeAttachmentDataUrl(req.body?.photoDataUrl);
    const videoUrl = isSafeRemoteMediaUrl(req.body?.videoUrl);

    if (!title || description.length < 5) {
      res.status(400).json({ error: 'Titre et description requis (min. 5 caractères).' });
      return;
    }

    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) : undefined;
    const roleLabel = provider?.accountCategory || (user.role === 'ADMIN' ? 'FONDATEUR' : 'CLIENT');
    const comments: EspacePost['comments'] = [];

    // Si c'est une DEMANDE, l'Assistant NAYO répond automatiquement dans la langue du site avec les meilleurs prestataires proches
    const reqLang = String(req.body?.lang || 'fr').trim().toLowerCase();
    const botLang: 'fr' | 'ln' | 'en' | 'sw' | 'pt' | 'es' =
      reqLang === 'ln' || reqLang === 'en' || reqLang === 'sw' || reqLang === 'pt' || reqLang === 'es' ? reqLang : 'fr';
    const trBot = (fr: string, ln: string, en: string, sw: string, pt: string, es: string): string => {
      if (botLang === 'ln') return ln;
      if (botLang === 'en') return en;
      if (botLang === 'sw') return sw;
      if (botLang === 'pt') return pt;
      if (botLang === 'es') return es;
      return fr;
    };

    if (type === 'DEMANDE') {
      const textNorm = normalizeSearchStr(`${title} ${description}`);
      const origin = getCommuneCoords(commune, province);
      const matches = db.providers
        .filter((p) => p.subscriptionStatus === 'ACTIF')
        .map((p) => {
          const profNorm = normalizeSearchStr(`${p.profession} ${p.dispoMetier || ''} ${p.description}`);
          const kwHit = profNorm.split(/\s+/).some((w) => w.length >= 4 && textNorm.includes(w));
          const sameCommune = (p.currentCommune || p.commune).toLowerCase() === commune.toLowerCase();
          const dist = Math.round(haversineDistanceKm(origin, getProviderCoords(p)) * 10) / 10;
          return { p, kwHit, sameCommune, dist };
        })
        .filter((m) => m.kwHit || m.sameCommune)
        .sort((a, b) => (b.kwHit ? 2 : 0) + (b.p.dispoNow ? 1 : 0) - ((a.kwHit ? 2 : 0) + (a.p.dispoNow ? 1 : 0)) || a.dist - b.dist)
        .slice(0, 2);

      if (matches.length > 0) {
        const listStr = matches
          .map(
            (m) =>
              `${m.p.name} (${m.p.matricule || 'ACTIF'} · ${m.p.profession} ${trBot('à', 'na', 'in', 'katika', 'em', 'en')} ${m.p.currentCommune || m.p.commune}${m.p.dispoNow ? ` — ${trBot('DISPO MAINTENANT', 'AZALI SIKOYO', 'AVAILABLE NOW', 'ANAPATIKANA SASA', 'DISPONÍVEL AGORA', 'DISPONIBLE AHORA')}` : ''})`
          )
          .join(' | ');
        comments.push({
          id: `ec-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          authorUserId: 'nayo-assistant',
          authorName: 'Assistant NAYO',
          authorMatricule: 'NAYO-BOT',
          text: trBot(
            `Suggestion 24/7 NAYOpro : ${listStr}. Cliquez sur un profil ou demandez un devis rapide !`,
            `Likanisi 24/7 NAYOpro : ${listStr}. Finika na profil moko to senga devis ya noki !`,
            `24/7 NAYOpro Suggestion: ${listStr}. Tap a profile or request a quick quote!`,
            `Pendekezo 24/7 NAYOpro: ${listStr}. Bofya wasifu au omba bei ya haraka!`,
            `Sugestão 24/7 NAYOpro: ${listStr}. Clique num perfil ou peça um orçamento rápido!`,
            `Sugerencia 24/7 NAYOpro: ${listStr}. Haz clic en un perfil o pide un presupuesto rápido!`
          ),
          isAssistant: true,
          createdAt: new Date().toISOString(),
        });
      }
    }

    const post: EspacePost = {
      id: `esp-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      type,
      authorUserId: user.id,
      authorName: user.name,
      authorMatricule: user.matricule || 'NAYO-CL-0000',
      authorRole: roleLabel,
      authorPhone: user.phone,
      province,
      commune,
      quartier,
      title,
      description,
      priceCdf,
      quantityLabel,
      deliveryToday,
      photoDataUrl,
      videoUrl,
      likes: [],
      comments,
      pinned: false,
      hidden: false,
      reported: false,
      createdAt: new Date().toISOString(),
    };

    db.espacePosts.unshift(post);
    saveDatabase();
    res.status(201).json({ post });
  });

  app.post('/api/espace/:id/like', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const post = db.espacePosts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Publication introuvable.' });
      return;
    }
    const uid = req.authUser!.id;
    const idx = post.likes.indexOf(uid);
    if (idx >= 0) post.likes.splice(idx, 1);
    else post.likes.push(uid);
    saveDatabase();
    res.json({ post });
  });

  app.post('/api/espace/:id/comment', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const post = db.espacePosts.find((p) => p.id === req.params.id);
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!post || !user) {
      res.status(404).json({ error: 'Publication introuvable.' });
      return;
    }
    const text = sanitizeText(req.body?.text, 400);
    if (!text) {
      res.status(400).json({ error: 'Commentaire vide.' });
      return;
    }
    post.comments.push({
      id: `ec-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      authorUserId: user.id,
      authorName: user.name,
      authorMatricule: user.matricule || 'NAYO-CL-0000',
      text,
      createdAt: new Date().toISOString(),
    });
    saveDatabase();
    res.status(201).json({ post });
  });

  app.post('/api/espace/:id/report', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const post = db.espacePosts.find((p) => p.id === req.params.id);
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!post || !user) {
      res.status(404).json({ error: 'Publication introuvable.' });
      return;
    }
    if (post.authorUserId === user.id) {
      res.status(400).json({ error: 'Vous ne pouvez pas signaler votre propre publication.' });
      return;
    }
    const alreadyReported = db.reports.some(
      (r) =>
        r.status === 'Ouvert' &&
        r.reporterUserId === user.id &&
        r.targetType === 'espace' &&
        r.targetId === post.id
    );
    if (alreadyReported) {
      res.status(409).json({ error: 'Vous avez déjà signalé cette publication.' });
      return;
    }
    const reason = sanitizeText(req.body?.reason, 300) || 'Publication suspecte ou inappropriée';
    post.reported = true;
    const report: ReportItem = {
      id: `rep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      targetType: 'espace',
      targetId: post.id,
      providerId: '',
      providerName: post.authorName,
      reporterName: user.name,
      reporterUserId: user.id,
      reporterMatricule: user.matricule,
      reporterPhone: user.phone,
      reportedUserId: post.authorUserId,
      reportedUserName: post.authorName,
      reportedUserMatricule: post.authorMatricule,
      severity: 'normal',
      reason: `Espace NAYO (${post.title}) : ${reason}`,
      status: 'Ouvert',
      createdAt: new Date().toISOString(),
    };
    db.reports.unshift(report);
    const authorUser = db.users.find((u) => u.id === post.authorUserId);
    const authorProvider = authorUser?.providerId ? db.providers.find((p) => p.id === authorUser.providerId) : undefined;
    const autoPaused = autoPauseOnThreeReports(db, {
      targetType: 'espace',
      targetId: post.id,
      reportedUser: authorUser,
      provider: authorProvider,
      espacePost: post,
    });
    saveDatabase();
    res.status(201).json({ post: sanitizePublicEspacePost(post), report, autoPaused });
  });

  // DEMANDES PHOTO PROBLÈME CLIENT (1-3 photos + 1 phrase + 9 départements + commune + WhatsApp + Conditions)
  app.post('/api/problem-requests', optionalAuth, async (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    const probLimit = checkPublicActionRateLimit(`problem-req:${ip}`, 4, 60 * 60 * 1000);
    if (!probLimit.allowed) {
      res.setHeader('Retry-After', String(probLimit.retryAfterSec));
      res.status(429).json({ error: 'Trop de demandes photo envoyées. Patientez avant de réessayer.' });
      return;
    }
    const db = getDb();
    if (req.body?.conditionsAccepted !== true) {
      res.status(400).json({ error: "Veuillez accepter les Conditions NAYOpro avant d'envoyer votre demande." });
      return;
    }

    const photosRaw = Array.isArray(req.body?.photosDataUrls) ? req.body.photosDataUrls.slice(0, 3) : [];
    const photosDataUrls = photosRaw
      .map((p: unknown) => isSafeAttachmentDataUrl(p))
      .filter((v: string | undefined): v is string => Boolean(v));
    const description = sanitizeText(req.body?.description, 320);
    const departmentId = sanitizeText(req.body?.departmentId, 60);
    const commune = sanitizeText(req.body?.commune, 60);
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const whatsapp = sanitizeText(req.body?.whatsapp, 40);
    const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const clientName = sanitizeText(req.body?.clientName, 80) || user?.name || 'Client NAYOpro';

    if (photosDataUrls.length < 1 || description.length < 4 || !departmentId || !commune || normalizeKinshasaPhone(whatsapp).length < 8) {
      res.status(400).json({
        error: 'Veuillez ajouter au moins 1 photo, une phrase expliquant le problème, le département, la commune et votre numéro WhatsApp.',
      });
      return;
    }

    const deptMatch =
      PROBLEM_PHOTO_DEPARTMENTS.find((d) => d.id === departmentId || d.deptId === departmentId) ||
      PROBLEM_PHOTO_DEPARTMENTS[0];
    const requestNumber = generateNextMatricule('DEM');
    const nowIso = new Date().toISOString();
    const item: ProblemRequest = {
      id: `dem-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      requestNumber,
      clientUserId: user?.id,
      clientName,
      clientMatricule: user?.matricule,
      whatsapp,
      province,
      commune,
      departmentId: deptMatch.deptId,
      departmentLabel: deptMatch.labelFr,
      description,
      photosDataUrls,
      conditionsAccepted: true,
      status: 'NOUVEAU',
      createdAt: nowIso,
    };

    if (!Array.isArray(db.problemRequests)) db.problemRequests = [];
    db.problemRequests.unshift(item);

    recordTraceability({
      category: 'DEVIS',
      actorUserId: user?.id,
      actorName: clientName,
      actorMatricule: user?.matricule || requestNumber,
      actorPhone: whatsapp,
      province,
      commune,
      summary: `Photo Problème ${requestNumber} (${deptMatch.labelFr}) : ${description.slice(0, 120)}`,
      refCode: requestNumber,
    });
    notifyAdminClientEvent(db, {
      type: 'DEMANDE',
      title: `Nouvelle Photo Problème ${requestNumber}`,
      summary: `${deptMatch.labelFr} (${province} / ${commune}) — ${description.slice(0, 140)}`,
      clientName,
      clientPhone: whatsapp,
      commune,
      refCode: requestNumber,
      targetMenu: 'demandes-photo',
      emailSubject: `Nouvelle Photo Problème ${requestNumber} — ${deptMatch.labelFr} (${commune})`,
      emailHtml: `<p><strong>Demande ${escapeHtmlSafe(requestNumber)}</strong></p><p>Client : ${escapeHtmlSafe(clientName)} · WhatsApp : ${escapeHtmlSafe(whatsapp)}</p><p>Département : ${escapeHtmlSafe(deptMatch.labelFr)} · Commune : ${escapeHtmlSafe(commune)}</p><p>Problème : ${escapeHtmlSafe(description)}</p><p>Ouvrez l'espace Fondateur → Demandes / Photo Problème pour traiter.</p>`,
    });
    saveDatabase();

    res.status(201).json({
      problemRequest: item,
      message: 'Demande reçue. NAYOpro te répond sur WhatsApp dans quelques minutes.',
    });
  });

  // MESSAGES CONTACT DIRECT CLIENTS (ENREGISTREMENT AUTOMATIQUE ADMIN + NOTIFICATIONS)
  app.post('/api/contact-messages', optionalAuth, (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    const contactLimit = checkPublicActionRateLimit(`contact-msg:${ip}`, 10, 15 * 60 * 1000);
    if (!contactLimit.allowed) {
      res.setHeader('Retry-After', String(contactLimit.retryAfterSec));
      res.status(429).json({ error: 'Trop de messages envoyés. Patientez quelques minutes.' });
      return;
    }
    const db = getDb();
    const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const name = sanitizeText(req.body?.name, 100) || user?.name || '';
    const phone = sanitizeText(req.body?.phone, 40) || user?.phone || '';
    const email = sanitizeText(req.body?.email, 140) || user?.email || '';
    const commune = sanitizeText(req.body?.commune, 60) || user?.commune || 'Gombe';
    const subject = sanitizeText(req.body?.subject, 120) || 'Demande de renseignements';
    const message = sanitizeText(req.body?.message, 1200);

    if (name.trim().length < 2 || message.trim().length < 4) {
      res.status(400).json({ error: 'Veuillez indiquer votre nom et votre message (min. 4 caractères).' });
      return;
    }

    if (!Array.isArray(db.contactMessages)) db.contactMessages = [];
    const nextNum = db.contactMessages.length + 1;
    const messageNumber = `NAYO-CT-${String(nextNum).padStart(3, '0')}`;
    const record: ContactMessageRecord = {
      id: `ct-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      messageNumber,
      clientUserId: user?.id,
      name: name.trim(),
      phone: phone ? phone.trim() : undefined,
      email: email ? email.trim() : undefined,
      commune,
      subject,
      message: message.trim(),
      status: 'NOUVEAU',
      createdAt: new Date().toISOString(),
    };
    db.contactMessages.unshift(record);
    if (db.contactMessages.length > 500) {
      db.contactMessages = db.contactMessages.slice(0, 500);
    }

    recordTraceability({
      category: 'MESSAGE',
      actorUserId: user?.id,
      actorName: record.name,
      actorMatricule: user?.matricule || messageNumber,
      actorPhone: record.phone,
      commune,
      summary: `Contact ${messageNumber} (${subject}) : ${record.message.slice(0, 140)}`,
      refCode: messageNumber,
    });
    notifyAdminClientEvent(db, {
      type: 'CONTACT',
      title: `Nouveau message Contact ${messageNumber} (${subject})`,
      summary: `${record.name} (${commune}) : ${record.message.slice(0, 160)}`,
      clientName: record.name,
      clientPhone: record.phone,
      commune,
      refCode: messageNumber,
      targetMenu: 'assistant',
    });
    saveDatabase();
    res.status(201).json({ contactMessage: record });
  });

  // ========================
  // ASSISTANT DU SERVICE CLIENT NAYO PRO 24/7 (FR / LN / EN / SW + DONNÉES RÉELLES)
  // ========================
  app.post('/api/assistant/query', optionalAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    expireOutdatedSubscriptions();
    const rawLang = String(req.body?.lang || 'fr').trim().toLowerCase();
    const lang: 'fr' | 'ln' | 'en' | 'sw' | 'pt' | 'es' =
      rawLang === 'ln' || rawLang === 'en' || rawLang === 'sw' || rawLang === 'pt' || rawLang === 'es' ? rawLang : 'fr';
    const trMsg = (fr: string, ln: string, en: string, sw: string, pt?: string, es?: string): string => {
      if (lang === 'ln') return ln;
      if (lang === 'en') return en;
      if (lang === 'sw') return sw;
      if (lang === 'pt') return pt || en;
      if (lang === 'es') return es || en;
      return fr;
    };

    const message = sanitizeText(req.body?.message, 400);
    const userProvince = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const userCommune = sanitizeText(req.body?.commune, 60) || '';
    if (!message) {
      res.status(400).json({
        error: trMsg(
          'Écrivez votre question à NAYO PRO.',
          'Koma motuna na yo na NAYO PRO.',
          'Write your question to NAYO PRO.',
          'Andika swali lako kwa NAYO PRO.',
          'Escreva a sua pergunta à NAYO PRO.',
          'Escribe tu pregunta a NAYO PRO.'
        ),
      });
      return;
    }

    const founderWhatsapp = db.siteSettings?.supportWhatsapp || ADMIN_SUPPORT_PHONE;
    const norm = normalizeSearchStr(message);

    // Protection stricte & confidentialité (ADM, mots de passe, numéros de paiement, caisse, dossiers clients)
    const sensitiveTriggers = [
      'mot de passe',
      'password',
      'code secret',
      'code adm',
      'acces admin',
      'access admin',
      'admin access',
      'compte adm',
      'adm ',
      'numero secret',
      'secret number',
      'numero de paiement',
      'numeros de paiement',
      'payment number',
      'dossier client',
      'dossiers clients',
      'dossier des clients',
      'client dossier',
      'client file',
      'caisse',
      'pirat',
      'hack',
      'nywila',
      'siri',
    ];
    if (sensitiveTriggers.some((trig) => norm.includes(trig)) || norm === 'adm') {
      res.json({
        reply: trMsg(
          'Je ne peux pas donner ça, contacte la Secrétaire.',
          'Nakoki kopesa yango te, benga Secrétaire.',
          'I cannot share that information, please contact the Secretary.',
          'Siwezi kutoa taarifa hizo, tafadhali wasiliana na Katibu.',
          'Não posso partilhar essa informação, por favor contacte o Secretariado.',
          'No puedo compartir esa información, por favor contacte con la Secretaría.'
        ),
        detectedKeyword: 'SECURITY_BLOCKED',
        detectedCommune: userCommune,
        detectedProvince: userProvince,
        providers: [],
        materials: [],
        machinery: [],
        jobs: [],
        createdDemand: null,
        canContactFounder: false,
      });
      return;
    }

    const activeProviders = db.providers.filter((p) => p.subscriptionStatus === 'ACTIF');
    const activeDeptsCount = db.departments.filter((d) => d.active).length;
    const activeMachines = (db.machineryFleet || []).filter((m) => m.status === 'DISPO');
    const activePartners = (db.partners || []).filter((p) => p.active && (p.status || 'ACTIF') === 'ACTIF');

    // FAQ & Service Client multilingues (FR, LN, EN, SW)
    let faqReply = '';
    let detectedIntent = '';

    const isGreeting = /^(bonjour|bonsoir|salut|hello|hi|hey|mbote|habari|jambo|mambo)\b/.test(norm);
    const isPaymentOrInvoice =
      norm.includes('payer') ||
      norm.includes('paiement') ||
      norm.includes('abonnement') ||
      norm.includes('renouvel') ||
      norm.includes('facture') ||
      norm.includes('pay') ||
      norm.includes('subscription') ||
      norm.includes('renew') ||
      norm.includes('invoice') ||
      norm.includes('kofuta') ||
      norm.includes('malipo') ||
      norm.includes('ankara');

    if (isGreeting && norm.split(/\s+/).length <= 3) {
      detectedIntent = 'FAQ_GREETING';
      faqReply = trMsg(
        "Bienvenue chez l'Assistant du Service Client de NAYO PRO. Comment je peux t'aider ?",
        'Boyei malamu na Mosungi ya Service Client ya NAYO PRO. Ndenge nini nakoki kosalisa yo?',
        'Welcome to NAYO PRO Customer Service Assistant. How can I help you?',
        'Karibu kwa Msaidizi wa Huduma kwa Wateja wa NAYO PRO. Ninawezaje kukusaidia?',
        'Bem-vindo ao Assistente de Apoio ao Cliente da NAYO PRO. Como posso ajudar?',
        'Bienvenido al Asistente de Atención al Cliente de NAYO PRO. ¿Cómo puedo ayudarte?'
      );
    } else if (
      norm.includes('inscri') ||
      norm.includes('creer un compte') ||
      norm.includes('compte gratuit') ||
      norm.includes('sign up') ||
      norm.includes('register') ||
      norm.includes('create account') ||
      norm.includes('kokomisa') ||
      norm.includes('komikomisa') ||
      norm.includes('jisajili') ||
      norm.includes('usajili')
    ) {
      detectedIntent = 'FAQ_INSCRIPTION';
      faqReply = trMsg(
        `Avec plaisir ! L'inscription sur NAYO PRO prend 30 secondes : cliquez sur « S'INSCRIRE », saisissez votre nom, votre numéro WhatsApp, votre province/commune (et votre métier si vous êtes pro) ainsi qu'un code secret à 4 chiffres. Vous recevez aussitôt votre matricule officiel NAYO PRO !`,
        `Na esengo ! Komikomisa na NAYO PRO esalaka sekundɛ 30 : finika « KOMIKOMISA », koma kombo na yo, nimero na yo ya WhatsApp, province/commune na yo (mpe mosala na yo soki ozali pro) mpe code secret ya ba chiffres 4. Okozwa mbala moko matricule na yo ya NAYO PRO !`,
        `With pleasure! Signing up on NAYO PRO takes 30 seconds: click "SIGN UP", enter your name, WhatsApp number, province/commune (and your trade if you are a pro), plus a 4-digit secret code. You will immediately receive your official NAYO PRO ID!`,
        `Kwa furaha! Kujisajili kwenye NAYO PRO huchukua sekunde 30: bofya "JISAJILI", weka jina lako, nambari ya WhatsApp, mkoa/komini (na kazi yako kama ni mtaalamu), pamoja na namba ya siri ya tarakimu 4. Utapokea mara moja kitambulisho chako rasmi cha NAYO PRO!`,
        `Com prazer! O registo na NAYO PRO demora 30 segundos: clique em "REGISTAR-SE", insira o seu nome, número WhatsApp, província/comuna (e a sua profissão) e um código secreto de 4 dígitos. Receberá de imediato o seu número oficial NAYO PRO!`,
        `¡Con mucho gusto! Registrarse en NAYO PRO toma 30 segundos: haz clic en "REGISTRARSE", ingresa tu nombre, número de WhatsApp, provincia/comuna (y tu oficio) más un código secreto de 4 dígitos. ¡Recibirás tu matrícula oficial NAYO PRO al instante!`
      );
    } else if (isPaymentOrInvoice) {
      detectedIntent = 'FAQ_PAIEMENT';
      faqReply = trMsg(
        `Voici comment payer, renouveler ou récupérer votre facture sur NAYO PRO : ouvrez la page Abonnement ou Paiement, choisissez Mobile Money (M-Pesa, Airtel Money, Orange Money) ou Carte, suivez les étapes affichées à l'écran puis téléchargez votre facture officielle depuis « Mon Profil ». En cas de blocage, contactez la Secrétaire.`,
        `Tala ndenge ya kofuta, kobongisa abonnement to kozwa facture na yo na NAYO PRO : fungola lokasa Abonnement to Paiement, pona Mobile Money (M-Pesa, Airtel Money, Orange Money) to Carte, landa malako na écran mpe zwa facture na yo na « Profil na Ngai ». Soki mokakatano ezali, benga Secrétaire.`,
        `Here is how to pay, renew, or get your invoice on NAYO PRO: open the Subscription or Payment page, choose Mobile Money (M-Pesa, Airtel Money, Orange Money) or Card, follow the on-screen steps, and download your official invoice under "My Profile". If you need further help, please contact the Secretary.`,
        `Hivi ndivyo unavyoweza kulipa, kuhuisha usajili au kupata ankara yako kwenye NAYO PRO: fungua ukurasa wa Usajili au Malipo, chagua Mobile Money (M-Pesa, Airtel Money, Orange Money) au Kadi, fuata maelekezo kwenye skrini kisha pakua ankara yako rasmi kupitia "Wasifu Wangu". Ukiwa na tatizo, wasiliana na Katibu.`,
        `Veja como pagar, renovar ou obter a sua fatura na NAYO PRO: abra a página Subscrição ou Pagamento, escolha Mobile Money (M-Pesa, Airtel Money, Orange Money) ou Cartão, siga os passos no ecrã e descarregue a sua fatura oficial em "Meu Perfil". Se precisar de ajuda, contacte o Secretariado.`,
        `Así puedes pagar, renovar o descargar tu factura en NAYO PRO: abre la página Suscripción o Pago, elige Mobile Money (M-Pesa, Airtel Money, Orange Money) o Tarjeta, sigue los pasos en pantalla y descarga tu factura oficial en "Mi Perfil". Si tienes algún bloqueo, contacta con la Secretaría.`
      );
    } else if (
      norm.includes('comment trouver un expert') ||
      (norm.includes('trouver') && norm.includes('expert')) ||
      (norm.includes('find') && norm.includes('expert')) ||
      (norm.includes('kozwa') && norm.includes('expert')) ||
      (norm.includes('kupata') && norm.includes('mtaalamu'))
    ) {
      detectedIntent = 'FAQ_EXPERT';
      faqReply = trMsg(
        `Nous avons actuellement ${activeProviders.length} prestataire(s) actif(s) dans ${activeDeptsCount} départements. Tapez le métier recherché (ex: plombier, électricien, maçon) dans la barre de recherche ou envoyez une « Photo Problème » pour être mis en relation près de votre commune.`,
        `Tozali sikoyo na ba experts ${activeProviders.length} oyo bazali kosala na bitape ${activeDeptsCount}. Koma mosala oyo ozali koluka (ndakisa: plombier, électricien, maçon) to tinda « Photo ya Likambo » mpo okutana na expert pembeni na yo.`,
        `We currently have ${activeProviders.length} active professional(s) across ${activeDeptsCount} departments. Type the trade you need (e.g., plumber, electrician, mason) in the search bar or send a "Photo Problem" to get matched near your area.`,
        `Kwa sasa tuna wataalamu ${activeProviders.length} wanaofanya kazi katika idara ${activeDeptsCount}. Andika kazi unayotafuta (mfano: fundi bomba, umeme, mwashi) kwenye kisanduku cha utafutaji au tuma "Picha ya Tatizo" ili kuunganishwa karibu nawe.`,
        `Temos atualmente ${activeProviders.length} profissional(is) ativo(s) em ${activeDeptsCount} departamentos. Escreva a profissão pretendida na barra de pesquisa ou envie uma "Foto do Problema" para encontrar um especialista perto de si.`,
        `Actualmente tenemos ${activeProviders.length} profesional(es) activo(s) en ${activeDeptsCount} departamentos. Escribe el oficio que buscas en la barra de búsqueda o envía una "Foto Problema" para conectarte cerca de tu zona.`
      );
    } else if (
      norm.includes('comment vendre') ||
      (norm.includes('vendre') && (norm.includes('materi') || norm.includes('produit') || norm.includes('nayo'))) ||
      norm.includes('how to sell') ||
      (norm.includes('sell') && (norm.includes('product') || norm.includes('material') || norm.includes('nayo'))) ||
      norm.includes('koteka') ||
      norm.includes('ninauzaje') ||
      norm.includes('kuuza')
    ) {
      detectedIntent = 'FAQ_VENDRE';
      const minPlan = (db.siteSettings?.price1WeekCdf || 15000).toLocaleString(lang === 'en' ? 'en-US' : lang === 'pt' ? 'pt-PT' : lang === 'es' ? 'es-ES' : 'fr-FR');
      faqReply = trMsg(
        `Pour vendre vos matériaux ou services sur NAYO PRO, inscrivez-vous en choisissant le compte Vendeur / Fournisseur. Dès validation de votre abonnement (à partir de ${minPlan} CDF), vos produits et prix réels apparaissent dans le Marché (${db.materials.length} articles en ligne).`,
        `Mpo na koteka biloko to misala na yo na NAYO PRO, komikomisa lokola Vendeur / Fournisseur. Sima ya kofuta abonnement (kobanda ${minPlan} CDF), biloko na yo ekolakisa na Zando (${db.materials.length} biloko na ligne).`,
        `To sell your materials or services on NAYO PRO, sign up and select a Seller / Supplier account. Once your subscription is active (starting at ${minPlan} CDF), your products and prices appear in the Market (${db.materials.length} items online).`,
        `Ili kuuza vifaa au huduma zako kwenye NAYO PRO, jisajili kwa kuchagua akaunti ya Muuzaji / Msambazaji. Usajili wako ukikubaliwa (kuanzia ${minPlan} CDF), bidhaa na bei zako zitaonekana Sokoni (bidhaa ${db.materials.length} mtandaoni).`,
        `Para vender os seus materiais ou serviços na NAYO PRO, registe-se como Vendedor / Fornecedor. Após a ativação (a partir de ${minPlan} CDF), os seus produtos aparecem no Mercado (${db.materials.length} artigos online).`,
        `Para vender tus materiales o servicios en NAYO PRO, regístrate como Vendedor / Proveedor. Tras validar tu suscripción (desde ${minPlan} CDF), tus productos aparecerán en el Mercado (${db.materials.length} artículos en línea).`
      );
    } else if (
      (norm.includes('louer') || norm.includes('rent') || norm.includes('kofutela') || norm.includes('kukodi') || norm.includes('alugar') || norm.includes('alquilar')) &&
      (norm.includes('engin') || norm.includes('grue') || norm.includes('camion') || norm.includes('beton') || norm.includes('tracteur') || norm.includes('machin') || norm.includes('equipment') || norm.includes('mtambo'))
    ) {
      detectedIntent = 'FAQ_ENGIN';
      const fleetSummary =
        activeMachines.length > 0
          ? activeMachines
              .map((m) => `${m.name} (${m.pricePerDayCdf.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} CDF/${trMsg('jour', 'mokolo', 'day', 'siku', 'dia', 'día')} · ${m.commune})`)
              .join(' · ')
          : trMsg(
              'Tous nos engins sont actuellement en mission ou en maintenance.',
              'Ba engins nyonso ezali sikoyo na mosala to na bobongisi.',
              'All our machinery is currently out on assignment or under maintenance.',
              'Mitambo yetu yote kwa sasa iko kazini au kwenye matengenezo.',
              'Todas as nossas máquinas estão atualmente em serviço ou manutenção.',
              'Toda nuestra maquinaria está actualmente en servicio o mantenimiento.'
            );
      faqReply = trMsg(
        `Flotte Location Engins NAYO PRO (${activeMachines.length} engin(s) DISPO) : ${fleetSummary}. Rendez-vous dans l'onglet Marché pour réserver vos dates.`,
        `Ba Engins ya kofutela na NAYO PRO (${activeMachines.length} DISPO) : ${fleetSummary}. Kende na Zando mpo na kobomba mikolo na yo.`,
        `NAYO PRO Machinery Rental Fleet (${activeMachines.length} AVAILABLE): ${fleetSummary}. Visit the Market tab to book your dates.`,
        `Mitambo ya Kukodi ya NAYO PRO (${activeMachines.length} INAPATIKANA): ${fleetSummary}. Tembelea sehemu ya Soko ili kuweka nafasi.`,
        `Frota de Aluguer de Máquinas NAYO PRO (${activeMachines.length} DISPONÍVEL): ${fleetSummary}. Visite o separador Mercado para reservar.`,
        `Flota de Alquiler de Maquinaria NAYO PRO (${activeMachines.length} DISPONIBLE): ${fleetSummary}. Visita la pestaña Mercado para reservar tus fechas.`
      );
    } else if (
      norm.includes('devenir partenaire') ||
      (norm.includes('partenaire') && norm.includes('comment')) ||
      norm.includes('become a partner') ||
      (norm.includes('partner') && norm.includes('how')) ||
      norm.includes('kokoma partenaire') ||
      norm.includes('mshirika')
    ) {
      detectedIntent = 'FAQ_PARTENAIRE';
      const ptnNames = activePartners.map((p) => p.name).join(', ');
      faqReply = trMsg(
        `NAYO PRO collabore avec des partenaires officiels${ptnNames ? ` (${ptnNames})` : ''}. Pour afficher votre entreprise dans la bande Partenaires de Confiance, contactez notre équipe Service Client sur WhatsApp (${founderWhatsapp}).`,
        `NAYO PRO esalaka na baninga ya solo${ptnNames ? ` (${ptnNames})` : ''}. Mpo na kolakisa entreprise na yo na bannière ya Baninga, solola na biso na WhatsApp (${founderWhatsapp}).`,
        `NAYO PRO works with official partners${ptnNames ? ` (${ptnNames})` : ''}. To feature your company in our Trusted Partners banner, please contact our Customer Service team on WhatsApp (${founderWhatsapp}).`,
        `NAYO PRO inashirikiana na washirika rasmi${ptnNames ? ` (${ptnNames})` : ''}. Ili kuonyesha kampuni yako kwenye bango la Washirika Wanaoaminika, wasiliana na Huduma kwa Wateja kwenye WhatsApp (${founderWhatsapp}).`,
        `A NAYO PRO colabora com parceiros oficiais${ptnNames ? ` (${ptnNames})` : ''}. Para destacar a sua empresa, contacte a nossa equipa no WhatsApp (${founderWhatsapp}).`,
        `NAYO PRO colabora con socios oficiales${ptnNames ? ` (${ptnNames})` : ''}. Para destacar tu empresa, contacta con nuestro equipo en WhatsApp (${founderWhatsapp}).`
      );
    }

    if (faqReply) {
      db.assistantMetrics.totalConversations += 1;
      db.assistantMetrics.helpedCount += 1;
      db.assistantMetrics.lastUsedAt = new Date().toISOString();
      saveDatabase();
      res.json({
        reply: faqReply,
        detectedKeyword: detectedIntent,
        detectedCommune: userCommune,
        detectedProvince: userProvince,
        providers: detectedIntent === 'FAQ_EXPERT' ? activeProviders.slice(0, 3).map((p) => ({ provider: sanitizePublicProvider(p), distanceKm: 2, etaMinutes: 10 })) : [],
        machinery: detectedIntent === 'FAQ_ENGIN' ? activeMachines : [],
        jobs: [],
        createdDemand: null,
        founderWhatsapp,
        canContactFounder: true,
      });
      return;
    }

    // Détection Lingala + Français + Anglais + Swahili
    const multilingualSynonyms: Array<[string[], string]> = [
      [['mai', 'robinet', 'tuyau', 'fuite', 'plomb', 'water', 'pipe', 'leak', 'bomba', 'maji'], 'plombier'],
      [['courant', 'moto ya courant', 'lumiere', 'snel', 'cable', 'electr', 'power', 'wiring', 'umeme'], 'electricien'],
      [['solaire', 'panneau', 'batterie', 'onduleur', 'solar', 'panel', 'inverter', 'jua'], 'solaire'],
      [['zelu', 'sable', 'simiti', 'ciment', 'briques', 'caillasse', 'fer', 'toles', 'materiaux', 'sand', 'cement', 'rebar', 'steel', 'paint', 'saruji', 'mchanga'], 'materiaux'],
      [['ndako', 'macon', 'carrelage', 'peinture', 'mur', 'construct', 'mason', 'builder', 'bricklayer', 'tiling', 'mwashi', 'ujenzi'], 'macon'],
      [['froid', 'frigo', 'clim', 'split', 'climatiseur', 'fridge', 'aircon', 'ac repair', 'hvac', 'jokofu'], 'frigoriste'],
      [['mutuka', 'voiture', 'garage', 'mecanic', 'moto', 'car', 'mechanic', 'auto', 'gari'], 'mecanicien'],
      [['grue', 'betonniere', 'benne', 'tracteur', 'groupe electrogene', 'engin', 'crane', 'tractor', 'generator', 'machinery', 'kreni', 'mtambo'], 'engin'],
      [['mosala', 'emploi', 'stage', 'travail', 'cv', 'job', 'internship', 'work', 'career', 'kazi', 'ajira'], 'emploi'],
    ];

    let detectedKeyword = '';
    for (const [triggers, mapped] of multilingualSynonyms) {
      if (triggers.some((t) => norm.includes(t))) {
        detectedKeyword = mapped;
        break;
      }
    }

    // Détection commune/ville mentionnée dans le message
    let detectedCommune = userCommune;
    const allKnownCities = [
      'Gombe', 'Limete', 'Bandal', 'Lemba', 'Ngaliema', 'Kintambo', 'Matete', 'Masina', 'Ndjili', 'Lingwala', 'Barumbu', 'Kasa-Vubu', 'Ngiri-Ngiri', 'Mont Ngafula',
      'Lubumbashi', 'Goma', 'Bukavu', 'Matadi', 'Kisangani', 'Kolwezi', 'Kananga', 'Mbuji-Mayi',
    ];
    for (const c of allKnownCities) {
      if (norm.includes(normalizeSearchStr(c))) {
        detectedCommune = c;
        break;
      }
    }

    let detectedProvince = userProvince;
    for (const prov of DRC_PROVINCES) {
      if (norm.includes(normalizeSearchStr(prov))) {
        detectedProvince = prov;
        break;
      }
    }

    const origin = getCommuneCoords(detectedCommune || undefined, detectedProvince);
    const isJobQuery = detectedKeyword === 'emploi';
    const isMaterialQuery = detectedKeyword === 'materiaux';
    const isMachineryQuery = detectedKeyword === 'engin';

    const queryTokens = norm.split(/\s+/).filter((t) => t.length >= 3);
    const matchedProviders = activeProviders
      .map((p) => {
        const hay = normalizeSearchStr(`${p.name} ${p.profession} ${p.dispoMetier || ''} ${p.description} ${(p.productsSummary || []).join(' ')}`);
        const kwScore = detectedKeyword
          ? (hay.includes(detectedKeyword) ? 5 : 0)
          : queryTokens.filter((t) => hay.includes(t)).length * 2;
        const typeBoost = isMaterialQuery && p.accountCategory === 'VENDEUR' ? 3 : 0;
        const commBoost = detectedCommune && (p.currentCommune || p.commune).toLowerCase() === detectedCommune.toLowerCase() ? 3 : 0;
        const dispoBoost = p.dispoNow ? 2 : 0;
        const dist = Math.round(haversineDistanceKm(origin, getProviderCoords(p)) * 10) / 10;
        return {
          provider: sanitizePublicProvider(p),
          score: kwScore + typeBoost + commBoost + dispoBoost,
          distanceKm: dist,
          etaMinutes: estimateDrivingMinutes(dist),
        };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm)
      .slice(0, 4);

    const matchingMaterials = isMaterialQuery || queryTokens.length > 0
      ? db.materials
          .filter((m) => {
            const mHay = normalizeSearchStr(`${m.name} ${m.category} ${m.supplier}`);
            return isMaterialQuery ? true : queryTokens.some((t) => mHay.includes(t));
          })
          .slice(0, 3)
          .map(sanitizePublicMaterial)
      : [];

    const matchingMachinery = isMachineryQuery
      ? activeMachines.slice(0, 4)
      : activeMachines.filter((m) => {
          const mHay = normalizeSearchStr(`${m.name} ${m.category}`);
          return queryTokens.some((t) => mHay.includes(t));
        });

    const matchingJobs = isJobQuery
      ? db.jobs.filter((j) => j.status === 'VALIDÉE').slice(0, 3)
      : [];

    db.assistantMetrics.totalConversations += 1;
    const foundSomething =
      matchedProviders.length > 0 || matchingJobs.length > 0 || matchingMaterials.length > 0 || matchingMachinery.length > 0;

    if (foundSomething) {
      db.assistantMetrics.helpedCount += 1;
    } else {
      const missingLabel = (detectedKeyword || message.slice(0, 60)).trim();
      if (missingLabel.length >= 3) {
        if (!Array.isArray(db.assistantMetrics.missingServiceRequests)) {
          db.assistantMetrics.missingServiceRequests = [];
        }
        const existingMissing = db.assistantMetrics.missingServiceRequests.find(
          (m) => m.label.toLowerCase() === missingLabel.toLowerCase()
        );
        const nowIso = new Date().toISOString();
        if (existingMissing) {
          existingMissing.count += 1;
          existingMissing.lastCommune = detectedCommune || 'Gombe';
          existingMissing.lastRequestedAt = nowIso;
        } else {
          db.assistantMetrics.missingServiceRequests.unshift({
            id: `ms-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            label: missingLabel,
            count: 1,
            lastCommune: detectedCommune || 'Gombe',
            lastRequestedAt: nowIso,
            addedToCatalog: false,
          });
        }
      }
    }
    db.assistantMetrics.lastUsedAt = new Date().toISOString();

    const savePending = Boolean(req.body?.savePendingDemand);
    let createdDemand: WaitingDemand | null = null;
    if (savePending) {
      const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
      createdDemand = {
        id: `dem-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userId: user?.id,
        userName: sanitizeText(req.body?.userName, 80) || user?.name || 'Visiteur Assistant',
        userMatricule: user?.matricule,
        userPhone: sanitizeText(req.body?.userPhone, 40) || user?.phone || '',
        query: message,
        service: detectedKeyword || message.slice(0, 60),
        province: detectedProvince,
        commune: detectedCommune || 'Gombe',
        urgent: norm.includes('urgent') || norm.includes('noki') || norm.includes('aujourd') || norm.includes('haraka'),
        status: 'En attente',
        createdAt: new Date().toISOString(),
      };
      db.waitingDemands.unshift(createdDemand);
      db.assistantMetrics.pendingDemandsCreated += 1;
    }
    saveDatabase();

    const numLocale = lang === 'en' ? 'en-US' : lang === 'pt' ? 'pt-PT' : lang === 'es' ? 'es-ES' : 'fr-FR';
    let reply = '';
    if (isJobQuery && matchingJobs.length > 0) {
      const jobsSummary = matchingJobs.map((j) => `${j.title} (${j.commune})`).join(', ');
      reply = trMsg(
        `Avec plaisir ! Voici ${matchingJobs.length} offre(s) Emploi & Stage validée(s) sur NAYO PRO : ${jobsSummary}.`,
        `Na esengo ! Tala ba offres ${matchingJobs.length} ya Mosala & Stage oyo endimami na NAYO PRO : ${jobsSummary}.`,
        `Certainly! Here are ${matchingJobs.length} verified Job & Internship offer(s) on NAYO PRO: ${jobsSummary}.`,
        `Hakika! Hizi hapa nafasi ${matchingJobs.length} za Kazi na Mafunzo zilizothibitishwa kwenye NAYO PRO: ${jobsSummary}.`,
        `Com certeza! Aqui estão ${matchingJobs.length} oferta(s) de Emprego e Estágio verificadas na NAYO PRO: ${jobsSummary}.`,
        `¡Por supuesto! Aquí tienes ${matchingJobs.length} oferta(s) de Empleo y Prácticas validadas en NAYO PRO: ${jobsSummary}.`
      );
    } else if (matchingMachinery.length > 0) {
      const machSummary = matchingMachinery
        .map((m) => `${m.name} (${m.pricePerDayCdf.toLocaleString(numLocale)} CDF/${trMsg('j', 'mk', 'day', 'siku', 'dia', 'día')})`)
        .join(', ');
      reply = trMsg(
        `Voici ${matchingMachinery.length} engin(s) disponible(s) actuellement sur NAYO PRO : ${machSummary}.`,
        `Tala ba engins ${matchingMachinery.length} oyo ezali sikoyo na NAYO PRO : ${machSummary}.`,
        `Here are ${matchingMachinery.length} machine(s) currently available on NAYO PRO: ${machSummary}.`,
        `Hii hapa mitambo ${matchingMachinery.length} inayopatikana sasa kwenye NAYO PRO: ${machSummary}.`,
        `Aqui estão ${matchingMachinery.length} máquina(s) disponíveis atualmente na NAYO PRO: ${machSummary}.`,
        `Aquí tienes ${matchingMachinery.length} máquina(s) disponibles actualmente en NAYO PRO: ${machSummary}.`
      );
    } else if (matchedProviders.length > 0) {
      const top = matchedProviders[0];
      reply = trMsg(
        `J'ai trouvé ${matchedProviders.length} expert(s) actif(s)${detectedCommune ? ` vers ${detectedCommune}` : ''} : par ex. ${top.provider.name} (${top.provider.profession}, à ~${top.distanceKm} km${top.provider.dispoNow ? ' — DISPO MAINTENANT' : ''}).`,
        `Nazwi ba experts ${matchedProviders.length} oyo bazali kosala${detectedCommune ? ` na ${detectedCommune}` : ''} : ndakisa ${top.provider.name} (${top.provider.profession}, na ~${top.distanceKm} km${top.provider.dispoNow ? ' — AZALI SIKOYO' : ''}).`,
        `I found ${matchedProviders.length} active expert(s)${detectedCommune ? ` near ${detectedCommune}` : ''}: e.g., ${top.provider.name} (${top.provider.profession}, ~${top.distanceKm} km away${top.provider.dispoNow ? ' — AVAILABLE NOW' : ''}).`,
        `Nimepata wataalamu ${matchedProviders.length} wanaopatikana${detectedCommune ? ` karibu na ${detectedCommune}` : ''}: mfano ${top.provider.name} (${top.provider.profession}, umbali ~${top.distanceKm} km${top.provider.dispoNow ? ' — ANAPATIKANA SASA' : ''}).`,
        `Encontrei ${matchedProviders.length} especialista(s) ativo(s)${detectedCommune ? ` perto de ${detectedCommune}` : ''}: ex., ${top.provider.name} (${top.provider.profession}, a ~${top.distanceKm} km${top.provider.dispoNow ? ' — DISPONÍVEL AGORA' : ''}).`,
        `Encontré ${matchedProviders.length} especialista(s) activo(s)${detectedCommune ? ` cerca de ${detectedCommune}` : ''}: por ej., ${top.provider.name} (${top.provider.profession}, a ~${top.distanceKm} km${top.provider.dispoNow ? ' — DISPONIBLE AHORA' : ''}).`
      );
    } else if (matchingMaterials.length > 0) {
      const matsSummary = matchingMaterials
        .map((m) => `${m.name} (${m.priceCdf.toLocaleString(numLocale)} CDF / ${m.unit})`)
        .join(', ');
      reply = trMsg(
        `Voici ${matchingMaterials.length} matériau(x) disponible(s) dans le Marché NAYO PRO : ${matsSummary}.`,
        `Tala biloko ${matchingMaterials.length} oyo ezali na Zando NAYO PRO : ${matsSummary}.`,
        `Here are ${matchingMaterials.length} item(s) available in the NAYO PRO Market: ${matsSummary}.`,
        `Hivi hapa vifaa ${matchingMaterials.length} vinavyopatikana kwenye Soko la NAYO PRO: ${matsSummary}.`,
        `Aqui estão ${matchingMaterials.length} material(is) disponíveis no Mercado NAYO PRO: ${matsSummary}.`,
        `Aquí tienes ${matchingMaterials.length} material(es) disponibles en el Mercado NAYO PRO: ${matsSummary}.`
      );
    } else {
      reply = trMsg(
        `Merci pour votre message. Je n'ai pas trouvé de résultat exact dans le catalogue pour « ${message} ». Vous pouvez laisser votre demande ou contacter notre Service Client sur WhatsApp pour une aide immédiate 24h/24.`,
        `Matondi mpo na sango na yo. Namoni eloko ya sikisiki te mpo na « ${message} ». Okoki kotika senga na yo to kosolola na Service Client na biso na WhatsApp 24h/24.`,
        `Thank you for reaching out. I could not find an exact match in our catalog for "${message}". You can leave your request below or contact our 24/7 Customer Service on WhatsApp for immediate assistance.`,
        `Asante kwa ujumbe wako. Sikupata matokeo halisi kwa "${message}". Unaweza kuacha ombi lako hapa chini au kuwasiliana na Huduma kwa Wateja kwenye WhatsApp kwa msaada wa haraka 24/7.`,
        `Obrigado pela sua mensagem. Não encontrei um resultado exato no catálogo para "${message}". Pode deixar o seu pedido abaixo ou contactar o nosso Apoio ao Cliente no WhatsApp 24h/24.`,
        `Gracias por tu mensaje. No encontré un resultado exacto en el catálogo para "${message}". Puedes dejar tu solicitud abajo o contactar con Atención al Cliente en WhatsApp 24h/24.`
      );
    }

    res.json({
      reply,
      detectedKeyword,
      detectedCommune,
      detectedProvince,
      providers: matchedProviders,
      materials: matchingMaterials,
      machinery: matchingMachinery,
      jobs: matchingJobs,
      createdDemand,
      founderWhatsapp,
      canContactFounder: true,
      unknownFallback: !foundSomething,
    });
  });

  // ========================
  // BOUTON ROUGE SOS URGENCE SÉCURITÉ
  // ========================
  app.post('/api/sos', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }

    const reason = sanitizeText(req.body?.reason, 300) || 'Alerte SOS Sécurité déclenchée en urgence';
    const rawLat = Number(req.body?.gpsLat ?? user.gpsLat);
    const rawLng = Number(req.body?.gpsLng ?? user.gpsLng);
    const hasCoords = Number.isFinite(rawLat) && Number.isFinite(rawLng);
    const fallback = getCommuneCoords(user.currentCommune || user.commune, user.currentProvince || user.province);
    const gpsLat = hasCoords ? Number(rawLat.toFixed(6)) : fallback.lat;
    const gpsLng = hasCoords ? Number(rawLng.toFixed(6)) : fallback.lng;
    const mapsLink = `https://www.google.com/maps?q=${gpsLat},${gpsLng}`;

    const counterpartName = sanitizeText(req.body?.counterpartName, 100) || undefined;
    const counterpartMatricule = sanitizeText(req.body?.counterpartMatricule, 40) || undefined;
    const counterpartPhone = sanitizeText(req.body?.counterpartPhone, 40) || undefined;
    const service = sanitizeText(req.body?.service, 120) || undefined;
    const quoteOrInvoiceRef = sanitizeText(req.body?.quoteOrInvoiceRef, 40) || undefined;
    const conversationId = sanitizeText(req.body?.conversationId, 60) || undefined;

    let recentMessages: string[] = [];
    if (conversationId) {
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (conv) {
        recentMessages = conv.messages.slice(-5).map((m) => `${m.senderName} (${m.senderMatricule}): ${m.text}`);
      }
    }

    const bodyAvenue = sanitizeText(req.body?.avenue, 100);
    const bodyParcel = sanitizeText(req.body?.parcelNumber, 40);
    if (bodyAvenue && !user.avenue) user.avenue = bodyAvenue;
    if (bodyParcel && !user.parcelNumber) user.parcelNumber = bodyParcel;

    const sosNumber = generateNextMatricule('SOS');
    const alert: SosAlert = {
      id: `sos-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      sosNumber,
      userId: user.id,
      userName: user.name,
      userMatricule: user.matricule || 'NAYO-CL-0000',
      userPhone: user.phone,
      province: user.currentProvince || user.province || 'Kinshasa',
      commune: user.currentCommune || user.commune,
      quartier: user.quartier,
      avenue: bodyAvenue || user.avenue,
      parcelNumber: bodyParcel || user.parcelNumber,
      gpsLat,
      gpsLng,
      mapsLink,
      reason,
      counterpartName,
      counterpartMatricule,
      counterpartPhone,
      service,
      quoteOrInvoiceRef,
      recentMessages,
      status: 'OUVERT',
      createdAt: new Date().toISOString(),
    };
    db.sosAlerts.unshift(alert);

    recordTraceability({
      category: 'SOS',
      actorUserId: user.id,
      actorName: user.name,
      actorMatricule: user.matricule,
      actorPhone: user.phone,
      targetName: counterpartName,
      targetMatricule: counterpartMatricule,
      province: alert.province,
      commune: alert.commune,
      quartier: alert.quartier,
      avenue: alert.avenue,
      parcelNumber: alert.parcelNumber,
      gpsLat,
      gpsLng,
      summary: `ALERTE SOS ${sosNumber} — ${reason}${counterpartName ? ` (avec ${counterpartName} ${counterpartMatricule || ''})` : ''}.`,
      refCode: sosNumber,
    });

    db.reports.unshift({
      id: `rep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      targetType: 'user',
      targetId: user.id,
      providerId: '',
      providerName: counterpartName || user.name,
      reporterName: user.name,
      reporterUserId: user.id,
      reporterMatricule: user.matricule,
      reporterPhone: user.phone,
      reportedUserName: counterpartName,
      reportedUserMatricule: counterpartMatricule,
      severity: 'urgent',
      reason: `SOS ${sosNumber} : ${reason}`,
      status: 'Ouvert',
      createdAt: alert.createdAt,
    });

    saveDatabase();
    res.status(201).json({
      alert,
      whatsappShareText: `URGENCE SOS NAYOpro (${sosNumber}) — Je suis ${user.name} (${user.matricule || ''}) à ${alert.commune}${alert.quartier ? `, Q/${alert.quartier}` : ''}${alert.avenue ? `, Av. ${alert.avenue}` : ''}${alert.parcelNumber ? ` N°${alert.parcelNumber}` : ''}. Position exacte : ${mapsLink}${counterpartName ? `. En intervention avec ${counterpartName} (${counterpartMatricule || ''} · ${counterpartPhone || ''})` : ''}.`,
    });
  });

  // Portfolio Skills to Jobs (Jeunes & Candidats — strictement rattaché au compte connecté)
  app.get('/api/portfolio', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const entries = db.portfolio.filter((p) => p.userId === userId);
    res.json({ entries });
  });

  app.post('/api/portfolio', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const allowedKinds = ['Compétence', 'Réalisation', 'Formation', 'Mission'] as const;
    const kind = req.body?.kind;
    if (!allowedKinds.includes(kind)) {
      res.status(400).json({ error: 'Type de portfolio invalide.' });
      return;
    }
    const title = sanitizeText(req.body?.title, 140);
    const detail = sanitizeText(req.body?.detail, 400);
    const yearOrDuration = sanitizeText(req.body?.yearOrDuration, 50) || '2026';
    if (!title || !detail) {
      res.status(400).json({ error: 'Titre et description requis.' });
      return;
    }
    const entry = {
      id: `port-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      userId: req.authUser!.id,
      kind,
      title,
      detail,
      yearOrDuration,
      createdAt: new Date().toISOString(),
    };
    db.portfolio.unshift(entry);
    saveDatabase();
    res.status(201).json({ entry });
  });

  app.delete('/api/portfolio/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const idx = db.portfolio.findIndex((p) => p.id === req.params.id && p.userId === userId);
    if (idx === -1) {
      res.status(404).json({ error: 'Élément introuvable.' });
      return;
    }
    db.portfolio.splice(idx, 1);
    saveDatabase();
    res.json({ ok: true });
  });

  // ========================
  // ADMIN CONTROL CENTER (STRICT FOUNDER ADMIN ROLE)
  // ========================
  app.get('/api/admin/overview', requireAuth, requireRole('ADMIN'), (_req, res) => {
    try {
      const db = getDb();
      const stats = computePlatformStats();
      const securityAlerts = computeSecurityAlerts();
      const safeConversations = Array.isArray(db.conversations)
        ? [...db.conversations].sort((a, b) => (Date.parse(b?.lastMessageAt || '') || 0) - (Date.parse(a?.lastMessageAt || '') || 0))
        : [];
      res.json({
        stats,
        dailySeries: computeAdminDailySeries(7),
        securityAlerts,
        providers: Array.isArray(db.providers) ? db.providers : [],
        materials: Array.isArray(db.materials) ? db.materials : [],
        materialOrders: db.materialOrders || [],
        machineryFleet: db.machineryFleet || [],
        machineryRentals: db.machineryRentals || [],
        marketingPosters: db.marketingPosters || [],
        partnerExpiryAlerts: getPartnerExpiryAlerts(db),
        machineryExpiryAlerts: getMachineryExpiryAlerts(db),
        payments: Array.isArray(db.payments) ? db.payments : [],
        quotes: Array.isArray(db.quotes) ? db.quotes : [],
        jobs: Array.isArray(db.jobs) ? db.jobs : [],
        applications: Array.isArray(db.applications) ? db.applications : [],
        departments: Array.isArray(db.departments) ? db.departments : [],
        reports: Array.isArray(db.reports) ? db.reports : [],
        reviews: Array.isArray(db.reviews) ? db.reviews : [],
        users: (Array.isArray(db.users) ? db.users : []).map(sanitizeUserForAdmin),
        logs: Array.isArray(db.adminLogs) ? db.adminLogs : [],
        billboardAds: resolveBillboardAds(db, false),
        deletedBillboardAdIds: Array.isArray(db.deletedBillboardAdIds) ? db.deletedBillboardAdIds : [],
        partners: db.partners || [],
        problemRequests: db.problemRequests || [],
        contactMessages: db.contactMessages || [],
        adminNotifications: db.adminNotifications || [],
        notificationChannels: getAdminNotificationChannelsConfig(db),
        registrationDrafts: db.registrationDrafts || [],
        blockedPhones: db.blockedPhones || [],
        blockedAttempts: db.blockedAttempts || [],
        paymentNumbers: resolvePaymentNumbers(db.subscriptionConfig),
        adminPhone: getEffectiveFounderPhone(db),
        conversations: safeConversations,
        invoices: db.invoices || [],
        espacePosts: db.espacePosts || [],
        waitingDemands: db.waitingDemands || [],
        urgentBroadcasts: db.urgentBroadcasts || [],
        traceabilityJournal: db.traceabilityJournal || [],
        callLogs: db.callLogs || [],
        sosAlerts: db.sosAlerts || [],
        cvLogs: db.cvLogs || [],
        assistantMetrics: db.assistantMetrics,
        subscriptionConfig: resolveSubscriptionConfig(db.subscriptionConfig),
        siteSettings: db.siteSettings,
        exchangeRates: db.exchangeRates,
        visitorStats: db.visitorStats || { total: 0, dailyLog: {} },
        broadcasts: db.broadcasts || [],
      });
    } catch (err) {
      console.error('/api/admin/overview error:', err);
      res.status(500).json({ error: 'Erreur lors du chargement des données Administrateur.' });
    }
  });

  app.post('/api/admin/enter-client-mode', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    if (req.authUser?.isClientPreview) {
      res.status(403).json({ error: 'Déjà en mode Aperçu Client.' });
      return;
    }
    const db = getDb();
    const adminUser = db.users.find((u) => u.id === req.authUser!.id && u.role === 'ADMIN' && !u.suspended);
    if (!adminUser) {
      res.status(403).json({ error: 'Accès réservé uniquement au Fondateur NAYOpro.' });
      return;
    }
    const now = Date.now();
    pruneExpiredPreviewSandboxes(now);
    const jti = `prev-${crypto.randomBytes(12).toString('hex')}`;
    const adminSessionVersion = getUserSessionVersion(adminUser);
    const previewState = createIsolatedPreviewState();
    const clientUser = previewState.users.find((u) => u.id === CLIENT_PREVIEW_USER_ID);
    if (!clientUser) {
      res.status(500).json({ error: 'Impossible d’initialiser la session Aperçu Client.' });
      return;
    }
    clientPreviewSandboxes.set(jti, {
      jti,
      adminUserId: adminUser.id,
      adminSessionVersion,
      state: previewState,
      createdAt: now,
      expiresAt: now + CLIENT_PREVIEW_TTL_MS,
    });
    const clientToken = signSessionToken(CLIENT_PREVIEW_USER_ID, 'CLIENT', adminSessionVersion, {
      isClientPreview: true,
      ttlMs: CLIENT_PREVIEW_TTL_MS,
      jti,
    });
    res.json({
      ok: true,
      clientToken,
      clientUser: sanitizeUser(clientUser),
      expiresInSec: Math.floor(CLIENT_PREVIEW_TTL_MS / 1000),
    });
  });

  app.post('/api/admin/broadcasts', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const message = sanitizeText(req.body?.message, 1500);
    if (!message) {
      res.status(400).json({ error: 'Écrivez un message de diffusion.' });
      return;
    }
    if (!Array.isArray(db.broadcasts)) db.broadcasts = [];
    const broadcast = {
      id: `bc_${Date.now()}`,
      message,
      sender: sanitizeText(req.body?.sender, 120) || 'Adem NAYOpro (Fondateur)',
      createdAt: new Date().toISOString(),
    };
    db.broadcasts.unshift(broadcast);
    db.broadcasts = db.broadcasts.slice(0, 100);
    addAdminLog('Message Diffusion Globale', message.slice(0, 80));
    saveDatabase();
    res.status(201).json({ broadcast, broadcasts: db.broadcasts, logs: db.adminLogs });
  });

  app.post('/api/admin/sync-firestore-members', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const remoteUsers = Array.isArray(req.body?.users) ? req.body.users : [];
    const remoteProviders = Array.isArray(req.body?.providers) ? req.body.providers : [];
    let addedUsers = 0;
    let addedProviders = 0;

    for (const ru of remoteUsers) {
      if (!ru || typeof ru !== 'object') continue;
      const r = ru as Record<string, unknown>;
      const id = sanitizeText(r.id, 128);
      const name = sanitizeText(r.name, 160);
      const phone = sanitizeText(r.phone, 40);
      const email = sanitizeText(r.email, 160);
      if (!id || !name || id === 'usr-client-demo' || email.toLowerCase() === 'client@test.com' || /client\s*d[eé]mo/i.test(name)) {
        continue;
      }
      const normPhone = normalizeKinshasaPhone(phone);
      const normEmail = email.trim().toLowerCase();
      const rawRemoteCode = sanitizeText(r.adminVisibleCode, 16).replace(/\s+/g, '');
      const validRemoteCode = /^\d{4}$/.test(rawRemoteCode) ? rawRemoteCode : '';
      const cleanMatricule = sanitizeText(r.matricule, 60).replace(/\s+/g, '').toUpperCase() || undefined;
      const existingUser = db.users.find(
        (u) =>
          u.id === id ||
          (cleanMatricule && u.matricule && normalizeCodeLoginId(u.matricule) === normalizeCodeLoginId(cleanMatricule)) ||
          (normPhone.length >= 8 && normalizeKinshasaPhone(u.phone) === normPhone) ||
          (normEmail.length >= 4 && (u.email || '').trim().toLowerCase() === normEmail)
      );
      if (!existingUser) {
        const rawRole = sanitizeText(r.role, 20);
        const role: UserRole = rawRole === 'ENTREPRISE' || rawRole === 'PRESTATAIRE' ? rawRole : 'CLIENT';
        db.users.unshift({
          id,
          role,
          name,
          email: email || '',
          phone,
          whatsappVerified: Boolean(r.whatsappVerified ?? true),
          hasSecretCode: Boolean(validRemoteCode),
          matricule: cleanMatricule,
          province: sanitizeText(r.province, 80) || 'Kinshasa',
          commune: sanitizeText(r.commune, 80) || 'Gombe',
          quartier: sanitizeText(r.quartier, 100) || undefined,
          avenue: sanitizeText(r.avenue, 120) || undefined,
          parcelNumber: sanitizeText(r.parcelNumber, 40) || undefined,
          cvSummary: sanitizeText(r.cvSummary, 300) || undefined,
          suspended: Boolean(r.suspended),
          createdAt: sanitizeText(r.createdAt, 64) || new Date().toISOString(),
          passwordHash: hashPassword(validRemoteCode || crypto.randomBytes(24).toString('hex')),
          ...(validRemoteCode
            ? {
                secretCodeHash: hashPassword(validRemoteCode),
                secretCodeEnc: encryptSecretCode(validRemoteCode),
              }
            : {}),
        });
        addedUsers += 1;
      } else if (existingUser.role !== 'ADMIN') {
        if (cleanMatricule && !existingUser.matricule) {
          existingUser.matricule = cleanMatricule;
          addedUsers += 1;
        }
        if (validRemoteCode && (!existingUser.secretCodeEnc || !existingUser.secretCodeHash)) {
          existingUser.secretCodeHash = hashPassword(validRemoteCode);
          existingUser.secretCodeEnc = encryptSecretCode(validRemoteCode);
          existingUser.hasSecretCode = true;
          addedUsers += 1;
        }
      }
    }

    for (const rp of remoteProviders) {
      if (!rp || typeof rp !== 'object') continue;
      const p = rp as Record<string, unknown>;
      const id = sanitizeText(p.id, 128);
      const name = sanitizeText(p.name, 160);
      if (!id || !name) continue;
      const exists = db.providers.some((existing) => existing.id === id);
      if (!exists) {
        const accountCategoryRaw = sanitizeText(p.accountCategory, 20);
        const accountCategory: AccountCategory =
          accountCategoryRaw === 'VENDEUR' || accountCategoryRaw === 'FOURNISSEUR' || accountCategoryRaw === 'ENTREPRISE'
            ? accountCategoryRaw
            : 'EXPERT';
        db.providers.unshift({
          id,
          userId: sanitizeText(p.userId, 128) || id,
          accountType: accountCategory === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE',
          accountCategory,
          matricule: sanitizeText(p.matricule, 60) || undefined,
          name,
          profession: sanitizeText(p.profession, 160) || 'Expert Kinshasa',
          departmentId: sanitizeText(p.departmentId, 60) || 'dept-01',
          province: sanitizeText(p.province, 80) || 'Kinshasa',
          commune: sanitizeText(p.commune, 80) || 'Gombe',
          quartier: sanitizeText(p.quartier, 100) || undefined,
          zones: Array.isArray(p.zones) ? (p.zones as string[]) : [sanitizeText(p.commune, 80) || 'Gombe'],
          phone: sanitizeText(p.phone, 40) || '',
          email: sanitizeText(p.email, 160) || '',
          priceCdf: typeof p.priceCdf === 'number' ? p.priceCdf : null,
          priceLabel: sanitizeText(p.priceLabel, 100) || 'Prix sur devis',
          description: sanitizeText(p.description, 500) || '',
          verified: Boolean(p.verified),
          idVerified: Boolean(p.idVerified),
          whatsappVerified: Boolean(p.whatsappVerified),
          availability: p.availability === 'Occupé' ? 'Occupé' : 'Disponible',
          rating: typeof p.rating === 'number' ? p.rating : 0,
          reviewCount: typeof p.reviewCount === 'number' ? p.reviewCount : 0,
          viewsCount: typeof p.viewsCount === 'number' ? p.viewsCount : 0,
          requestsCount: typeof p.requestsCount === 'number' ? p.requestsCount : 0,
          declaredRevenueCdf: 0,
          avatarKey: sanitizeText(p.avatarKey, 60) || 'plombier',
          avatarDataUrl: typeof p.avatarDataUrl === 'string' ? p.avatarDataUrl : undefined,
          realizations: [],
          subscriptionStatus: (sanitizeText(p.subscriptionStatus, 20) as SubscriptionStatus) || 'EN ATTENTE',
          subscriptionStartAt: typeof p.subscriptionStartAt === 'string' ? p.subscriptionStartAt : null,
          subscriptionEndAt: typeof p.subscriptionEndAt === 'string' ? p.subscriptionEndAt : null,
          createdAt: sanitizeText(p.createdAt, 64) || new Date().toISOString(),
        });
        addedProviders += 1;
      }
    }

    if (addedUsers > 0 || addedProviders > 0) {
      saveDatabase();
    }
    res.json({
      ok: true,
      addedUsers,
      addedProviders,
      users: db.users.map(sanitizeUserForAdmin),
      providers: db.providers,
      stats: computePlatformStats(),
    });
  });

  function normalizeReportLang(raw: unknown): 'fr' | 'ln' | 'en' | 'sw' | 'pt' | 'es' {
    const val = String(raw || 'fr').trim().toLowerCase();
    return val === 'ln' || val === 'en' || val === 'sw' || val === 'pt' || val === 'es' ? val : 'fr';
  }

  function buildDailyNayoReport(promptQuery?: string, rawLang?: unknown) {
    const db = getDb();
    const lang = normalizeReportLang(rawLang);
    const trRep = (fr: string, ln: string, en: string, sw: string, pt: string, es: string): string => {
      if (lang === 'ln') return ln;
      if (lang === 'en') return en;
      if (lang === 'sw') return sw;
      if (lang === 'pt') return pt;
      if (lang === 'es') return es;
      return fr;
    };
    const todayIso = new Date().toISOString().slice(0, 10);
    const missingServices = db.assistantMetrics?.missingServiceRequests || [];
    const uxFeedback = db.assistantMetrics?.uxFeedbackNotes || [];
    const praisedExperts = db.providers
      .filter((p) => p.subscriptionStatus === 'ACTIF' && p.rating >= 4.5)
      .sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount)
      .slice(0, 8)
      .map((p) => ({
        providerId: p.id,
        name: p.name,
        matricule: p.matricule || 'NAYO-EX',
        rating: p.rating,
        reviewCount: p.reviewCount,
      }));
    const changesToday = [
      ...db.providers
        .filter((p) => p.createdAt.startsWith(todayIso))
        .slice(0, 6)
        .map((p) => ({
          label: `${trRep('Nouveau', 'Ya sika', 'New', 'Mpya', 'Novo', 'Nuevo')} ${p.accountCategory}`,
          detail: `${p.name} (${p.profession} · ${p.commune})`,
          at: p.createdAt,
        })),
      ...(db.adminLogs || [])
        .slice(0, 6)
        .map((l) => ({ label: l.action, detail: l.targetLabel, at: l.createdAt })),
    ].slice(0, 10);
    const quotesAccepted = db.quotes.filter((q) => q.status === 'Acceptée' || q.status === 'Terminée').length;
    const complaintsCount = db.reports.filter((r) => r.status === 'Ouvert').length;
    const pendingMissing = missingServices.filter((m) => !m.addedToCatalog);
    const qLower = (promptQuery || '').toLowerCase();
    const isMissingQuery =
      qLower.includes('manq') ||
      qLower.includes('missing') ||
      qLower.includes('ezang') ||
      qLower.includes('kosa') ||
      qLower.includes('falta');
    const answerPrompt = isMissingQuery
      ? pendingMissing.length > 0
        ? trRep(
            `Aujourd'hui, les clients ont demandé ${pendingMissing.length} service(s) manquant(s) : ${pendingMissing.map((m) => `${m.label} (${m.count}x à ${m.lastCommune || 'RDC'})`).join(', ')}. Voulez-vous ajouter ces services au catalogue ?`,
            `Lelo, ba clients basɛngi misala ${pendingMissing.length} oyo ezangi : ${pendingMissing.map((m) => `${m.label} (${m.count}x na ${m.lastCommune || 'RDC'})`).join(', ')}. Olingi kobakisa misala oyo na catalogue ?`,
            `Today, clients requested ${pendingMissing.length} missing service(s): ${pendingMissing.map((m) => `${m.label} (${m.count}x in ${m.lastCommune || 'DRC'})`).join(', ')}. Would you like to add these services to the catalog?`,
            `Leo, wateja wameomba huduma ${pendingMissing.length} ambazo hazipo: ${pendingMissing.map((m) => `${m.label} (${m.count}x katika ${m.lastCommune || 'DRC'})`).join(', ')}. Ungependa kuongeza huduma hizi kwenye orodha?`,
            `Hoje, os clientes pediram ${pendingMissing.length} serviço(s) em falta: ${pendingMissing.map((m) => `${m.label} (${m.count}x em ${m.lastCommune || 'RDC'})`).join(', ')}. Deseja adicionar estes serviços ao catálogo?`,
            `Hoy, los clientes solicitaron ${pendingMissing.length} servicio(s) faltante(s): ${pendingMissing.map((m) => `${m.label} (${m.count}x en ${m.lastCommune || 'RDC'})`).join(', ')}. ¿Deseas añadir estos servicios al catálogo?`
          )
        : trRep(
            "Aucun nouveau service manquant en attente aujourd'hui : les 20 départements couvrent toutes les recherches.",
            "Mosala mosusu ya sika oyo ezangi ezali te lelo : bitape 20 ekoki mpo na boluki nyonso.",
            'No new missing services pending today: all 20 departments cover every search.',
            'Hakuna huduma mpya zinazokosekana leo: idara 20 zinakidhi mahitaji yote.',
            'Nenhum novo serviço em falta hoje: os 20 departamentos cobrem todas as pesquisas.',
            'No hay nuevos servicios faltantes hoy: los 20 departamentos cubren todas las búsquedas.'
          )
      : trRep(
          `Rapport du jour : ${db.assistantMetrics?.helpedCount || 0} clients aidés, ${quotesAccepted} devis acceptés, ${pendingMissing.length} service(s) manquant(s) à valider, ${complaintsCount} plainte(s) ouverte(s), ${praisedExperts.length} expert(s) félicité(s).`,
          `Lapolo ya lelo : ba clients ${db.assistantMetrics?.helpedCount || 0} basungami, ba devis ${quotesAccepted} endimami, misala ${pendingMissing.length} ezangi, makambo ${complaintsCount} efungwami, ba experts ${praisedExperts.length} bapambolami.`,
          `Daily Report: ${db.assistantMetrics?.helpedCount || 0} clients helped, ${quotesAccepted} accepted quotes, ${pendingMissing.length} missing service(s) to review, ${complaintsCount} open complaint(s), ${praisedExperts.length} top-rated expert(s).`,
          `Ripoti ya leo: wateja ${db.assistantMetrics?.helpedCount || 0} wamesaidiwa, makadirio ${quotesAccepted} yamekubaliwa, huduma ${pendingMissing.length} zinakosekana, malalamiko ${complaintsCount} wazi, wataalamu ${praisedExperts.length} bora.`,
          `Relatório do dia: ${db.assistantMetrics?.helpedCount || 0} clientes ajudados, ${quotesAccepted} orçamentos aceites, ${pendingMissing.length} serviço(s) em falta, ${complaintsCount} reclamação(ões) em aberto, ${praisedExperts.length} especialista(s) elogiado(s).`,
          `Informe del día: ${db.assistantMetrics?.helpedCount || 0} clientes ayudados, ${quotesAccepted} presupuestos aceptados, ${pendingMissing.length} servicio(s) faltante(s), ${complaintsCount} queja(s) abierta(s), ${praisedExperts.length} experto(s) destacado(s).`
        );

    const dateLocale = lang === 'en' ? 'en-US' : lang === 'pt' ? 'pt-PT' : lang === 'es' ? 'es-ES' : lang === 'sw' ? 'sw-KE' : 'fr-FR';
    return {
      dateLabel: new Date().toLocaleDateString(dateLocale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      summaryCounts: {
        clientsHelped: db.assistantMetrics?.helpedCount || 0,
        quotesAccepted,
        missingServicesCount: pendingMissing.length,
        complaintsCount,
        praisedCount: praisedExperts.length,
        callsLoggedCount: (db.callLogs || []).length,
        voiceSearchCount: db.assistantMetrics?.voiceSearchCount || 0,
        photoSearchCount: db.assistantMetrics?.photoSearchCount || 0,
      },
      missingServices,
      uxFeedback,
      changesToday,
      praisedExperts,
      answerPrompt,
    };
  }

  app.get('/api/admin/nayo-report', requireAuth, requireRole('ADMIN'), (req, res) => {
    res.json({ report: buildDailyNayoReport(undefined, req.query?.lang) });
  });

  app.post('/api/admin/nayo-report/query', requireAuth, requireRole('ADMIN'), (req, res) => {
    const q = sanitizeText(req.body?.question, 240);
    res.json({ report: buildDailyNayoReport(q, req.body?.lang) });
  });

  app.post('/api/admin/nayo-report/add-missing-service', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const missingId = sanitizeText(req.body?.missingId, 60);
    const approve = Boolean(req.body?.approve);
    const departmentId = sanitizeText(req.body?.departmentId, 60) || 'dept-06';
    const list = db.assistantMetrics?.missingServiceRequests || [];
    const idx = list.findIndex((m) => m.id === missingId);
    if (idx === -1) {
      res.status(404).json({ error: 'Demande de service manquante introuvable.' });
      return;
    }
    const item = list[idx];
    if (approve) {
      const dept = db.departments.find((d) => d.id === departmentId) || db.departments[0];
      if (dept && !dept.services.some((s) => s.toLowerCase() === item.label.toLowerCase())) {
        dept.services.push(item.label);
      }
      item.addedToCatalog = true;
      addAdminLog('Ajout Service depuis Rapport NAYO', `${item.label} -> ${dept?.name || departmentId}`);
    } else {
      list.splice(idx, 1);
      addAdminLog('Refus Service Rapport NAYO', item.label);
    }
    saveDatabase();
    res.json({ report: buildDailyNayoReport(undefined, req.body?.lang), departments: db.departments, logs: db.adminLogs });
  });

  app.post('/api/admin/providers/:id/verify-tier', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const provider = db.providers.find((p) => p.id === req.params.id);
    if (!provider) {
      res.status(404).json({ error: 'Prestataire introuvable.' });
      return;
    }
    const owner = db.users.find((u) => u.id === provider.userId);
    if (typeof req.body?.idVerified === 'boolean') {
      provider.idVerified = req.body.idVerified;
    } else if (typeof req.body?.approve === 'boolean') {
      provider.idVerified = req.body.approve;
    }
    if (typeof req.body?.whatsappVerified === 'boolean') {
      provider.whatsappVerified = req.body.whatsappVerified;
      if (owner) owner.whatsappVerified = req.body.whatsappVerified;
    }
    const approve = typeof req.body?.approve === 'boolean' ? req.body.approve : Boolean(provider.idVerified);
    provider.verificationTier = approve ? 'VERIFIE' : 'NIVEAU_1';
    provider.verified = isExpertVerifiedStrict(provider, owner);
    addAdminLog(
      provider.verified ? 'Validation Badge Expert Vérifié (Photo + ID + WhatsApp)' : 'Mise à jour Vérification Expert',
      `${provider.name} (${provider.matricule || ''})`
    );
    saveDatabase();
    res.json({ provider, logs: db.adminLogs });
  });

  app.patch('/api/admin/exchange-rates', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const usdToCdf = Number(req.body?.usdToCdf);
    const eurToCdf = Number(req.body?.eurToCdf);
    if (!Number.isFinite(usdToCdf) || usdToCdf < 100 || usdToCdf > 1_000_000) {
      res.status(400).json({ error: 'Taux Dollar ($) invalide.' });
      return;
    }
    if (!Number.isFinite(eurToCdf) || eurToCdf < 100 || eurToCdf > 1_000_000) {
      res.status(400).json({ error: 'Taux Euro (€) invalide.' });
      return;
    }
    db.exchangeRates = {
      usdToCdf: Math.round(usdToCdf),
      eurToCdf: Math.round(eurToCdf),
      updatedAt: new Date().toISOString(),
    };
    addAdminLog(
      'Mise à jour Taux de Change',
      `1 $ = ${db.exchangeRates.usdToCdf} CDF · 1 € = ${db.exchangeRates.eurToCdf} CDF`
    );
    saveDatabase();
    res.json({
      exchangeRates: db.exchangeRates,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  function upsertMissingBillboardAdFromBody(db: ReturnType<typeof getDb>, id: string, rawBody: Record<string, any>): BillboardAd | null {
    const safeId = sanitizeText(id, 128);
    if (!safeId) return null;
    if (Array.isArray(db.deletedBillboardAdIds) && db.deletedBillboardAdIds.includes(safeId)) {
      return null;
    }
    const snap = (rawBody?.adSnapshot && typeof rawBody.adSnapshot === 'object' ? rawBody.adSnapshot : rawBody) || {};
    const nowIso = new Date().toISOString();
    const existing = db.billboardAds.find((a) => a.id === safeId);
    if (existing) return existing;
    const DEFAULT_NAYO_AD_IMAGE = '/icon-512.png';
    const rawMediaItems = parseAdMediaList(
      snap.mediaItems,
      typeof snap.photoDataUrl === 'string' ? snap.photoDataUrl : typeof snap.imageUrl === 'string' ? snap.imageUrl : undefined,
      typeof snap.videoDataUrl === 'string' ? snap.videoDataUrl : typeof snap.videoUrl === 'string' ? snap.videoUrl : undefined,
      typeof snap.videoDurationSec === 'number' ? snap.videoDurationSec : undefined,
      typeof snap.mediaUrl === 'string' ? snap.mediaUrl : undefined
    );
    const created: BillboardAd = {
      id: safeId,
      adType: snap.adType === 'externe' || snap.type === 'externe' ? 'externe' : 'compte',
      type: snap.type === 'externe' || snap.adType === 'externe' ? 'externe' : 'compte',
      nomSociete: sanitizeText(snap.nomSociete, 140) || undefined,
      providerId: sanitizeText(snap.providerId, 120) || 'admin-founder',
      providerName: sanitizeText(snap.providerName, 140) || sanitizeText(snap.nomSociete, 140) || 'NAYOPRO',
      accountCategory: snap.accountCategory || 'EXPERT',
      providerCommune: sanitizeText(snap.providerCommune, 60) || 'Gombe',
      providerRating: typeof snap.providerRating === 'number' ? snap.providerRating : 5,
      title: sanitizeText(snap.title, 140) || 'Campagne NAYOPRO',
      description: sanitizeText(snap.description, 600) || '',
      lien: normalizeServerClientLink(snap.lien),
      imageUrl: isSafeRemoteMediaUrl(snap.imageUrl) || isSafeAttachmentDataUrl(snap.imageUrl) || DEFAULT_NAYO_AD_IMAGE,
      imageUrls: Array.isArray(snap.imageUrls)
        ? snap.imageUrls
            .map((u: unknown) => isSafeRemoteMediaUrl(u) || isSafeAttachmentDataUrl(u))
            .filter((u: string | undefined): u is string => Boolean(u))
            .slice(0, 5)
        : undefined,
      videoUrl: isSafeRemoteMediaUrl(snap.videoUrl) || isSafeMediaDataUrl(snap.videoUrl) || undefined,
      mediaUrl: rawMediaItems[0]?.mediaUrl || rawMediaItems[0]?.dataUrl || DEFAULT_NAYO_AD_IMAGE,
      photoDataUrl: rawMediaItems.find((m) => m.type === 'PHOTO')?.mediaUrl || rawMediaItems.find((m) => m.type === 'PHOTO')?.dataUrl,
      videoDataUrl: rawMediaItems.find((m) => m.type === 'VIDEO')?.mediaUrl || rawMediaItems.find((m) => m.type === 'VIDEO')?.dataUrl,
      mediaItems: rawMediaItems.length > 0 ? rawMediaItems : [{ id: `m-${Date.now()}`, type: 'PHOTO', dataUrl: DEFAULT_NAYO_AD_IMAGE, mediaUrl: DEFAULT_NAYO_AD_IMAGE }],
      mediaType: rawMediaItems[0]?.type || (snap.mediaType === 'VIDEO' ? 'VIDEO' : 'PHOTO'),
      position: snap.position === 'MILIEU' || snap.position === 'BAS' ? snap.position : 'HAUT',
      priceLabel: sanitizeText(snap.priceLabel, 80) || undefined,
      isFounderAd: Boolean(snap.isFounderAd),
      whatsappLink: sanitizeText(snap.whatsappLink || snap.numeroWhatsapp, 240) || undefined,
      numeroWhatsapp: sanitizeText(snap.numeroWhatsapp || snap.whatsappLink, 240) || undefined,
      hasContact: Boolean(snap.whatsappLink || snap.numeroWhatsapp),
      targetScope: snap.targetScope === 'PROVINCE' || snap.targetScope === 'COMMUNE' ? snap.targetScope : 'RDC',
      targetProvince: sanitizeText(snap.targetProvince, 60) || undefined,
      targetCommune: sanitizeText(snap.targetCommune, 60) || undefined,
      pinnedTop: Boolean(snap.pinnedTop),
      visualKey: 'batiment',
      durationDays: typeof snap.durationDays === 'number' && snap.durationDays > 0 ? snap.durationDays : 30,
      amountCdf: 0,
      currency: 'CDF',
      paidAmount: 0,
      operator: 'M-Pesa',
      transactionRef: sanitizeText(snap.transactionRef, 80) || 'EXTERNE-DIRECT',
      status: (snap.status as BillboardAd['status']) || 'ACTIVE',
      statut: snap.status && snap.status !== 'ACTIVE' ? 'inactif' : 'actif',
      startAt: typeof snap.startAt === 'string' ? snap.startAt : nowIso,
      endAt: typeof snap.endAt === 'string' ? snap.endAt : new Date(Date.now() + 30 * 86400000).toISOString(),
      targetBlock: 'experts',
      likedBy: [],
      likesCount: 0,
      comments: [],
      createdAt: typeof snap.createdAt === 'string' ? snap.createdAt : nowIso,
    };
    db.billboardAds.unshift(created);
    return created;
  }

  app.post('/api/admin/ads/:id/action', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    let ad = db.billboardAds.find((a) => a.id === req.params.id);
    if (!ad) {
      ad = upsertMissingBillboardAdFromBody(db, req.params.id, req.body || {}) || undefined;
    }
    if (!ad) {
      res.status(404).json({ error: 'Publicité introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.action, 20).toUpperCase();
    const now = new Date();
    if (action === 'ACTIVER') {
      ad.status = 'ACTIVE';
      ad.statut = 'actif';
      ad.startAt = ad.startAt || now.toISOString();
      ad.endAt = new Date(now.getTime() + ad.durationDays * 86400000).toISOString();
      addAdminLog(`Activation Pub Panneau (${ad.durationDays}j)`, `${ad.title} — ${ad.providerName}`);
    } else if (action === 'PAUSER') {
      ad.status = 'EN PAUSE';
      ad.statut = 'inactif';
      addAdminLog('Mise en Pause Pub Panneau', `${ad.title} — ${ad.providerName}`);
    } else if (action === 'TERMINER') {
      ad.status = 'TERMINÉE';
      ad.statut = 'inactif';
      ad.endAt = now.toISOString();
      addAdminLog('Clôture Pub Panneau', `${ad.title} — ${ad.providerName}`);
    } else if (action === 'PROLONGER') {
      const baseMs = ad.endAt && Date.parse(ad.endAt) > now.getTime() ? Date.parse(ad.endAt) : now.getTime();
      if (!ad.startAt) ad.startAt = now.toISOString();
      ad.status = 'ACTIVE';
      ad.statut = 'actif';
      ad.endAt = new Date(baseMs + ad.durationDays * 86400000).toISOString();
      addAdminLog(`Prolongation Pub Panneau (+${ad.durationDays}j)`, `${ad.title} — ${ad.providerName}`);
    } else if (action === 'REFUSER') {
      ad.status = 'REFUSÉE';
      ad.statut = 'inactif';
      addAdminLog('Refus Pub Panneau', `${ad.title} — ${ad.providerName}`);
    } else if (action === 'SUSPENDRE') {
      ad.status = 'SUSPENDUE';
      ad.statut = 'inactif';
      addAdminLog('Suspension Pub Panneau', `${ad.title} — ${ad.providerName}`);
    } else if (action === 'TOGGLE_PIN') {
      ad.pinnedTop = !ad.pinnedTop;
      addAdminLog(ad.pinnedTop ? 'Mise en Avant Pub Panneau' : 'Retrait Mise en Avant Pub Panneau', `${ad.title} — ${ad.providerName}`);
    } else {
      res.status(400).json({ error: 'Action publicité invalide.' });
      return;
    }
    ad.updatedAt = new Date().toISOString();
    saveDatabase();
    res.json({
      ad: resolveBillboardAds(db, false).find((a) => a.id === ad.id) || ad,
      billboardAds: resolveBillboardAds(db, false),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  function parseAdMediaList(
    rawMedia: unknown,
    fallbackPhoto?: string,
    fallbackVideo?: string,
    fallbackDuration?: number,
    fallbackMediaUrl?: string
  ): AdMediaItem[] {
    const items: AdMediaItem[] = [];
    if (Array.isArray(rawMedia)) {
      for (let i = 0; i < rawMedia.length; i += 1) {
        if (items.length >= 10) break;
        const entry = rawMedia[i] as { id?: unknown; type?: unknown; dataUrl?: unknown; mediaUrl?: unknown; durationSec?: unknown };
        const typeRaw = sanitizeText(entry?.type, 10).toUpperCase() === 'VIDEO' ? 'VIDEO' : 'PHOTO';
        const remoteUrl = isSafeRemoteMediaUrl(entry?.mediaUrl) || isSafeRemoteMediaUrl(entry?.dataUrl);
        if (typeRaw === 'PHOTO') {
          const safe = remoteUrl || isSafeAttachmentDataUrl(entry?.dataUrl);
          if (!safe) continue;
          items.push({
            id: sanitizeText(entry?.id, 40) || `med-p-${Date.now()}-${i}`,
            type: 'PHOTO',
            dataUrl: safe,
            ...(remoteUrl ? { mediaUrl: remoteUrl } : {}),
          });
        } else {
          const safeVid = remoteUrl || isSafeMediaDataUrl(entry?.dataUrl);
          if (!safeVid) continue;
          const dur = Number(entry?.durationSec);
          if (Number.isFinite(dur) && dur > 300) continue;
          items.push({
            id: sanitizeText(entry?.id, 40) || `med-v-${Date.now()}-${i}`,
            type: 'VIDEO',
            dataUrl: safeVid,
            ...(remoteUrl ? { mediaUrl: remoteUrl } : {}),
            durationSec: Number.isFinite(dur) && dur > 0 ? Math.round(dur) : undefined,
          });
        }
      }
    }
    if (items.length === 0) {
      if (fallbackPhoto) {
        items.push({
          id: `med-p-${Date.now()}`,
          type: 'PHOTO',
          dataUrl: fallbackPhoto,
          ...(isSafeRemoteMediaUrl(fallbackPhoto) ? { mediaUrl: fallbackPhoto } : {}),
        });
      }
      if (fallbackVideo) {
        items.push({
          id: `med-v-${Date.now()}`,
          type: 'VIDEO',
          dataUrl: fallbackVideo,
          ...(isSafeRemoteMediaUrl(fallbackVideo) ? { mediaUrl: fallbackVideo } : {}),
          durationSec: fallbackDuration,
        });
      }
      if (!fallbackPhoto && !fallbackVideo && fallbackMediaUrl) {
        const isVid = /\.(mp4|webm|mov)(\?|$)/i.test(fallbackMediaUrl);
        items.push({
          id: `med-${isVid ? 'v' : 'p'}-${Date.now()}`,
          type: isVid ? 'VIDEO' : 'PHOTO',
          dataUrl: fallbackMediaUrl,
          mediaUrl: fallbackMediaUrl,
          ...(isVid && fallbackDuration ? { durationSec: fallbackDuration } : {}),
        });
      }
    }
    return items.slice(0, 10);
  }

  function parseAdEndIso(endDateInput: string, startAtIso: string, durationDays: number): string {
    if (endDateInput) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(endDateInput)) {
        return new Date(`${endDateInput}T23:59:59.999Z`).toISOString();
      }
      const parsed = Date.parse(endDateInput);
      if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
    }
    return new Date(Date.parse(startAtIso) + durationDays * 86400000).toISOString();
  }

  function normalizeServerClientLink(raw: unknown): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    if (!trimmed || /^(javascript|data|vbscript|file):/i.test(trimmed)) return undefined;
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed.replace(/^\/+/, '')}`;
    return /^https?:\/\/[^\s<>"']+$/i.test(withProto) ? withProto.slice(0, 2048) : undefined;
  }

  app.post('/api/admin/ads', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const DEFAULT_NAYO_AD_IMAGE = '/icon-512.png';
    const adTypeRaw = sanitizeText(req.body?.adType || req.body?.type, 20).toLowerCase();
    const nomInput = sanitizeText(req.body?.nom || req.body?.nomSociete || req.body?.nom_societe, 140);
    const targetUserId = sanitizeText(req.body?.targetUserId || req.body?.compte_id, 80);
    const isFounderTarget = targetUserId === '__FOUNDER__' || targetUserId === 'admin-founder';
    const isExternalAd =
      adTypeRaw === 'externe' ||
      (!targetUserId && !Boolean(req.body?.isFounderAd));
    const isFounderAd = !isExternalAd && (Boolean(req.body?.isFounderAd) || isFounderTarget);
    const rawTitle = sanitizeText(req.body?.title || req.body?.titre, 120);
    const nomSociete = nomInput || rawTitle || 'Partenaire NAYOpro';
    const description = sanitizeText(req.body?.description, 600);
    const lien = normalizeServerClientLink(req.body?.lien);
    const rawImageUrls: string[] = Array.isArray(req.body?.imageUrls)
      ? (req.body.imageUrls as unknown[])
          .map((u) => isSafeRemoteMediaUrl(u) || isSafeAttachmentDataUrl(u))
          .filter((u): u is string => Boolean(u))
          .slice(0, 5)
      : [];
    const imageUrlInput =
      rawImageUrls[0] || isSafeRemoteMediaUrl(req.body?.imageUrl) || isSafeAttachmentDataUrl(req.body?.imageUrl);
    const videoUrlInput = isSafeRemoteMediaUrl(req.body?.videoUrl) || isSafeMediaDataUrl(req.body?.videoUrl);
    const audioUrlInput = isSafeRemoteMediaUrl(req.body?.audioUrl) || isSafeMediaDataUrl(req.body?.audioUrl);
    const topMediaUrl =
      isSafeRemoteMediaUrl(req.body?.mediaUrl || req.body?.media_url) || imageUrlInput || videoUrlInput;
    const photoDataUrl =
      imageUrlInput ||
      isSafeRemoteMediaUrl(req.body?.photoDataUrl) ||
      isSafeAttachmentDataUrl(req.body?.photoDataUrl) ||
      DEFAULT_NAYO_AD_IMAGE;
    const imageUrls = rawImageUrls.length > 0 ? rawImageUrls : [photoDataUrl];
    const videoDataUrl =
      videoUrlInput ||
      isSafeRemoteMediaUrl(req.body?.videoDataUrl) ||
      isSafeMediaDataUrl(req.body?.videoDataUrl);
    const rawVideoDuration = Number(req.body?.videoDurationSec);
    const videoDurationSec =
      Number.isFinite(rawVideoDuration) && rawVideoDuration > 0 ? Math.round(rawVideoDuration) : undefined;
    const mediaItems = parseAdMediaList(
      req.body?.mediaItems,
      photoDataUrl,
      videoDataUrl,
      videoDurationSec,
      topMediaUrl || DEFAULT_NAYO_AD_IMAGE
    );
    const firstPhoto =
      imageUrls[0] ||
      mediaItems.find((m) => m.type === 'PHOTO')?.mediaUrl ||
      mediaItems.find((m) => m.type === 'PHOTO')?.dataUrl ||
      photoDataUrl ||
      DEFAULT_NAYO_AD_IMAGE;
    const firstVideo =
      mediaItems.find((m) => m.type === 'VIDEO')?.mediaUrl ||
      mediaItems.find((m) => m.type === 'VIDEO')?.dataUrl ||
      videoDataUrl;
    const primaryMediaUrl =
      (firstVideo && !imageUrlInput && !req.body?.photoDataUrl && rawImageUrls.length === 0 ? firstVideo : '') ||
      mediaItems[0]?.mediaUrl ||
      mediaItems[0]?.dataUrl ||
      topMediaUrl ||
      firstPhoto ||
      DEFAULT_NAYO_AD_IMAGE;
    const mediaTypeRaw = sanitizeText(req.body?.mediaType || req.body?.type_media, 20).toUpperCase();
    const mediaType: AdMediaType =
      mediaTypeRaw === 'VIDEO' || (Boolean(firstVideo) && !imageUrlInput && rawImageUrls.length === 0) || mediaItems[0]?.type === 'VIDEO'
        ? 'VIDEO'
        : 'PHOTO';

    if (mediaType === 'VIDEO' && videoDurationSec && videoDurationSec > 300) {
      res.status(400).json({ error: 'Vidéo trop longue. Photo max 50 Mo • Vidéo max 500 Mo • 5 min max.' });
      return;
    }

    const sonTypeRaw = sanitizeText(req.body?.sonType, 20);
    const sonType: BillboardAd['sonType'] =
      sonTypeRaw === 'voix_boss' ||
      sonTypeRaw === 'musique' ||
      sonTypeRaw === 'chanson' ||
      sonTypeRaw === 'son_pret' ||
      sonTypeRaw === 'vide'
        ? sonTypeRaw
        : audioUrlInput
          ? 'musique'
          : 'vide';
    const sonPretRaw = sanitizeText(req.body?.sonPretLabel, 20);
    const sonPretLabel: BillboardAd['sonPretLabel'] =
      sonPretRaw === 'Promo' || sonPretRaw === 'Urgent' || sonPretRaw === 'Fête' || sonPretRaw === 'Aucun'
        ? sonPretRaw
        : undefined;
    const aExpiration = Boolean(req.body?.aExpiration);
    const dureeNombreRaw = Number(req.body?.dureeNombre);
    const dureeNombre = Number.isFinite(dureeNombreRaw) && dureeNombreRaw > 0 ? Math.round(dureeNombreRaw) : 7;
    const uniteRaw = sanitizeText(req.body?.dureeUnite, 20);
    const dureeUnite: BillboardAd['dureeUnite'] =
      uniteRaw === 'Heures' ||
      uniteRaw === 'Jours' ||
      uniteRaw === 'Semaines' ||
      uniteRaw === 'Mois' ||
      uniteRaw === 'Année'
        ? uniteRaw
        : 'Jours';
    const datePublication = sanitizeText(req.body?.datePublication, 60) || new Date().toISOString();
    const dateExpiration = aExpiration ? sanitizeText(req.body?.dateExpiration, 60) : '';

    const posRaw = sanitizeText(req.body?.position, 20).toUpperCase();
    const position: AdPosition = posRaw === 'MILIEU' ? 'MILIEU' : posRaw === 'BAS' ? 'BAS' : 'HAUT';
    const priceLabel = sanitizeText(req.body?.prix || req.body?.priceLabel, 80) || undefined;
    const numeroWhatsapp = sanitizeText(
      req.body?.telephone || req.body?.téléphone || req.body?.numeroWhatsapp || req.body?.numero_whatsapp || req.body?.whatsappLink,
      240
    );
    const whatsappLink = numeroWhatsapp;
    const scopeRaw = sanitizeText(req.body?.targetScope, 20).toUpperCase();
    const targetScope: BillboardAd['targetScope'] =
      scopeRaw === 'PROVINCE' || scopeRaw === 'COMMUNE' ? scopeRaw : 'RDC';
    const targetProvince = sanitizeText(req.body?.targetProvince, 60) || 'Kinshasa';
    const targetCommune = sanitizeText(req.body?.targetCommune, 60) || '';
    const startDateInput = sanitizeText(req.body?.startDate, 30);
    const endDateInput = sanitizeText(req.body?.endDate, 30);
    const rawDays = Number(req.body?.durationDays);
    const durationDays: AdPlanDays = rawDays === 1 ? 1 : rawDays === 7 ? 7 : 30;
    const pinnedTop = Boolean(req.body?.pinnedTop);
    const blockRaw = sanitizeText(req.body?.targetBlock, 20);
    const targetBlock: BillboardAd['targetBlock'] =
      blockRaw === 'market' || blockRaw === 'experts' || blockRaw === 'companies' || blockRaw === 'jobs'
        ? blockRaw
        : 'experts';

    if (!nomInput && !rawTitle) {
      res.status(400).json({ error: 'Indique au moins le nom ou le titre de la publicité.' });
      return;
    }

    let linkedUser = !isExternalAd && !isFounderAd && targetUserId ? db.users.find((u) => u.id === targetUserId) : undefined;
    let linkedProvider =
      !isExternalAd && !isFounderAd
        ? linkedUser?.providerId
          ? db.providers.find((p) => p.id === linkedUser!.providerId)
          : targetUserId
            ? db.providers.find((p) => p.id === targetUserId || p.userId === targetUserId)
            : undefined
        : undefined;
    if (!linkedUser && linkedProvider) {
      linkedUser = db.users.find((u) => u.id === linkedProvider!.userId);
    }

    const now = new Date();
    const startAtIso = startDateInput ? new Date(startDateInput).toISOString() : now.toISOString();
    const endAtIso = parseAdEndIso(endDateInput, startAtIso, durationDays);
    const initialStatus: BillboardAd['status'] =
      sanitizeText(req.body?.status, 20).toUpperCase() === 'EN PAUSE' ? 'EN PAUSE' : 'ACTIVE';

    const resolvedProviderName = isExternalAd
      ? nomSociete
      : isFounderAd
        ? db.siteSettings?.siteName || 'NAYOpro'
        : linkedProvider?.name || linkedUser?.name || nomSociete;
    const resolvedTitle =
      rawTitle || (isExternalAd ? nomSociete : isFounderAd ? 'Annonce Officielle NAYOpro' : `Publicité ${resolvedProviderName}`);
    const resolvedContact = isExternalAd
      ? numeroWhatsapp || undefined
      : numeroWhatsapp || (isFounderAd ? db.siteSettings?.supportWhatsapp : undefined);

    // Anti-doublon 2 minutes : même titre + même numéro de téléphone dans les 120 dernières secondes
    const normTitle = resolvedTitle.trim().toLowerCase();
    const normPhone = (numeroWhatsapp || '').replace(/[^\d+]/g, '');
    const twoMinutesAgoMs = now.getTime() - 120_000;
    const existingDuplicate = (db.billboardAds || []).find((existing) => {
      const existingTime = Date.parse(existing.dateCreation || existing.createdAt || '') || 0;
      if (existingTime < twoMinutesAgoMs) return false;
      const exTitle = (existing.title || '').trim().toLowerCase();
      const exPhone = (existing.numeroWhatsapp || existing.whatsappLink || '').replace(/[^\d+]/g, '');
      return exTitle === normTitle && exPhone === normPhone;
    });
    if (existingDuplicate) {
      const resolvedList = resolveBillboardAds(db, false);
      res.status(200).json({
        ad: resolvedList.find((a) => a.id === existingDuplicate.id) || existingDuplicate,
        billboardAds: resolvedList,
        stats: computePlatformStats(),
        logs: db.adminLogs,
        duplicate: true,
      });
      return;
    }

    const ad: BillboardAd = {
      id: `ad-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      adType: isExternalAd ? 'externe' : 'compte',
      type: isExternalAd ? 'externe' : 'compte',
      nomSociete: isExternalAd ? nomSociete : undefined,
      numeroWhatsapp: numeroWhatsapp || '',
      compteId: isExternalAd ? undefined : isFounderAd ? 'admin-founder' : linkedProvider?.id || linkedUser?.id,
      nomCompte: isExternalAd ? undefined : resolvedProviderName,
      dateCreation: now.toISOString(),
      statut: initialStatus === 'ACTIVE' ? 'actif' : 'inactif',
      providerId: isExternalAd ? 'externe-direct' : isFounderAd ? 'admin-founder' : linkedProvider?.id || linkedUser?.id || 'client-linked',
      providerName: resolvedProviderName,
      accountCategory: isExternalAd ? 'ENTREPRISE' : linkedProvider?.accountCategory || 'EXPERT',
      providerProvince: isExternalAd || isFounderAd ? targetProvince : linkedProvider?.province || linkedUser?.province || targetProvince,
      providerCommune: isExternalAd || isFounderAd ? targetCommune || targetProvince : linkedProvider?.commune || linkedUser?.commune || 'Gombe',
      providerRating: isExternalAd || isFounderAd ? 5 : linkedProvider?.rating ?? 5,
      title: resolvedTitle,
      description: description || '',
      lien,
      imageUrl: firstPhoto,
      imageUrls,
      videoUrl: firstVideo || undefined,
      audioUrl: audioUrlInput || undefined,
      sonType,
      sonPretLabel,
      aExpiration,
      dureeNombre,
      dureeUnite,
      datePublication,
      dateExpiration,
      mediaUrl: primaryMediaUrl,
      photoDataUrl: firstPhoto,
      videoDataUrl: firstVideo,
      mediaItems:
        mediaItems.length > 0
          ? mediaItems
          : [{ id: `m-def-${Date.now()}`, type: 'PHOTO', dataUrl: DEFAULT_NAYO_AD_IMAGE, mediaUrl: DEFAULT_NAYO_AD_IMAGE }],
      mediaType,
      videoDurationSec,
      position,
      priceLabel,
      isFounderAd,
      linkedUserId: isExternalAd || isFounderAd ? undefined : linkedUser?.id,
      linkedClientMatricule: isExternalAd || isFounderAd ? undefined : linkedProvider?.matricule || linkedUser?.matricule,
      linkedProfession: isExternalAd || isFounderAd ? undefined : linkedProvider?.profession || 'Membre NAYOpro',
      linkedAvatarDataUrl: isExternalAd || isFounderAd ? undefined : linkedProvider?.avatarDataUrl || linkedUser?.avatarDataUrl,
      linkedDispoNow: isExternalAd || isFounderAd ? false : linkedProvider?.dispoNow ?? false,
      whatsappLink: resolvedContact,
      hasContact: Boolean(resolvedContact),
      targetScope,
      targetProvince,
      targetCommune: targetCommune || undefined,
      pinnedTop,
      visualKey: linkedProvider?.avatarKey || 'batiment',
      durationDays,
      amountCdf: isExternalAd || isFounderAd ? 0 : AD_PRICING[durationDays] || 0,
      currency: 'CDF',
      paidAmount: 0,
      operator: 'M-Pesa',
      transactionRef: isExternalAd
        ? 'EXTERNE-DIRECT'
        : isFounderAd
          ? 'FOUNDER-DIRECT'
          : `CLIENT-${linkedProvider?.matricule || linkedUser?.matricule || 'PUB'}`,
      status: initialStatus,
      startAt: startAtIso,
      endAt: endAtIso,
      startDate: startDateInput || startAtIso.slice(0, 10),
      endDate: endDateInput || endAtIso.slice(0, 10),
      targetBlock,
      likedBy: [],
      likesCount: 0,
      comments: [],
      createdAt: now.toISOString(),
    };
    db.billboardAds.unshift(ad);
    addAdminLog(`Publication Pub (${resolvedProviderName})`, resolvedTitle);
    saveDatabase();
    const resolvedList = resolveBillboardAds(db, false);
    res.status(201).json({
      ad: resolvedList.find((a) => a.id === ad.id) || ad,
      billboardAds: resolvedList,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.patch('/api/admin/ads/:id/comments/:commentId', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const ad = db.billboardAds.find((a) => a.id === req.params.id);
    if (!ad || !Array.isArray(ad.comments)) {
      res.status(404).json({ error: 'Publicité ou commentaire introuvable.' });
      return;
    }
    const idx = ad.comments.findIndex((c) => c.id === req.params.commentId);
    if (idx === -1) {
      res.status(404).json({ error: 'Commentaire introuvable.' });
      return;
    }
    const comment = ad.comments[idx];
    const action = sanitizeText(req.body?.action, 20).toLowerCase();
    const blockAuthor = Boolean(req.body?.blockAuthor);
    if (action === 'delete') {
      ad.comments.splice(idx, 1);
      addAdminLog('Suppression Commentaire Pub', `${comment.authorName} sur "${ad.title}"`);
    } else if (action === 'pin') {
      comment.pinned = true;
      addAdminLog('Épinglage Commentaire Pub', `${comment.authorName} sur "${ad.title}"`);
    } else if (action === 'unpin') {
      comment.pinned = false;
      addAdminLog('Désépinglage Commentaire Pub', `${comment.authorName} sur "${ad.title}"`);
    } else {
      res.status(400).json({ error: 'Action commentaire invalide.' });
      return;
    }
    if (blockAuthor) {
      const author = db.users.find((u) => u.id === comment.authorUserId);
      if (author && author.role !== 'ADMIN') {
        author.suspended = true;
        addAdminLog('Blocage Auteur Commentaire Pub', `${author.name} (${author.matricule || ''})`);
      }
    }
    saveDatabase();
    const resolvedList = resolveBillboardAds(db, false);
    res.json({
      ad: resolvedList.find((a) => a.id === ad.id) || ad,
      billboardAds: resolvedList,
      logs: db.adminLogs,
    });
  });

  app.patch('/api/admin/ads/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    let ad = db.billboardAds.find((a) => a.id === req.params.id);
    if (!ad) {
      ad = upsertMissingBillboardAdFromBody(db, req.params.id, req.body || {}) || undefined;
    }
    if (!ad) {
      res.status(404).json({ error: 'Publicité introuvable.' });
      return;
    }
    if (typeof req.body?.title === 'string' && sanitizeText(req.body.title, 120).length >= 1) {
      ad.title = sanitizeText(req.body.title, 120);
    }
    if (typeof req.body?.description === 'string') {
      ad.description = sanitizeText(req.body.description, 600);
    }
    if (req.body?.lien !== undefined) {
      ad.lien = normalizeServerClientLink(req.body.lien);
    }
    if (typeof req.body?.pinnedTop === 'boolean') {
      ad.pinnedTop = req.body.pinnedTop;
    }
    if (typeof req.body?.position === 'string') {
      const p = sanitizeText(req.body.position, 20).toUpperCase();
      if (p === 'HAUT' || p === 'MILIEU' || p === 'BAS') ad.position = p;
    }
    if (typeof req.body?.priceLabel === 'string') {
      ad.priceLabel = sanitizeText(req.body.priceLabel, 80) || undefined;
    }
    if (typeof req.body?.whatsappLink === 'string') {
      const nextWa = sanitizeText(req.body.whatsappLink, 240);
      ad.whatsappLink = nextWa || undefined;
      ad.numeroWhatsapp = nextWa;
      ad.hasContact = Boolean(nextWa);
    }
    if (typeof req.body?.targetScope === 'string') {
      const sc = sanitizeText(req.body.targetScope, 20).toUpperCase();
      if (sc === 'RDC' || sc === 'PROVINCE' || sc === 'COMMUNE') ad.targetScope = sc;
    }
    if (typeof req.body?.targetProvince === 'string') ad.targetProvince = sanitizeText(req.body.targetProvince, 60);
    if (typeof req.body?.targetCommune === 'string') ad.targetCommune = sanitizeText(req.body.targetCommune, 60);
    if (typeof req.body?.startDate === 'string' && req.body.startDate.trim()) {
      ad.startDate = sanitizeText(req.body.startDate, 30);
      ad.startAt = new Date(ad.startDate).toISOString();
    }
    if (typeof req.body?.endDate === 'string' && req.body.endDate.trim()) {
      ad.endDate = sanitizeText(req.body.endDate, 30);
      ad.endAt = parseAdEndIso(ad.endDate, ad.startAt || new Date().toISOString(), ad.durationDays || 30);
    }
    if (Array.isArray(req.body?.imageUrls)) {
      const nextImgs = (req.body.imageUrls as unknown[])
        .map((u) => isSafeRemoteMediaUrl(u) || isSafeAttachmentDataUrl(u))
        .filter((u): u is string => Boolean(u))
        .slice(0, 5);
      ad.imageUrls = nextImgs;
      if (nextImgs[0]) {
        ad.imageUrl = nextImgs[0];
        ad.photoDataUrl = nextImgs[0];
      }
    }
    if (req.body?.audioUrl !== undefined) {
      ad.audioUrl = req.body.audioUrl === '' ? undefined : (isSafeRemoteMediaUrl(req.body.audioUrl) || isSafeMediaDataUrl(req.body.audioUrl));
    }
    if (typeof req.body?.sonType === 'string') {
      const st = sanitizeText(req.body.sonType, 20);
      if (st === 'voix_boss' || st === 'musique' || st === 'chanson' || st === 'son_pret' || st === 'vide') {
        ad.sonType = st;
      }
    }
    if (req.body?.sonPretLabel !== undefined) {
      const sp = sanitizeText(req.body.sonPretLabel, 20);
      ad.sonPretLabel = sp === 'Promo' || sp === 'Urgent' || sp === 'Fête' || sp === 'Aucun' ? sp : undefined;
    }
    if (typeof req.body?.aExpiration === 'boolean') {
      ad.aExpiration = req.body.aExpiration;
      if (!ad.aExpiration) {
        ad.dateExpiration = '';
      }
    }
    if (req.body?.dureeNombre !== undefined) {
      const n = Number(req.body.dureeNombre);
      if (Number.isFinite(n) && n > 0) ad.dureeNombre = Math.round(n);
    }
    if (typeof req.body?.dureeUnite === 'string') {
      const u = sanitizeText(req.body.dureeUnite, 20);
      if (u === 'Heures' || u === 'Jours' || u === 'Semaines' || u === 'Mois' || u === 'Année') {
        ad.dureeUnite = u;
      }
    }
    if (req.body?.dateExpiration !== undefined && ad.aExpiration) {
      ad.dateExpiration = sanitizeText(req.body.dateExpiration, 60);
    }
    if (typeof req.body?.status === 'string') {
      const nextStatus = sanitizeText(req.body.status, 30).toUpperCase();
      if (nextStatus === 'ACTIVE' || nextStatus === 'EN ATTENTE' || nextStatus === 'EN PAUSE' || nextStatus === 'EXPIRÉE') {
        ad.status = nextStatus;
        ad.statut = nextStatus === 'ACTIVE' ? 'actif' : 'inactif';
        if (nextStatus === 'ACTIVE' && !ad.publishedAt) {
          ad.publishedAt = new Date().toISOString();
        }
      }
    }
    if (req.body?.videoUrl === '') {
      ad.videoUrl = undefined;
      ad.videoDataUrl = undefined;
    } else if (typeof req.body?.videoUrl === 'string' && req.body.videoUrl.trim()) {
      const safeVidUrl = isSafeRemoteMediaUrl(req.body.videoUrl) || isSafeMediaDataUrl(req.body.videoUrl);
      if (safeVidUrl) {
        ad.videoUrl = safeVidUrl;
        ad.videoDataUrl = safeVidUrl;
      }
    }
    if (Array.isArray(req.body?.mediaItems)) {
      const nextMedia = parseAdMediaList(req.body.mediaItems);
      ad.mediaItems = nextMedia;
      ad.photoDataUrl = nextMedia.find((m) => m.type === 'PHOTO')?.mediaUrl || nextMedia.find((m) => m.type === 'PHOTO')?.dataUrl;
      ad.videoDataUrl = nextMedia.find((m) => m.type === 'VIDEO')?.mediaUrl || nextMedia.find((m) => m.type === 'VIDEO')?.dataUrl;
      ad.mediaUrl = nextMedia[0]?.mediaUrl || nextMedia[0]?.dataUrl || ad.videoDataUrl || ad.photoDataUrl;
      ad.mediaType = nextMedia[0]?.type || 'PHOTO';
    } else {
      if (req.body?.mediaUrl) {
        const safeRemote = isSafeRemoteMediaUrl(req.body.mediaUrl);
        if (safeRemote) ad.mediaUrl = safeRemote;
      }
      if (req.body?.photoDataUrl) {
        const safe = isSafeRemoteMediaUrl(req.body.photoDataUrl) || isSafeAttachmentDataUrl(req.body.photoDataUrl);
        if (safe) ad.photoDataUrl = safe;
      }
      if (req.body?.videoDataUrl) {
        const safeVid = isSafeRemoteMediaUrl(req.body.videoDataUrl) || isSafeMediaDataUrl(req.body.videoDataUrl);
        if (safeVid) ad.videoDataUrl = safeVid;
      }
    }
    ad.updatedAt = new Date().toISOString();
    addAdminLog('Modification Publicité Panneau', ad.title);
    saveDatabase();
    const resolvedList = resolveBillboardAds(db, false);
    res.json({
      ad: resolvedList.find((a) => a.id === ad.id) || ad,
      billboardAds: resolvedList,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.delete('/api/admin/ads/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const targetId = sanitizeText(req.params.id, 128);
    if (!Array.isArray(db.deletedBillboardAdIds)) {
      db.deletedBillboardAdIds = [];
    }
    if (targetId && !db.deletedBillboardAdIds.includes(targetId)) {
      db.deletedBillboardAdIds.push(targetId);
    }
    const idx = db.billboardAds.findIndex((a) => a.id === targetId);
    if (idx !== -1) {
      const [removed] = db.billboardAds.splice(idx, 1);
      addAdminLog('Suppression Publicité Panneau', removed.title);
      void cleanupAdSupabaseMedia(removed);
      void cleanupAdCloudinaryMedia(removed);
    } else if (targetId) {
      addAdminLog('Suppression Publicité Panneau', targetId);
    }
    saveDatabase();
    res.json({ ok: true, deletedId: targetId, billboardAds: resolveBillboardAds(db, false), stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.post('/api/admin/providers/:id/action', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const provider = db.providers.find((p) => p.id === req.params.id);
    if (!provider) {
      res.status(404).json({ error: 'Prestataire / Entreprise introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.action, 30);
    const now = new Date();
    const days = db.subscriptionConfig.durationDays || 30;

    if (action === 'ACTIVER') {
      const end = new Date(now.getTime() + days * 86400000);
      provider.subscriptionStatus = 'ACTIF';
      provider.subscriptionStartAt = now.toISOString();
      provider.subscriptionEndAt = end.toISOString();
      provider.verified = true;
      // Valide les preuves de paiement en attente associées
      for (const pay of db.payments) {
        if (pay.providerId === provider.id && pay.status === 'En attente') {
          pay.status = 'Validé';
          pay.validatedAt = now.toISOString();
        }
      }
      addAdminLog(`Activation Abonnement ${days} jours`, `${provider.name} (${provider.commune})`);
    } else if (action === 'PROLONGER') {
      const baseTime =
        provider.subscriptionEndAt && Date.parse(provider.subscriptionEndAt) > now.getTime()
          ? Date.parse(provider.subscriptionEndAt)
          : now.getTime();
      const end = new Date(baseTime + days * 86400000);
      if (!provider.subscriptionStartAt) provider.subscriptionStartAt = now.toISOString();
      provider.subscriptionStatus = 'ACTIF';
      provider.subscriptionEndAt = end.toISOString();
      provider.verified = true;
      addAdminLog(`Prolongation Abonnement +${days} jours`, `${provider.name}`);
    } else if (action === 'SUSPENDRE') {
      provider.subscriptionStatus = 'SUSPENDU';
      addAdminLog('Suspension Profil', `${provider.name}`);
    } else if (action === 'DESACTIVER') {
      provider.subscriptionStatus = 'INACTIF';
      addAdminLog('Désactivation Profil', `${provider.name}`);
    } else {
      res.status(400).json({ error: 'Action admin inconnue.' });
      return;
    }

    saveDatabase();
    res.json({ provider, stats: computePlatformStats(), logs: db.adminLogs, payments: db.payments });
  });

  app.post('/api/admin/jobs/:id/action', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const job = db.jobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: "Offre d'emploi introuvable." });
      return;
    }
    const action = sanitizeText(req.body?.action, 20);
    if (action === 'VALIDER') job.status = 'VALIDÉE';
    else if (action === 'REFUSER') job.status = 'REFUSÉE';
    else if (action === 'SUSPENDRE') job.status = 'SUSPENDUE';
    else {
      res.status(400).json({ error: 'Action offre invalide.' });
      return;
    }
    addAdminLog(`Modération Offre (${job.status})`, `${job.title} — ${job.companyName}`);
    saveDatabase();
    res.json({ job, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.post('/api/admin/applicants/:id/action', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const targetId = sanitizeText(req.params.id, 80);
    const action = sanitizeText(req.body?.action, 20);
    if (action !== 'ACTIVER' && action !== 'SUSPENDRE') {
      res.status(400).json({ error: 'Action postulant invalide (ACTIVER ou SUSPENDRE).' });
      return;
    }

    const targetApp = db.applications.find(
      (a) => a.id === targetId || (a.matricule && a.matricule.toUpperCase() === targetId.toUpperCase())
    );
    const targetUser =
      db.users.find(
        (u) =>
          u.id === targetId ||
          (u.jobMatricule && u.jobMatricule.toUpperCase() === targetId.toUpperCase()) ||
          (targetApp?.candidateUserId && u.id === targetApp.candidateUserId)
      ) || null;

    if (!targetApp && !targetUser) {
      res.status(404).json({ error: 'Postulant Emploi introuvable.' });
      return;
    }

    const nextStatus = action === 'ACTIVER' ? ('ACTIF' as const) : ('EN ATTENTE' as const);
    let label = targetApp?.fullName || targetUser?.name || targetId;

    if (targetUser) {
      if (!targetUser.jobMatricule) {
        targetUser.jobMatricule = generateNextMatricule('JB');
      }
      targetUser.jobStatus = nextStatus;
      label = `${targetUser.name} (${targetUser.jobMatricule})`;
    }

    const matchMatricule = targetUser?.jobMatricule || targetApp?.matricule;
    for (const appItem of db.applications) {
      if (
        appItem.id === targetId ||
        (targetUser && appItem.candidateUserId === targetUser.id) ||
        (matchMatricule && appItem.matricule === matchMatricule)
      ) {
        appItem.paymentStatus = nextStatus;
        if (!appItem.matricule && matchMatricule) {
          appItem.matricule = matchMatricule;
        }
      }
    }

    addAdminLog(
      action === 'ACTIVER' ? 'Activation Postulant Emploi' : 'Mise en attente Postulant Emploi',
      label
    );
    saveDatabase();
    res.json({
      ok: true,
      users: db.users.map(sanitizeUser),
      applications: db.applications,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.patch('/api/admin/subscription-config', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const cur = resolveSubscriptionConfig(db.subscriptionConfig);
    const categoryPricing = req.body?.categoryPricing
      ? sanitizeCategoryPricing(req.body.categoryPricing)
      : cur.categoryPricing;
    const nextExpert = req.body?.priceExpertCdf !== undefined ? Number(req.body.priceExpertCdf) : categoryPricing.EXPERT.C;
    const nextVendeur = req.body?.priceVendeurCdf !== undefined ? Number(req.body.priceVendeurCdf) : categoryPricing.VENDEUR.C;
    const nextFournisseur =
      req.body?.priceFournisseurCdf !== undefined ? Number(req.body.priceFournisseurCdf) : categoryPricing.FOURNISSEUR.C;
    const nextEntreprise =
      req.body?.priceEntrepriseCdf !== undefined ? Number(req.body.priceEntrepriseCdf) : categoryPricing.ENTREPRISE.C;
    const nextMonthly =
      req.body?.monthlyPriceCdf !== undefined ? Number(req.body.monthlyPriceCdf) : nextExpert;
    const days = req.body?.durationDays !== undefined ? Number(req.body.durationDays) : cur.durationDays;

    if (!Number.isFinite(nextMonthly) || nextMonthly < 500 || !Number.isFinite(days) || days < 1) {
      res.status(400).json({ error: 'Tarif ou durée invalide.' });
      return;
    }

    db.subscriptionConfig = {
      ...cur,
      monthlyPriceCdf: Math.round(nextMonthly),
      durationDays: Math.round(days),
      categoryPricing,
      priceExpertCdf: Math.max(500, Math.round(Number(nextExpert) || 10000)),
      priceVendeurCdf: Math.max(500, Math.round(Number(nextVendeur) || 10000)),
      priceFournisseurCdf: Math.max(500, Math.round(Number(nextFournisseur) || 15000)),
      priceEntrepriseCdf: Math.max(500, Math.round(Number(nextEntreprise) || 25000)),
      mpesaNumber:
        typeof req.body?.mpesaNumber === 'string' && sanitizeText(req.body.mpesaNumber, 40)
          ? sanitizeText(req.body.mpesaNumber, 40)
          : cur.mpesaNumber,
      mpesaName:
        typeof req.body?.mpesaName === 'string' && sanitizeText(req.body.mpesaName, 80)
          ? sanitizeText(req.body.mpesaName, 80)
          : cur.mpesaName,
      freeUntilJanuary:
        typeof req.body?.freeUntilJanuary === 'boolean' ? req.body.freeUntilJanuary : cur.freeUntilJanuary,
    };

    if (req.body?.usdToCdf !== undefined && Number(req.body.usdToCdf) >= 100) {
      db.exchangeRates.usdToCdf = Math.round(Number(req.body.usdToCdf));
      db.exchangeRates.updatedAt = new Date().toISOString();
    }
    if (req.body?.eurToCdf !== undefined && Number(req.body.eurToCdf) >= 100) {
      db.exchangeRates.eurToCdf = Math.round(Number(req.body.eurToCdf));
      db.exchangeRates.updatedAt = new Date().toISOString();
    }

    addAdminLog(
      'Mise à jour PRIX + TAUX',
      `Expert=${categoryPricing.EXPERT.C} · Vendeur=${categoryPricing.VENDEUR.C} · Fournisseur=${categoryPricing.FOURNISSEUR.C} · Entreprise=${categoryPricing.ENTREPRISE.C} CDF | 1$=${db.exchangeRates.usdToCdf} | 1€=${db.exchangeRates.eurToCdf}`
    );
    saveDatabase();
    res.json({
      subscriptionConfig: resolveSubscriptionConfig(db.subscriptionConfig),
      exchangeRates: db.exchangeRates,
      logs: db.adminLogs,
    });
  });

  app.post('/api/pawapay/initiate', (req, res) => {
    const body = req.body || {};
    const apiToken = typeof body.apiToken === 'string' ? body.apiToken.trim() : '';
    const merchantId = typeof body.merchantId === 'string' ? body.merchantId.trim() : '';
    const mode = body.mode === 'PAWAPAY_AUTO' ? 'PAWAPAY_AUTO' : 'MANUEL';

    if (
      mode !== 'PAWAPAY_AUTO' ||
      !apiToken ||
      apiToken === '[EN ATTENTE]' ||
      !merchantId ||
      merchantId === '[EN ATTENTE]'
    ) {
      res.status(503).json({
        ok: false,
        unavailable: true,
        message: 'PawaPay est indisponible pour le moment, utilise le paiement manuel par référence.',
      });
      return;
    }

    // PawaPay Deposits API integration hook (Janvier ready)
    const depositId = `pwp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    res.json({
      ok: true,
      unavailable: false,
      depositId,
      status: 'ACCEPTED',
      message: 'Paiement PawaPay validé automatiquement.',
    });
  });

  app.patch('/api/admin/payment-numbers', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const rawItems = req.body?.items;
    const items = sanitizePaymentNumbers(rawItems);
    db.paymentNumbers = items;
    db.subscriptionConfig.paymentNumbers = items;
    const activeMpesa = items.find((n) => n.operator === 'M-Pesa' && n.phone);
    if (activeMpesa) {
      db.subscriptionConfig.mpesaNumber = activeMpesa.phone;
      db.subscriptionConfig.mpesaName = activeMpesa.acceptedName;
    }
    addAdminLog('Mise à jour Numéros de Paiement', `${items.length} opérateurs officiels configurés`);
    saveDatabase();
    res.json({
      ok: true,
      paymentNumbers: items,
      subscriptionConfig: resolveSubscriptionConfig(db.subscriptionConfig),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/departments', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const name = sanitizeText(req.body?.name, 80);
    const description = sanitizeText(req.body?.description, 240);
    const services = sanitizeText(req.body?.services, 240)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const basePriceRaw = Number(req.body?.basePriceCdf);
    const basePriceCdf = Number.isFinite(basePriceRaw) && basePriceRaw > 0 ? Math.round(basePriceRaw) : undefined;
    const province = sanitizeText(req.body?.province, 60) || undefined;
    const commune = sanitizeText(req.body?.commune, 60) || undefined;
    const photoDataUrl = isSafeAttachmentDataUrl(req.body?.photoDataUrl);
    if (name.length < 3) {
      res.status(400).json({ error: 'Nom de service / département requis.' });
      return;
    }
    const dept = {
      id: `dept-${Date.now()}`,
      name,
      priority: Boolean(req.body?.priority),
      order: db.departments.length + 1,
      iconKey: sanitizeText(req.body?.iconKey, 30) || 'briefcase',
      description: description || 'Service officiel NAYOpro disponible en RDC.',
      services: services.length > 0 ? services : [name],
      active: true,
      basePriceCdf,
      province,
      commune,
      photoDataUrl,
    };
    db.departments.push(dept);
    addAdminLog('Ajout Service / Département', name);
    saveDatabase();
    res.status(201).json({ department: dept, departments: db.departments, logs: db.adminLogs });
  });

  app.patch('/api/admin/departments/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const dept = db.departments.find((d) => d.id === req.params.id);
    if (!dept) {
      res.status(404).json({ error: 'Département introuvable.' });
      return;
    }
    const hasEditFields =
      req.body &&
      (typeof req.body.name === 'string' ||
        typeof req.body.description === 'string' ||
        typeof req.body.services === 'string' ||
        req.body.basePriceCdf !== undefined ||
        typeof req.body.province === 'string' ||
        typeof req.body.commune === 'string' ||
        typeof req.body.photoDataUrl === 'string' ||
        typeof req.body.priority === 'boolean' ||
        typeof req.body.active === 'boolean');

    if (!hasEditFields) {
      dept.active = !dept.active;
      addAdminLog(dept.active ? 'Activation Service / Département' : 'Mise en pause Service / Département', dept.name);
    } else {
      if (typeof req.body.name === 'string' && sanitizeText(req.body.name, 80).length >= 3) {
        dept.name = sanitizeText(req.body.name, 80);
      }
      if (typeof req.body.description === 'string') {
        dept.description = sanitizeText(req.body.description, 240);
      }
      if (typeof req.body.services === 'string') {
        const list = sanitizeText(req.body.services, 240)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (list.length > 0) dept.services = list;
      }
      if (req.body.basePriceCdf !== undefined) {
        const p = Number(req.body.basePriceCdf);
        dept.basePriceCdf = Number.isFinite(p) && p > 0 ? Math.round(p) : undefined;
      }
      if (typeof req.body.province === 'string') dept.province = sanitizeText(req.body.province, 60) || undefined;
      if (typeof req.body.commune === 'string') dept.commune = sanitizeText(req.body.commune, 60) || undefined;
      if (typeof req.body.priority === 'boolean') dept.priority = req.body.priority;
      if (typeof req.body.active === 'boolean') dept.active = req.body.active;
      if (req.body.photoDataUrl) {
        const safe = isSafeAttachmentDataUrl(req.body.photoDataUrl);
        if (safe) dept.photoDataUrl = safe;
      }
      addAdminLog('Modification Service / Département', dept.name);
    }
    saveDatabase();
    res.json({ department: dept, departments: db.departments, logs: db.adminLogs });
  });

  app.delete('/api/admin/departments/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const idx = db.departments.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Service / Département introuvable.' });
      return;
    }
    const [removed] = db.departments.splice(idx, 1);
    addAdminLog('Suppression Service / Département', removed.name);
    saveDatabase();
    res.json({ ok: true, departments: db.departments, logs: db.adminLogs });
  });

  app.post('/api/admin/reports/:id/resolve', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Signalement introuvable.' });
      return;
    }
    report.status = 'Résolu';
    if (req.body?.hideReview && report.targetType === 'review') {
      const rev = db.reviews.find((r) => r.id === report.targetId);
      if (rev) rev.hidden = true;
    }
    addAdminLog('Traitement Signalement', `${report.providerName} (${report.reason.slice(0, 40)})`);
    saveDatabase();
    res.json({ report, reports: db.reports, reviews: db.reviews, logs: db.adminLogs });
  });

  app.patch('/api/admin/reviews/:id/toggle', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const rev = db.reviews.find((r) => r.id === req.params.id);
    if (!rev) {
      res.status(404).json({ error: 'Avis introuvable.' });
      return;
    }
    rev.hidden = !rev.hidden;
    addAdminLog(rev.hidden ? 'Masquage Avis' : 'Restauration Avis', `${rev.providerName} — ${rev.clientName}`);
    saveDatabase();
    res.json({ review: rev, reviews: db.reviews, logs: db.adminLogs });
  });

  app.patch('/api/admin/users/:id/suspend', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user || user.role === 'ADMIN') {
      res.status(400).json({ error: 'Action impossible sur cet utilisateur.' });
      return;
    }
    user.suspended = !user.suspended;
    invalidateUserSessions(user);
    if (user.providerId) {
      const prov = db.providers.find((p) => p.id === user.providerId);
      if (prov) {
        if (user.suspended) {
          prov.subscriptionStatus = 'SUSPENDU';
        } else if (prov.subscriptionStatus === 'SUSPENDU') {
          const hasValidSub = prov.subscriptionEndAt && Date.parse(prov.subscriptionEndAt) > Date.now();
          prov.subscriptionStatus = hasValidSub ? 'ACTIF' : 'EN ATTENTE';
        }
      }
    }
    addAdminLog(user.suspended ? 'Blocage Compte Utilisateur' : 'Déblocage Compte Utilisateur', `${user.name} (${user.matricule || user.role})`);
    saveDatabase();
    res.json({
      user: sanitizeUser(user),
      securityAlerts: computeSecurityAlerts(),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/users/:id/block', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user || user.role === 'ADMIN') {
      res.status(400).json({ error: 'Action impossible sur cet utilisateur.' });
      return;
    }
    const action = sanitizeText(req.body?.action, 20).toUpperCase() === 'UNBLOCK' ? 'UNBLOCK' : 'BLOCK';
    const reason = sanitizeText(req.body?.reason, 200);
    user.suspended = action === 'BLOCK';
    invalidateUserSessions(user);

    if (user.providerId) {
      const prov = db.providers.find((p) => p.id === user.providerId);
      if (prov) {
        if (user.suspended) {
          prov.subscriptionStatus = 'SUSPENDU';
        } else if (prov.subscriptionStatus === 'SUSPENDU') {
          const hasValidSub = prov.subscriptionEndAt && Date.parse(prov.subscriptionEndAt) > Date.now();
          prov.subscriptionStatus = hasValidSub ? 'ACTIF' : 'EN ATTENTE';
        }
      }
      if (user.suspended) {
        for (const ad of db.billboardAds) {
          if (ad.providerId === user.providerId && ad.status === 'ACTIVE') {
            ad.status = 'SUSPENDUE';
          }
        }
      }
    }

    addAdminLog(
      user.suspended ? 'Blocage Sécurité Administrateur' : 'Déblocage Compte Administrateur',
      `${user.name} (${user.matricule || user.role})${reason ? ` — ${reason}` : ''}`
    );
    saveDatabase();
    res.json({
      user: sanitizeUserForAdmin(user),
      securityAlerts: computeSecurityAlerts(),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/users/:id/activate', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user || user.role === 'ADMIN') {
      res.status(400).json({ error: 'Action impossible sur cet utilisateur.' });
      return;
    }
    user.suspended = false;
    const now = new Date();
    const days = db.subscriptionConfig.durationDays || 30;
    if (user.providerId) {
      const prov = db.providers.find((p) => p.id === user.providerId);
      if (prov) {
        prov.subscriptionStatus = 'ACTIF';
        prov.subscriptionStartAt = now.toISOString();
        prov.subscriptionEndAt = new Date(now.getTime() + days * 86400000).toISOString();
        prov.verified = true;
      }
    }
    if (user.jobMatricule) {
      user.jobStatus = 'ACTIF';
      for (const appItem of db.applications) {
        if (appItem.candidateUserId === user.id || appItem.matricule === user.jobMatricule) {
          appItem.paymentStatus = 'ACTIF';
        }
      }
    }
    addAdminLog('Activation Profil par Administrateur NAYOpro', `${user.name} (${user.matricule || user.jobMatricule || user.role})`);
    saveDatabase();
    res.json({
      user: sanitizeUserForAdmin(user),
      securityAlerts: computeSecurityAlerts(),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  function computeFounderEndDate(baseMs: number, durationKey: string, sign: 1 | -1 = 1): { endMs: number; label: string } {
    const key = durationKey.toUpperCase() as FounderDurationKey | '1_WEEK';
    const DAY = 86400000;
    let deltaMs = 30 * DAY;
    let label = '1 mois';
    if (key === '5_DAYS') { deltaMs = 5 * DAY; label = '5 jours'; }
    else if (key === '7_DAYS' || key === '1_WEEK') { deltaMs = 7 * DAY; label = '7 jours'; }
    else if (key === '2_WEEKS') { deltaMs = 14 * DAY; label = '2 semaines'; }
    else if (key === '3_WEEKS') { deltaMs = 21 * DAY; label = '3 semaines'; }
    else if (key === '4_WEEKS') { deltaMs = 28 * DAY; label = '4 semaines'; }
    else if (key === '1_MONTH') { deltaMs = 30 * DAY; label = '1 mois'; }
    else if (key === '2_MONTHS') { deltaMs = 60 * DAY; label = '2 mois'; }
    else if (key === '3_MONTHS') { deltaMs = 90 * DAY; label = '3 mois'; }
    else if (key === '4_MONTHS') { deltaMs = 120 * DAY; label = '4 mois'; }
    else if (key === '1_YEAR') { deltaMs = 365 * DAY; label = '1 an'; }
    return { endMs: baseMs + sign * deltaMs, label };
  }

  // Activation abonnement Fondateur (10 durées + PROLONGER / RACCOURCIR / DÉSACTIVER) + Blocage Définitif Téléphone
  app.post('/api/admin/members/:id/activate-plan', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user || user.role === 'ADMIN') {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }
    const actionRaw = sanitizeText(req.body?.action, 20).toUpperCase() || 'ACTIVER';
    const durationRaw = sanitizeText(req.body?.duration, 20).toUpperCase() || '1_MONTH';
    const startDateInput = sanitizeText(req.body?.startDate, 30);
    const nowMs = Date.now();
    let provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;

    if (actionRaw === 'DESACTIVER') {
      if (provider) {
        provider.subscriptionStatus = 'INACTIF';
        provider.dispoNow = false;
      }
      if (user.jobMatricule) {
        user.jobStatus = 'EN ATTENTE';
        for (const appItem of db.applications) {
          if (appItem.candidateUserId === user.id || appItem.matricule === user.jobMatricule) {
            appItem.paymentStatus = 'EN ATTENTE';
          }
        }
      }
      addAdminLog('Désactivation immédiate Membre', `${user.name} (${user.matricule || user.role})`);
      saveDatabase();
      res.json({ user: sanitizeUserForAdmin(user), provider, stats: computePlatformStats(), logs: db.adminLogs });
      return;
    }

    user.suspended = false;
    let startMs = startDateInput && Number.isFinite(Date.parse(startDateInput)) ? Date.parse(startDateInput) : nowMs;
    let endMs = nowMs + 30 * 86400000;
    let label = '1 mois';

    if (actionRaw === 'PROLONGER') {
      const currentEnd = provider?.subscriptionEndAt ? Date.parse(provider.subscriptionEndAt) : nowMs;
      const base = Number.isFinite(currentEnd) && currentEnd > nowMs ? currentEnd : nowMs;
      const calc = computeFounderEndDate(base, durationRaw, 1);
      endMs = calc.endMs;
      label = calc.label;
      if (provider?.subscriptionStartAt && Number.isFinite(Date.parse(provider.subscriptionStartAt))) {
        startMs = Date.parse(provider.subscriptionStartAt);
      }
    } else if (actionRaw === 'RACCOURCIR') {
      const currentEnd = provider?.subscriptionEndAt ? Date.parse(provider.subscriptionEndAt) : nowMs + 7 * 86400000;
      const calc = computeFounderEndDate(Number.isFinite(currentEnd) ? currentEnd : nowMs, durationRaw, -1);
      endMs = Math.max(nowMs + 3600000, calc.endMs);
      label = calc.label;
      if (provider?.subscriptionStartAt && Number.isFinite(Date.parse(provider.subscriptionStartAt))) {
        startMs = Date.parse(provider.subscriptionStartAt);
      }
    } else {
      const calc = computeFounderEndDate(startMs, durationRaw, 1);
      endMs = calc.endMs;
      label = calc.label;
    }

    const startIso = new Date(startMs).toISOString();
    const endIso = new Date(endMs).toISOString();

    if (provider) {
      provider.subscriptionStatus = 'ACTIF';
      provider.subscriptionStartAt = startIso;
      provider.subscriptionEndAt = endIso;
      provider.verified = true;
    }
    if (user.jobMatricule) {
      user.jobStatus = 'ACTIF';
      for (const appItem of db.applications) {
        if (appItem.candidateUserId === user.id || appItem.matricule === user.jobMatricule) {
          appItem.paymentStatus = 'ACTIF';
        }
      }
    }

    const verb = actionRaw === 'PROLONGER' ? 'Prolongation' : actionRaw === 'RACCOURCIR' ? 'Raccourcissement' : 'Activation';
    addAdminLog(`${verb} Abonnement (${label})`, `${user.name} (${user.matricule || user.role})`);
    recordTraceability({
      category: 'ABONNEMENT',
      actorName: 'Administrateur NAYOpro',
      actorMatricule: 'ADMIN-NAYO',
      targetName: user.name,
      targetMatricule: user.matricule || user.jobMatricule,
      summary: `${verb} compte ${user.matricule || user.name} — durée ${label} (jusqu'au ${endIso.slice(0, 10)}).`,
      refCode: user.matricule,
    });
    saveDatabase();
    res.json({
      user: sanitizeUserForAdmin(user),
      provider,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/members/:id/validate-payment', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user || user.role === 'ADMIN') {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }
    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    const operatorRaw = (sanitizeText(req.body?.operator, 40) || 'M-Pesa') as PaymentOperator;
    const amountCdf = Math.max(0, Math.round(Number(req.body?.amountCdf) || db.subscriptionConfig.monthlyPriceCdf || 25000));
    const currencyRaw = sanitizeText(req.body?.currency, 10).toUpperCase();
    const currency: CurrencyCode = currencyRaw === 'USD' ? 'USD' : currencyRaw === 'EUR' ? 'EUR' : 'CDF';
    const transactionRef = sanitizeText(req.body?.transactionRef, 80) || `ADMIN-VAL-${Date.now().toString().slice(-6)}`;
    const proofImageName = sanitizeText(req.body?.proofImageName, 120) || undefined;
    const proofDataUrl = isSafeAttachmentDataUrl(req.body?.proofDataUrl);
    const nowIso = new Date().toISOString();

    for (const p of db.payments) {
      if ((provider && p.providerId === provider.id) && p.status === 'En attente') {
        p.status = 'Validé';
        p.validatedAt = nowIso;
      }
    }

    const payment: SubscriptionPayment = {
      id: `pay-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      providerId: provider?.id || user.id,
      providerName: provider?.name || user.name,
      accountType: user.role === 'ENTREPRISE' ? 'ENTREPRISE' : user.role === 'PRESTATAIRE' ? 'PRESTATAIRE' : 'CLIENT',
      accountCategory: (provider?.accountCategory || 'EXPERT') as AccountCategory,
      operator: operatorRaw,
      amountCdf,
      currency,
      paidAmount: convertFromCdf(amountCdf, currency, db.exchangeRates),
      transactionRef,
      proofImageName,
      proofDataUrl,
      status: 'Validé' as const,
      receiptCode: `NAYO-REC-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      createdAt: sanitizeText(req.body?.paidAt, 40) || nowIso,
      validatedAt: nowIso,
    };
    db.payments.unshift(payment);
    addAdminLog('Validation Paiement Administrateur', `${user.name} — ${operatorRaw} (${amountCdf.toLocaleString('fr-FR')} CDF)`);
    saveDatabase();
    res.status(201).json({
      payment,
      payments: db.payments,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/payments/:id/decision', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const payment = db.payments.find((p) => p.id === req.params.id);
    if (!payment) {
      res.status(404).json({ error: 'Paiement / capture introuvable.' });
      return;
    }
    const decision = sanitizeText(req.body?.decision, 20).toUpperCase() === 'REFUSER' ? 'REFUSER' : 'VALIDER';
    const reason = sanitizeText(req.body?.reason, 220) || 'Capture non conforme ou illisible.';
    const provider = db.providers.find((p) => p.id === payment.providerId) || null;
    const nowIso = new Date().toISOString();

    if (decision === 'VALIDER') {
      payment.status = 'Validé';
      payment.validatedAt = nowIso;
      payment.rejectionReason = undefined;
      payment.verificationStatus = 'CORRECT';
      const catCode: SubscriptionCategoryCode = (payment.categoryCode as SubscriptionCategoryCode) || 'C';
      const catMeta = SUBSCRIPTION_CATEGORIES[catCode] || SUBSCRIPTION_CATEGORIES.C;
      const days = payment.durationDays || catMeta.durationDays || 30;
      const endIso = new Date(Date.now() + days * 86400000).toISOString();
      payment.expiresAt = endIso;
      payment.durationDays = days;
      payment.categoryCode = catCode;
      payment.categoryLabel = payment.categoryLabel || catMeta.shortLabel;

      if (provider) {
        provider.subscriptionStatus = 'ACTIF';
        provider.subscriptionCategory = catCode;
        provider.subscriptionStartAt = nowIso;
        provider.subscriptionEndAt = endIso;
        provider.subscriptionRejectionReason = undefined;
        provider.verified = true;
        provider.dispoNow = true;
      }
      addAdminLog(
        'Validation Capture Abonnement (1 clic)',
        `${payment.providerName} — ${payment.amountCdf.toLocaleString('fr-FR')} CDF [${catMeta.shortLabel}] (Réf: ${payment.transactionRef})`
      );
      recordTraceability({
        category: 'ABONNEMENT',
        actorName: 'Administrateur NAYOpro',
        actorMatricule: 'ADMIN-NAYO',
        targetName: payment.providerName,
        targetMatricule: provider?.matricule,
        summary: `Capture validée en 1 clic (${payment.amountCdf} CDF, ${catMeta.shortLabel}, Réf ${payment.transactionRef}) — profil ACTIF à la seconde près jusqu'au ${formatDateTimeExactCongo(endIso)}.`,
        refCode: payment.receiptCode,
      });
    } else {
      payment.status = 'Rejeté';
      payment.rejectionReason = reason;
      payment.verificationStatus = 'REJETÉE';
      if (provider && provider.subscriptionStatus !== 'ACTIF') {
        provider.subscriptionStatus = 'INACTIF';
        provider.subscriptionRejectionReason = reason;
      }
      addAdminLog('Refus Capture Abonnement', `${payment.providerName} (${payment.transactionRef}) — ${reason}`);
      recordTraceability({
        category: 'ABONNEMENT',
        actorName: 'Administrateur NAYOpro',
        actorMatricule: 'ADMIN-NAYO',
        targetName: payment.providerName,
        targetMatricule: provider?.matricule,
        summary: `Capture refusée (${payment.transactionRef}) : ${reason}`,
        refCode: payment.receiptCode,
      });
    }

    saveDatabase();
    res.json({
      payment,
      payments: db.payments,
      provider,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  // OUTIL ADMIN : VÉRIFIER UNE RÉFÉRENCE (Point 10)
  app.post('/api/admin/verify-reference', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const queryRef = sanitizeText(req.body?.reference, 100);
    const normKey = normalizeRefKey(queryRef);

    if (!normKey || normKey.length < 4) {
      res.status(400).json({ error: 'Référence trop courte pour être vérifiée.' });
      return;
    }

    // Check in payments
    const existingPayment = db.payments.find((p) => normalizeRefKey(p.transactionRef) === normKey);
    // Check in blocked attempts
    const blocked = (db.blockedAttempts || []).find((b) => normalizeRefKey(b.transactionRef) === normKey);

    if (existingPayment) {
      res.json({
        exists: true,
        status: existingPayment.status,
        payment: existingPayment,
        providerName: existingPayment.providerName,
        validatedAt: existingPayment.validatedAt || existingPayment.createdAt,
        amountCdf: existingPayment.amountCdf,
        operator: existingPayment.operator,
        categoryLabel: existingPayment.categoryLabel || `Catégorie ${existingPayment.categoryCode || 'C'}`,
        blocked: false,
        message: `RÉFÉRENCE UTILISÉE par ${existingPayment.providerName} (${existingPayment.operator}) pour ${existingPayment.amountCdf.toLocaleString('fr-FR')} CDF le ${formatDateTimeExactCongo(existingPayment.validatedAt || existingPayment.createdAt)}. Statut: ${existingPayment.status}.`,
      });
      return;
    }

    if (blocked) {
      res.json({
        exists: true,
        status: 'BLOQUÉE',
        attempt: blocked,
        providerName: blocked.userName,
        validatedAt: blocked.createdAt,
        amountCdf: blocked.paidAmountCdf || 0,
        operator: blocked.operator,
        blocked: true,
        message: `RÉFÉRENCE DÉJÀ ASSOCIÉE À UNE TENTATIVE BLOQUÉE par ${blocked.userName} (${blocked.userPhone}) : ${blocked.detail}.`,
      });
      return;
    }

    res.json({
      exists: false,
      blocked: false,
      reference: queryRef,
      message: 'RÉFÉRENCE JAMAIS UTILISÉE. Vous pouvez valider cette transaction en toute sécurité.',
    });
  });

  // OUTIL ADMIN : CRÉER UN COMPTE POUR LUI & ACTIVER SON COMPTE (Point 14)
  app.post('/api/admin/members/create-and-activate', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const name = sanitizeText(req.body?.name, 100);
    const phone = sanitizeText(req.body?.phone, 40);
    const normPhone = normalizeKinshasaPhone(phone);
    const roleRaw = sanitizeText(req.body?.role, 30).toUpperCase();
    const role: UserRole = roleRaw === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE';
    const accountCatRaw = sanitizeText(req.body?.accountCategory, 30).toUpperCase();
    const accountCategory: AccountCategory =
      accountCatRaw === 'ENTREPRISE' ? 'ENTREPRISE' :
      accountCatRaw === 'FOURNISSEUR' ? 'FOURNISSEUR' :
      accountCatRaw === 'VENDEUR' ? 'VENDEUR' : 'EXPERT';
    const profession = sanitizeText(req.body?.profession, 100) || (accountCategory === 'EXPERT' ? 'Expert Polyvalent' : accountCategory);
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || 'Gombe';

    const catCodeRaw = sanitizeText(req.body?.categoryCode, 10).toUpperCase();
    const catCode: SubscriptionCategoryCode = catCodeRaw === 'A' || catCodeRaw === 'B' ? catCodeRaw : 'C';
    const catMeta = SUBSCRIPTION_CATEGORIES[catCode] || SUBSCRIPTION_CATEGORIES.C;
    const operator = (sanitizeText(req.body?.operator, 40) || 'M-Pesa') as PaymentOperator;
    const resolvedConfig = resolveSubscriptionConfig(db.subscriptionConfig);
    const amountCdf = Number(req.body?.amountCdf) > 0
      ? Math.round(Number(req.body.amountCdf))
      : getSubscriptionPriceForCategory(resolvedConfig, accountCategory, null, catCode);
    const transactionRef = sanitizeText(req.body?.transactionRef, 100) || `ADMIN-ACT-${Date.now().toString(36).toUpperCase()}`;

    if (!name || normPhone.length < 8) {
      res.status(400).json({ error: 'Nom et numéro de téléphone valides requis.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const days = catMeta.durationDays;
    const endIso = new Date(Date.now() + days * 86400000).toISOString();
    const prefix =
      accountCategory === 'ENTREPRISE'
        ? 'EN'
        : accountCategory === 'FOURNISSEUR'
          ? 'FO'
          : accountCategory === 'VENDEUR'
            ? 'VD'
            : 'EX';

    // Check if user already exists
    let targetUser = db.users.find((u) => normalizeKinshasaPhone(u.phone) === normPhone);
    let targetProvider = targetUser?.providerId
      ? db.providers.find((p) => p.id === targetUser?.providerId)
      : undefined;

    if (!targetUser) {
      const matricule = generateNextMatricule(prefix);
      targetUser = {
        id: `usr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        email: '',
        phone,
        name,
        role,
        matricule,
        province,
        commune,
        suspended: false,
        whatsappVerified: true,
        conditionsAccepted: true,
        conditionsAcceptedAt: nowIso,
        passwordHash: hashPassword('123456'),
        secretCodeHash: hashPassword('1234'),
        secretCodeEnc: encryptSecretCode('1234'),
        hasSecretCode: true,
        createdAt: nowIso,
      };
      db.users.push(targetUser);
    } else {
      targetUser.name = name;
      targetUser.role = role;
      targetUser.province = province;
      targetUser.commune = commune;
      targetUser.suspended = false;
    }

    if (!targetProvider) {
      targetProvider = {
        id: `prv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userId: targetUser.id,
        accountType: role === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE',
        accountCategory,
        name: targetUser.name,
        phone: targetUser.phone,
        email: targetUser.email || '',
        matricule: targetUser.matricule || generateNextMatricule(prefix),
        profession,
        departmentId: 'dept-01',
        province,
        commune,
        zones: [commune],
        priceCdf: null,
        priceLabel: 'Sur devis',
        description: `${profession} à ${commune}, ${province}`,
        verified: true,
        dispoNow: true,
        idVerified: true,
        whatsappVerified: true,
        availability: 'Disponible',
        rating: 5.0,
        reviewCount: 1,
        viewsCount: 0,
        requestsCount: 0,
        declaredRevenueCdf: 0,
        avatarKey: accountCategory.toLowerCase(),
        realizations: [],
        subscriptionStatus: 'ACTIF',
        subscriptionCategory: catCode,
        subscriptionStartAt: nowIso,
        subscriptionEndAt: endIso,
        createdAt: nowIso,
      };
      db.providers.push(targetProvider);
      targetUser.providerId = targetProvider.id;
    } else {
      targetProvider.accountCategory = accountCategory;
      targetProvider.profession = profession;
      targetProvider.province = province;
      targetProvider.commune = commune;
      targetProvider.subscriptionStatus = 'ACTIF';
      targetProvider.subscriptionCategory = catCode;
      targetProvider.subscriptionStartAt = nowIso;
      targetProvider.subscriptionEndAt = endIso;
      targetProvider.subscriptionRejectionReason = undefined;
      targetProvider.verified = true;
      targetProvider.dispoNow = true;
    }

    const payment: SubscriptionPayment = {
      id: `pay-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      userId: targetUser.id,
      providerId: targetProvider.id,
      providerName: targetProvider.name,
      accountType: targetUser.role === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE',
      accountCategory,
      operator,
      amountCdf,
      currency: 'CDF',
      paidAmount: amountCdf,
      transactionRef,
      status: 'Validé',
      receiptCode: `NAYO-ACT-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      createdAt: nowIso,
      validatedAt: nowIso,
      categoryCode: catCode,
      categoryLabel: catMeta.shortLabel,
      durationDays: days,
      expiresAt: endIso,
      verificationStatus: 'CORRECT',
    };
    db.payments.unshift(payment);

    addAdminLog(
      'Création & Activation Membre Directe',
      `${targetUser.name} (${targetUser.phone}) — ${catMeta.shortLabel} (${amountCdf.toLocaleString('fr-FR')} CDF) jusqu'au ${formatDateTimeExactCongo(endIso)}`
    );
    recordTraceability({
      category: 'ABONNEMENT',
      actorName: 'Administrateur NAYOpro',
      actorMatricule: 'ADMIN-NAYO',
      targetName: targetUser.name,
      targetMatricule: targetUser.matricule,
      summary: `Compte créé et activé en direct par l'Admin. ${catMeta.shortLabel} (${amountCdf.toLocaleString('fr-FR')} CDF, Réf ${transactionRef}). Actif jusqu'au ${formatDateTimeExactCongo(endIso)}.`,
      refCode: payment.receiptCode,
    });

    saveDatabase();
    res.status(201).json({
      user: sanitizeUserForAdmin(targetUser),
      provider: targetProvider,
      payment,
      payments: db.payments,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  // GESTION DU JOURNAL DES TENTATIVES BLOQUÉES (Point 11)
  app.patch('/api/admin/blocked-attempts/:id/review', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    if (!Array.isArray(db.blockedAttempts)) db.blockedAttempts = [];
    const attempt = db.blockedAttempts.find((a) => a.id === req.params.id);
    if (!attempt) {
      res.status(404).json({ error: 'Tentative bloquée introuvable.' });
      return;
    }
    attempt.reviewed = true;
    addAdminLog('Tentative Bloquée Marquée Traitée', `${attempt.userName} (${attempt.transactionRef})`);
    saveDatabase();
    res.json({ attempt, blockedAttempts: db.blockedAttempts, logs: db.adminLogs });
  });

  app.post('/api/admin/users/:id/permanent-block', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user || user.role === 'ADMIN') {
      res.status(400).json({ error: 'Action impossible sur cet utilisateur.' });
      return;
    }
    const reason = sanitizeText(req.body?.reason, 200) || 'Blocage définitif par Administrateur NAYOpro';
    user.suspended = true;
    invalidateUserSessions(user);
    const normPhone = normalizeKinshasaPhone(user.phone);
    if (!Array.isArray(db.blockedPhones)) db.blockedPhones = [];
    if (normPhone.length >= 8 && !db.blockedPhones.includes(normPhone)) {
      db.blockedPhones.unshift(normPhone);
    }
    if (user.providerId) {
      const prov = db.providers.find((p) => p.id === user.providerId);
      if (prov) {
        prov.subscriptionStatus = 'SUSPENDU';
        prov.dispoNow = false;
      }
      for (const ad of db.billboardAds) {
        if (ad.providerId === user.providerId || ad.linkedUserId === user.id) {
          ad.status = 'SUSPENDUE';
        }
      }
    }
    addAdminLog('Blocage Définitif Téléphone & Compte', `${user.name} (${user.phone}) — ${reason}`);
    recordTraceability({
      category: 'BLOCAGE',
      actorName: 'Administrateur NAYOpro',
      actorMatricule: 'ADMIN-NAYO',
      targetName: user.name,
      targetMatricule: user.matricule,
      summary: `Blocage définitif compte & numéro ${user.phone} : ${reason}`,
      refCode: user.matricule,
    });
    saveDatabase();
    res.json({
      user: sanitizeUserForAdmin(user),
      blockedPhones: db.blockedPhones,
      securityAlerts: computeSecurityAlerts(),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  async function resolveNonAdminMemberOrImportFromFirestore(
    db: DatabaseState,
    rawIdentifier: string
  ): Promise<{
    user: StoredUser | null;
    firestoreMatch: Awaited<ReturnType<typeof lookupFirestoreUserForLogin>>;
    source: 'local' | 'firestore' | 'none';
  }> {
    const cleanRaw = rawIdentifier.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    const normUpper = normalizeCodeLoginId(cleanRaw);
    const normLower = cleanRaw.toLowerCase();
    const normPhone = normalizeKinshasaPhone(cleanRaw);
    const founderEmail = getEffectiveFounderEmail(db).toLowerCase();

    const isProtectedAdmin = (u?: { role?: string; email?: string; id?: string } | null) =>
      Boolean(
        u &&
          (u.role === 'ADMIN' ||
            u.id === 'usr-admin-owner' ||
            (u.email || '').trim().toLowerCase() === founderEmail)
      );

    let localUser =
      db.users.find(
        (u) =>
          !isProtectedAdmin(u) &&
          (u.id === cleanRaw ||
            (u.matricule && normalizeCodeLoginId(u.matricule) === normUpper) ||
            (u.jobMatricule && normalizeCodeLoginId(u.jobMatricule) === normUpper) ||
            (u.email && cleanRaw.includes('@') && u.email.toLowerCase() === normLower) ||
            (normPhone.length >= 8 && u.phone && normalizeKinshasaPhone(u.phone) === normPhone))
      ) || null;

    const fsUser = await lookupFirestoreUserForLogin(cleanRaw);
    if (fsUser && fsUser.email.toLowerCase() === founderEmail) {
      return { user: null, firestoreMatch: null, source: 'none' };
    }

    if (!localUser && fsUser) {
      const existingById = db.users.find((u) => u.id === fsUser.id);
      if (existingById && isProtectedAdmin(existingById)) {
        return { user: null, firestoreMatch: null, source: 'none' };
      }
      const nowIso = new Date().toISOString();
      const initialCode = /^\d{4}$/.test(fsUser.codeSecret) ? fsUser.codeSecret : '1234';
      const imported: StoredUser = existingById || {
        id: fsUser.id,
        role: fsUser.role,
        name: fsUser.name,
        email: fsUser.email,
        phone: fsUser.phone,
        whatsappVerified: false,
        hasSecretCode: true,
        conditionsAccepted: true,
        conditionsAcceptedAt: nowIso,
        province: fsUser.province,
        commune: fsUser.commune,
        currentProvince: fsUser.province,
        currentCommune: fsUser.commune,
        avatarDataUrl: fsUser.avatarDataUrl,
        companyLogoDataUrl: fsUser.companyLogoDataUrl,
        matricule: normalizeCodeLoginId(fsUser.matricule || normUpper),
        suspended: fsUser.suspended,
        lastActiveAt: nowIso,
        createdAt: nowIso,
        passwordHash: hashPassword(initialCode),
        secretCodeHash: hashPassword(initialCode),
        secretCodeEnc: encryptSecretCode(initialCode),
        sessionVersion: 1,
      };
      if (!existingById) {
        db.users.unshift(imported);
        saveDatabase();
      }
      return { user: imported, firestoreMatch: fsUser, source: 'firestore' };
    }

    return {
      user: localUser,
      firestoreMatch: fsUser,
      source: localUser ? 'local' : 'none',
    };
  }

  app.post('/api/admin/members/test-account/unblock', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const db = getDb();
    const rawIdentifier = sanitizeText(req.body?.identifier || req.body?.matricule, 160);
    if (!rawIdentifier) {
      res.status(400).json({ error: 'Entrez le Matricule, téléphone ou email du compte test à débloquer.' });
      return;
    }

    const founderEmail = getEffectiveFounderEmail(db).toLowerCase();
    if (rawIdentifier.trim().toLowerCase() === founderEmail) {
      res.status(403).json({ error: 'Le compte Fondateur principal est protégé et ne peut pas être modifié ici.' });
      return;
    }

    const resolved = await resolveNonAdminMemberOrImportFromFirestore(db, rawIdentifier);
    const user = resolved.user;
    if (!user || user.role === 'ADMIN') {
      res.status(404).json({ error: `Compte test introuvable pour « ${normalizeCodeLoginId(rawIdentifier) || rawIdentifier} ».` });
      return;
    }

    user.suspended = false;
    user.inactiveCleanedAt = undefined;
    if (!user.secretCodeHash && resolved.firestoreMatch?.codeSecret && /^\d{4}$/.test(resolved.firestoreMatch.codeSecret)) {
      user.secretCodeHash = hashPassword(resolved.firestoreMatch.codeSecret);
      user.secretCodeEnc = encryptSecretCode(resolved.firestoreMatch.codeSecret);
      user.hasSecretCode = true;
    }

    const normPhone = normalizeKinshasaPhone(user.phone);
    if (Array.isArray(db.blockedPhones) && normPhone.length >= 8) {
      db.blockedPhones = db.blockedPhones.filter((p) => normalizeKinshasaPhone(p) !== normPhone);
    }

    if (user.providerId) {
      const prov = db.providers.find((p) => p.id === user.providerId);
      if (prov && prov.subscriptionStatus === 'SUSPENDU') {
        const hasValidSub = prov.subscriptionEndAt && Date.parse(prov.subscriptionEndAt) > Date.now();
        prov.subscriptionStatus = hasValidSub ? 'ACTIF' : 'EN ATTENTE';
      }
    }

    clearCodeLoginFailuresForUser({ rawIdentifier, user });
    if (normPhone.length >= 8) {
      clearAuthFailures(`login::${normPhone}`);
    }

    const exactMatricule = normalizeCodeLoginId(user.matricule || user.jobMatricule || rawIdentifier);
    addAdminLog('Déblocage Compte Test', `${user.name} (${exactMatricule || user.email || user.id})`);
    saveDatabase();

    res.json({
      ok: true,
      found: true,
      unblocked: true,
      failureCount: 0,
      attemptsRemaining: CODE_MAX_FAILURES,
      exactMatricule,
      source: resolved.source,
      user: sanitizeUserForAdmin(user),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/members/test-account/inspect-secret', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const db = getDb();
    const rawIdentifier = sanitizeText(req.body?.identifier || req.body?.matricule, 160);
    if (!rawIdentifier) {
      res.status(400).json({ error: 'Entrez le Matricule, téléphone ou email du compte test.' });
      return;
    }

    const founderEmail = getEffectiveFounderEmail(db).toLowerCase();
    if (rawIdentifier.trim().toLowerCase() === founderEmail) {
      res.status(403).json({ error: 'Accès refusé pour le compte Fondateur principal.' });
      return;
    }

    const resolved = await resolveNonAdminMemberOrImportFromFirestore(db, rawIdentifier);
    const user = resolved.user;
    if (!user || user.role === 'ADMIN') {
      res.status(404).json({ error: `Compte introuvable dans la base et Firestore pour « ${normalizeCodeLoginId(rawIdentifier) || rawIdentifier} ».` });
      return;
    }

    const localVisibleCode = decryptSecretCode(user.secretCodeEnc) || '';
    const firestoreCode =
      resolved.firestoreMatch?.codeSecret && /^\d{4}$/.test(resolved.firestoreMatch.codeSecret)
        ? resolved.firestoreMatch.codeSecret
        : '';
    const effectiveSecretCode = localVisibleCode || firestoreCode;
    if (!user.secretCodeEnc && firestoreCode) {
      user.secretCodeHash = hashPassword(firestoreCode);
      user.secretCodeEnc = encryptSecretCode(firestoreCode);
      user.hasSecretCode = true;
      saveDatabase();
    }

    const failureStats = getCodeLoginFailureStatsForUser({ rawIdentifier, user });
    const exactMatricule = normalizeCodeLoginId(user.matricule || user.jobMatricule || resolved.firestoreMatch?.matricule || rawIdentifier);

    res.json({
      found: true,
      userId: user.id,
      name: user.name,
      exactMatricule,
      email: user.email || resolved.firestoreMatch?.email || '',
      phone: user.phone || resolved.firestoreMatch?.phone || '',
      status: user.suspended ? 'BLOQUÉ' : resolved.firestoreMatch ? 'ACTIF / FIRESTORE' : 'ACTIF',
      suspended: Boolean(user.suspended),
      secretCode: effectiveSecretCode,
      failureCount: failureStats.failureCount,
      locked: failureStats.locked,
      attemptsRemaining: failureStats.attemptsRemaining,
      source: resolved.firestoreMatch ? 'firestore+serveur' : 'serveur',
      user: sanitizeUserForAdmin(user),
    });
  });

  app.post('/api/admin/members/:id/reset-code', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const db = getDb();
    const resolved = await resolveNonAdminMemberOrImportFromFirestore(db, req.params.id);
    const user = resolved.user;
    if (!user || user.role === 'ADMIN') {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }
    const requested = sanitizeText(req.body?.newCode, 10).replace(/\s+/g, '');
    const newCode = /^\d{4}$/.test(requested) ? requested : String(crypto.randomInt(1000, 10000));
    user.secretCodeHash = hashPassword(newCode);
    user.secretCodeEnc = encryptSecretCode(newCode);
    user.hasSecretCode = true;
    user.suspended = false;
    user.inactiveCleanedAt = undefined;
    invalidateUserSessions(user);
    clearCodeLoginFailuresForUser({ rawIdentifier: req.params.id, user });
    const exactMatricule = normalizeCodeLoginId(user.matricule || user.jobMatricule || req.params.id);
    addAdminLog('Réinitialisation Code Secret Membre', `${user.name} (${exactMatricule || user.phone})`);
    saveDatabase();
    res.json({
      user: sanitizeUserForAdmin(user),
      newCode,
      exactMatricule,
      failureCount: 0,
      attemptsRemaining: CODE_MAX_FAILURES,
      logs: db.adminLogs,
    });
  });

  app.get('/api/admin/members/:id/dossier', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }
    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    const quotes = db.quotes.filter((q) => q.clientId === user.id || (provider && q.providerId === provider.id));
    const invoices = (db.invoices || []).filter((inv) => inv.clientId === user.id || (provider && inv.providerId === provider.id));
    const conversations = db.conversations.filter((c) => c.clientUserId === user.id || c.partnerUserId === user.id);
    const ads = resolveBillboardAds(db, false).filter(
      (a) => a.linkedUserId === user.id || (provider && a.providerId === provider.id)
    );
    const reviews = provider ? db.reviews.filter((r) => r.providerId === provider.id) : db.reviews.filter((r) => r.clientId === user.id);
    const traceability = (db.traceabilityJournal || []).filter(
      (t) =>
        t.actorUserId === user.id ||
        (user.matricule && (t.actorMatricule === user.matricule || t.targetMatricule === user.matricule))
    );
    res.json({
      user: sanitizeUserForAdmin(user),
      provider,
      quotes,
      invoices,
      conversations,
      ads,
      reviews,
      traceability,
    });
  });

  // ADMIN DEVIS & FACTURES & PRODUITS & ESPACE RÉPONSE & PARAMÈTRES SITE
  app.post('/api/admin/quotes', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const clientId = sanitizeText(req.body?.clientId, 80);
    const providerId = sanitizeText(req.body?.providerId, 80);
    const client = db.users.find((u) => u.id === clientId);
    const provider = db.providers.find((p) => p.id === providerId);
    const service = sanitizeText(req.body?.service, 140);
    const details = sanitizeText(req.body?.details, 600);
    const budgetCdf = sanitizeText(req.body?.budgetCdf, 60) || 'À discuter';
    const province = sanitizeText(req.body?.province, 60) || client?.province || provider?.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || client?.commune || provider?.commune || 'Gombe';
    if (!service || !details) {
      res.status(400).json({ error: 'Service et détails requis pour créer le devis.' });
      return;
    }
    const quoteNumber = generateNextMatricule('DEV');
    const quote: QuoteRequest = {
      id: `qt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      quoteNumber,
      clientId: client?.id || 'admin-direct',
      clientName: client?.name || sanitizeText(req.body?.clientName, 80) || 'Client NAYOpro',
      clientMatricule: client?.matricule || 'NAYO-CL-ADMIN',
      clientPhone: client?.phone || sanitizeText(req.body?.clientPhone, 40) || ADMIN_SUPPORT_PHONE,
      providerId: provider?.id || 'admin-founder',
      providerName: provider?.name || 'Direction NAYOpro',
      providerMatricule: provider?.matricule || 'NAYO-PRO',
      service,
      province,
      commune,
      address: `${province} · ${commune}`,
      details,
      desiredDate: sanitizeText(req.body?.desiredDate, 30) || new Date().toISOString().slice(0, 10),
      budgetCdf,
      status: 'En attente',
      createdAt: new Date().toISOString(),
    };
    db.quotes.unshift(quote);
    addAdminLog('Création Devis Administrateur', `${quoteNumber} — ${service}`);
    saveDatabase();
    res.status(201).json({ quote, quotes: db.quotes, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.patch('/api/admin/quotes/:id/archive', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const quote = db.quotes.find((q) => q.id === req.params.id);
    if (!quote) {
      res.status(404).json({ error: 'Devis introuvable.' });
      return;
    }
    quote.archived = typeof req.body?.archived === 'boolean' ? req.body.archived : !quote.archived;
    addAdminLog(quote.archived ? 'Archivage Devis' : 'Désarchivage Devis', quote.quoteNumber || quote.id);
    saveDatabase();
    res.json({ quote, quotes: db.quotes, logs: db.adminLogs });
  });

  app.post('/api/admin/quotes/:id/convert-invoice', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const quote = db.quotes.find((q) => q.id === req.params.id);
    if (!quote) {
      res.status(404).json({ error: 'Devis introuvable.' });
      return;
    }
    if (quote.invoiceId) {
      const existing = (db.invoices || []).find((inv) => inv.id === quote.invoiceId);
      if (existing) {
        res.json({ quote, invoice: existing, invoices: db.invoices, quotes: db.quotes, stats: computePlatformStats(), logs: db.adminLogs });
        return;
      }
    }
    const client = db.users.find((u) => u.id === quote.clientId);
    const provider = db.providers.find((p) => p.id === quote.providerId);
    const quantity = Math.max(1, Number(req.body?.quantity) || quote.proposal?.quantity || 1);
    const parsedBudget = Number(String(quote.budgetCdf || '').replace(/[^\d]/g, '')) || 0;
    const explicitAmount = Number(req.body?.amountCdf);
    const amountCdf = Math.round(
      Number.isFinite(explicitAmount) && explicitAmount > 0
        ? explicitAmount
        : quote.proposal?.totalCdf || parsedBudget || 50000
    );
    const unitPriceCdf = quote.proposal?.unitPriceCdf || Math.round(amountCdf / quantity);
    const paymentMethod = (sanitizeText(req.body?.paymentMethod, 40) || 'Cash') as InvoiceRecord['paymentMethod'];

    const invoiceNumber = generateNextMatricule('FAC');
    const invoice: InvoiceRecord = {
      id: `fac-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      invoiceNumber,
      quoteId: quote.id,
      clientId: quote.clientId,
      clientName: client?.name || quote.clientName || 'Client NAYOpro',
      clientMatricule: client?.matricule || quote.clientMatricule || 'NAYO-CL',
      clientPhone: client?.phone || quote.clientPhone || ADMIN_SUPPORT_PHONE,
      providerId: quote.providerId,
      providerName: provider?.name || quote.providerName || 'Direction NAYOpro',
      providerMatricule: provider?.matricule || quote.providerMatricule || 'NAYO-PRO',
      providerPhone: provider?.phone || ADMIN_SUPPORT_PHONE,
      service: quote.service,
      description: quote.proposal?.description || quote.details || quote.service,
      quantity,
      unitPriceCdf,
      amountCdf,
      currency: 'CDF',
      paymentMethod,
      tvaApplicable: false,
      beforePhotos: quote.photosDataUrls || [],
      afterPhotos: [],
      locked: true,
      disputeFlagged: false,
      archived: false,
      createdAt: new Date().toISOString(),
    };
    db.invoices.unshift(invoice);
    quote.invoiceId = invoice.id;
    quote.locked = true;
    quote.status = 'Acceptée';

    addAdminLog('Transformation Devis -> Facture 1-Clic', `${quote.quoteNumber || quote.id} -> ${invoiceNumber} (${amountCdf.toLocaleString('fr-FR')} CDF)`);
    recordTraceability({
      category: 'FACTURE',
      actorName: 'Administrateur NAYOpro',
      actorMatricule: 'ADMIN-NAYO',
      targetName: invoice.clientName,
      targetMatricule: invoice.clientMatricule,
      summary: `Devis ${quote.quoteNumber || quote.id} transformé en Facture ${invoiceNumber} (${amountCdf.toLocaleString('fr-FR')} CDF).`,
      refCode: invoiceNumber,
    });
    saveDatabase();
    res.status(201).json({ quote, invoice, invoices: db.invoices, quotes: db.quotes, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.post('/api/admin/invoices', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const clientId = sanitizeText(req.body?.clientId, 80);
    const providerId = sanitizeText(req.body?.providerId, 80);
    const client = db.users.find((u) => u.id === clientId);
    const provider = db.providers.find((p) => p.id === providerId);
    const service = sanitizeText(req.body?.service, 140);
    const description = sanitizeText(req.body?.description, 500) || service;
    const quantity = Math.max(1, Number(req.body?.quantity) || 1);
    const amountCdf = Math.round(Number(req.body?.amountCdf) || 0);
    const unitPriceCdf = Math.round(Number(req.body?.unitPriceCdf) || (amountCdf > 0 ? amountCdf / quantity : 0));
    const paymentMethod = (sanitizeText(req.body?.paymentMethod, 40) || 'Cash') as InvoiceRecord['paymentMethod'];
    if (!service || amountCdf <= 0) {
      res.status(400).json({ error: 'Service et montant en CDF valides requis.' });
      return;
    }
    const invoiceNumber = generateNextMatricule('FAC');
    const invoice: InvoiceRecord = {
      id: `fac-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      invoiceNumber,
      clientId: client?.id || 'admin-direct',
      clientName: client?.name || sanitizeText(req.body?.clientName, 80) || 'Client NAYOpro',
      clientMatricule: client?.matricule || 'NAYO-CL-ADMIN',
      clientPhone: client?.phone || sanitizeText(req.body?.clientPhone, 40) || ADMIN_SUPPORT_PHONE,
      providerId: provider?.id || 'admin-founder',
      providerName: provider?.name || 'NAYOpro Officiel',
      providerMatricule: provider?.matricule || 'NAYO-PRO',
      providerPhone: provider?.phone || ADMIN_SUPPORT_PHONE,
      service,
      description,
      quantity,
      unitPriceCdf,
      amountCdf,
      currency: 'CDF',
      paymentMethod,
      tvaApplicable: false,
      beforePhotos: [],
      afterPhotos: [],
      locked: true,
      disputeFlagged: false,
      archived: false,
      createdAt: new Date().toISOString(),
    };
    db.invoices.unshift(invoice);
    recordTraceability({
      category: 'FACTURE',
      actorName: 'Administrateur NAYOpro',
      actorMatricule: 'ADMIN-NAYO',
      targetName: invoice.clientName,
      targetMatricule: invoice.clientMatricule,
      summary: `Facture officielle ${invoiceNumber} créée par Administrateur (${amountCdf.toLocaleString('fr-FR')} CDF — TVA non applicable).`,
      refCode: invoiceNumber,
    });
    addAdminLog('Création Facture Officielle', `${invoiceNumber} (${amountCdf.toLocaleString('fr-FR')} CDF)`);
    saveDatabase();
    res.status(201).json({ invoice, invoices: db.invoices, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.patch('/api/admin/invoices/:id/archive', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const invoice = (db.invoices || []).find((inv) => inv.id === req.params.id);
    if (!invoice) {
      res.status(404).json({ error: 'Facture introuvable.' });
      return;
    }
    invoice.archived = typeof req.body?.archived === 'boolean' ? req.body.archived : !invoice.archived;
    addAdminLog(invoice.archived ? 'Archivage Facture' : 'Désarchivage Facture', invoice.invoiceNumber);
    saveDatabase();
    res.json({ invoice, invoices: db.invoices, logs: db.adminLogs });
  });

  // ADMIN COMMANDES MATÉRIAUX (NAYO-CMD-XXX)
  app.patch('/api/admin/material-orders/:id/status', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const order = (db.materialOrders || []).find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Commande matériaux introuvable.' });
      return;
    }
    const allowedStatuses: MaterialOrderStatus[] = ['EN ATTENTE', 'EN PRÉPARATION', 'EN LIVRAISON', 'LIVRÉE', 'ANNULÉE'];
    const rawStatus = sanitizeText(req.body?.status, 30).toUpperCase() as MaterialOrderStatus;
    if (!allowedStatuses.includes(rawStatus)) {
      res.status(400).json({ error: 'Statut commande invalide.' });
      return;
    }
    order.status = rawStatus;
    order.updatedAt = new Date().toISOString();
    order.whatsappAlertSentAt = order.updatedAt;
    order.whatsappAlertMessage = `Bonjour ${order.clientName}, votre commande NAYOpro ${order.orderNumber || order.id} (${order.quantity}x ${order.materialName} — ${order.totalCdf.toLocaleString('fr-FR')} CDF) est maintenant : ${rawStatus}.`;

    addAdminLog('Mise à jour Commande Matériaux', `${order.orderNumber || order.id} -> ${rawStatus}`);
    recordTraceability({
      category: 'DEVIS',
      actorName: 'Administrateur NAYOpro',
      actorMatricule: 'ADMIN-NAYO',
      targetName: order.clientName,
      targetMatricule: order.clientMatricule || order.orderNumber,
      province: order.province,
      commune: order.commune,
      summary: `Commande ${order.orderNumber || order.id} passée à ${rawStatus}.`,
      refCode: order.orderNumber || order.id,
    });
    saveDatabase();
    res.json({ order, materialOrders: db.materialOrders, stats: computePlatformStats(), logs: db.adminLogs });
  });

  // ADMIN LOCATION D'ENGINS (GRUE, BÉTONNIÈRE, CAMION BENNE, TRACTEUR, GROUPE ÉLECTROGÈNE)
  app.post('/api/admin/machinery', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const name = sanitizeText(req.body?.name, 120);
    const category = (sanitizeText(req.body?.category, 40) || 'Autre Engin') as MachineryItem['category'];
    const pricePerDayCdf = Math.round(Number(req.body?.pricePerDayCdf) || 0);
    const pricePerHourCdf = Math.round(Number(req.body?.pricePerHourCdf) || Math.round(pricePerDayCdf / 6));
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || 'Gombe';
    const description = sanitizeText(req.body?.description, 300) || undefined;
    const photoDataUrl = isSafeAttachmentDataUrl(req.body?.photoDataUrl);
    const operatorIncluded = Boolean(req.body?.operatorIncluded);
    if (!name || pricePerDayCdf <= 0) {
      res.status(400).json({ error: "Nom de l'engin et prix/jour en CDF requis." });
      return;
    }
    const item: MachineryItem = {
      id: `eng-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      name,
      category,
      pricePerDayCdf,
      pricePerHourCdf,
      province,
      commune,
      status: 'DISPO',
      description,
      photoDataUrl,
      operatorIncluded,
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(db.machineryFleet)) db.machineryFleet = [];
    db.machineryFleet.unshift(item);
    addAdminLog('Ajout Engin Flotte', `${name} (${pricePerDayCdf.toLocaleString('fr-FR')} CDF/j)`);
    saveDatabase();
    res.status(201).json({ machinery: item, machineryFleet: db.machineryFleet, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.patch('/api/admin/machinery/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const machine = (db.machineryFleet || []).find((m) => m.id === req.params.id);
    if (!machine) {
      res.status(404).json({ error: 'Engin introuvable.' });
      return;
    }
    if (typeof req.body?.name === 'string' && sanitizeText(req.body.name, 120)) machine.name = sanitizeText(req.body.name, 120);
    if (typeof req.body?.category === 'string' && sanitizeText(req.body.category, 40)) machine.category = sanitizeText(req.body.category, 40) as MachineryItem['category'];
    if (Number(req.body?.pricePerDayCdf) > 0) machine.pricePerDayCdf = Math.round(Number(req.body.pricePerDayCdf));
    if (Number(req.body?.pricePerHourCdf) > 0) machine.pricePerHourCdf = Math.round(Number(req.body.pricePerHourCdf));
    if (typeof req.body?.commune === 'string' && sanitizeText(req.body.commune, 60)) machine.commune = sanitizeText(req.body.commune, 60);
    if (typeof req.body?.status === 'string') {
      const s = sanitizeText(req.body.status, 20).toUpperCase();
      if (s === 'DISPO' || s === 'LOUÉ' || s === 'EN MAINTENANCE') machine.status = s;
    }
    if (req.body?.photoDataUrl) {
      const safe = isSafeAttachmentDataUrl(req.body.photoDataUrl);
      if (safe) machine.photoDataUrl = safe;
    }
    addAdminLog('Mise à jour Engin', `${machine.name} (${machine.status})`);
    saveDatabase();
    res.json({ machinery: machine, machineryFleet: db.machineryFleet, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.delete('/api/admin/machinery/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const idx = (db.machineryFleet || []).findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Engin introuvable.' });
      return;
    }
    const [removed] = db.machineryFleet.splice(idx, 1);
    addAdminLog('Suppression Engin', removed.name);
    saveDatabase();
    res.json({ ok: true, machineryFleet: db.machineryFleet, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.post('/api/admin/machinery/:id/rent', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const machine = (db.machineryFleet || []).find((m) => m.id === req.params.id);
    if (!machine) {
      res.status(404).json({ error: 'Engin introuvable.' });
      return;
    }
    if (machine.status === 'EN MAINTENANCE') {
      res.status(400).json({ error: 'Impossible de louer un engin actuellement en maintenance.' });
      return;
    }
    const startDate = sanitizeText(req.body?.startDate, 20);
    const endDate = sanitizeText(req.body?.endDate, 20);
    const clientId = sanitizeText(req.body?.clientId, 80);
    const client = clientId ? db.users.find((u) => u.id === clientId) : undefined;
    const clientName = client?.name || sanitizeText(req.body?.clientName, 100);
    const clientPhone = client?.phone || sanitizeText(req.body?.clientPhone, 40);
    const province = sanitizeText(req.body?.province, 60) || client?.province || machine.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || client?.commune || machine.commune;
    const notes = sanitizeText(req.body?.notes, 240) || undefined;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate) {
      res.status(400).json({ error: 'Dates de location invalides (Début <= Fin).' });
      return;
    }
    if (!clientName || normalizeKinshasaPhone(clientPhone).length < 8) {
      res.status(400).json({ error: 'Client et numéro WhatsApp valides requis.' });
      return;
    }
    const conflict = (db.machineryRentals || []).find(
      (r) => r.machineryId === machine.id && r.status === 'EN COURS' && r.startDate <= endDate && r.endDate >= startDate
    );
    if (conflict) {
      res.status(409).json({
        error: `Conflit détecté : ${machine.name} est déjà loué (${conflict.rentalNumber}) du ${conflict.startDate} au ${conflict.endDate}.`,
      });
      return;
    }
    const startMs = Date.parse(`${startDate}T00:00:00Z`);
    const endMs = Date.parse(`${endDate}T00:00:00Z`);
    const totalDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
    const totalCdf = Math.round(Number(req.body?.totalCdf) || totalDays * machine.pricePerDayCdf);
    const rentalNumber = generateNextMatricule('LOC');

    const rental: MachineryRental = {
      id: `loc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      rentalNumber,
      machineryId: machine.id,
      machineryName: machine.name,
      clientUserId: client?.id,
      clientName,
      clientMatricule: client?.matricule,
      clientPhone,
      startDate,
      endDate,
      totalDays,
      totalCdf,
      province,
      commune,
      notes,
      status: 'EN COURS',
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(db.machineryRentals)) db.machineryRentals = [];
    db.machineryRentals.unshift(rental);
    machine.status = 'LOUÉ';
    addAdminLog('Location Engin Confirmée', `${rentalNumber} · ${machine.name} -> ${clientName} (${startDate} / ${endDate})`);
    saveDatabase();
    res.status(201).json({
      rental,
      machinery: machine,
      machineryFleet: db.machineryFleet,
      machineryRentals: db.machineryRentals,
      machineryExpiryAlerts: getMachineryExpiryAlerts(db),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/machinery-rentals/:id/return', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const rental = (db.machineryRentals || []).find((r) => r.id === req.params.id);
    if (!rental) {
      res.status(404).json({ error: 'Location engin introuvable.' });
      return;
    }
    rental.status = 'TERMINÉE';
    rental.returnedAt = new Date().toISOString();
    const machine = (db.machineryFleet || []).find((m) => m.id === rental.machineryId);
    if (machine) {
      const stillActive = (db.machineryRentals || []).some(
        (r) => r.machineryId === machine.id && r.id !== rental.id && r.status === 'EN COURS'
      );
      if (!stillActive && machine.status === 'LOUÉ') {
        machine.status = 'DISPO';
      }
    }
    addAdminLog('Retour Engin Flotte', `${rental.rentalNumber} · ${rental.machineryName}`);
    saveDatabase();
    res.json({
      rental,
      machineryFleet: db.machineryFleet,
      machineryRentals: db.machineryRentals,
      machineryExpiryAlerts: getMachineryExpiryAlerts(db),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/materials', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const name = sanitizeText(req.body?.name, 120);
    const category = sanitizeText(req.body?.category, 60) || 'Matériaux';
    const unit = sanitizeText(req.body?.unit, 40) || 'Unité';
    const priceCdf = Math.round(Number(req.body?.priceCdf) || 0);
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || 'Gombe';
    const sellerId = sanitizeText(req.body?.sellerId, 80) || db.providers.find((p) => p.accountCategory === 'VENDEUR')?.id || 'ven-1';
    const seller = db.providers.find((p) => p.id === sellerId);
    const supplier = sanitizeText(req.body?.supplier, 100) || seller?.name || 'Dépôt Officiel NAYOpro';
    const sellerPhone = sanitizeText(req.body?.sellerPhone || req.body?.whatsapp, 40) || seller?.phone || ADMIN_SUPPORT_PHONE;
    const photoDataUrl =
      isSafeRemoteMediaUrl(req.body?.photoUrl) ||
      isSafeRemoteMediaUrl(req.body?.photoDataUrl) ||
      isSafeAttachmentDataUrl(req.body?.photoDataUrl);
    const videoUrl =
      isSafeRemoteMediaUrl(req.body?.videoUrl) ||
      isSafeRemoteMediaUrl(req.body?.videoDataUrl) ||
      isSafeMediaDataUrl(req.body?.videoDataUrl);
    const description = sanitizeText(req.body?.description, 300) || `Disponible à ${commune} (${province}).`;
    const visualRaw = sanitizeText(req.body?.visualKey, 20) as MaterialVisualKey;
    const mcRaw = sanitizeText(req.body?.marketCategory, 40);
    const marketCategory: MaterialItem['marketCategory'] =
      mcRaw === 'Location Grue' || mcRaw === 'Boutique' ? mcRaw : 'Matériaux';
    if (!name || priceCdf <= 0) {
      res.status(400).json({ error: 'Nom du produit et prix en CDF valides requis.' });
      return;
    }
    const material: MaterialItem = {
      id: `mat-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      sellerId: seller?.id || sellerId,
      name,
      category,
      unit,
      priceCdf,
      supplier,
      sellerPhone,
      whatsapp: sellerPhone,
      province,
      commune,
      stockCommune: sanitizeText(req.body?.stockCommune, 60) || commune,
      photoDataUrl,
      photoUrl: photoDataUrl,
      videoUrl,
      videoDataUrl: videoUrl,
      visualKey: visualRaw || 'ciment',
      description,
      inStock: typeof req.body?.inStock === 'boolean' ? req.body.inStock : true,
      marketCategory,
      createdAt: new Date().toISOString(),
    };
    db.materials.unshift(material);
    addAdminLog('Ajout Produit Catalogue', `${name} (${priceCdf.toLocaleString('fr-FR')} CDF)`);
    saveDatabase();
    res.status(201).json({ material, materials: db.materials, logs: db.adminLogs });
  });

  app.patch('/api/admin/materials/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const mat = db.materials.find((m) => m.id === req.params.id);
    if (!mat) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    if (typeof req.body?.name === 'string' && sanitizeText(req.body.name, 120)) mat.name = sanitizeText(req.body.name, 120);
    if (typeof req.body?.category === 'string' && sanitizeText(req.body.category, 60)) mat.category = sanitizeText(req.body.category, 60);
    if (typeof req.body?.unit === 'string' && sanitizeText(req.body.unit, 40)) mat.unit = sanitizeText(req.body.unit, 40);
    if (Number(req.body?.priceCdf) > 0) mat.priceCdf = Math.round(Number(req.body.priceCdf));
    if (typeof req.body?.supplier === 'string' && sanitizeText(req.body.supplier, 100)) mat.supplier = sanitizeText(req.body.supplier, 100);
    if (typeof req.body?.sellerPhone === 'string' && sanitizeText(req.body.sellerPhone, 40)) {
      mat.sellerPhone = sanitizeText(req.body.sellerPhone, 40);
      mat.whatsapp = mat.sellerPhone;
    }
    if (typeof req.body?.province === 'string' && sanitizeText(req.body.province, 60)) mat.province = sanitizeText(req.body.province, 60);
    if (typeof req.body?.commune === 'string' && sanitizeText(req.body.commune, 60)) {
      mat.commune = sanitizeText(req.body.commune, 60);
      mat.stockCommune = mat.commune;
    }
    if (typeof req.body?.stockCommune === 'string' && sanitizeText(req.body.stockCommune, 60)) {
      mat.stockCommune = sanitizeText(req.body.stockCommune, 60);
    }
    if (typeof req.body?.description === 'string') mat.description = sanitizeText(req.body.description, 300);
    if (typeof req.body?.inStock === 'boolean') mat.inStock = req.body.inStock;
    if (typeof req.body?.marketCategory === 'string') {
      const mc = sanitizeText(req.body.marketCategory, 40);
      if (mc === 'Matériaux' || mc === 'Location Grue' || mc === 'Boutique') mat.marketCategory = mc;
    }
    if (req.body?.photoDataUrl === '' || req.body?.photoUrl === '') {
      mat.photoDataUrl = undefined;
      mat.photoUrl = undefined;
    } else if (req.body?.photoDataUrl || req.body?.photoUrl) {
      const safe =
        isSafeRemoteMediaUrl(req.body.photoUrl) ||
        isSafeRemoteMediaUrl(req.body.photoDataUrl) ||
        isSafeAttachmentDataUrl(req.body.photoDataUrl);
      if (safe) {
        mat.photoDataUrl = safe;
        mat.photoUrl = safe;
      }
    }
    if (req.body?.videoUrl === '' || req.body?.videoDataUrl === '') {
      mat.videoUrl = undefined;
      mat.videoDataUrl = undefined;
    } else if (req.body?.videoUrl || req.body?.videoDataUrl) {
      const safeVid =
        isSafeRemoteMediaUrl(req.body.videoUrl) ||
        isSafeRemoteMediaUrl(req.body.videoDataUrl) ||
        isSafeMediaDataUrl(req.body.videoDataUrl);
      if (safeVid) {
        mat.videoUrl = safeVid;
        mat.videoDataUrl = safeVid;
      }
    }
    addAdminLog('Modification Produit Catalogue', mat.name);
    saveDatabase();
    res.json({ material: mat, materials: db.materials, logs: db.adminLogs });
  });

  app.delete('/api/admin/materials/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const idx = db.materials.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    const [removed] = db.materials.splice(idx, 1);
    addAdminLog('Suppression Produit Catalogue', removed.name);
    saveDatabase();
    res.json({ ok: true, materials: db.materials, logs: db.adminLogs });
  });

  app.post('/api/admin/espace/:id/reply', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const post = (db.espacePosts || []).find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Publication Espace NAYO introuvable.' });
      return;
    }
    const text = sanitizeText(req.body?.text, 500);
    if (!text) {
      res.status(400).json({ error: 'Écrivez votre réponse administrative.' });
      return;
    }
    post.comments.push({
      id: `ec-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      authorUserId: 'usr-admin-owner',
      authorName: 'Administrateur NAYOpro',
      authorMatricule: 'ADMIN-NAYO',
      text,
      isAdmin: true,
      createdAt: new Date().toISOString(),
    });
    addAdminLog('Réponse Administrateur Espace NAYO', `${post.title} : ${text.slice(0, 60)}`);
    saveDatabase();
    res.status(201).json({ post, espacePosts: db.espacePosts, logs: db.adminLogs });
  });

  app.patch('/api/admin/site-settings', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const cur = db.siteSettings;
    if (typeof req.body?.siteName === 'string' && sanitizeText(req.body.siteName, 40)) {
      cur.siteName = sanitizeText(req.body.siteName, 40);
    }
    if (typeof req.body?.primaryColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(req.body.primaryColor.trim())) {
      cur.primaryColor = req.body.primaryColor.trim();
    }
    if (typeof req.body?.accentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(req.body.accentColor.trim())) {
      cur.accentColor = req.body.accentColor.trim();
    }
    if (typeof req.body?.heroTitle === 'string' && sanitizeText(req.body.heroTitle, 140)) {
      cur.heroTitle = sanitizeText(req.body.heroTitle, 140);
    }
    if (typeof req.body?.heroSubtitle === 'string' && sanitizeText(req.body.heroSubtitle, 140)) {
      const nextSub = sanitizeText(req.body.heroSubtitle, 140);
      cur.heroSubtitle = nextSub.toLowerCase().startsWith('oza na posa ya moto ya musala')
        ? 'Trouvez un expert vérifié, matériaux ou emploi près de chez vous.'
        : nextSub;
    }
    if (typeof req.body?.supportWhatsapp === 'string' && sanitizeText(req.body.supportWhatsapp, 40)) {
      cur.supportWhatsapp = sanitizeText(req.body.supportWhatsapp, 40);
    }
    if (typeof req.body?.invoiceCompanyName === 'string' && sanitizeText(req.body.invoiceCompanyName, 80)) {
      cur.invoiceCompanyName = sanitizeText(req.body.invoiceCompanyName, 80);
    }
    if (typeof req.body?.invoiceAddress === 'string' && sanitizeText(req.body.invoiceAddress, 140)) {
      cur.invoiceAddress = sanitizeText(req.body.invoiceAddress, 140);
    }
    if (typeof req.body?.invoiceWhatsapp === 'string' && sanitizeText(req.body.invoiceWhatsapp, 40)) {
      cur.invoiceWhatsapp = sanitizeText(req.body.invoiceWhatsapp, 40);
    }
    if (typeof req.body?.invoiceSignatureLabel === 'string' && sanitizeText(req.body.invoiceSignatureLabel, 80)) {
      cur.invoiceSignatureLabel = sanitizeText(req.body.invoiceSignatureLabel, 80);
    }
    if (req.body?.invoiceStampDataUrl === '') {
      cur.invoiceStampDataUrl = undefined;
    } else if (req.body?.invoiceStampDataUrl) {
      const safeStamp = isSafeAttachmentDataUrl(req.body.invoiceStampDataUrl);
      if (safeStamp) cur.invoiceStampDataUrl = safeStamp;
    }
    if (Number(req.body?.price1WeekCdf) >= 1000) cur.price1WeekCdf = Math.round(Number(req.body.price1WeekCdf));
    if (Number(req.body?.price1MonthCdf) >= 1000) {
      cur.price1MonthCdf = Math.round(Number(req.body.price1MonthCdf));
      db.subscriptionConfig.monthlyPriceCdf = cur.price1MonthCdf;
    }
    if (Number(req.body?.price3MonthsCdf) >= 1000) cur.price3MonthsCdf = Math.round(Number(req.body.price3MonthsCdf));
    if (Number(req.body?.inactivityDays) >= 15 && Number(req.body?.inactivityDays) <= 365) {
      cur.inactivityDays = Math.round(Number(req.body.inactivityDays));
    }
    if (typeof req.body?.mapEnabled === 'boolean') cur.mapEnabled = req.body.mapEnabled;
    if (typeof req.body?.sosEnabled === 'boolean') cur.sosEnabled = req.body.sosEnabled;
    if (req.body?.logoDataUrl === '') {
      cur.logoDataUrl = undefined;
    } else if (req.body?.logoDataUrl) {
      const safeLogo = isSafeAttachmentDataUrl(req.body.logoDataUrl);
      if (safeLogo) cur.logoDataUrl = safeLogo;
    }
    addAdminLog('Mise à jour Paramètres du Site', `${cur.siteName} · 1m=${cur.price1MonthCdf} CDF`);
    saveDatabase();
    res.json({ siteSettings: db.siteSettings, subscriptionConfig: db.subscriptionConfig, logs: db.adminLogs });
  });

  // GESTION DES PARTENAIRES DE CONFIANCE (BANDEROLE DÉFILANTE + CONTRATS + REMPLACEMENT 1 CLIC)
  app.get('/api/admin/partners', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    res.json({
      partners: (db.partners || []).sort((a, b) => a.order - b.order),
      partnerExpiryAlerts: getPartnerExpiryAlerts(db),
    });
  });

  app.post('/api/admin/partners', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const name = sanitizeText(req.body?.name, 80);
    const subtitle = sanitizeText(req.body?.subtitle, 100) || undefined;
    const whatsapp = sanitizeText(req.body?.whatsapp, 40) || undefined;
    const url = sanitizeText(req.body?.url, 200) || undefined;
    const contractStartDate = sanitizeText(req.body?.contractStartDate, 20) || new Date().toISOString().slice(0, 10);
    const contractEndDate = sanitizeText(req.body?.contractEndDate, 20) || undefined;
    const partnerPlanRaw = sanitizeText(req.body?.partnerPlan, 20).toUpperCase();
    const partnerPlan: 'WEEK_50K' | 'MONTH_150K' | 'CUSTOM' | undefined =
      partnerPlanRaw === 'WEEK_50K' || partnerPlanRaw === '1_WEEK'
        ? 'WEEK_50K'
        : partnerPlanRaw === 'MONTH_150K' || partnerPlanRaw === '1_MONTH'
          ? 'MONTH_150K'
          : partnerPlanRaw === 'CUSTOM'
            ? 'CUSTOM'
            : undefined;
    const partnerPriceCdf = Number(req.body?.partnerPriceCdf) > 0 ? Math.round(Number(req.body.partnerPriceCdf)) : undefined;
    const logoDataUrl = isSafeAttachmentDataUrl(req.body?.logoDataUrl);
    if (name.length < 2) {
      res.status(400).json({ error: 'Nom du partenaire requis.' });
      return;
    }
    if (!Array.isArray(db.partners)) db.partners = [];
    const partner: PartnerItem = {
      id: `ptn-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      name,
      subtitle,
      whatsapp,
      url,
      logoDataUrl,
      active: true,
      status: 'ACTIF',
      contractStartDate,
      contractEndDate,
      partnerPlan,
      partnerPriceCdf,
      order: db.partners.length + 1,
      createdAt: new Date().toISOString(),
    };
    db.partners.push(partner);
    addAdminLog('Ajout Partenaire de Confiance', name);
    saveDatabase();
    res.status(201).json({
      partner,
      partners: db.partners,
      partnerExpiryAlerts: getPartnerExpiryAlerts(db),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.patch('/api/admin/partners/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const partner = (db.partners || []).find((p) => p.id === req.params.id);
    if (!partner) {
      res.status(404).json({ error: 'Partenaire introuvable.' });
      return;
    }
    if (typeof req.body?.name === 'string' && sanitizeText(req.body.name, 80)) {
      partner.name = sanitizeText(req.body.name, 80);
    }
    if (typeof req.body?.subtitle === 'string') partner.subtitle = sanitizeText(req.body.subtitle, 100) || undefined;
    if (typeof req.body?.whatsapp === 'string') partner.whatsapp = sanitizeText(req.body.whatsapp, 40) || undefined;
    if (typeof req.body?.url === 'string') partner.url = sanitizeText(req.body.url, 200) || undefined;
    if (typeof req.body?.contractStartDate === 'string') partner.contractStartDate = sanitizeText(req.body.contractStartDate, 20) || undefined;
    if (typeof req.body?.contractEndDate === 'string') partner.contractEndDate = sanitizeText(req.body.contractEndDate, 20) || undefined;
    if (typeof req.body?.partnerPlan === 'string') {
      const pp = sanitizeText(req.body.partnerPlan, 20).toUpperCase();
      if (pp === 'WEEK_50K' || pp === '1_WEEK') partner.partnerPlan = 'WEEK_50K';
      else if (pp === 'MONTH_150K' || pp === '1_MONTH') partner.partnerPlan = 'MONTH_150K';
      else if (pp === 'CUSTOM') partner.partnerPlan = 'CUSTOM';
    }
    if (typeof req.body?.partnerPriceCdf === 'number' && req.body.partnerPriceCdf >= 0) {
      partner.partnerPriceCdf = Math.round(req.body.partnerPriceCdf);
    }

    if (typeof req.body?.status === 'string') {
      const s = sanitizeText(req.body.status, 20).toUpperCase();
      if (s === 'ACTIF' || s === 'EN_PAUSE' || s === 'TERMINÉ') {
        partner.status = s;
        partner.active = s === 'ACTIF';
      }
    } else if (typeof req.body?.active === 'boolean') {
      partner.active = req.body.active;
      partner.status = req.body.active ? 'ACTIF' : 'EN_PAUSE';
    }
    if (req.body?.logoDataUrl) {
      const safe = isSafeAttachmentDataUrl(req.body.logoDataUrl);
      if (safe) partner.logoDataUrl = safe;
    }
    addAdminLog(partner.active ? 'Activation / Mise à jour Partenaire' : 'Mise en Pause Partenaire', partner.name);
    saveDatabase();
    res.json({
      partner,
      partners: db.partners,
      partnerExpiryAlerts: getPartnerExpiryAlerts(db),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/partners/:id/replace', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const oldPartner = (db.partners || []).find((p) => p.id === req.params.id);
    if (!oldPartner) {
      res.status(404).json({ error: 'Ancien partenaire introuvable.' });
      return;
    }
    const name = sanitizeText(req.body?.name, 80);
    if (name.length < 2) {
      res.status(400).json({ error: 'Nom du nouveau partenaire requis.' });
      return;
    }
    const oldName = oldPartner.name;
    oldPartner.name = name;
    oldPartner.subtitle = sanitizeText(req.body?.subtitle, 100) || undefined;
    oldPartner.whatsapp = sanitizeText(req.body?.whatsapp, 40) || undefined;
    oldPartner.url = sanitizeText(req.body?.url, 200) || undefined;
    oldPartner.contractStartDate = sanitizeText(req.body?.contractStartDate, 20) || new Date().toISOString().slice(0, 10);
    oldPartner.contractEndDate = sanitizeText(req.body?.contractEndDate, 20) || undefined;
    const pp = sanitizeText(req.body?.partnerPlan, 20).toUpperCase();
    if (pp === 'WEEK_50K' || pp === '1_WEEK') oldPartner.partnerPlan = 'WEEK_50K';
    else if (pp === 'MONTH_150K' || pp === '1_MONTH') oldPartner.partnerPlan = 'MONTH_150K';
    else if (pp === 'CUSTOM') oldPartner.partnerPlan = 'CUSTOM';
    if (typeof req.body?.partnerPriceCdf === 'number' && req.body.partnerPriceCdf >= 0) {
      oldPartner.partnerPriceCdf = Math.round(req.body.partnerPriceCdf);
    }
    oldPartner.status = 'ACTIF';
    oldPartner.active = true;
    const newLogo = isSafeAttachmentDataUrl(req.body?.logoDataUrl);
    if (newLogo) oldPartner.logoDataUrl = newLogo;
    else oldPartner.logoDataUrl = undefined;

    addAdminLog('Remplacement Partenaire 1-Clic', `${oldName} -> ${name}`);
    saveDatabase();
    res.json({
      partner: oldPartner,
      partners: db.partners,
      partnerExpiryAlerts: getPartnerExpiryAlerts(db),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.delete('/api/admin/partners/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    if (!Array.isArray(db.partners)) db.partners = [];
    const idx = db.partners.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Partenaire introuvable.' });
      return;
    }
    const [removed] = db.partners.splice(idx, 1);
    addAdminLog('Suppression Partenaire', removed.name);
    saveDatabase();
    res.json({
      ok: true,
      partners: db.partners,
      partnerExpiryAlerts: getPartnerExpiryAlerts(db),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  // GÉNÉRATEUR D'AFFICHES HAUTE RÉSOLUTION (BIBLIOTHÈQUE ADMIN)
  app.get('/api/admin/posters', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    res.json({ posters: db.marketingPosters || [] });
  });

  app.post('/api/admin/posters', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const title = sanitizeText(req.body?.title, 120);
    const subtitle = sanitizeText(req.body?.subtitle, 220);
    const whatsapp = sanitizeText(req.body?.whatsapp, 40) || db.siteSettings?.supportWhatsapp || ADMIN_SUPPORT_PHONE;
    const matricule = sanitizeText(req.body?.matricule, 40) || undefined;
    const priceLabel = sanitizeText(req.body?.priceLabel, 60) || undefined;
    const templateRaw = sanitizeText(req.body?.template, 40).toUpperCase();
    const template: PosterTemplate =
      templateRaw === 'PROMO_MATERIAUX' ||
      templateRaw === 'LOCATION_ENGINS' ||
      templateRaw === 'RECRUTEMENT_EMPLOI' ||
      templateRaw === 'NOUVEAU_PARTENAIRE'
        ? templateRaw
        : 'RECHERCHE_EXPERT';
    const formatRaw = sanitizeText(req.body?.format, 20);
    const format: PosterFormat =
      formatRaw === '1080x1920' || formatRaw === '1240x1754' ? formatRaw : '1080x1080';
    const photoDataUrl = isSafeAttachmentDataUrl(req.body?.photoDataUrl);
    const previewDataUrl = isSafeAttachmentDataUrl(req.body?.previewDataUrl);
    if (title.length < 2) {
      res.status(400).json({ error: "Titre de l'affiche requis." });
      return;
    }
    const poster: MarketingPoster = {
      id: `pst-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      template,
      format,
      title,
      subtitle,
      priceLabel,
      whatsapp,
      matricule,
      photoDataUrl,
      previewDataUrl,
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(db.marketingPosters)) db.marketingPosters = [];
    db.marketingPosters.unshift(poster);
    if (db.marketingPosters.length > 60) db.marketingPosters = db.marketingPosters.slice(0, 60);
    addAdminLog('Création Affiche Marketing', `${title} (${format})`);
    saveDatabase();
    res.status(201).json({ poster, posters: db.marketingPosters, logs: db.adminLogs });
  });

  app.delete('/api/admin/posters/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    if (!Array.isArray(db.marketingPosters)) db.marketingPosters = [];
    const idx = db.marketingPosters.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Affiche introuvable.' });
      return;
    }
    const [removed] = db.marketingPosters.splice(idx, 1);
    addAdminLog('Suppression Affiche Marketing', removed.title);
    saveDatabase();
    res.json({ ok: true, posters: db.marketingPosters, logs: db.adminLogs });
  });

  // GESTION ADMIN DES DEMANDES PHOTO PROBLÈME
  app.patch('/api/admin/problem-requests/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const item = (db.problemRequests || []).find((p) => p.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Demande Photo Problème introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.action, 20).toUpperCase();
    const adminNote = sanitizeText(req.body?.adminNote, 300) || undefined;
    const assignedProviderId = sanitizeText(req.body?.assignedProviderId, 80);

    if (action === 'ASSIGN') {
      const prov = db.providers.find((p) => p.id === assignedProviderId);
      if (!prov) {
        res.status(404).json({ error: 'Expert sélectionné introuvable.' });
        return;
      }
      item.status = "ENVOYÉ À L'EXPERT";
      item.assignedProviderId = prov.id;
      item.assignedProviderName = prov.name;
      item.assignedProviderMatricule = prov.matricule;
      if (adminNote) item.adminNote = adminNote;

      let createdQuote: QuoteRequest | undefined;
      if (req.body?.createQuote) {
        const quoteNumber = generateNextMatricule('DEV');
        const newQuote: QuoteRequest = {
          id: `qt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          quoteNumber,
          clientId: item.clientUserId || 'photo-problem-client',
          clientName: item.clientName || item.userName || 'Client NAYOpro',
          clientMatricule: item.clientMatricule || item.requestNumber,
          clientPhone: item.whatsapp,
          providerId: prov.id,
          providerName: prov.name,
          providerMatricule: prov.matricule,
          service: `${item.departmentLabel} (Photo Problème)`,
          province: item.province,
          commune: item.commune,
          address: `${item.province} · ${item.commune}`,
          details: item.description,
          photosDataUrls: item.photosDataUrls,
          desiredDate: new Date().toISOString().slice(0, 10),
          budgetCdf: 'À discuter',
          status: 'En attente',
          createdAt: new Date().toISOString(),
        };
        createdQuote = newQuote;
        db.quotes.unshift(newQuote);
      }
      addAdminLog('Envoi Photo Problème à Expert', `${item.requestNumber} -> ${prov.name}`);
      saveDatabase();
      res.json({ problemRequest: item, problemRequests: db.problemRequests, quote: createdQuote, stats: computePlatformStats(), logs: db.adminLogs });
      return;
    }

    if (action === 'RESOLVE') {
      item.status = 'RÉSOLU';
      item.resolvedAt = new Date().toISOString();
      if (adminNote) item.adminNote = adminNote;
      addAdminLog('Photo Problème Résolu', `${item.requestNumber} (${item.commune})`);
    } else if (action === 'REFUSE') {
      item.status = 'REFUSÉ';
      item.resolvedAt = new Date().toISOString();
      if (adminNote) item.adminNote = adminNote;
      addAdminLog('Photo Problème Refusé', `${item.requestNumber} (${item.commune})`);
    } else {
      res.status(400).json({ error: 'Action invalide.' });
      return;
    }

    saveDatabase();
    res.json({ problemRequest: item, problemRequests: db.problemRequests, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.patch('/api/admin/users/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }
    if (typeof req.body?.name === 'string' && sanitizeText(req.body.name, 100)) {
      user.name = sanitizeText(req.body.name, 100);
    }
    if (typeof req.body?.phone === 'string' && sanitizeText(req.body.phone, 40)) {
      user.phone = sanitizeText(req.body.phone, 40);
    }
    if (typeof req.body?.email === 'string') {
      user.email = sanitizeText(req.body.email, 120);
    }
    if (typeof req.body?.province === 'string' && sanitizeText(req.body.province, 60)) {
      user.province = sanitizeText(req.body.province, 60);
    }
    if (typeof req.body?.commune === 'string' && sanitizeText(req.body.commune, 60)) {
      user.commune = sanitizeText(req.body.commune, 60);
    }
    if (typeof req.body?.quartier === 'string') user.quartier = sanitizeText(req.body.quartier, 80) || undefined;
    if (typeof req.body?.avenue === 'string') user.avenue = sanitizeText(req.body.avenue, 80) || undefined;
    if (typeof req.body?.parcelNumber === 'string') user.parcelNumber = sanitizeText(req.body.parcelNumber, 40) || undefined;
    if (req.body?.avatarDataUrl === '') {
      user.avatarDataUrl = undefined;
    } else if (req.body?.avatarDataUrl) {
      const safeAvatar =
        isSafeRemoteMediaUrl(req.body.avatarDataUrl) || isSafeAttachmentDataUrl(req.body.avatarDataUrl);
      if (safeAvatar) user.avatarDataUrl = safeAvatar;
    }
    if (typeof req.body?.suspended === 'boolean' && user.role !== 'ADMIN') {
      user.suspended = req.body.suspended;
      if (user.suspended) invalidateUserSessions(user);
    }
    if (typeof req.body?.jobStatus === 'string') {
      const js = sanitizeText(req.body.jobStatus, 20).toUpperCase();
      if (js === 'ACTIF' || js === 'EN ATTENTE') user.jobStatus = js;
    }

    const provider = user.providerId
      ? db.providers.find((p) => p.id === user.providerId || p.userId === user.id) || null
      : null;

    if (provider) {
      provider.name = user.name;
      provider.phone = user.phone;
      provider.whatsapp = user.phone;
      if (user.email) provider.email = user.email;
      if (user.province) provider.province = user.province;
      if (user.commune) {
        provider.commune = user.commune;
        if (!provider.zones.includes(user.commune)) provider.zones.unshift(user.commune);
      }
      if (user.quartier !== undefined) provider.quartier = user.quartier;
      if (user.avatarDataUrl) {
        provider.avatarDataUrl = user.avatarDataUrl;
        provider.photoUrl = user.avatarDataUrl;
      }
      if (typeof req.body?.profession === 'string' && sanitizeText(req.body.profession, 100)) {
        provider.profession = sanitizeText(req.body.profession, 100);
      }
      if (typeof req.body?.departmentId === 'string' && sanitizeText(req.body.departmentId, 40)) {
        provider.departmentId = sanitizeText(req.body.departmentId, 40);
      }
      if (typeof req.body?.accountCategory === 'string') {
        const ac = sanitizeText(req.body.accountCategory, 20).toUpperCase();
        if (ac === 'EXPERT' || ac === 'VENDEUR' || ac === 'FOURNISSEUR' || ac === 'ENTREPRISE') {
          provider.accountCategory = ac;
          provider.accountType = ac === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE';
        }
      }
      if (req.body?.priceCdf === null) {
        provider.priceCdf = null;
      } else if (Number.isFinite(Number(req.body?.priceCdf)) && Number(req.body.priceCdf) >= 0) {
        provider.priceCdf = Math.round(Number(req.body.priceCdf));
      }
      if (typeof req.body?.priceLabel === 'string') {
        provider.priceLabel = sanitizeText(req.body.priceLabel, 80) || provider.priceLabel;
      }
      if (typeof req.body?.description === 'string') {
        provider.description = sanitizeText(req.body.description, 600);
      }
      if (Array.isArray(req.body?.workPhotos)) {
        provider.workPhotos = (req.body.workPhotos as unknown[])
          .map((u) => isSafeRemoteMediaUrl(u) || isSafeAttachmentDataUrl(u))
          .filter((u): u is string => Boolean(u))
          .slice(0, 6);
      }
      if (req.body?.verificationVideoDataUrl === '') {
        provider.verificationVideoDataUrl = undefined;
      } else if (req.body?.verificationVideoDataUrl) {
        const safeVid =
          isSafeRemoteMediaUrl(req.body.verificationVideoDataUrl) ||
          isSafeMediaDataUrl(req.body.verificationVideoDataUrl);
        if (safeVid) provider.verificationVideoDataUrl = safeVid;
      }
      if (typeof req.body?.verified === 'boolean') {
        provider.verified = req.body.verified;
      }
      if (typeof req.body?.subscriptionStatus === 'string') {
        const st = sanitizeText(req.body.subscriptionStatus, 20).toUpperCase();
        if (st === 'ACTIF' || st === 'INACTIF' || st === 'EN ATTENTE' || st === 'SUSPENDU') {
          provider.subscriptionStatus = st;
        }
      }
    }

    addAdminLog('Modification Complète Membre', `${user.name} (${user.matricule || user.phone})`);
    saveDatabase();
    res.json({
      user: sanitizeUserForAdmin(user),
      provider,
      securityAlerts: computeSecurityAlerts(),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.delete('/api/admin/users/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const idx = db.users.findIndex((u) => u.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Profil introuvable.' });
      return;
    }
    const user = db.users[idx];
    if (user.role === 'ADMIN') {
      res.status(403).json({ error: 'Impossible de supprimer le compte Administrateur NAYOpro.' });
      return;
    }

    const removedLabel = `${user.name} (${user.matricule || user.role} · ${user.phone})`;
    const providerId = user.providerId;

    db.users.splice(idx, 1);
    if (providerId) {
      db.providers = db.providers.filter((p) => p.id !== providerId);
      db.materials = db.materials.filter((m) => m.sellerId !== providerId);
      db.jobs = db.jobs.filter((j) => j.companyId !== providerId);
      db.billboardAds = db.billboardAds.filter((a) => a.providerId !== providerId);
    }
    db.applications = db.applications.filter((a) => a.candidateUserId !== user.id);
    db.quotes = db.quotes.filter((q) => q.clientId !== user.id && q.providerId !== providerId);
    db.conversations = db.conversations.filter((c) => c.clientUserId !== user.id && c.partnerUserId !== user.id);

    addAdminLog('Suppression Définitive Profil', removedLabel);
    saveDatabase();
    res.json({
      ok: true,
      securityAlerts: computeSecurityAlerts(),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.delete('/api/admin/conversations/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const idx = db.conversations.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Conversation introuvable.' });
      return;
    }
    const [removed] = db.conversations.splice(idx, 1);
    addAdminLog('Suppression Conversation Administrateur', `${removed.clientName} ↔ ${removed.partnerName}`);
    saveDatabase();
    res.json({
      ok: true,
      conversations: db.conversations,
      securityAlerts: computeSecurityAlerts(),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/espace', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    if (!Array.isArray(db.espacePosts)) db.espacePosts = [];
    const typeRaw = sanitizeText(req.body?.type, 20).toUpperCase();
    const type: EspacePost['type'] =
      typeRaw === 'VENTE' || typeRaw === 'TRAVAIL' || typeRaw === 'DEMANDE'
        ? (typeRaw as EspacePost['type'])
        : 'TRAVAIL';
    const title = sanitizeText(req.body?.title, 140);
    const description = sanitizeText(req.body?.description, 800);
    if (title.length < 3 || description.length < 5) {
      res.status(400).json({ error: 'Titre (min 3 caractères) et description (min 5 caractères) requis.' });
      return;
    }
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || 'Gombe';
    const priceCdf = Number(req.body?.priceCdf) > 0 ? Math.round(Number(req.body.priceCdf)) : null;
    const photoDataUrl =
      isSafeRemoteMediaUrl(req.body?.photoDataUrl) || isSafeAttachmentDataUrl(req.body?.photoDataUrl);
    const videoUrl = isSafeRemoteMediaUrl(req.body?.videoUrl);
    const post: EspacePost = {
      id: `esp-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      type,
      authorUserId: 'usr-admin-owner',
      authorName: 'Administrateur NAYOpro',
      authorRole: 'ADMIN',
      authorMatricule: 'ADMIN-NAYO',
      authorPhone: ADMIN_SUPPORT_PHONE,
      province,
      commune,
      title,
      description,
      priceCdf,
      photoDataUrl,
      videoUrl,
      pinned: typeof req.body?.pinned === 'boolean' ? req.body.pinned : true,
      likes: [],
      comments: [],
      createdAt: new Date().toISOString(),
    };
    db.espacePosts.unshift(post);
    addAdminLog('Création Publication Espace NAYO', post.title);
    saveDatabase();
    res.status(201).json({ post, espacePosts: db.espacePosts, logs: db.adminLogs });
  });

  app.patch('/api/admin/espace/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const idx = db.espacePosts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Publication Espace NAYO introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.action, 20).toLowerCase();
    const post = db.espacePosts[idx];
    if (action === 'delete') {
      db.espacePosts.splice(idx, 1);
      addAdminLog('Suppression Publication Espace NAYO', post.title);
    } else if (action === 'pin') {
      post.pinned = true;
      addAdminLog('Épinglage Publication Espace NAYO', post.title);
    } else if (action === 'unpin') {
      post.pinned = false;
      addAdminLog('Désépinglage Publication Espace NAYO', post.title);
    } else if (action === 'hide') {
      post.hidden = true;
      addAdminLog('Masquage Publication Espace NAYO', post.title);
    } else if (action === 'show') {
      post.hidden = false;
      addAdminLog('Affichage Publication Espace NAYO', post.title);
    } else if (action === 'edit') {
      if (typeof req.body?.title === 'string' && sanitizeText(req.body.title, 140)) {
        post.title = sanitizeText(req.body.title, 140);
      }
      if (typeof req.body?.description === 'string' && sanitizeText(req.body.description, 800)) {
        post.description = sanitizeText(req.body.description, 800);
      }
      if (typeof req.body?.type === 'string') {
        const tRaw = sanitizeText(req.body.type, 20).toUpperCase();
        if (tRaw === 'DEMANDE' || tRaw === 'VENTE' || tRaw === 'TRAVAIL') {
          post.type = tRaw as EspacePostType;
        }
      }
      if (typeof req.body?.province === 'string' && sanitizeText(req.body.province, 60)) {
        post.province = sanitizeText(req.body.province, 60);
      }
      if (typeof req.body?.commune === 'string' && sanitizeText(req.body.commune, 60)) {
        post.commune = sanitizeText(req.body.commune, 60);
      }
      if (req.body?.priceCdf === null) post.priceCdf = null;
      else if (Number(req.body?.priceCdf) > 0) post.priceCdf = Math.round(Number(req.body.priceCdf));
      if (req.body?.photoDataUrl === '') post.photoDataUrl = undefined;
      else if (req.body?.photoDataUrl) {
        const safeP =
          isSafeRemoteMediaUrl(req.body.photoDataUrl) || isSafeAttachmentDataUrl(req.body.photoDataUrl);
        if (safeP) post.photoDataUrl = safeP;
      }
      if (req.body?.videoUrl === '') post.videoUrl = undefined;
      else if (req.body?.videoUrl) {
        const safeV = isSafeRemoteMediaUrl(req.body.videoUrl);
        if (safeV) post.videoUrl = safeV;
      }
      addAdminLog('Modification Publication Espace NAYO', post.title);
    } else {
      res.status(400).json({ error: 'Action modération invalide.' });
      return;
    }
    saveDatabase();
    res.json({ ok: true, espacePosts: db.espacePosts, logs: db.adminLogs });
  });

  app.patch('/api/admin/sos/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const alert = (db.sosAlerts || []).find((s) => s.id === req.params.id);
    if (!alert) {
      res.status(404).json({ error: 'Alerte SOS introuvable.' });
      return;
    }
    const statusRaw = sanitizeText(req.body?.status, 20).toUpperCase();
    alert.status = statusRaw === 'EN COURS' ? 'EN COURS' : statusRaw === 'OUVERT' ? 'OUVERT' : 'RÉSOLU';
    addAdminLog(`Statut SOS (${alert.status})`, `${alert.sosNumber} — ${alert.userName}`);
    saveDatabase();
    res.json({ alert, sosAlerts: db.sosAlerts, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.patch('/api/admin/demands/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const idx = (db.waitingDemands || []).findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Demande en attente introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.action, 30);
    if (action === 'delete') {
      const [removed] = db.waitingDemands.splice(idx, 1);
      addAdminLog('Suppression Demande en Attente', removed.query);
    } else {
      const d = db.waitingDemands[idx];
      d.status = action === 'Prise en charge' ? 'Prise en charge' : action === 'En attente' ? 'En attente' : 'Résolue';
      addAdminLog(`Demande (${d.status})`, d.query);
    }
    saveDatabase();
    res.json({ waitingDemands: db.waitingDemands, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.patch('/api/admin/contact-messages/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    if (!Array.isArray(db.contactMessages)) db.contactMessages = [];
    const idx = db.contactMessages.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Message contact introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.action, 20).toUpperCase();
    if (action === 'DELETE') {
      const [removed] = db.contactMessages.splice(idx, 1);
      addAdminLog('Suppression Message Contact', removed.messageNumber);
    } else {
      const msg = db.contactMessages[idx];
      msg.status = action === 'LU' ? 'LU' : action === 'NOUVEAU' ? 'NOUVEAU' : 'TRAITÉ';
      addAdminLog(`Message Contact (${msg.status})`, `${msg.messageNumber} — ${msg.name}`);
    }
    saveDatabase();
    res.json({ contactMessages: db.contactMessages, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.post('/api/admin/notifications/mark-read', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    if (!Array.isArray(db.adminNotifications)) db.adminNotifications = [];
    const targetId = sanitizeText(req.body?.id, 100);
    if (targetId) {
      const item = db.adminNotifications.find((n) => n.id === targetId);
      if (item) item.read = true;
    } else {
      for (const n of db.adminNotifications) {
        n.read = true;
      }
    }
    saveDatabase();
    res.json({
      adminNotifications: db.adminNotifications,
      stats: computePlatformStats(),
    });
  });

  app.post('/api/admin/inactivity-cleanup', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const raw = runInactivityCleanup();
    addAdminLog('Nettoyage Automatique Inactivité', `${raw.warnedCount} averti(s) · ${raw.cleanedCount} nettoyé(s)`);
    saveDatabase();
    const db = getDb();
    res.json({
      result: { warned: raw.warnedCount, cleaned: raw.cleanedCount },
      users: db.users.map(sanitizeUserForAdmin),
      traceabilityJournal: db.traceabilityJournal,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.get('/api/admin/traceability/export', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const format = sanitizeText(req.query.format, 10).toLowerCase();
    const journal = db.traceabilityJournal || [];
    const sosList = db.sosAlerts || [];
    const invoicesList = db.invoices || [];

    if (format === 'json') {
      res.setHeader('Content-Disposition', 'attachment; filename="NAYOpro-dossier-tracabilite.json"');
      res.json({
        generatedAt: new Date().toISOString(),
        platform: BRAND_INFO.name,
        website: BRAND_INFO.website,
        founderPhone: ADMIN_SUPPORT_PHONE,
        sosAlerts: sosList,
        invoices: invoicesList,
        traceabilityJournal: journal,
      });
      return;
    }

    const rowsHtml = journal
      .map(
        (entry) => `
        <tr>
          <td><strong>${escapeHtmlSafe(entry.traceNumber)}</strong></td>
          <td>${escapeHtmlSafe(entry.category)}</td>
          <td>${escapeHtmlSafe(entry.createdAt)}</td>
          <td>${escapeHtmlSafe(entry.actorName)} (${escapeHtmlSafe(entry.actorMatricule || '-')}) · ${escapeHtmlSafe(entry.actorPhone || '-')}</td>
          <td>${escapeHtmlSafe(entry.targetName || '-')} (${escapeHtmlSafe(entry.targetMatricule || '-')})</td>
          <td>${escapeHtmlSafe([entry.province, entry.commune, entry.quartier ? `Q/${entry.quartier}` : '', entry.avenue ? `Av. ${entry.avenue}` : '', entry.parcelNumber ? `N°${entry.parcelNumber}` : ''].filter(Boolean).join(', '))}</td>
          <td>${entry.gpsLat != null && entry.gpsLng != null ? `${entry.gpsLat}, ${entry.gpsLng}` : '-'}</td>
          <td>${escapeHtmlSafe(entry.summary)}</td>
        </tr>`
      )
      .join('\n');

    const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>Dossier Officiel Traçabilité & Sécurité NAYOpro — Police / Justice</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; font-size: 12px; }
    h1 { color: #071A3E; margin-bottom: 4px; }
    .meta { color: #475569; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #071A3E; color: #fff; }
  </style>
</head>
<body>
  <h1>NAYOpro — Dossier Officiel de Traçabilité &amp; Sécurité (Police / Justice)</h1>
  <div class="meta">Site : ${escapeHtmlSafe(BRAND_INFO.website)} · Généré le ${escapeHtmlSafe(new Date().toLocaleString('fr-FR'))} · Alertes SOS : ${sosList.length} · Factures officielles : ${invoicesList.length} · Entrées : ${journal.length}</div>
  <table>
    <thead>
      <tr>
        <th>Réf.</th>
        <th>Catégorie</th>
        <th>Date / Heure</th>
        <th>Acteur / Matricule / Tél</th>
        <th>Cible</th>
        <th>Adresse complète enregistrée</th>
        <th>GPS</th>
        <th>Détails</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="NAYOpro-dossier-police-justice.html"');
    res.send(html);
  });

  app.get('/api/admin/data/export', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    const {
      adminCredentialHash: _h,
      adminPinHash: _p,
      adminIpSecurity: _ipSec,
      ...restorableData
    } = db;
    res.json({
      exportedAt: new Date().toISOString(),
      version: 'NAYOpro-backup-v1',
      counts: {
        users: db.users.length,
        providers: db.providers.length,
        partners: db.partners.length,
        billboardAds: db.billboardAds.length,
        materials: db.materials.length,
        quotes: db.quotes.length,
        invoices: db.invoices.length,
        payments: db.payments.length,
        problemRequests: db.problemRequests.length,
        waitingDemands: db.waitingDemands.length,
        conversations: db.conversations.length,
      },
      data: restorableData,
    });
  });

  app.post('/api/admin/data/import', requireAuth, requireRole('ADMIN'), (req, res) => {
    if (req.body?.confirmImport !== true) {
      res.status(400).json({ error: 'Confirmation administrateur requise avant restauration des données.' });
      return;
    }
    const rawBackup = req.body?.backup;
    const candidate = (rawBackup && typeof rawBackup === 'object' && 'data' in rawBackup
      ? (rawBackup as { data: unknown }).data
      : rawBackup) as Partial<DatabaseState> | undefined;

    if (!candidate || typeof candidate !== 'object' || (!Array.isArray(candidate.users) && !Array.isArray(candidate.providers))) {
      res.status(400).json({ error: 'Fichier de sauvegarde NAYOpro invalide.' });
      return;
    }

    const restored = restoreDatabaseFromBackup(candidate);
    addAdminLog(
      'Importation Sauvegarde Données',
      `${restored.users.length} membres, ${restored.providers.length} experts/vendeurs, ${restored.billboardAds.length} campagnes`
    );
    saveDatabase(restored);
    res.json({
      ok: true,
      counts: {
        users: restored.users.length,
        providers: restored.providers.length,
        partners: restored.partners.length,
        billboardAds: restored.billboardAds.length,
        materials: restored.materials.length,
        quotes: restored.quotes.length,
        invoices: restored.invoices.length,
        payments: restored.payments.length,
      },
      stats: computePlatformStats(),
    });
  });

  // =========================================================================
  // STARTER AI STUDIO : UPLOAD RESUMABLE CHUNKED & STREAMING PANNEAU PUBLICITAIRE
  // =========================================================================
  const SERVER_DATA_DIR = DATA_DIR;
  const BUNDLED_MEDIA_DIR = path.resolve(process.cwd(), 'data', 'media', 'panneau_publicitaire');
  const MEDIA_UPLOAD_ROOT = path.resolve(SERVER_DATA_DIR, 'media');
  const BILLBOARD_MEDIA_DIR = path.resolve(MEDIA_UPLOAD_ROOT, 'panneau_publicitaire');
  const BILLBOARD_TMP_DIR = path.resolve(MEDIA_UPLOAD_ROOT, '.tmp_uploads');
  try {
    fs.mkdirSync(BILLBOARD_MEDIA_DIR, { recursive: true });
    fs.mkdirSync(BILLBOARD_TMP_DIR, { recursive: true });
  } catch (err) {
    console.warn('Media directory mkdir warning:', err);
  }

  const BILLBOARD_PHOTO_EXT_MIME: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
  };
  const BILLBOARD_VIDEO_EXT_MIME: Record<string, string> = {
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    webm: 'video/webm',
  };
  const BILLBOARD_AUDIO_EXT_MIME: Record<string, string> = {
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    webm: 'audio/webm',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
  };
  const MAX_STARTER_PHOTO_BYTES = 50 * 1024 * 1024;
  const MAX_STARTER_VIDEO_BYTES = 500 * 1024 * 1024;
  const MAX_STARTER_AUDIO_BYTES = 10 * 1024 * 1024;

  interface PendingStarterMediaUpload {
    uploadId: string;
    ownerUserId: string;
    kind: 'PHOTO' | 'VIDEO' | 'AUDIO';
    ext: string;
    mimeType: string;
    finalFileName: string;
    tmpPath: string;
    finalPath: string;
    declaredTotalBytes: number;
    maxBytes: number;
    receivedEnd: number;
    createdAtMs: number;
  }

  const pendingStarterUploads = new Map<string, PendingStarterMediaUpload>();

  const getStarterMetaPath = (uploadId: string): string | null => {
    const safeId = sanitizeText(uploadId, 80);
    if (!safeId || !/^[a-zA-Z0-9-]+$/.test(safeId)) return null;
    const metaPath = path.resolve(BILLBOARD_TMP_DIR, `${safeId}.json`);
    return metaPath.startsWith(BILLBOARD_TMP_DIR + path.sep) ? metaPath : null;
  };

  const savePendingUploadSession = async (sess: PendingStarterMediaUpload): Promise<void> => {
    pendingStarterUploads.set(sess.uploadId, sess);
    const metaPath = getStarterMetaPath(sess.uploadId);
    if (metaPath) {
      await fs.promises.writeFile(metaPath, JSON.stringify(sess), 'utf8').catch(() => {});
    }
  };

  const loadPendingUploadSession = async (uploadId: string): Promise<PendingStarterMediaUpload | null> => {
    const cached = pendingStarterUploads.get(uploadId);
    if (cached) return cached;
    const metaPath = getStarterMetaPath(uploadId);
    if (!metaPath) return null;
    try {
      const raw = await fs.promises.readFile(metaPath, 'utf8');
      const parsed = JSON.parse(raw) as PendingStarterMediaUpload;
      if (
        !parsed ||
        !parsed.uploadId ||
        !parsed.tmpPath?.startsWith(BILLBOARD_TMP_DIR + path.sep) ||
        !parsed.finalPath?.startsWith(BILLBOARD_MEDIA_DIR + path.sep)
      ) {
        return null;
      }
      pendingStarterUploads.set(parsed.uploadId, parsed);
      return parsed;
    } catch {
      return null;
    }
  };

  const deletePendingUploadSession = async (uploadId: string): Promise<void> => {
    pendingStarterUploads.delete(uploadId);
    const metaPath = getStarterMetaPath(uploadId);
    if (metaPath) {
      await fs.promises.unlink(metaPath).catch(() => {});
    }
  };

  const pruneStaleStarterUploads = () => {
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    for (const [id, sess] of pendingStarterUploads.entries()) {
      if (sess.createdAtMs < cutoff) {
        void deletePendingUploadSession(id);
        fs.promises.unlink(sess.tmpPath).catch(() => {});
      }
    }
  };

  const handleStarterUploadInit = async (req: AuthenticatedRequest, res: Response) => {
    pruneStaleStarterUploads();
    const rawFileName = sanitizeText(req.body?.fileName, 160) || 'media.jpg';
    const kindRaw = sanitizeText(req.body?.kind, 12).toUpperCase();
    const kind: 'PHOTO' | 'VIDEO' | 'AUDIO' =
      kindRaw === 'VIDEO' ? 'VIDEO' : kindRaw === 'AUDIO' ? 'AUDIO' : 'PHOTO';
    const totalBytes = Number(req.body?.totalBytes);

    const extMatch = rawFileName.toLowerCase().match(/\.([a-z0-9]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const allowedMap =
      kind === 'VIDEO'
        ? BILLBOARD_VIDEO_EXT_MIME
        : kind === 'AUDIO'
          ? BILLBOARD_AUDIO_EXT_MIME
          : BILLBOARD_PHOTO_EXT_MIME;
    const resolvedMime = allowedMap[ext];
    if (!resolvedMime) {
      res.status(400).json({
        error:
          kind === 'VIDEO'
            ? 'Format vidéo non supporté (MP4, MOV, WEBM requis).'
            : kind === 'AUDIO'
              ? 'Format audio non supporté (MP3, WAV, OGG, M4A, WEBM requis).'
              : 'Format photo non supporté (JPG, PNG, WEBP requis).',
      });
      return;
    }

    const maxBytes =
      kind === 'VIDEO'
        ? MAX_STARTER_VIDEO_BYTES
        : kind === 'AUDIO'
          ? MAX_STARTER_AUDIO_BYTES
          : MAX_STARTER_PHOTO_BYTES;
    if (!Number.isFinite(totalBytes) || totalBytes <= 0 || totalBytes > maxBytes) {
      res.status(400).json({
        error: `Taille invalide (${Math.round((Number(totalBytes) || 0) / (1024 * 1024))} Mo). Photo max 50 Mo • Vidéo max 500 Mo • Audio max 10 Mo.`,
      });
      return;
    }

    const uploadId = crypto.randomUUID();
    const baseName =
      rawFileName
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 40) || 'media';
    const finalFileName = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${baseName}.${ext}`;
    const tmpPath = path.resolve(BILLBOARD_TMP_DIR, `${uploadId}.part`);
    const finalPath = path.resolve(BILLBOARD_MEDIA_DIR, finalFileName);

    if (
      !tmpPath.startsWith(BILLBOARD_TMP_DIR + path.sep) ||
      !finalPath.startsWith(BILLBOARD_MEDIA_DIR + path.sep)
    ) {
      res.status(400).json({ error: 'Chemin média invalide.' });
      return;
    }

    try {
      await fs.promises.writeFile(tmpPath, Buffer.alloc(0));
      await savePendingUploadSession({
        uploadId,
        ownerUserId: req.authUser!.id,
        kind,
        ext,
        mimeType: resolvedMime,
        finalFileName,
        tmpPath,
        finalPath,
        declaredTotalBytes: totalBytes,
        maxBytes,
        receivedEnd: 0,
        createdAtMs: Date.now(),
      });
      res.json({
        uploadId,
        finalFileName,
        chunkSizeHint:
          totalBytes <= 5 * 1024 * 1024
            ? 512 * 1024
            : totalBytes > 50 * 1024 * 1024
              ? 4 * 1024 * 1024
              : 2 * 1024 * 1024,
      });
    } catch (err) {
      console.error('Starter upload init error:', err);
      res.status(500).json({ error: "Impossible d'initialiser l'upload média sur le serveur." });
    }
  };

  const handleStarterUploadChunk = async (req: AuthenticatedRequest, res: Response) => {
    const uploadId = sanitizeText(req.headers['x-upload-id'], 80);
    const offset = Number(req.headers['x-chunk-offset']);
    const sess = await loadPendingUploadSession(uploadId);

    if (!sess || sess.ownerUserId !== req.authUser?.id) {
      res.status(404).json({ error: "Session d'upload introuvable ou expirée." });
      return;
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ error: 'Bloc média vide.' });
      return;
    }
    if (!Number.isInteger(offset) || offset < 0 || offset + req.body.length > sess.maxBytes) {
      res.status(400).json({ error: 'Décalage de bloc invalide ou limite 50 Mo / 500 Mo dépassée.' });
      return;
    }

    try {
      const handle = await fs.promises.open(sess.tmpPath, 'r+');
      try {
        await handle.write(req.body, 0, req.body.length, offset);
      } finally {
        await handle.close();
      }
      sess.receivedEnd = Math.max(sess.receivedEnd, offset + req.body.length);
      await savePendingUploadSession(sess);
      res.json({ ok: true, receivedBytes: sess.receivedEnd });
    } catch (err) {
      console.error('Starter upload chunk write error:', err);
      res.status(500).json({ error: "Échec d'écriture d'un bloc média sur le serveur." });
    }
  };

  const handleStarterUploadComplete = async (req: AuthenticatedRequest, res: Response) => {
    const uploadId = sanitizeText(req.body?.uploadId, 80);
    const sess = await loadPendingUploadSession(uploadId);
    if (!sess || sess.ownerUserId !== req.authUser?.id) {
      res.status(404).json({ error: "Session d'upload introuvable." });
      return;
    }

    try {
      const stat = await fs.promises.stat(sess.tmpPath);
      if (stat.size <= 0 || stat.size > sess.maxBytes) {
        res.status(400).json({ error: 'Fichier média reçu incomplet ou invalide.' });
        return;
      }
      if (
        !sess.tmpPath.startsWith(BILLBOARD_TMP_DIR + path.sep) ||
        !sess.finalPath.startsWith(BILLBOARD_MEDIA_DIR + path.sep)
      ) {
        res.status(400).json({ error: 'Chemin média invalide.' });
        return;
      }
      await fs.promises.rename(sess.tmpPath, sess.finalPath);
      await deletePendingUploadSession(uploadId);

      const relativeUrl = `/media/panneau_publicitaire/${sess.finalFileName}`;
      const trustedOrigin = resolveTrustedPublicOrigin(req);
      const isEphemeralDevHost = /^https:\/\/ais-dev-/i.test(trustedOrigin);
      const url =
        trustedOrigin && !isEphemeralDevHost && trustedOrigin.startsWith('https://')
          ? `${trustedOrigin}${relativeUrl}`
          : relativeUrl;

      res.json({
        ok: true,
        url,
        relativeUrl,
        size: stat.size,
        mimeType: sess.mimeType,
      });
    } catch (err) {
      console.error('Starter upload complete error:', err);
      res.status(500).json({ error: "Impossible de finaliser l'enregistrement du média." });
    }
  };

  const handleStarterUploadAbort = async (req: AuthenticatedRequest, res: Response) => {
    const uploadId = sanitizeText(req.params.uploadId, 80);
    const sess = await loadPendingUploadSession(uploadId);
    if (sess && sess.ownerUserId === req.authUser?.id) {
      await deletePendingUploadSession(uploadId);
      await fs.promises.unlink(sess.tmpPath).catch(() => {});
    }
    res.json({ ok: true });
  };

  app.post('/api/admin/media/upload/init', requireAuth, requireRole('ADMIN'), handleStarterUploadInit);
  app.post(
    '/api/admin/media/upload/chunk',
    requireAuth,
    requireRole('ADMIN'),
    express.raw({ type: 'application/octet-stream', limit: '6mb' }),
    handleStarterUploadChunk
  );
  app.post('/api/admin/media/upload/complete', requireAuth, requireRole('ADMIN'), handleStarterUploadComplete);
  app.delete('/api/admin/media/upload/:uploadId', requireAuth, requireRole('ADMIN'), handleStarterUploadAbort);

  app.post('/api/media/upload/init', requireAuth, handleStarterUploadInit);
  app.post(
    '/api/media/upload/chunk',
    requireAuth,
    express.raw({ type: 'application/octet-stream', limit: '6mb' }),
    handleStarterUploadChunk
  );
  app.post('/api/media/upload/complete', requireAuth, handleStarterUploadComplete);
  app.delete('/api/media/upload/:uploadId', requireAuth, handleStarterUploadAbort);

  // =========================================================================
  // SUPABASE STORAGE (Plan gratuit sans carte, zéro /tmp, suppression Admin uniquement)
  // =========================================================================
  const MAX_SUPABASE_PHOTO_BYTES = 50 * 1024 * 1024;
  const MAX_SUPABASE_VIDEO_BYTES = 500 * 1024 * 1024;
  const MAX_SUPABASE_AUDIO_BYTES = 20 * 1024 * 1024;

  function getSupabaseStorageConfig(): { url: string; serviceKey: string; bucket: string } | null {
    const rawUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    const rawBucket = (process.env.SUPABASE_STORAGE_BUCKET || 'panneau_publicitaire').trim();
    if (!rawUrl || !serviceKey) return null;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/i.test(parsed.hostname)) {
        return null;
      }
      const bucket = /^[a-zA-Z0-9._-]{1,63}$/.test(rawBucket) ? rawBucket : 'panneau_publicitaire';
      return { url: `${parsed.protocol}//${parsed.host}`, serviceKey, bucket };
    } catch {
      return null;
    }
  }

  function normalizeSupabaseObjectPath(rawPath: string): string | null {
    const cleaned = String(rawPath || '').trim().replace(/^\/+/, '').split('?')[0];
    if (!cleaned || cleaned.includes('..') || cleaned.includes('\\')) return null;
    if (!/^panneau_publicitaire\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp|mp4|mov|webm|mp3|wav|ogg|m4a|aac)$/i.test(cleaned)) {
      return null;
    }
    return cleaned;
  }

  function extractSupabaseObjectPathFromUrl(rawUrl: string, expectedOrigin: string, expectedBucket: string): string | null {
    const trimmed = String(rawUrl || '').trim().split('?')[0];
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      if (`${parsed.protocol}//${parsed.host}` !== expectedOrigin) return null;
      const prefix = `/storage/v1/object/public/${expectedBucket}/`;
      if (!parsed.pathname.startsWith(prefix)) return null;
      const rel = decodeURIComponent(parsed.pathname.slice(prefix.length));
      return normalizeSupabaseObjectPath(rel);
    } catch {
      return null;
    }
  }

  async function deleteSupabaseObjectByPath(objectPath: string): Promise<{ ok: boolean; status: number }> {
    const cfg = getSupabaseStorageConfig();
    if (!cfg) return { ok: false, status: 503 };
    const safePath = normalizeSupabaseObjectPath(objectPath);
    if (!safePath) return { ok: false, status: 400 };
    const encodedPath = safePath.split('/').map(encodeURIComponent).join('/');
    const resp = await fetch(`${cfg.url}/storage/v1/object/${encodeURIComponent(cfg.bucket)}/${encodedPath}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${cfg.serviceKey}`,
        apikey: cfg.serviceKey,
      },
    });
    if (resp.ok || resp.status === 404) return { ok: true, status: resp.status };
    return { ok: false, status: resp.status };
  }

  async function cleanupAdSupabaseMedia(ad: BillboardAd | undefined): Promise<void> {
    if (!ad) return;
    const cfg = getSupabaseStorageConfig();
    if (!cfg) return;
    const candidates = new Set<string>();
    const maybeCollect = (v: unknown) => {
      if (typeof v !== 'string') return;
      const objPath = extractSupabaseObjectPathFromUrl(v, cfg.url, cfg.bucket);
      if (objPath) candidates.add(objPath);
    };
    maybeCollect(ad.mediaUrl);
    maybeCollect(ad.imageUrl);
    maybeCollect(ad.videoUrl);
    maybeCollect(ad.audioUrl);
    if (Array.isArray(ad.imageUrls)) ad.imageUrls.forEach(maybeCollect);
    if (Array.isArray(ad.mediaItems)) {
      ad.mediaItems.forEach((m) => {
        maybeCollect(m?.mediaUrl);
        maybeCollect(m?.dataUrl);
      });
    }
    for (const objPath of candidates) {
      await deleteSupabaseObjectByPath(objPath).catch(() => {});
    }
  }

  app.post('/api/admin/media/supabase/sign-upload', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
    const cfg = getSupabaseStorageConfig();
    if (!cfg) {
      res.status(503).json({
        notConfigured: true,
        error: "Supabase Storage n'est pas encore configuré (ajoutez SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY dans les variables serveur).",
      });
      return;
    }

    const rawFileName = sanitizeText(req.body?.fileName, 160) || 'media.jpg';
    const kindRaw = sanitizeText(req.body?.kind, 12).toUpperCase();
    const kind: 'PHOTO' | 'VIDEO' | 'AUDIO' =
      kindRaw === 'VIDEO' ? 'VIDEO' : kindRaw === 'AUDIO' ? 'AUDIO' : 'PHOTO';
    const totalBytes = Number(req.body?.totalBytes);
    const extMatch = rawFileName.toLowerCase().match(/\.([a-z0-9]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const allowedMap =
      kind === 'VIDEO'
        ? BILLBOARD_VIDEO_EXT_MIME
        : kind === 'AUDIO'
          ? BILLBOARD_AUDIO_EXT_MIME
          : BILLBOARD_PHOTO_EXT_MIME;
    const resolvedMime = allowedMap[ext];
    if (!resolvedMime) {
      res.status(400).json({
        error:
          kind === 'VIDEO'
            ? 'Format vidéo non supporté (MP4, MOV, WEBM requis).'
            : kind === 'AUDIO'
              ? 'Format audio non supporté (MP3, WAV, OGG, M4A, WEBM requis).'
              : 'Format photo non supporté (JPG, PNG, WEBP requis).',
      });
      return;
    }

    const maxBytes =
      kind === 'VIDEO'
        ? MAX_SUPABASE_VIDEO_BYTES
        : kind === 'AUDIO'
          ? MAX_SUPABASE_AUDIO_BYTES
          : MAX_SUPABASE_PHOTO_BYTES;
    if (!Number.isFinite(totalBytes) || totalBytes <= 0 || totalBytes > maxBytes) {
      const sizeMb = Math.round((Number(totalBytes) || 0) / (1024 * 1024));
      res.status(400).json({
        error:
          kind === 'VIDEO'
            ? `Fichier trop lourd (${sizeMb} Mo, max 500 Mo / 5 min max).`
            : kind === 'AUDIO'
              ? `Audio trop lourd (${sizeMb} Mo, max 20 Mo).`
              : `Fichier trop lourd (${sizeMb} Mo, max 50 Mo).`,
      });
      return;
    }

    const baseName =
      rawFileName
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 48) || 'media';
    const objectPath = `panneau_publicitaire/${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${baseName}.${ext}`;
    const safePath = normalizeSupabaseObjectPath(objectPath);
    if (!safePath) {
      res.status(400).json({ error: 'Chemin média invalide.' });
      return;
    }

    try {
      const encodedPath = safePath.split('/').map(encodeURIComponent).join('/');
      const signResp = await fetch(
        `${cfg.url}/storage/v1/object/upload/sign/${encodeURIComponent(cfg.bucket)}/${encodedPath}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.serviceKey}`,
            apikey: cfg.serviceKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
        }
      );
      const signData = (await signResp.json().catch(() => ({}))) as { url?: string; token?: string; message?: string; error?: string };
      if (!signResp.ok || !signData.url) {
        const rawErr = String(signData.message || signData.error || `Erreur Supabase (${signResp.status})`);
        const friendlyErr = /exceeded|size|too large|413/i.test(rawErr)
          ? 'Fichier trop lourd pour le plan gratuit Supabase (max 50 Mo par fichier).'
          : /bucket/i.test(rawErr)
            ? `Bucket Supabase "${cfg.bucket}" introuvable. Créez-le en mode Public dans Supabase Storage.`
            : rawErr;
        res.status(signResp.status >= 400 && signResp.status < 600 ? signResp.status : 502).json({
          error: friendlyErr,
        });
        return;
      }

      const signedUrl = signData.url.startsWith('http')
        ? signData.url
        : `${cfg.url}/storage/v1${signData.url.startsWith('/') ? '' : '/'}${signData.url}`;
      const publicUrl = `${cfg.url}/storage/v1/object/public/${encodeURIComponent(cfg.bucket)}/${encodedPath}`;

      res.json({
        ok: true,
        signedUrl,
        token: signData.token || '',
        objectPath: safePath,
        publicUrl,
        mimeType: resolvedMime,
        bucket: cfg.bucket,
      });
    } catch (err) {
      console.error('Supabase sign-upload error:', err);
      res.status(502).json({ error: 'Connexion vers Supabase Storage impossible. Vérifiez SUPABASE_URL et votre réseau.' });
    }
  });

  app.delete('/api/admin/media/supabase/object', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
    const cfg = getSupabaseStorageConfig();
    if (!cfg) {
      res.status(503).json({
        notConfigured: true,
        error: "Supabase Storage n'est pas encore configuré.",
      });
      return;
    }

    const rawPath = typeof req.body?.objectPath === 'string' ? req.body.objectPath : '';
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const safePath = rawPath
      ? normalizeSupabaseObjectPath(rawPath)
      : extractSupabaseObjectPathFromUrl(rawUrl, cfg.url, cfg.bucket);

    if (!safePath) {
      res.status(400).json({ error: 'Chemin média Supabase invalide.' });
      return;
    }

    try {
      const result = await deleteSupabaseObjectByPath(safePath);
      if (!result.ok) {
        res.status(result.status >= 400 && result.status < 600 ? result.status : 502).json({
          error: `Suppression Supabase échouée (${result.status}).`,
        });
        return;
      }
      res.json({ ok: true, deletedPath: safePath });
    } catch (err) {
      console.error('Supabase delete object error:', err);
      res.status(502).json({ error: 'Impossible de supprimer le fichier sur Supabase Storage.' });
    }
  });

  // =========================================================================
  // CLOUDINARY GRATUIT (Sans carte bancaire, zéro Blaze, zéro /tmp, suppression Admin uniquement)
  // =========================================================================
  function getCloudinaryConfig(): { cloudName: string; apiKey: string; apiSecret: string; folder: string } | null {
    let cloudName = (
      process.env.CLOUDINARY_CLOUD_NAME ||
      process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ||
      process.env.VITE_CLOUDINARY_CLOUD_NAME ||
      ''
    ).trim();
    let apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
    let apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();
    const rawCloudinaryUrl = (process.env.CLOUDINARY_URL || '').trim();
    if (rawCloudinaryUrl && (!cloudName || !apiKey || !apiSecret)) {
      try {
        const parsed = new URL(rawCloudinaryUrl);
        if (parsed.protocol === 'cloudinary:') {
          const uKey = decodeURIComponent(parsed.username || '').trim();
          const uSecret = decodeURIComponent(parsed.password || '').trim();
          const uCloud = (parsed.hostname || '').trim();
          if (uKey && uSecret && uCloud) {
            apiKey = apiKey || uKey;
            apiSecret = apiSecret || uSecret;
            cloudName = cloudName || uCloud;
          }
        }
      } catch {
        // ignore invalid CLOUDINARY_URL format
      }
    }
    const rawFolder = (
      process.env.CLOUDINARY_FOLDER ||
      process.env.NEXT_PUBLIC_CLOUDINARY_FOLDER ||
      'panneau_publicitaire'
    ).trim();
    if (!cloudName || !apiKey || !apiSecret) return null;
    if (/^(TON_API_KEY|TON_API_SECRET|YOUR_API_KEY|YOUR_API_SECRET|API_KEY|API_SECRET)$/i.test(apiKey) ||
        /^(TON_API_KEY|TON_API_SECRET|YOUR_API_KEY|YOUR_API_SECRET|API_KEY|API_SECRET)$/i.test(apiSecret)) {
      return null;
    }
    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(cloudName)) return null;
    const folder = /^[a-zA-Z0-9_-]{1,64}$/.test(rawFolder) ? rawFolder : 'panneau_publicitaire';
    return { cloudName, apiKey, apiSecret, folder };
  }

  function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string): string {
    const serialized = Object.keys(params)
      .filter((k) => params[k] !== undefined && params[k] !== null && String(params[k]) !== '')
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join('&');
    return crypto.createHash('sha1').update(`${serialized}${apiSecret}`).digest('hex');
  }

  function isAllowedCloudinaryPublicId(publicId: string, folder: string): boolean {
    if (!publicId || publicId.includes('..') || publicId.includes('\\')) return false;
    const escapedFolder = folder.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^${escapedFolder}/[a-zA-Z0-9._-]+$`).test(publicId);
  }

  function extractCloudinaryAssetFromUrl(
    rawUrl: string,
    cloudName: string,
    folder: string
  ): { resourceType: 'image' | 'video' | 'raw'; publicId: string } | null {
    const trimmed = String(rawUrl || '').trim().split('?')[0];
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'res.cloudinary.com') return null;
      const escapedCloud = cloudName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = parsed.pathname.match(
        new RegExp(`^/${escapedCloud}/(image|video|raw)/upload/(?:v\\d+/)?(.+)$`, 'i')
      );
      if (!match) return null;
      const resourceType = match[1].toLowerCase() as 'image' | 'video' | 'raw';
      const withoutExt = decodeURIComponent(match[2]).replace(/\.[a-z0-9]{1,8}$/i, '');
      if (!isAllowedCloudinaryPublicId(withoutExt, folder)) return null;
      return { resourceType, publicId: withoutExt };
    } catch {
      return null;
    }
  }

  async function destroyCloudinaryAsset(
    resourceType: 'image' | 'video' | 'raw',
    publicId: string
  ): Promise<{ ok: boolean; status: number }> {
    const cfg = getCloudinaryConfig();
    if (!cfg) return { ok: false, status: 503 };
    if (!isAllowedCloudinaryPublicId(publicId, cfg.folder)) return { ok: false, status: 400 };
    const timestamp = Math.floor(Date.now() / 1000);
    const params = { invalidate: 'true', public_id: publicId, timestamp };
    const signature = signCloudinaryParams(params, cfg.apiSecret);
    const body = new URLSearchParams({
      public_id: publicId,
      invalidate: 'true',
      timestamp: String(timestamp),
      api_key: cfg.apiKey,
      signature,
    });
    const resp = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/${resourceType}/destroy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    return { ok: resp.ok, status: resp.status };
  }

  async function cleanupAdCloudinaryMedia(ad: BillboardAd | undefined): Promise<void> {
    if (!ad) return;
    const cfg = getCloudinaryConfig();
    if (!cfg) return;
    const seen = new Set<string>();
    const targets: Array<{ resourceType: 'image' | 'video' | 'raw'; publicId: string }> = [];
    const maybeCollect = (v: unknown) => {
      if (typeof v !== 'string') return;
      const asset = extractCloudinaryAssetFromUrl(v, cfg.cloudName, cfg.folder);
      if (!asset) return;
      const key = `${asset.resourceType}:${asset.publicId}`;
      if (!seen.has(key)) {
        seen.add(key);
        targets.push(asset);
      }
    };
    maybeCollect(ad.mediaUrl);
    maybeCollect(ad.imageUrl);
    maybeCollect(ad.videoUrl);
    maybeCollect(ad.audioUrl);
    if (Array.isArray(ad.imageUrls)) ad.imageUrls.forEach(maybeCollect);
    if (Array.isArray(ad.mediaItems)) {
      ad.mediaItems.forEach((m) => {
        maybeCollect(m?.mediaUrl);
        maybeCollect(m?.dataUrl);
      });
    }
    for (const target of targets) {
      await destroyCloudinaryAsset(target.resourceType, target.publicId).catch(() => {});
    }
  }

  app.post('/api/admin/media/cloudinary/sign-upload', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
    const cfg = getCloudinaryConfig();
    if (!cfg) {
      res.status(503).json({
        notConfigured: true,
        error: "Cloudinary n'est pas encore configuré (ajoutez CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY et CLOUDINARY_API_SECRET dans les variables serveur).",
      });
      return;
    }

    const rawFileName = sanitizeText(req.body?.fileName, 160) || 'media.jpg';
    const kindRaw = sanitizeText(req.body?.kind, 12).toUpperCase();
    const kind: 'PHOTO' | 'VIDEO' | 'AUDIO' =
      kindRaw === 'VIDEO' ? 'VIDEO' : kindRaw === 'AUDIO' ? 'AUDIO' : 'PHOTO';
    const totalBytes = Number(req.body?.totalBytes);
    const extMatch = rawFileName.toLowerCase().match(/\.([a-z0-9]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const allowedMap =
      kind === 'VIDEO'
        ? BILLBOARD_VIDEO_EXT_MIME
        : kind === 'AUDIO'
          ? BILLBOARD_AUDIO_EXT_MIME
          : BILLBOARD_PHOTO_EXT_MIME;
    const resolvedMime = allowedMap[ext];
    if (!resolvedMime) {
      res.status(400).json({
        error:
          kind === 'VIDEO'
            ? 'Format vidéo non supporté (MP4, MOV, WEBM requis).'
            : kind === 'AUDIO'
              ? 'Format audio non supporté (MP3, WAV, OGG, M4A, WEBM requis).'
              : 'Format photo non supporté (JPG, PNG, WEBP requis).',
      });
      return;
    }

    const maxBytes =
      kind === 'VIDEO'
        ? MAX_SUPABASE_VIDEO_BYTES
        : kind === 'AUDIO'
          ? MAX_SUPABASE_AUDIO_BYTES
          : MAX_SUPABASE_PHOTO_BYTES;
    if (!Number.isFinite(totalBytes) || totalBytes <= 0 || totalBytes > maxBytes) {
      const sizeMb = Math.round((Number(totalBytes) || 0) / (1024 * 1024));
      res.status(400).json({
        error:
          kind === 'VIDEO'
            ? `Fichier trop lourd (${sizeMb} Mo, max 500 Mo / 5 min max).`
            : kind === 'AUDIO'
              ? `Audio trop lourd (${sizeMb} Mo, max 20 Mo).`
              : `Fichier trop lourd (${sizeMb} Mo, max 50 Mo).`,
      });
      return;
    }

    const baseName =
      rawFileName
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 48) || 'media';
    const resourceType: 'image' | 'video' = kind === 'PHOTO' ? 'image' : 'video';
    const publicId = `${cfg.folder}/${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${baseName}`;
    if (!isAllowedCloudinaryPublicId(publicId, cfg.folder)) {
      res.status(400).json({ error: 'Identifiant média invalide.' });
      return;
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signCloudinaryParams({ public_id: publicId, timestamp }, cfg.apiSecret);
    const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/${resourceType}/upload`;

    res.json({
      ok: true,
      uploadUrl,
      cloudName: cfg.cloudName,
      apiKey: cfg.apiKey,
      timestamp,
      signature,
      publicId,
      folder: cfg.folder,
      resourceType,
      mimeType: resolvedMime,
    });
  });

  app.post('/api/client/media/cloudinary/sign-avatar', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const cfg = getCloudinaryConfig();
    if (!cfg) {
      res.status(503).json({
        notConfigured: true,
        error: "Cloudinary n'est pas encore configuré côté serveur.",
      });
      return;
    }

    const rawFileName = sanitizeText(req.body?.fileName, 160) || 'avatar.jpg';
    const totalBytes = Number(req.body?.totalBytes);
    const extMatch = rawFileName.toLowerCase().match(/\.([a-z0-9]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const resolvedMime = BILLBOARD_PHOTO_EXT_MIME[ext];
    if (!resolvedMime) {
      res.status(400).json({ error: 'Format photo non supporté (JPG, PNG, WEBP requis).' });
      return;
    }

    const maxAvatarBytes = 10 * 1024 * 1024;
    if (!Number.isFinite(totalBytes) || totalBytes <= 0 || totalBytes > maxAvatarBytes) {
      const sizeMb = Math.round((Number(totalBytes) || 0) / (1024 * 1024));
      res.status(400).json({ error: `Photo trop lourde (${sizeMb} Mo, max 10 Mo).` });
      return;
    }

    const safeOwner = (req.authUser?.id || 'client').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
    const baseName =
      rawFileName
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 32) || 'avatar';
    const publicId = `${cfg.folder}/avatar_${safeOwner}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}_${baseName}`;
    if (!isAllowedCloudinaryPublicId(publicId, cfg.folder)) {
      res.status(400).json({ error: 'Identifiant photo invalide.' });
      return;
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signCloudinaryParams({ public_id: publicId, timestamp }, cfg.apiSecret);
    const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/upload`;

    res.json({
      ok: true,
      uploadUrl,
      cloudName: cfg.cloudName,
      apiKey: cfg.apiKey,
      timestamp,
      signature,
      publicId,
      folder: cfg.folder,
      resourceType: 'image' as const,
      mimeType: resolvedMime,
    });
  });

  app.delete('/api/admin/media/cloudinary/asset', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
    const cfg = getCloudinaryConfig();
    if (!cfg) {
      res.status(503).json({
        notConfigured: true,
        error: "Cloudinary n'est pas encore configuré.",
      });
      return;
    }

    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const rawPublicId = typeof req.body?.publicId === 'string' ? req.body.publicId.trim() : '';
    const rawType = typeof req.body?.resourceType === 'string' ? req.body.resourceType.toLowerCase() : 'image';
    const parsedAsset = rawUrl
      ? extractCloudinaryAssetFromUrl(rawUrl, cfg.cloudName, cfg.folder)
      : rawPublicId && isAllowedCloudinaryPublicId(rawPublicId, cfg.folder)
        ? {
            resourceType: (rawType === 'video' ? 'video' : rawType === 'raw' ? 'raw' : 'image') as 'image' | 'video' | 'raw',
            publicId: rawPublicId,
          }
        : null;

    if (!parsedAsset) {
      res.status(400).json({ error: 'Référence média Cloudinary invalide.' });
      return;
    }

    try {
      const result = await destroyCloudinaryAsset(parsedAsset.resourceType, parsedAsset.publicId);
      if (!result.ok) {
        res.status(result.status >= 400 && result.status < 600 ? result.status : 502).json({
          error: `Suppression Cloudinary échouée (${result.status}).`,
        });
        return;
      }
      res.json({ ok: true, deletedPublicId: parsedAsset.publicId });
    } catch (err) {
      console.error('Cloudinary destroy error:', err);
      res.status(502).json({ error: 'Impossible de supprimer le fichier sur Cloudinary.' });
    }
  });

  app.get('/media/panneau_publicitaire/:filename', async (req, res) => {
    const rawName = String(req.params.filename || '').trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(rawName)) {
      res.status(404).end();
      return;
    }
    const extMatch = rawName.toLowerCase().match(/\.([a-z0-9]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const mimeType =
      BILLBOARD_PHOTO_EXT_MIME[ext] || BILLBOARD_VIDEO_EXT_MIME[ext] || BILLBOARD_AUDIO_EXT_MIME[ext];
    if (!mimeType) {
      res.status(404).end();
      return;
    }
    const candidateDirs = [BILLBOARD_MEDIA_DIR, BUNDLED_MEDIA_DIR];
    let resolvedPath: string | null = null;
    for (const dir of candidateDirs) {
      const candidate = path.resolve(dir, rawName);
      if (!candidate.startsWith(dir + path.sep)) {
        res.status(403).end();
        return;
      }
      if (fs.existsSync(candidate)) {
        resolvedPath = candidate;
        break;
      }
    }
    if (!resolvedPath) {
      res.status(404).end();
      return;
    }

    try {
      const stat = await fs.promises.stat(resolvedPath);
      if (!stat.isFile()) {
        res.status(404).end();
        return;
      }

      res.setHeader('Content-Type', mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=86400');

      const rangeHeader = req.headers.range;
      if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
        if (stat.size === 0) {
          res.status(416).setHeader('Content-Range', 'bytes */0').end();
          return;
        }
        const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
        const start = startStr ? Math.min(stat.size - 1, Math.max(0, Number(startStr))) : 0;
        const end = endStr ? Math.min(stat.size - 1, Math.max(start, Number(endStr))) : stat.size - 1;
        const chunkLen = end - start + 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
        res.setHeader('Content-Length', String(chunkLen));
        fs.createReadStream(resolvedPath, { start, end }).pipe(res);
        return;
      }

      res.setHeader('Content-Length', String(stat.size));
      fs.createReadStream(resolvedPath).pipe(res);
    } catch {
      res.status(404).end();
    }
  });

  // ---------------------------------------------------------------------------
  // ANTI-IA / DETECTION FAUX DOCUMENTS, HIERARCHIE 9 NIVEAUX, CODES D'ACCES & VERIFICATION IDENTITE
  // ---------------------------------------------------------------------------
  app.post('/api/documents/analyze-authenticity', async (req, res) => {
    const ip = getClientIp(req);
    const rate = checkPublicActionRateLimit(`docauth:${ip}`, 40, 10 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({ error: 'Trop de vérifications. Veuillez patienter un instant.' });
      return;
    }
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    const docKind = req.body?.docKind === 'DIPLOMA' ? 'DIPLOMA' : 'IDENTITY';
    const clientSignals = Array.isArray(req.body?.clientSignals)
      ? req.body.clientSignals.map((s: unknown) => sanitizeText(s, 60)).filter(Boolean)
      : [];
    if (!dataUrl || dataUrl.length > 5_200_000) {
      res.status(400).json({ error: 'Document manquant ou trop volumineux.' });
      return;
    }
    const result = await analyzeDocumentServerAuthenticity(dataUrl, docKind, clientSignals);
    res.json(result);
  });

  app.post('/api/identity-verifications/submit', optionalAuth, (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    const rate = checkPublicActionRateLimit(`idv:${ip}`, 20, 10 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({ error: 'Trop de soumissions. Patientez.' });
      return;
    }
    const db = getDb();
    const idDocPhotoUrl = isSafeAttachmentDataUrl(req.body?.idDocPhotoUrl) || isSafeRemoteMediaUrl(req.body?.idDocPhotoUrl);
    if (!idDocPhotoUrl) {
      res.status(400).json({ error: "Photo de pièce d'identité requise." });
      return;
    }
    const authResult = req.body?.authenticity as DocumentAuthenticityResult | undefined;
    if (authResult?.verdict === 'DOCUMENT_NON_AUTHENTIQUE') {
      res.status(400).json({
        error: 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL',
      });
      return;
    }
    const idDocTypeRaw = sanitizeText(req.body?.idDocType, 40).toUpperCase() as IdentityDocumentType;
    const idDocType: IdentityDocumentType = VALID_ID_DOC_TYPES.includes(idDocTypeRaw)
      ? idDocTypeRaw
      : 'CARTE_ELECTEUR';
    const accountTypeRaw = sanitizeText(req.body?.accountType, 20).toUpperCase();
    const accountType: IdentityVerificationRecord['accountType'] =
      accountTypeRaw === 'VENDEUR' ||
      accountTypeRaw === 'FOURNISSEUR' ||
      accountTypeRaw === 'ENTREPRISE' ||
      accountTypeRaw === 'EMPLOYE'
        ? accountTypeRaw
        : 'EXPERT';
    const now = new Date().toISOString();
    const rec: IdentityVerificationRecord = {
      id: `idv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      userId: sanitizeText(req.body?.userId, 80) || req.authUser?.id || undefined,
      providerId: sanitizeText(req.body?.providerId, 80) || undefined,
      matricule: sanitizeText(req.body?.matricule, 40) || undefined,
      fullName: sanitizeText(req.body?.fullName, 120) || 'Membre NAYOPRO',
      phone: sanitizeText(req.body?.phone, 40) || '',
      email: sanitizeText(req.body?.email, 120) || undefined,
      accountType,
      province: sanitizeText(req.body?.province, 60) || 'Kinshasa',
      commune: sanitizeText(req.body?.commune, 60) || 'Gombe',
      addressExact: sanitizeText(req.body?.addressExact, 160) || undefined,
      idDocType,
      idDocPhotoUrl,
      diplomaDocUrl: isSafeAttachmentDataUrl(req.body?.diplomaDocUrl) || isSafeRemoteMediaUrl(req.body?.diplomaDocUrl),
      diplomaAutoVerified: Boolean(req.body?.diplomaAutoVerified),
      authenticity: authResult || {
        verdict: 'DOCUMENT_AUTHENTIQUE',
        confidence: 0.8,
        message: 'DOCUMENT AUTHENTIQUE',
        signals: ['VERIFIED_ON_SUBMIT'],
        checkedBy: 'CLIENT_HEURISTICS',
        checkedAt: now,
      },
      status: 'EN_ATTENTE',
      submittedAt: now,
      updatedAt: now,
    };
    db.identityVerifications.unshift(rec);
    saveDatabase();
    res.status(201).json({ record: rec });
  });

  // Authentification Employé (Code d'accès du Poste + Mot de passe fixé par le Patron)
  app.post('/api/employee/login', (req, res) => {
    const ip = getClientIp(req);
    const rateKey = `emp:${ip}`;
    const limit = checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({ error: 'Trop de tentatives. Réessayez plus tard.' });
      return;
    }
    const accessCodeRaw = sanitizeText(req.body?.accessCode, 40).toUpperCase().replace(/\s+/g, '');
    const passwordRaw = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!accessCodeRaw || !passwordRaw) {
      res.status(400).json({ error: "Veuillez saisir votre Code d'Accès et votre mot de passe." });
      return;
    }
    const db = getDb();
    const codeRec = db.postAccessCodes.find((c) => c.accessCode.toUpperCase() === accessCodeRaw);
    if (!codeRec) {
      recordAuthFailure(rateKey);
      res.status(401).json({ error: "Code d'Accès inconnu." });
      return;
    }
    if (codeRec.status !== 'ACTIF') {
      recordPatronSecurityAlert({
        actorName: codeRec.employeeName,
        actorRoleCode: codeRec.roleCode,
        accessCode: codeRec.accessCode,
        attemptedAction: `Tentative de connexion avec un Code d'Accès ${codeRec.status}`,
      });
      res.status(403).json({
        error: "Code d'Accès bloqué ou révoqué par le Patron NAYOPRO.",
        code: 'EMPLOYEE_ACCESS_REVOKED',
      });
      return;
    }
    if (!verifyPassword(passwordRaw, codeRec.passwordHash)) {
      recordAuthFailure(rateKey);
      res.status(401).json({ error: 'Mot de passe employé incorrect.' });
      return;
    }
    const dossier = db.employeeDossiers.find((d) => d.id === codeRec.dossierId);
    const post = db.staffPosts.find((p) => p.id === codeRec.postId);
    if (!dossier || dossier.status !== 'ACTIF' || !post || post.status === 'DESACTIVE') {
      res.status(403).json({ error: 'Compte employé ou poste suspendu par le Patron.' });
      return;
    }
    clearAuthFailures(rateKey);
    const now = new Date().toISOString();
    codeRec.lastLoginAt = now;
    db.employeeActivityLogs.unshift({
      id: `elog-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      accessCode: codeRec.accessCode,
      dossierId: dossier.id,
      employeeName: dossier.fullName,
      roleCode: post.roleCode,
      cityOrCountry: post.cityOrCountry,
      actionType: 'CONNEXION',
      detail: `Connexion réussie au poste ${post.title} (${post.cityOrCountry})`,
      createdAt: now,
    });
    if (db.employeeActivityLogs.length > 500) {
      db.employeeActivityLogs = db.employeeActivityLogs.slice(0, 500);
    }
    saveDatabase();

    const { token } = signEmployeeToken({
      dossierId: dossier.id,
      postId: post.id,
      accessCodeId: codeRec.id,
      accessCode: codeRec.accessCode,
      roleCode: post.roleCode,
      hierarchyLevel: post.hierarchyLevel,
      cityOrCountry: post.cityOrCountry,
    });
    res.json({
      token,
      session: {
        dossierId: dossier.id,
        postId: post.id,
        postTitle: post.title,
        employeeName: dossier.fullName,
        roleCode: post.roleCode,
        hierarchyLevel: post.hierarchyLevel,
        cityOrCountry: post.cityOrCountry,
        accessCode: codeRec.accessCode,
        phone: dossier.phone,
        delegatedAuth: db.patronDelegatedAuth,
        loginAt: now,
      },
    });
  });

  app.post('/api/employee/logout', (req, res) => {
    const payload = extractEmployeeTokenFromReq(req);
    if (payload) {
      employeeSessionActivity.delete(payload.jti);
      const db = getDb();
      const dossier = db.employeeDossiers.find((d) => d.id === payload.dossierId);
      db.employeeActivityLogs.unshift({
        id: `elog-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        accessCode: payload.accessCode,
        dossierId: payload.dossierId,
        employeeName: dossier?.fullName || payload.accessCode,
        roleCode: payload.roleCode,
        cityOrCountry: payload.cityOrCountry,
        actionType: 'DECONNEXION',
        detail: sanitizeText(req.body?.reason, 120) || 'Déconnexion session employé',
        createdAt: new Date().toISOString(),
      });
      saveDatabase();
    }
    res.json({ ok: true });
  });

  app.get('/api/employee/workspace', requireEmployeeAuth, (req: EmployeeAuthenticatedRequest, res) => {
    const emp = req.employeeAuth!;
    const db = getDb();
    const post = db.staffPosts.find((p) => p.id === emp.postId)!;
    const dossier = db.employeeDossiers.find((d) => d.id === emp.dossierId)!;
    const del = db.patronDelegatedAuth;

    const myReports = db.hierarchyReports.filter((r) => r.authorDossierId === emp.dossierId);
    let inboxReports: HierarchyReportRecord[] = [];
    if (emp.roleCode === 'DIRECTEUR_ADJOINT') {
      inboxReports = db.hierarchyReports.filter(
        (r) =>
          r.authorRoleCode === 'DIRECTEUR_NATIONAL_RDC' ||
          r.authorRoleCode === 'DIRECTEUR_INTERNATIONAL' ||
          r.targetRoleCode === 'DIRECTEUR_ADJOINT'
      );
    } else if (emp.roleCode === 'SECRETAIRE_GENERALE') {
      inboxReports = db.hierarchyReports.filter((r) => r.authorRoleCode !== 'SECRETAIRE_GENERALE');
    } else if (emp.roleCode === 'DIRECTEUR_NATIONAL_RDC') {
      inboxReports = db.hierarchyReports.filter((r) => r.authorRoleCode === 'DIRECTEUR_PROVINCIAL');
    } else if (emp.roleCode === 'DIRECTEUR_INTERNATIONAL') {
      inboxReports = db.hierarchyReports.filter(
        (r) =>
          r.authorRoleCode === 'DELEGUE_COMMERCIAL' &&
          !/kinshasa|lubumbashi|goma|matadi|kisangani|mbuji|bukavu/i.test(r.cityOrCountry)
      );
    } else if (emp.roleCode === 'DIRECTEUR_PROVINCIAL') {
      inboxReports = db.hierarchyReports.filter((r) => r.authorRoleCode === 'DELEGUE_COMMERCIAL');
    } else if (emp.roleCode === 'DELEGUE_COMMERCIAL') {
      inboxReports = db.hierarchyReports.filter((r) => r.authorRoleCode === 'AGENT_TERRAIN');
    }

    // Données strictement cloisonnées par poste (jamais de mot de passe, code site, ou coffre Patron)
    const cityNorm = normalizeSearchStr(emp.cityOrCountry);
    const cityExperts =
      emp.roleCode === 'DELEGUE_COMMERCIAL'
        ? db.providers
            .filter(
              (p) =>
                normalizeSearchStr(p.commune).includes(cityNorm) ||
                normalizeSearchStr(p.province || '').includes(cityNorm) ||
                cityNorm.includes(normalizeSearchStr(p.commune))
            )
            .slice(0, 60)
            .map((p) => sanitizePublicProvider(p))
        : [];

    const accountantFinances =
      emp.roleCode === 'COMPTABLE_FINANCIER'
        ? {
            recentPayments: db.payments.slice(0, 80).map((pay) => ({
              id: pay.id,
              providerName: pay.providerName,
              matricule: pay.matricule,
              operator: pay.operator,
              amountCdf: pay.amountCdf,
              status: pay.status,
              transactionRef: pay.transactionRef,
              createdAt: pay.createdAt,
            })),
            employeePayouts: db.employeePayments.slice(0, 50),
          }
        : null;

    const marketingData =
      emp.roleCode === 'MARKETING'
        ? {
            ads: db.billboardAds.slice(0, 50).map((ad) => ({
              id: ad.id,
              title: ad.title,
              status: ad.status,
              vues_totales: ad.vues_totales ?? ad.vues ?? 0,
              actions_click: ad.actions_click ?? ad.clics_voir ?? 0,
              mediaType: ad.mediaType,
              photoDataUrl: ad.photoDataUrl,
              imageUrl: ad.imageUrl,
            })),
          }
        : null;

    const receptionistData =
      emp.roleCode === 'RECEPTIONNISTE'
        ? {
            recentCalls: db.callLogs.slice(0, 40),
            recentMessages: db.contactMessages.slice(0, 40),
          }
        : null;

    let identityQueue: IdentityVerificationRecord[] = [];
    if (
      (emp.roleCode === 'DIRECTEUR_ADJOINT' && del.directeurAdjointCanValidateIds) ||
      (emp.roleCode === 'SECRETAIRE_GENERALE' && del.secretaireCanPrepareIdList)
    ) {
      identityQueue = db.identityVerifications.slice(0, 120);
    } else if (emp.roleCode === 'DELEGUE_COMMERCIAL' && del.delegueCanVerifyCityIds) {
      identityQueue = db.identityVerifications.filter(
        (idv) =>
          normalizeSearchStr(idv.commune).includes(cityNorm) ||
          normalizeSearchStr(idv.province).includes(cityNorm) ||
          cityNorm.includes(normalizeSearchStr(idv.commune))
      );
    }

    res.json({
      session: {
        dossierId: dossier.id,
        postId: post.id,
        postTitle: post.title,
        employeeName: dossier.fullName,
        roleCode: post.roleCode,
        hierarchyLevel: post.hierarchyLevel,
        cityOrCountry: post.cityOrCountry,
        accessCode: emp.accessCode,
        phone: dossier.phone,
        delegatedAuth: del,
      },
      post: {
        id: post.id,
        title: post.title,
        roleCode: post.roleCode,
        hierarchyLevel: post.hierarchyLevel,
        scope: post.scope,
        cityOrCountry: post.cityOrCountry,
        description: post.description,
      },
      myReports,
      inboxReports,
      cityExperts,
      accountantFinances,
      marketingData,
      receptionistData,
      identityQueue,
      mySalaryPayments: db.employeePayments.filter((p) => p.dossierId === emp.dossierId),
    });
  });

  app.post('/api/employee/activity', requireEmployeeAuth, (req: EmployeeAuthenticatedRequest, res) => {
    const emp = req.employeeAuth!;
    const db = getDb();
    const actionTypeRaw = sanitizeText(req.body?.actionType, 30).toUpperCase();
    const actionType: EmployeeActivityLog['actionType'] =
      actionTypeRaw === 'ENVOI_RAPPORT' || actionTypeRaw === 'ACTION_METIER' || actionTypeRaw === 'TENTATIVE_BLOQUEE'
        ? actionTypeRaw
        : 'CLIC';
    db.employeeActivityLogs.unshift({
      id: `elog-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      accessCode: emp.accessCode,
      dossierId: emp.dossierId,
      employeeName: emp.employeeName,
      roleCode: emp.roleCode,
      cityOrCountry: emp.cityOrCountry,
      actionType,
      detail: sanitizeText(req.body?.detail, 240) || 'Action interface employé',
      createdAt: new Date().toISOString(),
    });
    if (db.employeeActivityLogs.length > 500) {
      db.employeeActivityLogs = db.employeeActivityLogs.slice(0, 500);
    }
    saveDatabase();
    res.json({ ok: true });
  });

  app.post('/api/employee/security-breach', requireEmployeeAuth, (req: EmployeeAuthenticatedRequest, res) => {
    const emp = req.employeeAuth!;
    const attemptedAction = sanitizeText(req.body?.attemptedAction, 240) || 'Tentative d’ouverture Vue Boss / Code du site / Paramètres';
    recordPatronSecurityAlert({
      actorName: emp.employeeName,
      actorRoleCode: emp.roleCode,
      accessCode: emp.accessCode,
      attemptedAction,
      severity: 'CRITIQUE',
    });
    const db = getDb();
    db.employeeActivityLogs.unshift({
      id: `elog-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      accessCode: emp.accessCode,
      dossierId: emp.dossierId,
      employeeName: emp.employeeName,
      roleCode: emp.roleCode,
      cityOrCountry: emp.cityOrCountry,
      actionType: 'TENTATIVE_BLOQUEE',
      detail: attemptedAction,
      createdAt: new Date().toISOString(),
    });
    saveDatabase();
    res.status(403).json({
      error: 'VUE BOSS - NON AUTORISÉE',
      alertSentToPatron: true,
    });
  });

  app.post('/api/employee/reports', requireEmployeeAuth, (req: EmployeeAuthenticatedRequest, res) => {
    const emp = req.employeeAuth!;
    const title = sanitizeText(req.body?.title, 140);
    const summary = sanitizeText(req.body?.summary, 2000);
    if (!title || !summary) {
      res.status(400).json({ error: 'Titre et résumé du rapport journalier requis.' });
      return;
    }
    const db = getDb();
    const now = new Date().toISOString();
    const targetRoleCode = getNextTargetRoleForReport(emp.roleCode);
    const report: HierarchyReportRecord = {
      id: `hrep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      authorDossierId: emp.dossierId,
      authorName: emp.employeeName,
      authorRoleCode: emp.roleCode,
      authorLevel: emp.hierarchyLevel,
      cityOrCountry: emp.cityOrCountry,
      targetRoleCode,
      title,
      summary,
      metrics: req.body?.metrics && typeof req.body.metrics === 'object' ? req.body.metrics : undefined,
      photoProofDataUrl: isSafeAttachmentDataUrl(req.body?.photoProofDataUrl),
      status: 'SOUMIS',
      createdAt: now,
      updatedAt: now,
    };
    db.hierarchyReports.unshift(report);
    db.employeeActivityLogs.unshift({
      id: `elog-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      accessCode: emp.accessCode,
      dossierId: emp.dossierId,
      employeeName: emp.employeeName,
      roleCode: emp.roleCode,
      cityOrCountry: emp.cityOrCountry,
      actionType: 'ENVOI_RAPPORT',
      detail: `Rapport journalier envoyé vers ${targetRoleCode} : ${title}`,
      createdAt: now,
    });
    saveDatabase();
    res.status(201).json({ report });
  });

  app.post('/api/employee/reports/consolidate', requireEmployeeAuth, (req: EmployeeAuthenticatedRequest, res) => {
    const emp = req.employeeAuth!;
    if (emp.roleCode !== 'SECRETAIRE_GENERALE') {
      recordPatronSecurityAlert({
        actorName: emp.employeeName,
        actorRoleCode: emp.roleCode,
        accessCode: emp.accessCode,
        attemptedAction: 'Tentative de consolidation rapport Patron sans rôle Secrétaire Générale',
      });
      res.status(403).json({ error: 'Réservé uniquement à la Secrétaire Générale.' });
      return;
    }
    const reportIds = Array.isArray(req.body?.reportIds)
      ? req.body.reportIds.map((id: unknown) => sanitizeText(id, 80)).filter(Boolean)
      : [];
    const title = sanitizeText(req.body?.title, 160) || `Rapport Journalier Consolidé — ${new Date().toLocaleDateString('fr-FR')}`;
    const summary = sanitizeText(req.body?.summary, 4000);
    if (!summary) {
      res.status(400).json({ error: 'Résumé consolidé requis pour le Patron.' });
      return;
    }
    const db = getDb();
    const now = new Date().toISOString();
    for (const r of db.hierarchyReports) {
      if (reportIds.includes(r.id) && r.status === 'SOUMIS') {
        r.status = 'VU_SUPERVISEUR';
        r.updatedAt = now;
      }
    }
    const consolidated: HierarchyReportRecord = {
      id: `hrep-patron-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      authorDossierId: emp.dossierId,
      authorName: emp.employeeName,
      authorRoleCode: 'SECRETAIRE_GENERALE',
      authorLevel: 3,
      cityOrCountry: emp.cityOrCountry,
      targetRoleCode: 'PATRON_FONDATEUR',
      title,
      summary,
      consolidatedReportIds: reportIds,
      status: 'CONSOLIDE_SECRETAIRE',
      createdAt: now,
      updatedAt: now,
    };
    db.hierarchyReports.unshift(consolidated);
    saveDatabase();
    res.status(201).json({ report: consolidated });
  });

  app.post('/api/employee/marketing/ad', requireEmployeeAuth, (req: EmployeeAuthenticatedRequest, res) => {
    const emp = req.employeeAuth!;
    if (emp.roleCode !== 'MARKETING') {
      res.status(403).json({ error: 'Action réservée au poste Marketing.' });
      return;
    }
    const title = sanitizeText(req.body?.title, 140);
    const photoUrl = isSafeAttachmentDataUrl(req.body?.photoDataUrl) || isSafeRemoteMediaUrl(req.body?.photoDataUrl);
    if (!title || !photoUrl) {
      res.status(400).json({ error: 'Titre et photo requis.' });
      return;
    }
    const db = getDb();
    const now = new Date().toISOString();
    const ad: BillboardAd = {
      id: `ad-mkt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      title,
      description: sanitizeText(req.body?.description, 400) || `Campagne publiée par ${emp.employeeName} (Marketing)`,
      photoDataUrl: photoUrl,
      imageUrl: photoUrl,
      mediaUrl: photoUrl,
      mediaType: 'PHOTO',
      position: 'HAUT',
      durationDays: 7,
      targetScope: 'RDC',
      targetProvince: 'Kinshasa',
      status: 'ACTIVE',
      isFounderAd: false,
      providerId: `emp-${emp.dossierId}`,
      providerName: emp.employeeName,
      accountCategory: 'ENTREPRISE',
      providerCommune: emp.cityOrCountry || 'Kinshasa',
      providerRating: 5,
      targetBlock: 'experts',
      visualKey: 'marketing-custom',
      amountCdf: 0,
      operator: 'M-Pesa',
      transactionRef: `MKT-${Date.now()}`,
      startAt: now,
      endAt: null,
      vues_totales: 0,
      actions_click: 0,
      createdAt: now,
    };
    db.billboardAds.unshift(ad);
    saveDatabase();
    res.status(201).json({ ad });
  });

  app.post('/api/employee/identity-verifications/:id/decision', requireEmployeeAuth, (req: EmployeeAuthenticatedRequest, res) => {
    const emp = req.employeeAuth!;
    const db = getDb();
    const del = db.patronDelegatedAuth;
    const rec = db.identityVerifications.find((r) => r.id === req.params.id);
    if (!rec) {
      res.status(404).json({ error: 'Dossier identité introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.decision, 30).toUpperCase();
    if (action === 'SUPPRIMER' || action === 'DELETE') {
      recordPatronSecurityAlert({
        actorName: emp.employeeName,
        actorRoleCode: emp.roleCode,
        accessCode: emp.accessCode,
        attemptedAction: `Tentative de suppression document identité (${rec.fullName})`,
      });
      res.status(403).json({ error: 'Interdit : aucun employé ne peut supprimer un document stocké.' });
      return;
    }
    const empDossier = db.employeeDossiers.find((d) => d.id === emp.dossierId);
    if (empDossier && rec.phone && empDossier.phone && normalizeKinshasaPhone(rec.phone) === normalizeKinshasaPhone(empDossier.phone)) {
      recordPatronSecurityAlert({
        actorName: emp.employeeName,
        actorRoleCode: emp.roleCode,
        accessCode: emp.accessCode,
        attemptedAction: 'Tentative d’auto-validation de sa propre identité',
      });
      res.status(403).json({ error: 'Auto-validation interdite.' });
      return;
    }
    const allowedDga = emp.roleCode === 'DIRECTEUR_ADJOINT' && del.directeurAdjointCanValidateIds;
    const allowedSec = emp.roleCode === 'SECRETAIRE_GENERALE' && del.secretaireCanPrepareIdList;
    const allowedDelegue =
      emp.roleCode === 'DELEGUE_COMMERCIAL' &&
      del.delegueCanVerifyCityIds &&
      (normalizeSearchStr(rec.commune).includes(normalizeSearchStr(emp.cityOrCountry)) ||
        normalizeSearchStr(emp.cityOrCountry).includes(normalizeSearchStr(rec.commune)));

    if (!allowedDga && !allowedSec && !allowedDelegue) {
      recordPatronSecurityAlert({
        actorName: emp.employeeName,
        actorRoleCode: emp.roleCode,
        accessCode: emp.accessCode,
        attemptedAction: `Tentative validation identité sans autorisation Patron (${rec.fullName})`,
      });
      res.status(403).json({ error: 'Autorisation du Patron requise pour valider cette identité.' });
      return;
    }
    if (action !== 'VALIDE' && action !== 'REFUSE' && action !== 'NOUVELLE_PHOTO_DEMANDEE') {
      res.status(400).json({ error: 'Décision invalide.' });
      return;
    }
    const now = new Date().toISOString();
    rec.status = action;
    rec.validatedByName = emp.employeeName;
    rec.validatedByRole = emp.roleCode;
    rec.validatedAt = now;
    rec.rejectionReason = action === 'VALIDE' ? undefined : sanitizeText(req.body?.reason, 200);
    rec.updatedAt = now;

    if (rec.providerId) {
      const prov = db.providers.find((p) => p.id === rec.providerId);
      if (prov) {
        prov.idVerified = action === 'VALIDE';
        if (action === 'VALIDE' && prov.diplomaAutoVerified !== false) {
          prov.verificationTier = prov.verified ? 'NIVEAU_2' : prov.verificationTier;
        }
      }
    }
    saveDatabase();
    res.json({ record: rec });
  });

  // ---------------------------------------------------------------------------
  // ROUTES EXCLUSIVES PATRON NAYOPRO (FULL POWER)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/hierarchy/overview', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    res.json({
      posts: db.staffPosts,
      dossiers: db.employeeDossiers,
      accessCodes: db.postAccessCodes.map(sanitizeAccessCodePublic),
      activityLogs: db.employeeActivityLogs.slice(0, 200),
      reports: db.hierarchyReports,
      payments: db.employeePayments,
      identityVerifications: db.identityVerifications,
      delegatedAuth: db.patronDelegatedAuth,
      securityAlerts: db.patronSecurityAlerts,
    });
  });

  app.post('/api/admin/hierarchy/posts', requireAuth, requireRole('ADMIN'), (req, res) => {
    const title = sanitizeText(req.body?.title, 120);
    const roleCode = sanitizeText(req.body?.roleCode, 40).toUpperCase() as StaffRoleCode;
    const scopeRaw = sanitizeText(req.body?.scope, 30).toUpperCase() as StaffPostScope;
    const scope: StaffPostScope =
      scopeRaw === 'NATIONAL' || scopeRaw === 'INTERNATIONAL' || scopeRaw === 'PROVINCIAL' ? scopeRaw : 'VILLE';
    const cityOrCountry = sanitizeText(req.body?.cityOrCountry, 120) || 'Kinshasa';
    const salaryCdf = Math.max(0, Number(req.body?.salaryCdf) || 0);
    const slotsCount = Math.max(1, Math.min(200, Number(req.body?.slotsCount) || 1));
    const description = sanitizeText(req.body?.description, 500) || '';
    const levelMap: Record<StaffRoleCode, StaffHierarchyLevel> = {
      PATRON_FONDATEUR: 1,
      DIRECTEUR_ADJOINT: 2,
      SECRETAIRE_GENERALE: 3,
      DIRECTEUR_INTERNATIONAL: 4,
      DIRECTEUR_NATIONAL_RDC: 5,
      DIRECTEUR_PROVINCIAL: 6,
      DELEGUE_COMMERCIAL: 7,
      COMPTABLE_FINANCIER: 8,
      MARKETING: 9,
      RECEPTIONNISTE: 9,
      AGENT_TERRAIN: 9,
    };
    const safeRole: StaffRoleCode = levelMap[roleCode] ? roleCode : 'DELEGUE_COMMERCIAL';
    if (!title) {
      res.status(400).json({ error: 'Nom du poste requis.' });
      return;
    }
    const db = getDb();
    const now = new Date().toISOString();
    const post: StaffPostRecord = {
      id: `vp-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      title,
      roleCode: safeRole,
      hierarchyLevel: levelMap[safeRole],
      scope,
      cityOrCountry,
      salaryCdf,
      description,
      slotsCount,
      status: 'VIDE',
      createdAt: now,
      updatedAt: now,
    };
    db.staffPosts.unshift(post);
    addAdminLog('CRÉATION POSTE HIÉRARCHIQUE', `${post.title} (${post.cityOrCountry})`);
    saveDatabase();
    res.status(201).json({ post, posts: db.staffPosts });
  });

  app.patch('/api/admin/hierarchy/posts/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const post = db.staffPosts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Poste introuvable.' });
      return;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) post.title = sanitizeText(req.body.title, 120);
    if (typeof req.body?.cityOrCountry === 'string') post.cityOrCountry = sanitizeText(req.body.cityOrCountry, 120) || post.cityOrCountry;
    if (req.body?.salaryCdf !== undefined) post.salaryCdf = Math.max(0, Number(req.body.salaryCdf) || 0);
    if (typeof req.body?.description === 'string') post.description = sanitizeText(req.body.description, 500);
    if (req.body?.slotsCount !== undefined) post.slotsCount = Math.max(1, Math.min(200, Number(req.body.slotsCount) || 1));
    if (req.body?.scope === 'NATIONAL' || req.body?.scope === 'INTERNATIONAL' || req.body?.scope === 'PROVINCIAL' || req.body?.scope === 'VILLE') {
      post.scope = req.body.scope;
    }
    if (req.body?.status === 'VIDE' || req.body?.status === 'OCCUPE' || req.body?.status === 'DESACTIVE') {
      post.status = req.body.status;
    }
    post.updatedAt = new Date().toISOString();
    addAdminLog('MODIFICATION POSTE', `${post.title} (${post.status})`);
    saveDatabase();
    res.json({ post, posts: db.staffPosts });
  });

  app.delete('/api/admin/hierarchy/posts/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const idx = db.staffPosts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Poste introuvable.' });
      return;
    }
    const [removed] = db.staffPosts.splice(idx, 1);
    for (const code of db.postAccessCodes) {
      if (code.postId === removed.id && code.status === 'ACTIF') {
        code.status = 'REVOQUE';
        code.revokedAt = new Date().toISOString();
        code.revokedReason = 'Poste supprimé par le Patron';
      }
    }
    addAdminLog('SUPPRESSION POSTE', removed.title);
    saveDatabase();
    res.json({ ok: true, posts: db.staffPosts });
  });

  app.post('/api/admin/hierarchy/hire', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const postId = sanitizeText(req.body?.postId, 80);
    const post = db.staffPosts.find((p) => p.id === postId);
    if (!post) {
      res.status(404).json({ error: 'Poste introuvable.' });
      return;
    }
    const fullName = sanitizeText(req.body?.fullName, 120);
    const phone = sanitizeText(req.body?.phone, 40) || undefined;
    const addressCommune = sanitizeText(req.body?.addressCommune, 140);
    const idDocumentDataUrl = isSafeAttachmentDataUrl(req.body?.idDocumentDataUrl) || isSafeRemoteMediaUrl(req.body?.idDocumentDataUrl);
    const cvFileDataUrl = isSafeAttachmentDataUrl(req.body?.cvFileDataUrl) || isSafeRemoteMediaUrl(req.body?.cvFileDataUrl);
    const cvFileName = sanitizeText(req.body?.cvFileName, 140) || 'CV_Employe.pdf';
    const educationLevel = sanitizeText(req.body?.educationLevel, 100);
    const careerDocsDataUrl = isSafeAttachmentDataUrl(req.body?.careerDocsDataUrl) || isSafeRemoteMediaUrl(req.body?.careerDocsDataUrl);
    const careerDocsName = sanitizeText(req.body?.careerDocsName, 140) || undefined;
    const bankAccountNumber = sanitizeText(req.body?.bankAccountNumber, 80) || undefined;
    const employeePassword = typeof req.body?.password === 'string' ? req.body.password.trim() : '';

    if (!fullName || !addressCommune || !idDocumentDataUrl || !educationLevel) {
      res.status(400).json({ error: "Veuillez remplir Nom complet, Adresse/Commune, Pièce d'identité et Niveau d'études." });
      return;
    }
    if (!cvFileDataUrl) {
      res.status(400).json({ error: 'CV OBLIGATOIRE : Impossible d’engager un employé sans CV.' });
      return;
    }
    if (employeePassword.length < 4) {
      res.status(400).json({ error: 'Veuillez définir un mot de passe employé (min. 4 caractères).' });
      return;
    }

    const now = new Date().toISOString();
    // Révoquer ancien code du poste s'il existait
    for (const oldCode of db.postAccessCodes) {
      if (oldCode.postId === post.id && oldCode.status === 'ACTIF') {
        oldCode.status = 'REMPLACE';
        oldCode.revokedAt = now;
        oldCode.revokedReason = 'Nouvel engagement sur ce poste';
      }
    }

    const dossierId = `dos-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const dossier: EmployeeDossier = {
      id: dossierId,
      postId: post.id,
      postTitle: post.title,
      roleCode: post.roleCode,
      hierarchyLevel: post.hierarchyLevel,
      cityOrCountry: post.cityOrCountry,
      fullName,
      phone,
      addressCommune,
      idDocumentDataUrl,
      cvFileDataUrl,
      cvFileName,
      educationLevel,
      careerDocsDataUrl,
      careerDocsName,
      bankAccountNumber,
      status: 'ACTIF',
      hiredAt: now,
      updatedAt: now,
    };
    db.employeeDossiers.unshift(dossier);

    const { accessCode, sequenceNumber } = generateNextPostAccessCode(db, post);
    const codeRec: StoredPostAccessCode = {
      id: `pac-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      postId: post.id,
      postTitle: post.title,
      dossierId,
      employeeName: fullName,
      roleCode: post.roleCode,
      hierarchyLevel: post.hierarchyLevel,
      cityOrCountry: post.cityOrCountry,
      accessCode,
      sequenceNumber,
      status: 'ACTIF',
      passwordHash: hashPassword(employeePassword),
      createdAt: now,
    };
    db.postAccessCodes.unshift(codeRec);

    post.status = 'OCCUPE';
    post.assignedDossierId = dossierId;
    post.assignedEmployeeName = fullName;
    post.assignedEmployeePhone = phone;
    post.currentAccessCode = accessCode;
    post.updatedAt = now;

    addAdminLog('EMBAUCHE + CODE ACCÈS', `${fullName} -> ${post.title} (${accessCode})`);
    saveDatabase();

    res.status(201).json({
      dossier,
      post,
      accessCode: sanitizeAccessCodePublic(codeRec),
      generatedCodePlain: accessCode,
    });
  });

  app.post('/api/admin/hierarchy/access-codes/:id/revoke', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const codeRec = db.postAccessCodes.find((c) => c.id === req.params.id);
    if (!codeRec) {
      res.status(404).json({ error: "Code d'accès introuvable." });
      return;
    }
    const now = new Date().toISOString();
    codeRec.status = 'REVOQUE';
    codeRec.revokedAt = now;
    codeRec.revokedReason = sanitizeText(req.body?.reason, 160) || 'Bloqué / Révoqué par le Patron';
    const dossier = db.employeeDossiers.find((d) => d.id === codeRec.dossierId);
    if (dossier) {
      dossier.status = 'BLOQUE';
      dossier.updatedAt = now;
    }
    const post = db.staffPosts.find((p) => p.id === codeRec.postId);
    if (post && post.currentAccessCode === codeRec.accessCode) {
      post.status = 'VIDE';
      post.updatedAt = now;
    }
    addAdminLog('RÉVOCATION CODE ACCÈS', `${codeRec.accessCode} (${codeRec.employeeName})`);
    saveDatabase();
    res.json({ accessCode: sanitizeAccessCodePublic(codeRec), accessCodes: db.postAccessCodes.map(sanitizeAccessCodePublic), posts: db.staffPosts });
  });

  app.post('/api/admin/hierarchy/access-codes/rotate', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const postId = sanitizeText(req.body?.postId, 80);
    const dossierId = sanitizeText(req.body?.dossierId, 80);
    const newPassword = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const post = db.staffPosts.find((p) => p.id === postId);
    const dossier = db.employeeDossiers.find((d) => d.id === dossierId);
    if (!post || !dossier) {
      res.status(404).json({ error: 'Poste ou dossier employé introuvable.' });
      return;
    }
    if (newPassword.length < 4) {
      res.status(400).json({ error: 'Mot de passe requis (min. 4 caractères) pour le nouveau code.' });
      return;
    }
    const now = new Date().toISOString();
    for (const oldCode of db.postAccessCodes) {
      if (oldCode.postId === post.id && oldCode.status === 'ACTIF') {
        oldCode.status = 'REMPLACE';
        oldCode.revokedAt = now;
        oldCode.revokedReason = 'Remplacé par un nouveau code du Patron';
      }
    }
    dossier.status = 'ACTIF';
    dossier.updatedAt = now;
    const { accessCode, sequenceNumber } = generateNextPostAccessCode(db, post);
    const nextCode: StoredPostAccessCode = {
      id: `pac-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      postId: post.id,
      postTitle: post.title,
      dossierId: dossier.id,
      employeeName: dossier.fullName,
      roleCode: post.roleCode,
      hierarchyLevel: post.hierarchyLevel,
      cityOrCountry: post.cityOrCountry,
      accessCode,
      sequenceNumber,
      status: 'ACTIF',
      passwordHash: hashPassword(newPassword),
      createdAt: now,
    };
    db.postAccessCodes.unshift(nextCode);
    post.status = 'OCCUPE';
    post.currentAccessCode = accessCode;
    post.updatedAt = now;
    addAdminLog('GÉNÉRATION NOUVEAU CODE', `${post.title} -> ${accessCode}`);
    saveDatabase();
    res.status(201).json({
      accessCode: sanitizeAccessCodePublic(nextCode),
      accessCodes: db.postAccessCodes.map(sanitizeAccessCodePublic),
      posts: db.staffPosts,
    });
  });

  app.post('/api/admin/hierarchy/payments', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const dossierId = sanitizeText(req.body?.dossierId, 80);
    const dossier = db.employeeDossiers.find((d) => d.id === dossierId);
    if (!dossier) {
      res.status(404).json({ error: 'Dossier employé introuvable.' });
      return;
    }
    const amountCdf = Math.max(0, Number(req.body?.amountCdf) || 0);
    const amountUsd = req.body?.amountUsd ? Math.max(0, Number(req.body.amountUsd)) : undefined;
    const paymentDate = sanitizeText(req.body?.paymentDate, 40) || new Date().toISOString().slice(0, 10);
    const motif = sanitizeText(req.body?.motif, 160) || 'Salaire mensuel';
    const mode = req.body?.mode === 'Banque' ? 'Banque' : 'Mobile Money';
    const proofOrReference = sanitizeText(req.body?.proofOrReference, 200);
    if (amountCdf <= 0 && (!amountUsd || amountUsd <= 0)) {
      res.status(400).json({ error: 'Montant valide requis.' });
      return;
    }
    if (!proofOrReference) {
      res.status(400).json({ error: 'Preuve / Référence de paiement requise.' });
      return;
    }
    const now = new Date().toISOString();
    const payment: EmployeePaymentRecord = {
      id: `epay-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      dossierId: dossier.id,
      employeeName: dossier.fullName,
      postTitle: dossier.postTitle,
      amountCdf,
      amountUsd,
      paymentDate,
      motif,
      mode,
      proofOrReference,
      paidByPatronName: 'Patron NAYOPRO',
      createdAt: now,
    };
    db.employeePayments.unshift(payment);
    addAdminLog('PAIEMENT EMPLOYÉ', `${dossier.fullName} · ${amountCdf.toLocaleString('fr-FR')} CDF (${mode} - ${proofOrReference})`);
    saveDatabase();
    res.status(201).json({ payment, payments: db.employeePayments });
  });

  app.post('/api/admin/hierarchy/reports/:id/decision', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const rep = db.hierarchyReports.find((r) => r.id === req.params.id);
    if (!rep) {
      res.status(404).json({ error: 'Rapport introuvable.' });
      return;
    }
    const statusRaw = req.body?.decision === 'REJETE_PATRON' ? 'REJETE_PATRON' : 'VALIDE_PATRON';
    const now = new Date().toISOString();
    rep.status = statusRaw;
    rep.patronFeedback = sanitizeText(req.body?.feedback, 400) || undefined;
    rep.validatedByPatronAt = now;
    rep.updatedAt = now;
    addAdminLog('VALIDATION RAPPORT', `${rep.title} -> ${statusRaw}`);
    saveDatabase();
    res.json({ report: rep, reports: db.hierarchyReports });
  });

  app.patch('/api/admin/hierarchy/delegated-auth', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const current = db.patronDelegatedAuth;
    db.patronDelegatedAuth = {
      directeurAdjointCanValidateIds:
        typeof req.body?.directeurAdjointCanValidateIds === 'boolean'
          ? req.body.directeurAdjointCanValidateIds
          : current.directeurAdjointCanValidateIds,
      secretaireCanPrepareIdList:
        typeof req.body?.secretaireCanPrepareIdList === 'boolean'
          ? req.body.secretaireCanPrepareIdList
          : current.secretaireCanPrepareIdList,
      delegueCanVerifyCityIds:
        typeof req.body?.delegueCanVerifyCityIds === 'boolean'
          ? req.body.delegueCanVerifyCityIds
          : current.delegueCanVerifyCityIds,
      updatedAt: new Date().toISOString(),
    };
    addAdminLog('AUTORISATIONS DÉLÉGUÉES PATRON', JSON.stringify(db.patronDelegatedAuth));
    saveDatabase();
    res.json({ delegatedAuth: db.patronDelegatedAuth });
  });

  app.post('/api/admin/hierarchy/identity-verifications/:id/decision', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const rec = db.identityVerifications.find((r) => r.id === req.params.id);
    if (!rec) {
      res.status(404).json({ error: 'Dossier identité introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.decision, 40).toUpperCase();
    if (action !== 'VALIDE' && action !== 'REFUSE' && action !== 'NOUVELLE_PHOTO_DEMANDEE') {
      res.status(400).json({ error: 'Décision invalide.' });
      return;
    }
    const now = new Date().toISOString();
    rec.status = action;
    rec.validatedByName = 'Patron NAYOPRO (Fondateur)';
    rec.validatedByRole = 'PATRON_FONDATEUR';
    rec.validatedAt = now;
    rec.rejectionReason = action === 'VALIDE' ? undefined : sanitizeText(req.body?.reason, 240);
    rec.updatedAt = now;

    if (rec.providerId) {
      const prov = db.providers.find((p) => p.id === rec.providerId);
      if (prov) {
        prov.idVerified = action === 'VALIDE';
        if (action === 'VALIDE') {
          prov.verificationTier = prov.verified ? 'NIVEAU_2' : 'NIVEAU_1';
        }
      }
    }
    addAdminLog('VÉRIFICATION IDENTITÉ', `${rec.fullName} (${rec.idDocType}) -> ${action}`);
    saveDatabase();
    res.json({ record: rec, identityVerifications: db.identityVerifications });
  });

  app.post('/api/admin/hierarchy/security-alerts/:id/ack', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const alert = db.patronSecurityAlerts.find((a) => a.id === req.params.id);
    if (alert) {
      alert.acknowledged = true;
      saveDatabase();
    }
    res.json({ ok: true, securityAlerts: db.patronSecurityAlerts });
  });

  // =========================================================================
  // CIEL OUVERT 2026 : MARCHÉ PROGRAMMABLE, 4 FORMULES, STOCK AUTO, CODE+FACTURE, VRAI LIVE WEBSOCKET/WEBRTC
  // =========================================================================

  interface LiveRoomRuntime {
    tableId: string;
    tableNumber: string;
    sellerName: string;
    sellerPhotoUrl: string;
    formulaId: CielOuvertFormulaId;
    title: string;
    isLive: boolean;
    startedAt: string;
    startedAtMs: number;
    maxLiveMinutes: number;
    broadcaster: WebSocket | null;
    viewers: Map<string, { ws: WebSocket; viewerName: string }>;
    comments: CielOuvertLiveComment[];
    latestFrame?: string;
  }

  const liveRooms = new Map<string, LiveRoomRuntime>();
  const lobbySubscribers = new Set<WebSocket>();

  function getOrCreateLiveRoom(table: CielOuvertTableRecord): LiveRoomRuntime {
    let room = liveRooms.get(table.id);
    if (!room) {
      room = {
        tableId: table.id,
        tableNumber: table.tableNumber,
        sellerName: table.sellerName,
        sellerPhotoUrl: table.sellerPhotoUrl,
        formulaId: table.formulaId,
        title: table.liveTitle || `Live ${table.tableNumber} — ${table.sellerName}`,
        isLive: Boolean(table.isLiveNow),
        startedAt: table.liveStartedAt || new Date().toISOString(),
        startedAtMs: table.liveStartedAt ? Date.parse(table.liveStartedAt) || Date.now() : Date.now(),
        maxLiveMinutes: table.maxLiveMinutes,
        broadcaster: null,
        viewers: new Map(),
        comments: [],
      };
      liveRooms.set(table.id, room);
    }
    return room;
  }

  function computeRoomSummary(table: CielOuvertTableRecord, room?: LiveRoomRuntime): CielOuvertLiveSessionSummary {
    const activeRoom = room || liveRooms.get(table.id);
    const isLive = Boolean(table.isLiveNow || activeRoom?.isLive);
    const startedAt = table.liveStartedAt || activeRoom?.startedAt || new Date().toISOString();
    const elapsedMin = isLive && startedAt ? Math.max(0, (Date.now() - Date.parse(startedAt)) / 60000) : 0;
    const totalUsedMin = (table.usedLiveMinutes || 0) + elapsedMin;
    const remainingSec = Math.max(0, Math.round((table.maxLiveMinutes - totalUsedMin) * 60));
    return {
      tableId: table.id,
      tableNumber: table.tableNumber,
      sellerName: table.sellerName,
      sellerPhotoUrl: table.sellerPhotoUrl,
      formulaId: table.formulaId,
      title: activeRoom?.title || table.liveTitle || `Live ${table.tableNumber}`,
      isLive,
      viewerCount: activeRoom ? activeRoom.viewers.size : 0,
      likesCount: table.likesCount || 0,
      followersCount: table.followersCount || 0,
      startedAt,
      maxLiveMinutes: table.maxLiveMinutes,
      remainingSeconds: remainingSec,
    };
  }

  function wsSendJson(ws: WebSocket | null | undefined, payload: unknown): void {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket send error
    }
  }

  function broadcastToLiveRoom(room: LiveRoomRuntime, payload: unknown, excludeWs?: WebSocket): void {
    if (room.broadcaster && room.broadcaster !== excludeWs) {
      wsSendJson(room.broadcaster, payload);
    }
    for (const v of room.viewers.values()) {
      if (v.ws !== excludeWs) {
        wsSendJson(v.ws, payload);
      }
    }
  }

  function broadcastLiveLobbyUpdate(): void {
    const db = getDb();
    const sessions = (db.cielOuvertTables || [])
      .filter((t) => t.status === 'ACTIF' && (t.isLiveNow || liveRooms.get(t.id)?.isLive))
      .map((t) => computeRoomSummary(t));
    for (const client of lobbySubscribers) {
      wsSendJson(client, { type: 'live:lobby', liveSessions: sessions });
    }
  }

  function isAiGeneratedPhotoHeuristic(urlOrName: string): boolean {
    const lower = (urlOrName || '').toLowerCase();
    return /(midjourney|dall[-_ ]?e|stable[-_ ]?diffusion|chatgpt|openai|gemini[-_ ]?imagen|ai[-_ ]?generated|generated[-_ ]?image|comfyui|invokeai|leonardo\.ai)/i.test(
      lower
    );
  }

  function generateUniquePickupCode(orders: CielOuvertOrderRecord[]): string {
    const existing = new Set(orders.map((o) => o.pickupCode));
    for (let i = 0; i < 20; i += 1) {
      const candidate = `NYP-${String(crypto.randomInt(100000, 999999))}`;
      if (!existing.has(candidate)) return candidate;
    }
    return `NYP-${Date.now().toString().slice(-6)}`;
  }

  if (httpServer) {
    const wss = new WebSocketServer({ server: httpServer, path: '/ws/live' });
    wss.on('connection', (ws) => {
      let joinedRoomId: string | null = null;
      let joinedPeerId: string | null = null;
      let isBroadcaster = false;

      ws.on('message', (raw) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(raw || '{}')) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = typeof msg.type === 'string' ? msg.type : '';
        const tableId = typeof msg.tableId === 'string' ? msg.tableId : '';
        const db = getDb();

        if (type === 'live:subscribe-lobby') {
          lobbySubscribers.add(ws);
          const sessions = (db.cielOuvertTables || [])
            .filter((t) => t.status === 'ACTIF' && (t.isLiveNow || liveRooms.get(t.id)?.isLive))
            .map((t) => computeRoomSummary(t));
          wsSendJson(ws, { type: 'live:lobby', liveSessions: sessions });
          return;
        }

        const table = (db.cielOuvertTables || []).find((t) => t.id === tableId);
        if (!table) {
          wsSendJson(ws, { type: 'live:error', error: 'Table introuvable.' });
          return;
        }
        const room = getOrCreateLiveRoom(table);

        if (type === 'live:start') {
          const token = typeof msg.token === 'string' ? msg.token : '';
          const payload = token ? verifySessionToken(token) : null;
          if (!payload) {
            wsSendJson(ws, { type: 'live:error', error: 'Authentification requise pour démarrer le live.' });
            return;
          }
          const actor = db.users.find((u) => u.id === payload.sub && !u.suspended);
          if (!actor || (actor.id !== table.userId && actor.role !== 'ADMIN')) {
            wsSendJson(ws, { type: 'live:error', error: 'Accès refusé à cette table.' });
            return;
          }
          const marketWindow = computeCielOuvertMarketWindow(db.cielOuvertSchedule);
          if (!marketWindow.isOpen && actor.role !== 'ADMIN') {
            wsSendJson(ws, { type: 'live:error', error: marketWindow.reason });
            return;
          }
          if ((table.usedLiveMinutes || 0) >= table.maxLiveMinutes) {
            wsSendJson(ws, { type: 'live:error', code: 'UPGRADE_REQUIRED', error: 'Passe à 6h, 10h ou 24h' });
            return;
          }
          const title = sanitizeText(msg.title, 120) || table.liveTitle || `Live ${table.tableNumber} — ${table.sellerName}`;
          table.isLiveNow = true;
          table.liveStartedAt = table.liveStartedAt || new Date().toISOString();
          table.liveTitle = title;
          room.isLive = true;
          room.title = title;
          room.startedAt = table.liveStartedAt;
          room.startedAtMs = Date.parse(table.liveStartedAt) || Date.now();
          room.broadcaster = ws;
          joinedRoomId = table.id;
          isBroadcaster = true;
          saveDatabase();
          const summary = computeRoomSummary(table, room);
          wsSendJson(ws, { type: 'live:state', summary, comments: room.comments });
          broadcastToLiveRoom(room, { type: 'live:state', summary, comments: room.comments });
          broadcastLiveLobbyUpdate();
          return;
        }

        if (type === 'live:join') {
          const peerId = sanitizeText(msg.peerId, 80) || `viewer-${crypto.randomBytes(4).toString('hex')}`;
          const viewerName = sanitizeText(msg.viewerName, 80) || 'Client NAYOpro';
          joinedRoomId = table.id;
          joinedPeerId = peerId;
          isBroadcaster = false;
          room.viewers.set(peerId, { ws, viewerName });
          const summary = computeRoomSummary(table, room);
          wsSendJson(ws, {
            type: 'live:joined',
            peerId,
            summary,
            comments: room.comments,
            latestFrame: room.latestFrame || null,
          });
          if (room.broadcaster) {
            wsSendJson(room.broadcaster, {
              type: 'live:viewer-joined',
              tableId: table.id,
              peerId,
              viewerName,
              viewerCount: room.viewers.size,
            });
          }
          broadcastToLiveRoom(room, {
            type: 'live:stats',
            tableId: table.id,
            viewerCount: room.viewers.size,
            likesCount: table.likesCount,
            followersCount: table.followersCount,
            remainingSeconds: summary.remainingSeconds,
          });
          broadcastLiveLobbyUpdate();
          return;
        }

        if (type === 'live:rtc-offer' || type === 'live:rtc-answer' || type === 'live:rtc-ice') {
          const targetPeerId = typeof msg.targetPeerId === 'string' ? msg.targetPeerId : '';
          if (targetPeerId === 'broadcaster') {
            wsSendJson(room.broadcaster, {
              type,
              tableId: table.id,
              fromPeerId: typeof msg.fromPeerId === 'string' ? msg.fromPeerId : joinedPeerId,
              payload: msg.payload,
            });
          } else if (targetPeerId) {
            const targetViewer = room.viewers.get(targetPeerId);
            if (targetViewer) {
              wsSendJson(targetViewer.ws, {
                type,
                tableId: table.id,
                fromPeerId: 'broadcaster',
                payload: msg.payload,
              });
            }
          }
          return;
        }

        if (type === 'live:frame') {
          if (ws !== room.broadcaster) return;
          const frame = typeof msg.frameDataUrl === 'string' ? msg.frameDataUrl : '';
          if (!frame.startsWith('data:image/') || frame.length > 450000) return;
          room.latestFrame = frame;
          for (const v of room.viewers.values()) {
            wsSendJson(v.ws, { type: 'live:frame', tableId: table.id, frameDataUrl: frame });
          }
          return;
        }

        if (type === 'live:comment') {
          const text = sanitizeText(msg.text, 240);
          if (!text) return;
          const authorName = sanitizeText(msg.authorName, 80) || 'Client NAYOpro';
          const comment: CielOuvertLiveComment = {
            id: `cm-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            userId: typeof msg.userId === 'string' ? sanitizeText(msg.userId, 80) : undefined,
            authorName,
            text,
            createdAt: new Date().toISOString(),
          };
          room.comments.push(comment);
          if (room.comments.length > 120) {
            room.comments = room.comments.slice(-120);
          }
          broadcastToLiveRoom(room, { type: 'live:comment', tableId: table.id, comment });
          return;
        }

        if (type === 'live:like') {
          table.likesCount = (table.likesCount || 0) + 1;
          saveDatabase();
          const summary = computeRoomSummary(table, room);
          broadcastToLiveRoom(room, {
            type: 'live:stats',
            tableId: table.id,
            viewerCount: room.viewers.size,
            likesCount: table.likesCount,
            followersCount: table.followersCount,
            remainingSeconds: summary.remainingSeconds,
          });
          broadcastLiveLobbyUpdate();
          return;
        }

        if (type === 'live:follow') {
          const followerKey = sanitizeText(msg.followerKey || msg.userId || joinedPeerId || '', 80) || `anon-${Date.now()}`;
          if (!Array.isArray(table.followerUserIds)) table.followerUserIds = [];
          if (!table.followerUserIds.includes(followerKey)) {
            table.followerUserIds.push(followerKey);
            table.followersCount = Math.max(table.followersCount || 0, table.followerUserIds.length);
            saveDatabase();
          }
          const summary = computeRoomSummary(table, room);
          broadcastToLiveRoom(room, {
            type: 'live:stats',
            tableId: table.id,
            viewerCount: room.viewers.size,
            likesCount: table.likesCount,
            followersCount: table.followersCount,
            remainingSeconds: summary.remainingSeconds,
            followed: true,
          });
          broadcastLiveLobbyUpdate();
          return;
        }

        if (type === 'live:stop') {
          if (ws !== room.broadcaster && joinedRoomId !== table.id) return;
          if (table.liveStartedAt) {
            const elapsed = Math.max(0, (Date.now() - Date.parse(table.liveStartedAt)) / 60000);
            table.usedLiveMinutes = Math.round(((table.usedLiveMinutes || 0) + elapsed) * 100) / 100;
          }
          table.isLiveNow = false;
          table.liveStartedAt = null;
          room.isLive = false;
          room.latestFrame = undefined;
          saveDatabase();
          broadcastToLiveRoom(room, { type: 'live:stopped', tableId: table.id });
          broadcastLiveLobbyUpdate();
        }
      });

      ws.on('close', () => {
        lobbySubscribers.delete(ws);
        if (joinedRoomId) {
          const room = liveRooms.get(joinedRoomId);
          if (room) {
            if (isBroadcaster && room.broadcaster === ws) {
              room.broadcaster = null;
            } else if (joinedPeerId) {
              room.viewers.delete(joinedPeerId);
              const db = getDb();
              const tbl = (db.cielOuvertTables || []).find((t) => t.id === joinedRoomId);
              if (tbl) {
                const summary = computeRoomSummary(tbl, room);
                broadcastToLiveRoom(room, {
                  type: 'live:stats',
                  tableId: joinedRoomId,
                  viewerCount: room.viewers.size,
                  likesCount: tbl.likesCount,
                  followersCount: tbl.followersCount,
                  remainingSeconds: summary.remainingSeconds,
                });
              }
            }
          }
        }
      });
    });

    const liveLimitTimer = setInterval(() => {
      const db = getDb();
      const marketWindow = computeCielOuvertMarketWindow(db.cielOuvertSchedule);
      let modified = false;
      for (const table of db.cielOuvertTables || []) {
        if (!table.isLiveNow || !table.liveStartedAt) continue;
        const elapsedMin = Math.max(0, (Date.now() - Date.parse(table.liveStartedAt)) / 60000);
        const totalMin = (table.usedLiveMinutes || 0) + elapsedMin;
        if (totalMin >= table.maxLiveMinutes || !marketWindow.isOpen) {
          table.usedLiveMinutes = Math.min(table.maxLiveMinutes, Math.round(totalMin * 100) / 100);
          table.isLiveNow = false;
          table.liveStartedAt = null;
          modified = true;
          const room = liveRooms.get(table.id);
          if (room) {
            room.isLive = false;
            room.latestFrame = undefined;
            broadcastToLiveRoom(room, {
              type: 'live:limit-reached',
              tableId: table.id,
              error: totalMin >= table.maxLiveMinutes ? 'Passe à 6h, 10h ou 24h' : marketWindow.reason,
            });
          }
        }
      }
      if (modified) {
        saveDatabase();
        broadcastLiveLobbyUpdate();
      }
    }, 10000);
    liveLimitTimer.unref?.();
  }

  app.get('/api/ciel-ouvert/state', optionalAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const usdToCdf = db.exchangeRates?.usdToCdf || 2850;
    const schedule = db.cielOuvertSchedule || getDefaultCielOuvertSchedule();
    const marketWindow = computeCielOuvertMarketWindow(schedule);
    const formulas = getCielOuvertFormulasList(schedule, usdToCdf);
    const activeTables = (db.cielOuvertTables || [])
      .filter((t) => t.status === 'ACTIF')
      .map((t) => sanitizePublicCielOuvertTable(t));
    const authId = req.authUser?.id;
    const isAdminUser = req.authUser?.role === 'ADMIN';
    const myTables = authId
      ? (db.cielOuvertTables || []).filter((t) => t.userId === authId || isAdminUser)
      : [];
    const liveSessions = (db.cielOuvertTables || [])
      .filter((t) => t.status === 'ACTIF' && (t.isLiveNow || liveRooms.get(t.id)?.isLive))
      .map((t) => computeRoomSummary(t));
    const allOrders = db.cielOuvertOrders || [];
    const myOrders = authId ? allOrders.filter((o) => o.buyerUserId === authId) : [];
    const sellerOrders = authId
      ? allOrders.filter((o) => isAdminUser || o.sellerUserId === authId)
      : [];
    res.json({
      schedule,
      marketWindow,
      formulas,
      tables: activeTables,
      myTables,
      liveSessions,
      myOrders,
      sellerOrders,
      usdToCdf,
    });
  });

  app.put('/api/admin/ciel-ouvert/schedule', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const prev = db.cielOuvertSchedule || getDefaultCielOuvertSchedule();
    const rawMode = sanitizeText(req.body?.mode, 20).toUpperCase();
    const incomingMode = rawMode === 'PROGRAMME' || rawMode === 'FERME' || rawMode === 'OUVERT' ? rawMode : undefined;
    const enabled =
      req.body?.enabled !== undefined
        ? Boolean(req.body.enabled)
        : incomingMode !== undefined
          ? incomingMode !== 'FERME'
          : prev.enabled;
    const mode = incomingMode !== undefined
      ? (enabled && incomingMode === 'FERME' ? 'PROGRAMME' : incomingMode)
      : (enabled && prev.mode === 'FERME' ? 'PROGRAMME' : prev.mode);
    const dailyStartTime = /^\d{2}:\d{2}$/.test(String(req.body?.dailyStartTime || ''))
      ? String(req.body.dailyStartTime)
      : prev.dailyStartTime;
    const dailyEndTime = /^\d{2}:\d{2}$/.test(String(req.body?.dailyEndTime || ''))
      ? String(req.body.dailyEndTime)
      : prev.dailyEndTime;
    const startDateIso = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.startDateIso || ''))
      ? String(req.body.startDateIso)
      : prev.startDateIso;
    const durationDays = Math.max(1, Math.min(30, Math.round(Number(req.body?.durationDays ?? prev.durationDays) || 1)));
    const exchangeRates = db.exchangeRates || { usdToCdf: 2300, eurToCdf: 2650 };
    const priceCurrency = sanitizeText(req.body?.priceCurrency || prev.priceCurrency || 'USD', 10).toUpperCase() || 'USD';
    const incomingCurrencies = (req.body?.formulaPriceCurrencies || {}) as Record<string, unknown>;
    const prevCurrencies = prev.formulaPriceCurrencies || {
      '2H': prev.priceCurrency || 'USD',
      '6H': prev.priceCurrency || 'USD',
      '10H': prev.priceCurrency || 'USD',
      '24H': prev.priceCurrency || 'USD',
    };
    const formulaPriceCurrencies: Record<CielOuvertFormulaId, string> = {
      '2H': sanitizeText(incomingCurrencies['2H'] || req.body?.priceCurrency || prevCurrencies['2H'] || priceCurrency, 10).toUpperCase() || priceCurrency,
      '6H': sanitizeText(incomingCurrencies['6H'] || req.body?.priceCurrency || prevCurrencies['6H'] || priceCurrency, 10).toUpperCase() || priceCurrency,
      '10H': sanitizeText(incomingCurrencies['10H'] || req.body?.priceCurrency || prevCurrencies['10H'] || priceCurrency, 10).toUpperCase() || priceCurrency,
      '24H': sanitizeText(incomingCurrencies['24H'] || req.body?.priceCurrency || prevCurrencies['24H'] || priceCurrency, 10).toUpperCase() || priceCurrency,
    };
    const incomingPricesUsd = (req.body?.formulaPricesUsd || {}) as Record<string, unknown>;
    const incomingSourcePrices = (req.body?.formulaPrices || {}) as Record<string, unknown>;
    const formulaIds: CielOuvertFormulaId[] = ['2H', '6H', '10H', '24H'];
    const hasSourcePrices = formulaIds.some((id) => incomingSourcePrices[id] !== undefined && Number(incomingSourcePrices[id]) > 0);
    const formulaPrices: Record<CielOuvertFormulaId, number> = {
      '2H': Math.max(0.01, Number(hasSourcePrices ? incomingSourcePrices['2H'] : (prev.formulaPrices?.['2H'] ?? incomingPricesUsd['2H'] ?? prev.formulaPricesUsd?.['2H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['2H'])) || DEFAULT_CIEL_OUVERT_PRICES_USD['2H']),
      '6H': Math.max(0.01, Number(hasSourcePrices ? incomingSourcePrices['6H'] : (prev.formulaPrices?.['6H'] ?? incomingPricesUsd['6H'] ?? prev.formulaPricesUsd?.['6H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['6H'])) || DEFAULT_CIEL_OUVERT_PRICES_USD['6H']),
      '10H': Math.max(0.01, Number(hasSourcePrices ? incomingSourcePrices['10H'] : (prev.formulaPrices?.['10H'] ?? incomingPricesUsd['10H'] ?? prev.formulaPricesUsd?.['10H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['10H'])) || DEFAULT_CIEL_OUVERT_PRICES_USD['10H']),
      '24H': Math.max(0.01, Number(hasSourcePrices ? incomingSourcePrices['24H'] : (prev.formulaPrices?.['24H'] ?? incomingPricesUsd['24H'] ?? prev.formulaPricesUsd?.['24H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['24H'])) || DEFAULT_CIEL_OUVERT_PRICES_USD['24H']),
    };
    const formulaPricesUsd: Record<CielOuvertFormulaId, number> = hasSourcePrices
      ? {
          '2H': Math.max(0.01, convertCurrencyAmountToUsd(formulaPrices['2H'], formulaPriceCurrencies['2H'], exchangeRates)),
          '6H': Math.max(0.01, convertCurrencyAmountToUsd(formulaPrices['6H'], formulaPriceCurrencies['6H'], exchangeRates)),
          '10H': Math.max(0.01, convertCurrencyAmountToUsd(formulaPrices['10H'], formulaPriceCurrencies['10H'], exchangeRates)),
          '24H': Math.max(0.01, convertCurrencyAmountToUsd(formulaPrices['24H'], formulaPriceCurrencies['24H'], exchangeRates)),
        }
      : {
          '2H': Math.max(0.01, Number(incomingPricesUsd['2H'] ?? prev.formulaPricesUsd?.['2H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['2H'])),
          '6H': Math.max(0.01, Number(incomingPricesUsd['6H'] ?? prev.formulaPricesUsd?.['6H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['6H'])),
          '10H': Math.max(0.01, Number(incomingPricesUsd['10H'] ?? prev.formulaPricesUsd?.['10H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['10H'])),
          '24H': Math.max(0.01, Number(incomingPricesUsd['24H'] ?? prev.formulaPricesUsd?.['24H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['24H'])),
        };
    const defaultLimits = getDefaultCielOuvertLimits();
    const prevLimits = prev.formulaLimits || defaultLimits;
    const incomingLimits = (req.body?.formulaLimits || {}) as Record<string, Record<string, unknown> | undefined>;
    const sanitizeLimit = (id: CielOuvertFormulaId) => {
      const inc = incomingLimits[id];
      const base = prevLimits[id] || defaultLimits[id];
      return {
        maxPhotos: Math.max(1, Math.min(500, Math.round(Number(inc?.maxPhotos ?? base.maxPhotos) || base.maxPhotos))),
        maxVideos: Math.max(0, Math.min(100, Math.round(Number(inc?.maxVideos ?? base.maxVideos) ?? base.maxVideos))),
        maxLiveMinutes: Math.max(15, Math.min(10080, Math.round(Number(inc?.maxLiveMinutes ?? base.maxLiveMinutes) || base.maxLiveMinutes))),
      };
    };
    const formulaLimits = {
      '2H': sanitizeLimit('2H'),
      '6H': sanitizeLimit('6H'),
      '10H': sanitizeLimit('10H'),
      '24H': sanitizeLimit('24H'),
    };
    const commissionRaw = req.body?.commissionPercent !== undefined ? Number(req.body.commissionPercent) : (prev.commissionPercent ?? 0);
    const commissionPercent = Number.isFinite(commissionRaw) ? Math.max(0, Math.min(50, Math.round(commissionRaw * 100) / 100)) : 0;
    const bannerText = req.body?.bannerText !== undefined
      ? (sanitizeText(req.body.bannerText, 120) || 'MARCHÉ CIEL OUVERT - EN DIRECT')
      : (prev.bannerText || 'MARCHÉ CIEL OUVERT - EN DIRECT');
    db.cielOuvertSchedule = {
      enabled,
      mode,
      dailyStartTime,
      dailyEndTime,
      startDateIso,
      durationDays,
      title: sanitizeText(req.body?.title, 140) || prev.title,
      subtitle: sanitizeText(req.body?.subtitle, 240) || prev.subtitle,
      bannerText,
      commissionPercent,
      priceCurrency,
      formulaPriceCurrencies,
      formulaPrices,
      formulaPricesUsd,
      formulaLimits,
      updatedAt: new Date().toISOString(),
      updatedBy: BRAND_INFO.founder,
    };
    // Propagation immédiate et non-destructive des limites sur les tables actives (aucune donnée supprimée)
    if (Array.isArray(db.cielOuvertTables)) {
      for (const tbl of db.cielOuvertTables) {
        if (tbl.status === 'ACTIF' && formulaLimits[tbl.formulaId]) {
          tbl.maxPhotos = formulaLimits[tbl.formulaId].maxPhotos;
          tbl.maxVideos = formulaLimits[tbl.formulaId].maxVideos;
          tbl.maxLiveMinutes = Math.max(
            tbl.usedLiveMinutes || 0,
            tbl.formulaId === '24H' ? formulaLimits['24H'].maxLiveMinutes * (tbl.durationDays || 1) : formulaLimits[tbl.formulaId].maxLiveMinutes
          );
        }
      }
    }
    addAdminLog(
      'Modification Marché Ciel Ouvert',
      `${enabled ? 'ACTIVÉ' : 'DÉSACTIVÉ'} · ${mode} · ${dailyStartTime}→${dailyEndTime} · ${priceCurrency} (${formulaPrices['2H']}/${formulaPrices['6H']}/${formulaPrices['10H']}/${formulaPrices['24H']}) · Comm: ${commissionPercent}%`
    );
    saveDatabase();
    res.json({
      schedule: db.cielOuvertSchedule,
      marketWindow: computeCielOuvertMarketWindow(db.cielOuvertSchedule),
      formulas: getCielOuvertFormulasList(db.cielOuvertSchedule, db.exchangeRates?.usdToCdf || 2850),
    });
  });

  // BOUTON MARCHÉ CIEL OUVERT : [ ACTIVER / DÉSACTIVER ] (Interrupteur Maître Boss)
  app.post('/api/admin/ciel-ouvert/toggle', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const prev = db.cielOuvertSchedule || getDefaultCielOuvertSchedule();
    const enabled = req.body?.enabled !== undefined ? Boolean(req.body.enabled) : !prev.enabled;
    const mode = prev.mode === 'FERME' && enabled ? 'PROGRAMME' : prev.mode;
    db.cielOuvertSchedule = {
      ...prev,
      enabled,
      mode,
      updatedAt: new Date().toISOString(),
      updatedBy: BRAND_INFO.founder,
    };
    addAdminLog('Bouton Marché Ciel Ouvert', enabled ? 'ACTIVÉ (Programmation Automatique en vigueur)' : 'DÉSACTIVÉ (Marché coupé)');
    saveDatabase();
    res.json({
      schedule: db.cielOuvertSchedule,
      marketWindow: computeCielOuvertMarketWindow(db.cielOuvertSchedule),
      formulas: getCielOuvertFormulasList(db.cielOuvertSchedule, db.exchangeRates?.usdToCdf || 2850),
    });
  });

  // Boss Compte Moteur : création GRATUITE de Vendeur ou Client (matricule + Code Secret + Table + Photo)
  app.post('/api/admin/ciel-ouvert/create-member', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const name = sanitizeText(req.body?.name, 120);
    const phoneRaw = sanitizeText(req.body?.phone, 40) || `+2438${crypto.randomInt(10000000, 99999999)}`;
    const emailRaw = sanitizeText(req.body?.email, 160).toLowerCase();
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || 'Gombe';
    const targetRoleRaw = sanitizeText(req.body?.targetRole, 30).toUpperCase();
    const isSeller = targetRoleRaw !== 'CLIENT';
    const rawFormula = sanitizeText(req.body?.formulaId, 10).toUpperCase();
    const formulaId: CielOuvertFormulaId =
      rawFormula === '2H' || rawFormula === '6H' || rawFormula === '10H' || rawFormula === '24H' ? rawFormula : '10H';
    const durationDays = formulaId === '24H' ? Math.max(1, Math.min(30, Math.round(Number(req.body?.durationDays) || 1))) : 1;
    const photoUrl =
      isSafeRemoteMediaUrl(req.body?.photoUrl) ||
      isSafeAttachmentDataUrl(req.body?.photoUrl) ||
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80';
    const voterCardRef = sanitizeText(req.body?.voterCardRef, 80) || `ADMIN-VERIFIE-${Date.now().toString().slice(-4)}`;
    const requestedCode = sanitizeText(req.body?.secretCode, 10).replace(/\s+/g, '');
    const secretCode = /^\d{4}$/.test(requestedCode) ? requestedCode : String(crypto.randomInt(1000, 10000));

    if (!name) {
      res.status(400).json({ error: 'Le nom complet est obligatoire.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const normPhone = normalizeKinshasaPhone(phoneRaw);
    let user = db.users.find(
      (u) =>
        u.role !== 'ADMIN' &&
        ((emailRaw && u.email?.toLowerCase() === emailRaw) ||
          (normPhone.length >= 8 && normalizeKinshasaPhone(u.phone) === normPhone))
    );

    const matricule = user?.matricule || generateNextMatricule(isSeller ? 'VD' : 'CL', db);
    if (!user) {
      user = {
        id: `usr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        role: isSeller ? 'PRESTATAIRE' : 'CLIENT',
        name,
        email: emailRaw,
        phone: phoneRaw,
        matricule,
        province,
        commune,
        currentProvince: province,
        currentCommune: commune,
        avatarDataUrl: photoUrl,
        whatsappVerified: true,
        hasSecretCode: true,
        conditionsAccepted: true,
        conditionsAcceptedAt: nowIso,
        suspended: false,
        lastActiveAt: nowIso,
        createdAt: nowIso,
        passwordHash: hashPassword(secretCode),
        secretCodeHash: hashPassword(secretCode),
        secretCodeEnc: encryptSecretCode(secretCode),
        sessionVersion: 1,
      };
      db.users.unshift(user);
    } else {
      user.name = name;
      user.role = isSeller ? 'PRESTATAIRE' : 'CLIENT';
      user.province = province;
      user.commune = commune;
      user.avatarDataUrl = photoUrl;
      user.suspended = false;
      user.secretCodeHash = hashPassword(secretCode);
      user.secretCodeEnc = encryptSecretCode(secretCode);
      user.hasSecretCode = true;
    }

    let provider: ExpertProfile | null = null;
    let table: CielOuvertTableRecord | null = null;
    if (isSeller) {
      provider = user.providerId ? db.providers.find((p) => p.id === user!.providerId) || null : null;
      const endIso = new Date(Date.now() + Math.max(1, durationDays) * 86400000 * 30).toISOString();
      if (!provider) {
        provider = {
          id: `prv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          userId: user.id,
          accountType: 'PRESTATAIRE',
          accountCategory: 'VENDEUR',
          matricule: user.matricule || matricule,
          name: user.name,
          profession: sanitizeText(req.body?.profession, 100) || 'Vendeur Marché Ciel Ouvert',
          departmentId: 'dept-02',
          province,
          commune,
          currentProvince: province,
          currentCommune: commune,
          zones: [commune],
          canTravel: true,
          dispoNow: true,
          deliveryToday: true,
          priceCdf: null,
          priceLabel: 'Marché Ciel Ouvert',
          description: 'Stand officiel créé gratuitement par le Fondateur NAYOpro.',
          verified: true,
          idVerified: true,
          whatsappVerified: true,
          verificationTier: 'VERIFIE',
          availability: 'Disponible',
          rating: 5,
          reviewCount: 1,
          viewsCount: 0,
          requestsCount: 0,
          declaredRevenueCdf: 0,
          phone: user.phone,
          email: user.email,
          photoUrl,
          avatarDataUrl: photoUrl,
          avatarKey: 'vendeur',
          hasContact: true,
          realizations: [],
          subscriptionStatus: 'ACTIF',
          subscriptionCategory: 'C',
          subscriptionStartAt: nowIso,
          subscriptionEndAt: endIso,
          createdAt: nowIso,
        };
        db.providers.unshift(provider);
        user.providerId = provider.id;
      } else {
        provider.accountCategory = 'VENDEUR';
        provider.subscriptionStatus = 'ACTIF';
        provider.photoUrl = photoUrl;
        provider.avatarDataUrl = photoUrl;
        provider.verified = true;
      }

      const fDef = getEffectiveCielOuvertFormulaDef(db.cielOuvertSchedule, formulaId);
      const requestedTableNumber = sanitizeText(req.body?.tableNumber, 24).toUpperCase();
      const seqNum = (db.matriculeCounters.TBL || 0) + 1;
      db.matriculeCounters.TBL = seqNum;
      const tableNumber = requestedTableNumber || `TBL-${String(seqNum).padStart(3, '0')}`;
      const liveMinutes = formulaId === '24H' ? fDef.maxLiveMinutes * durationDays : fDef.maxLiveMinutes;
      const expiresAt = new Date(Date.now() + liveMinutes * 60000).toISOString();
      table = {
        id: `co-tbl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        tableNumber,
        userId: user.id,
        providerId: provider.id,
        sellerName: user.name,
        sellerMatricule: user.matricule || matricule,
        sellerPhone: user.phone,
        sellerEmail: user.email,
        sellerPhotoUrl: photoUrl,
        voterCardRef,
        province,
        commune,
        formulaId,
        formulaLabel: fDef.label,
        durationDays,
        maxPhotos: fDef.maxPhotos,
        maxVideos: fDef.maxVideos,
        maxLiveMinutes: liveMinutes,
        usedLiveMinutes: 0,
        pricePaidUsd: 0,
        pricePaidCdf: 0,
        isFreeFounderReservation: true,
        conditionsAccepted: true,
        conditionsAcceptedAt: nowIso,
        status: 'ACTIF',
        assignedAt: nowIso,
        expiresAt,
        photos: [photoUrl],
        videos: [],
        products: [],
        likesCount: 0,
        followersCount: 0,
        followerUserIds: [],
        isLiveNow: false,
        liveStartedAt: null,
      };
      db.cielOuvertTables.unshift(table);
    }

    addAdminLog('Inscription Gratuite Boss (Compte Moteur)', `${user.name} (${user.matricule}) — ${isSeller ? `Vendeur + ${table?.tableNumber}` : 'Client'} · 0 FC`);
    saveDatabase();
    res.status(201).json({
      user: sanitizeUserForAdmin(user),
      provider,
      table,
      newCode: secretCode,
    });
  });

  // Boss Compte Moteur : attribuer une table, changer formule/rôle, débloquer GRATUITEMENT (0 FC)
  app.post('/api/admin/ciel-ouvert/assign-table', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const rawId = sanitizeText(req.body?.identifier || req.body?.userId || req.body?.matricule, 128);
    if (!rawId) {
      res.status(400).json({ error: 'Identifiant / Matricule requis.' });
      return;
    }
    const normUpper = rawId.replace(/\s+/g, '').toUpperCase();
    const normLower = rawId.toLowerCase();
    const user = db.users.find(
      (u) =>
        u.id === rawId ||
        (u.matricule && u.matricule.toUpperCase() === normUpper) ||
        (u.email && u.email.toLowerCase() === normLower)
    );
    if (!user) {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const rawFormula = sanitizeText(req.body?.formulaId, 10).toUpperCase();
    const formulaId: CielOuvertFormulaId =
      rawFormula === '2H' || rawFormula === '6H' || rawFormula === '10H' || rawFormula === '24H' ? rawFormula : '10H';
    const durationDays = formulaId === '24H' ? Math.max(1, Math.min(30, Math.round(Number(req.body?.durationDays) || 1))) : 1;
    const fDef = getEffectiveCielOuvertFormulaDef(db.cielOuvertSchedule, formulaId);
    const requestedRole = sanitizeText(req.body?.targetRole, 30).toUpperCase();
    const category =
      requestedRole === 'EXPERT' || requestedRole === 'FOURNISSEUR' || requestedRole === 'ENTREPRISE'
        ? requestedRole
        : 'VENDEUR';

    if (user.role !== 'ADMIN') {
      user.role = category === 'ENTREPRISE' ? 'ENTREPRISE' : requestedRole === 'CLIENT' ? 'CLIENT' : 'PRESTATAIRE';
    }
    user.suspended = false;
    user.inactiveCleanedAt = undefined;
    clearCodeLoginFailuresForUser({ rawIdentifier: rawId, user });

    let provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    if (!provider && requestedRole !== 'CLIENT') {
      provider = {
        id: `prv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userId: user.id,
        accountType: category === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE',
        accountCategory: category,
        matricule: user.matricule || generateNextMatricule('VD', db),
        name: user.name,
        profession: `${category} Marché Ciel Ouvert`,
        departmentId: 'dept-02',
        province: user.province || 'Kinshasa',
        commune: user.commune || 'Gombe',
        zones: [user.commune || 'Gombe'],
        canTravel: true,
        dispoNow: true,
        deliveryToday: true,
        priceCdf: null,
        priceLabel: 'Marché Ciel Ouvert',
        description: 'Profil activé gratuitement par le Fondateur NAYOpro.',
        verified: true,
        idVerified: true,
        whatsappVerified: true,
        verificationTier: 'VERIFIE',
        availability: 'Disponible',
        rating: 5,
        reviewCount: 1,
        viewsCount: 0,
        requestsCount: 0,
        declaredRevenueCdf: 0,
        phone: user.phone,
        email: user.email,
        photoUrl: user.avatarDataUrl || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
        avatarDataUrl: user.avatarDataUrl,
        avatarKey: category.toLowerCase(),
        hasContact: true,
        realizations: [],
        subscriptionStatus: 'ACTIF',
        subscriptionCategory: 'C',
        subscriptionStartAt: nowIso,
        subscriptionEndAt: new Date(Date.now() + 365 * 86400000).toISOString(),
        createdAt: nowIso,
      };
      db.providers.unshift(provider);
      user.providerId = provider.id;
    } else if (provider) {
      provider.accountCategory = category;
      provider.subscriptionStatus = 'ACTIF';
      provider.verified = true;
    }

    const liveMinutes =
      formulaId === '24H'
        ? (db.cielOuvertSchedule?.formulaLimits?.['24H']?.maxLiveMinutes
            ? fDef.maxLiveMinutes * durationDays
            : getCielOuvertDailyWindowMinutes(db.cielOuvertSchedule) * durationDays)
        : fDef.maxLiveMinutes;
    const expiresAt = new Date(Date.now() + liveMinutes * 60000).toISOString();
    let table = (db.cielOuvertTables || []).find((t) => t.userId === user.id && t.status === 'ACTIF');
    const customTblNum = sanitizeText(req.body?.tableNumber, 24).toUpperCase();
    if (!table) {
      const seqNum = (db.matriculeCounters.TBL || 0) + 1;
      db.matriculeCounters.TBL = seqNum;
      table = {
        id: `co-tbl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        tableNumber: customTblNum || `TBL-${String(seqNum).padStart(3, '0')}`,
        userId: user.id,
        providerId: provider?.id,
        sellerName: user.name,
        sellerMatricule: user.matricule || '',
        sellerPhone: user.phone,
        sellerEmail: user.email,
        sellerPhotoUrl: user.avatarDataUrl || provider?.photoUrl || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
        voterCardRef: sanitizeText(req.body?.voterCardRef, 80) || 'ADMIN-VERIFIE',
        province: user.province || 'Kinshasa',
        commune: user.commune || 'Gombe',
        formulaId,
        formulaLabel: fDef.label,
        durationDays,
        maxPhotos: fDef.maxPhotos,
        maxVideos: fDef.maxVideos,
        maxLiveMinutes: liveMinutes,
        usedLiveMinutes: 0,
        pricePaidUsd: 0,
        pricePaidCdf: 0,
        isFreeFounderReservation: true,
        conditionsAccepted: true,
        conditionsAcceptedAt: nowIso,
        status: 'ACTIF',
        assignedAt: nowIso,
        expiresAt,
        photos: [],
        videos: [],
        products: [],
        likesCount: 0,
        followersCount: 0,
        followerUserIds: [],
        isLiveNow: false,
        liveStartedAt: null,
      };
      db.cielOuvertTables.unshift(table);
    } else {
      if (customTblNum) table.tableNumber = customTblNum;
      table.formulaId = formulaId;
      table.formulaLabel = fDef.label;
      table.durationDays = durationDays;
      table.maxPhotos = fDef.maxPhotos;
      table.maxVideos = fDef.maxVideos;
      table.maxLiveMinutes = liveMinutes;
      table.expiresAt = expiresAt;
      table.status = 'ACTIF';
      table.isFreeFounderReservation = true;
    }

    addAdminLog('Attribution Table Gratuite (Compte Moteur)', `${user.name} (${user.matricule}) -> ${table.tableNumber} · Formule ${formulaId}`);
    saveDatabase();
    res.json({ user: sanitizeUserForAdmin(user), provider, table });
  });

  // RÉSERVER UNE TABLE = DEVENIR VENDEUR AUTOMATIQUEMENT (avec carte d'électeur, vraie photo, conditions cochées, paiement)
  app.post('/api/ciel-ouvert/reserve-table', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    if (req.body?.conditionsAccepted !== true) {
      res.status(400).json({ error: "Veuillez lire et accepter les Conditions NAYOpro avant de payer et réserver votre table." });
      return;
    }
    const sellerName = sanitizeText(req.body?.sellerName, 120) || user.name;
    const sellerPhone = sanitizeText(req.body?.sellerPhone, 40) || user.phone;
    const province = sanitizeText(req.body?.province, 60) || user.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user.commune || 'Gombe';
    const voterCardRef = sanitizeText(req.body?.voterCardRef, 80);
    if (!voterCardRef || voterCardRef.length < 4) {
      res.status(400).json({ error: "La référence de votre carte d'électeur est obligatoire pour réserver une table." });
      return;
    }
    const rawPhoto = req.body?.sellerPhotoUrl || user.avatarDataUrl;
    const sellerPhotoUrl = isSafeRemoteMediaUrl(rawPhoto) || isSafeAttachmentDataUrl(rawPhoto);
    const photoFileNameHint = sanitizeText(req.body?.photoFileName, 140);
    if (!sellerPhotoUrl) {
      res.status(400).json({ error: 'Une vraie photo prise avec votre appareil photo est obligatoire.' });
      return;
    }
    if (isAiGeneratedPhotoHeuristic(photoFileNameHint) || isAiGeneratedPhotoHeuristic(sellerPhotoUrl)) {
      res.status(400).json({ error: 'Veuillez mettre une vraie photo prise avec votre appareil photo, pas une image générée par IA' });
      return;
    }

    const rawFormula = sanitizeText(req.body?.formulaId, 10).toUpperCase();
    const formulaId: CielOuvertFormulaId =
      rawFormula === '2H' || rawFormula === '6H' || rawFormula === '10H' || rawFormula === '24H' ? rawFormula : '2H';
    const durationDays = formulaId === '24H' ? Math.max(1, Math.min(30, Math.round(Number(req.body?.durationDays) || 1))) : 1;
    const fDef = getEffectiveCielOuvertFormulaDef(db.cielOuvertSchedule, formulaId);
    const schedule = db.cielOuvertSchedule || getDefaultCielOuvertSchedule();
    const usdToCdf = db.exchangeRates?.usdToCdf || 2850;
    const baseUsd = schedule.formulaPricesUsd?.[formulaId] ?? DEFAULT_CIEL_OUVERT_PRICES_USD[formulaId];
    const isFounderFree = user.role === 'ADMIN';
    const pricePaidUsd = isFounderFree ? 0 : baseUsd * durationDays;
    const pricePaidCdf = isFounderFree ? 0 : Math.round(pricePaidUsd * usdToCdf);
    const operator = sanitizeText(req.body?.operator, 40) || (isFounderFree ? 'COMPTE_MOTEUR_GRATUIT' : 'M-Pesa');
    const transactionRef = sanitizeText(req.body?.transactionRef, 80) || (isFounderFree ? `BOSS-FREE-${Date.now()}` : '');
    if (!isFounderFree && transactionRef.length < 3) {
      res.status(400).json({ error: 'Référence de paiement Mobile Money requise pour confirmer la réservation.' });
      return;
    }

    const nowIso = new Date().toISOString();
    user.name = sellerName;
    user.phone = sellerPhone;
    user.province = province;
    user.commune = commune;
    user.avatarDataUrl = sellerPhotoUrl;
    user.conditionsAccepted = true;
    user.conditionsAcceptedAt = user.conditionsAcceptedAt || nowIso;

    // Conversion automatique CLIENT -> VENDEUR (sans rétrograder ADMIN / ENTREPRISE)
    if (user.role === 'CLIENT') {
      user.role = 'PRESTATAIRE';
      if (!user.matricule || user.matricule.startsWith('NAYO-CL-')) {
        // Conserver le matricule existant pour ne jamais casser les connexions existantes
        user.matricule = user.matricule || generateNextMatricule('VD', db);
      }
    }

    let provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    if (!provider) {
      provider = {
        id: `prv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userId: user.id,
        accountType: user.role === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE',
        accountCategory: 'VENDEUR',
        matricule: user.matricule || generateNextMatricule('VD', db),
        name: sellerName,
        profession: sanitizeText(req.body?.profession, 100) || 'Vendeur Marché Ciel Ouvert',
        departmentId: 'dept-02',
        province,
        commune,
        currentProvince: province,
        currentCommune: commune,
        zones: [commune],
        canTravel: true,
        dispoNow: true,
        deliveryToday: true,
        priceCdf: null,
        priceLabel: 'Marché Ciel Ouvert',
        description: 'Boutique Vendeur officielle avec Table Ciel Ouvert NAYOpro.',
        verified: true,
        idVerified: true,
        whatsappVerified: true,
        verificationTier: 'VERIFIE',
        availability: 'Disponible',
        rating: 5,
        reviewCount: 1,
        viewsCount: 0,
        requestsCount: 0,
        declaredRevenueCdf: 0,
        phone: sellerPhone,
        email: user.email,
        photoUrl: sellerPhotoUrl,
        avatarDataUrl: sellerPhotoUrl,
        avatarKey: 'vendeur',
        hasContact: true,
        realizations: [],
        subscriptionStatus: 'ACTIF',
        subscriptionCategory: 'C',
        subscriptionStartAt: nowIso,
        subscriptionEndAt: new Date(Date.now() + 30 * 86400000).toISOString(),
        createdAt: nowIso,
      };
      db.providers.unshift(provider);
      user.providerId = provider.id;
    } else {
      provider.accountCategory = provider.accountCategory === 'EXPERT' ? 'VENDEUR' : provider.accountCategory;
      provider.subscriptionStatus = 'ACTIF';
      provider.photoUrl = sellerPhotoUrl;
      provider.avatarDataUrl = sellerPhotoUrl;
      provider.verified = true;
      provider.idVerified = true;
    }

    const liveMinutes =
      formulaId === '24H'
        ? (db.cielOuvertSchedule?.formulaLimits?.['24H']?.maxLiveMinutes
            ? fDef.maxLiveMinutes * durationDays
            : getCielOuvertDailyWindowMinutes(db.cielOuvertSchedule) * durationDays)
        : fDef.maxLiveMinutes;
    const expiresAt = new Date(Date.now() + liveMinutes * 60000).toISOString();
    const seqNum = (db.matriculeCounters.TBL || 0) + 1;
    db.matriculeCounters.TBL = seqNum;
    const tableNumber = `TBL-${String(seqNum).padStart(3, '0')}`;

    const table: CielOuvertTableRecord = {
      id: `co-tbl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      tableNumber,
      userId: user.id,
      providerId: provider.id,
      sellerName,
      sellerMatricule: user.matricule || provider.matricule || '',
      sellerPhone,
      sellerEmail: user.email,
      sellerPhotoUrl,
      voterCardRef,
      province,
      commune,
      formulaId,
      formulaLabel: fDef.label,
      durationDays,
      maxPhotos: fDef.maxPhotos,
      maxVideos: fDef.maxVideos,
      maxLiveMinutes: liveMinutes,
      usedLiveMinutes: 0,
      pricePaidUsd,
      pricePaidCdf,
      isFreeFounderReservation: isFounderFree,
      conditionsAccepted: true,
      conditionsAcceptedAt: nowIso,
      status: 'ACTIF',
      assignedAt: nowIso,
      expiresAt,
      photos: [sellerPhotoUrl],
      videos: [],
      products: [],
      likesCount: 0,
      followersCount: 0,
      followerUserIds: [],
      isLiveNow: false,
      liveStartedAt: null,
    };
    db.cielOuvertTables.unshift(table);

    recordTraceability({
      category: 'ABONNEMENT',
      actorUserId: user.id,
      actorName: sellerName,
      actorMatricule: user.matricule,
      province,
      commune,
      summary: `Réservation Table ${tableNumber} (${formulaId}) -> Conversion automatique en VENDEUR (${pricePaidUsd} USD / ${pricePaidCdf} CDF).`,
      refCode: transactionRef,
    });
    saveDatabase();

    const refreshedToken =
      user.role === 'ADMIN'
        ? undefined
        : signSessionToken(user.id, user.role, getUserSessionVersion(user));

    res.status(201).json({
      token: refreshedToken,
      user: sanitizeUser(user),
      provider: sanitizePublicProvider(provider),
      table,
    });
  });

  app.post('/api/ciel-ouvert/tables/:tableId/media', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const table = (db.cielOuvertTables || []).find((t) => t.id === req.params.tableId);
    if (!table) {
      res.status(404).json({ error: 'Table introuvable.' });
      return;
    }
    if (table.userId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé à cette table.' });
      return;
    }
    const mediaType = sanitizeText(req.body?.type, 20).toUpperCase();
    const url = isSafeRemoteMediaUrl(req.body?.url) || isSafeAttachmentDataUrl(req.body?.url);
    const title = sanitizeText(req.body?.title, 120) || 'Présentation produit';
    if (!url) {
      res.status(400).json({ error: 'Média photo ou vidéo valide requis.' });
      return;
    }
    if (mediaType === 'VIDEO') {
      if (table.videos.length >= table.maxVideos) {
        res.status(403).json({ error: 'Passe à 6h, 10h ou 24h', code: 'QUOTA_EXCEEDED' });
        return;
      }
      table.videos.push({
        id: `vid-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        title,
        videoUrl: url,
        createdAt: new Date().toISOString(),
      });
    } else {
      if (table.photos.length >= table.maxPhotos) {
        res.status(403).json({ error: 'Passe à 6h, 10h ou 24h', code: 'QUOTA_EXCEEDED' });
        return;
      }
      if (isAiGeneratedPhotoHeuristic(sanitizeText(req.body?.fileName, 140)) || isAiGeneratedPhotoHeuristic(url)) {
        res.status(400).json({ error: 'Veuillez mettre une vraie photo prise avec votre appareil photo, pas une image générée par IA' });
        return;
      }
      table.photos.push(url);
    }
    saveDatabase();
    res.json({ table });
  });

  app.post('/api/ciel-ouvert/tables/:tableId/products', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const table = (db.cielOuvertTables || []).find((t) => t.id === req.params.tableId);
    if (!table) {
      res.status(404).json({ error: 'Table introuvable.' });
      return;
    }
    if (table.userId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé à cette table.' });
      return;
    }
    const name = sanitizeText(req.body?.name, 140);
    const priceCdf = Math.max(0, Math.round(Number(req.body?.priceCdf) || 0));
    const description = sanitizeText(req.body?.description, 400);
    const rawQty = req.body?.stockQuantity;
    const stockQuantity =
      rawQty === null || rawQty === undefined || rawQty === ''
        ? null
        : Math.max(0, Math.round(Number(rawQty) || 0));
    const photoUrl = req.body?.photoUrl
      ? isSafeRemoteMediaUrl(req.body.photoUrl) || isSafeAttachmentDataUrl(req.body.photoUrl)
      : undefined;

    if (!name || priceCdf <= 0) {
      res.status(400).json({ error: 'Nom de marchandise et prix (CDF) requis.' });
      return;
    }
    if (photoUrl && !table.photos.includes(photoUrl)) {
      if (table.photos.length >= table.maxPhotos) {
        res.status(403).json({ error: 'Passe à 6h, 10h ou 24h', code: 'QUOTA_EXCEEDED' });
        return;
      }
      table.photos.push(photoUrl);
    }
    const nowIso = new Date().toISOString();
    const product: CielOuvertProduct = {
      id: `co-prod-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      name,
      priceCdf,
      description,
      photoUrl,
      stockQuantity,
      soldQuantity: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    table.products.unshift(product);
    saveDatabase();
    res.status(201).json({ product, table });
  });

  app.patch('/api/ciel-ouvert/tables/:tableId/products/:productId', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const table = (db.cielOuvertTables || []).find((t) => t.id === req.params.tableId);
    if (!table) {
      res.status(404).json({ error: 'Table introuvable.' });
      return;
    }
    if (table.userId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const product = table.products.find((p) => p.id === req.params.productId);
    if (!product) {
      res.status(404).json({ error: 'Article introuvable.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      product.name = sanitizeText(req.body.name, 140);
    }
    if (req.body?.priceCdf !== undefined) {
      product.priceCdf = Math.max(1, Math.round(Number(req.body.priceCdf) || product.priceCdf));
    }
    if (req.body?.stockQuantity !== undefined) {
      product.stockQuantity =
        req.body.stockQuantity === null || req.body.stockQuantity === ''
          ? null
          : Math.max(product.soldQuantity, Math.round(Number(req.body.stockQuantity) || 0));
    }
    if (typeof req.body?.description === 'string') {
      product.description = sanitizeText(req.body.description, 400);
    }
    product.updatedAt = new Date().toISOString();
    saveDatabase();
    res.json({ product, table });
  });

  app.delete('/api/ciel-ouvert/tables/:tableId/products/:productId', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const table = (db.cielOuvertTables || []).find((t) => t.id === req.params.tableId);
    if (!table) {
      res.status(404).json({ error: 'Table introuvable.' });
      return;
    }
    if (table.userId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    table.products = table.products.filter((p) => p.id !== req.params.productId);
    saveDatabase();
    res.json({ table });
  });

  app.post('/api/ciel-ouvert/tables/:tableId/live/start', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const table = (db.cielOuvertTables || []).find((t) => t.id === req.params.tableId);
    if (!table) {
      res.status(404).json({ error: 'Table introuvable.' });
      return;
    }
    if (table.userId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé à cette table.' });
      return;
    }
    const marketWindow = computeCielOuvertMarketWindow(db.cielOuvertSchedule);
    if (!marketWindow.isOpen && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: marketWindow.reason });
      return;
    }
    if ((table.usedLiveMinutes || 0) >= table.maxLiveMinutes) {
      res.status(403).json({ error: 'Passe à 6h, 10h ou 24h', code: 'QUOTA_EXCEEDED' });
      return;
    }
    const title = sanitizeText(req.body?.title, 120) || table.liveTitle || `Live ${table.tableNumber} — ${table.sellerName}`;
    table.isLiveNow = true;
    table.liveStartedAt = table.liveStartedAt || new Date().toISOString();
    table.liveTitle = title;
    const room = getOrCreateLiveRoom(table);
    room.isLive = true;
    room.title = title;
    room.startedAt = table.liveStartedAt;
    room.startedAtMs = Date.parse(table.liveStartedAt) || Date.now();
    saveDatabase();
    broadcastLiveLobbyUpdate();
    res.json({ table, summary: computeRoomSummary(table, room) });
  });

  app.post('/api/ciel-ouvert/tables/:tableId/live/stop', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const table = (db.cielOuvertTables || []).find((t) => t.id === req.params.tableId);
    if (!table) {
      res.status(404).json({ error: 'Table introuvable.' });
      return;
    }
    if (table.userId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    if (table.liveStartedAt) {
      const elapsed = Math.max(0, (Date.now() - Date.parse(table.liveStartedAt)) / 60000);
      table.usedLiveMinutes = Math.round(((table.usedLiveMinutes || 0) + elapsed) * 100) / 100;
    }
    table.isLiveNow = false;
    table.liveStartedAt = null;
    const room = liveRooms.get(table.id);
    if (room) {
      room.isLive = false;
      room.latestFrame = undefined;
      broadcastToLiveRoom(room, { type: 'live:stopped', tableId: table.id });
    }
    saveDatabase();
    broadcastLiveLobbyUpdate();
    res.json({ table });
  });

  // COMMANDE + PAIEMENT EN LIGNE + STOCK AUTOMATIQUE + CODE UNIQUE + FACTURE OFFICIELLE
  app.post('/api/ciel-ouvert/orders', optionalAuth, (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    const ordLimit = checkPublicActionRateLimit(`co-order:${ip}`, 10, 15 * 60 * 1000);
    if (!ordLimit.allowed) {
      res.setHeader('Retry-After', String(ordLimit.retryAfterSec));
      res.status(429).json({ error: 'Trop de commandes soumises. Patientez quelques minutes.' });
      return;
    }
    const db = getDb();
    const tableId = sanitizeText(req.body?.tableId, 128);
    const productId = sanitizeText(req.body?.productId, 128);
    const quantity = Math.max(1, Math.min(500, Math.round(Number(req.body?.quantity) || 1)));
    const table = (db.cielOuvertTables || []).find((t) => t.id === tableId && t.status === 'ACTIF');
    if (!table) {
      res.status(404).json({ error: 'Stand / Table vendeur introuvable.' });
      return;
    }
    const product = table.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Marchandise introuvable sur cette table.' });
      return;
    }

    if (product.stockQuantity !== null) {
      const remaining = Math.max(0, product.stockQuantity - (product.soldQuantity || 0));
      if (remaining <= 0) {
        res.status(400).json({ error: 'Quantité vide / Épuisé' });
        return;
      }
      if (quantity > remaining) {
        res.status(400).json({ error: `Stock insuffisant : seulement ${remaining} disponible(s).` });
        return;
      }
    }

    const ALLOWED_OPERATORS = new Set([
      'M-Pesa',
      'Orange Money',
      'Airtel Money',
      'MTN MoMo',
      'Wave',
      'Carte',
      'PayPal',
      'Apple Pay',
      'Mobile Money',
    ]);
    const rawOperator = sanitizeText(req.body?.operator, 40) || 'M-Pesa';
    const operator = ALLOWED_OPERATORS.has(rawOperator) ? rawOperator : 'Mobile Money';
    const submittedRef = sanitizeText(req.body?.transactionRef, 80);
    const transactionRef = submittedRef || `CO-PAY-${Date.now().toString(36).toUpperCase()}`;

    // Anti-faux paiement : une référence ne peut JAMAIS être réutilisée
    const normRef = transactionRef.trim().toLowerCase();
    if (
      submittedRef &&
      (db.cielOuvertOrders || []).some((o) => (o.transactionRef || '').trim().toLowerCase() === normRef)
    ) {
      recordPlanetaryAttack(req, `Réutilisation référence paiement Ciel Ouvert (${submittedRef})`, false);
      res.status(409).json({
        error: 'Cette référence de paiement a déjà été utilisée. Paiement refusé.',
      });
      return;
    }

    const authUser = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const buyerName = sanitizeText(req.body?.buyerName, 120) || authUser?.name || 'Client NAYOpro';
    const buyerPhone = sanitizeText(req.body?.buyerPhone, 40) || authUser?.phone || '+243000000000';

    const totalAmountCdf = product.priceCdf * quantity;
    // Vérification paiement côté serveur : confirmé uniquement si référence reçue officiellement
    const matchedReceipt = submittedRef
      ? (db.payments || []).find(
          (r) =>
            r.status === 'Validé' &&
            String(r.transactionRef || '').trim().toLowerCase() === normRef &&
            Number(r.paidAmountCdf || r.amountCdf || 0) >= totalAmountCdf
        )
      : undefined;
    const verifiedPaymentStatus: 'PAYÉ' | 'EN ATTENTE' = matchedReceipt ? 'PAYÉ' : 'EN ATTENTE';

    product.soldQuantity = (product.soldQuantity || 0) + quantity;
    product.updatedAt = new Date().toISOString();
    const remainingAfterOrder =
      product.stockQuantity === null ? null : Math.max(0, product.stockQuantity - product.soldQuantity);

    const nowIso = new Date().toISOString();
    const orderNumber = generateNextMatricule('COCMD', db);
    const invoiceNumber = generateNextMatricule('COFAC', db);
    const pickupCode = generateUniquePickupCode(db.cielOuvertOrders);

    const invoice: InvoiceRecord = {
      id: `inv-co-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      invoiceNumber,
      quoteId: orderNumber,
      clientId: authUser?.id || buyerPhone,
      clientName: buyerName,
      clientMatricule: authUser?.matricule || 'CLIENT-CO',
      clientPhone: buyerPhone,
      providerId: table.providerId || table.userId,
      providerName: table.sellerName,
      providerMatricule: table.sellerMatricule,
      providerPhone: table.sellerPhone,
      service: `[Ciel Ouvert ${table.tableNumber}] ${product.name}`,
      description: `Achat Marché Ciel Ouvert · ${product.name} × ${quantity} · Code retrait ${pickupCode} · Statut paiement: ${verifiedPaymentStatus}`,
      quantity,
      unitPriceCdf: product.priceCdf,
      amountCdf: totalAmountCdf,
      currency: 'CDF',
      paymentMethod: operator === 'M-Pesa' || operator === 'Orange Money' || operator === 'Airtel Money' ? operator : 'Mobile Money',
      tvaApplicable: false,
      beforePhotos: [],
      afterPhotos: [],
      locked: true,
      createdAt: nowIso,
    };
    db.invoices.unshift(invoice);

    const order: CielOuvertOrderRecord = {
      id: `co-ord-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      orderNumber,
      tableId: table.id,
      tableNumber: table.tableNumber,
      sellerUserId: table.userId,
      sellerName: table.sellerName,
      sellerMatricule: table.sellerMatricule,
      sellerPhone: table.sellerPhone,
      productId: product.id,
      productName: product.name,
      quantity,
      unitPriceCdf: product.priceCdf,
      totalAmountCdf,
      remainingAfterOrder,
      buyerUserId: authUser?.id,
      buyerName,
      buyerPhone,
      operator,
      transactionRef,
      paymentStatus: verifiedPaymentStatus,
      pickupCode,
      codeStatus: 'VALIDE',
      invoiceId: invoice.id,
      invoiceNumber,
      createdAt: nowIso,
      paidAt: nowIso,
    };
    db.cielOuvertOrders.unshift(order);

    recordTraceability({
      category: 'FACTURE',
      actorUserId: authUser?.id,
      actorName: buyerName,
      actorMatricule: authUser?.matricule,
      targetName: table.sellerName,
      targetMatricule: table.sellerMatricule,
      province: table.province,
      commune: table.commune,
      summary: `Achat Ciel Ouvert (${table.tableNumber}) : ${product.name} × ${quantity} (${totalAmountCdf.toLocaleString('fr-FR')} CDF) — Code ${pickupCode} · Facture ${invoiceNumber}.`,
      refCode: pickupCode,
    });
    saveDatabase();

    res.status(201).json({
      order,
      invoice,
      table: sanitizePublicCielOuvertTable(table),
      stockSummary:
        remainingAfterOrder === null
          ? `${product.soldQuantity} payé(s)`
          : remainingAfterOrder === 0
            ? 'Quantité vide / Épuisé'
            : `${product.soldQuantity} payés, ${remainingAfterOrder} restants`,
    });
  });

  // VÉRIFIER UN CODE (fonctionne MÊME APRÈS la fin du marché) -> 1re fois "Code valide", 2e fois "Code déjà utilisé"
  app.post('/api/ciel-ouvert/verify-code', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const rawCode = sanitizeText(req.body?.code || req.body?.pickupCode, 40).replace(/\s+/g, '').toUpperCase();
    if (!rawCode) {
      res.status(400).json({ valid: false, message: 'Entrez le code à vérifier.' });
      return;
    }
    const actor = db.users.find((u) => u.id === req.authUser!.id);
    const isAdmin = req.authUser!.role === 'ADMIN';
    const order = (db.cielOuvertOrders || []).find((o) => o.pickupCode.toUpperCase() === rawCode);
    if (!order) {
      res.status(404).json({ valid: false, status: 'INCONNU', message: 'Code introuvable.' });
      return;
    }
    if (!isAdmin && order.sellerUserId !== req.authUser!.id) {
      res.status(403).json({ valid: false, message: 'Ce code appartient à une autre table vendeur.' });
      return;
    }
    if (order.codeStatus === 'UTILISÉ') {
      res.json({
        valid: false,
        alreadyUsed: true,
        status: 'DÉJÀ UTILISÉ',
        message: 'Code déjà utilisé',
        order,
      });
      return;
    }
    order.codeStatus = 'UTILISÉ';
    order.verifiedAt = new Date().toISOString();
    order.verifiedByName = actor?.name || 'Vendeur NAYOpro';
    saveDatabase();
    res.json({
      valid: true,
      alreadyUsed: false,
      status: 'VALIDE',
      message: 'Code valide',
      order,
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Route API introuvable.' });
  });

  if (includeFrontend) {
    // Vite Dev Middleware ou Serveur Statique Production
    if (process.env.NODE_ENV !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        plugins: [
          {
            name: 'nayopro-disable-hmr-ws-client',
            enforce: 'post',
            transform(code, id) {
              const cleanId = id.split('?')[0].replace(/\\/g, '/');
              if (cleanId.endsWith('/vite/dist/client/client.mjs') || cleanId.endsWith('/@vite/client')) {
                const startMarker = 'const transport = normalizeModuleRunnerTransport((() => {';
                const endMarker = 'let willUnload = false;';
                const startIdx = code.indexOf(startMarker);
                const endIdx = code.indexOf(endMarker, startIdx);
                if (startIdx !== -1 && endIdx !== -1) {
                  const replacement =
                    'const transport = normalizeModuleRunnerTransport({\n' +
                    '  async connect() {},\n' +
                    '  async disconnect() {},\n' +
                    '  send() {},\n' +
                    '});\n';
                  return {
                    code: code.slice(0, startIdx) + replacement + code.slice(endIdx),
                    map: null,
                  };
                }
              }
              return null;
            },
          },
        ],
        server: {
          middlewareMode: true,
          hmr: false,
          ws: false,
          allowedHosts: true,
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      const distIndexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(distIndexPath)) {
        app.use(
          express.static(distDir, {
            setHeaders: (res, filePath) => {
              if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
                res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
                res.setHeader('Pragma', 'no-cache');
                res.setHeader('Expires', '0');
              }
            },
          })
        );
        app.get('*', (req, res) => {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
          if (isSecretAdminRequestPath(req.path)) {
            res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
            try {
              const html = fs.readFileSync(distIndexPath, 'utf8');
              const injected = html.replace(
                '</head>',
                '    <meta name="nayopro-admin-gate" content="1" />\n    <meta name="robots" content="noindex, nofollow, noarchive" />\n  </head>'
              );
              res.type('html').send(injected);
              return;
            } catch {
              // fallback to static sendFile
            }
          }
          res.sendFile(distIndexPath);
        });
      } else {
        app.get('/', (_req, res) => {
          res.json({ ok: true, status: 'healthy', service: 'nayopro-api' });
        });
        app.use((_req, res) => {
          res.status(404).json({ error: 'Ressource introuvable.' });
        });
      }
    }
  } else {
    app.get('/', (_req, res) => {
      res.json({ ok: true, status: 'healthy', service: 'nayopro-api' });
    });
    app.use((_req, res) => {
      res.status(404).json({ error: 'Ressource introuvable.' });
    });
  }

  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled Express error:', req.method, req.path, err);
    if (res.headersSent) return;
    if (req.path.startsWith('/api')) {
      res.status(500).json({ error: 'Erreur interne du serveur.' });
      return;
    }
    res.status(500).send('Erreur interne du serveur.');
  });

  return app;
}

async function startServer(): Promise<void> {
  const includeFrontend = process.env.INCLUDE_FRONTEND !== 'false';
  const httpServer = http.createServer();
  const app = await createApp({ includeFrontend, httpServer });
  httpServer.on('request', app);
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`NAYOpro serveur actif sur http://0.0.0.0:${PORT}`);
    startDailyBackupScheduler();
  });
}

if (process.env.NAYOPRO_NO_LISTEN !== '1') {
  startServer().catch((err) => {
    console.error('Échec démarrage serveur NAYOpro:', err);
    process.exit(1);
  });
}
