// VERROU BOSS - NE JAMAIS MODIFIER SANS ORDRE DU BOSS - Voir ADMIN_LOCK.md - Ne jamais perdre fichiers, clients, vues, visites, panneaux, TV.
import { getOrCreateVisitorClientId } from './security.ts';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import {
  ensureFreshFirebaseAdminToken,
  firebaseAuth,
  isFirebaseAdminSignedIn,
} from './firebase.ts';
import type {
  R32AuditJournalEntry,
  R32SettingKey,
  R32SettingsBundle,
} from '../../shared/r32Settings.ts';
import type {
  BackupCategoryCounts,
  BackupRestorePreview,
  BackupRestoreResult,
  PlatformBackupRecord,
} from './backupModel.ts';
import type {
  AdComment,
  AdCommentReply,
  AdMediaItem,
  AdMediaType,
  AdPlanDays,
  AdPosition,
  AdminDailySeriesPoint,
  AdminLogEntry,
  AdminNotificationChannelsConfig,
  AdminNotificationItem,
  AdminSecurityAlerts,
  AppLanguage,
  AssistantMetrics,
  BillboardAd,
  BlockedAttemptRecord,
  CallTraceEntry,
  ChatRemarqueClient,
  ChatSignalement,
  CommerceDispute,
  CommerceOrder,
  CommerceOrderStatus,
  CommerceProduct,
  CommerceReview,
  CategoryPriceMatrix,
  ContactMessageRecord,
  ControlCenterCheckItem,
  ConversationMessage,
  ConversationThread,
  CvActivityLog,
  CvItem,
  DailyNayoReport,
  DepartmentItem,
  EspacePost,
  EspacePostType,
  ExchangeRates,
  ExpertProfile,
  FirebaseSyncPreview,
  FounderDurationKey,
  InvoiceRecord,
  JobApplication,
  JobOffer,
  MachineryItem,
  MachineryRental,
  MachineryStatus,
  MarketingPoster,
  MaterialItem,
  MaterialOrder,
  MaterialOrderStatus,
  PartnerItem,
  PartnerPricingPlan,
  PartnerStatus,
  PaymentNumberEntry,
  PlatformStats,
  PortfolioEntry,
  PosterFormat,
  PosterTemplate,
  ProblemRequest,
  QuoteRequest,
  RegistrationDraft,
  ReportItem,
  Review,
  SiteSettings,
  SosAlert,
  SubscriptionConfig,
  SubscriptionPayment,
  TraceabilityEntry,
  UrgentBroadcast,
  UserAccount,
  WaitingDemand,
  ReclamationRecord,
  PaiementRecu,
  BillboardZonePricing,
  DocumentAuthenticityResult,
  EmployeeActivityLog,
  EmployeeDossier,
  EmployeePaymentRecord,
  EmployeeSessionProfile,
  HierarchyReportRecord,
  IdentityDocumentType,
  IdentityVerificationRecord,
  PatronDelegatedAuth,
  PatronSecurityAlert,
  PostAccessCodeRecord,
  StaffPostRecord,
  StaffPostScope,
  StaffRoleCode,
  CielOuvertFormulaConfig,
  CielOuvertFormulaId,
  CielOuvertLiveSessionSummary,
  CielOuvertMarketWindow,
  CielOuvertOrderRecord,
  CielOuvertProduct,
  CielOuvertScheduleConfig,
  CielOuvertTableRecord,
  FileMetadataRecord,
  FileSourceCategory,
  FileStorageProvider,
  FileTrashRecord,
} from '../types.ts';

export const ADMIN_SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 heures
export const EMPLOYEE_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes d'inactivité
const ADMIN_TOKEN_STORAGE_KEY = 'nayopro_admin_session_token_v1';
const ADMIN_USER_STORAGE_KEY = 'nayopro_admin_session_user_v1';
const ADMIN_EXPIRES_STORAGE_KEY = 'nayopro_admin_session_expires_v1';

const EMPLOYEE_TOKEN_STORAGE_KEY = 'nayopro_employee_session_token_v1';
const EMPLOYEE_PROFILE_STORAGE_KEY = 'nayopro_employee_session_profile_v1';
const EMPLOYEE_LAST_ACTIVE_STORAGE_KEY = 'nayopro_employee_session_last_active_v1';

// Jeton actif en mémoire JS, synchronisé avec la session Admin persistée (24h)
let memoryEmployeeToken: string | null = null;

function sanitizeUserForStorage(user: UserAccount): UserAccount {
  const copy = { ...user } as UserAccount & Record<string, unknown>;
  delete copy.password;
  delete copy.passwordHash;
  delete copy.secretCode;
  delete copy.secretCodeHash;
  delete copy.secretCodeEnc;
  delete copy.adminVisibleCode;
  return copy;
}

export function clearSavedAdminSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(ADMIN_USER_STORAGE_KEY);
    window.localStorage.removeItem(ADMIN_EXPIRES_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function saveAdminSession(token: string, user: UserAccount): void {
  if (!token || user?.role !== 'ADMIN') return;
  memoryAuthToken = token;
  if (typeof window === 'undefined') return;
  try {
    const expiresAt = Date.now() + ADMIN_SESSION_TTL_MS;
    window.localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
    window.localStorage.setItem(ADMIN_USER_STORAGE_KEY, JSON.stringify(sanitizeUserForStorage(user)));
    window.localStorage.setItem(ADMIN_EXPIRES_STORAGE_KEY, String(expiresAt));
  } catch {
    // ignore storage errors
  }
}

export function refreshSavedAdminSessionToken(token?: string, updatedUser?: UserAccount): void {
  if (typeof window === 'undefined') return;
  try {
    const existingToken = window.localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
    const existingExpires = Number(window.localStorage.getItem(ADMIN_EXPIRES_STORAGE_KEY) || '0');
    if (!existingToken || !Number.isFinite(existingExpires) || existingExpires <= Date.now()) {
      return;
    }
    if (token) {
      window.localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
    }
    if (updatedUser && updatedUser.role === 'ADMIN') {
      window.localStorage.setItem(ADMIN_USER_STORAGE_KEY, JSON.stringify(sanitizeUserForStorage(updatedUser)));
    }
    window.localStorage.setItem(ADMIN_EXPIRES_STORAGE_KEY, String(Date.now() + ADMIN_SESSION_TTL_MS));
  } catch {
    // ignore storage errors
  }
}

export function getSavedAdminSession(): { token: string; user: UserAccount; expiresAt: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const token = window.localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) || '';
    const userRaw = window.localStorage.getItem(ADMIN_USER_STORAGE_KEY) || '';
    const expiresAt = Number(window.localStorage.getItem(ADMIN_EXPIRES_STORAGE_KEY) || '0');
    if (!token || !userRaw || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      if (token || userRaw || expiresAt) {
        clearSavedAdminSession();
      }
      return null;
    }
    const parsedUser = JSON.parse(userRaw) as UserAccount;
    if (!parsedUser || parsedUser.role !== 'ADMIN' || !parsedUser.id) {
      clearSavedAdminSession();
      return null;
    }
    return { token, user: parsedUser, expiresAt };
  } catch {
    clearSavedAdminSession();
    return null;
  }
}

let memoryAuthToken: string | null = (() => {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('nayopro_auth_token') || null;
})();

// Jeton dédié au Mode Client (aperçu Admin) : strictement en mémoire, n'écrase JAMAIS la session Admin persistée
let memoryClientPreviewToken: string | null = null;

export function setClientPreviewToken(token: string | null): void {
  memoryClientPreviewToken = token || null;
}

export function getClientPreviewToken(): string | null {
  return memoryClientPreviewToken;
}

export function isClientPreviewTokenActive(): boolean {
  return Boolean(memoryClientPreviewToken);
}

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem('nayopro_auth_token', token);
    } else {
      window.localStorage.removeItem('nayopro_auth_token');
    }
  } catch {}
}

export function getAuthToken(): string | null {
  if (memoryClientPreviewToken) {
    return memoryClientPreviewToken;
  }
  if (!memoryAuthToken && typeof window !== 'undefined') {
    memoryAuthToken = window.localStorage.getItem('nayopro_auth_token') || null;
  }
  return memoryAuthToken;
}

export const CLIENT_PREVIEW_USER_ID_CLIENT = 'usr-client-preview-admin';

export function isClientPreviewUser(user?: Pick<UserAccount, 'id' | 'matricule'> | null): boolean {
  if (!user) return false;
  return user.id === CLIENT_PREVIEW_USER_ID_CLIENT || user.matricule === 'TEST-CL-APERCU';
}

export function clearSavedEmployeeSession(): void {
  memoryEmployeeToken = null;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(EMPLOYEE_TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(EMPLOYEE_PROFILE_STORAGE_KEY);
    window.localStorage.removeItem(EMPLOYEE_LAST_ACTIVE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function saveEmployeeSession(token: string, profile: EmployeeSessionProfile): void {
  if (!token || !profile?.dossierId) return;
  memoryEmployeeToken = token;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EMPLOYEE_TOKEN_STORAGE_KEY, token);
    window.localStorage.setItem(EMPLOYEE_PROFILE_STORAGE_KEY, JSON.stringify(profile));
    window.localStorage.setItem(EMPLOYEE_LAST_ACTIVE_STORAGE_KEY, String(Date.now()));
  } catch {
    // ignore
  }
}

export function touchEmployeeSessionActivity(): void {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage.getItem(EMPLOYEE_TOKEN_STORAGE_KEY)) {
      window.localStorage.setItem(EMPLOYEE_LAST_ACTIVE_STORAGE_KEY, String(Date.now()));
    }
  } catch {
    // ignore
  }
}

export function getSavedEmployeeSession(): { token: string; profile: EmployeeSessionProfile; lastActiveAt: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const token = window.localStorage.getItem(EMPLOYEE_TOKEN_STORAGE_KEY) || '';
    const profileRaw = window.localStorage.getItem(EMPLOYEE_PROFILE_STORAGE_KEY) || '';
    const lastActiveAt = Number(window.localStorage.getItem(EMPLOYEE_LAST_ACTIVE_STORAGE_KEY) || '0');
    if (!token || !profileRaw || !Number.isFinite(lastActiveAt) || Date.now() - lastActiveAt > EMPLOYEE_IDLE_TIMEOUT_MS) {
      if (token || profileRaw || lastActiveAt) {
        clearSavedEmployeeSession();
      }
      return null;
    }
    const parsedProfile = JSON.parse(profileRaw) as EmployeeSessionProfile;
    if (!parsedProfile || !parsedProfile.dossierId || !parsedProfile.roleCode) {
      clearSavedEmployeeSession();
      return null;
    }
    memoryEmployeeToken = token;
    return { token, profile: parsedProfile, lastActiveAt };
  } catch {
    clearSavedEmployeeSession();
    return null;
  }
}

export function setEmployeeAuthToken(token: string | null): void {
  memoryEmployeeToken = token;
}

export function getEmployeeAuthToken(): string | null {
  return memoryEmployeeToken;
}

export function formatCdf(amount: number): string {
  return `${amount.toLocaleString('fr-FR')} CDF`;
}

export function normalizeWhatsAppDigits(phoneRaw: string = BRAND_INFO.phoneRaw): string {
  let digits = String(phoneRaw || '').replace(/[^\d]/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length === 10) {
    digits = `243${digits.slice(1)}`;
  }
  return digits || BRAND_INFO.phoneRaw.replace(/[^\d]/g, '');
}

export function buildWhatsAppLink(message: string, phoneRaw: string = BRAND_INFO.phoneRaw): string {
  const digits = normalizeWhatsAppDigits(phoneRaw);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function getContactGoUrl(
  kind: 'provider' | 'material' | 'espace' | 'ad',
  id: string,
  channel: 'whatsapp' | 'tel' = 'whatsapp',
  text?: string,
  sourceBlock?: string
): string {
  const qs = new URLSearchParams();
  qs.set('channel', channel);
  if (text) qs.set('text', text);
  if (sourceBlock) qs.set('sourceBlock', sourceBlock);
  return `/api/contact/go/${encodeURIComponent(kind)}/${encodeURIComponent(id)}?${qs.toString()}`;
}

async function request<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const { timeoutMs = 12_000, signal: externalSignal, ...fetchOptions } = options;
  const headers = new Headers(fetchOptions.headers || {});
  if (!headers.has('Content-Type') && fetchOptions.body) {
    headers.set('Content-Type', 'application/json');
  }
  const isEmployeePath = path.startsWith('/api/employee/');
  if (isEmployeePath) {
    const empToken = memoryEmployeeToken || getSavedEmployeeSession()?.token || null;
    if (empToken && !headers.has('x-employee-token')) {
      headers.set('x-employee-token', empToken);
      touchEmployeeSessionActivity();
    }
  } else if (!headers.has('Authorization')) {
    const activeToken = memoryClientPreviewToken || memoryAuthToken;
    if (activeToken) {
      headers.set('Authorization', `Bearer ${activeToken}`);
    }
  }

  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timeoutId =
    timeoutMs > 0
      ? globalThis.setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : undefined;

  let res: Response;
  try {
    res = await fetch(path, { ...fetchOptions, headers, signal: controller.signal });
  } catch (fetchErr) {
    if (timedOut) {
      const err = new Error('Connexion trop lente (délai dépassé).') as Error & {
        code?: string;
        isTimeout?: boolean;
      };
      err.code = 'network/timeout';
      err.isTimeout = true;
      throw err;
    }
    throw fetchErr;
  } finally {
    if (timeoutId !== undefined) globalThis.clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
  const refreshedToken = res.headers.get('X-Admin-Session-Token');
  if (res.ok && refreshedToken && memoryAuthToken) {
    memoryAuthToken = refreshedToken;
    refreshSavedAdminSessionToken(refreshedToken);
  }
  const refreshedMemberToken = res.headers.get('X-Member-Session-Token');
  if (res.ok && refreshedMemberToken && !isClientPreviewTokenActive()) {
    setAuthToken(refreshedMemberToken);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (isEmployeePath && res.status === 401) {
      clearSavedEmployeeSession();
    }
    const err = new Error((data as { error?: string }).error || `Erreur serveur (${res.status})`) as Error & {
      status?: number;
      httpStatus?: number;
      code?: string;
      serverCode?: string;
      blockTier?: '30m' | '24h';
      lockedUntil?: number;
      bannedUntil?: number;
    };
    err.status = res.status;
    err.httpStatus = res.status;
    const rawServerCode = typeof (data as { code?: unknown }).code === 'string' ? (data as { code: string }).code : undefined;
    if (rawServerCode) err.serverCode = rawServerCode;
    if (res.status === 401) err.code = 'storage/unauthenticated';
    else if (res.status === 403) err.code = 'storage/unauthorized';
    else if (rawServerCode) err.code = rawServerCode;
    if (typeof (data as { blockTier?: unknown }).blockTier === 'string') {
      err.blockTier = (data as { blockTier: '30m' | '24h' }).blockTier;
    }
    if (typeof (data as { lockedUntil?: unknown }).lockedUntil === 'number') {
      err.lockedUntil = (data as { lockedUntil: number }).lockedUntil;
    }
    if (typeof (data as { bannedUntil?: unknown }).bannedUntil === 'number') {
      err.bannedUntil = (data as { bannedUntil: number }).bannedUntil;
    }
    throw err;
  }
  return data as T;
}

export async function getOptionalBossFirebaseIdToken(interactive = false): Promise<string | undefined> {
  if (typeof window === 'undefined') return undefined;
  try {
    if (interactive) {
      const { idToken } = await ensureFreshFirebaseAdminToken({ interactive: true });
      return idToken || undefined;
    }
    const current = firebaseAuth.currentUser;
    if (current && isFirebaseAdminSignedIn(current)) {
      const token = await current.getIdToken(false).catch(() => '');
      return token || undefined;
    }
  } catch {
    // laissez le backend gérer l'erreur explicite ou déclencher le repli interactif
  }
  return undefined;
}

async function bossCielOuvertMutation<T>(
  path: string,
  options: RequestInit,
  interactiveRetry = true
): Promise<T> {
  const token = await getOptionalBossFirebaseIdToken(false);
  const firstHeaders = new Headers(options.headers || {});
  if (token) {
    firstHeaders.set('X-Firebase-Id-Token', token);
  }
  try {
    return await request<T>(path, { ...options, headers: firstHeaders });
  } catch (err) {
    const serverCode = (err as { serverCode?: string })?.serverCode;
    const needsFirebaseAuthRetry =
      serverCode === 'SERVICE_ACCOUNT_MISSING' ||
      serverCode === 'UNAUTHENTICATED' ||
      serverCode === 'PERMISSION_DENIED';
    if (interactiveRetry && needsFirebaseAuthRetry) {
      const { idToken } = await ensureFreshFirebaseAdminToken({ interactive: true });
      const retryHeaders = new Headers(options.headers || {});
      retryHeaders.set('X-Firebase-Id-Token', idToken);
      return await request<T>(path, { ...options, headers: retryHeaders });
    }
    throw err;
  }
}

export interface PublicBootstrapResponse {
  departments: DepartmentItem[];
  providers: ExpertProfile[];
  materials: MaterialItem[];
  machineryFleet?: MachineryItem[];
  jobs: JobOffer[];
  reviews: Review[];
  billboardAds: BillboardAd[];
  deletedBillboardAdIds?: string[];
  espacePosts: EspacePost[];
  partners?: PartnerItem[];
  subscriptionConfig: SubscriptionConfig;
  siteSettings?: SiteSettings;
  exchangeRates: ExchangeRates;
  broadcasts?: Array<{ id: string; message: string; sender: string; createdAt: string }>;
  adZonePricing?: BillboardZonePricing;
  r32Settings?: R32SettingsBundle;
}

export interface AuthResponse {
  token: string;
  user: UserAccount;
  provider: ExpertProfile | null;
  requires2fa?: boolean;
  challengeId?: string;
  challengeToken?: string;
  maskedEmail?: string;
  emailSent?: boolean;
  expiresInSec?: number;
  message?: string;
  durablePersisted?: boolean;
}

export interface SmartSearchItem {
  provider: ExpertProfile;
  distanceKm: number;
  etaMinutes: number;
  sameCommune: boolean;
  effProvince: string;
  effCommune: string;
}

export interface SmartSearchResponse {
  level1: SmartSearchItem[];
  level2: SmartSearchItem[];
  level3: SmartSearchItem[];
  neighborsChecked: string[];
  totalFound: number;
}

export interface PartnerExpiryAlert {
  partnerId: string;
  name: string;
  daysRemaining: number;
  contractEndDate: string;
  message: string;
}

export interface MachineryExpiryAlert {
  rentalId: string;
  rentalNumber: string;
  machineryName: string;
  clientName: string;
  endDate: string;
  message: string;
}

export interface AdminOverviewResponse {
  stats: PlatformStats;
  dailySeries?: AdminDailySeriesPoint[];
  securityAlerts: AdminSecurityAlerts;
  providers: ExpertProfile[];
  materials: MaterialItem[];
  materialOrders?: MaterialOrder[];
  machineryFleet?: MachineryItem[];
  machineryRentals?: MachineryRental[];
  marketingPosters?: MarketingPoster[];
  partnerExpiryAlerts?: PartnerExpiryAlert[];
  machineryExpiryAlerts?: MachineryExpiryAlert[];
  payments: SubscriptionPayment[];
  blockedAttempts?: BlockedAttemptRecord[];
  paymentNumbers?: PaymentNumberEntry[];
  quotes?: QuoteRequest[];
  jobs: JobOffer[];
  applications: JobApplication[];
  departments: DepartmentItem[];
  reports: ReportItem[];
  reviews: Review[];
  users: UserAccount[];
  logs: AdminLogEntry[];
  billboardAds: BillboardAd[];
  deletedBillboardAdIds?: string[];
  deletedUserIds?: string[];
  partners?: PartnerItem[];
  problemRequests?: ProblemRequest[];
  contactMessages?: ContactMessageRecord[];
  adminNotifications?: AdminNotificationItem[];
  notificationChannels?: AdminNotificationChannelsConfig;
  commerceOrders?: Array<Record<string, unknown>>;
  persistenceHealth?: {
    healthy: boolean;
    writeProtected: boolean;
    lastError: string | null;
    lastErrorAt: string | null;
    lastSavedAt: string | null;
  };
  registrationDrafts?: RegistrationDraft[];
  blockedPhones?: string[];
  adminPhone?: string;
  conversations: ConversationThread[];
  invoices: InvoiceRecord[];
  espacePosts: EspacePost[];
  waitingDemands: WaitingDemand[];
  urgentBroadcasts: UrgentBroadcast[];
  traceabilityJournal: TraceabilityEntry[];
  sosAlerts: SosAlert[];
  cvLogs: CvActivityLog[];
  callLogs?: CallTraceEntry[];
  assistantMetrics: AssistantMetrics;
  subscriptionConfig: SubscriptionConfig;
  siteSettings?: SiteSettings;
  exchangeRates: ExchangeRates;
  reclamations?: ReclamationRecord[];
  paiementsRecus?: PaiementRecu[];
  adZonePricing?: BillboardZonePricing;
}

export interface AdminMemberDossierResponse {
  user: UserAccount;
  provider: ExpertProfile | null;
  quotes: QuoteRequest[];
  invoices: InvoiceRecord[];
  conversations: ConversationThread[];
  ads: BillboardAd[];
  reviews: Review[];
  traceability: TraceabilityEntry[];
}

export interface AdImpactItem {
  adId: string;
  title: string;
  imageUrl?: string;
  photoUrl?: string;
  publieurNom?: string;
  dateDebut?: string;
  dateFin?: string;
  zone_secrete?: string;
  continent_secret?: string;
  allProvinces?: boolean;
  province_secrete?: string;
  pays_secret?: string;
  ville_secrete?: string;
  parProvince?: Record<string, number>;
  parPays?: Record<string, number>;
  vues_totales: number;
  vues_aujourdhui: number;
  vues_hier: number;
  vues_semaine: number;
  clics_totaux: number;
  contacts_whatsapp: number;
  contacts_appel: number;
  contacts_message: number;
  verdict?: 'BON' | 'MOYEN' | 'FAIBLE';
  viewsByProvince?: Record<string, number>;
  viewsByCity?: Record<string, number>;
  viewsByCountry?: Record<string, number>;
  archived?: boolean;
  purgeAt?: string;
  history?: Array<{ date: string; views: number; clicks: number }>;
}

export interface BillboardImpactResponse {
  adsImpact: AdImpactItem[];
  viewsByProvince?: Record<string, number>;
  viewsByCity?: Record<string, number>;
  viewsByCountry?: Record<string, number>;
  viewsByZone?: Record<string, number>;
  dailyCurve?: Array<{ date: string; label?: string; vues: number; count?: number }>;
  archives?: Array<{ id?: string; adId: string; title: string; vues_totales?: number; purgeAt: string; [k: string]: any }>;
  hourlyDistribution?: Record<string, number>;
  insights?: Array<{ id?: string; title?: string; message?: string } | string>;
  topCities?: Array<{ ville?: string; city?: string; vues?: number; count?: number }>;
  topCityAlert?: string;
  totalViews?: number;
}

export const api = {
  getBootstrap: () => request<PublicBootstrapResponse>('/api/public/bootstrap'),
  trackProviderView: (id: string) => request<{ viewsCount: number }>(`/api/providers/${id}/view`, { method: 'POST' }),
  logCall: (payload: {
    providerId?: string;
    targetName?: string;
    targetMatricule?: string;
    service?: string;
    sourceBlock?: string;
    callerName?: string;
  }) => request<{ ok: boolean; call: CallTraceEntry }>('/api/calls/log', { method: 'POST', body: JSON.stringify(payload) }),
  trackAssistMode: (payload: { event: 'voice_search' | 'photo_search' | 'voice_register' | 'ux_feedback'; note?: string }) =>
    request<{ ok: boolean; assistantMetrics: AssistantMetrics }>('/api/analytics/assist-mode', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAdminStatus: () =>
    request<{
      configured: boolean;
      envOverride: boolean;
      blockedTier?: '30m' | '24h';
      retryUntil?: number;
    }>('/api/auth/admin-status'),
  logout: (tokenOverride?: string) =>
    request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
      headers: tokenOverride ? { Authorization: `Bearer ${tokenOverride}` } : undefined,
    }),
  getMe: () => request<{ user: UserAccount; provider: ExpertProfile | null }>('/api/auth/me'),

  sendWhatsappOtp: (phone: string, mode: 'register' | 'forgot' = 'register') =>
    request<{ ok: boolean; normalizedPhone: string; expiresInSec: number; sandboxCode?: string; message: string }>(
      '/api/auth/whatsapp-send-code',
      { method: 'POST', body: JSON.stringify({ phone, mode }) }
    ),
  verifyWhatsappOtp: (phone: string, code: string, _mode?: 'register' | 'forgot') =>
    request<{ ok: boolean; verificationToken: string; normalizedPhone: string }>('/api/auth/whatsapp-verify-code', {
      method: 'POST',
      body: JSON.stringify({ phone, code }),
    }),
  saveRegistrationDraft: (payload: {
    name?: string;
    phone?: string;
    province?: string;
    commune?: string;
    accountChoice?: string;
    profession?: string;
    stepLabel?: string;
  }) => request<{ ok: boolean }>('/api/auth/registration-draft', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload: Record<string, unknown>) =>
    request<AuthResponse>('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  codeLogin: (identifier: string, secretCode: string, channel: 'email' = 'email') =>
    request<
      Partial<AuthResponse> & {
        requires2FA?: boolean;
        challengeId?: string;
        channel?: 'email';
        expiresInSec?: number;
        deliveryStatus?: string;
        emailMasked?: string;
        requesterLocation?: {
          ip: string;
          isTest: boolean;
          countryCode: string;
          countryName: string;
          city: string;
          displayLabel: string;
        };
        notice?: string;
      }
    >('/api/auth/code-login', {
      method: 'POST',
      body: JSON.stringify({ identifier, matricule: identifier, secretCode, channel }),
    }),
  forgotSecretCode: (phone: string, verificationToken?: string, newSecretCode?: string) =>
    request<{ ok: boolean; matricule: string; newSecretCode?: string; message: string }>(
      '/api/auth/forgot-secret-code',
      { method: 'POST', body: JSON.stringify({ phone, verificationToken, newSecretCode }) }
    ),

  locationPing: (payload: { currentProvince?: string; currentCommune?: string; gpsLat?: number; gpsLng?: number }) =>
    request<{ user: UserAccount; provider: ExpertProfile | null }>('/api/location/ping', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  setDispo: (payload: {
    dispoNow: boolean;
    currentProvince?: string;
    currentCommune?: string;
    dispoMetier?: string;
    duration?: '1h' | '3h' | 'today';
    canTravel?: boolean;
    deliveryToday?: boolean;
    stockCommune?: string;
    stockQuantityLabel?: string;
  }) =>
    request<{ provider: ExpertProfile }>('/api/provider/dispo', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  smartSearch: (params: {
    q?: string;
    province?: string;
    commune?: string;
    category?: string;
    type?: string;
    userLat?: number;
    userLng?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.province) qs.set('province', params.province);
    if (params.commune) qs.set('commune', params.commune);
    if (params.category) qs.set('category', params.category);
    if (params.type) qs.set('type', params.type);
    if (params.userLat != null) qs.set('userLat', String(params.userLat));
    if (params.userLng != null) qs.set('userLng', String(params.userLng));
    return request<SmartSearchResponse>(`/api/search/smart?${qs.toString()}`);
  },

  clientUpgrade: (payload: Record<string, unknown>) =>
    request<AuthResponse>('/api/client/upgrade', { method: 'POST', body: JSON.stringify(payload) }),
  registerJobApplicant: () =>
    request<{ user: UserAccount; jobMatricule: string; jobStatus: 'EN ATTENTE' | 'ACTIF' }>(
      '/api/client/job-applicant',
      { method: 'POST' }
    ),
  updateClientProfile: (payload: Record<string, unknown>) =>
    request<{ user: UserAccount; provider?: ExpertProfile }>('/api/client/profile', { method: 'PATCH', body: JSON.stringify(payload) }),
  fixIncompletePhone: (phone: string) =>
    request<{
      ok: boolean;
      user: UserAccount;
      provider: ExpertProfile | null;
      firestoreLookupSync: {
        ok: boolean;
        status: string;
        oldPhLookupId: string | null;
        newPhLookupId: string | null;
        deletedOld: boolean;
        createdNew: boolean;
      };
      pendingAdminSync: boolean;
    }>('/api/auth/fix-incomplete-phone', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }),
  adminGetPendingPhoneFixes: () =>
    request<{
      ok: boolean;
      items: Array<{
        id: string;
        userId: string;
        matricule: string;
        oldPhLookupId: string | null;
        newPhLookupId: string;
        oldDigitsLength: number;
        newDigitsLength: number;
        newPhoneCanonical: string;
        providerId?: string;
        accountCategory?: string;
        requestedAt: string;
        firestoreSynced: boolean;
        firestoreStatus?: string;
        resolvedAt?: string;
      }>;
    }>('/api/admin/pending-phone-fixes'),
  adminMarkPendingPhoneFixResolved: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/pending-phone-fixes/${encodeURIComponent(id)}/mark-resolved`, {
      method: 'POST',
    }),
  login: (identifier: string, password: string) =>
    request<AuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify({ identifier, password }) }),
  demoSession: (
    persona: 'CLIENT' | 'EXPERT_PENDING' | 'ENTREPRISE_PENDING' | 'PRESTATAIRE' | 'VENDEUR' | 'ENTREPRISE'
  ) => request<AuthResponse>('/api/auth/demo-session', { method: 'POST', body: JSON.stringify({ persona }) }),
  adminClaim: (whatsapp: string, password: string) =>
    request<AuthResponse>('/api/auth/admin-claim', { method: 'POST', body: JSON.stringify({ whatsapp, password }) }),
  adminLogin: (
    identifierOrPayload:
      | string
      | {
          mode?: 'email';
          identifier: string;
          password: string;
          channel?: 'email';
        },
    passwordArg?: string,
    channelArg: 'email' = 'email'
  ) => {
    const payload =
      typeof identifierOrPayload === 'string'
        ? {
            mode: 'email',
            identifier: identifierOrPayload,
            email: identifierOrPayload,
            password: passwordArg || '',
            channel: channelArg,
          }
        : {
            mode: 'email',
            identifier: identifierOrPayload.identifier,
            email: identifierOrPayload.identifier,
            password: identifierOrPayload.password,
            channel: 'email' as const,
          };
    return request<
      Partial<AuthResponse> & {
        requires2FA?: boolean;
        challengeId?: string;
        channel?: 'email';
        expiresInSec?: number;
        deliveryStatus?: string;
        emailMasked?: string;
        requesterLocation?: {
          ip: string;
          isTest: boolean;
          countryCode: string;
          countryName: string;
          city: string;
          displayLabel: string;
        };
        notice?: string;
        reason?: string;
      }
    >('/api/auth/admin-login', { method: 'POST', body: JSON.stringify(payload) });
  },
  adminVerify2FA: (challengeId: string, code: string) =>
    request<AuthResponse>('/api/auth/admin-2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ challengeId, code }),
    }),
  adminResend2FA: (challengeId: string, channel: 'email' = 'email') =>
    request<{
      ok: boolean;
      channel: 'email';
      expiresInSec: number;
      deliveryStatus: string;
      requesterLocation?: {
        ip: string;
        isTest: boolean;
        countryCode: string;
        countryName: string;
        city: string;
        displayLabel: string;
      };
      notice?: string;
    }>('/api/auth/admin-2fa/resend', {
      method: 'POST',
      body: JSON.stringify({ challengeId, channel }),
    }),
  adminRecover2FA: (email: string, answer: string) =>
    request<AuthResponse>('/api/auth/admin-2fa/recover', {
      method: 'POST',
      body: JSON.stringify({ email, answer }),
    }),
  adminGetRecoveryInfo: () =>
    request<{ question: string; answerConfigured: boolean; emailMasked: string }>(
      '/api/auth/admin-recovery-info'
    ),
  adminSetupRecoveryQuestion: (data: {
    email: string;
    password: string;
    question: string;
    answer: string;
  }) =>
    request<{
      ok: boolean;
      question: string;
      answerConfigured: boolean;
      emailMasked: string;
      message: string;
    }>('/api/auth/admin-recovery-setup', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  adminForgotCodeStart: (email: string, answer?: string) =>
    request<{
      ok: boolean;
      challengeId: string;
      channel?: 'email';
      emailMasked: string;
      expiresInSec: number;
      deliveryStatus: string;
      answerConfigured: boolean;
      requesterLocation?: {
        ip: string;
        isTest: boolean;
        countryCode: string;
        countryName: string;
        city: string;
        displayLabel: string;
      };
      notice?: string;
    }>('/api/auth/admin-forgot-code/start', {
      method: 'POST',
      body: JSON.stringify({ email, answer }),
    }),
  adminForgotCodeComplete: (payload: {
    challengeId: string;
    code: string;
    newCode: string;
    newSecretAnswer?: string;
  }) =>
    request<AuthResponse>('/api/auth/admin-forgot-code/complete', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdate2faRecovery: (question: string, answer: string) =>
    request<{ ok: boolean; question: string }>('/api/admin/2fa-recovery', {
      method: 'PUT',
      body: JSON.stringify({ question, answer }),
    }),
  adminChangePassword: async (currentPassword: string, newPassword: string) => {
    const res = await request<{ ok: boolean; token?: string; message: string }>('/api/admin/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (res.token) {
      setAuthToken(res.token);
      refreshSavedAdminSessionToken(res.token);
    }
    return res;
  },
  adminUpdateCredentials: async (payload: {
    currentPassword: string;
    newWhatsapp?: string;
    newPassword?: string;
  }) => {
    const res = await request<{
      ok: boolean;
      token?: string;
      adminPhone: string;
      logs: AdminLogEntry[];
      message: string;
    }>('/api/admin/credentials', { method: 'PATCH', body: JSON.stringify(payload) });
    if (res.token) {
      setAuthToken(res.token);
      refreshSavedAdminSessionToken(res.token);
    }
    return res;
  },

  getMyOrders: () =>
    request<{
      quotes: QuoteRequest[];
      materialOrders: MaterialOrder[];
      applications: JobApplication[];
      invoices: InvoiceRecord[];
      demands: WaitingDemand[];
    }>('/api/my/orders'),
  createQuote: (payload: Record<string, unknown>) =>
    request<{ quote: QuoteRequest; dispatchedQuotes?: QuoteRequest[]; quoteGroupId?: string }>('/api/quotes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  respondToQuote: (
    quoteId: string,
    payload: { description: string; quantity?: number; unitPriceCdf?: number; totalCdf?: number; estimatedDate?: string }
  ) =>
    request<{ quote: QuoteRequest }>(`/api/quotes/${encodeURIComponent(quoteId)}/respond`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  clientQuoteDecision: (
    quoteId: string,
    payload: { decision: 'ACCEPTER' | 'REFUSER' | 'NEGOCIER'; negotiationNote?: string; paymentMethod?: string }
  ) =>
    request<{ quote: QuoteRequest; invoice: InvoiceRecord | null }>(
      `/api/quotes/${encodeURIComponent(quoteId)}/client-decision`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),

  getMyInvoices: () => request<{ invoices: InvoiceRecord[] }>('/api/my/invoices'),
  createInvoice: (payload: Record<string, unknown>) =>
    request<{ invoice: InvoiceRecord }>('/api/invoices', { method: 'POST', body: JSON.stringify(payload) }),
  disputeInvoice: (invoiceId: string, reason: string) =>
    request<{ invoice: InvoiceRecord; report: ReportItem }>(`/api/invoices/${encodeURIComponent(invoiceId)}/dispute`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  createDemand: (payload: {
    query: string;
    service?: string;
    province?: string;
    commune?: string;
    userName?: string;
    userPhone?: string;
    urgent?: boolean;
  }) =>
    request<{ demand: WaitingDemand; broadcast: UrgentBroadcast; pingedCount: number }>('/api/demands', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  respondToDemand: (demandId: string, answer: 'OUI' | 'NON') =>
    request<{ demand: WaitingDemand; broadcast: UrgentBroadcast }>(`/api/demands/${encodeURIComponent(demandId)}/respond`, {
      method: 'POST',
      body: JSON.stringify({ answer }),
    }),

  createMaterialOrder: (payload: Record<string, unknown>) =>
    request<{ order: MaterialOrder }>('/api/material-orders', { method: 'POST', body: JSON.stringify(payload) }),
  requestMachineryRent: (
    machineryId: string,
    payload: { startDate: string; endDate: string; clientName?: string; clientPhone: string; province?: string; commune?: string; notes?: string }
  ) =>
    request<{ rental: MachineryRental; machinery: MachineryItem }>(`/api/machinery/${encodeURIComponent(machineryId)}/request-rent`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createReview: (payload: { providerId: string; rating: number; comment: string }) =>
    request<{ review: Review; provider: ExpertProfile }>('/api/reviews', { method: 'POST', body: JSON.stringify(payload) }),
  createReport: (payload: {
    targetType: 'review' | 'provider' | 'conversation' | 'user' | 'espace' | 'invoice' | 'ad';
    targetId: string;
    providerId?: string;
    conversationId?: string;
    reportedUserId?: string;
    reason: string;
  }) => request<{ report: ReportItem; autoPaused?: boolean }>('/api/reports', { method: 'POST', body: JSON.stringify(payload) }),
  createProblemRequest: (payload: {
    photosDataUrls: string[];
    description: string;
    departmentId: string;
    province?: string;
    commune: string;
    whatsapp: string;
    clientName?: string;
    conditionsAccepted: boolean;
  }) => request<{ problemRequest: ProblemRequest; message: string }>('/api/problem-requests', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),
  createContactMessage: (payload: {
    name: string;
    phone?: string;
    email?: string;
    commune: string;
    subject: string;
    message: string;
  }) => request<{ contactMessage: ContactMessageRecord }>('/api/contact-messages', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),

  getConversations: () => request<{ conversations: ConversationThread[] }>('/api/conversations'),
  startConversation: (payload: {
    partnerProviderId?: string;
    partnerUserId?: string;
    subject?: string;
    contextType?: 'EXPERT' | 'VENDEUR' | 'ENTREPRISE' | 'MARCHE' | 'EMPLOI';
    initialMessage?: string;
  }) => request<{ conversation: ConversationThread }>('/api/conversations', { method: 'POST', body: JSON.stringify(payload) }),
  sendConversationMessage: (conversationId: string, text: string) =>
    request<{ conversation: ConversationThread; message: ConversationMessage }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/messages`,
      { method: 'POST', body: JSON.stringify({ text }) }
    ),

  getProviderDashboard: () =>
    request<{
      provider: ExpertProfile;
      quotes: QuoteRequest[];
      reviews: Review[];
      payments: SubscriptionPayment[];
      jobs: JobOffer[];
      applications: JobApplication[];
      products: MaterialItem[];
      ads: BillboardAd[];
      invoices?: InvoiceRecord[];
      urgentDemands?: WaitingDemand[];
      subscriptionConfig: SubscriptionConfig;
      exchangeRates: ExchangeRates;
    }>('/api/provider/dashboard', { timeoutMs: 6000 }),
  getStripeConfig: () =>
    request<{
      configured: boolean;
      webhookConfigured: boolean;
      currencies: Array<'USD' | 'EUR'>;
      minUnitAmountCents: number;
    }>('/api/stripe/config'),
  createStripeCheckoutSession: (payload: {
    planId: '1J' | '4J' | '1S' | '1M';
    currency: 'USD' | 'EUR';
    accountCategory?: string;
  }) =>
    request<{
      ok: boolean;
      url: string;
      sessionId: string;
      currency: 'USD' | 'EUR';
      unitAmountCents: number;
      formattedAmount: string;
      amountCdf: number;
    }>('/api/stripe/create-checkout-session', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getStripeSessionStatus: (sessionId: string) =>
    request<{
      ok: boolean;
      status: 'paid' | 'unpaid' | 'expired';
      activated: boolean;
      alreadyProcessed?: boolean;
      sessionId: string;
      planId: '1J' | '4J' | '1S' | '1M';
      planLabel?: string;
      currency: 'USD' | 'EUR';
      formattedAmount?: string;
      amountCdf?: number;
      activatedAt?: string;
      expiresAt?: string;
      receiptCode?: string;
      user?: UserAccount | null;
      provider?: ExpertProfile | null;
    }>(`/api/stripe/session-status?session_id=${encodeURIComponent(sessionId)}`),
  createSellerProduct: (payload: Record<string, unknown>) =>
    request<{ material: MaterialItem }>('/api/seller/products', { method: 'POST', body: JSON.stringify(payload) }),
  updateSellerProduct: (id: string, payload: Record<string, unknown>) =>
    request<{ material: MaterialItem }>(`/api/seller/products/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteSellerProduct: (id: string) =>
    request<{ ok: boolean }>(`/api/seller/products/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  submitLevel2Verification: (payload: {
    workPhotos?: string[];
    idDocumentDataUrl?: string;
    verificationVideoDataUrl?: string;
    regulatedCertDataUrl?: string;
    vehicleDocsDataUrl?: string;
  }) =>
    request<{ provider: ExpertProfile; message: string }>('/api/provider/level2-verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  confirmQuotePayment: (quoteId: string, payload: { paymentMethod?: string; afterPhotos?: string[] }) =>
    request<{ quote: QuoteRequest; invoice: InvoiceRecord }>(`/api/provider/quotes/${encodeURIComponent(quoteId)}/confirm-payment`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitAdRequest: (payload: Record<string, unknown>) =>
    request<{ ad: BillboardAd; message: string }>('/api/provider/ads', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAvailability: (availability: 'Disponible' | 'Occupé') =>
    request<{ provider: ExpertProfile }>('/api/provider/availability', {
      method: 'PATCH',
      body: JSON.stringify({ availability }),
    }),
  updateProviderProfile: (payload: Record<string, unknown>) =>
    request<{ provider: ExpertProfile; user?: UserAccount }>('/api/provider/profile', { method: 'PATCH', body: JSON.stringify(payload) }),
  updateQuoteStatus: (id: string, status: 'Acceptée' | 'Terminée' | 'Refusée', revenueCdf?: number) =>
    request<{ quote: QuoteRequest; provider: ExpertProfile }>(`/api/provider/quotes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, revenueCdf }),
    }),
  submitSubscriptionProof: (payload: Record<string, unknown>) =>
    request<{ payment: SubscriptionPayment; provider: ExpertProfile; message: string; checkSummary?: unknown }>('/api/provider/subscription-proof', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  analyzeSubscriptionCapture: (payload: Record<string, any>) =>
    request<any>('/api/subscriptions/analyze-capture', { method: 'POST', body: JSON.stringify(payload) }),
  adminSaveReclamation: (payload: any) =>
    request<any>('/api/admin/reclamations', { method: 'POST', body: JSON.stringify(payload) }),
  adminAddPaiementRecu: (payload: any) =>
    request<any>('/api/admin/paiements-recus', { method: 'POST', body: JSON.stringify(payload) }),
  adminSearchReclamation: (q: string) =>
    request<any>(`/api/admin/reclamations/search?q=${encodeURIComponent(q)}`),
  reportFraudAttempt: (payload: {
    transactionRef?: string;
    fraudReason: string;
    reasonMessage: string;
    operator?: string;
    amountCdf?: number;
    rawProofDataUrl?: string;
  }) =>
    request<{ ok: boolean; blocked: boolean; message: string }>('/api/provider/report-fraud', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createJob: (payload: Record<string, unknown>) =>
    request<{ job: JobOffer; message: string }>('/api/jobs', { method: 'POST', body: JSON.stringify(payload) }),
  applyToJob: (jobId: string, payload: Record<string, unknown>) =>
    request<{ application: JobApplication; user: UserAccount; jobMatricule: string; message: string }>(
      `/api/jobs/${jobId}/apply`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  logCvActivity: (applicationId: string, action: 'CONSULTÉ' | 'CONTACTÉ') =>
    request<{ ok: boolean; log: CvActivityLog }>(`/api/applications/${encodeURIComponent(applicationId)}/cv-log`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),
  updateApplicationStatus: (id: string, status: 'Acceptée' | 'Refusée') =>
    request<{ application: JobApplication }>(`/api/company/applications/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  reportJobOffer: (jobId: string, reason: string) =>
    request<{ ok: boolean; reportCount: number; autoPaused: boolean; message: string }>(
      `/api/jobs/${encodeURIComponent(jobId)}/report`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),
  createManagedCv: (payload: Record<string, unknown>) =>
    request<{ cv: CvItem; message: string }>('/api/cvs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMyCvs: () => request<{ cvs: CvItem[] }>('/api/cvs/my'),
  getCvDirectory: (metier?: string) =>
    request<{ total: number; cvs: CvItem[]; byMetier: Record<string, CvItem[]> }>(
      `/api/cvs/directory${metier ? `?metier=${encodeURIComponent(metier)}` : ''}`
    ),
  getJobRecommendations: (params?: { metier?: string; city?: string }) => {
    const qs = new URLSearchParams();
    if (params?.metier) qs.set('metier', params.metier);
    if (params?.city) qs.set('city', params.city);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{
      recommendedCompanies: ExpertProfile[];
      recommendedJobs: JobOffer[];
      recommendedCandidates: CvItem[];
    }>(`/api/jobs/recommendations${suffix}`);
  },
  getVerifiedCompanies: () =>
    request<{ total: number; companies: ExpertProfile[] }>('/api/jobs/verified-companies'),
  getInvoiceQr: (invoiceId: string) =>
    request<{
      invoiceId: string;
      invoiceNumber: string;
      verificationCode: string | null;
      signatureHmac: string;
      verifyUrl: string;
      qrDataUrl: string;
      theme: { category: string; title: string; badge: string; primaryColor: string; accentColor: string; providerLabel: string };
      warning: string;
    }>(`/api/invoices/${encodeURIComponent(invoiceId)}/qr`),
  verifyPublicInvoice: (params: { ref?: string; code?: string; sig?: string }) => {
    const qs = new URLSearchParams();
    if (params.ref) qs.set('ref', params.ref);
    if (params.code) qs.set('code', params.code);
    if (params.sig) qs.set('sig', params.sig);
    return request<{
      verificationStatus: 'VALIDE' | 'ANNULEE' | 'INTROUVABLE';
      found: boolean;
      signatureVerified: boolean;
      tamperDetected: boolean;
      invoiceNumber?: string;
      invoiceCategory?: string;
      badge?: string;
      title?: string;
      issuedAt?: string;
      amountCdf?: number;
      originalAmount?: number;
      originalCurrency?: string;
      paymentStatus?: string;
      issuerName?: string;
      issuerMatricule?: string;
      clientMatriculeMasked?: string;
      cancelledAt?: string;
      correctionsCount?: number;
      message: string;
      notice: string;
    }>(`/api/public/invoices/verify?${qs.toString()}`);
  },
  confirmAdminInvoicePayment: (invoiceId: string, paymentRef: string) =>
    request<{ invoice: InvoiceRecord; message: string }>(
      `/api/admin/invoices/${encodeURIComponent(invoiceId)}/confirm-payment`,
      { method: 'POST', body: JSON.stringify({ paymentRef }) }
    ),
  cancelAdminInvoice: (invoiceId: string, reason: string) =>
    request<{ invoice: InvoiceRecord; message: string }>(
      `/api/admin/invoices/${encodeURIComponent(invoiceId)}/cancel`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),
  correctAdminInvoice: (invoiceId: string, amountCdf: number, reason: string) =>
    request<{ invoice: InvoiceRecord; message: string }>(
      `/api/admin/invoices/${encodeURIComponent(invoiceId)}/correct`,
      { method: 'POST', body: JSON.stringify({ amountCdf, reason }) }
    ),
  getLocalePreferences: () =>
    request<{
      detectedCountry: string;
      confirmedCountry: string | null;
      confirmedCurrency: string | null;
      proposedCountry: string;
      proposedCurrency: string;
      supportsLocalCurrency: boolean;
      referenceCurrencies: string[];
      cdfForced: boolean;
      exchangeRates: {
        usdToCdf: number;
        eurToCdf: number;
        rateSource: 'admin' | 'indicatif';
        officialConfirmed: boolean;
        updatedAt: string | null;
        disclaimer: string;
      };
    }>('/api/preferences/locale'),
  updateLocalePreferences: (country: string, currency: string) =>
    request<{
      user: UserAccount;
      preferredCountry: string;
      preferredCurrency: string;
      confirmedAt: string;
      message: string;
    }>('/api/preferences/locale', { method: 'PATCH', body: JSON.stringify({ country, currency }) }),
  updatePreferredLanguage: (language: AppLanguage) =>
    request<{
      user: UserAccount;
      preferredLanguage: AppLanguage;
      message: string;
    }>('/api/preferences/language', { method: 'PATCH', body: JSON.stringify({ language }) }),
  getMyNotifications: () =>
    request<{
      notifications: Array<{
        id: string;
        dedupeKey: string;
        category: string;
        title: string;
        summary: string;
        createdAt: string;
        verified: true;
      }>;
    }>('/api/notifications/my'),

  getEspacePosts: () => request<{ posts: EspacePost[] }>('/api/espace'),
  createEspacePost: (payload: {
    type: EspacePostType;
    title: string;
    description: string;
    province?: string;
    commune?: string;
    quartier?: string;
    priceCdf?: number | null;
    quantityLabel?: string;
    deliveryToday?: boolean;
    photoDataUrl?: string;
    videoUrl?: string;
    lang?: AppLanguage;
  }) => request<{ post: EspacePost }>('/api/espace', { method: 'POST', body: JSON.stringify(payload) }),
  likeEspacePost: (id: string) =>
    request<{ post: EspacePost }>(`/api/espace/${encodeURIComponent(id)}/like`, { method: 'POST' }),
  commentEspacePost: (id: string, text: string) =>
    request<{ post: EspacePost }>(`/api/espace/${encodeURIComponent(id)}/comment`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  reportEspacePost: (id: string, reason: string) =>
    request<{ post: EspacePost; report: ReportItem }>(`/api/espace/${encodeURIComponent(id)}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  queryAssistant: (payload: {
    message: string;
    lang?: AppLanguage;
    province?: string;
    commune?: string;
    savePendingDemand?: boolean;
    userName?: string;
    userPhone?: string;
  }) =>
    request<{
      reply: string;
      detectedKeyword: string;
      detectedCommune: string;
      detectedProvince: string;
      providers: Array<{ provider: ExpertProfile; distanceKm: number; etaMinutes: number }>;
      materials?: MaterialItem[];
      machinery?: MachineryItem[];
      jobs: JobOffer[];
      createdDemand: WaitingDemand | null;
      founderWhatsapp?: string;
      canContactFounder?: boolean;
      unknownFallback?: boolean;
    }>('/api/assistant/query', { method: 'POST', body: JSON.stringify(payload) }),

  triggerSos: (payload: {
    reason: string;
    gpsLat?: number | null;
    gpsLng?: number | null;
    avenue?: string;
    parcelNumber?: string;
    counterpartName?: string;
    counterpartMatricule?: string;
    counterpartPhone?: string;
    service?: string;
    quoteOrInvoiceRef?: string;
    conversationId?: string;
  }) =>
    request<{ alert: SosAlert; whatsappShareText: string }>('/api/sos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getPortfolio: () => request<{ entries: PortfolioEntry[] }>('/api/portfolio'),
  addPortfolioEntry: (payload: { kind: PortfolioEntry['kind']; title: string; detail: string; yearOrDuration: string }) =>
    request<{ entry: PortfolioEntry }>('/api/portfolio', { method: 'POST', body: JSON.stringify(payload) }),
  deletePortfolioEntry: (id: string) => request<{ ok: boolean }>(`/api/portfolio/${id}`, { method: 'DELETE' }),

  getAdminOverview: () => request<AdminOverviewResponse>('/api/admin/overview'),
  adminProviderAction: (id: string, action: 'ACTIVER' | 'PROLONGER' | 'SUSPENDRE' | 'DESACTIVER') =>
    request<{ provider: ExpertProfile; stats: PlatformStats; logs: AdminLogEntry[]; payments: SubscriptionPayment[] }>(
      `/api/admin/providers/${id}/action`,
      { method: 'POST', body: JSON.stringify({ action }) }
    ),
  adminJobAction: (id: string, action: 'VALIDER' | 'REFUSER' | 'SUSPENDRE') =>
    request<{ job: JobOffer; stats: PlatformStats; logs: AdminLogEntry[] }>(`/api/admin/jobs/${id}/action`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),
  adminApplicantAction: (id: string, action: 'ACTIVER' | 'SUSPENDRE') =>
    request<{
      ok: boolean;
      users: UserAccount[];
      applications: JobApplication[];
      stats: PlatformStats;
      logs: AdminLogEntry[];
    }>(`/api/admin/applicants/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),
  likeAd: (id: string) =>
    request<{ ad: BillboardAd; liked: boolean }>(`/api/ads/${encodeURIComponent(id)}/like`, { method: 'POST' }),
  commentAd: (id: string, text: string) =>
    request<{ ad: BillboardAd; comment: AdComment }>(`/api/ads/${encodeURIComponent(id)}/comment`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  replyAdComment: (adId: string, commentId: string, text: string) =>
    request<{ ad: BillboardAd; reply: AdCommentReply }>(
      `/api/ads/${encodeURIComponent(adId)}/comments/${encodeURIComponent(commentId)}/reply`,
      { method: 'POST', body: JSON.stringify({ text }) }
    ),
  trackAd: (
    id: string,
    action: 'VIEW' | 'VIEW_PROFILE' | 'WHATSAPP' | 'CALL' | 'CLICK' | 'MESSAGE' | string,
    adSnapshot?: Partial<BillboardAd>
  ) =>
    request<{ ok: boolean; vues?: number; vues_totales?: number }>(`/api/ads/${encodeURIComponent(id)}/track`, {
      method: 'POST',
      body: JSON.stringify({
        action,
        visitorId: getOrCreateVisitorClientId(),
        ...(adSnapshot ? { adSnapshot } : {}),
      }),
    }),
  trackContactIntent: (kind: string, id: string, channel: string, sourceBlock?: string) =>
    request<{ ok: boolean }>('/api/contact/intent', {
      method: 'POST',
      body: JSON.stringify({ kind, id, channel, sourceBlock }),
    }).catch(() => ({ ok: true })),
  adminAdAction: (
    id: string,
    action: 'ACTIVER' | 'PAUSER' | 'TERMINER' | 'REFUSER' | 'SUSPENDRE' | 'PROLONGER' | 'TOGGLE_PIN',
    adSnapshot?: BillboardAd
  ) =>
    bossCielOuvertMutation<{
      ad: BillboardAd;
      billboardAds?: BillboardAd[];
      stats: PlatformStats;
      logs: AdminLogEntry[];
      firestoreConfirmed?: boolean;
      confirmedAtIso?: string;
      kinshasaTime?: string;
      auditEntry?: R32AuditJournalEntry;
    }>(
      `/api/admin/ads/${id}/action`,
      {
        method: 'POST',
        body: JSON.stringify({ action, ...(adSnapshot ? { adSnapshot } : {}) }),
      }
    ),
  adminCreateAd: (payload: {
    adType?: 'externe' | 'compte';
    nomSociete?: string;
    numeroWhatsapp?: string;
    isFounderAd?: boolean;
    targetUserId?: string;
    title: string;
    description?: string;
    lien?: string;
    imageUrl?: string;
    imageUrls?: string[];
    videoUrl?: string;
    audioUrl?: string;
    sonType?: BillboardAd['sonType'];
    sonPretLabel?: BillboardAd['sonPretLabel'];
    aExpiration?: boolean;
    dureeNombre?: number;
    dureeUnite?: BillboardAd['dureeUnite'];
    datePublication?: string;
    dateExpiration?: string;
    mediaUrl?: string;
    photoDataUrl?: string;
    videoDataUrl?: string;
    mediaItems?: AdMediaItem[];
    mediaType?: AdMediaType;
    videoDurationSec?: number;
    position?: AdPosition;
    priceLabel?: string;
    startDate?: string;
    endDate?: string;
    whatsappLink?: string;
    targetScope: 'RDC' | 'PROVINCE' | 'COMMUNE';
    targetProvince?: string;
    targetCommune?: string;
    zone_secrete?: 'INTERNATIONAL' | 'CONTINENTAL' | 'NATIONAL' | 'PROVINCIAL' | 'VILLE' | 'PROVINCE' | 'PAYS';
    continent_secret?: string;
    allProvinces?: boolean;
    province_secrete?: string;
    pays_secret?: string;
    ville_secrete?: string;
    durationDays: AdPlanDays;
    pinnedTop?: boolean;
    targetBlock?: 'market' | 'experts' | 'companies' | 'jobs';
    status?: 'ACTIVE' | 'EN PAUSE';
  }) =>
    request<{ ad: BillboardAd; billboardAds: BillboardAd[]; stats: PlatformStats; logs: AdminLogEntry[] }>(
      '/api/admin/ads',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  adminModerateAdComment: (adId: string, commentId: string, action: 'pin' | 'unpin' | 'delete', blockAuthor = false) =>
    request<{ ad: BillboardAd; billboardAds: BillboardAd[]; logs: AdminLogEntry[] }>(
      `/api/admin/ads/${encodeURIComponent(adId)}/comments/${encodeURIComponent(commentId)}`,
      { method: 'PATCH', body: JSON.stringify({ action, blockAuthor }) }
    ),
  adminUpdateAd: (id: string, payload: Record<string, unknown>) =>
    request<{ ad: BillboardAd; billboardAds: BillboardAd[]; stats: PlatformStats; logs: AdminLogEntry[] }>(
      `/api/admin/ads/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),
  adminDeleteAd: (id: string) =>
    request<{ ok: boolean; billboardAds: BillboardAd[]; stats: PlatformStats; logs: AdminLogEntry[] }>(
      `/api/admin/ads/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
  adminUpdateSubConfig: (monthlyPriceCdf: number, durationDays: number) =>
    bossCielOuvertMutation<{
      subscriptionConfig: SubscriptionConfig;
      exchangeRates?: ExchangeRates;
      logs: AdminLogEntry[];
      firestoreConfirmed?: boolean;
      confirmedAtIso?: string;
      kinshasaTime?: string;
    }>(
      '/api/admin/subscription-config',
      {
        method: 'PATCH',
        body: JSON.stringify({ monthlyPriceCdf, durationDays }),
      }
    ),
  adminUpdatePricingAndRates: (payload: {
    priceExpertCdf?: number;
    priceVendeurCdf?: number;
    priceFournisseurCdf?: number;
    priceEntrepriseCdf?: number;
    categoryPricing?: CategoryPriceMatrix;
    mpesaNumber?: string;
    mpesaName?: string;
    freeUntilJanuary?: boolean;
    durationDays?: number;
    usdToCdf?: number;
    eurToCdf?: number;
    globalMessage?: { title: string; subtitle: string; enabled: boolean };
  }) =>
    bossCielOuvertMutation<{
      subscriptionConfig: SubscriptionConfig;
      exchangeRates: ExchangeRates;
      logs: AdminLogEntry[];
      firestoreConfirmed?: boolean;
      confirmedAtIso?: string;
      kinshasaTime?: string;
      auditEntry?: R32AuditJournalEntry;
    }>(
      '/api/admin/subscription-config',
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),
  adminUpdatePaymentNumbers: (paymentNumbers: PaymentNumberEntry[]) =>
    request<{ paymentNumbers: PaymentNumberEntry[]; logs: AdminLogEntry[] }>('/api/admin/payment-numbers', {
      method: 'PATCH',
      body: JSON.stringify({ paymentNumbers }),
    }),
  adminVerifyReference: (reference: string) =>
    request<{
      exists: boolean;
      blocked: boolean;
      status?: string;
      message: string;
      payment?: SubscriptionPayment;
      attempt?: BlockedAttemptRecord;
      providerName?: string;
      validatedAt?: string;
      amountCdf?: number;
      operator?: string;
      categoryLabel?: string;
    }>('/api/admin/verify-reference', {
      method: 'POST',
      body: JSON.stringify({ reference }),
    }),
  adminCreateAndActivateMember: (payload: {
    name: string;
    phone: string;
    role?: 'PRESTATAIRE' | 'ENTREPRISE' | 'CLIENT';
    accountCategory?: string;
    profession?: string;
    province?: string;
    commune?: string;
    categoryCode: 'A' | 'B' | 'C';
    operator?: string;
    amountCdf?: number;
    transactionRef?: string;
  }) =>
    request<{
      user: UserAccount;
      provider: ExpertProfile;
      payment: SubscriptionPayment;
      payments: SubscriptionPayment[];
      stats: PlatformStats;
      logs: AdminLogEntry[];
    }>('/api/admin/members/create-and-activate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminReviewBlockedAttempt: (id: string) =>
    request<{ attempt: BlockedAttemptRecord; blockedAttempts: BlockedAttemptRecord[]; logs: AdminLogEntry[] }>(
      `/api/admin/blocked-attempts/${encodeURIComponent(id)}/review`,
      { method: 'PATCH' }
    ),
  adminPaymentDecision: (paymentId: string, decision: 'VALIDER' | 'REFUSER', reason?: string) =>
    request<{
      payment: SubscriptionPayment;
      paiementRecu?: PaiementRecu | null;
      payments: SubscriptionPayment[];
      paiementsRecus?: PaiementRecu[];
      provider: ExpertProfile | null;
      stats: PlatformStats;
      logs: AdminLogEntry[];
    }>(`/api/admin/payments/${encodeURIComponent(paymentId)}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision, reason }),
    }),
  adminUpdateExchangeRates: (usdToCdf: number, eurToCdf: number) =>
    bossCielOuvertMutation<{
      exchangeRates: ExchangeRates;
      stats: PlatformStats;
      logs: AdminLogEntry[];
      firestoreConfirmed?: boolean;
      confirmedAtIso?: string;
      kinshasaTime?: string;
      auditEntry?: R32AuditJournalEntry;
    }>('/api/admin/exchange-rates', {
      method: 'PATCH',
      body: JSON.stringify({ usdToCdf, eurToCdf }),
    }),
  adminAddDepartment: (payload: {
    name: string;
    description: string;
    services: string;
    priority: boolean;
    basePriceCdf?: number;
    province?: string;
    commune?: string;
    photoDataUrl?: string;
  }) =>
    request<{ department: DepartmentItem; departments: DepartmentItem[]; logs: AdminLogEntry[] }>('/api/admin/departments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateDepartment: (
    id: string,
    payload: {
      name?: string;
      description?: string;
      services?: string;
      priority?: boolean;
      active?: boolean;
      basePriceCdf?: number;
      province?: string;
      commune?: string;
      photoDataUrl?: string;
    }
  ) =>
    request<{ department: DepartmentItem; departments: DepartmentItem[]; logs: AdminLogEntry[] }>(
      `/api/admin/departments/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),
  adminToggleDepartment: (id: string) =>
    request<{ department: DepartmentItem; departments: DepartmentItem[]; logs: AdminLogEntry[] }>(
      `/api/admin/departments/${encodeURIComponent(id)}`,
      { method: 'PATCH' }
    ),
  adminDeleteDepartment: (id: string) =>
    request<{ ok: boolean; departments: DepartmentItem[]; logs: AdminLogEntry[] }>(
      `/api/admin/departments/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
  adminResolveReport: (id: string, hideReview: boolean) =>
    request<{ report: ReportItem; reports: ReportItem[]; reviews: Review[]; logs: AdminLogEntry[] }>(
      `/api/admin/reports/${id}/resolve`,
      { method: 'POST', body: JSON.stringify({ hideReview }) }
    ),
  adminToggleReview: (id: string) =>
    request<{ review: Review; reviews: Review[]; logs: AdminLogEntry[] }>(`/api/admin/reviews/${id}/toggle`, {
      method: 'PATCH',
    }),
  adminToggleUserSuspend: (id: string) =>
    request<{ user: UserAccount; securityAlerts: AdminSecurityAlerts; stats: PlatformStats; logs: AdminLogEntry[] }>(
      `/api/admin/users/${encodeURIComponent(id)}/suspend`,
      { method: 'PATCH' }
    ),
  adminBlockUser: (id: string, action: 'BLOCK' | 'UNBLOCK', reason?: string) =>
    request<{ user: UserAccount; securityAlerts: AdminSecurityAlerts; stats: PlatformStats; logs: AdminLogEntry[] }>(
      `/api/admin/users/${encodeURIComponent(id)}/block`,
      { method: 'POST', body: JSON.stringify({ action, reason }) }
    ),
  adminActivateUser: (id: string) =>
    request<{ user: UserAccount; securityAlerts: AdminSecurityAlerts; stats: PlatformStats; logs: AdminLogEntry[] }>(
      `/api/admin/users/${encodeURIComponent(id)}/activate`,
      { method: 'POST' }
    ),
  adminUpdateUser: (
    id: string,
    payload: {
      name?: string;
      phone?: string;
      email?: string;
      province?: string;
      commune?: string;
      quartier?: string;
      avenue?: string;
      parcelNumber?: string;
      avatarDataUrl?: string;
      suspended?: boolean;
      jobStatus?: 'EN ATTENTE' | 'ACTIF';
      accountCategory?: string;
      profession?: string;
      departmentId?: string;
      priceCdf?: number | null;
      priceLabel?: string;
      description?: string;
      workPhotos?: string[];
      verificationVideoDataUrl?: string;
      verified?: boolean;
      subscriptionStatus?: string;
    }
  ) =>
    request<{
      user: UserAccount;
      provider: ExpertProfile | null;
      securityAlerts: AdminSecurityAlerts;
      stats: PlatformStats;
      logs: AdminLogEntry[];
    }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  adminDeleteUser: (
    id: string,
    hints?: { phone?: string; email?: string; providerId?: string; name?: string }
  ) => {
    const qs = new URLSearchParams();
    if (hints?.phone) qs.set('phone', hints.phone);
    if (hints?.email) qs.set('email', hints.email);
    if (hints?.providerId) qs.set('providerId', hints.providerId);
    if (hints?.name) qs.set('name', hints.name);
    const queryStr = qs.toString();
    return request<{
      ok: boolean;
      deletedId?: string;
      deletedUserIds?: string[];
      securityAlerts: AdminSecurityAlerts;
      stats: PlatformStats;
      logs: AdminLogEntry[];
    }>(
      `/api/admin/users/${encodeURIComponent(id)}${queryStr ? `?${queryStr}` : ''}`,
      { method: 'DELETE' }
    );
  },
  adminDeleteConversation: (id: string) =>
    request<{ ok: boolean; conversations: ConversationThread[]; securityAlerts: AdminSecurityAlerts; logs: AdminLogEntry[] }>(
      `/api/admin/conversations/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
  adminCreateEspacePost: (payload: {
    type?: EspacePost['type'];
    title: string;
    description: string;
    province?: string;
    commune?: string;
    priceCdf?: number | null;
    photoDataUrl?: string;
    videoUrl?: string;
    pinned?: boolean;
  }) =>
    request<{ post: EspacePost; espacePosts: EspacePost[]; logs: AdminLogEntry[] }>(
      '/api/admin/espace',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  adminModerateEspace: (
    id: string,
    action: 'pin' | 'unpin' | 'hide' | 'show' | 'delete' | 'edit',
    payload?: {
      type?: EspacePost['type'];
      title?: string;
      description?: string;
      province?: string;
      commune?: string;
      priceCdf?: number | null;
      photoDataUrl?: string;
      videoUrl?: string;
    }
  ) =>
    request<{ ok: boolean; espacePosts: EspacePost[]; logs: AdminLogEntry[] }>(
      `/api/admin/espace/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ action, ...(payload || {}) }) }
    ),
  adminUpdateSosStatus: (id: string, status: SosAlert['status']) =>
    request<{ alert: SosAlert; sosAlerts: SosAlert[]; stats: PlatformStats; logs: AdminLogEntry[] }>(
      `/api/admin/sos/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ status }) }
    ),
  adminUpdateDemandStatus: (id: string, action: 'En attente' | 'Prise en charge' | 'Résolue' | 'delete') =>
    request<{ waitingDemands: WaitingDemand[]; stats: PlatformStats; logs: AdminLogEntry[] }>(
      `/api/admin/demands/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ action }) }
    ),
  adminUpdateContactMessageStatus: (id: string, action: 'NOUVEAU' | 'LU' | 'TRAITÉ' | 'DELETE') =>
    request<{ contactMessages: ContactMessageRecord[]; stats: PlatformStats; logs: AdminLogEntry[] }>(
      `/api/admin/contact-messages/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ action }) }
    ),
  adminMarkNotificationsRead: (id?: string) =>
    request<{ adminNotifications: AdminNotificationItem[]; stats: PlatformStats }>(
      '/api/admin/notifications/mark-read',
      { method: 'POST', body: JSON.stringify(id ? { id } : {}) }
    ),
  adminRunInactivityCleanup: (confirmCleanup = false, confirmPhrase = '') =>
    request<{
      result: { warned: number; cleaned: number };
      preCleanupBackup?: PlatformBackupRecord;
      users: UserAccount[];
      traceabilityJournal: TraceabilityEntry[];
      stats: PlatformStats;
      logs: AdminLogEntry[];
    }>('/api/admin/inactivity-cleanup', {
      method: 'POST',
      body: JSON.stringify({ confirmCleanup, confirmPhrase }),
    }),
  adminDownloadTraceabilityHtml: async (): Promise<void> => {
    const headers = new Headers();
    if (memoryAuthToken) {
      headers.set('Authorization', `Bearer ${memoryAuthToken}`);
    }
    const res = await fetch('/api/admin/traceability/export?format=html', { headers });
    if (!res.ok) throw new Error('Impossible de télécharger le dossier de traçabilité.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NAYOPRO-dossier-police-justice-${new Date().toISOString().slice(0, 10)}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  getNayoDailyReport: (lang?: AppLanguage) =>
    request<{ report: DailyNayoReport }>(
      `/api/admin/nayo-report${lang ? `?lang=${encodeURIComponent(lang)}` : ''}`
    ),
  queryNayoDailyReport: (question: string, lang?: AppLanguage) =>
    request<{ report: DailyNayoReport }>('/api/admin/nayo-report/query', {
      method: 'POST',
      body: JSON.stringify({ question, lang }),
    }),
  addMissingServiceFromReport: (payload: { missingId: string; approve: boolean; departmentId?: string; lang?: AppLanguage }) =>
    request<{ report: DailyNayoReport; departments: DepartmentItem[]; logs: AdminLogEntry[] }>(
      '/api/admin/nayo-report/add-missing-service',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  adminVerifyProviderTier: (
    id: string,
    approve: boolean,
    opts?: { idVerified?: boolean; whatsappVerified?: boolean }
  ) =>
    request<{ provider: ExpertProfile; logs: AdminLogEntry[] }>(`/api/admin/providers/${encodeURIComponent(id)}/verify-tier`, {
      method: 'POST',
      body: JSON.stringify({ approve, ...(opts || {}) }),
    }),
  adminActivateMemberPlan: (
    id: string,
    duration: FounderDurationKey | '1_WEEK' = '1_MONTH',
    action: 'ACTIVER' | 'PROLONGER' | 'RACCOURCIR' | 'DESACTIVER' = 'ACTIVER',
    startDate?: string
  ) =>
    request<{ user: UserAccount; provider: ExpertProfile | null; stats: PlatformStats; logs: AdminLogEntry[] }>(
      `/api/admin/members/${encodeURIComponent(id)}/activate-plan`,
      { method: 'POST', body: JSON.stringify({ duration, action, startDate }) }
    ),
  adminValidatePayment: (
    id: string,
    payload: {
      operator: string;
      amountCdf: number;
      currency?: string;
      transactionRef?: string;
      payerPhone?: string;
      telephonePaiement?: string;
      proofDataUrl?: string;
      proofImageName?: string;
      paidAt?: string;
    }
  ) =>
    request<{
      payment: SubscriptionPayment;
      paiementRecu?: PaiementRecu;
      updatedAbonnementIds?: string[];
      payments: SubscriptionPayment[];
      paiementsRecus?: PaiementRecu[];
      stats: PlatformStats;
      logs: AdminLogEntry[];
    }>(
      `/api/admin/members/${encodeURIComponent(id)}/validate-payment`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  adminPermanentBlockUser: (id: string, reason?: string) =>
    request<{
      user: UserAccount;
      blockedPhones: string[];
      securityAlerts: AdminSecurityAlerts;
      stats: PlatformStats;
      logs: AdminLogEntry[];
    }>(`/api/admin/users/${encodeURIComponent(id)}/permanent-block`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  adminResetMemberCode: (id: string, newCode?: string) =>
    request<{
      user: UserAccount;
      newCode: string;
      exactMatricule?: string;
      failureCount?: number;
      attemptsRemaining?: number;
      logs: AdminLogEntry[];
    }>(
      `/api/admin/members/${encodeURIComponent(id)}/reset-code`,
      { method: 'POST', body: JSON.stringify({ newCode }) }
    ),
  checkExistingProvider: (category?: string) =>
    request<{
      exists: boolean;
      matchReason: string | null;
      provider: ExpertProfile | null;
      conflict: boolean;
      conflictReason: string | null;
      conflictingProvider: { id: string; matricule?: string; name: string } | null;
      roles: string[];
    }>(`/api/client/existing-provider${category ? `?category=${encodeURIComponent(category)}` : ''}`),
  adminMergePreview: (matricules: string[]) =>
    request<any>('/api/admin/members/merge-preview', {
      method: 'POST',
      body: JSON.stringify({ matricules }),
    }),
  adminMergeExecute: (matricules: string[], confirm: boolean) =>
    request<any>('/api/admin/members/merge-execute', {
      method: 'POST',
      body: JSON.stringify({ matricules, confirm }),
    }),
  adminMergeArchives: () =>
    request<{ archives: any[] }>('/api/admin/members/merge-archives'),
  adminMergeRestore: (archiveId: string) =>
    request<{ ok: boolean; archiveId: string; restoredAt: string }>('/api/admin/members/merge-restore', {
      method: 'POST',
      body: JSON.stringify({ archiveId }),
    }),
  adminGetSourcesDiagnostic: () =>
    request<any>('/api/admin/diagnostics/sources'),
  adminUnblockTestAccount: (identifier: string) =>
    request<{
      ok: boolean;
      found: boolean;
      unblocked: boolean;
      failureCount: number;
      attemptsRemaining: number;
      exactMatricule: string;
      source: string;
      user: UserAccount;
      logs: AdminLogEntry[];
    }>('/api/admin/members/test-account/unblock', {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    }),
  adminInspectTestAccountSecret: (identifier: string) =>
    request<{
      found: boolean;
      userId: string;
      name: string;
      exactMatricule: string;
      email: string;
      phone: string;
      status: string;
      suspended: boolean;
      secretCode: string;
      failureCount: number;
      locked: boolean;
      attemptsRemaining: number;
      source: string;
      user: UserAccount;
    }>('/api/admin/members/test-account/inspect-secret', {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    }),
  adminGetMemberDossier: (id: string) =>
    request<AdminMemberDossierResponse>(`/api/admin/members/${encodeURIComponent(id)}/dossier`),
  adminCreatePartner: (payload: {
    name: string;
    subtitle?: string;
    whatsapp?: string;
    url?: string;
    contractStartDate?: string;
    contractEndDate?: string;
    partnerPlan?: PartnerPricingPlan;
    partnerPriceCdf?: number;
    logoDataUrl?: string;
  }) =>
    bossCielOuvertMutation<{
      partner: PartnerItem;
      partners: PartnerItem[];
      partnerExpiryAlerts?: PartnerExpiryAlert[];
      stats?: PlatformStats;
      logs: AdminLogEntry[];
      firestoreConfirmed?: boolean;
      confirmedAtIso?: string;
      kinshasaTime?: string;
      auditEntry?: R32AuditJournalEntry;
    }>(
      '/api/admin/partners',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  adminUpdatePartner: (
    id: string,
    payload: {
      name?: string;
      subtitle?: string;
      whatsapp?: string;
      url?: string;
      active?: boolean;
      status?: PartnerStatus;
      contractStartDate?: string;
      contractEndDate?: string;
      partnerPlan?: PartnerPricingPlan;
      partnerPriceCdf?: number;
      logoDataUrl?: string;
    }
  ) =>
    bossCielOuvertMutation<{
      partner: PartnerItem;
      partners: PartnerItem[];
      partnerExpiryAlerts?: PartnerExpiryAlert[];
      stats?: PlatformStats;
      logs: AdminLogEntry[];
      firestoreConfirmed?: boolean;
      confirmedAtIso?: string;
      kinshasaTime?: string;
      auditEntry?: R32AuditJournalEntry;
    }>(
      `/api/admin/partners/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),
  adminReplacePartner: (
    id: string,
    payload: {
      name: string;
      subtitle?: string;
      whatsapp?: string;
      url?: string;
      contractStartDate?: string;
      contractEndDate?: string;
      partnerPlan?: PartnerPricingPlan;
      partnerPriceCdf?: number;
      logoDataUrl?: string;
    }
  ) =>
    bossCielOuvertMutation<{
      partner: PartnerItem;
      partners: PartnerItem[];
      partnerExpiryAlerts?: PartnerExpiryAlert[];
      stats?: PlatformStats;
      logs: AdminLogEntry[];
      firestoreConfirmed?: boolean;
      confirmedAtIso?: string;
      kinshasaTime?: string;
      auditEntry?: R32AuditJournalEntry;
    }>(
      `/api/admin/partners/${encodeURIComponent(id)}/replace`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  adminDeletePartner: (id: string) =>
    bossCielOuvertMutation<{
      ok: boolean;
      partners: PartnerItem[];
      partnerExpiryAlerts?: PartnerExpiryAlert[];
      stats?: PlatformStats;
      logs: AdminLogEntry[];
      firestoreConfirmed?: boolean;
      confirmedAtIso?: string;
      kinshasaTime?: string;
      auditEntry?: R32AuditJournalEntry;
    }>(
      `/api/admin/partners/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
  adminProblemRequestAction: (
    id: string,
    payload: { action: 'ASSIGN' | 'RESOLVE' | 'REFUSE'; assignedProviderId?: string; adminNote?: string; createQuote?: boolean }
  ) =>
    request<{
      problemRequest: ProblemRequest;
      problemRequests: ProblemRequest[];
      quote?: QuoteRequest;
      stats: PlatformStats;
      logs: AdminLogEntry[];
    }>(`/api/admin/problem-requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  adminCreateQuote: (payload: Record<string, unknown>) =>
    request<{ quote: QuoteRequest; quotes: QuoteRequest[]; stats: PlatformStats; logs: AdminLogEntry[] }>(
      '/api/admin/quotes',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  adminArchiveQuote: (id: string, archived?: boolean) =>
    request<{ quote: QuoteRequest; quotes: QuoteRequest[]; logs: AdminLogEntry[] }>(
      `/api/admin/quotes/${encodeURIComponent(id)}/archive`,
      { method: 'PATCH', body: JSON.stringify({ archived }) }
    ),
  adminConvertQuoteToInvoice: (id: string, payload?: { amountCdf?: number; quantity?: number; paymentMethod?: string }) =>
    request<{ quote: QuoteRequest; invoice: InvoiceRecord; invoices: InvoiceRecord[]; quotes: QuoteRequest[]; stats: PlatformStats; logs: AdminLogEntry[] }>(
      `/api/admin/quotes/${encodeURIComponent(id)}/convert-invoice`,
      { method: 'POST', body: JSON.stringify(payload || {}) }
    ),
  adminCreateInvoice: (payload: Record<string, unknown>) =>
    request<{ invoice: InvoiceRecord; invoices: InvoiceRecord[]; stats: PlatformStats; logs: AdminLogEntry[] }>(
      '/api/admin/invoices',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  adminArchiveInvoice: (id: string, archived?: boolean) =>
    request<{ invoice: InvoiceRecord; invoices: InvoiceRecord[]; logs: AdminLogEntry[] }>(
      `/api/admin/invoices/${encodeURIComponent(id)}/archive`,
      { method: 'PATCH', body: JSON.stringify({ archived }) }
    ),
  adminUpdateMaterialOrderStatus: (id: string, status: MaterialOrderStatus) =>
    request<{ order: MaterialOrder; materialOrders: MaterialOrder[]; stats: PlatformStats; logs: AdminLogEntry[] }>(
      `/api/admin/material-orders/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) }
    ),
  adminCreateMachinery: (payload: {
    name: string;
    category: MachineryItem['category'];
    pricePerDayCdf: number;
    pricePerHourCdf?: number;
    province?: string;
    commune?: string;
    description?: string;
    photoDataUrl?: string;
    operatorIncluded?: boolean;
  }) =>
    request<{ machinery: MachineryItem; machineryFleet: MachineryItem[]; stats: PlatformStats; logs: AdminLogEntry[] }>(
      '/api/admin/machinery',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  adminUpdateMachinery: (
    id: string,
    payload: {
      name?: string;
      category?: MachineryItem['category'];
      pricePerDayCdf?: number;
      pricePerHourCdf?: number;
      commune?: string;
      status?: MachineryStatus;
      photoDataUrl?: string;
    }
  ) =>
    request<{ machinery: MachineryItem; machineryFleet: MachineryItem[]; stats: PlatformStats; logs: AdminLogEntry[] }>(
      `/api/admin/machinery/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),
  adminDeleteMachinery: (id: string) =>
    request<{ ok: boolean; machineryFleet: MachineryItem[]; stats: PlatformStats; logs: AdminLogEntry[] }>(
      `/api/admin/machinery/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
  adminRentMachinery: (
    id: string,
    payload: {
      startDate: string;
      endDate: string;
      clientId?: string;
      clientName: string;
      clientPhone: string;
      province?: string;
      commune?: string;
      totalCdf?: number;
      notes?: string;
    }
  ) =>
    request<{
      rental: MachineryRental;
      machinery: MachineryItem;
      machineryFleet: MachineryItem[];
      machineryRentals: MachineryRental[];
      machineryExpiryAlerts?: MachineryExpiryAlert[];
      stats: PlatformStats;
      logs: AdminLogEntry[];
    }>(`/api/admin/machinery/${encodeURIComponent(id)}/rent`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminReturnMachineryRental: (rentalId: string) =>
    request<{
      rental: MachineryRental;
      machineryFleet: MachineryItem[];
      machineryRentals: MachineryRental[];
      machineryExpiryAlerts?: MachineryExpiryAlert[];
      stats: PlatformStats;
      logs: AdminLogEntry[];
    }>(`/api/admin/machinery-rentals/${encodeURIComponent(rentalId)}/return`, {
      method: 'POST',
    }),
  adminCreatePoster: (payload: {
    template: PosterTemplate;
    format: PosterFormat;
    title: string;
    subtitle: string;
    priceLabel?: string;
    whatsapp: string;
    matricule?: string;
    photoDataUrl?: string;
    previewDataUrl?: string;
  }) =>
    request<{ poster: MarketingPoster; posters: MarketingPoster[]; logs: AdminLogEntry[] }>(
      '/api/admin/posters',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  adminDeletePoster: (id: string) =>
    request<{ ok: boolean; posters: MarketingPoster[]; logs: AdminLogEntry[] }>(
      `/api/admin/posters/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
  adminCreateMaterial: (payload: Record<string, unknown>) =>
    request<{ material: MaterialItem; materials: MaterialItem[]; logs: AdminLogEntry[] }>(
      '/api/admin/materials',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  adminUpdateMaterial: (id: string, payload: Record<string, unknown>) =>
    request<{ material: MaterialItem; materials: MaterialItem[]; logs: AdminLogEntry[] }>(
      `/api/admin/materials/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),
  adminDeleteMaterial: (id: string) =>
    request<{ ok: boolean; materials: MaterialItem[]; logs: AdminLogEntry[] }>(
      `/api/admin/materials/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
  adminReplyEspacePost: (id: string, text: string) =>
    request<{ post: EspacePost; espacePosts: EspacePost[]; logs: AdminLogEntry[] }>(
      `/api/admin/espace/${encodeURIComponent(id)}/reply`,
      { method: 'POST', body: JSON.stringify({ text }) }
    ),
  adminUpdateSiteSettings: (payload: Partial<SiteSettings>) =>
    bossCielOuvertMutation<{
      siteSettings: SiteSettings;
      subscriptionConfig: SubscriptionConfig;
      logs: AdminLogEntry[];
      firestoreConfirmed?: boolean;
      confirmedAtIso?: string;
      kinshasaTime?: string;
      auditEntry?: R32AuditJournalEntry;
    }>(
      '/api/admin/site-settings',
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),
  adminExportData: () =>
    request<{
      exportedAt: string;
      version: string;
      counts: Record<string, number>;
      data: Record<string, unknown>;
    }>('/api/admin/data/export'),
  adminImportData: (backup: Record<string, unknown>, confirmImport: boolean, confirmPhrase = '') =>
    request<{ ok: boolean; counts: Record<string, number>; stats: PlatformStats }>(
      '/api/admin/data/import',
      { method: 'POST', body: JSON.stringify({ backup, confirmImport, confirmPhrase }) }
    ),
  adminGetSafeBackupSummary: () =>
    request<import('./safeBackupUtils.ts').SafeBackupSummary>('/api/admin/data/safe-backup/summary'),
  adminExportSafeBackup: () =>
    request<{
      exportedAt: string;
      version: string;
      filename: string;
      secretsStripped: boolean;
      counts: import('./safeBackupUtils.ts').SafeBackupCategoryCounts;
      breakdown: import('./safeBackupUtils.ts').SafeBackupBreakdown;
      data: Record<string, unknown>;
    }>('/api/admin/data/safe-backup/export'),
  adminSafeRestoreBackup: (backup: Record<string, unknown>, confirmRestore: boolean) =>
    request<{
      ok: boolean;
      verification: import('./safeBackupUtils.ts').SafeRestoreVerificationResult;
      stats: PlatformStats;
    }>('/api/admin/data/safe-backup/restore', {
      method: 'POST',
      body: JSON.stringify({ backup, confirmRestore }),
    }),
  recordPublicVisit: () =>
    request<{ ok: boolean }>('/api/public/visit', { method: 'POST' }),
  getPublicBroadcasts: () =>
    request<{
      broadcasts: Array<{ id: string; message: string; sender: string; createdAt: string }>;
    }>('/api/public/broadcasts'),
  adminCreateBroadcast: (message: string, sender?: string) =>
    bossCielOuvertMutation<{
      broadcast: { id: string; message: string; sender: string; createdAt: string };
      broadcasts: Array<{ id: string; message: string; sender: string; createdAt: string }>;
      logs: AdminLogEntry[];
      firestoreConfirmed?: boolean;
      confirmedAtIso?: string;
      kinshasaTime?: string;
      auditEntry?: R32AuditJournalEntry;
    }>('/api/admin/broadcasts', {
      method: 'POST',
      body: JSON.stringify({ message, sender }),
    }),
  adminSyncFirestoreMembers: (users: UserAccount[], providers: ExpertProfile[]) =>
    request<{
      ok: boolean;
      addedUsers: number;
      addedProviders: number;
      users: UserAccount[];
      providers: ExpertProfile[];
      stats: PlatformStats;
    }>('/api/admin/sync-firestore-members', {
      method: 'POST',
      body: JSON.stringify({ users, providers }),
    }),
  adminRepairMatricules: () =>
    request<{
      ok: boolean;
      repairedCount: number;
      photoRepairedCount?: number;
      repaired: Array<{ userId: string; oldMatricule: string; newMatricule: string; name: string }>;
    }>('/api/admin/users/repair-matricules', {
      method: 'POST',
    }),
  adminInitBillboardMediaUpload: (payload: {
    fileName: string;
    mimeType: string;
    kind: 'PHOTO' | 'VIDEO' | 'AUDIO';
    totalBytes: number;
  }) =>
    request<{ uploadId: string; finalFileName: string; chunkSizeHint: number }>(
      '/api/admin/media/upload/init',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  adminSendBillboardMediaChunk: async (params: {
    uploadId: string;
    offset: number;
    chunk: Blob;
    signal?: AbortSignal;
  }): Promise<{ ok: boolean; receivedBytes: number }> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
      'x-upload-id': params.uploadId,
      'x-chunk-offset': String(params.offset),
    };
    if (memoryAuthToken) {
      headers.Authorization = `Bearer ${memoryAuthToken}`;
    }
    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), 45_000);
    const onParentAbort = () => timeoutController.abort();
    if (params.signal) {
      if (params.signal.aborted) timeoutController.abort();
      else params.signal.addEventListener('abort', onParentAbort, { once: true });
    }
    try {
      const res = await fetch('/api/admin/media/upload/chunk', {
        method: 'POST',
        headers,
        body: params.chunk,
        signal: timeoutController.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = (data as { error?: string }).error || `Erreur serveur (${res.status})`;
        const err = new Error(msg) as Error & { httpStatus?: number; code?: string };
        err.httpStatus = res.status;
        if (res.status === 401) err.code = 'storage/unauthenticated';
        else if (res.status === 403) err.code = 'storage/unauthorized';
        throw err;
      }
      return data as { ok: boolean; receivedBytes: number };
    } finally {
      clearTimeout(timer);
      if (params.signal) params.signal.removeEventListener('abort', onParentAbort);
    }
  },
  adminCompleteBillboardMediaUpload: (uploadId: string) =>
    request<{ ok: boolean; url: string; relativeUrl: string; size: number; mimeType: string }>(
      '/api/admin/media/upload/complete',
      { method: 'POST', body: JSON.stringify({ uploadId }) }
    ),
  adminAbortBillboardMediaUpload: (uploadId: string) =>
    request<{ ok: boolean }>(`/api/admin/media/upload/${encodeURIComponent(uploadId)}`, {
      method: 'DELETE',
    }),
  adminSignCloudinaryMediaUpload: (payload: {
    fileName: string;
    mimeType: string;
    kind: 'PHOTO' | 'VIDEO' | 'AUDIO';
    totalBytes: number;
  }) =>
    request<{
      ok: boolean;
      uploadUrl: string;
      cloudName: string;
      apiKey: string;
      timestamp: number;
      signature: string;
      publicId: string;
      folder: string;
      resourceType: 'image' | 'video';
      mimeType: string;
    }>('/api/admin/media/cloudinary/sign-upload', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  signClientAvatarCloudinaryUpload: (payload: {
    fileName: string;
    mimeType?: string;
    totalBytes: number;
  }) =>
    request<{
      ok: boolean;
      uploadUrl: string;
      cloudName: string;
      apiKey: string;
      timestamp: number;
      signature: string;
      publicId: string;
      folder: string;
      resourceType: 'image';
      mimeType: string;
    }>('/api/client/media/cloudinary/sign-avatar', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminDeleteCloudinaryMedia: (payload: {
    url?: string;
    publicId?: string;
    resourceType?: 'image' | 'video' | 'raw';
  }) =>
    request<{ ok: boolean; deletedPublicId: string }>('/api/admin/media/cloudinary/asset', {
      method: 'DELETE',
      body: JSON.stringify(payload),
    }),
  uploadFileToCloudinarySignedUrl: (params: {
    signed: {
      uploadUrl: string;
      apiKey: string;
      timestamp: number;
      signature: string;
      publicId: string;
    };
    file: Blob;
    fileName: string;
    onProgress?: (pct: number) => void;
    signal?: AbortSignal;
  }): Promise<string> =>
    new Promise<string>((resolve, reject) => {
      if (params.signal?.aborted) {
        reject(new Error('Upload annulé.'));
        return;
      }
      const formData = new FormData();
      formData.append('file', params.file, params.fileName);
      formData.append('api_key', params.signed.apiKey);
      formData.append('timestamp', String(params.signed.timestamp));
      formData.append('signature', params.signed.signature);
      formData.append('public_id', params.signed.publicId);

      const xhr = new XMLHttpRequest();
      const onAbort = () => {
        try {
          xhr.abort();
        } catch {
          // ignore
        }
      };
      if (params.signal) {
        params.signal.addEventListener('abort', onAbort, { once: true });
      }
      const cleanup = () => {
        if (params.signal) {
          params.signal.removeEventListener('abort', onAbort);
        }
      };
      xhr.open('POST', params.signed.uploadUrl, true);
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          const pct = Math.min(99, Math.max(0, Math.round((evt.loaded / evt.total) * 100)));
          params.onProgress?.(pct);
        }
      };
      xhr.onload = () => {
        cleanup();
        let parsed: { secure_url?: string; url?: string; error?: { message?: string } } = {};
        try {
          parsed = JSON.parse(xhr.responseText || '{}');
        } catch {
          parsed = {};
        }
        if (xhr.status >= 200 && xhr.status < 300 && parsed.secure_url) {
          params.onProgress?.(100);
          resolve(parsed.secure_url);
          return;
        }
        let msg = parsed.error?.message || `Erreur Cloudinary (${xhr.status}).`;
        if (/file size too large|maximum is 10485760|maximum is 104857600/i.test(msg)) {
          msg = 'Fichier trop lourd pour Cloudinary gratuit (max 10 Mo photo compressée / 100 Mo vidéo).';
        } else if (xhr.status === 420 || /quota|credit|rate limit/i.test(msg)) {
          msg = 'Limite gratuite Cloudinary atteinte (25 crédits/mois).';
        } else if (/duration/i.test(msg)) {
          msg = 'Vidéo trop longue (max 5 minutes).';
        }
        const err = new Error(msg) as Error & { httpStatus?: number; status?: number };
        err.httpStatus = xhr.status;
        err.status = xhr.status;
        reject(err);
      };
      xhr.onerror = () => {
        cleanup();
        reject(new Error('Connexion interrompue pendant l’envoi vers Cloudinary.'));
      };
      xhr.onabort = () => {
        cleanup();
        reject(new Error('Upload annulé.'));
      };
      xhr.send(formData);
    }),
  initUserMediaUpload: (payload: {
    fileName: string;
    mimeType: string;
    kind: 'PHOTO' | 'VIDEO' | 'AUDIO';
    totalBytes: number;
  }) =>
    request<{ uploadId: string; finalFileName: string; chunkSizeHint: number }>(
      '/api/media/upload/init',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  sendUserMediaChunk: async (params: {
    uploadId: string;
    offset: number;
    chunk: Blob;
    signal?: AbortSignal;
  }): Promise<{ ok: boolean; receivedBytes: number }> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
      'x-upload-id': params.uploadId,
      'x-chunk-offset': String(params.offset),
    };
    if (memoryAuthToken) {
      headers.Authorization = `Bearer ${memoryAuthToken}`;
    }
    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), 45_000);
    const onParentAbort = () => timeoutController.abort();
    if (params.signal) {
      if (params.signal.aborted) timeoutController.abort();
      else params.signal.addEventListener('abort', onParentAbort, { once: true });
    }
    try {
      const res = await fetch('/api/media/upload/chunk', {
        method: 'POST',
        headers,
        body: params.chunk,
        signal: timeoutController.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = (data as { error?: string }).error || `Erreur serveur (${res.status})`;
        const err = new Error(msg) as Error & { httpStatus?: number; code?: string };
        err.httpStatus = res.status;
        if (res.status === 401) err.code = 'storage/unauthenticated';
        else if (res.status === 403) err.code = 'storage/unauthorized';
        throw err;
      }
      return data as { ok: boolean; receivedBytes: number };
    } finally {
      clearTimeout(timer);
      if (params.signal) params.signal.removeEventListener('abort', onParentAbort);
    }
  },
  completeUserMediaUpload: (uploadId: string) =>
    request<{ ok: boolean; url: string; relativeUrl: string; size: number; mimeType: string }>(
      '/api/media/upload/complete',
      { method: 'POST', body: JSON.stringify({ uploadId }) }
    ),
  abortUserMediaUpload: (uploadId: string) =>
    request<{ ok: boolean }>(`/api/media/upload/${encodeURIComponent(uploadId)}`, {
      method: 'DELETE',
    }),
  recordPublicAdView: (id: string, payload?: any) =>
    request<{ ok: boolean; vues_totales?: number }>(`/api/ads/${encodeURIComponent(id)}/track`, {
      method: 'POST',
      body: JSON.stringify({ action: 'VIEW', ...(payload || {}) }),
    }).catch(() => ({ ok: false, vues_totales: 0 })),
  adminUnbanTarget: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(id)}/activate`, {
      method: 'POST',
    }),
  adminBanTarget: (payload: any, reason?: string) => {
    if (payload && typeof payload === 'object' && payload.targetType === 'USER' && payload.value) {
      return request<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(String(payload.value))}/block`, {
        method: 'POST',
        body: JSON.stringify({ action: 'BLOCK', reason: payload.reason || reason }),
      });
    }
    return Promise.reject(
      new Error('Utilisez la gestion des membres / téléphones bloqués pour cette cible.')
    );
  },
  adminCreateBackup: async (label?: string) => {
    const exported = await request<{ exportedAt: string; version: string; counts: Record<string, number>; data: unknown }>(
      '/api/admin/data/export'
    );
    return {
      ok: true,
      backup: {
        label: label || `Export ${exported.exportedAt.slice(0, 16).replace('T', ' ')}`,
        ...exported,
      },
    };
  },
  adminRestoreBackup: (backup: unknown, confirmImport = false, confirmPhrase = '') =>
    request<{ ok: boolean; restoredLabel?: string }>('/api/admin/data/import', {
      method: 'POST',
      body: JSON.stringify({ backup, confirmImport, confirmPhrase }),
    }),
  adminGetImpactStats: () =>
    request<BillboardImpactResponse>('/api/admin/impact-stats').catch(() => ({
      adsImpact: [],
      viewsByProvince: {},
      viewsByCity: {},
      viewsByCountry: {},
      archives: [],
      hourlyDistribution: {},
      insights: [],
    })),
  adminPurgeImpactStats: (): Promise<{ ok: boolean; purgedCount: number; impact?: BillboardImpactResponse }> =>
    request<{ ok: boolean; purgedCount: number; impact?: BillboardImpactResponse }>('/api/admin/impact-stats/purge', {
      method: 'POST',
    }),
  adminEnterClientMode: () =>
    request<{
      ok: boolean;
      isClientPreview?: boolean;
      previewSandboxId?: string;
      clientToken: string;
      clientUser: UserAccount;
      expiresInSec?: number;
    }>('/api/admin/enter-client-mode', {
      method: 'POST',
    }),
  adminExitClientMode: (tokenOverride?: string, previewSandboxId?: string) =>
    request<{ ok: boolean; closedSandboxes: number; exitedAt: string }>('/api/admin/exit-client-mode', {
      method: 'POST',
      headers: tokenOverride ? { Authorization: `Bearer ${tokenOverride}` } : undefined,
      body: JSON.stringify(previewSandboxId ? { previewSandboxId } : {}),
    }),
  adminVerifyFirebaseServer: () =>
    request<{
      ok: boolean;
      checkedAt: string;
      checkedAtHeure: string;
      firebaseProjectId?: string;
      firestoreDatabaseId?: string;
      checks: ControlCenterCheckItem[];
    }>('/api/admin/control-center/verify-firebase', {
      method: 'POST',
    }),
  adminGetFirebaseSyncPreview: () =>
    request<{ ok: boolean; preview: FirebaseSyncPreview }>('/api/admin/control-center/sync-preview'),
  clientPreviewGetTestOrders: () =>
    request<{
      ok: boolean;
      isClientPreview: boolean;
      totalTestOrders: number;
      materialOrders: MaterialOrder[];
      quotes: QuoteRequest[];
      commerceOrders: Array<Record<string, unknown>>;
      cielOuvertOrders: Array<Record<string, unknown>>;
    }>('/api/admin/client-preview/test-orders'),
  clientPreviewDeleteTestOrders: (id?: string) =>
    request<{ ok: boolean; removed: number; remaining: number }>(
      id ? `/api/admin/client-preview/test-orders?id=${encodeURIComponent(id)}` : '/api/admin/client-preview/test-orders',
      { method: 'DELETE' }
    ),
  adminUpdatePubPricing: (pricing: unknown) =>
    request<{ ok: boolean }>('/api/admin/pub-pricing', {
      method: 'PATCH',
      body: JSON.stringify(pricing),
    }),
  getPublicGeo: async (): Promise<{ province: string; ville: string; pays: string }> => {
    try {
      const cached = localStorage.getItem('nayo_user_geo');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') {
          return {
            province: String(parsed.province || parsed.currentProvince || 'Kinshasa'),
            ville: String(parsed.ville || parsed.commune || parsed.currentCommune || 'Gombe'),
            pays: String(parsed.pays || 'RDC'),
          };
        }
      }
      return { province: 'Kinshasa', ville: 'Gombe', pays: 'RDC' };
    } catch {
      return { province: '', ville: '', pays: 'RDC' };
    }
  },
  getPublicCountryAccess: () =>
    request<{
      detectedCountryCode: string;
      detectedFrom: string;
      status: 'AUTHORIZED' | 'VIEW_ONLY' | 'BLOCKED_TOTAL';
      countryStatuses: Record<string, 'AUTHORIZED' | 'VIEW_ONLY' | 'BLOCKED_TOTAL'>;
      blockedCountryCodes: string[];
      viewOnlyCountryCodes: string[];
    }>('/api/public/country-access'),
  adminGetCountryRestrictions: () =>
    request<{
      ok: boolean;
      countryStatuses: Record<string, 'AUTHORIZED' | 'VIEW_ONLY' | 'BLOCKED_TOTAL'>;
      blockedCountryCodes: string[];
      viewOnlyCountryCodes: string[];
    }>('/api/admin/country-restrictions'),
  adminUpdateCountryRestrictions: (payload: {
    countryCode?: string;
    status?: 'AUTHORIZED' | 'VIEW_ONLY' | 'BLOCKED_TOTAL';
    countryStatuses?: Record<string, 'AUTHORIZED' | 'VIEW_ONLY' | 'BLOCKED_TOTAL'>;
  }) =>
    request<{
      ok: boolean;
      countryStatuses: Record<string, 'AUTHORIZED' | 'VIEW_ONLY' | 'BLOCKED_TOTAL'>;
      blockedCountryCodes: string[];
      viewOnlyCountryCodes: string[];
    }>('/api/admin/country-restrictions', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  adminListBackups: () =>
    request<{
      ok: boolean;
      backupDirName: string;
      scheduleLabel: string;
      retentionMax: number;
      storageEphemeralWarning: string;
      currentCounts: BackupCategoryCounts;
      scope: {
        included: readonly string[];
        excluded: readonly string[];
        autoTriggers: readonly string[];
      };
      backups: PlatformBackupRecord[];
    }>('/api/admin/backups/list'),
  adminCreateVaultBackup: (
    reason?:
      | 'MANUEL_ADMIN'
      | 'AVANT_SYNC_FIREBASE'
      | 'MANUEL_R20_COMPLET'
      | 'AUTO_CONNEXION_ADMIN_24H'
  ) =>
    request<
      PlatformBackupRecord & {
        ok: boolean;
        backup: PlatformBackupRecord;
        sanitizedPayload: Record<string, unknown>;
      }
    >('/api/admin/backups/create', {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    }),
  adminVerifyAllServerBackups: () =>
    request<{
      ok: boolean;
      isServerlessRuntime: boolean;
      backupDirName: string;
      checkedAtIso: string;
      totalChecked: number;
      verifiedCount: number;
      alertCount: number;
      backups: PlatformBackupRecord[];
    }>('/api/admin/backups/verify-all', {
      method: 'POST',
    }),
  adminMarkBackupCloudSynced: (filename: string, cloudDocId: string, cloudVerifiedAt?: string) =>
    request<{ ok: boolean; backup: PlatformBackupRecord | null }>(
      `/api/admin/backups/${encodeURIComponent(filename)}/mark-cloud-synced`,
      {
        method: 'POST',
        body: JSON.stringify({ cloudDocId, cloudVerifiedAt }),
      }
    ),
  adminPreviewVaultBackup: (filename: string) =>
    request<{ ok: boolean; preview: BackupRestorePreview }>(
      `/api/admin/backups/${encodeURIComponent(filename)}/preview`
    ),
  adminGetVaultBackupPayload: (filename: string) =>
    request<{ ok: boolean; backup: PlatformBackupRecord; sanitizedPayload: Record<string, unknown> }>(
      `/api/admin/backups/${encodeURIComponent(filename)}/payload`
    ),
  adminRestoreVaultBackup: (
    filename: string,
    confirmRestore: boolean,
    confirmOverwriteNewerData = false
  ) =>
    request<BackupRestoreResult & { verificationNotes?: string[] }>(
      `/api/admin/backups/${encodeURIComponent(filename)}/restore`,
      {
        method: 'POST',
        body: JSON.stringify({ confirmRestore, confirmOverwriteNewerData }),
      }
    ),
  adminRestoreCloudBackup: (
    payload: Record<string, unknown>,
    sourceLabel: string,
    confirmRestore: boolean,
    confirmOverwriteNewerData = false,
    backupCreatedAt = ''
  ) =>
    request<BackupRestoreResult & { verificationNotes?: string[] }>(
      '/api/admin/backups/restore-cloud',
      {
        method: 'POST',
        body: JSON.stringify({
          payload,
          sourceLabel,
          confirmRestore,
          confirmOverwriteNewerData,
          backupCreatedAt,
        }),
      }
    ),
  adminInventoryMediaFiles: (candidateUrls: string[]) =>
    request<{
      ok: boolean;
      cloudinaryApiUsed: boolean;
      totalFiles: number;
      totalBytes: number;
      files: Array<{
        fullPath: string;
        name: string;
        folderRoot: string;
        bucket: string;
        provider: 'Cloudinary' | 'Firebase Storage' | 'Média hérité non géré';
        sourceUrl: string;
        sizeBytes: number;
        contentType: string;
        timeCreated: string;
        updated: string;
        md5Hash: string;
        isPrivateAdminFolder: boolean;
        verifiedHttpStatus: number;
      }>;
      notes: string[];
    }>('/api/admin/backups/inventory-media', {
      method: 'POST',
      body: JSON.stringify({ candidateUrls }),
    }),
  adminDownloadBackup: async (filename: string): Promise<void> => {
    const token = getAuthToken();
    const res = await fetch(`/api/admin/backups/${encodeURIComponent(filename)}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error('Téléchargement impossible.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  adminGetRule23Audit: (probeLive = false) =>
    request<import('../../server/databaseProtectionRule23.ts').Rule23ServerAuditReport>(
      `/api/admin/rule23/audit${probeLive ? '?probeLive=1' : ''}`
    ),
  adminRunRule23TestRestore: () =>
    request<import('../../server/databaseProtectionRule23.ts').Rule23IsolatedRestoreTestReport>(
      '/api/admin/rule23/test-restore',
      { method: 'POST' }
    ),
  adminGetRule27Inventory: () =>
    request<ReturnType<typeof import('../../server/recoveryRule27.ts').buildRule27InventoryReport>>(
      '/api/admin/rule27/inventory'
    ),
  adminRunRule27TestRecovery: () =>
    request<import('../../server/recoveryRule27.ts').Rule27RecoveryTestReport>(
      '/api/admin/rule27/test-recovery',
      { method: 'POST' }
    ),
  adminGetRule28ControlCenter: () =>
    request<import('../../server/controlCenterRule28.ts').Rule28ControlCenterReport>(
      '/api/admin/rule28/control-center'
    ),
  adminGetBossAlerts: () =>
    request<{
      ok: boolean;
      recoveryQuestion: string;
      recoveryAnswerConfigured: boolean;
      channels: {
        email: boolean;
        defaultChannel?: 'email';
        activeChannel?: 'email' | 'unconfigured';
        source?: 'database' | 'environment' | 'none';
        sourceLabel?: string;
        dbConfigured?: boolean;
        envConfigured?: boolean;
        environment?: {
          projectName: string;
          envType: string;
          kService: string;
          kRevision: string;
          appUrl: string;
        };
        secretsAudit?: Array<{
          key: string;
          present: boolean;
          masked: string;
          valid: boolean;
          note: string;
        }>;
        details?: {
          email: {
            configured: boolean;
            status: 'ACTIF' | 'NON CONFIGURÉ';
            isDefault?: boolean;
            source?: 'database' | 'environment' | 'none';
            sourceLabel?: string;
            missingKeys?: string[];
            reason?: string;
            lastCheckedAt?: string;
          };
        };
      };
      bossEmailSettings?: {
        source: 'database' | 'environment' | 'none';
        sourceLabel: string;
        hasKey: boolean;
        maskedKey: string;
        fromEmail: string;
        dbConfigured: boolean;
        envConfigured: boolean;
        updatedAt?: string | null;
        updatedBy?: string | null;
      };
      alerts: Array<{
        id: string;
        type: string;
        severity: 'HIGH' | 'CRITICAL' | 'INFO';
        title: string;
        message: string;
        country: string;
        ip: string;
        device: string;
        blocked: boolean;
        channels: { email: string; whatsapp?: string; sms?: string };
        createdAt: string;
      }>;
      blockedIps: Array<{ ip: string; country: string; blockedUntil: number; strikes: number; lastReason: string }>;
    }>('/api/admin/boss-alerts'),
  adminTestBossChannels: () =>
    request<{
      ok: boolean;
      results: {
        email: { status: string; reason: string };
      };
      channels: any;
    }>('/api/admin/boss-alerts/test-channels', { method: 'POST' }),
  adminBlockIpFromAlert: (ip: string, alertId?: string) =>
    request<{ ok: boolean; ip: string; blockedUntil: number }>('/api/admin/boss-alerts/block-ip', {
      method: 'POST',
      body: JSON.stringify({ ip, alertId }),
    }),
  adminGetBossEmailSettings: () =>
    request<{
      ok: boolean;
      source: 'database' | 'environment' | 'none';
      sourceLabel: string;
      hasKey: boolean;
      maskedKey: string;
      keyLength: number;
      fromEmail: string;
      dbConfigured: boolean;
      envConfigured: boolean;
      updatedAt?: string | null;
      updatedBy?: string | null;
    }>('/api/admin/boss-email-settings'),
  adminUpdateBossEmailSettings: (data: { resendApiKey: string; resendFromEmail?: string }) =>
    request<{
      ok: boolean;
      message: string;
      source: string;
      sourceLabel: string;
      hasKey: boolean;
      maskedKey: string;
      fromEmail: string;
      updatedAt?: string;
    }>('/api/admin/boss-email-settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  adminTestBossEmailSettings: () =>
    request<{
      ok: boolean;
      message: string;
      details?: { to: string; from: string; source: string };
    }>('/api/admin/boss-email-settings/test', { method: 'POST' }),
  adminEmailSetupUnlock: (data: { email: string; password: string }) =>
    request<{
      ok: boolean;
      unlockToken: string;
      message: string;
    }>('/api/auth/admin-email-setup-unlock', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  adminEmailSetupSave: (data: { unlockToken: string; resendApiKey: string; resendFromEmail?: string }) =>
    request<{
      ok: boolean;
      message: string;
    }>('/api/auth/admin-email-setup', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  getPublications: () => request<{ publications: any[] }>('/api/publications').catch(() => ({ publications: [] })),
  getPubs: () => request<{ ads: any[] }>('/api/ads').catch(() => ({ ads: [] })),
  getUsers: () => request<{ users: any[] }>('/api/admin/overview').then((r) => ({ users: r.users || [] })).catch(() => ({ users: [] })),
  adminGetSecurityBans: () =>
    request<{
      securityBans: any[];
      securityAttackLogs: any[];
      adminBackups: any[];
      adminInsights: any[];
    }>('/api/admin/security/bans').catch(() => ({
      securityBans: [],
      securityAttackLogs: [],
      adminBackups: [],
      adminInsights: [],
    })),

  // =========================================================================
  // ANTI-IA / AUTHENTICITE DOCUMENTS, HIERARCHIE 9 NIVEAUX, EMPLOYES & IDENTITES
  // =========================================================================
  analyzeDocumentAuthenticity: (payload: {
    dataUrl: string;
    docKind?: 'IDENTITY' | 'DIPLOMA';
    clientSignals?: string[];
  }) =>
    request<DocumentAuthenticityResult>('/api/documents/analyze-authenticity', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitIdentityVerification: (payload: {
    userId?: string;
    providerId?: string;
    matricule?: string;
    fullName: string;
    phone: string;
    email?: string;
    accountType: IdentityVerificationRecord['accountType'];
    province: string;
    commune: string;
    addressExact?: string;
    idDocType: IdentityDocumentType;
    idDocPhotoUrl: string;
    diplomaDocUrl?: string;
    diplomaAutoVerified?: boolean;
    authenticity?: DocumentAuthenticityResult;
  }) =>
    request<{ record: IdentityVerificationRecord }>('/api/identity-verifications/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  employeeLogin: (accessCode: string, password: string) =>
    request<{ token: string; session: EmployeeSessionProfile }>('/api/employee/login', {
      method: 'POST',
      body: JSON.stringify({ accessCode, password }),
    }),

  employeeLogout: (reason?: string) =>
    request<{ ok: boolean }>('/api/employee/logout', {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  getEmployeeWorkspace: () =>
    request<{
      session: EmployeeSessionProfile;
      post: Partial<StaffPostRecord>;
      myReports: HierarchyReportRecord[];
      inboxReports: HierarchyReportRecord[];
      cityExperts: ExpertProfile[];
      accountantFinances: {
        recentPayments: Array<Partial<SubscriptionPayment>>;
        employeePayouts: EmployeePaymentRecord[];
      } | null;
      marketingData: {
        ads: Array<Partial<BillboardAd>>;
      } | null;
      receptionistData: {
        recentCalls: CallTraceEntry[];
        recentMessages: ContactMessageRecord[];
      } | null;
      identityQueue: IdentityVerificationRecord[];
      mySalaryPayments: EmployeePaymentRecord[];
    }>('/api/employee/workspace'),

  logEmployeeActivity: (actionType: EmployeeActivityLog['actionType'], detail: string) =>
    request<{ ok: boolean }>('/api/employee/activity', {
      method: 'POST',
      body: JSON.stringify({ actionType, detail }),
    }).catch(() => ({ ok: false })),

  reportEmployeeSecurityBreach: (attemptedAction: string) =>
    request<{ error: string; alertSentToPatron: boolean }>('/api/employee/security-breach', {
      method: 'POST',
      body: JSON.stringify({ attemptedAction }),
    }),

  submitEmployeeReport: (payload: {
    title: string;
    summary: string;
    metrics?: HierarchyReportRecord['metrics'];
    photoProofDataUrl?: string;
  }) =>
    request<{ report: HierarchyReportRecord }>('/api/employee/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  consolidateEmployeeReports: (payload: {
    title: string;
    summary: string;
    reportIds: string[];
  }) =>
    request<{ report: HierarchyReportRecord }>('/api/employee/reports/consolidate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  publishMarketingAd: (payload: { title: string; description?: string; photoDataUrl: string }) =>
    request<{ ad: BillboardAd }>('/api/employee/marketing/ad', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  employeeDecideIdentity: (
    id: string,
    decision: 'VALIDE' | 'REFUSE' | 'NOUVELLE_PHOTO_DEMANDEE',
    reason?: string
  ) =>
    request<{ record: IdentityVerificationRecord }>(
      `/api/employee/identity-verifications/${encodeURIComponent(id)}/decision`,
      { method: 'POST', body: JSON.stringify({ decision, reason }) }
    ),

  adminHierarchyOverview: () =>
    request<{
      posts: StaffPostRecord[];
      dossiers: EmployeeDossier[];
      accessCodes: PostAccessCodeRecord[];
      activityLogs: EmployeeActivityLog[];
      reports: HierarchyReportRecord[];
      payments: EmployeePaymentRecord[];
      identityVerifications: IdentityVerificationRecord[];
      delegatedAuth: PatronDelegatedAuth;
      securityAlerts: PatronSecurityAlert[];
    }>('/api/admin/hierarchy/overview'),

  adminCreateStaffPost: (payload: {
    title: string;
    roleCode: StaffRoleCode;
    scope: StaffPostScope;
    cityOrCountry: string;
    salaryCdf: number;
    description: string;
    slotsCount: number;
  }) =>
    request<{ post: StaffPostRecord; posts: StaffPostRecord[] }>('/api/admin/hierarchy/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateStaffPost: (
    id: string,
    payload: Partial<Pick<StaffPostRecord, 'title' | 'scope' | 'cityOrCountry' | 'salaryCdf' | 'description' | 'slotsCount' | 'status'>>
  ) =>
    request<{ post: StaffPostRecord; posts: StaffPostRecord[] }>(
      `/api/admin/hierarchy/posts/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),

  adminDeleteStaffPost: (id: string) =>
    request<{ ok: boolean; posts: StaffPostRecord[] }>(
      `/api/admin/hierarchy/posts/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  adminHireEmployee: (payload: {
    postId: string;
    fullName: string;
    phone?: string;
    addressCommune: string;
    idDocumentDataUrl: string;
    cvFileDataUrl: string;
    cvFileName: string;
    educationLevel: string;
    careerDocsDataUrl?: string;
    careerDocsName?: string;
    bankAccountNumber?: string;
    password: string;
  }) =>
    request<{
      dossier: EmployeeDossier;
      post: StaffPostRecord;
      accessCode: PostAccessCodeRecord;
      generatedCodePlain: string;
    }>('/api/admin/hierarchy/hire', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminRevokeAccessCode: (id: string, reason?: string) =>
    request<{
      accessCode: PostAccessCodeRecord;
      accessCodes: PostAccessCodeRecord[];
      posts: StaffPostRecord[];
    }>(`/api/admin/hierarchy/access-codes/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  adminRotateAccessCode: (payload: { postId: string; dossierId: string; password: string }) =>
    request<{
      accessCode: PostAccessCodeRecord;
      accessCodes: PostAccessCodeRecord[];
      posts: StaffPostRecord[];
    }>('/api/admin/hierarchy/access-codes/rotate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminPayEmployee: (payload: {
    dossierId: string;
    amountCdf: number;
    amountUsd?: number;
    paymentDate: string;
    motif: string;
    mode: 'Mobile Money' | 'Banque';
    proofOrReference: string;
  }) =>
    request<{ payment: EmployeePaymentRecord; payments: EmployeePaymentRecord[] }>(
      '/api/admin/hierarchy/payments',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  adminDecideHierarchyReport: (id: string, decision: 'VALIDE_PATRON' | 'REJETE_PATRON', feedback?: string) =>
    request<{ report: HierarchyReportRecord; reports: HierarchyReportRecord[] }>(
      `/api/admin/hierarchy/reports/${encodeURIComponent(id)}/decision`,
      { method: 'POST', body: JSON.stringify({ decision, feedback }) }
    ),

  adminUpdateDelegatedAuth: (patch: Partial<PatronDelegatedAuth>) =>
    request<{ delegatedAuth: PatronDelegatedAuth }>('/api/admin/hierarchy/delegated-auth', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  adminDecideIdentityVerification: (
    id: string,
    decision: 'VALIDE' | 'REFUSE' | 'NOUVELLE_PHOTO_DEMANDEE',
    reason?: string
  ) =>
    request<{ record: IdentityVerificationRecord; identityVerifications: IdentityVerificationRecord[] }>(
      `/api/admin/hierarchy/identity-verifications/${encodeURIComponent(id)}/decision`,
      { method: 'POST', body: JSON.stringify({ decision, reason }) }
    ),

  adminAckSecurityAlert: (id: string) =>
    request<{ ok: boolean; securityAlerts: PatronSecurityAlert[] }>(
      `/api/admin/hierarchy/security-alerts/${encodeURIComponent(id)}/ack`,
      { method: 'POST' }
    ),

  // =========================================================================
  // CIEL OUVERT : MARCHÉ PROGRAMMABLE, 4 FORMULES, RESERVATION=VENDEUR, STOCK, CODE+FACTURE
  // =========================================================================
  getCielOuvertAccess: () =>
    request<{
      closed: boolean;
      open: boolean;
      enabled: boolean;
      mode: 'OUVERT' | 'PROGRAMME' | 'FERME';
      marketWindow: CielOuvertMarketWindow;
      usdToCdf: number;
    }>('/api/ciel-ouvert/access'),

  getCielOuvertState: () =>
    request<{
      closed?: boolean;
      message?: string;
      schedule: CielOuvertScheduleConfig;
      marketWindow: CielOuvertMarketWindow;
      formulas: CielOuvertFormulaConfig[];
      tables: CielOuvertTableRecord[];
      myTables: CielOuvertTableRecord[];
      liveSessions: CielOuvertLiveSessionSummary[];
      myOrders: CielOuvertOrderRecord[];
      sellerOrders: CielOuvertOrderRecord[];
      usdToCdf: number;
    }>('/api/ciel-ouvert/state'),

  adminUpdateCielOuvertSchedule: (payload: Partial<CielOuvertScheduleConfig>) =>
    bossCielOuvertMutation<{
      schedule: CielOuvertScheduleConfig;
      marketWindow: CielOuvertMarketWindow;
      formulas: CielOuvertFormulaConfig[];
      firestoreConfirmed?: boolean;
      confirmedAtIso?: string;
    }>('/api/admin/ciel-ouvert/schedule', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminToggleCielOuvert: (enabled?: boolean, mode?: 'OUVERT' | 'PROGRAMME' | 'FERME') =>
    bossCielOuvertMutation<{
      schedule: CielOuvertScheduleConfig;
      marketWindow: CielOuvertMarketWindow;
      formulas: CielOuvertFormulaConfig[];
      usdToCdf?: number;
      firestoreConfirmed?: boolean;
      confirmedAtIso?: string;
    }>('/api/admin/ciel-ouvert/toggle', {
      method: 'POST',
      body: JSON.stringify(mode ? { enabled, mode } : { enabled }),
    }),

  adminCreateMemberFree: (payload: {
    name: string;
    phone?: string;
    email?: string;
    province?: string;
    commune?: string;
    targetRole: 'CLIENT' | 'VENDEUR';
    formulaId?: CielOuvertFormulaId;
    durationDays?: number;
    tableNumber?: string;
    photoUrl?: string;
    voterCardRef?: string;
    secretCode?: string;
    profession?: string;
  }) =>
    request<{
      user: UserAccount;
      provider: ExpertProfile | null;
      table: CielOuvertTableRecord | null;
      newCode: string;
    }>('/api/admin/ciel-ouvert/create-member', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminAssignCielOuvertTable: (payload: {
    identifier: string;
    formulaId: CielOuvertFormulaId;
    durationDays?: number;
    targetRole?: 'CLIENT' | 'VENDEUR' | 'EXPERT' | 'FOURNISSEUR' | 'ENTREPRISE';
    tableNumber?: string;
    voterCardRef?: string;
  }) =>
    request<{
      user: UserAccount;
      provider: ExpertProfile | null;
      table: CielOuvertTableRecord;
    }>('/api/admin/ciel-ouvert/assign-table', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  reserveCielOuvertTable: async (payload: {
    sellerName: string;
    sellerPhone: string;
    province: string;
    commune: string;
    voterCardRef: string;
    sellerPhotoUrl: string;
    photoFileName?: string;
    formulaId: CielOuvertFormulaId;
    durationDays?: number;
    operator?: string;
    transactionRef?: string;
    profession?: string;
    conditionsAccepted: boolean;
  }) => {
    const res = await request<{
      token?: string;
      user: UserAccount;
      provider: ExpertProfile;
      table: CielOuvertTableRecord;
    }>('/api/ciel-ouvert/reserve-table', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.token && res.user.role !== 'ADMIN') {
      setAuthToken(res.token);
    }
    return res;
  },

  addCielOuvertMedia: (tableId: string, payload: { type: 'PHOTO' | 'VIDEO'; url: string; title?: string; fileName?: string }) =>
    request<{ table: CielOuvertTableRecord }>(`/api/ciel-ouvert/tables/${encodeURIComponent(tableId)}/media`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  addCielOuvertProduct: (
    tableId: string,
    payload: { name: string; priceCdf: number; stockQuantity?: number | null; description?: string; photoUrl?: string }
  ) =>
    request<{ product: CielOuvertProduct; table: CielOuvertTableRecord }>(
      `/api/ciel-ouvert/tables/${encodeURIComponent(tableId)}/products`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  updateCielOuvertProduct: (
    tableId: string,
    productId: string,
    payload: { name?: string; priceCdf?: number; stockQuantity?: number | null; description?: string }
  ) =>
    request<{ product: CielOuvertProduct; table: CielOuvertTableRecord }>(
      `/api/ciel-ouvert/tables/${encodeURIComponent(tableId)}/products/${encodeURIComponent(productId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),

  deleteCielOuvertProduct: (tableId: string, productId: string) =>
    request<{ table: CielOuvertTableRecord }>(
      `/api/ciel-ouvert/tables/${encodeURIComponent(tableId)}/products/${encodeURIComponent(productId)}`,
      { method: 'DELETE' }
    ),

  startCielOuvertLive: (tableId: string, title?: string) =>
    request<{ table: CielOuvertTableRecord; summary: CielOuvertLiveSessionSummary }>(
      `/api/ciel-ouvert/tables/${encodeURIComponent(tableId)}/live/start`,
      { method: 'POST', body: JSON.stringify({ title }) }
    ),

  getLiveKitToken: (tableId: string) =>
    request<{ url: string; token: string; isBroadcaster: boolean }>(
      `/api/ciel-ouvert/tables/${encodeURIComponent(tableId)}/livekit-token`,
      { method: 'POST' }
    ),

  stopCielOuvertLive: (tableId: string) =>
    request<{ table: CielOuvertTableRecord }>(
      `/api/ciel-ouvert/tables/${encodeURIComponent(tableId)}/live/stop`,
      { method: 'POST' }
    ),

  placeCielOuvertOrder: (payload: {
    tableId: string;
    productId: string;
    quantity: number;
    buyerName?: string;
    buyerPhone?: string;
    operator?: string;
    transactionRef?: string;
  }) =>
    request<{
      order: CielOuvertOrderRecord;
      invoice: InvoiceRecord;
      table: CielOuvertTableRecord;
      stockSummary: string;
    }>('/api/ciel-ouvert/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyCielOuvertPickupCode: (code: string) =>
    request<{
      valid: boolean;
      alreadyUsed?: boolean;
      status: string;
      message: string;
      order?: CielOuvertOrderRecord;
    }>('/api/ciel-ouvert/verify-code', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  adminValidateCielOuvertTablePayment: (
    tableId: string,
    payload: {
      decision: 'VALIDER' | 'REFUSER';
      transactionRef?: string;
      note?: string;
    }
  ) =>
    request<{
      ok: boolean;
      table: CielOuvertTableRecord;
      decision: 'VALIDER' | 'REFUSER';
      validationSource?: 'ADMIN_MANUAL';
    }>(`/api/admin/ciel-ouvert/tables/${encodeURIComponent(tableId)}/validate-payment`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminValidateCielOuvertOrderPayment: (
    orderId: string,
    payload: {
      decision: 'VALIDER' | 'REFUSER';
      transactionRef?: string;
      note?: string;
    }
  ) =>
    request<{
      ok: boolean;
      order: CielOuvertOrderRecord;
      decision: 'VALIDER' | 'REFUSER';
      validationSource?: 'ADMIN_MANUAL';
    }>(`/api/admin/ciel-ouvert/orders/${encodeURIComponent(orderId)}/validate-payment`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // ========================
  // PARTIE 1 : CHAT NAYO.PRO INTÉGRÉ + DOUBLE GARDIEN + 3 COUPS
  // ========================
  chatAssistant: (payload: { message: string; visitorId?: string; firstName?: string }) =>
    request<{
      ok: boolean;
      reply: string;
      category?: string;
      understood?: boolean;
      needsWhatsappFollowup?: boolean;
      whatsappUrl?: string;
      detectedFirstName?: string;
      strikeCount?: number;
      blocked?: boolean;
    }>('/api/chat/assistant', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminGetChatReports: () =>
    request<{
      ok: boolean;
      summary21h: {
        scheduledHour: string;
        generatedAt: string;
        totalConversationsToday: number;
        totalConversationsAll: number;
        signalementsToday: number;
        handoffCount: number;
        misunderstoodCount: number;
        topQuestions: Array<{ question: string; count: number }>;
        advantages: string[];
        disadvantages: string[];
        remarksToFix: Array<{ id: string; question: string; userName: string; createdAt: string }>;
      };
      remarquesClients: ChatRemarqueClient[];
      signalements: ChatSignalement[];
      blockedIdentities: Array<{
        key: string;
        strikes: number;
        blocked: boolean;
        blockedAt?: string;
        reason?: string;
        userName?: string;
        userEmail?: string;
      }>;
    }>('/api/admin/chat-reports'),
  adminUnblockChatIdentity: (key: string) =>
    request<{ ok: boolean }>('/api/admin/chat-reports/unblock', {
      method: 'POST',
      body: JSON.stringify({ key }),
    }),

  // ========================
  // PARTIE 2 : COMMERCE MONDIAL & ESCROW 80% / 20%
  // ========================
  commerceDeliveryPartners: () =>
    request<{
      ok: boolean;
      partners: Array<{ id: string; name: string; coverage: string; delay: string; type: string; badge: string }>;
      ratesFromUsd: Record<string, number>;
    }>('/api/commerce/delivery-partners'),
  commerceCatalog: (params?: { q?: string; country?: string; category?: string; verifiedOnly?: boolean; maxPrice?: number }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.country) sp.set('country', params.country);
    if (params?.category) sp.set('category', params.category);
    if (params?.verifiedOnly) sp.set('verifiedOnly', 'true');
    if (params?.maxPrice) sp.set('maxPrice', String(params.maxPrice));
    const qs = sp.toString();
    return request<{
      ok: boolean;
      products: Array<CommerceProduct & { isTopSeller?: boolean }>;
      ratesFromUsd: Record<string, number>;
    }>(`/api/commerce/catalog${qs ? `?${qs}` : ''}`);
  },
  commerceMyProducts: () =>
    request<{
      ok: boolean;
      products: CommerceProduct[];
      sellerRating: number;
      canPublish: boolean;
      verified: boolean;
      blockedLowRating: boolean;
      disputeLosses: number;
    }>('/api/commerce/my-products'),
  commerceCreateProduct: (payload: {
    name: string;
    description: string;
    category: string;
    priceUsd: number;
    stock: number;
    country: string;
    city: string;
    weightKg: number;
    deliveryDelay: string;
    photos: string[];
  }) =>
    request<{ ok: boolean; product: CommerceProduct; message: string }>('/api/commerce/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  commerceUpdateProduct: (id: string, payload: Partial<CommerceProduct>) =>
    request<{ ok: boolean; product: CommerceProduct }>(`/api/commerce/products/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  commerceDeleteProduct: (id: string) =>
    request<{ ok: boolean }>(`/api/commerce/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  commerceCreateOrder: (payload: { productId: string; quantity: number; shippingAddress: string }) =>
    request<{ ok: boolean; order: CommerceOrder; message: string }>('/api/commerce/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  commerceMyOrders: () =>
    request<{
      ok: boolean;
      purchases: Array<CommerceOrder & { overdue48h?: boolean }>;
      sales: Array<CommerceOrder & { overdue48h?: boolean }>;
      wallet: { balanceUsd: number; pendingWithdrawUsd: number; totalEarnedUsd: number; salesCount: number };
      disputes: CommerceDispute[];
    }>('/api/commerce/orders/mine'),
  commerceShipOrder: (id: string, payload: { carrier: string; trackingNumber: string; shippedAt?: string }) =>
    request<{ ok: boolean; order: CommerceOrder }>(`/api/commerce/orders/${encodeURIComponent(id)}/ship`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  commerceUpdateOrderStatus: (id: string, status: CommerceOrderStatus) =>
    request<{ ok: boolean; order: CommerceOrder }>(`/api/commerce/orders/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),
  commerceConfirmReceipt: (id: string) =>
    request<{ ok: boolean; order: CommerceOrder; message: string }>(
      `/api/commerce/orders/${encodeURIComponent(id)}/confirm-receipt`,
      { method: 'POST' }
    ),
  commerceOpenDispute: (
    id: string,
    payload: { reason: CommerceDispute['reason']; explanation: string; photoDataUrl?: string }
  ) =>
    request<{ ok: boolean; dispute: CommerceDispute; message: string }>(
      `/api/commerce/orders/${encodeURIComponent(id)}/dispute`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  commerceReviewOrder: (id: string, payload: { rating: number; comment: string }) =>
    request<{ ok: boolean; review: CommerceReview; newSellerRating: number }>(
      `/api/commerce/orders/${encodeURIComponent(id)}/review`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  commerceWithdrawWallet: (amountUsd: number) =>
    request<{
      ok: boolean;
      wallet: { balanceUsd: number; pendingWithdrawUsd: number; totalEarnedUsd: number; salesCount: number };
      message: string;
    }>('/api/commerce/wallet/withdraw', {
      method: 'POST',
      body: JSON.stringify({ amountUsd }),
    }),
  commerceRegister: (payload: {
    roleCategory: 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE' | 'EXPERT';
    name: string;
    email: string;
    phone: string;
    country: string;
    city: string;
    password: string;
    confirmPassword: string;
    conditionsAccepted: boolean;
  }) =>
    request<{
      ok: boolean;
      email: string;
      roleCategory: string;
      matricule: string;
      emailSent: boolean;
      message: string;
    }>('/api/commerce/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  commerceVerifyEmail: (payload: { email: string; code: string }) =>
    request<{ ok: boolean; message: string }>('/api/commerce/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  commerceSubmitKyc: (payload: { idRectoDataUrl: string; selfieWithIdDataUrl: string; address: string }) =>
    request<{ ok: boolean; kyc: { status: string; submittedAt: string; address: string }; message: string }>(
      '/api/commerce/kyc/submit',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  commerceMyKyc: () =>
    request<{
      ok: boolean;
      verified: boolean;
      kyc: { status: 'EN_COURS' | 'VALIDE' | 'REFUSE'; address: string; adminNote?: string; submittedAt: string; reviewedAt?: string } | null;
    }>('/api/commerce/kyc/mine'),
  commerceTranslate: (text: string, targetLang: 'fr' | 'en' | 'ln' | 'tr') =>
    request<{ ok: boolean; translated: string; targetLang: string }>('/api/commerce/translate', {
      method: 'POST',
      body: JSON.stringify({ text, targetLang }),
    }),
  adminCommerceOverview: () =>
    request<{
      ok: boolean;
      products: CommerceProduct[];
      orders: CommerceOrder[];
      disputes: CommerceDispute[];
      kycList?: Array<{
        userId: string;
        userName: string;
        userEmail: string;
        roleCategory: string;
        country: string;
        city: string;
        address: string;
        status: 'EN_COURS' | 'VALIDE' | 'REFUSE';
        submittedAt: string;
        reviewedAt?: string;
        adminNote?: string;
        hasPhotos: boolean;
      }>;
      nayoCommissionTotalUsd: number;
    }>('/api/admin/commerce/overview'),
  adminCommerceKycDecision: (userId: string, payload: { decision: 'VALIDE' | 'REFUSE'; adminNote?: string }) =>
    request<{ ok: boolean }>(`/api/admin/commerce/kyc/${encodeURIComponent(userId)}/decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminCommerceSetProductStatus: (id: string, status: 'ONLINE' | 'PAUSED' | 'REJECTED') =>
    request<{ ok: boolean; product: CommerceProduct }>(
      `/api/admin/commerce/products/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) }
    ),
  adminCommerceResolveDispute: (
    id: string,
    payload: { decision: 'REFUND_BUYER' | 'RELEASE_SELLER'; adminNote?: string }
  ) =>
    request<{ ok: boolean; dispute: CommerceDispute }>(
      `/api/admin/commerce/disputes/${encodeURIComponent(id)}/resolve`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  // RÈGLE 19 : Registre des versions et points de restauration du code (Boss uniquement)
  adminGetCodeVersions: () =>
    request<CodeVersionsOverviewResponse>('/api/admin/code-versions'),
  adminCreateCodeCheckpoint: (payload: {
    versionId: string;
    label: string;
    status: 'stable' | 'en_test' | 'remplacee';
    rulesIncluded: string;
    rulesRange?: string[];
    summary: string;
    filesAffected: string[];
    notes?: string;
  }) =>
    request<{ ok: boolean; entry: CodeVersionEntryDto; registry: CodeVersionRegistryDto }>(
      '/api/admin/code-versions/checkpoint',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  adminGetCodeVersionDiff: (versionId: string) =>
    request<CodeVersionDiffResponse>(
      `/api/admin/code-versions/${encodeURIComponent(versionId)}/diff`
    ),
  adminUpdateCodeVersionStatus: (
    versionId: string,
    status: 'stable' | 'en_test' | 'remplacee'
  ) =>
    request<{ ok: boolean; entry: CodeVersionEntryDto; registry: CodeVersionRegistryDto }>(
      `/api/admin/code-versions/${encodeURIComponent(versionId)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) }
    ),
  adminRollbackCodeVersion: (
    versionId: string,
    payload: { confirmRollback: boolean; acknowledgedDiffHash: string }
  ) =>
    request<{
      ok: boolean;
      restoredVersionId: string;
      restoredFilesCount: number;
      removedAddedFilesCount: number;
      dataDirectoryUntouched: boolean;
      preDataBackup: { id: string; filename: string; verified: boolean; createdAt: string };
    }>(`/api/admin/code-versions/${encodeURIComponent(versionId)}/rollback`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // RÈGLE 22 : Protection des fichiers, documents privés & corbeille récupérable
  adminGetFilesOverview: () =>
    request<{
      ok: boolean;
      fileTrash: FileTrashRecord[];
      fileMetadata: FileMetadataRecord[];
      audit: {
        adsTotal: number;
        cloudinaryAdsCount: number;
        serverMediaCount: number;
        privateServerFilesCount: number;
        materialsCount: number;
        avatarsCount: number;
        kycDocsCount: number;
        paymentProofsCount: number;
        quoteOrChatAttachments: number;
        noAutoDeletion: boolean;
        privateDocsNoPublicLink: boolean;
      };
    }>('/api/admin/files/overview'),

  adminDepositPrivateFile: (payload: {
    title: string;
    fileName: string;
    contentBase64: string;
    sourceCategory?: FileSourceCategory;
    isTest?: boolean;
  }) =>
    request<{ ok: boolean; item: FileMetadataRecord }>('/api/admin/files/private-deposit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminTrashFile: (payload: {
    originalDocId: string;
    fileName: string;
    title?: string;
    originalSource?: FileSourceCategory;
    storageProvider?: FileStorageProvider;
    storagePathOrUrl?: string;
    mimeType?: string;
    sizeBytes?: number;
    sha256?: string;
    isPrivate?: boolean;
    reason?: string;
    isTest?: boolean;
  }) =>
    request<{ ok: boolean; trashItem: FileTrashRecord; fileTrash: FileTrashRecord[]; fileMetadata: FileMetadataRecord[] }>(
      '/api/admin/files/trash',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  adminRestoreTrashFile: (trashId: string) =>
    request<{ ok: boolean; restoredItem: FileTrashRecord; fileTrash: FileTrashRecord[]; fileMetadata: FileMetadataRecord[] }>(
      `/api/admin/files/trash/${encodeURIComponent(trashId)}/restore`,
      { method: 'POST' }
    ),

  adminPermanentDeleteTrashFile: (trashId: string, payload: { confirmPermanent: true; confirmFileName: string }) =>
    request<{ ok: boolean; permanentlyDeletedId: string; fileTrash: FileTrashRecord[]; fileMetadata: FileMetadataRecord[] }>(
      `/api/admin/files/trash/${encodeURIComponent(trashId)}/permanent`,
      { method: 'DELETE', body: JSON.stringify(payload) }
    ),

  adminFetchPrivateFileBlob: async (fileId: string): Promise<Blob> => {
    const token = memoryClientPreviewToken || memoryAuthToken;
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`/api/admin/files/private/${encodeURIComponent(fileId)}/content`, { headers });
    if (!res.ok) {
      throw new Error(`Accès refusé au document privé (${res.status}).`);
    }
    return await res.blob();
  },

  adminAuditGhosts: (params?: {
    pageSize?: number;
    usersPageToken?: string;
    utilisateursPageToken?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.pageSize != null) qs.set('pageSize', String(params.pageSize));
    if (params?.usersPageToken !== undefined) qs.set('usersPageToken', params.usersPageToken);
    if (params?.utilisateursPageToken !== undefined) qs.set('utilisateursPageToken', params.utilisateursPageToken);
    const query = qs.toString();
    return request<GhostAuditResponse>(`/api/admin/audit-ghosts${query ? `?${query}` : ''}`);
  },

  adminRepairGhosts: (payload?: {
    dryRun?: boolean;
    actions?: GhostRepairActionId[];
  }) =>
    request<GhostRepairResponse>('/api/admin/repair-ghosts', {
      method: 'POST',
      body: JSON.stringify({
        dryRun: payload?.dryRun !== false,
        ...(payload?.actions ? { actions: payload.actions } : {}),
      }),
    }),

  adminRepairGhostsGo3: (payload?: {
    dryRun?: boolean;
    confirmGo3Execution?: boolean;
    actions?: GhostGo3ActionId[];
  }) =>
    request<GhostGo3Response>('/api/admin/repair-ghosts/go3', {
      method: 'POST',
      body: JSON.stringify({
        dryRun: payload?.dryRun !== false,
        ...(payload?.confirmGo3Execution === true ? { confirmGo3Execution: true } : {}),
        ...(payload?.actions ? { actions: payload.actions } : {}),
      }),
    }),

  getPublicR32Settings: () =>
    request<{
      ok: boolean;
      bundle: R32SettingsBundle;
      serverTimeIso: string;
      kinshasaTime: string;
    }>('/api/public/r32-settings'),

  getAdminR32Settings: () =>
    bossCielOuvertMutation<{
      ok: boolean;
      bundle: R32SettingsBundle;
      serverTimeIso: string;
      kinshasaTime: string;
    }>('/api/admin/r32-settings', { method: 'GET' }, false),

  updateR32Setting: (key: R32SettingKey, payload: Record<string, unknown>) =>
    bossCielOuvertMutation<{
      ok: boolean;
      settingKey: R32SettingKey;
      setting: Record<string, unknown>;
      bundle: R32SettingsBundle;
      firestoreConfirmed: boolean;
      confirmedAtIso: string;
      kinshasaTime: string;
      auditEntry?: R32AuditJournalEntry;
      logs?: AdminLogEntry[];
    }>(`/api/admin/r32-settings/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  seedMissingR32Settings: () =>
    bossCielOuvertMutation<{
      ok: boolean;
      seededKeys: string[];
      skippedExistingKeys: string[];
      bundle: R32SettingsBundle;
      firestoreConfirmed: boolean;
      kinshasaTime: string;
    }>('/api/admin/r32-settings/seed-missing', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  getR32AuditJournal: (limit = 120) =>
    bossCielOuvertMutation<{
      ok: boolean;
      entries: R32AuditJournalEntry[];
      source: string;
    }>(`/api/admin/r32-audit-log?limit=${Math.max(10, Math.min(200, limit))}`, { method: 'GET' }, false),

  logR32ClientEvent: (payload: {
    settingKey: string;
    settingLabel: string;
    firestorePath: string;
    oldValue: string;
    newValue: string;
  }) =>
    bossCielOuvertMutation<{
      ok: boolean;
      firestoreConfirmed: boolean;
      confirmedAtIso?: string;
      kinshasaTime?: string;
      auditEntry?: R32AuditJournalEntry;
    }>(
      '/api/admin/r32-audit-log/client-event',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      false
    ),
};

export type GhostGo3ActionId =
  | 'GO3_1_DELETE_TEST_BOSS_CL0021'
  | 'GO3_2_DELETE_TESTS_CL0001'
  | 'GO3_3_MERGE_MULUMBA'
  | 'GO3_4_DELETE_SEED_UTILISATEURS';

export interface GhostGo3Operation {
  action: GhostGo3ActionId;
  opType:
    | 'DELETE_DOC'
    | 'DELETE_INDEX_IF_OWNED'
    | 'CREATE_DOC_COPY'
    | 'REPOINT_INDEX'
    | 'KEEP_PROTECTED'
    | 'SKIP_ABSENT'
    | 'SKIP_ALREADY_OK'
    | 'BLOCKED';
  path: string;
  precondition: string;
  detail: string;
  targetOwnerId?: string | null;
}

export interface MulumbaReferenceCheckItem {
  collection: string;
  label: string;
  docsScanned: number;
  truncated: boolean;
  oldIdHits: string[];
  keepIdHits: string[];
  error?: string;
}

export interface GhostGo3VerificationItem {
  label: string;
  path: string;
  exists: boolean;
  matricule: string | null;
  ownerUserId: string | null;
  status: 'OK' | 'WARNING' | 'MISSING';
}

export interface GhostGo3Response {
  ok: boolean;
  mode: 'dry-run' | 'executed';
  databaseId: string;
  executionLockedReason: string | null;
  snapshotId: string | null;
  snapshotWritten: boolean;
  executedAt: string;
  readsCount: number;
  summary: {
    plannedDeletes: number;
    plannedCopies: number;
    plannedRepoints: number;
    appliedWrites: number;
    skippedOrProtected: number;
    blocked: number;
  };
  operations: GhostGo3Operation[];
  verification: GhostGo3VerificationItem[];
  mulumbaPlan: {
    keepId: string;
    removeId: string;
    rationale: string;
    keepUsersExists: boolean;
    keepUtilisateursExists: boolean;
    removeUsersExists: boolean;
    removeUtilisateursExists: boolean;
    matricule: string;
    maskedPhone: string;
    copiedAuthFields: string[];
    phIndexPath: string | null;
    phOwnerBefore: string | null;
    phAction: 'KEEP_ON_TARGET' | 'REPOINT_TO_KEEP' | 'MISSING' | 'CONFLICT_OTHER';
    mtIndexPaths: Array<{
      path: string;
      ownerBefore: string | null;
      action: 'CREATE_IF_ABSENT' | 'KEEP_ON_TARGET' | 'REPOINT_TO_KEEP' | 'CONFLICT_OTHER';
    }>;
    references: MulumbaReferenceCheckItem[];
    hasBlockingOldIdRefs: boolean;
  } | null;
  seedSummary: {
    expectedSeedCount: number;
    presentInUtilisateursCount: number;
    absentInUtilisateursCount: number;
    publicCollectionsProtected: readonly string[];
    antiReinjectionActive: boolean;
    antiReinjectionTargets: readonly string[];
    seedIds: readonly string[];
  } | null;
  error?: string;
}

export type GhostRepairActionId = 'ACTION_1_JEREMIE_PH' | 'ACTION_2_MAGUY_CL0009';

export interface GhostRepairOperation {
  action: GhostRepairActionId;
  opType: 'CREATE_IF_ABSENT' | 'UPDATE_MATRICULE' | 'SKIP_ALREADY_OK' | 'BLOCKED';
  path: string;
  precondition: string;
  detail: string;
  before?: Record<string, string | boolean | null>;
  after?: Record<string, string | boolean | null>;
}

export interface GhostRepairVerificationItem {
  label: string;
  path: string;
  exists: boolean;
  matricule: string | null;
  ownerUserId: string | null;
  status: 'OK' | 'WARNING' | 'MISSING';
}

export interface GhostRepairResponse {
  ok: boolean;
  mode: 'dry-run' | 'executed';
  databaseId: string;
  snapshotId: string | null;
  snapshotWritten: boolean;
  executedAt: string;
  readsCount: number;
  summary: {
    plannedWrites: number;
    appliedWrites: number;
    skippedOk: number;
    blocked: number;
  };
  operations: GhostRepairOperation[];
  verification: GhostRepairVerificationItem[];
  pendingRegistry: ReadonlyArray<{
    group: string;
    label: string;
    userIds: readonly string[];
    keepUserId?: string;
    removeUserId?: string;
    status: 'EN_ATTENTE_GO';
  }>;
  error?: string;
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

export interface GhostAuditResponse {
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

export type CodeSnapshotStateDto =
  | 'accessible_ici'
  | 'archive_atelier_non_accessible'
  | 'inexistant';

export interface CodeVersionEntryDto {
  versionId: string;
  label: string;
  createdAt: string;
  status: 'stable' | 'en_test' | 'remplacee';
  rulesIncluded: string;
  rulesRange: string[];
  summary: string;
  filesAffected: string[];
  archivedInWorkspace: boolean;
  snapshotAvailable: boolean;
  snapshotAccessibleOnThisServer: boolean;
  snapshotState: CodeSnapshotStateDto;
  snapshotDir: string | null;
  fileCount: number;
  manifestSha256: string | null;
  createdBy: string;
  notes?: string;
}

export interface CodeVersionRegistryDto {
  schemaVersion: number;
  updatedAt: string;
  currentStableVersionId: string | null;
  latestVersionId: string | null;
  honestHistoryNote: string;
  versions: CodeVersionEntryDto[];
}

export interface CodeVersionsOverviewResponse {
  ok: boolean;
  registry: CodeVersionRegistryDto;
  environment: {
    workspaceWritable: boolean;
    canCreateRestorePointHere: boolean;
    cannotCreateReason: string | null;
    gitInstalled: boolean;
    gitRepoPresent: boolean;
    gitStatus: 'absent' | 'lecture_seule_deploiement' | 'local_editable';
    gitHeadRef: string | null;
    restorePointsDirExists: boolean;
    archivedSnapshotsCount: number;
    accessibleSnapshotsCount: number;
    registryFileExists: boolean;
    registrySource: 'fichier_disque' | 'manifeste_embarque';
    mechanisms: Array<{
      name: string;
      available: boolean;
      badgeLabel: string;
      badgeTone: 'ok' | 'warn' | 'muted';
      scope: string;
      honestLimit: string;
    }>;
  };
}

export interface CodeVersionDiffResponse {
  targetVersionId: string;
  targetLabel: string;
  targetCreatedAt: string;
  targetStatus: 'stable' | 'en_test' | 'remplacee';
  snapshotAvailable: boolean;
  diffHash: string;
  comparedAt: string;
  addedSinceTarget: string[];
  modifiedSinceTarget: string[];
  removedSinceTarget: string[];
  totalChangedFiles: number;
  versionsAddedAfterTarget: Array<{
    versionId: string;
    label: string;
    createdAt: string;
    rulesIncluded: string;
    status: 'stable' | 'en_test' | 'remplacee';
  }>;
  dataProtectionGuarantee: string;
}

export async function uploadMediaToCloudinary(
  file: File,
  kind: 'image' | 'video' = 'image',
  _opts?: { folder?: string }
): Promise<{ url: string }> {
  const mimeType = file.type || (kind === 'video' ? 'video/mp4' : 'image/jpeg');
  if (kind === 'image') {
    try {
      const signed = await api.signClientAvatarCloudinaryUpload({
        fileName: file.name || 'photo.jpg',
        mimeType,
        totalBytes: file.size,
      });
      const url = await api.uploadFileToCloudinarySignedUrl({
        signed,
        file,
        fileName: file.name || 'photo.jpg',
      });
      return { url };
    } catch {
      // Fallback to billboard Cloudinary signer if signed as Admin
    }
  }
  const signed = await api.adminSignCloudinaryMediaUpload({
    fileName: file.name || (kind === 'video' ? 'video.mp4' : 'photo.jpg'),
    mimeType,
    totalBytes: file.size,
    kind: kind === 'video' ? 'VIDEO' : 'PHOTO',
  });
  const url = await api.uploadFileToCloudinarySignedUrl({
    signed,
    file,
    fileName: file.name || (kind === 'video' ? 'video.mp4' : 'photo.jpg'),
  });
  return { url };
}
