import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BOSS_EMAIL, BOSS_UID, isBossEmail, isSamePhoneNumber } from '../shared/boss.ts';
import {
  isForbiddenDefaultDatabaseId,
  isForbiddenFirebaseProjectId,
} from '../shared/databaseProtectionRule23.ts';
import {
  BRAND_INFO,
  INITIAL_ADMIN_LOGS,
  INITIAL_APPLICATIONS,
  INITIAL_BILLBOARD_ADS,
  INITIAL_CONVERSATIONS,
  INITIAL_DEPARTMENTS,
  INITIAL_ESPACE_POSTS,
  INITIAL_FEATURED_MARKET_ITEMS,
  INITIAL_INVOICES,
  INITIAL_JOBS,
  INITIAL_MATERIALS,
  INITIAL_PARTNERS,
  INITIAL_PAYMENTS,
  INITIAL_PORTFOLIO,
  INITIAL_PROVIDERS,
  INITIAL_QUOTES,
  INITIAL_REPORTS,
  INITIAL_REVIEWS,
  INITIAL_SITE_SETTINGS,
  INITIAL_SUBSCRIPTION_CONFIG,
  INITIAL_TRACEABILITY_JOURNAL,
  INITIAL_USERS,
  INITIAL_WAITING_DEMANDS,
  SUSPECT_KEYWORDS,
  isExpertVerifiedStrict,
} from '../src/data/kinshasaData.ts';
import { DEFAULT_EXCHANGE_RATES, WORLD_CURRENCIES, convertFromCdf, normalizePhoneDigits } from '../src/lib/currencyMath.ts';
import { resolveAdVisualImage } from '../src/lib/mediaUpload.ts';
import {
  computeSafeBackupSummary,
  mergeArrayLosslessById,
  mergeConfigObjectLossless,
  type SafeRestoreVerificationResult,
} from '../src/lib/safeBackupUtils.ts';
import type {
  AdminDailySeriesPoint,
  AdminLogEntry,
  AdminNotificationItem,
  AdminSecurityAlerts,
  AssistantMetrics,
  BillboardAd,
  BlockedAttemptRecord,
  CallTraceEntry,
  ContactMessageRecord,
  ConversationThread,
  CvActivityLog,
  DepartmentItem,
  EspacePost,
  ExchangeRates,
  ExpertProfile,
  InvoiceRecord,
  JobApplication,
  JobOffer,
  MachineryItem,
  MachineryRental,
  MarketingPoster,
  MaterialItem,
  MaterialOrder,
  PaiementRecu,
  PartnerItem,
  PartnerStatus,
  PaymentNumberEntry,
  PlatformStats,
  PortfolioEntry,
  ProblemRequest,
  QuoteRequest,
  ReclamationRecord,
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
  StaffPostRecord,
  EmployeeDossier,
  PostAccessCodeRecord,
  EmployeeActivityLog,
  HierarchyReportRecord,
  EmployeePaymentRecord,
  IdentityVerificationRecord,
  PatronDelegatedAuth,
  PatronSecurityAlert,
  CielOuvertFormulaId,
  CielOuvertFormulaLimits,
  CielOuvertFormulaConfig,
  CielOuvertScheduleConfig,
  CielOuvertMarketWindow,
  CielOuvertTableRecord,
  CielOuvertOrderRecord,
  CountryRestrictionStatus,
  ChatRemarqueClient,
  ChatSignalement,
  CommerceProduct,
  CommerceOrder,
  CommerceDispute,
  CommerceReview,
  FileMetadataRecord,
  FileTrashRecord,
} from '../src/types.ts';

export interface StoredPostAccessCode extends PostAccessCodeRecord {
  passwordHash: string;
}

export interface StoredUser extends UserAccount {
  passwordHash: string;
  secretCodeHash?: string;
  secretCodeEnc?: string;
  sessionVersion?: number;
}

export interface MatriculeCounters {
  CL: number;
  EX: number;
  VD: number;
  FO: number;
  EN: number;
  JB: number;
  CV: number;
  DEV: number;
  FAC: number;
  SOS: number;
  TRC: number;
  DEM: number;
  CMD: number;
  LOC: number;
  TBL: number;
  COCMD: number;
  COFAC: number;
}

export type MatriculePrefix = keyof MatriculeCounters;

export interface AdminIpSecurityRecord {
  failures: number;
  lockedUntil: number;
  bannedUntil: number;
  updatedAt: number;
}

export interface PendingPhoneFixRecord {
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
}

export interface DatabaseState {
  adminCredentialHash: string | null;
  adminCredentialOverriddenAt?: string | null;
  adminPinHash: string | null;
  adminEmailOverride: string | null;
  adminPhoneOverride?: string | null;
  adminIpSecurity?: Record<string, AdminIpSecurityRecord>;
  revokedAdminJtis?: Array<{ jti: string; exp: number }>;
  blockedPhones: string[];
  blockedAttempts: BlockedAttemptRecord[];
  pendingPhoneFixes?: PendingPhoneFixRecord[];
  paymentNumbers?: PaymentNumberEntry[];
  bibliothequeLivres?: any[];
  bibliothequeAuteurs?: any[];
  bibliothequeAchats?: any[];
  matriculeCounters: MatriculeCounters;
  users: StoredUser[];
  departments: DepartmentItem[];
  providers: ExpertProfile[];
  materials: MaterialItem[];
  materialOrders: MaterialOrder[];
  machineryFleet: MachineryItem[];
  machineryRentals: MachineryRental[];
  marketingPosters: MarketingPoster[];
  quotes: QuoteRequest[];
  invoices: InvoiceRecord[];
  reviews: Review[];
  reports: ReportItem[];
  payments: SubscriptionPayment[];
  paiementsRecus: PaiementRecu[];
  reclamations: ReclamationRecord[];
  mergeArchives?: Array<{
    id: string;
    createdAt: string;
    createdBy: string;
    matricules: string[];
    masterUserId: string;
    masterProviderId: string;
    archivedProviderIds: string[];
    snapshot: {
      users: StoredUser[];
      providers: ExpertProfile[];
      linkedCounts: Record<string, number>;
    };
    restoredAt?: string;
  }>;
  jobs: JobOffer[];
  applications: JobApplication[];
  portfolio: PortfolioEntry[];
  adminLogs: AdminLogEntry[];
  billboardAds: BillboardAd[];
  deletedBillboardAdIds?: string[];
  deletedUserIds?: string[];
  partners: PartnerItem[];
  problemRequests: ProblemRequest[];
  contactMessages: ContactMessageRecord[];
  adminNotifications: AdminNotificationItem[];
  registrationDrafts: RegistrationDraft[];
  conversations: ConversationThread[];
  espacePosts: EspacePost[];
  waitingDemands: WaitingDemand[];
  urgentBroadcasts: UrgentBroadcast[];
  traceabilityJournal: TraceabilityEntry[];
  callLogs: CallTraceEntry[];
  sosAlerts: SosAlert[];
  cvLogs: CvActivityLog[];
  assistantMetrics: AssistantMetrics;
  subscriptionConfig: SubscriptionConfig;
  siteSettings: SiteSettings;
  exchangeRates: ExchangeRates;
  visitorStats: { total: number; dailyLog: Record<string, number> };
  broadcasts: Array<{ id: string; message: string; sender: string; createdAt: string }>;
  staffPosts: StaffPostRecord[];
  employeeDossiers: EmployeeDossier[];
  postAccessCodes: StoredPostAccessCode[];
  employeeActivityLogs: EmployeeActivityLog[];
  hierarchyReports: HierarchyReportRecord[];
  employeePayments: EmployeePaymentRecord[];
  identityVerifications: IdentityVerificationRecord[];
  patronDelegatedAuth: PatronDelegatedAuth;
  patronSecurityAlerts: PatronSecurityAlert[];
  cielOuvertSchedule: CielOuvertScheduleConfig;
  cielOuvertTables: CielOuvertTableRecord[];
  cielOuvertOrders: CielOuvertOrderRecord[];
  countryRestrictions?: Record<string, CountryRestrictionStatus>;
  boss2faRecoveryQuestion?: string;
  boss2faRecoveryAnswerHash?: string | null;
  bossKnownDevices?: Array<{
    ip: string;
    country: string;
    uaHash: string;
    deviceLabel: string;
    firstSeen: string;
    lastSeen: string;
  }>;
  bossRealtimeAlerts?: Array<{
    id: string;
    type: 'BOSS_5_FAILED' | 'ADMIN_URL_ATTACK' | 'UNAUTHORIZED_MODIFICATION' | 'BOSS_NEW_DEVICE' | 'COORDINATED_ATTACK' | 'RECOVERY_FAILED';
    severity: 'HIGH' | 'CRITICAL' | 'INFO';
    title: string;
    message: string;
    country: string;
    ip: string;
    device: string;
    blocked: boolean;
    channels: { email: string; whatsapp: string; sms: string };
    createdAt: string;
  }>;
  bossSettings?: {
    resendApiKey?: string;
    resendApiKeyEnc?: string;
    resendFromEmail?: string;
    updatedAt?: string;
    updatedBy?: string;
  };
  remarquesClients?: ChatRemarqueClient[];
  chatSignalements?: ChatSignalement[];
  chatBlockedIdentities?: Record<string, { strikes: number; blocked: boolean; blockedAt?: string; reason?: string; userName?: string; userEmail?: string }>;
  commerceProducts?: CommerceProduct[];
  commerceOrders?: CommerceOrder[];
  commerceDisputes?: CommerceDispute[];
  commerceReviews?: CommerceReview[];
  commerceWallets?: Record<string, { balanceUsd: number; pendingWithdrawUsd: number; totalEarnedUsd: number; salesCount: number }>;
  sellerDisputeLosses?: Record<string, number>;
  nayoCommissionTotalUsd?: number;
  fileMetadata?: FileMetadataRecord[];
  fileTrash?: FileTrashRecord[];
}

export const INITIAL_STAFF_POSTS: StaffPostRecord[] = [
  {
    id: 'vp-dga',
    title: 'Directeur Adjoint / DGA',
    roleCode: 'DIRECTEUR_ADJOINT',
    hierarchyLevel: 2,
    scope: 'NATIONAL',
    cityOrCountry: 'Kinshasa HQ',
    salaryCdf: 2500000,
    description: 'Supervise les Directeurs Nationaux & Internationaux et valide les missions sans accès bancaire Patron ni code du site.',
    slotsCount: 1,
    status: 'VIDE',
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'vp-sec',
    title: 'Secrétaire Générale',
    roleCode: 'SECRETAIRE_GENERALE',
    hierarchyLevel: 3,
    scope: 'NATIONAL',
    cityOrCountry: 'Kinshasa HQ',
    salaryCdf: 1800000,
    description: 'Reçoit tous les rapports journaliers, les regroupe en 1 seul Rapport Journalier clair pour le Patron.',
    slotsCount: 1,
    status: 'VIDE',
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'vp-int',
    title: 'Directeur International',
    roleCode: 'DIRECTEUR_INTERNATIONAL',
    hierarchyLevel: 4,
    scope: 'INTERNATIONAL',
    cityOrCountry: 'Congo Brazzaville / Angola / France / Belgique / USA',
    salaryCdf: 2200000,
    description: 'Gère la croissance et les délégués NAYOPRO à l’international hors RDC.',
    slotsCount: 1,
    status: 'VIDE',
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'vp-nat',
    title: 'Directeur National RDC',
    roleCode: 'DIRECTEUR_NATIONAL_RDC',
    hierarchyLevel: 5,
    scope: 'NATIONAL',
    cityOrCountry: '26 Provinces RDC',
    salaryCdf: 2100000,
    description: 'Supervise les Directeurs Provinciaux sur les 26 provinces de la RDC.',
    slotsCount: 1,
    status: 'VIDE',
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'vp-prov-kat',
    title: 'Directeur Provincial Haut-Katanga',
    roleCode: 'DIRECTEUR_PROVINCIAL',
    hierarchyLevel: 6,
    scope: 'PROVINCIAL',
    cityOrCountry: 'Haut-Katanga',
    salaryCdf: 1500000,
    description: 'Coordone les Délégués Commerciaux et opérations de la province.',
    slotsCount: 1,
    status: 'VIDE',
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'vp-1',
    title: 'Délégué Commercial Lubumbashi',
    roleCode: 'DELEGUE_COMMERCIAL',
    hierarchyLevel: 7,
    scope: 'VILLE',
    cityOrCountry: 'Lubumbashi',
    salaryCdf: 1100000,
    description: 'Vend les abonnements, suit les experts de Lubumbashi et envoie le rapport journalier.',
    slotsCount: 1,
    status: 'VIDE',
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'vp-2',
    title: 'Délégué Commercial Goma',
    roleCode: 'DELEGUE_COMMERCIAL',
    hierarchyLevel: 7,
    scope: 'VILLE',
    cityOrCountry: 'Goma',
    salaryCdf: 1100000,
    description: 'Vend les abonnements, suit les experts de Goma et envoie le rapport journalier.',
    slotsCount: 1,
    status: 'VIDE',
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'vp-3',
    title: 'Délégué Commercial Matadi',
    roleCode: 'DELEGUE_COMMERCIAL',
    hierarchyLevel: 7,
    scope: 'VILLE',
    cityOrCountry: 'Matadi',
    salaryCdf: 1050000,
    description: 'Vend les abonnements, suit les experts de Matadi et envoie le rapport journalier.',
    slotsCount: 1,
    status: 'VIDE',
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'vp-comp',
    title: 'Comptable / Financier Kinshasa HQ',
    roleCode: 'COMPTABLE_FINANCIER',
    hierarchyLevel: 8,
    scope: 'VILLE',
    cityOrCountry: 'Kinshasa HQ',
    salaryCdf: 1600000,
    description: 'Suit uniquement les entrées/sorties et preuves financières, envoie le rapport financier chaque soir à la Secrétaire.',
    slotsCount: 1,
    status: 'VIDE',
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'vp-4',
    title: 'Chargé de Marketing',
    roleCode: 'MARKETING',
    hierarchyLevel: 9,
    scope: 'VILLE',
    cityOrCountry: 'Kinshasa HQ',
    salaryCdf: 950000,
    description: 'Publie les affiches/publicités panneau, suit les vues et envoie le rapport marketing.',
    slotsCount: 1,
    status: 'VIDE',
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'vp-6',
    title: 'Réceptionniste 2',
    roleCode: 'RECEPTIONNISTE',
    hierarchyLevel: 9,
    scope: 'VILLE',
    cityOrCountry: 'Kinshasa Accueil',
    salaryCdf: 750000,
    description: 'Enregistre les visiteurs, appels entrants et clients au centre.',
    slotsCount: 2,
    status: 'VIDE',
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'vp-ter',
    title: 'Agent de Terrain',
    roleCode: 'AGENT_TERRAIN',
    hierarchyLevel: 9,
    scope: 'VILLE',
    cityOrCountry: 'Kinshasa Terrain',
    salaryCdf: 700000,
    description: 'Accomplit les missions terrain quotidiennes avec preuve photo et envoi au Délégué.',
    slotsCount: 5,
    status: 'VIDE',
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-01-10T08:00:00.000Z',
  },
];

const INITIAL_MACHINERY_FLEET: MachineryItem[] = [
  {
    id: 'eng-grue-01',
    name: 'Grue Mobile 25 Tonnes',
    category: 'Grue',
    pricePerDayCdf: 850000,
    pricePerHourCdf: 120000,
    province: 'Kinshasa',
    commune: 'Limete',
    status: 'DISPO',
    description: 'Grue mobile de chantier avec grutier certifié pour levage lourd.',
    operatorIncluded: true,
    createdAt: '2026-02-01T08:00:00.000Z',
  },
  {
    id: 'eng-beton-01',
    name: 'Bétonnière Professionnelle 350L',
    category: 'Bétonnière',
    pricePerDayCdf: 95000,
    pricePerHourCdf: 18000,
    province: 'Kinshasa',
    commune: 'Gombe',
    status: 'DISPO',
    description: 'Bétonnière thermique haute capacité pour dalles, fondations et chantiers BTP.',
    operatorIncluded: false,
    createdAt: '2026-02-01T08:00:00.000Z',
  },
  {
    id: 'eng-benne-01',
    name: 'Camion Benne 20 Tonnes',
    category: 'Camion Benne',
    pricePerDayCdf: 420000,
    pricePerHourCdf: 65000,
    province: 'Kinshasa',
    commune: 'Ngaliema',
    status: 'DISPO',
    description: 'Transport de sable, caillasse, gravier et évacuation de chantier avec chauffeur.',
    operatorIncluded: true,
    createdAt: '2026-02-01T08:00:00.000Z',
  },
  {
    id: 'eng-tract-01',
    name: 'Tracteur & Chargeuse de Chantier',
    category: 'Tracteur',
    pricePerDayCdf: 520000,
    pricePerHourCdf: 80000,
    province: 'Kinshasa',
    commune: 'Mont Ngafula',
    status: 'DISPO',
    description: 'Terrassement, nivellement et déblaiement de terrain avec opérateur.',
    operatorIncluded: true,
    createdAt: '2026-02-01T08:00:00.000Z',
  },
  {
    id: 'eng-grp-01',
    name: 'Groupe Électrogène Insonorisé 60 kVA',
    category: 'Groupe Électrogène',
    pricePerDayCdf: 260000,
    pricePerHourCdf: 40000,
    province: 'Kinshasa',
    commune: 'Kintambo',
    status: 'DISPO',
    description: 'Alimentation continue chantier, événementiel ou entreprise.',
    operatorIncluded: false,
    createdAt: '2026-02-01T08:00:00.000Z',
  },
];

export const ADMIN_SUPPORT_PHONE = process.env.ADMIN_PHONE?.trim() || BRAND_INFO.phoneDisplay;
export const CLIENT_PREVIEW_USER_ID = 'usr-client-preview-admin';
const previewStoreContext = new AsyncLocalStorage<DatabaseState>();

const SEED_DATA_DIR = path.resolve(process.cwd(), 'data');

function resolveWritableDataDir(): string {
  const explicit = process.env.NAYOPRO_DATA_DIR?.trim();
  if (explicit) {
    return path.resolve(explicit);
  }
  const isServerless = Boolean(
    process.env.VERCEL || process.env.NOW_REGION || process.env.AWS_LAMBDA_FUNCTION_NAME
  );
  if (!isServerless) {
    try {
      if (!fs.existsSync(SEED_DATA_DIR)) {
        fs.mkdirSync(SEED_DATA_DIR, { recursive: true });
      }
      fs.accessSync(SEED_DATA_DIR, fs.constants.W_OK);
      return SEED_DATA_DIR;
    } catch {
      // Fallback vers /tmp si le répertoire est en lecture seule
    }
  }
  const tmpDir = '/tmp/nayopro-data';
  try {
    if (!fs.existsSync(tmpDir)) {
      fs.mkdirSync(tmpDir, { recursive: true });
    }
    for (const fileName of ['nayopro-db.json', 'nayopro-db.backup.json', '.admin-vault.key']) {
      const srcPath = path.join(SEED_DATA_DIR, fileName);
      const dstPath = path.join(tmpDir, fileName);
      if (!fs.existsSync(dstPath) && fs.existsSync(srcPath)) {
        fs.copyFileSync(srcPath, dstPath);
      }
    }
  } catch {
    // Ignore copy errors in restricted environments
  }
  return tmpDir;
}

export const DATA_DIR = resolveWritableDataDir();
const DB_PATH = path.join(DATA_DIR, 'nayopro-db.json');
const VAULT_KEY_PATH = path.join(DATA_DIR, '.admin-vault.key');
const SEED_VAULT_KEY_PATH = path.join(SEED_DATA_DIR, '.admin-vault.key');
const LEGACY_VAULT_FALLBACK_KEY = crypto.createHash('sha256').update('nayopro-admin-vault-2026').digest();

function readExistingLocalVaultKey(): Buffer | null {
  for (const keyPath of [VAULT_KEY_PATH, SEED_VAULT_KEY_PATH]) {
    try {
      if (fs.existsSync(keyPath)) {
        const hex = fs.readFileSync(keyPath, 'utf8').trim();
        if (/^[0-9a-f]{64}$/i.test(hex)) {
          return Buffer.from(hex, 'hex');
        }
      }
    } catch {
      // ignore read failure and fall back cleanly
    }
  }
  return null;
}

function deriveServerlessFallbackVaultKey(): Buffer {
  const seedParts = [
    'nayopro-serverless-vault-v1',
    process.env.ADMIN_CODE_KEY?.trim() || '',
    process.env.SESSION_SECRET?.trim() || '',
    process.env.ADMIN_PASSCODE?.trim() || '',
    process.env.ADMIN_PHONE?.trim() || '',
    process.env.VERCEL_PROJECT_ID?.trim() || '',
    process.env.VERCEL_GIT_REPO_ID?.trim() || '',
    process.env.VERCEL_ORG_ID?.trim() || '',
    process.env.FIREBASE_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
    '24h-session-consistency',
  ];
  return crypto.createHash('sha256').update(seedParts.join('|')).digest();
}

function readOrCreateLocalVaultKey(): Buffer {
  const existing = readExistingLocalVaultKey();
  if (existing) return existing;
  const isServerless = Boolean(
    process.env.VERCEL || process.env.NOW_REGION || process.env.AWS_LAMBDA_FUNCTION_NAME
  );
  // En environnement serverless multi-conteneurs, ne jamais générer de clé aléatoire par conteneur
  // afin que tous les conteneurs partagent exactement la même clé de vérification de session.
  const generated = isServerless ? deriveServerlessFallbackVaultKey() : crypto.randomBytes(32);
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(VAULT_KEY_PATH, generated.toString('hex'), { encoding: 'utf8', mode: 0o600 });
  } catch {
    // ignore write failure in read-only test scenarios
  }
  return generated;
}

let cachedLocalVaultKey: Buffer | null = null;

export function getPrimaryVaultKey(): Buffer {
  const explicitKey = process.env.ADMIN_CODE_KEY?.trim();
  if (explicitKey) {
    return crypto.createHash('sha256').update(explicitKey).digest();
  }
  const sessionSecret = process.env.SESSION_SECRET?.trim();
  if (sessionSecret) {
    return crypto.createHash('sha256').update(sessionSecret).digest();
  }
  if (!cachedLocalVaultKey) {
    cachedLocalVaultKey = readOrCreateLocalVaultKey();
  }
  return cachedLocalVaultKey;
}

function getCandidateDecryptionKeys(): Buffer[] {
  const candidates: Buffer[] = [getPrimaryVaultKey()];
  const sessionSecret = process.env.SESSION_SECRET?.trim();
  if (sessionSecret) {
    candidates.push(crypto.createHash('sha256').update(sessionSecret).digest());
  }
  const localKey = readExistingLocalVaultKey();
  if (localKey) {
    candidates.push(localKey);
  }
  // Compatibilité en lecture seule pour les secretCodeEnc chiffrés avant le lot 2.1
  candidates.push(LEGACY_VAULT_FALLBACK_KEY);

  const unique: Buffer[] = [];
  const seen = new Set<string>();
  for (const key of candidates) {
    const hex = key.toString('hex');
    if (!seen.has(hex)) {
      seen.add(hex);
      unique.push(key);
    }
  }
  return unique;
}

export function encryptSecretCode(code: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getPrimaryVaultKey(), iv);
  const encrypted = Buffer.concat([cipher.update(code, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecretCodeWithMeta(enc?: string): { plain?: string; usedLegacyKey: boolean } {
  if (!enc) return { usedLegacyKey: false };
  const parts = enc.split(':');
  if (parts.length !== 3) return { usedLegacyKey: false };
  const [ivHex, tagHex, dataHex] = parts;
  let iv: Buffer;
  let tag: Buffer;
  let data: Buffer;
  try {
    iv = Buffer.from(ivHex, 'hex');
    tag = Buffer.from(tagHex, 'hex');
    data = Buffer.from(dataHex, 'hex');
  } catch {
    return { usedLegacyKey: false };
  }
  const legacyHex = LEGACY_VAULT_FALLBACK_KEY.toString('hex');
  for (const key of getCandidateDecryptionKeys()) {
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const plain = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
      return { plain, usedLegacyKey: key.toString('hex') === legacyHex };
    } catch {
      // Try next compatible key
    }
  }
  return { usedLegacyKey: false };
}

export function decryptSecretCode(enc?: string): string | undefined {
  return decryptSecretCodeWithMeta(enc).plain;
}

export function stripUnsafeKeys<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUnsafeKeys(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = stripUnsafeKeys(v);
    }
    return out as T;
  }
  return value;
}

export function detectSuspectWords(text: string): string[] {
  const normalized = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const matched: string[] = [];
  for (const kw of SUSPECT_KEYWORDS) {
    const cleanKw = kw
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (normalized.includes(cleanKw) && !matched.includes(kw)) {
      matched.push(kw);
    }
  }
  return matched;
}

export function formatMatricule(prefix: MatriculePrefix, seq: number): string {
  return `NAYO-${prefix}-${String(seq).padStart(4, '0')}`;
}

export const CIEL_OUVERT_FORMULA_DEFS: Record<CielOuvertFormulaId, Omit<CielOuvertFormulaConfig, 'priceUsd' | 'priceCdf'>> = {
  '2H': {
    id: '2H',
    label: 'Formule 2 Heures (Découverte)',
    shortLabel: '2H · Découverte',
    subtitle: '5 photos · 1 vidéo · Live max 2h',
    maxPhotos: 5,
    maxVideos: 1,
    maxLiveMinutes: 120,
    isMultiDayCapable: false,
  },
  '6H': {
    id: '6H',
    label: 'Formule 6 Heures (Demi-journée)',
    shortLabel: '6H · Demi-journée',
    subtitle: '15 photos · 3 vidéos · Live max 6h',
    maxPhotos: 15,
    maxVideos: 3,
    maxLiveMinutes: 360,
    isMultiDayCapable: false,
  },
  '10H': {
    id: '10H',
    label: 'Formule 10 Heures (Grande journée)',
    shortLabel: '10H · Grande journée',
    subtitle: '25 photos · 6 vidéos · Live max 10h',
    maxPhotos: 25,
    maxVideos: 6,
    maxLiveMinutes: 600,
    isMultiDayCapable: false,
  },
  '24H': {
    id: '24H',
    label: 'Formule 24H Programmée (Multi-jours)',
    shortLabel: '24H · Journée programmée',
    subtitle: '40 photos · 10 vidéos · Live du début à la fin programmée (× nb jours)',
    maxPhotos: 40,
    maxVideos: 10,
    maxLiveMinutes: 1440,
    isMultiDayCapable: true,
  },
};

export const DEFAULT_CIEL_OUVERT_PRICES_USD: Record<CielOuvertFormulaId, number> = {
  '2H': 5,
  '6H': 12,
  '10H': 20,
  '24H': 35,
};

export function getCurrencyRateToCdf(
  currencyCode: string,
  exchangeRates?: Partial<ExchangeRates> | null
): number {
  const code = String(currencyCode || 'USD').trim().toUpperCase();
  if (code === 'CDF') return 1;
  if (code === 'USD') return Number(exchangeRates?.usdToCdf) || DEFAULT_EXCHANGE_RATES.usdToCdf;
  if (code === 'EUR') return Number(exchangeRates?.eurToCdf) || DEFAULT_EXCHANGE_RATES.eurToCdf;
  const meta = WORLD_CURRENCIES.find((c) => c.code.toUpperCase() === code);
  return meta?.defaultRateToCdf || Number(exchangeRates?.usdToCdf) || DEFAULT_EXCHANGE_RATES.usdToCdf;
}

export function convertCurrencyAmountToUsd(
  amount: number,
  currencyCode: string,
  exchangeRates?: Partial<ExchangeRates> | null
): number {
  const code = String(currencyCode || 'USD').trim().toUpperCase();
  const safeAmount = Math.max(0, Number(amount) || 0);
  if (code === 'USD') return Math.round(safeAmount * 100) / 100;
  const usdToCdf = Number(exchangeRates?.usdToCdf) || DEFAULT_EXCHANGE_RATES.usdToCdf;
  const sourceRateToCdf = getCurrencyRateToCdf(code, exchangeRates);
  const amountCdf = safeAmount * sourceRateToCdf;
  return Math.round((amountCdf / usdToCdf) * 100) / 100;
}

export function getEffectiveCielOuvertFormulaDef(
  schedule: Partial<CielOuvertScheduleConfig> | null | undefined,
  formulaId: CielOuvertFormulaId
): Omit<CielOuvertFormulaConfig, 'priceUsd' | 'priceCdf'> {
  const base = CIEL_OUVERT_FORMULA_DEFS[formulaId];
  const custom = schedule?.formulaLimits?.[formulaId];
  const maxPhotos = Math.max(1, Math.min(500, Math.round(Number(custom?.maxPhotos ?? base.maxPhotos) || base.maxPhotos)));
  const maxVideos = Math.max(0, Math.min(100, Math.round(Number(custom?.maxVideos ?? base.maxVideos) ?? base.maxVideos)));
  const rawLive = custom?.maxLiveMinutes !== undefined ? Number(custom.maxLiveMinutes) : base.maxLiveMinutes;
  const maxLiveMinutes = Number.isFinite(rawLive)
    ? Math.max(0, Math.min(10080, Math.round(rawLive)))
    : base.maxLiveMinutes;
  const liveAllowed =
    custom?.liveAllowed !== undefined
      ? Boolean(custom.liveAllowed) && maxLiveMinutes > 0
      : maxLiveMinutes > 0;
  const effectiveLiveMinutes = liveAllowed ? maxLiveMinutes : 0;
  const globalBanner = (schedule?.bannerText || '').trim();
  const bannerIncluded =
    custom?.bannerIncluded !== undefined
      ? Boolean(custom.bannerIncluded)
      : globalBanner.length > 0;
  const bannerLabel = bannerIncluded
    ? ((custom?.bannerLabel || '').trim() || globalBanner || 'MARCHÉ CIEL OUVERT - EN DIRECT')
    : '';
  const globalCommission = Number.isFinite(Number(schedule?.commissionPercent))
    ? Math.max(0, Math.min(50, Math.round(Number(schedule?.commissionPercent) * 100) / 100))
    : 0;
  const commissionPercent =
    custom?.commissionPercent !== undefined && Number.isFinite(Number(custom.commissionPercent))
      ? Math.max(0, Math.min(50, Math.round(Number(custom.commissionPercent) * 100) / 100))
      : globalCommission;
  const hoursRounded = Math.round((effectiveLiveMinutes / 60) * 10) / 10;
  const liveLabel = !liveAllowed
    ? 'Live non inclus'
    : effectiveLiveMinutes % 60 === 0
      ? `Live ${hoursRounded}h`
      : `Live ${effectiveLiveMinutes} min`;
  const durationLabel =
    formulaId === '2H' ? '2 h' : formulaId === '6H' ? '6 h' : formulaId === '10H' ? '10 h' : '24 h';
  return {
    ...base,
    durationLabel,
    maxPhotos,
    maxVideos,
    maxLiveMinutes: effectiveLiveMinutes,
    liveAllowed,
    bannerIncluded,
    bannerLabel,
    commissionPercent,
    subtitle: `${maxPhotos} photo${maxPhotos > 1 ? 's' : ''} · ${maxVideos} vidéo${maxVideos > 1 ? 's' : ''} · ${liveLabel}`,
  };
}

export function getDefaultCielOuvertLimits(): Record<CielOuvertFormulaId, CielOuvertFormulaLimits> {
  return {
    '2H': {
      maxPhotos: CIEL_OUVERT_FORMULA_DEFS['2H'].maxPhotos,
      maxVideos: CIEL_OUVERT_FORMULA_DEFS['2H'].maxVideos,
      maxLiveMinutes: CIEL_OUVERT_FORMULA_DEFS['2H'].maxLiveMinutes,
    },
    '6H': {
      maxPhotos: CIEL_OUVERT_FORMULA_DEFS['6H'].maxPhotos,
      maxVideos: CIEL_OUVERT_FORMULA_DEFS['6H'].maxVideos,
      maxLiveMinutes: CIEL_OUVERT_FORMULA_DEFS['6H'].maxLiveMinutes,
    },
    '10H': {
      maxPhotos: CIEL_OUVERT_FORMULA_DEFS['10H'].maxPhotos,
      maxVideos: CIEL_OUVERT_FORMULA_DEFS['10H'].maxVideos,
      maxLiveMinutes: CIEL_OUVERT_FORMULA_DEFS['10H'].maxLiveMinutes,
    },
    '24H': {
      maxPhotos: CIEL_OUVERT_FORMULA_DEFS['24H'].maxPhotos,
      maxVideos: CIEL_OUVERT_FORMULA_DEFS['24H'].maxVideos,
      maxLiveMinutes: CIEL_OUVERT_FORMULA_DEFS['24H'].maxLiveMinutes,
    },
  };
}

export function getKinshasaTimeParts(nowMs = Date.now()): {
  dateIso: string;
  hour: number;
  minute: number;
  minutesOfDay: number;
  timeLabel: string;
} {
  // Kinshasa (WAT) = UTC+1 toute l'année
  const kinMs = nowMs + 3600 * 1000;
  const d = new Date(kinMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hour = d.getUTCHours();
  const minute = d.getUTCMinutes();
  const dateIso = `${year}-${month}-${day}`;
  const timeLabel = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return { dateIso, hour, minute, minutesOfDay: hour * 60 + minute, timeLabel };
}

function parseHhMmToMinutes(raw: string | undefined, fallbackMinutes: number, treatZeroAsEnd = false): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((raw || '').trim());
  if (!m) return fallbackMinutes;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 24 || min < 0 || min > 59) {
    return fallbackMinutes;
  }
  const total = h * 60 + min;
  if (treatZeroAsEnd && total === 0) return 24 * 60;
  return Math.min(24 * 60, total);
}

export function getDefaultCielOuvertSchedule(nowMs = Date.now()): CielOuvertScheduleConfig {
  const { dateIso } = getKinshasaTimeParts(nowMs);
  return {
    enabled: false,
    mode: 'FERME',
    dailyStartTime: '08:00',
    dailyEndTime: '22:00',
    startDateIso: dateIso,
    durationDays: 7,
    title: 'Grand Marché Ciel Ouvert NAYOpro',
    subtitle: 'Ventes en direct TikTok-Live, stock automatique & factures certifiées',
    bannerText: 'MARCHÉ CIEL OUVERT - EN DIRECT',
    commissionPercent: 0,
    priceCurrency: 'USD',
    formulaPriceCurrencies: { '2H': 'USD', '6H': 'USD', '10H': 'USD', '24H': 'USD' },
    formulaPrices: { ...DEFAULT_CIEL_OUVERT_PRICES_USD },
    formulaPricesUsd: { ...DEFAULT_CIEL_OUVERT_PRICES_USD },
    formulaLimits: getDefaultCielOuvertLimits(),
    updatedAt: new Date(nowMs).toISOString(),
  };
}

export function computeCielOuvertMarketWindow(
  schedule: CielOuvertScheduleConfig,
  nowMs = Date.now()
): CielOuvertMarketWindow {
  const kin = getKinshasaTimeParts(nowMs);
  const dailyStartTime = /^\d{2}:\d{2}$/.test(schedule.dailyStartTime || '') ? schedule.dailyStartTime : '08:00';
  const dailyEndTime = /^\d{2}:\d{2}$/.test(schedule.dailyEndTime || '') ? schedule.dailyEndTime : '22:00';
  const durationDays = Math.max(1, Math.min(30, Math.round(Number(schedule.durationDays) || 1)));
  const startDateIso = /^\d{4}-\d{2}-\d{2}$/.test(schedule.startDateIso || '')
    ? schedule.startDateIso
    : kin.dateIso;

  if (!schedule.enabled || schedule.mode === 'FERME') {
    return {
      isOpen: false,
      status: 'FERME',
      reason: 'Le Marché Ciel Ouvert est actuellement fermé par l’Administrateur.',
      kinshasaNowLabel: kin.timeLabel,
      kinshasaDateIso: kin.dateIso,
      dailyStartTime,
      dailyEndTime,
      durationDays,
      currentDayIndex: 0,
      remainingMinutesToday: 0,
    };
  }

  if (schedule.mode === 'OUVERT') {
    const startMin = parseHhMmToMinutes(dailyStartTime, 0, false);
    const endMin = parseHhMmToMinutes(dailyEndTime, 24 * 60, true);
    const spanMin = Math.max(60, endMin > startMin ? endMin - startMin : 24 * 60 - startMin);
    return {
      isOpen: true,
      status: 'OUVERT',
      reason: 'Marché Ciel Ouvert en direct maintenant.',
      kinshasaNowLabel: kin.timeLabel,
      kinshasaDateIso: kin.dateIso,
      dailyStartTime,
      dailyEndTime,
      durationDays,
      currentDayIndex: 1,
      remainingMinutesToday: spanMin,
      windowEndAtIso: new Date(nowMs + spanMin * 60000).toISOString(),
    };
  }

  // Mode PROGRAMME : respect strict des heures de début et de fin par jour (ex: 09:30 -> 22:00 ou 00:00) × durationDays
  const startDayMs = Date.parse(`${startDateIso}T00:00:00.000Z`);
  const todayMs = Date.parse(`${kin.dateIso}T00:00:00.000Z`);
  const dayDiff = Math.floor((todayMs - startDayMs) / 86400000);
  const startMin = parseHhMmToMinutes(dailyStartTime, 8 * 60, false);
  const endMin = parseHhMmToMinutes(dailyEndTime, 22 * 60, true);

  if (dayDiff < 0) {
    return {
      isOpen: false,
      status: 'PROGRAMME_ATTENTE',
      reason: `Ouverture programmée le ${startDateIso} de ${dailyStartTime} à ${dailyEndTime} (heure de Kinshasa).`,
      kinshasaNowLabel: kin.timeLabel,
      kinshasaDateIso: kin.dateIso,
      dailyStartTime,
      dailyEndTime,
      durationDays,
      currentDayIndex: 0,
      remainingMinutesToday: 0,
    };
  }
  if (dayDiff >= durationDays) {
    return {
      isOpen: false,
      status: 'FERME',
      reason: `Session programmée terminée (${durationDays} jour(s) écoulé(s)). La vérification des codes reste active.`,
      kinshasaNowLabel: kin.timeLabel,
      kinshasaDateIso: kin.dateIso,
      dailyStartTime,
      dailyEndTime,
      durationDays,
      currentDayIndex: durationDays,
      remainingMinutesToday: 0,
    };
  }

  const inWindow =
    endMin > startMin
      ? kin.minutesOfDay >= startMin && kin.minutesOfDay < endMin
      : kin.minutesOfDay >= startMin || kin.minutesOfDay < endMin;

  if (!inWindow) {
    return {
      isOpen: false,
      status: 'PROGRAMME_ATTENTE',
      reason: `Jour ${dayDiff + 1}/${durationDays} — Horaires programmés : ${dailyStartTime} à ${dailyEndTime} (Kinshasa, il est ${kin.timeLabel}).`,
      kinshasaNowLabel: kin.timeLabel,
      kinshasaDateIso: kin.dateIso,
      dailyStartTime,
      dailyEndTime,
      durationDays,
      currentDayIndex: dayDiff + 1,
      remainingMinutesToday: 0,
    };
  }

  const remainingMin =
    endMin > startMin
      ? Math.max(0, endMin - kin.minutesOfDay)
      : kin.minutesOfDay >= startMin
        ? 24 * 60 - kin.minutesOfDay + endMin
        : Math.max(0, endMin - kin.minutesOfDay);

  return {
    isOpen: true,
    status: 'PROGRAMME_EN_COURS',
    reason: `Jour ${dayDiff + 1}/${durationDays} en cours (${dailyStartTime} → ${dailyEndTime}, Kinshasa).`,
    kinshasaNowLabel: kin.timeLabel,
    kinshasaDateIso: kin.dateIso,
    dailyStartTime,
    dailyEndTime,
    durationDays,
    currentDayIndex: dayDiff + 1,
    remainingMinutesToday: remainingMin,
    windowEndAtIso: new Date(nowMs + remainingMin * 60000).toISOString(),
  };
}

export function getCielOuvertDailyWindowMinutes(schedule?: Partial<CielOuvertScheduleConfig> | null): number {
  const dailyStartTime = /^\d{2}:\d{2}$/.test(schedule?.dailyStartTime || '') ? schedule!.dailyStartTime! : '08:00';
  const dailyEndTime = /^\d{2}:\d{2}$/.test(schedule?.dailyEndTime || '') ? schedule!.dailyEndTime! : '22:00';
  const startMin = parseHhMmToMinutes(dailyStartTime, 8 * 60, false);
  const endMin = parseHhMmToMinutes(dailyEndTime, 22 * 60, true);
  if (endMin > startMin) return Math.max(60, endMin - startMin);
  if (endMin < startMin) return Math.max(60, 24 * 60 - startMin + endMin);
  return 24 * 60;
}

export function getCielOuvertFormulasList(
  schedule: CielOuvertScheduleConfig,
  usdToCdf = DEFAULT_EXCHANGE_RATES.usdToCdf
): CielOuvertFormulaConfig[] {
  const safeUsdToCdf = Number(usdToCdf) > 0 ? Number(usdToCdf) : DEFAULT_EXCHANGE_RATES.usdToCdf;
  const prices = schedule?.formulaPricesUsd || DEFAULT_CIEL_OUVERT_PRICES_USD;
  const fallbackCurrency = String(schedule?.priceCurrency || 'USD').trim().toUpperCase();
  const perFormulaCurrencies = schedule?.formulaPriceCurrencies;
  const sourcePrices = schedule?.formulaPrices;
  const durationDays = Math.max(1, Math.min(30, Math.round(Number(schedule?.durationDays) || 1)));
  return (['2H', '6H', '10H', '24H'] as CielOuvertFormulaId[]).map((id) => {
    const def = getEffectiveCielOuvertFormulaDef(schedule, id);
    const sourceCurrency = String(perFormulaCurrencies?.[id] || fallbackCurrency || 'USD').trim().toUpperCase();
    const rawSourcePrice =
      sourcePrices && Number.isFinite(Number(sourcePrices[id])) && Number(sourcePrices[id]) > 0
        ? Number(sourcePrices[id])
        : Math.max(0.01, Number(prices[id] ?? DEFAULT_CIEL_OUVERT_PRICES_USD[id]) || DEFAULT_CIEL_OUVERT_PRICES_USD[id]);
    let priceUsd: number;
    let priceCdf: number;
    if (sourceCurrency === 'CDF') {
      priceCdf = Math.round(rawSourcePrice);
      priceUsd = Math.round((priceCdf / safeUsdToCdf) * 100) / 100;
    } else if (sourceCurrency === 'USD') {
      priceUsd = Math.round(rawSourcePrice * 100) / 100;
      priceCdf = Math.round(priceUsd * safeUsdToCdf);
    } else {
      const rateToCdf = getCurrencyRateToCdf(sourceCurrency, { usdToCdf: safeUsdToCdf });
      priceCdf = Math.round(rawSourcePrice * rateToCdf);
      priceUsd = Math.round((priceCdf / safeUsdToCdf) * 100) / 100;
    }
    const baseHours = id === '2H' ? 2 : id === '6H' ? 6 : id === '10H' ? 10 : 24;
    if (id === '24H') {
      const startLabel = schedule?.dailyStartTime || '08:00';
      const endLabel = schedule?.dailyEndTime || '22:00';
      return {
        ...def,
        priceUsd,
        priceCdf,
        exchangeRateUsdToCdf: safeUsdToCdf,
        sourceCurrency,
        sourcePrice: rawSourcePrice,
        durationHours: baseHours,
        description: `Journée complète 24 h (horaires ${startLabel} → ${endLabel}, extensible sur ${durationDays} j) · ${def.maxPhotos} photos · ${def.maxVideos} vidéos`,
      };
    }
    return {
      ...def,
      priceUsd,
      priceCdf,
      exchangeRateUsdToCdf: safeUsdToCdf,
      sourceCurrency,
      sourcePrice: rawSourcePrice,
      durationHours: baseHours,
    };
  });
}

export function sanitizePublicCielOuvertTable(table: CielOuvertTableRecord): CielOuvertTableRecord {
  return {
    ...table,
    voterCardRef: table.voterCardRef ? 'VÉRIFIÉE' : '',
    sellerEmail: undefined,
  };
}

function collectUsedMatriculeNumbers(prefix: MatriculePrefix, store: DatabaseState): { maxSeq: number; usedSeqs: Set<number>; usedCodes: Set<string> } {
  const usedSeqs = new Set<number>();
  const usedCodes = new Set<string>();
  let maxSeq = 0;

  const inspect = (code?: string | null) => {
    if (!code) return;
    const norm = code.trim().toUpperCase();
    if (!norm) return;
    usedCodes.add(norm);
    const num = parseMatriculeNumber(norm, prefix);
    if (num > 0) {
      usedSeqs.add(num);
      if (num > maxSeq) maxSeq = num;
    }
  };

  for (const u of store.users || []) {
    inspect(u.matricule);
    inspect(u.jobMatricule);
  }
  for (const p of store.providers || []) {
    inspect(p.matricule);
  }
  for (const a of store.applications || []) {
    inspect(a.matricule);
  }
  for (const iv of store.identityVerifications || []) {
    inspect(iv.matricule);
  }
  for (const cmd of store.materialOrders || []) {
    inspect(cmd.orderNumber);
  }
  for (const loc of store.machineryRentals || []) {
    inspect(loc.rentalNumber);
  }
  for (const inv of store.invoices || []) {
    inspect(inv.invoiceNumber);
  }
  for (const sos of store.sosAlerts || []) {
    inspect(sos.sosNumber);
  }
  for (const trc of store.traceabilityJournal || []) {
    inspect(trc.traceNumber);
  }
  for (const reqItem of store.problemRequests || []) {
    inspect(reqItem.requestNumber);
  }
  return { maxSeq, usedSeqs, usedCodes };
}

export function canonicalMatriculeCompareKey(code?: string | null): string {
  const clean = String(code || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212\uFE63\uFF0D]/g, '-')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (!clean) return '';
  const match = /^(?:NAYO-)?([A-Z]{2,5})-0*(\d+)$/.exec(clean);
  if (match) {
    return `NAYO-${match[1]}-${Number(match[2])}`;
  }
  return clean;
}

export function generateNextMatricule(prefix: MatriculePrefix, targetDb?: DatabaseState, minFloorSeq = 0): string {
  const store = targetDb || activeDb();
  if (!store.matriculeCounters) {
    store.matriculeCounters = {
      CL: 0, EX: 0, VD: 0, FO: 0, EN: 0, JB: 0, CV: 0,
      DEV: 0, FAC: 0, SOS: 0, TRC: 0, DEM: 0, CMD: 0, LOC: 0, TBL: 0, COCMD: 0, COFAC: 0,
    };
  }
  const { maxSeq, usedSeqs, usedCodes } = collectUsedMatriculeNumbers(prefix, store);
  let seq = Math.max(store.matriculeCounters[prefix] || 0, maxSeq, minFloorSeq) + 1;
  while (usedSeqs.has(seq) || usedCodes.has(formatMatricule(prefix, seq))) {
    seq += 1;
  }
  store.matriculeCounters[prefix] = seq;
  return formatMatricule(prefix, seq);
}

function parseMatriculeNumber(code: string | undefined, prefix: MatriculePrefix): number {
  if (!code) return 0;
  const match = new RegExp(`^(?:NAYO-)?${prefix}-(\\d+)$`).exec(code.trim().toUpperCase());
  return match ? Number(match[1]) || 0 : 0;
}

const REMOTE_MATRICULE_COUNTER_KEYS: ReadonlySet<MatriculePrefix> = new Set([
  'CL', 'EX', 'VD', 'FO', 'EN', 'JB', 'CV',
]);

function readFirebaseClientConfigForStore(): { projectId: string; databaseId: string; apiKey: string } | null {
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

async function syncRemoteMatriculeCounter(
  prefix: MatriculePrefix,
  minLocalSeq: number
): Promise<number> {
  if (!REMOTE_MATRICULE_COUNTER_KEYS.has(prefix)) {
    return minLocalSeq;
  }
  const cfg = readFirebaseClientConfigForStore();
  if (!cfg) return minLocalSeq;

  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.databaseId)}/documents/system_meta/matricule_counters?key=${encodeURIComponent(cfg.apiKey)}`;
  let remoteMap: Record<string, number> = {};
  let docExists = false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1600);
  try {
    const getRes = await fetch(docUrl, { signal: controller.signal });
    if (getRes.ok) {
      docExists = true;
      const body = (await getRes.json()) as { fields?: Record<string, { integerValue?: string; doubleValue?: number }> };
      const fields = body?.fields || {};
      for (const k of REMOTE_MATRICULE_COUNTER_KEYS) {
        const f = fields[k];
        const v = Number(f?.integerValue ?? f?.doubleValue ?? 0);
        if (Number.isFinite(v) && v >= 0) remoteMap[k] = Math.floor(v);
      }
    }
  } catch {
    return minLocalSeq;
  } finally {
    clearTimeout(timer);
  }

  const remoteCur = remoteMap[prefix] || 0;
  const nextSeq = Math.max(minLocalSeq, remoteCur) + 1;

  const writeController = new AbortController();
  const writeTimer = setTimeout(() => writeController.abort(), 1600);
  try {
    const nowIso = new Date().toISOString();
    if (!docExists) {
      const createUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.databaseId)}/documents/system_meta?documentId=matricule_counters&key=${encodeURIComponent(cfg.apiKey)}`;
      const fields: Record<string, unknown> = { updatedAt: { timestampValue: nowIso } };
      for (const k of REMOTE_MATRICULE_COUNTER_KEYS) {
        fields[k] = { integerValue: String(k === prefix ? nextSeq : 0) };
      }
      await fetch(createUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: writeController.signal,
        body: JSON.stringify({ fields }),
      }).catch(() => {});
    } else {
      const patchUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.databaseId)}/documents/system_meta/matricule_counters?updateMask.fieldPaths=${encodeURIComponent(prefix)}&updateMask.fieldPaths=updatedAt&key=${encodeURIComponent(cfg.apiKey)}`;
      await fetch(patchUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        signal: writeController.signal,
        body: JSON.stringify({
          fields: {
            [prefix]: { integerValue: String(nextSeq) },
            updatedAt: { timestampValue: nowIso },
          },
        }),
      }).catch(() => {});
    }
  } catch {
    // ignore remote write timeout; local floor still protects
  } finally {
    clearTimeout(writeTimer);
  }

  return nextSeq - 1;
}

let matriculeAllocMutex: Promise<unknown> = Promise.resolve();

export function allocateUniqueMatriculeOnline(prefix: MatriculePrefix, targetDb?: DatabaseState): Promise<string> {
  const run = matriculeAllocMutex.then(async () => {
    const store = targetDb || activeDb();
    const { maxSeq } = collectUsedMatriculeNumbers(prefix, store);
    const localFloor = Math.max(store.matriculeCounters?.[prefix] || 0, maxSeq);
    const remoteFloor = await syncRemoteMatriculeCounter(prefix, localFloor);
    const code = generateNextMatricule(prefix, store, remoteFloor);
    saveDatabase(store);
    return code;
  });
  matriculeAllocMutex = run.catch(() => {});
  return run;
}

export interface MatriculeRepairEntry {
  userId: string;
  name: string;
  oldMatricule: string;
  newMatricule: string;
}

export function repairDuplicateMatricules(state: DatabaseState): MatriculeRepairEntry[] {
  const repairs: MatriculeRepairEntry[] = [];
  const seenKeys = new Set<string>();
  const nonAdmins = (state.users || [])
    .map((u, idx) => ({ u, idx }))
    .filter(({ u }) => u && u.role !== 'ADMIN' && !u.inactiveCleanedAt)
    .sort((a, b) => {
      const ta = Date.parse(a.u.createdAt || '') || 0;
      const tb = Date.parse(b.u.createdAt || '') || 0;
      return ta !== tb ? ta - tb : a.idx - b.idx;
    });

  const resolveUserPrefix = (u: StoredUser): MatriculePrefix => {
    const linkedProvider = (state.providers || []).find((p) => p.id === u.providerId || p.userId === u.id);
    if (linkedProvider?.accountCategory === 'ENTREPRISE' || u.role === 'ENTREPRISE') return 'EN';
    if (linkedProvider?.accountCategory === 'VENDEUR') return 'VD';
    if (linkedProvider?.accountCategory === 'FOURNISSEUR') return 'FO';
    if (linkedProvider?.accountCategory === 'EXPERT' || u.role === 'PRESTATAIRE') return 'EX';
    if (u.jobMatricule && u.matricule === u.jobMatricule) return 'CV';
    return 'CL';
  };

  for (const { u } of nonAdmins) {
    const linkedProvider = (state.providers || []).find((p) => p.id === u.providerId || p.userId === u.id);
    const rawMat = (u.matricule || linkedProvider?.matricule || '').trim();
    const key = canonicalMatriculeCompareKey(rawMat);
    if (!rawMat || !key || seenKeys.has(key)) {
      const prefix = resolveUserPrefix(u);
      const nextCode = generateNextMatricule(prefix, state);
      seenKeys.add(canonicalMatriculeCompareKey(nextCode));
      if (rawMat !== nextCode) {
        repairs.push({
          userId: u.id,
          name: u.name,
          oldMatricule: rawMat || 'AUCUN',
          newMatricule: nextCode,
        });
      }
      u.matricule = nextCode;
      if (linkedProvider) {
        linkedProvider.matricule = nextCode;
      }
      for (const iv of state.identityVerifications || []) {
        if (iv.userId === u.id) {
          iv.matricule = nextCode;
        }
      }
    } else {
      seenKeys.add(key);
      if (linkedProvider && linkedProvider.matricule !== rawMat) {
        linkedProvider.matricule = rawMat;
      }
    }
  }

  return repairs;
}

export function repairMemberPhotos(state: DatabaseState): { repairedCount: number; repairedCodes: string[] } {
  const repairedCodes: string[] = [];
  const providers = Array.isArray(state.providers) ? state.providers : [];
  const tables = Array.isArray(state.cielOuvertTables) ? state.cielOuvertTables : [];
  const ads = Array.isArray(state.billboardAds) ? state.billboardAds : [];
  const nonAdmins = (state.users || []).filter((u) => u && u.role !== 'ADMIN' && !u.inactiveCleanedAt);

  const pickNonEmpty = (...vals: Array<string | undefined | null>): string | undefined => {
    for (const v of vals) {
      const clean = typeof v === 'string' ? v.trim() : '';
      if (clean) return clean;
    }
    return undefined;
  };

  for (const u of nonAdmins) {
    const normMat = (u.matricule || '').trim().toUpperCase();
    const prov =
      (u.providerId ? providers.find((p) => p.id === u.providerId) : undefined) ||
      providers.find((p) => p.userId === u.id) ||
      (normMat ? providers.find((p) => p.matricule && p.matricule.trim().toUpperCase() === normMat) : undefined) ||
      null;
    const table = tables.find(
      (t) => t.userId === u.id || (prov && t.providerId === prov.id) || (normMat && t.sellerMatricule?.trim().toUpperCase() === normMat)
    );
    const linkedAd = ads.find(
      (a) => a.linkedUserId === u.id || (prov && a.providerId === prov.id)
    );

    const bestLogo = pickNonEmpty(u.companyLogoDataUrl, prov?.companyLogoDataUrl);
    const bestPhoto = pickNonEmpty(
      u.avatarDataUrl,
      bestLogo,
      prov?.avatarDataUrl,
      prov?.photoUrl,
      table?.sellerPhotoUrl,
      linkedAd?.linkedAvatarDataUrl
    );

    let updated = false;
    if (bestPhoto && !u.avatarDataUrl) {
      u.avatarDataUrl = bestPhoto;
      updated = true;
    }
    if (bestLogo && !u.companyLogoDataUrl) {
      u.companyLogoDataUrl = bestLogo;
      updated = true;
    }
    if (prov) {
      if (!u.providerId) {
        u.providerId = prov.id;
        updated = true;
      }
      if (bestPhoto && !prov.avatarDataUrl) {
        prov.avatarDataUrl = bestPhoto;
        updated = true;
      }
      if (bestPhoto && !prov.photoUrl) {
        prov.photoUrl = bestPhoto;
        updated = true;
      }
      if (bestLogo && !prov.companyLogoDataUrl) {
        prov.companyLogoDataUrl = bestLogo;
        updated = true;
      }
    }
    if (updated) {
      repairedCodes.push(u.matricule || u.id);
    }
  }

  return { repairedCount: repairedCodes.length, repairedCodes };
}

export function repairBillboardAds(
  state: DatabaseState,
  isNewStore: boolean = false
): { restoredCount: number; removedCount: number; totalAds: number } {
  const DEMO_AD_IDS = new Set(['ad-patio-restaurant', 'ad-1', 'ad-2', 'ad-pending-1', 'ad-expired-1']);
  const DEMO_ESPACE_POST_IDS = new Set(['esp-post-1', 'esp-post-2', 'esp-post-3']);
  const rawAds = Array.isArray(state.billboardAds) ? state.billboardAds : [];
  const existingAds = rawAds.filter(
    (a) => a && a.id && !DEMO_AD_IDS.has(a.id) && !a.id.startsWith('test-pub-proof')
  );
  let removedCount = rawAds.length - existingAds.length;
  const existingIds = new Set(existingAds.map((a) => a.id));
  const restored: BillboardAd[] = [...existingAds];
  let restoredCount = 0;
  // RÈGLE 18 : Ne jamais réinjecter de publicités d'exemple dans une base existante
  if (isNewStore) {
    for (const tpl of INITIAL_BILLBOARD_ADS) {
      if (!existingIds.has(tpl.id) && !DEMO_AD_IDS.has(tpl.id) && !tpl.id.startsWith('test-pub-proof')) {
        restored.push({ ...tpl, status: tpl.status || 'ACTIVE', statut: 'actif' });
        restoredCount++;
      }
    }
  }
  for (const ad of restored) {
    if (!ad.status) ad.status = 'ACTIVE';
    if (!ad.statut) ad.statut = 'actif';
  }
  state.billboardAds = restored;

  if (Array.isArray(state.espacePosts)) {
    const filteredPosts = state.espacePosts.filter((p) => p && p.id && !DEMO_ESPACE_POST_IDS.has(p.id));
    if (filteredPosts.length !== state.espacePosts.length) {
      removedCount += state.espacePosts.length - filteredPosts.length;
      state.espacePosts = filteredPosts;
    }
  }

  return { restoredCount, removedCount, totalAds: restored.length };
}

const LEGACY_DEPT_MAP: Record<string, string> = {
  batiment: 'dept-01',
  'location-engins': 'dept-03',
  immobilier: 'dept-04',
  professionnels: 'dept-19',
  transport: 'dept-15',
  appareils: 'dept-06',
  automobile: 'dept-07',
  beaute: 'dept-12',
  animaux: 'dept-16',
  nettoyage: 'dept-10',
  energie: 'dept-08',
  numerique: 'dept-13',
  cours: 'dept-19',
  restauration: 'dept-20',
  personne: 'dept-11',
  audiovisuel: 'dept-14',
  sante: 'dept-12',
  agriculture: 'dept-16',
  securite: 'dept-10',
  'autres-services': 'dept-06',
};

function syncMatriculesAndProvinces(state: DatabaseState, isNewStore: boolean = false): boolean {
  let changed = false;
  if (!state.matriculeCounters) {
    state.matriculeCounters = {
      CL: 0, EX: 0, VD: 0, FO: 0, EN: 0, JB: 0, CV: 0,
      DEV: 0, FAC: 0, SOS: 0, TRC: 0, DEM: 0, CMD: 0, LOC: 0, TBL: 0, COCMD: 0, COFAC: 0,
    };
    changed = true;
  }
  const counters = state.matriculeCounters;
  for (const key of ['CL', 'EX', 'VD', 'FO', 'EN', 'JB', 'CV', 'DEV', 'FAC', 'SOS', 'TRC', 'DEM', 'CMD', 'LOC', 'TBL', 'COCMD', 'COFAC'] as const) {
    if (typeof counters[key] !== 'number') {
      counters[key] = 0;
      changed = true;
    }
  }
  const adRepair = repairBillboardAds(state, isNewStore);
  if (adRepair.restoredCount > 0 || adRepair.removedCount > 0) {
    changed = true;
  }

  // Migration automatique vers les 20 Départements Officiels 2026 tout en préservant les ajouts custom du Fondateur
  const hasLegacyDepts =
    !Array.isArray(state.departments) ||
    state.departments.some((d) => d.id === 'batiment' || d.id === 'location-engins') ||
    !state.departments.some((d) => d.id === 'dept-17');

  if (hasLegacyDepts) {
    const officialIds = new Set(INITIAL_DEPARTMENTS.map((d) => d.id));
    const customDepts = (state.departments || []).filter(
      (d) => !officialIds.has(d.id) && !(d.id in LEGACY_DEPT_MAP)
    );
    state.departments = [
      ...structuredClone(INITIAL_DEPARTMENTS),
      ...customDepts.map((d, idx) => ({ ...d, order: 21 + idx })),
    ];
    changed = true;
  } else {
    // Assurer de façon non-destructive que tous les métiers officiels sont présents dans dept-01..dept-20
    for (const initDept of INITIAL_DEPARTMENTS) {
      const existingDept = state.departments.find((d) => d.id === initDept.id);
      if (existingDept) {
        const missingServices = initDept.services.filter((s) => !existingDept.services.includes(s));
        if (missingServices.length > 0) {
          existingDept.services = [...missingServices, ...existingDept.services];
          changed = true;
        }
      } else {
        state.departments.push(structuredClone(initDept));
        changed = true;
      }
    }
  }

  // Assurer de façon non-destructive que les 4 articles Vedettes du Marché existent (uniquement sur store vierge)
  if (isNewStore) {
    if (!Array.isArray(state.materials)) {
      state.materials = structuredClone(INITIAL_MATERIALS);
      changed = true;
    } else {
      for (const feat of INITIAL_FEATURED_MARKET_ITEMS) {
        if (!state.materials.some((m) => m.id === feat.id)) {
          state.materials.unshift(structuredClone(feat));
          changed = true;
        }
      }
    }

    // Assurer de façon non-destructive qu'il y ait au moins 1 expert actif dans chaque département 01..20 (uniquement sur store vierge)
    const demoSecretHash = hashPassword('1234');
    const demoSecretEnc = encryptSecretCode('1234');
    for (const dept of INITIAL_DEPARTMENTS) {
      const hasActiveProv = state.providers.some(
        (p) => p.departmentId === dept.id && p.subscriptionStatus === 'ACTIF'
      );
      if (!hasActiveProv) {
        const seedProv = INITIAL_PROVIDERS.find(
          (ip) => ip.departmentId === dept.id && ip.subscriptionStatus === 'ACTIF'
        );
        if (seedProv && !state.providers.some((p) => p.id === seedProv.id)) {
          state.providers.push(structuredClone(seedProv));
          if (!state.users.some((u) => u.id === seedProv.userId)) {
            state.users.push({
              id: seedProv.userId,
              role: seedProv.accountType,
              name: seedProv.name,
              email: seedProv.email,
              phone: seedProv.phone,
              whatsappVerified: true,
              hasSecretCode: true,
              province: seedProv.province || 'Kinshasa',
              commune: seedProv.commune,
              quartier: seedProv.quartier,
              currentProvince: seedProv.currentProvince || seedProv.province || 'Kinshasa',
              currentCommune: seedProv.currentCommune || seedProv.commune,
              canTravel: seedProv.canTravel,
              suspended: false,
              conditionsAccepted: true,
              conditionsAcceptedAt: seedProv.createdAt,
              lastActiveAt: seedProv.createdAt,
              createdAt: seedProv.createdAt,
              providerId: seedProv.id,
              companyId: seedProv.accountType === 'ENTREPRISE' ? seedProv.id : undefined,
              passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
              secretCodeHash: demoSecretHash,
              secretCodeEnc: demoSecretEnc,
            });
          }
          changed = true;
        }
      }
    }
  }

  // RÈGLE 18 : Backfill de seed uniquement sur store vierge (jamais sur données réelles)
  for (const p of state.providers) {
    if (isNewStore) {
      const seed = INITIAL_PROVIDERS.find((ip) => ip.id === p.id);
      if (seed) {
        if (!p.photoUrl && seed.photoUrl) {
          p.photoUrl = seed.photoUrl;
          changed = true;
        }
        if (p.idVerified === undefined && seed.idVerified !== undefined) {
          p.idVerified = seed.idVerified;
          changed = true;
        }
        if (p.whatsappVerified === undefined && seed.whatsappVerified !== undefined) {
          p.whatsappVerified = seed.whatsappVerified;
          changed = true;
        }
      }
    }
    const owner = state.users.find((u) => u.id === p.userId);
    if (p.whatsappVerified === undefined && owner?.whatsappVerified !== undefined) {
      p.whatsappVerified = owner.whatsappVerified;
      changed = true;
    }
    const strictVerified = isExpertVerifiedStrict(p, owner);
    if (p.verified !== strictVerified) {
      p.verified = strictVerified;
      changed = true;
    }
  }

  if (!Array.isArray(state.callLogs)) {
    state.callLogs = [];
    changed = true;
  }
  if (!Array.isArray(state.blockedPhones)) {
    state.blockedPhones = [];
    changed = true;
  }
  if (!Array.isArray(state.partners)) {
    state.partners = isNewStore ? structuredClone(INITIAL_PARTNERS) : [];
    changed = true;
  } else if (isNewStore && state.partners.length === 0) {
    state.partners = structuredClone(INITIAL_PARTNERS);
    changed = true;
  }
  if (!Array.isArray(state.problemRequests)) {
    state.problemRequests = [];
    changed = true;
  }
  if (!Array.isArray(state.contactMessages)) {
    state.contactMessages = [];
    changed = true;
  }
  if (!Array.isArray(state.adminNotifications)) {
    state.adminNotifications = [];
    changed = true;
  }
  if (!Array.isArray(state.registrationDrafts)) {
    state.registrationDrafts = [];
    changed = true;
  }
  if (!Array.isArray(state.machineryFleet)) {
    state.machineryFleet = isNewStore ? structuredClone(INITIAL_MACHINERY_FLEET) : [];
    changed = true;
  }
  if (!Array.isArray(state.machineryRentals)) {
    state.machineryRentals = [];
    changed = true;
  }
  if (!Array.isArray(state.marketingPosters)) {
    state.marketingPosters = [];
    changed = true;
  }
  for (const ptn of state.partners) {
    if (!ptn.status) {
      ptn.status = ptn.active ? 'ACTIF' : 'EN_PAUSE';
      changed = true;
    }
  }
  for (const ord of state.materialOrders || []) {
    if (!ord.orderNumber) {
      ord.orderNumber = generateNextMatricule('CMD', state);
      changed = true;
    }
    counters.CMD = Math.max(counters.CMD || 0, parseMatriculeNumber(ord.orderNumber, 'CMD'));
  }
  for (const rent of state.machineryRentals || []) {
    counters.LOC = Math.max(counters.LOC || 0, parseMatriculeNumber(rent.rentalNumber, 'LOC'));
  }
  if (state.siteSettings) {
    const subLower = (state.siteSettings.heroSubtitle || '').trim().toLowerCase();
    if (subLower === 'oza na posa ya moto ya musala ?' || subLower === 'oza na posa ya moto ya musala?') {
      state.siteSettings.heroSubtitle = 'Trouvez un expert vérifié, matériaux ou emploi près de chez vous.';
      changed = true;
    }
    if (!state.siteSettings.invoiceCompanyName) {
      state.siteSettings.invoiceCompanyName = 'NAYOpro RDC';
      changed = true;
    }
    if (!state.siteSettings.invoiceAddress) {
      state.siteSettings.invoiceAddress = 'Kinshasa, République Démocratique du Congo';
      changed = true;
    }
    if (!state.siteSettings.invoiceWhatsapp) {
      state.siteSettings.invoiceWhatsapp = state.siteSettings.supportWhatsapp || ADMIN_SUPPORT_PHONE;
      changed = true;
    }
    if (!state.siteSettings.invoiceSignatureLabel) {
      state.siteSettings.invoiceSignatureLabel = 'Direction Générale NAYOpro';
      changed = true;
    }
  }

  for (const u of state.users) {
    if (u.matricule) {
      for (const pfx of ['CL', 'EX', 'VD', 'FO', 'EN', 'JB', 'CV'] as const) {
        counters[pfx] = Math.max(counters[pfx] || 0, parseMatriculeNumber(u.matricule, pfx));
      }
    }
    if (u.jobMatricule) {
      counters.JB = Math.max(counters.JB || 0, parseMatriculeNumber(u.jobMatricule, 'JB'));
      counters.CV = Math.max(counters.CV || 0, parseMatriculeNumber(u.jobMatricule, 'CV'));
    }
    if (!u.lastActiveAt) {
      u.lastActiveAt = u.createdAt || new Date().toISOString();
      changed = true;
    }
    if (typeof u.conditionsAccepted !== 'boolean') {
      u.conditionsAccepted = true;
      u.conditionsAcceptedAt = u.conditionsAcceptedAt || u.createdAt || new Date().toISOString();
      changed = true;
    }
  }
  for (const p of state.providers) {
    if (p.departmentId in LEGACY_DEPT_MAP) {
      const profLower = (p.profession || '').toLowerCase();
      if (p.accountCategory === 'VENDEUR' || p.accountCategory === 'FOURNISSEUR') {
        p.departmentId = 'dept-02';
      } else if (profLower.includes('plomb')) {
        p.departmentId = 'dept-09';
      } else if (profLower.includes('architect')) {
        p.departmentId = 'dept-05';
      } else {
        p.departmentId = LEGACY_DEPT_MAP[p.departmentId] || 'dept-01';
      }
      changed = true;
    }
    if (!p.verificationTier) {
      p.verificationTier = p.verified ? 'VERIFIE' : 'NIVEAU_1';
      changed = true;
    }
    if (p.matricule) {
      const pfx: MatriculePrefix =
        p.accountCategory === 'ENTREPRISE'
          ? 'EN'
          : p.accountCategory === 'VENDEUR'
            ? 'VD'
            : p.accountCategory === 'FOURNISSEUR'
              ? 'FO'
              : 'EX';
      counters[pfx] = Math.max(counters[pfx] || 0, parseMatriculeNumber(p.matricule, pfx));
    }
    if (!p.currentProvince) {
      p.currentProvince = p.province || 'Kinshasa';
      changed = true;
    }
    if (!p.currentCommune) {
      p.currentCommune = p.commune;
      changed = true;
    }
  }
  for (const app of state.applications) {
    if (app.matricule) {
      counters.JB = Math.max(counters.JB || 0, parseMatriculeNumber(app.matricule, 'JB'));
      counters.CV = Math.max(counters.CV || 0, parseMatriculeNumber(app.matricule, 'CV'));
    }
  }
  for (const inv of state.invoices || []) {
    counters.FAC = Math.max(counters.FAC || 0, parseMatriculeNumber(inv.invoiceNumber, 'FAC'));
  }
  for (const trc of state.traceabilityJournal || []) {
    counters.TRC = Math.max(counters.TRC || 0, parseMatriculeNumber(trc.traceNumber, 'TRC'));
  }
  for (const sos of state.sosAlerts || []) {
    counters.SOS = Math.max(counters.SOS || 0, parseMatriculeNumber(sos.sosNumber, 'SOS'));
  }
  for (const reqItem of state.problemRequests || []) {
    counters.DEM = Math.max(counters.DEM || 0, parseMatriculeNumber(reqItem.requestNumber, 'DEM'));
  }

  for (const p of state.providers) {
    if (!p.province) {
      p.province = 'Kinshasa';
      changed = true;
    }
    if (!p.matricule) {
      const pfx: MatriculePrefix =
        p.accountCategory === 'ENTREPRISE'
          ? 'EN'
          : p.accountCategory === 'VENDEUR'
            ? 'VD'
            : p.accountCategory === 'FOURNISSEUR'
              ? 'FO'
              : 'EX';
      p.matricule = generateNextMatricule(pfx, state);
      changed = true;
    }
    const owner = state.users.find((u) => u.id === p.userId);
    if (owner) {
      if (!owner.province) {
        owner.province = p.province;
        changed = true;
      }
      if (!owner.matricule) {
        owner.matricule = p.matricule;
        changed = true;
      }
      if (!owner.quartier && p.quartier) {
        owner.quartier = p.quartier;
        changed = true;
      }
      if (typeof owner.gpsLat !== 'number' && typeof p.gpsLat === 'number') {
        owner.gpsLat = p.gpsLat;
        owner.gpsLng = p.gpsLng;
        changed = true;
      }
    }
  }

  for (const u of state.users) {
    if (!u.province) {
      u.province = 'Kinshasa';
      changed = true;
    }
    if (u.role !== 'ADMIN' && !u.matricule) {
      u.matricule = generateNextMatricule('CL', state);
      changed = true;
    }
  }

  const repairedDuplicates = repairDuplicateMatricules(state);
  if (repairedDuplicates.length > 0) {
    changed = true;
  }

  const repairedPhotos = repairMemberPhotos(state);
  if (repairedPhotos.repairedCount > 0) {
    changed = true;
  }

  for (const m of state.materials) {
    if (!m.province) {
      m.province = 'Kinshasa';
      changed = true;
    }
  }
  for (const j of state.jobs) {
    if (!j.province) {
      j.province = 'Kinshasa';
      changed = true;
    }
  }
  for (const a of state.applications) {
    if (!a.province) {
      a.province = 'Kinshasa';
      changed = true;
    }
    if (!a.matricule) {
      a.matricule = generateNextMatricule('CV', state);
      changed = true;
    }
    if (!a.paymentStatus) {
      a.paymentStatus = 'EN ATTENTE';
      changed = true;
    }
  }
  for (const ad of state.billboardAds) {
    if (!ad.providerProvince) {
      ad.providerProvince = 'Kinshasa';
      changed = true;
    }
    if (!ad.mediaType) {
      ad.mediaType = ad.videoDataUrl ? 'VIDEO' : 'PHOTO';
      changed = true;
    }
    if (!ad.position) {
      ad.position = 'HAUT';
      changed = true;
    }
    if (typeof ad.isFounderAd !== 'boolean') {
      ad.isFounderAd = ad.providerId === 'admin-founder';
      changed = true;
    }
    if (!Array.isArray(ad.likedBy)) {
      ad.likedBy = [];
      changed = true;
    }
    if (!Array.isArray(ad.comments)) {
      ad.comments = [];
      changed = true;
    }
    ad.likesCount = ad.likedBy.length;
    if (!ad.isFounderAd && !ad.linkedClientMatricule && ad.providerId) {
      const prov = state.providers.find((p) => p.id === ad.providerId);
      if (prov?.matricule) {
        ad.linkedClientMatricule = prov.matricule;
        ad.linkedUserId = prov.userId;
        ad.linkedProfession = prov.profession;
        changed = true;
      }
    }
  }

  // Initialisation Ciel Ouvert (marché programmable, tables, commandes) sans rien effacer
  if (!state.cielOuvertSchedule || typeof state.cielOuvertSchedule !== 'object') {
    state.cielOuvertSchedule = getDefaultCielOuvertSchedule();
    changed = true;
  } else {
    state.cielOuvertSchedule = {
      ...getDefaultCielOuvertSchedule(),
      ...state.cielOuvertSchedule,
      formulaPricesUsd: {
        ...DEFAULT_CIEL_OUVERT_PRICES_USD,
        ...(state.cielOuvertSchedule.formulaPricesUsd || {}),
      },
    };
    if (!state.cielOuvertSchedule.updatedBy && state.cielOuvertSchedule.enabled) {
      state.cielOuvertSchedule.enabled = false;
      state.cielOuvertSchedule.mode = 'FERME';
      changed = true;
    }
  }
  if (!Array.isArray(state.cielOuvertTables)) {
    state.cielOuvertTables = [];
    changed = true;
  }
  if (!Array.isArray(state.cielOuvertOrders)) {
    state.cielOuvertOrders = [];
    changed = true;
  }

  // Compte test officiel NAYO-CL-9121UX7 : ACTIF, débloqué, Code Secret 1234 enregistré, converti en VENDEUR avec une Table active
  const testMatricule = 'NAYO-CL-9121UX7';
  const testUserId = 'JgR34kkwR8hRFHxzkC8K';
  const testProvId = 'prv-test-9121';
  const testPhoto = 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80';
  const nowIso = new Date().toISOString();
  const oneYearLaterIso = new Date(Date.now() + 365 * 86400000).toISOString();

  let testUser = state.users.find(
    (u) =>
      u.id === testUserId ||
      (u.matricule || '').trim().toUpperCase() === testMatricule ||
      (u.email || '').trim().toLowerCase() === 'test@nayopro.pro'
  );
  if (!testUser) {
    testUser = {
      id: testUserId,
      role: 'PRESTATAIRE',
      name: 'Test Google',
      email: 'test@nayopro.pro',
      phone: '+243820009121',
      whatsappVerified: true,
      hasSecretCode: true,
      conditionsAccepted: true,
      conditionsAcceptedAt: nowIso,
      province: 'Kinshasa',
      commune: 'Gombe',
      currentProvince: 'Kinshasa',
      currentCommune: 'Gombe',
      avatarDataUrl: testPhoto,
      matricule: testMatricule,
      suspended: false,
      lastActiveAt: nowIso,
      createdAt: nowIso,
      providerId: testProvId,
      passwordHash: hashPassword('1234'),
      secretCodeHash: hashPassword('1234'),
      secretCodeEnc: encryptSecretCode('1234'),
      sessionVersion: 1,
    };
    state.users.unshift(testUser);
    changed = true;
  } else {
    if (testUser.suspended) {
      testUser.suspended = false;
      changed = true;
    }
    if (testUser.inactiveCleanedAt) {
      testUser.inactiveCleanedAt = undefined;
      changed = true;
    }
    if (!testUser.secretCodeHash || !testUser.secretCodeEnc) {
      testUser.secretCodeHash = hashPassword('1234');
      testUser.secretCodeEnc = encryptSecretCode('1234');
      testUser.hasSecretCode = true;
      changed = true;
    }
    if (testUser.role === 'CLIENT') {
      testUser.role = 'PRESTATAIRE';
      changed = true;
    }
    if (!testUser.providerId) {
      testUser.providerId = testProvId;
      changed = true;
    }
    if (!testUser.avatarDataUrl) {
      testUser.avatarDataUrl = testPhoto;
      changed = true;
    }
  }

  let testProv = state.providers.find(
    (p) => p.id === testUser!.providerId || p.userId === testUser!.id || p.matricule === testMatricule
  );
  if (!testProv) {
    testProv = {
      id: testUser.providerId || testProvId,
      userId: testUser.id,
      accountType: 'PRESTATAIRE',
      accountCategory: 'VENDEUR',
      matricule: testMatricule,
      name: testUser.name || 'Test Google',
      profession: 'Vendeur Marché Ciel Ouvert',
      departmentId: 'dept-02',
      province: testUser.province || 'Kinshasa',
      commune: testUser.commune || 'Gombe',
      currentProvince: testUser.currentProvince || 'Kinshasa',
      currentCommune: testUser.currentCommune || 'Gombe',
      zones: ['Gombe', 'Lingwala', 'Kintambo'],
      canTravel: true,
      dispoNow: true,
      dispoMetier: 'Vendeur Marché Ciel Ouvert',
      deliveryToday: true,
      priceCdf: 25000,
      priceLabel: '25 000 FC',
      description: 'Stand officiel Test Google — Boutique Vendeur & Ciel Ouvert NAYOpro.',
      verified: true,
      idVerified: true,
      whatsappVerified: true,
      verificationTier: 'VERIFIE',
      availability: 'Disponible',
      rating: 4.9,
      reviewCount: 5,
      viewsCount: 12,
      requestsCount: 3,
      declaredRevenueCdf: 0,
      phone: testUser.phone || '+243820009121',
      email: testUser.email || 'test@nayopro.pro',
      photoUrl: testUser.avatarDataUrl || testPhoto,
      avatarDataUrl: testUser.avatarDataUrl || testPhoto,
      avatarKey: 'vendeur',
      hasContact: true,
      realizations: [],
      subscriptionStatus: 'ACTIF',
      subscriptionCategory: 'C',
      subscriptionStartAt: nowIso,
      subscriptionEndAt: oneYearLaterIso,
      createdAt: nowIso,
    };
    state.providers.unshift(testProv);
    testUser.providerId = testProv.id;
    changed = true;
  } else if (testProv.subscriptionStatus !== 'ACTIF' || testProv.accountCategory !== 'VENDEUR') {
    testProv.subscriptionStatus = 'ACTIF';
    testProv.accountCategory = 'VENDEUR';
    testProv.subscriptionEndAt = testProv.subscriptionEndAt && Date.parse(testProv.subscriptionEndAt) > Date.now()
      ? testProv.subscriptionEndAt
      : oneYearLaterIso;
    changed = true;
  }

  const existingTestTable = state.cielOuvertTables.find(
    (t) =>
      t.userId === testUser!.id ||
      t.sellerMatricule === testMatricule ||
      t.id === 'co-tbl-test-9121'
  );
  if (!existingTestTable) {
    const fDef = CIEL_OUVERT_FORMULA_DEFS['10H'];
    state.cielOuvertTables.unshift({
      id: 'co-tbl-test-9121',
      tableNumber: 'TBL-9121',
      userId: testUser.id,
      providerId: testProv.id,
      sellerName: testUser.name || 'Test Google',
      sellerMatricule: testMatricule,
      sellerPhone: testUser.phone || '+243820009121',
      sellerEmail: testUser.email || 'test@nayopro.pro',
      sellerPhotoUrl: testUser.avatarDataUrl || testPhoto,
      voterCardRef: 'CE-KIN-9121001',
      province: testUser.province || 'Kinshasa',
      commune: testUser.commune || 'Gombe',
      formulaId: '10H',
      formulaLabel: fDef.label,
      durationDays: 1,
      maxPhotos: fDef.maxPhotos,
      maxVideos: fDef.maxVideos,
      maxLiveMinutes: fDef.maxLiveMinutes,
      usedLiveMinutes: 0,
      pricePaidUsd: DEFAULT_CIEL_OUVERT_PRICES_USD['10H'],
      pricePaidCdf: Math.round(DEFAULT_CIEL_OUVERT_PRICES_USD['10H'] * (state.exchangeRates?.usdToCdf || DEFAULT_EXCHANGE_RATES.usdToCdf)),
      conditionsAccepted: true,
      conditionsAcceptedAt: nowIso,
      status: 'ACTIF',
      assignedAt: nowIso,
      expiresAt: oneYearLaterIso,
      photos: [
        'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80',
      ],
      videos: [],
      products: [
        {
          id: 'co-prod-test-1',
          name: 'Lot Ciment & Accessoires Pro',
          priceCdf: 32000,
          description: 'Stock vérifié avec suivi automatique de quantité.',
          photoUrl: 'https://images.unsplash.com/photo-1581094288338-2314dddb7ece?auto=format&fit=crop&w=500&q=80',
          stockQuantity: 5,
          soldQuantity: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        {
          id: 'co-prod-test-2',
          name: 'Kit Outillage Électricien BTP',
          priceCdf: 45000,
          description: 'Disponible sur table TBL-9121 avec code & facture officielle.',
          photoUrl: 'https://images.unsplash.com/photo-1530124566582-a618bc2615dc?auto=format&fit=crop&w=500&q=80',
          stockQuantity: 8,
          soldQuantity: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
      likesCount: 14,
      followersCount: 6,
      followerUserIds: [],
      isLiveNow: false,
      liveStartedAt: null,
      liveTitle: 'Vente en direct Stand TBL-9121',
    });
    changed = true;
  }

  return changed;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function timingSafeEqualSecret(input: string, secret: string): boolean {
  const digestA = crypto.createHash('sha256').update(input).digest();
  const digestB = crypto.createHash('sha256').update(secret).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

const DEMO_TEST_PASSWORDS: Record<string, string> = {
  'expert@test.com': '123456',
  'entreprise@test.com': '123456',
};

export const FOUNDER_ADMIN_EMAIL = BOSS_EMAIL;
export const ADMIN_EMAILS = [BOSS_EMAIL] as const;

export { isBossEmail };

export function getEffectiveFounderEmail(_targetDb?: Partial<DatabaseState>): string {
  // ORDRE SUPRÊME : l'email Boss est unique et immuable (aucun override DB autorisé)
  return BOSS_EMAIL;
}

export function getEffectiveFounderPhone(targetDb?: Partial<DatabaseState>): string {
  const envPhone = process.env.ADMIN_PHONE?.trim();
  if (envPhone && envPhone.replace(/[^\d]/g, '').length >= 8) {
    return envPhone;
  }
  const override = targetDb?.adminPhoneOverride?.trim();
  if (override && override.replace(/[^\d]/g, '').length >= 8) {
    return override;
  }
  return ADMIN_SUPPORT_PHONE;
}

function getEnvAdminPass(): string | null {
  const raw = process.env.ADMIN_PASSCODE?.trim();
  return raw && raw.length > 0 ? raw : null;
}

function buildAdminUsers(
  adminHash: string,
  founderEmail: string = FOUNDER_ADMIN_EMAIL,
  founderPhone = ADMIN_SUPPORT_PHONE
): StoredUser[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'usr-admin-owner',
      role: 'ADMIN',
      name: BRAND_INFO.founder,
      email: founderEmail,
      phone: founderPhone,
      province: 'Kinshasa',
      commune: 'Gombe',
      suspended: false,
      conditionsAccepted: true,
      conditionsAcceptedAt: now,
      lastActiveAt: now,
      createdAt: now,
      passwordHash: adminHash,
    },
  ];
}

function buildInitialUsers(adminHash: string): StoredUser[] {
  const demoSecretHash = hashPassword('1234');
  const demoSecretEnc = encryptSecretCode('1234');
  const baseUsers: StoredUser[] = [
    ...buildAdminUsers(adminHash),
    ...INITIAL_USERS.map((u) => {
      const demoPass = DEMO_TEST_PASSWORDS[u.email.toLowerCase()];
      return {
        ...u,
        province: u.province || 'Kinshasa',
        whatsappVerified: true,
        hasSecretCode: true,
        lastActiveAt: u.createdAt,
        passwordHash: hashPassword(demoPass || crypto.randomBytes(24).toString('hex')),
        secretCodeHash: demoSecretHash,
        secretCodeEnc: demoSecretEnc,
      };
    }),
  ];

  for (const p of INITIAL_PROVIDERS) {
    if (!baseUsers.some((u) => u.id === p.userId)) {
      const demoPass = DEMO_TEST_PASSWORDS[p.email.toLowerCase()];
      baseUsers.push({
        id: p.userId,
        role: p.accountType,
        name: p.name,
        email: p.email,
        phone: p.phone,
        whatsappVerified: true,
        hasSecretCode: true,
        province: p.province || 'Kinshasa',
        commune: p.commune,
        quartier: p.quartier,
        currentProvince: p.currentProvince || p.province || 'Kinshasa',
        currentCommune: p.currentCommune || p.commune,
        canTravel: p.canTravel,
        suspended: false,
        lastActiveAt: p.createdAt,
        createdAt: p.createdAt,
        providerId: p.id,
        companyId: p.accountType === 'ENTREPRISE' ? p.id : undefined,
        passwordHash: hashPassword(demoPass || crypto.randomBytes(24).toString('hex')),
        secretCodeHash: demoSecretHash,
        secretCodeEnc: demoSecretEnc,
      });
    }
  }
  return baseUsers;
}

function createInitialState(): DatabaseState {
  const envPass = getEnvAdminPass();
  const adminHash = envPass ? hashPassword(envPass) : null;
  const envPin = process.env.ADMIN_PIN?.trim();
  const initialPinHash = envPin && /^\d{4}$/.test(envPin) ? hashPassword(envPin) : null;
  const state: DatabaseState = {
    adminCredentialHash: adminHash,
    adminPinHash: initialPinHash,
    adminEmailOverride: null,
    adminPhoneOverride: null,
    adminIpSecurity: {},
    blockedPhones: [],
    blockedAttempts: [],
    paymentNumbers: structuredClone(INITIAL_SUBSCRIPTION_CONFIG.paymentNumbers),
    matriculeCounters: { CL: 0, EX: 0, VD: 0, FO: 0, EN: 0, JB: 0, CV: 0, DEV: 0, FAC: 1, SOS: 0, TRC: 1, DEM: 0, CMD: 0, LOC: 0, TBL: 10, COCMD: 1, COFAC: 1 },
    users: buildInitialUsers(adminHash || ''),
    departments: structuredClone(INITIAL_DEPARTMENTS),
    providers: structuredClone(INITIAL_PROVIDERS),
    materials: structuredClone(INITIAL_MATERIALS),
    materialOrders: [],
    machineryFleet: structuredClone(INITIAL_MACHINERY_FLEET),
    machineryRentals: [],
    marketingPosters: [],
    quotes: structuredClone(INITIAL_QUOTES),
    invoices: structuredClone(INITIAL_INVOICES),
    reviews: structuredClone(INITIAL_REVIEWS),
    reports: structuredClone(INITIAL_REPORTS),
    payments: structuredClone(INITIAL_PAYMENTS),
    paiementsRecus: [],
    reclamations: [],
    mergeArchives: [],
    jobs: structuredClone(INITIAL_JOBS),
    applications: structuredClone(INITIAL_APPLICATIONS),
    portfolio: structuredClone(INITIAL_PORTFOLIO),
    adminLogs: structuredClone(INITIAL_ADMIN_LOGS),
    billboardAds: [],
    deletedBillboardAdIds: [],
    deletedUserIds: [],
    bibliothequeLivres: [],
    bibliothequeAuteurs: [],
    bibliothequeAchats: [],
    partners: structuredClone(INITIAL_PARTNERS),
    problemRequests: [],
    contactMessages: [],
    adminNotifications: [],
    registrationDrafts: [],
    conversations: structuredClone(INITIAL_CONVERSATIONS),
    espacePosts: structuredClone(INITIAL_ESPACE_POSTS),
    waitingDemands: structuredClone(INITIAL_WAITING_DEMANDS),
    urgentBroadcasts: [],
    traceabilityJournal: structuredClone(INITIAL_TRACEABILITY_JOURNAL),
    callLogs: [],
    sosAlerts: [],
    cvLogs: [],
    assistantMetrics: {
      totalConversations: 0,
      helpedCount: 0,
      pendingDemandsCreated: 0,
      voiceSearchCount: 0,
      photoSearchCount: 0,
      voiceRegisterCount: 0,
      missingServiceRequests: [],
      uxFeedbackNotes: [],
      lastUsedAt: '',
    },
    subscriptionConfig: structuredClone(INITIAL_SUBSCRIPTION_CONFIG),
    siteSettings: {
      ...structuredClone(INITIAL_SITE_SETTINGS),
      heroSubtitle: 'Trouvez un expert vérifié, matériaux ou emploi près de chez vous.',
      invoiceCompanyName: 'NAYOpro RDC',
      invoiceAddress: 'Kinshasa, République Démocratique du Congo',
      invoiceWhatsapp: ADMIN_SUPPORT_PHONE,
      invoiceSignatureLabel: 'Direction Générale NAYOpro',
    },
    exchangeRates: structuredClone(DEFAULT_EXCHANGE_RATES),
    visitorStats: { total: 0, dailyLog: {} },
    broadcasts: [],
    staffPosts: structuredClone(INITIAL_STAFF_POSTS),
    employeeDossiers: [],
    postAccessCodes: [],
    employeeActivityLogs: [],
    hierarchyReports: [],
    employeePayments: [],
    identityVerifications: [],
    patronDelegatedAuth: {
      directeurAdjointCanValidateIds: false,
      secretaireCanPrepareIdList: true,
      delegueCanVerifyCityIds: false,
      updatedAt: new Date().toISOString(),
    },
    patronSecurityAlerts: [],
    cielOuvertSchedule: getDefaultCielOuvertSchedule(),
    cielOuvertTables: [],
    cielOuvertOrders: [],
    countryRestrictions: {},
    boss2faRecoveryQuestion: 'Quel est le nom de votre plateforme mondiale ?',
    boss2faRecoveryAnswerHash: null,
    bossKnownDevices: [],
    bossRealtimeAlerts: [],
    bossSettings: {
      resendApiKey: '',
      resendApiKeyEnc: '',
      resendFromEmail: 'contact@nayopro.pro',
      updatedAt: new Date().toISOString(),
    },
    remarquesClients: [],
    chatSignalements: [],
    chatBlockedIdentities: {},
    commerceProducts: [],
    commerceOrders: [],
    commerceDisputes: [],
    commerceReviews: [],
    commerceWallets: {},
    sellerDisputeLosses: {},
    nayoCommissionTotalUsd: 0,
    fileMetadata: [],
    fileTrash: [],
  };
  syncMatriculesAndProvinces(state, true);
  return state;
}

const DB_BACKUP_PATH = path.join(DATA_DIR, 'nayopro-db.backup.json');
let dbWriteProtectedDueToCorruptFile = false;
let lastDatabaseSaveError: { message: string; atIso: string } | null = null;
let lastDatabaseSavedAt: string | null = null;

export function isDbWriteProtected(): boolean {
  return dbWriteProtectedDueToCorruptFile;
}

export function hydrateStateFromParsed(
  parsed: Partial<DatabaseState>,
  options?: { dryRun?: boolean }
): DatabaseState {
  const initial = createInitialState();
  const hasRealExistingData =
    (Array.isArray(parsed.users) && parsed.users.length > 0) ||
    (Array.isArray(parsed.providers) && parsed.providers.length > 0) ||
    Boolean(parsed.adminCredentialHash) ||
    (Array.isArray(parsed.billboardAds) && parsed.billboardAds.length > 0) ||
    (Array.isArray(parsed.payments) && parsed.payments.length > 0) ||
    (Array.isArray(parsed.invoices) && parsed.invoices.length > 0) ||
    (Array.isArray(parsed.quotes) && parsed.quotes.length > 0);

  const effectiveFounderEmail = getEffectiveFounderEmail(parsed);
  const effectiveFounderPhone = getEffectiveFounderPhone(parsed);
  const envPassOverride = getEnvAdminPass();
  const hasExistingAdminHash =
    typeof parsed.adminCredentialHash === 'string' && parsed.adminCredentialHash.includes(':');
  const hasOverriddenAdminCred = Boolean(parsed.adminCredentialOverriddenAt && hasExistingAdminHash);
  const needsAdminSync = Boolean(
    !hasOverriddenAdminCred &&
      envPassOverride &&
      (!hasExistingAdminHash || !verifyPassword(envPassOverride, parsed.adminCredentialHash!))
  );
  const syncedAdminHash: string | null = hasOverriddenAdminCred
    ? parsed.adminCredentialHash!
    : envPassOverride
      ? (needsAdminSync ? hashPassword(envPassOverride) : parsed.adminCredentialHash!)
      : (hasExistingAdminHash ? parsed.adminCredentialHash! : null);
  const envPinOverride = process.env.ADMIN_PIN?.trim();
  const syncedAdminPinHash =
    envPinOverride && /^\d{4}$/.test(envPinOverride)
      ? hashPassword(envPinOverride)
      : parsed.adminPinHash ?? null;

  const rawLoadedUsers = Array.isArray(parsed.users)
    ? [...parsed.users]
    : hasRealExistingData
      ? []
      : [...initial.users];
  const isFakeDemoClient = (u: Partial<UserAccount>) =>
    u.id === 'usr-client-demo' ||
    (u.email || '').trim().toLowerCase() === 'client@test.com' ||
    /client\s*d[eé]mo/i.test(u.name || '');
  const loadedUsers = rawLoadedUsers.filter(
    (u) => !isFakeDemoClient(u) && (u.role !== 'ADMIN' || u.email.trim().toLowerCase() === effectiveFounderEmail)
  );
  let missingAdmin = loadedUsers.length !== rawLoadedUsers.length;

  for (const template of buildAdminUsers(syncedAdminHash || '', effectiveFounderEmail, effectiveFounderPhone)) {
    const idx = loadedUsers.findIndex(
      (u) => u.email.toLowerCase() === template.email.toLowerCase() || u.id === template.id
    );
    if (idx === -1) {
      loadedUsers.unshift(template);
      missingAdmin = true;
    } else if (
      needsAdminSync ||
      loadedUsers[idx].role !== 'ADMIN' ||
      loadedUsers[idx].suspended ||
      loadedUsers[idx].email.toLowerCase() !== template.email.toLowerCase() ||
      loadedUsers[idx].phone !== effectiveFounderPhone
    ) {
      loadedUsers[idx] = {
        ...loadedUsers[idx],
        role: 'ADMIN',
        email: template.email,
        phone: effectiveFounderPhone,
        suspended: false,
        passwordHash: syncedAdminHash ?? loadedUsers[idx].passwordHash ?? '',
      };
      missingAdmin = true;
    }
  }

  let syncedProvidersGeo = false;
  const sourceProviders = Array.isArray(parsed.providers)
    ? parsed.providers
    : hasRealExistingData
      ? []
      : initial.providers;
  // RÈGLE 18 : Ne jamais injecter de champs provenant de prestataires d'exemple sur des données réelles
  const mergedProviders = hasRealExistingData
    ? sourceProviders
    : sourceProviders.map((p) => {
        const tpl = initial.providers.find((ip) => ip.id === p.id);
        if (p.quartier && typeof p.gpsLat === 'number' && typeof p.gpsLng === 'number') {
          if (tpl && p.dispoNow === undefined && tpl.dispoNow) {
            syncedProvidersGeo = true;
            return { ...p, dispoNow: tpl.dispoNow, dispoMetier: tpl.dispoMetier, dispoUntil: tpl.dispoUntil, canTravel: tpl.canTravel };
          }
          return p;
        }
        if (!tpl) return p;
        syncedProvidersGeo = true;
        return {
          ...p,
          quartier: p.quartier || tpl.quartier,
          gpsLat: typeof p.gpsLat === 'number' ? p.gpsLat : tpl.gpsLat,
          gpsLng: typeof p.gpsLng === 'number' ? p.gpsLng : tpl.gpsLng,
          dispoNow: p.dispoNow ?? tpl.dispoNow,
          dispoMetier: p.dispoMetier ?? tpl.dispoMetier,
          dispoUntil: p.dispoUntil ?? tpl.dispoUntil,
          canTravel: p.canTravel ?? tpl.canTravel,
        };
      });

  const needsToutEn1Collections =
    !Array.isArray(parsed.invoices) ||
    !Array.isArray(parsed.espacePosts) ||
    !Array.isArray(parsed.waitingDemands) ||
    !Array.isArray(parsed.traceabilityJournal) ||
    !Array.isArray(parsed.sosAlerts) ||
    !Array.isArray(parsed.partners) ||
    !Array.isArray(parsed.problemRequests) ||
    !Array.isArray(parsed.registrationDrafts) ||
    !Array.isArray(parsed.blockedPhones) ||
    !Array.isArray(parsed.machineryFleet) ||
    !Array.isArray(parsed.machineryRentals) ||
    !Array.isArray(parsed.marketingPosters);

  // RÈGLE 18 : Sur une base contenant déjà des données réelles, aucune collection absente/vide ne reçoit de données démo
  const nextState: DatabaseState = {
    ...initial,
    ...parsed,
    adminCredentialHash: syncedAdminHash,
    adminPinHash: syncedAdminPinHash,
    adminEmailOverride: parsed.adminEmailOverride ?? null,
    adminPhoneOverride: parsed.adminPhoneOverride ?? null,
    adminIpSecurity:
      parsed.adminIpSecurity && typeof parsed.adminIpSecurity === 'object' ? parsed.adminIpSecurity : {},
    revokedAdminJtis: Array.isArray(parsed.revokedAdminJtis)
      ? parsed.revokedAdminJtis.filter(
          (r) => r && typeof r.jti === 'string' && typeof r.exp === 'number' && r.exp > Date.now()
        )
      : [],
    blockedPhones: Array.isArray(parsed.blockedPhones) ? parsed.blockedPhones : [],
    blockedAttempts: Array.isArray(parsed.blockedAttempts) ? parsed.blockedAttempts : [],
    paymentNumbers: Array.isArray(parsed.paymentNumbers) && parsed.paymentNumbers.length > 0
      ? parsed.paymentNumbers
      : initial.paymentNumbers,
    matriculeCounters: { ...initial.matriculeCounters, ...(parsed.matriculeCounters || {}) },
    users: loadedUsers,
    departments: Array.isArray(parsed.departments) && parsed.departments.length > 0 ? parsed.departments : initial.departments,
    providers: mergedProviders,
    materials: Array.isArray(parsed.materials) ? parsed.materials : hasRealExistingData ? [] : initial.materials,
    materialOrders: Array.isArray(parsed.materialOrders) ? parsed.materialOrders : [],
    machineryFleet: Array.isArray(parsed.machineryFleet) ? parsed.machineryFleet : hasRealExistingData ? [] : initial.machineryFleet,
    machineryRentals: Array.isArray(parsed.machineryRentals) ? parsed.machineryRentals : [],
    marketingPosters: Array.isArray(parsed.marketingPosters) ? parsed.marketingPosters : [],
    quotes: Array.isArray(parsed.quotes) ? parsed.quotes : hasRealExistingData ? [] : initial.quotes,
    invoices: Array.isArray(parsed.invoices) ? parsed.invoices : hasRealExistingData ? [] : initial.invoices,
    reviews: Array.isArray(parsed.reviews) ? parsed.reviews : hasRealExistingData ? [] : initial.reviews,
    reports: Array.isArray(parsed.reports) ? parsed.reports : hasRealExistingData ? [] : initial.reports,
    payments: Array.isArray(parsed.payments) ? parsed.payments : hasRealExistingData ? [] : initial.payments,
    paiementsRecus: Array.isArray(parsed.paiementsRecus) ? parsed.paiementsRecus : [],
    reclamations: Array.isArray(parsed.reclamations) ? parsed.reclamations : [],
    mergeArchives: Array.isArray(parsed.mergeArchives) ? parsed.mergeArchives : [],
    jobs: Array.isArray(parsed.jobs) ? parsed.jobs : hasRealExistingData ? [] : initial.jobs,
    applications: Array.isArray(parsed.applications) ? parsed.applications : hasRealExistingData ? [] : initial.applications,
    portfolio: Array.isArray(parsed.portfolio) ? parsed.portfolio : hasRealExistingData ? [] : initial.portfolio,
    adminLogs: Array.isArray(parsed.adminLogs) ? parsed.adminLogs : hasRealExistingData ? [] : initial.adminLogs,
    deletedBillboardAdIds: Array.isArray(parsed.deletedBillboardAdIds) ? parsed.deletedBillboardAdIds : [],
    deletedUserIds: Array.isArray(parsed.deletedUserIds) ? parsed.deletedUserIds : [],
    billboardAds: (Array.isArray(parsed.billboardAds)
      ? parsed.billboardAds
      : hasRealExistingData
        ? []
        : structuredClone(INITIAL_BILLBOARD_ADS)
    ).filter(
      (ad) => !(Array.isArray(parsed.deletedBillboardAdIds) && parsed.deletedBillboardAdIds.includes(ad.id))
    ),
    partners: Array.isArray(parsed.partners) ? parsed.partners : hasRealExistingData ? [] : initial.partners,
    problemRequests: Array.isArray(parsed.problemRequests) ? parsed.problemRequests : [],
    contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
    adminNotifications: Array.isArray(parsed.adminNotifications) ? parsed.adminNotifications : [],
    registrationDrafts: Array.isArray(parsed.registrationDrafts) ? parsed.registrationDrafts : [],
    conversations: Array.isArray(parsed.conversations) ? parsed.conversations : hasRealExistingData ? [] : initial.conversations,
    espacePosts: Array.isArray(parsed.espacePosts) ? parsed.espacePosts : hasRealExistingData ? [] : initial.espacePosts,
    waitingDemands: Array.isArray(parsed.waitingDemands) ? parsed.waitingDemands : hasRealExistingData ? [] : initial.waitingDemands,
    urgentBroadcasts: Array.isArray(parsed.urgentBroadcasts) ? parsed.urgentBroadcasts : [],
    traceabilityJournal: Array.isArray(parsed.traceabilityJournal)
      ? parsed.traceabilityJournal
      : hasRealExistingData
        ? []
        : initial.traceabilityJournal,
    callLogs: Array.isArray(parsed.callLogs) ? parsed.callLogs : [],
    sosAlerts: Array.isArray(parsed.sosAlerts) ? parsed.sosAlerts : [],
    cvLogs: Array.isArray(parsed.cvLogs) ? parsed.cvLogs : [],
    assistantMetrics: { ...initial.assistantMetrics, ...(parsed.assistantMetrics || {}) },
    subscriptionConfig: { ...initial.subscriptionConfig, ...(parsed.subscriptionConfig || {}) },
    siteSettings: { ...initial.siteSettings, ...(parsed.siteSettings || {}) },
    exchangeRates: parsed.exchangeRates || initial.exchangeRates,
    visitorStats:
      parsed.visitorStats && typeof parsed.visitorStats === 'object'
        ? {
            total: Math.max(0, Number(parsed.visitorStats.total) || 0),
            dailyLog:
              parsed.visitorStats.dailyLog && typeof parsed.visitorStats.dailyLog === 'object'
                ? parsed.visitorStats.dailyLog
                : {},
          }
        : { total: 0, dailyLog: {} },
    broadcasts: Array.isArray(parsed.broadcasts) ? parsed.broadcasts : [],
    staffPosts:
      Array.isArray(parsed.staffPosts) && parsed.staffPosts.length > 0
        ? parsed.staffPosts
        : structuredClone(INITIAL_STAFF_POSTS),
    employeeDossiers: Array.isArray(parsed.employeeDossiers) ? parsed.employeeDossiers : [],
    postAccessCodes: Array.isArray(parsed.postAccessCodes) ? parsed.postAccessCodes : [],
    employeeActivityLogs: Array.isArray(parsed.employeeActivityLogs) ? parsed.employeeActivityLogs : [],
    hierarchyReports: Array.isArray(parsed.hierarchyReports) ? parsed.hierarchyReports : [],
    employeePayments: Array.isArray(parsed.employeePayments) ? parsed.employeePayments : [],
    identityVerifications: Array.isArray(parsed.identityVerifications) ? parsed.identityVerifications : [],
    patronDelegatedAuth:
      parsed.patronDelegatedAuth && typeof parsed.patronDelegatedAuth === 'object'
        ? {
            directeurAdjointCanValidateIds: Boolean(parsed.patronDelegatedAuth.directeurAdjointCanValidateIds),
            secretaireCanPrepareIdList: parsed.patronDelegatedAuth.secretaireCanPrepareIdList !== false,
            delegueCanVerifyCityIds: Boolean(parsed.patronDelegatedAuth.delegueCanVerifyCityIds),
            updatedAt: parsed.patronDelegatedAuth.updatedAt || new Date().toISOString(),
          }
        : initial.patronDelegatedAuth,
    patronSecurityAlerts: Array.isArray(parsed.patronSecurityAlerts) ? parsed.patronSecurityAlerts : [],
    cielOuvertSchedule:
      parsed.cielOuvertSchedule && typeof parsed.cielOuvertSchedule === 'object'
        ? { ...initial.cielOuvertSchedule, ...parsed.cielOuvertSchedule }
        : initial.cielOuvertSchedule,
    cielOuvertTables: Array.isArray(parsed.cielOuvertTables) ? parsed.cielOuvertTables : [],
    cielOuvertOrders: Array.isArray(parsed.cielOuvertOrders) ? parsed.cielOuvertOrders : [],
    countryRestrictions:
      parsed.countryRestrictions && typeof parsed.countryRestrictions === 'object'
        ? normalizeCountryRestrictions(parsed.countryRestrictions)
        : {},
    boss2faRecoveryQuestion:
      typeof parsed.boss2faRecoveryQuestion === 'string' && parsed.boss2faRecoveryQuestion.trim()
        ? parsed.boss2faRecoveryQuestion.trim().slice(0, 200)
        : 'Quel est le nom de votre plateforme mondiale ?',
    boss2faRecoveryAnswerHash:
      typeof parsed.boss2faRecoveryAnswerHash === 'string' && parsed.boss2faRecoveryAnswerHash.trim()
        ? parsed.boss2faRecoveryAnswerHash
        : null,
    bossKnownDevices: Array.isArray(parsed.bossKnownDevices) ? parsed.bossKnownDevices.slice(0, 50) : [],
    bossRealtimeAlerts: Array.isArray(parsed.bossRealtimeAlerts) ? parsed.bossRealtimeAlerts.slice(0, 150) : [],
    bossSettings:
      parsed.bossSettings && typeof parsed.bossSettings === 'object'
        ? {
            resendApiKey:
              typeof parsed.bossSettings.resendApiKey === 'string' ? parsed.bossSettings.resendApiKey.trim() : '',
            resendApiKeyEnc:
              typeof parsed.bossSettings.resendApiKeyEnc === 'string' ? parsed.bossSettings.resendApiKeyEnc.trim() : '',
            resendFromEmail:
              typeof parsed.bossSettings.resendFromEmail === 'string' && parsed.bossSettings.resendFromEmail.trim()
                ? parsed.bossSettings.resendFromEmail.trim()
                : 'contact@nayopro.pro',
            updatedAt: typeof parsed.bossSettings.updatedAt === 'string' ? parsed.bossSettings.updatedAt : undefined,
            updatedBy: typeof parsed.bossSettings.updatedBy === 'string' ? parsed.bossSettings.updatedBy : undefined,
          }
        : initial.bossSettings,
    remarquesClients: Array.isArray(parsed.remarquesClients) ? parsed.remarquesClients.slice(0, 500) : [],
    chatSignalements: Array.isArray(parsed.chatSignalements) ? parsed.chatSignalements.slice(0, 300) : [],
    chatBlockedIdentities:
      parsed.chatBlockedIdentities && typeof parsed.chatBlockedIdentities === 'object'
        ? parsed.chatBlockedIdentities
        : {},
    commerceProducts: Array.isArray(parsed.commerceProducts) ? parsed.commerceProducts : [],
    commerceOrders: Array.isArray(parsed.commerceOrders) ? parsed.commerceOrders : [],
    commerceDisputes: Array.isArray(parsed.commerceDisputes) ? parsed.commerceDisputes : [],
    commerceReviews: Array.isArray(parsed.commerceReviews) ? parsed.commerceReviews : [],
    commerceWallets:
      parsed.commerceWallets && typeof parsed.commerceWallets === 'object' ? parsed.commerceWallets : {},
    sellerDisputeLosses:
      parsed.sellerDisputeLosses && typeof parsed.sellerDisputeLosses === 'object'
        ? parsed.sellerDisputeLosses
        : {},
    nayoCommissionTotalUsd:
      typeof parsed.nayoCommissionTotalUsd === 'number' && Number.isFinite(parsed.nayoCommissionTotalUsd)
        ? parsed.nayoCommissionTotalUsd
        : 0,
    fileMetadata: Array.isArray(parsed.fileMetadata) ? parsed.fileMetadata : [],
    fileTrash: Array.isArray(parsed.fileTrash) ? parsed.fileTrash : [],
  };

  let reencryptedLegacy = false;
  for (const u of nextState.users) {
    if (u.secretCodeEnc) {
      const dec = decryptSecretCodeWithMeta(u.secretCodeEnc);
      if (dec.plain && dec.usedLegacyKey) {
        u.secretCodeEnc = encryptSecretCode(dec.plain);
        reencryptedLegacy = true;
      }
    } else if (
      u.secretCodeHash &&
      (u.email === 'expert@test.com' ||
        u.email === 'entreprise@test.com' ||
        u.id.startsWith('usr-exp-') ||
        u.id.startsWith('usr-ven-') ||
        u.id.startsWith('usr-comp-'))
    ) {
      u.secretCodeEnc = encryptSecretCode('1234');
      reencryptedLegacy = true;
    }
  }
  let cleanedDemoBossPhones = false;
  const isBossDemoPhone = (val: unknown): boolean =>
    typeof val === 'string' && val.trim().length > 0 && isSamePhoneNumber(val, effectiveFounderPhone);
  for (const u of nextState.users) {
    if (u.role !== 'ADMIN' && u.id !== 'usr-admin-owner' && !isBossEmail(u.email) && isBossDemoPhone(u.phone)) {
      u.phone = '';
      cleanedDemoBossPhones = true;
    }
  }
  for (const p of nextState.providers) {
    if (isBossDemoPhone(p.phone)) {
      p.phone = '';
      cleanedDemoBossPhones = true;
    }
  }
  for (const m of nextState.materials) {
    if (isBossDemoPhone(m.sellerPhone)) {
      m.sellerPhone = '';
      cleanedDemoBossPhones = true;
    }
  }
  for (const c of nextState.conversations) {
    if (isBossDemoPhone(c.partnerPhone)) {
      const realPartner = c.partnerProviderId
        ? nextState.providers.find((p) => p.id === c.partnerProviderId)
        : undefined;
      c.partnerPhone = realPartner && realPartner.phone && !isBossDemoPhone(realPartner.phone) ? realPartner.phone : '';
      cleanedDemoBossPhones = true;
    }
  }
  for (const ep of nextState.espacePosts || []) {
    if (isBossDemoPhone(ep.authorPhone)) {
      ep.authorPhone = '';
      cleanedDemoBossPhones = true;
    }
  }

  let cleanedFakeAssistantSeed = false;
  if (nextState.assistantMetrics) {
    const am = nextState.assistantMetrics;
    const missing = Array.isArray(am.missingServiceRequests) ? am.missingServiceRequests : [];
    const hasSeedItem = missing.some((item) => item && item.id === 'ms-seed-1');
    if (hasSeedItem) {
      am.missingServiceRequests = missing.filter((item) => item && item.id !== 'ms-seed-1');
      if (
        am.totalConversations === 14 &&
        am.helpedCount === 11 &&
        am.pendingDemandsCreated === 1 &&
        am.voiceSearchCount === 3 &&
        am.photoSearchCount === 1 &&
        am.voiceRegisterCount === 2
      ) {
        am.totalConversations = 0;
        am.helpedCount = 0;
        am.pendingDemandsCreated = 0;
        am.voiceSearchCount = 0;
        am.photoSearchCount = 0;
        am.voiceRegisterCount = 0;
      }
      cleanedFakeAssistantSeed = true;
    }
  }

  const syncedMatricules = syncMatriculesAndProvinces(nextState, false);
  const syncedLinkedClEx = syncLinkedClientExpertRecords(nextState).changed;
  if (
    !options?.dryRun &&
    (cleanedFakeAssistantSeed ||
      cleanedDemoBossPhones ||
      reencryptedLegacy ||
      needsAdminSync ||
      missingAdmin ||
      syncedProvidersGeo ||
      syncedMatricules ||
      syncedLinkedClEx ||
      needsToutEn1Collections ||
      !parsed.siteSettings ||
      !parsed.visitorStats ||
      !Array.isArray(parsed.broadcasts) ||
      !fs.existsSync(DB_BACKUP_PATH))
  ) {
    saveDatabase(nextState);
  }
  return nextState;
}

/**
 * DÉFAUT 5 — Unifie et synchronise de façon bidirectionnelle les doublons CL / EX
 * appartenant à la même personne (sans jamais supprimer un enregistrement réel).
 */
export function normalizePersonName(name?: string | null): string {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(' ');
}

export interface ExistingProviderMatchResult {
  match: ExpertProfile | null;
  matchReason: 'userId' | 'providerId' | 'linkedPersonId' | 'email' | 'phone_and_name' | null;
  conflict: boolean;
  conflictingProvider: ExpertProfile | null;
  conflictReason: string | null;
}

/**
 * CONDITION 2 — Anti-doublon strict avant création de profil Expert/Pro.
 * - Rattachement automatique UNIQUEMENT si :
 *   même providerId, même userId, même linkedPersonId, OU même email non vide.
 * - Si SEUL le téléphone normalisé correspond :
 *   -> rattachement auto UNIQUEMENT si le nom normalisé correspond aussi ;
 *   -> sinon NE PAS fusionner en silence : retourner conflict=true pour décision manuelle Admin.
 */
export function findExistingLinkedProviderForClient(
  db: DatabaseState,
  user: Pick<UserAccount, 'id' | 'providerId' | 'linkedPersonId' | 'email' | 'phone' | 'name'>,
  opts?: { targetName?: string; targetCategory?: string }
): ExistingProviderMatchResult {
  const providers = (Array.isArray(db.providers) ? db.providers : []).filter(
    (p) => p && !p.archived && !p.mergedInto
  );
  const normEmail = (e?: string | null) => String(e || '').trim().toLowerCase();
  const normPhone = (p?: string | null) => {
    const n = normalizePhoneDigits(p);
    return n.length >= 9 ? n.slice(-9) : '';
  };
  const userEmail = normEmail(user.email);
  const userPhone = normPhone(user.phone);
  const userNameNorm = normalizePersonName(opts?.targetName || user.name);
  const accountNameNorm = normalizePersonName(user.name);

  const pickBest = (list: ExpertProfile[]) => {
    if (list.length === 0) return null;
    const cat = opts?.targetCategory ? opts.targetCategory.toUpperCase() : '';
    const sameCat = cat ? list.filter((p) => (p.accountCategory || '').toUpperCase() === cat) : [];
    const pool = sameCat.length > 0 ? sameCat : list;
    return [...pool].sort((a, b) => {
      const aActive = a.subscriptionStatus === 'ACTIF' ? 1 : 0;
      const bActive = b.subscriptionStatus === 'ACTIF' ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      const aEnd = a.subscriptionEndAt ? Date.parse(a.subscriptionEndAt) || 0 : 0;
      const bEnd = b.subscriptionEndAt ? Date.parse(b.subscriptionEndAt) || 0 : 0;
      return bEnd - aEnd;
    })[0];
  };

  if (user.providerId) {
    const direct = providers.find((p) => p.id === user.providerId);
    if (direct) return { match: direct, matchReason: 'providerId', conflict: false, conflictingProvider: null, conflictReason: null };
  }
  const byUserId = pickBest(providers.filter((p) => p.userId && p.userId === user.id));
  if (byUserId) return { match: byUserId, matchReason: 'userId', conflict: false, conflictingProvider: null, conflictReason: null };

  if (user.linkedPersonId) {
    const byPerson = pickBest(providers.filter((p) => p.linkedPersonId && p.linkedPersonId === user.linkedPersonId));
    if (byPerson) return { match: byPerson, matchReason: 'linkedPersonId', conflict: false, conflictingProvider: null, conflictReason: null };
  }
  if (userEmail && userEmail.length >= 5) {
    const byEmail = pickBest(providers.filter((p) => normEmail(p.email) === userEmail));
    if (byEmail) return { match: byEmail, matchReason: 'email', conflict: false, conflictingProvider: null, conflictReason: null };
  }

  if (userPhone) {
    const phoneMatches = providers.filter((p) => normPhone(p.phone) === userPhone || normPhone(p.whatsapp) === userPhone);
    if (phoneMatches.length > 0) {
      const sameNameMatches = phoneMatches.filter((p) => {
        const pn = normalizePersonName(p.name);
        return Boolean(pn && (pn === userNameNorm || pn === accountNameNorm));
      });
      if (sameNameMatches.length > 0) {
        return {
          match: pickBest(sameNameMatches),
          matchReason: 'phone_and_name',
          conflict: false,
          conflictingProvider: null,
          conflictReason: null,
        };
      }
      const other = pickBest(phoneMatches)!;
      return {
        match: null,
        matchReason: null,
        conflict: true,
        conflictingProvider: other,
        conflictReason: `Le numéro ${user.phone} est déjà utilisé par un autre profil (${other.matricule || other.id} — ${other.name}). Fusion automatique bloquée : validation manuelle Administrateur requise.`,
      };
    }
  }

  return { match: null, matchReason: null, conflict: false, conflictingProvider: null, conflictReason: null };
}

export function syncLinkedClientExpertRecords(
  db: DatabaseState,
  seed?: { userId?: string; providerId?: string; forcePhone?: string; clearPhone?: boolean; forceSubscriptionFromProvider?: boolean }
): { changed: boolean; linkedPairs: number; phoneConflicts: Array<{ phone: string; userName: string; providerName: string; providerMatricule?: string }> } {
  const users = Array.isArray(db.users) ? db.users : [];
  const providers = Array.isArray(db.providers) ? db.providers : [];
  const normEmail = (e?: string | null) => String(e || '').trim().toLowerCase();
  const normPhone = (p?: string | null) => {
    const n = normalizePhoneDigits(p);
    return n.length >= 9 ? n.slice(-9) : '';
  };

  let changed = false;
  let linkedPairs = 0;
  const phoneConflicts: Array<{ phone: string; userName: string; providerName: string; providerMatricule?: string }> = [];

  // Regrouper par personne logique (union-find strict : téléphone seul interdit sans même nom)
  const nodes: Array<{ kind: 'U' | 'P'; idx: number; normName: string }> = [];
  const parent: number[] = [];
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const userNodeById = new Map<string, number>();
  const provNodeById = new Map<string, number>();
  const byEmail = new Map<string, number>();
  const byPhoneAndName = new Map<string, number>();
  const byPhoneAny = new Map<string, number[]>();
  const byLinkedPerson = new Map<string, number>();

  for (let i = 0; i < users.length; i += 1) {
    const u = users[i];
    if (!u || u.role === 'ADMIN' || u.inactiveCleanedAt || u.archived || u.mergedInto) continue;
    const nodeIdx = nodes.length;
    const normName = normalizePersonName(u.name);
    nodes.push({ kind: 'U', idx: i, normName });
    parent.push(nodeIdx);
    userNodeById.set(u.id, nodeIdx);
    if (u.linkedPersonId) {
      const prev = byLinkedPerson.get(u.linkedPersonId);
      if (prev !== undefined) union(prev, nodeIdx);
      else byLinkedPerson.set(u.linkedPersonId, nodeIdx);
    }
    const em = normEmail(u.email);
    if (em && em.length >= 5) {
      const prev = byEmail.get(em);
      if (prev !== undefined) union(prev, nodeIdx);
      else byEmail.set(em, nodeIdx);
    }
    const ph = normPhone(u.phone);
    if (ph) {
      if (normName) {
        const pnKey = `${ph}::${normName}`;
        const prev = byPhoneAndName.get(pnKey);
        if (prev !== undefined) union(prev, nodeIdx);
        else byPhoneAndName.set(pnKey, nodeIdx);
      }
      const list = byPhoneAny.get(ph) || [];
      list.push(nodeIdx);
      byPhoneAny.set(ph, list);
    }
  }

  for (let i = 0; i < providers.length; i += 1) {
    const p = providers[i];
    if (!p || p.archived || p.mergedInto) continue;
    const nodeIdx = nodes.length;
    const normName = normalizePersonName(p.name);
    nodes.push({ kind: 'P', idx: i, normName });
    parent.push(nodeIdx);
    provNodeById.set(p.id, nodeIdx);
    if (p.linkedPersonId) {
      const prev = byLinkedPerson.get(p.linkedPersonId);
      if (prev !== undefined) union(prev, nodeIdx);
      else byLinkedPerson.set(p.linkedPersonId, nodeIdx);
    }
    if (p.userId) {
      const un = userNodeById.get(p.userId);
      if (un !== undefined) union(un, nodeIdx);
    }
    const em = normEmail(p.email);
    if (em && em.length >= 5) {
      const prev = byEmail.get(em);
      if (prev !== undefined) union(prev, nodeIdx);
      else byEmail.set(em, nodeIdx);
    }
    const ph = normPhone(p.phone);
    if (ph) {
      if (normName) {
        const pnKey = `${ph}::${normName}`;
        const prev = byPhoneAndName.get(pnKey);
        if (prev !== undefined) union(prev, nodeIdx);
        else byPhoneAndName.set(pnKey, nodeIdx);
      }
      const others = byPhoneAny.get(ph) || [];
      for (const oIdx of others) {
        const oNode = nodes[oIdx];
        if (oNode.kind === 'U' && find(oIdx) !== find(nodeIdx)) {
          if (oNode.normName !== normName) {
            phoneConflicts.push({
              phone: p.phone,
              userName: users[oNode.idx].name,
              providerName: p.name,
              providerMatricule: p.matricule,
            });
          }
        }
      }
    }
  }

  for (const u of users) {
    if (!u || u.role === 'ADMIN' || u.archived || u.mergedInto || !u.providerId) continue;
    const un = userNodeById.get(u.id);
    const pn = provNodeById.get(u.providerId);
    if (un !== undefined && pn !== undefined) union(un, pn);
  }

  const groups = new Map<number, Array<{ kind: 'U' | 'P'; idx: number; normName: string }>>();
  for (let i = 0; i < nodes.length; i += 1) {
    const r = find(i);
    const list = groups.get(r) || [];
    list.push(nodes[i]);
    groups.set(r, list);
  }

  const nowMs = Date.now();
  const parseEnd = (iso?: string | null) => {
    if (!iso) return 0;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : 0;
  };
  const isFutureActive = (s?: string | null, endIso?: string | null) => {
    if (s !== 'ACTIF') return false;
    const endMs = parseEnd(endIso);
    return endMs === 0 || endMs > nowMs;
  };
  const subRank = (s?: string | null) =>
    s === 'ACTIF' ? 4 : s === 'EN ATTENTE' ? 3 : s === 'EXPIRÉ' ? 2 : s === 'INACTIF' ? 1 : 0;

  for (const members of groups.values()) {
    const gUsers = members.filter((m) => m.kind === 'U').map((m) => users[m.idx]);
    const gProvs = members.filter((m) => m.kind === 'P').map((m) => providers[m.idx]);
    if (gUsers.length === 0 || gProvs.length === 0) continue;
    if (gUsers.length + gProvs.length < 2) continue;
    linkedPairs += 1;

    const isSeedGroup = Boolean(
      (seed?.userId && gUsers.some((u) => u.id === seed.userId)) ||
      (seed?.providerId && gProvs.some((p) => p.id === seed.providerId))
    );

    const existingPersonId =
      gUsers.find((u) => u.linkedPersonId)?.linkedPersonId ||
      gProvs.find((p) => p.linkedPersonId)?.linkedPersonId ||
      `person-${gUsers[0].id}`;

    // Téléphone canonique partagé
    let sharedPhone = '';
    if (isSeedGroup && seed?.clearPhone) {
      sharedPhone = '';
    } else if (isSeedGroup && typeof seed?.forcePhone === 'string' && seed.forcePhone.trim()) {
      sharedPhone = seed.forcePhone.trim();
    } else {
      sharedPhone =
        gUsers.find((u) => u.phone && normPhone(u.phone))?.phone ||
        gProvs.find((p) => p.phone && normPhone(p.phone))?.phone ||
        gUsers.find((u) => u.phone)?.phone ||
        gProvs.find((p) => p.phone)?.phone ||
        '';
    }

    // Condition 3 : Un ACTIF futur validé par l'admin ne doit JAMAIS être écrasé par EN ATTENTE.
    // Entre plusieurs ACTIF, prendre la date de fin la plus tardive.
    let bestProv = gProvs[0];
    if (isSeedGroup && seed?.forceSubscriptionFromProvider && seed?.providerId) {
      bestProv = gProvs.find((p) => p.id === seed.providerId) || bestProv;
    } else {
      for (const p of gProvs) {
        const pFut = isFutureActive(p.subscriptionStatus, p.subscriptionEndAt);
        const bFut = isFutureActive(bestProv.subscriptionStatus, bestProv.subscriptionEndAt);
        if (pFut && !bFut) {
          bestProv = p;
        } else if (pFut === bFut) {
          const rP = subRank(p.subscriptionStatus);
          const rB = subRank(bestProv.subscriptionStatus);
          if (rP > rB) {
            bestProv = p;
          } else if (rP === rB) {
            if (parseEnd(p.subscriptionEndAt) > parseEnd(bestProv.subscriptionEndAt)) bestProv = p;
          }
        }
      }
    }

    const bestUserActive = gUsers.find((u) => isFutureActive(u.subscriptionStatus, u.subscriptionEndAt));
    const bestSubStatus =
      bestProv && isFutureActive(bestProv.subscriptionStatus, bestProv.subscriptionEndAt)
        ? 'ACTIF'
        : bestUserActive
          ? 'ACTIF'
          : bestProv?.subscriptionStatus;
    const bestSubStart =
      bestSubStatus === 'ACTIF'
        ? (isFutureActive(bestProv?.subscriptionStatus, bestProv?.subscriptionEndAt)
            ? bestProv?.subscriptionStartAt
            : bestUserActive?.subscriptionStartAt) || bestProv?.subscriptionStartAt || null
        : bestProv?.subscriptionStartAt || null;
    const bestSubEnd =
      bestSubStatus === 'ACTIF'
        ? (() => {
            const pEnd = isFutureActive(bestProv?.subscriptionStatus, bestProv?.subscriptionEndAt)
              ? parseEnd(bestProv?.subscriptionEndAt)
              : 0;
            const uEnd = bestUserActive ? parseEnd(bestUserActive.subscriptionEndAt) : 0;
            if (pEnd >= uEnd && pEnd > 0) return bestProv!.subscriptionEndAt || null;
            if (uEnd > 0) return bestUserActive!.subscriptionEndAt || null;
            return bestProv?.subscriptionEndAt || null;
          })()
        : bestProv?.subscriptionEndAt || null;
    const bestSubCat = bestProv?.subscriptionCategory || bestUserActive?.subscriptionCategory;

    for (const u of gUsers) {
      if (u.linkedPersonId !== existingPersonId) {
        u.linkedPersonId = existingPersonId;
        changed = true;
      }
      if (!u.providerId && bestProv?.id) {
        u.providerId = bestProv.id;
        changed = true;
      }
      if (isSeedGroup && (seed?.clearPhone || (typeof seed?.forcePhone === 'string' && seed.forcePhone.trim()))) {
        if (u.phone !== sharedPhone) {
          u.phone = sharedPhone;
          changed = true;
        }
      } else if (!u.phone && sharedPhone) {
        u.phone = sharedPhone;
        changed = true;
      }
      if (bestSubStatus) {
        if (u.subscriptionStatus !== bestSubStatus) {
          u.subscriptionStatus = bestSubStatus;
          changed = true;
        }
        if ((u.subscriptionStartAt || null) !== (bestSubStart || null)) {
          u.subscriptionStartAt = bestSubStart || null;
          changed = true;
        }
        if ((u.subscriptionEndAt || null) !== (bestSubEnd || null)) {
          u.subscriptionEndAt = bestSubEnd || null;
          changed = true;
        }
        if (bestSubCat && u.subscriptionCategory !== bestSubCat) {
          u.subscriptionCategory = bestSubCat;
          changed = true;
        }
      }
      // Hydrater les rôles connus côté serveur
      const roleSet = new Set<string>(['CLIENT', ...(Array.isArray(u.roles) ? u.roles : [])]);
      if (u.role === 'ENTREPRISE') roleSet.add('ENTREPRISE');
      if (u.role === 'PRESTATAIRE') {
        for (const gp of gProvs) roleSet.add(gp.accountCategory || 'EXPERT');
      } else {
        for (const gp of gProvs) roleSet.add(gp.accountCategory || 'EXPERT');
      }
      const nextRoles = Array.from(roleSet);
      if (JSON.stringify(u.roles || []) !== JSON.stringify(nextRoles)) {
        u.roles = nextRoles;
        changed = true;
      }
    }

    for (const p of gProvs) {
      if (p.linkedPersonId !== existingPersonId) {
        p.linkedPersonId = existingPersonId;
        changed = true;
      }
      if (isSeedGroup && (seed?.clearPhone || (typeof seed?.forcePhone === 'string' && seed.forcePhone.trim()))) {
        if (p.phone !== sharedPhone) {
          p.phone = sharedPhone;
          p.whatsapp = sharedPhone;
          changed = true;
        }
      } else if (!p.phone && sharedPhone) {
        p.phone = sharedPhone;
        p.whatsapp = sharedPhone;
        changed = true;
      }
      if (bestSubStatus && (isSeedGroup || p.subscriptionStatus !== bestSubStatus || (p.subscriptionEndAt || null) !== (bestSubEnd || null))) {
        p.subscriptionStatus = bestSubStatus;
        p.subscriptionStartAt = bestSubStart || null;
        p.subscriptionEndAt = bestSubEnd || null;
        if (bestSubCat) p.subscriptionCategory = bestSubCat;
        changed = true;
      }
    }
  }

  return { changed, linkedPairs, phoneConflicts };
}

function tryRecoverFromVaultBackups(): DatabaseState | null {
  try {
    const vaultDir = path.resolve(
      process.env.BACKUP_DIR?.trim() || path.join(path.dirname(DATA_DIR), 'nayopro-backups-vault')
    );
    if (!fs.existsSync(vaultDir)) return null;
    const files = fs
      .readdirSync(vaultDir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => {
        const full = path.join(vaultDir, f);
        try {
          return { full, mtimeMs: fs.statSync(full).mtimeMs };
        } catch {
          return { full, mtimeMs: 0 };
        }
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    for (const file of files) {
      try {
        const raw = fs.readFileSync(file.full, 'utf8');
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const candidate = (
          parsed && typeof parsed === 'object' && parsed.data && typeof parsed.data === 'object'
            ? parsed.data
            : parsed
        ) as Partial<DatabaseState>;
        if (candidate && typeof candidate === 'object' && (Array.isArray(candidate.users) || Array.isArray(candidate.providers))) {
          console.warn(`[PROTECTION DONNÉES] Restauration automatique depuis sauvegarde coffre : ${path.basename(file.full)}`);
          return hydrateStateFromParsed(candidate, { dryRun: true });
        }
      } catch {
        // Essaie la sauvegarde précédente
      }
    }
  } catch {
    // Ignore erreur d'accès au répertoire de sauvegardes
  }
  return null;
}

function loadDatabase(): DatabaseState {
  const hadExistingDbFile = fs.existsSync(DB_PATH) || fs.existsSync(DB_BACKUP_PATH);
  for (const candidate of [DB_PATH, DB_BACKUP_PATH]) {
    try {
      if (fs.existsSync(candidate)) {
        const raw = fs.readFileSync(candidate, 'utf8');
        const parsed = JSON.parse(raw) as Partial<DatabaseState>;
        if (parsed && typeof parsed === 'object') {
          dbWriteProtectedDueToCorruptFile = false;
          return hydrateStateFromParsed(parsed);
        }
      }
    } catch (err) {
      console.error(`Erreur lecture ${candidate}, tentative fichier suivant:`, err);
    }
  }

  // RÈGLE 18 : Si un fichier de base réel existait déjà mais est illisible, NE JAMAIS l'écraser par des exemples !
  if (hadExistingDbFile) {
    try {
      if (fs.existsSync(DB_PATH)) {
        const quarantinePath = `${DB_PATH}.corrupt-${Date.now()}.json`;
        fs.copyFileSync(DB_PATH, quarantinePath);
        console.error(`[PROTECTION DONNÉES] Base principale illisible mise en quarantaine : ${quarantinePath}`);
      }
    } catch (qErr) {
      console.error('[PROTECTION DONNÉES] Impossible de copier le fichier corrompu:', qErr);
    }
    const recoveredFromVault = tryRecoverFromVaultBackups();
    if (recoveredFromVault) {
      dbWriteProtectedDueToCorruptFile = false;
      saveDatabase(recoveredFromVault);
      return recoveredFromVault;
    }
    dbWriteProtectedDueToCorruptFile = true;
    console.error(
      '[PROTECTION DONNÉES] Base existante illisible et aucune sauvegarde coffre lisible. Mode lecture protégée activé : aucune donnée démo écrite sur disque.'
    );
    const emptyProtected = hydrateStateFromParsed(
      {
        users: [],
        providers: [],
        materials: [],
        machineryFleet: [],
        quotes: [],
        invoices: [],
        reviews: [],
        reports: [],
        payments: [],
        jobs: [],
        applications: [],
        portfolio: [],
        adminLogs: [],
        billboardAds: [],
        partners: [],
        conversations: [],
        espacePosts: [],
        waitingDemands: [],
        traceabilityJournal: [],
      },
      { dryRun: true }
    );
    return emptyProtected;
  }

  const initial = createInitialState();
  saveDatabase(initial);
  return initial;
}

let db: DatabaseState = loadDatabase();

function isPlaceholderMediaUrl(url: unknown): boolean {
  if (typeof url !== 'string') return true;
  const trimmed = url.trim();
  return !trimmed || trimmed === '/icon-512.png' || trimmed === 'icon-512.png';
}

export function restoreDatabaseFromBackup(backupData: Partial<DatabaseState>): DatabaseState {
  const safeBackup = stripUnsafeKeys(backupData);
  const existingUsersById = new Map(db.users.map((u) => [u.id, u]));
  const existingUsersByMatricule = new Map(
    db.users.filter((u) => u.matricule).map((u) => [String(u.matricule).toUpperCase(), u])
  );
  const existingAdsById = new Map((db.billboardAds || []).map((ad) => [ad.id, ad]));
  const existingProvidersById = new Map((db.providers || []).map((p) => [p.id, p]));

  const hydratedUsers = Array.isArray(safeBackup.users)
    ? safeBackup.users.map((rawUser) => {
        if (!rawUser || typeof rawUser !== 'object') return rawUser;
        const u = rawUser as StoredUser;
        const prev =
          existingUsersById.get(u.id) ||
          (u.matricule ? existingUsersByMatricule.get(String(u.matricule).toUpperCase()) : undefined);
        if (!prev) return u;
        return {
          ...u,
          passwordHash: u.passwordHash || prev.passwordHash,
          secretCodeHash: u.secretCodeHash || prev.secretCodeHash,
          secretCodeEnc: u.secretCodeEnc || prev.secretCodeEnc,
          sessionVersion: typeof u.sessionVersion === 'number' ? u.sessionVersion : prev.sessionVersion,
        };
      })
    : safeBackup.users;

  // RÈGLE 18 : Préserver les URLs médias (vidéos/photos) existantes si l'entrée restaurée a un média vide ou placeholder
  const hydratedBillboardAds = Array.isArray(safeBackup.billboardAds)
    ? safeBackup.billboardAds.map((rawAd) => {
        if (!rawAd || typeof rawAd !== 'object') return rawAd;
        const ad = rawAd as BillboardAd;
        const prev = existingAdsById.get(ad.id);
        if (!prev) return ad;
        const prevHasVideo = Boolean(prev.videoUrl || prev.videoDataUrl || prev.mediaType === 'VIDEO');
        const nextHasVideo = Boolean(ad.videoUrl || ad.videoDataUrl || ad.mediaType === 'VIDEO');
        const prevMediaItems = Array.isArray(prev.mediaItems) ? prev.mediaItems : [];
        const nextMediaItems = Array.isArray(ad.mediaItems) ? ad.mediaItems : [];
        return {
          ...ad,
          imageUrl: isPlaceholderMediaUrl(ad.imageUrl) && !isPlaceholderMediaUrl(prev.imageUrl) ? prev.imageUrl : ad.imageUrl,
          videoUrl: ad.videoUrl || (prevHasVideo && !nextHasVideo ? prev.videoUrl : ad.videoUrl),
          videoDataUrl: ad.videoDataUrl || (prevHasVideo && !nextHasVideo ? prev.videoDataUrl : ad.videoDataUrl),
          mediaType: !nextHasVideo && prevHasVideo && isPlaceholderMediaUrl(ad.imageUrl) ? 'VIDEO' : ad.mediaType,
          mediaItems: nextMediaItems.length > 0 ? nextMediaItems : prevMediaItems.length > 0 ? prevMediaItems : ad.mediaItems,
        };
      })
    : safeBackup.billboardAds;

  const hydratedProviders = Array.isArray(safeBackup.providers)
    ? safeBackup.providers.map((rawProv) => {
        if (!rawProv || typeof rawProv !== 'object') return rawProv;
        const p = rawProv as ExpertProfile;
        const prev = existingProvidersById.get(p.id);
        if (!prev) return p;
        return {
          ...p,
          photoUrl: !isPlaceholderMediaUrl(p.photoUrl) ? p.photoUrl : prev.photoUrl || p.photoUrl,
          avatarDataUrl: p.avatarDataUrl || prev.avatarDataUrl,
          companyLogoDataUrl: p.companyLogoDataUrl || prev.companyLogoDataUrl,
        };
      })
    : safeBackup.providers;

  const mergedInput: Partial<DatabaseState> = {
    ...safeBackup,
    ...(hydratedUsers !== undefined ? { users: hydratedUsers } : {}),
    ...(hydratedBillboardAds !== undefined ? { billboardAds: hydratedBillboardAds } : {}),
    ...(hydratedProviders !== undefined ? { providers: hydratedProviders } : {}),
    adminCredentialHash: db.adminCredentialHash,
    adminPinHash: db.adminPinHash,
    adminEmailOverride: safeBackup.adminEmailOverride ?? db.adminEmailOverride,
  };
  dbWriteProtectedDueToCorruptFile = false;
  const restored = hydrateStateFromParsed(mergedInput);
  db = restored;
  saveDatabase(db);
  return db;
}

const SAFE_MERGE_ARRAY_KEYS: ReadonlyArray<keyof DatabaseState> = [
  'users',
  'providers',
  'partners',
  'departments',
  'materials',
  'materialOrders',
  'machineryFleet',
  'machineryRentals',
  'marketingPosters',
  'quotes',
  'invoices',
  'reviews',
  'reports',
  'payments',
  'jobs',
  'applications',
  'portfolio',
  'adminLogs',
  'billboardAds',
  'bibliothequeLivres',
  'bibliothequeAuteurs',
  'bibliothequeAchats',
  'problemRequests',
  'contactMessages',
  'adminNotifications',
  'registrationDrafts',
  'conversations',
  'espacePosts',
  'waitingDemands',
  'urgentBroadcasts',
  'traceabilityJournal',
  'callLogs',
  'sosAlerts',
  'cvLogs',
  'broadcasts',
  'staffPosts',
  'employeeDossiers',
  'employeeActivityLogs',
  'hierarchyReports',
  'employeePayments',
  'identityVerifications',
  'remarquesClients',
  'chatSignalements',
  'commerceProducts',
  'commerceOrders',
  'commerceDisputes',
  'commerceReviews',
  'fileMetadata',
  'fileTrash',
];

export function createPreRestoreSnapshot(): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const snapPath = path.join(DATA_DIR, `nayopro-pre-restore-${stamp}.json`);
    const resolvedSnap = path.resolve(snapPath);
    if (!resolvedSnap.startsWith(path.resolve(DATA_DIR) + path.sep)) {
      return false;
    }
    fs.writeFileSync(resolvedSnap, JSON.stringify(db, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('Erreur snapshot pré-restauration:', err);
    return false;
  }
}

export function safeMergeDatabaseFromBackup(
  rawBackupData: Partial<DatabaseState>
): { db: DatabaseState; verification: SafeRestoreVerificationResult } {
  const snapshotCreated = createPreRestoreSnapshot();
  const safeBackup = stripUnsafeKeys(rawBackupData) as Record<string, unknown>;

  const beforeSummary = computeSafeBackupSummary(db as unknown as Record<string, unknown>);
  const beforeUserIds = new Set(db.users.map((u) => u.id));
  const beforePaymentIds = new Set(db.payments.map((p) => p.id));

  const working = structuredClone(db) as unknown as Record<string, unknown>;
  let addedRecords = 0;
  let keptNewerRecords = 0;
  let migratedFieldsCount = 0;

  for (const key of SAFE_MERGE_ARRAY_KEYS) {
    const incomingVal = safeBackup[key];
    if (!Array.isArray(incomingVal)) continue;
    const mergedRes = mergeArrayLosslessById(working[key], incomingVal);
    working[key] = mergedRes.merged;
    addedRecords += mergedRes.addedCount;
    keptNewerRecords += mergedRes.keptNewerCount;
    migratedFieldsCount += mergedRes.migratedFieldsCount;
  }

  // Configurations : préserve toujours les clés existantes et plus récentes
  working.subscriptionConfig = mergeConfigObjectLossless(
    working.subscriptionConfig as Record<string, unknown>,
    safeBackup.subscriptionConfig
  );
  working.exchangeRates = mergeConfigObjectLossless(
    working.exchangeRates as Record<string, unknown>,
    safeBackup.exchangeRates
  );
  working.siteSettings = mergeConfigObjectLossless(
    working.siteSettings as Record<string, unknown>,
    safeBackup.siteSettings
  );

  // Conserve systématiquement les identifiants/secrets critiques de l'instance actuelle
  working.adminCredentialHash = db.adminCredentialHash;
  working.adminCredentialOverriddenAt = db.adminCredentialOverriddenAt;
  working.adminPinHash = db.adminPinHash;
  working.adminEmailOverride = db.adminEmailOverride;
  working.adminPhoneOverride = db.adminPhoneOverride;
  working.adminIpSecurity = db.adminIpSecurity;
  working.revokedAdminJtis = db.revokedAdminJtis;
  working.bossSettings = db.bossSettings;
  working.boss2faRecoveryAnswerHash = db.boss2faRecoveryAnswerHash;
  working.postAccessCodes = db.postAccessCodes;
  working.patronDelegatedAuth = db.patronDelegatedAuth;

  const mergedState = working as unknown as DatabaseState;

  // Vérification automatique : aucun ancien compte ni ancien paiement ne doit manquer
  const afterUserIds = new Set(mergedState.users.map((u) => u.id));
  const afterPaymentIds = new Set(mergedState.payments.map((p) => p.id));

  let missingOldUsersCount = 0;
  for (const id of beforeUserIds) {
    if (!afterUserIds.has(id)) missingOldUsersCount += 1;
  }
  let missingOldPaymentsCount = 0;
  for (const id of beforePaymentIds) {
    if (!afterPaymentIds.has(id)) missingOldPaymentsCount += 1;
  }

  // Sécurité absolue : n'écrit sur disque que si la vérification passe à 100%
  if (missingOldUsersCount === 0 && missingOldPaymentsCount === 0) {
    db = mergedState;
    saveDatabase(db);
  }

  const afterSummary = computeSafeBackupSummary(db as unknown as Record<string, unknown>);
  const verified = missingOldUsersCount === 0 && missingOldPaymentsCount === 0;

  return {
    db,
    verification: {
      ok: verified,
      verified,
      before: beforeSummary.counts,
      after: afterSummary.counts,
      beforeBreakdown: beforeSummary.breakdown,
      afterBreakdown: afterSummary.breakdown,
      missingOldUsersCount,
      missingOldPaymentsCount,
      addedRecords,
      keptNewerRecords,
      migratedFieldsCount,
      snapshotCreated,
      verifiedAt: new Date().toISOString(),
    },
  };
}

function activeDb(): DatabaseState {
  return previewStoreContext.getStore() || db;
}

export function isInPreviewStore(): boolean {
  return Boolean(previewStoreContext.getStore());
}

export function runInPreviewStore<T>(state: DatabaseState, fn: () => T): T {
  return previewStoreContext.run(state, fn);
}

export function createIsolatedPreviewState(): DatabaseState {
  const clone = structuredClone(db);
  const nowIso = new Date().toISOString();
  const previewUser: StoredUser = {
    id: CLIENT_PREVIEW_USER_ID,
    role: 'CLIENT',
    name: 'Client Aperçu (Mode Test Admin)',
    email: 'apercu.client@nayopro.test',
    phone: '+243000000000',
    matricule: 'TEST-CL-APERCU',
    province: 'Kinshasa',
    commune: 'Gombe',
    quartier: 'Centre-Ville',
    suspended: false,
    conditionsAccepted: true,
    conditionsAcceptedAt: nowIso,
    lastActiveAt: nowIso,
    createdAt: nowIso,
    passwordHash: '',
    sessionVersion: 1,
  };

  // Sécurité Règle 17 : aucune donnée privée d'un autre membre ni aucun secret ne doit exister dans le bac à sable Client
  clone.users = [previewUser];
  clone.providers = (clone.providers || [])
    .filter((p) => p && !p.archived && !p.mergedInto && p.subscriptionStatus === 'ACTIF')
    .map((p) => sanitizePublicProvider(p));
  clone.materials = (clone.materials || []).map((m) => sanitizePublicMaterial(m));
  clone.espacePosts = (clone.espacePosts || []).map((p) => sanitizePublicEspacePost(p));

  // Collections privées ou transactionnelles vidées dans le bac à sable
  clone.quotes = [];
  clone.materialOrders = [];
  clone.invoices = [];
  clone.payments = [];
  clone.applications = [];
  clone.adminLogs = [];
  clone.problemRequests = [];
  clone.contactMessages = [];
  clone.adminNotifications = [];
  clone.registrationDrafts = [];
  clone.conversations = [];
  clone.waitingDemands = [];
  clone.urgentBroadcasts = [];
  clone.traceabilityJournal = [];
  clone.callLogs = [];
  clone.sosAlerts = [];
  clone.cvLogs = [];
  clone.reports = [];
  clone.employeeDossiers = [];
  clone.postAccessCodes = [];
  clone.employeeActivityLogs = [];
  clone.hierarchyReports = [];
  clone.employeePayments = [];
  clone.identityVerifications = [];
  clone.patronSecurityAlerts = [];
  clone.cielOuvertOrders = [];
  clone.commerceOrders = [];
  clone.commerceDisputes = [];
  clone.commerceWallets = {};
  clone.sellerDisputeLosses = {};
  clone.machineryRentals = [];
  clone.remarquesClients = [];
  clone.chatSignalements = [];
  clone.chatBlockedIdentities = {};
  clone.bossRealtimeAlerts = [];
  clone.bossKnownDevices = [];
  clone.bossSettings = undefined;
  clone.boss2faRecoveryAnswerHash = null;
  clone.adminCredentialHash = null;
  clone.adminPinHash = null;
  clone.adminIpSecurity = undefined;
  clone.revokedAdminJtis = [];
  clone.blockedAttempts = [];
  clone.fileMetadata = [];
  clone.fileTrash = [];
  if (Array.isArray(clone.cielOuvertTables)) {
    clone.cielOuvertTables = clone.cielOuvertTables.map((t) => ({
      ...t,
      sellerPhone: '',
    }));
  }
  return clone;
}

export function getDatabasePersistenceHealth(): {
  healthy: boolean;
  writeProtected: boolean;
  lastError: string | null;
  lastErrorAt: string | null;
  lastSavedAt: string | null;
} {
  return {
    healthy: !dbWriteProtectedDueToCorruptFile && lastDatabaseSaveError === null,
    writeProtected: dbWriteProtectedDueToCorruptFile,
    lastError: dbWriteProtectedDueToCorruptFile
      ? 'Base protégée en écriture suite à un fichier corrompu détecté au démarrage.'
      : lastDatabaseSaveError?.message || null,
    lastErrorAt: lastDatabaseSaveError?.atIso || null,
    lastSavedAt: lastDatabaseSavedAt,
  };
}

export function saveDatabase(state?: DatabaseState): boolean {
  if (previewStoreContext.getStore()) {
    return true;
  }
  if (dbWriteProtectedDueToCorruptFile) {
    console.warn('[PROTECTION DONNÉES] Écriture disque bloquée : un fichier de base corrompu a été détecté au démarrage. Restaurez une sauvegarde validée avant toute écriture.');
    lastDatabaseSaveError = {
      message: 'Écriture disque bloquée (base protégée contre la corruption).',
      atIso: new Date().toISOString(),
    };
    return false;
  }
  const target = state || db;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const serialized = JSON.stringify(target, null, 2);
    const tmpPath = `${DB_PATH}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, serialized, 'utf8');
    fs.renameSync(tmpPath, DB_PATH);
    const tmpBackupPath = `${DB_BACKUP_PATH}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpBackupPath, serialized, 'utf8');
    fs.renameSync(tmpBackupPath, DB_BACKUP_PATH);
    lastDatabaseSaveError = null;
    lastDatabaseSavedAt = new Date().toISOString();
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur inconnue d’écriture disque.';
    lastDatabaseSaveError = { message, atIso: new Date().toISOString() };
    console.error('Erreur sauvegarde base locale:', err);
    return false;
  }
}

export function getDb(): DatabaseState {
  expireOutdatedSubscriptions();
  return activeDb();
}

export function sanitizeUser(user: StoredUser): UserAccount {
  const { passwordHash: _removed, secretCodeHash, secretCodeEnc: _enc, ...safe } = user;
  return {
    ...safe,
    hasSecretCode: Boolean(secretCodeHash || safe.hasSecretCode),
  };
}

export function sanitizeUserForAdmin(user: StoredUser): UserAccount {
  const safe = sanitizeUser(user);
  const decrypted = decryptSecretCode(user.secretCodeEnc);
  const finalCode = (decrypted && /^\d{4}$/.test(decrypted))
    ? decrypted
    : (user.adminVisibleCode && /^\d{4}$/.test(user.adminVisibleCode))
      ? user.adminVisibleCode
      : (user.codeSecret && /^\d{4}$/.test(user.codeSecret))
        ? user.codeSecret
        : undefined;
  return {
    ...safe,
    codeSecret: finalCode,
    adminVisibleCode: finalCode,
  };
}

export function sanitizePublicProvider(provider: ExpertProfile): ExpertProfile {
  // Sécurité Règle 22 : on ne divulgue jamais l'email, l'avenue, la parcelle, le téléphone,
  // ni aucun document privé (pièce d'identité KYC, diplôme, vidéo de vérification) publiquement.
  const safeCopy = {
    ...provider,
    verified: isExpertVerifiedStrict(provider),
    phone: '',
    email: '',
    hasContact: true,
    idDocumentDataUrl: undefined,
    regulatedCertDataUrl: undefined,
    diplomaDocUrl: undefined,
    verificationVideoDataUrl: undefined,
    avenue: undefined,
    parcelNumber: undefined,
    address: undefined,
  };
  return safeCopy;
}

export function sanitizePublicMaterial(material: MaterialItem): MaterialItem {
  return {
    ...material,
    sellerPhone: '',
  };
}

export function sanitizePublicEspacePost(post: EspacePost): EspacePost {
  return {
    ...post,
    authorPhone: '',
  };
}

function normalizeAdMediaItems(ad: BillboardAd): BillboardAd['mediaItems'] {
  if (Array.isArray(ad.mediaItems) && ad.mediaItems.length > 0) {
    return ad.mediaItems.map((m) => ({
      ...m,
      mediaUrl: m.mediaUrl || (m.dataUrl?.startsWith('https://') ? m.dataUrl : undefined),
    }));
  }
  const out: NonNullable<BillboardAd['mediaItems']> = [];
  if (ad.photoDataUrl) {
    out.push({
      id: `${ad.id}-m-photo`,
      type: 'PHOTO',
      dataUrl: ad.photoDataUrl,
      ...(ad.photoDataUrl.startsWith('https://') ? { mediaUrl: ad.photoDataUrl } : {}),
    });
  }
  if (ad.videoDataUrl) {
    out.push({
      id: `${ad.id}-m-video`,
      type: 'VIDEO',
      dataUrl: ad.videoDataUrl,
      ...(ad.videoDataUrl.startsWith('https://') ? { mediaUrl: ad.videoDataUrl } : {}),
      durationSec: ad.videoDurationSec,
    });
  }
  if (out.length === 0) {
    const fallbackUrl =
      (ad.mediaUrl && ad.mediaUrl.trim()) ||
      (ad.imageUrl && ad.imageUrl.trim()) ||
      resolveAdVisualImage(ad);
    const isVid = ad.mediaType === 'VIDEO' || /\.(mp4|webm|mov)(\?|$)/i.test(fallbackUrl);
    out.push({
      id: `${ad.id}-m-fallback`,
      type: isVid ? 'VIDEO' : 'PHOTO',
      dataUrl: fallbackUrl,
      mediaUrl: fallbackUrl.startsWith('https://') ? fallbackUrl : undefined,
      durationSec: ad.videoDurationSec,
    });
  }
  return out;
}

export function resolveBillboardAds(state: DatabaseState, publicOnly: boolean): BillboardAd[] {
  const supportPhone = state.siteSettings?.supportWhatsapp || ADMIN_SUPPORT_PHONE;
  const deletedSet = new Set(Array.isArray(state.deletedBillboardAdIds) ? state.deletedBillboardAdIds : []);
  const resolved = (state.billboardAds || []).filter((ad) => ad && !deletedSet.has(ad.id)).map((ad) => {
    const isExternal = ad.adType === 'externe' || ad.type === 'externe' || ad.providerId === 'externe-direct';
    const isFounder = !isExternal && Boolean(ad.isFounderAd || ad.providerId === 'admin-founder');
    const likedBy = Array.isArray(ad.likedBy) ? ad.likedBy : [];
    const comments = Array.isArray(ad.comments) ? ad.comments : [];
    const mediaItems = normalizeAdMediaItems(ad);
    const primaryMedia = mediaItems && mediaItems.length > 0 ? mediaItems[0] : undefined;
    const visualFallback = resolveAdVisualImage(ad);
    const primaryUrl = ad.mediaUrl || primaryMedia?.mediaUrl || primaryMedia?.dataUrl || ad.videoDataUrl || ad.photoDataUrl || visualFallback;
    const effectiveStatut: 'actif' | 'inactif' = ad.status === 'ACTIVE' ? 'actif' : 'inactif';
    const hasRealVideo = Boolean(
      ad.videoUrl ||
      ad.videoDataUrl ||
      (primaryMedia && primaryMedia.type === 'VIDEO') ||
      (typeof primaryUrl === 'string' && /\.(mp4|webm|mov)(\?|$)/i.test(primaryUrl))
    );
    const effectiveMediaType: 'VIDEO' | 'PHOTO' = hasRealVideo ? 'VIDEO' : 'PHOTO';

    if (isExternal) {
      const contact = (ad.numeroWhatsapp || ad.whatsappLink || '').trim();
      const companyName = (ad.nomSociete || ad.providerName || 'Partenaire').trim();
      return {
        ...ad,
        adType: 'externe' as const,
        type: 'externe' as const,
        nomSociete: companyName,
        numeroWhatsapp: contact,
        dateCreation: ad.dateCreation || ad.createdAt,
        statut: effectiveStatut,
        isFounderAd: false,
        providerName: companyName,
        whatsappLink: contact || undefined,
        hasContact: Boolean(contact),
        proofDataUrl: publicOnly ? undefined : ad.proofDataUrl,
        mediaItems,
        mediaUrl: primaryUrl,
        mediaType: effectiveMediaType,
        photoDataUrl: ad.photoDataUrl || mediaItems?.find((m) => m.type === 'PHOTO')?.mediaUrl || mediaItems?.find((m) => m.type === 'PHOTO')?.dataUrl,
        videoDataUrl: ad.videoDataUrl || mediaItems?.find((m) => m.type === 'VIDEO')?.mediaUrl || mediaItems?.find((m) => m.type === 'VIDEO')?.dataUrl,
        position: ad.position || 'HAUT',
        likedBy,
        likesCount: likedBy.length,
        comments,
      };
    }

    if (isFounder) {
      const founderContact = (ad.numeroWhatsapp || ad.whatsappLink || supportPhone || '').trim();
      return {
        ...ad,
        adType: 'compte' as const,
        type: 'compte' as const,
        compteId: ad.compteId || 'admin-founder',
        nomCompte: ad.nomCompte || state.siteSettings?.siteName || 'NAYOpro',
        numeroWhatsapp: founderContact,
        dateCreation: ad.dateCreation || ad.createdAt,
        statut: effectiveStatut,
        isFounderAd: true,
        providerName: state.siteSettings?.siteName || 'NAYOpro',
        whatsappLink: founderContact || undefined,
        hasContact: Boolean(founderContact),
        mediaItems,
        mediaUrl: primaryUrl,
        mediaType: effectiveMediaType,
        photoDataUrl: ad.photoDataUrl || mediaItems?.find((m) => m.type === 'PHOTO')?.mediaUrl || mediaItems?.find((m) => m.type === 'PHOTO')?.dataUrl,
        videoDataUrl: ad.videoDataUrl || mediaItems?.find((m) => m.type === 'VIDEO')?.mediaUrl || mediaItems?.find((m) => m.type === 'VIDEO')?.dataUrl,
        position: ad.position || 'HAUT',
        likedBy,
        likesCount: likedBy.length,
        comments,
      };
    }

    const linkedUser = state.users.find(
      (u) => (ad.linkedUserId && u.id === ad.linkedUserId) || (ad.providerId && u.providerId === ad.providerId)
    );
    const linkedProvider = state.providers.find(
      (p) => (ad.providerId && p.id === ad.providerId) || (linkedUser?.providerId && p.id === linkedUser.providerId)
    );

    const ownerSuspended = Boolean(linkedUser?.suspended);
    const provBlockedOrExpired = Boolean(
      linkedProvider && (linkedProvider.subscriptionStatus === 'SUSPENDU' || linkedProvider.subscriptionStatus === 'EXPIRÉ')
    );
    let effectiveStatus = ad.status;
    if (ad.status === 'ACTIVE' && (ownerSuspended || provBlockedOrExpired)) {
      effectiveStatus = 'EN PAUSE';
    }
    const accountName = linkedProvider?.name || linkedUser?.name || ad.nomCompte || ad.providerName;
    const explicitContact = (ad.numeroWhatsapp || ad.whatsappLink || '').trim();
    const resolvedContact = explicitContact || (!publicOnly ? (linkedProvider?.phone || linkedUser?.phone || '') : '');

    return {
      ...ad,
      adType: 'compte' as const,
      type: 'compte' as const,
      compteId: ad.compteId || linkedProvider?.id || linkedUser?.id || ad.providerId,
      nomCompte: accountName,
      numeroWhatsapp: explicitContact,
      dateCreation: ad.dateCreation || ad.createdAt,
      statut: effectiveStatus === 'ACTIVE' ? ('actif' as const) : ('inactif' as const),
      isFounderAd: false,
      status: effectiveStatus,
      providerName: accountName,
      providerCommune: linkedProvider?.currentCommune || linkedProvider?.commune || linkedUser?.commune || ad.providerCommune,
      providerProvince: linkedProvider?.currentProvince || linkedProvider?.province || linkedUser?.province || ad.providerProvince,
      providerRating: linkedProvider?.rating ?? ad.providerRating,
      linkedUserId: linkedUser?.id || ad.linkedUserId,
      linkedClientMatricule: linkedProvider?.matricule || linkedUser?.matricule || ad.linkedClientMatricule,
      linkedProfession: linkedProvider?.profession || ad.linkedProfession,
      linkedAvatarDataUrl: linkedProvider?.avatarDataUrl || linkedUser?.avatarDataUrl || ad.linkedAvatarDataUrl,
      linkedDispoNow: linkedProvider?.dispoNow ?? false,
      priceLabel: ad.priceLabel || linkedProvider?.priceLabel,
      whatsappLink: resolvedContact || undefined,
      hasContact: Boolean(explicitContact || !publicOnly),
      proofDataUrl: publicOnly ? undefined : ad.proofDataUrl,
      mediaItems,
      mediaUrl: primaryUrl,
      mediaType: effectiveMediaType,
      photoDataUrl: ad.photoDataUrl || mediaItems?.find((m) => m.type === 'PHOTO')?.mediaUrl || mediaItems?.find((m) => m.type === 'PHOTO')?.dataUrl,
      videoDataUrl: ad.videoDataUrl || mediaItems?.find((m) => m.type === 'VIDEO')?.mediaUrl || mediaItems?.find((m) => m.type === 'VIDEO')?.dataUrl,
      position: ad.position || 'HAUT',
      likedBy,
      likesCount: likedBy.length,
      comments,
    };
  });

  if (!publicOnly) return resolved;

  const nowMs = Date.now();
  return (resolved || [])
    .filter((ad) => {
      const st = String(ad.status || '').toUpperCase();
      if (st === 'REFUSÉE' || st === 'REJETÉE' || st === 'ARCHIVÉE' || st === 'INACTIVE') return false;
      if (ad.aExpiration && ad.dateExpiration) {
        const expMs = Date.parse(ad.dateExpiration);
        if (Number.isFinite(expMs) && expMs <= nowMs) return false;
      }
      if (ad.isFounderAd) return true;
      const linkedUser = state.users.find((u) => u.id === ad.linkedUserId || (ad.providerId && u.providerId === ad.providerId));
      if (linkedUser?.suspended) return false;
      return true;
    })
    .sort((a, b) => {
      const pinDiff = (b.pinnedTop ? 1 : 0) - (a.pinnedTop ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      const bTime = Date.parse(b.dateCreation || b.createdAt || b.startAt || '') || 0;
      const aTime = Date.parse(a.dateCreation || a.createdAt || a.startAt || '') || 0;
      return bTime - aTime;
    });
}

export function expireOutdatedSubscriptions(): void {
  const store = activeDb();
  const now = Date.now();
  const todayIso = new Date(now).toISOString().slice(0, 10);
  let changed = false;
  for (const p of store.providers) {
    if (p.subscriptionStatus === 'ACTIF' && p.subscriptionEndAt) {
      const endMs = Date.parse(p.subscriptionEndAt);
      if (Number.isFinite(endMs) && endMs <= now) {
        p.subscriptionStatus = 'EXPIRÉ';
        p.dispoNow = false;
        changed = true;
      }
    }
    if (p.dispoNow && p.dispoUntil) {
      const dispoEnd = Date.parse(p.dispoUntil);
      if (Number.isFinite(dispoEnd) && dispoEnd <= now) {
        p.dispoNow = false;
        p.dispoUntil = null;
        changed = true;
      }
    }
  }
  for (const pay of store.payments) {
    if (pay.status === 'Validé' && pay.expiresAt) {
      const expMs = Date.parse(pay.expiresAt);
      if (Number.isFinite(expMs) && expMs <= now) {
        pay.status = 'Expiré';
        changed = true;
      }
    }
  }
  for (const ad of store.billboardAds) {
    if (ad.status === 'ACTIVE' && ad.endAt) {
      const endMs = Date.parse(ad.endAt);
      if (Number.isFinite(endMs) && endMs <= now) {
        ad.status = 'EXPIRÉE';
        changed = true;
      }
    }
  }
  for (const ptn of store.partners || []) {
    const curStatus: PartnerStatus = ptn.status || (ptn.active ? 'ACTIF' : 'EN_PAUSE');
    if (ptn.contractEndDate && curStatus === 'ACTIF') {
      if (ptn.contractEndDate < todayIso) {
        ptn.status = 'TERMINÉ';
        ptn.active = false;
        changed = true;
      }
    }
  }
  if (changed) {
    saveDatabase(store);
  }
}

export function getPartnerExpiryAlerts(state: DatabaseState = db): Array<{ partnerId: string; name: string; daysRemaining: number; contractEndDate: string; message: string }> {
  const now = new Date();
  const todayMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const out: Array<{ partnerId: string; name: string; daysRemaining: number; contractEndDate: string; message: string }> = [];
  for (const ptn of state.partners || []) {
    const status = ptn.status || (ptn.active ? 'ACTIF' : 'EN_PAUSE');
    if (status !== 'ACTIF' || !ptn.contractEndDate) continue;
    const endMs = Date.parse(`${ptn.contractEndDate}T00:00:00Z`);
    if (!Number.isFinite(endMs)) continue;
    const daysRemaining = Math.ceil((endMs - todayMidnight) / 86400000);
    if (daysRemaining >= 0 && daysRemaining <= 3) {
      out.push({
        partnerId: ptn.id,
        name: ptn.name,
        daysRemaining,
        contractEndDate: ptn.contractEndDate,
        message:
          daysRemaining === 0
            ? `Le contrat ${ptn.name} se termine aujourd'hui. Renouveler ou remplacer ?`
            : `Le contrat ${ptn.name} se termine dans ${daysRemaining} jour(s). Renouveler ou remplacer ?`,
      });
    }
  }
  return out;
}

export function getMachineryExpiryAlerts(state: DatabaseState = db): Array<{ rentalId: string; rentalNumber: string; machineryName: string; clientName: string; endDate: string; message: string }> {
  const now = new Date();
  const todayMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const out: Array<{ rentalId: string; rentalNumber: string; machineryName: string; clientName: string; endDate: string; message: string }> = [];
  for (const r of state.machineryRentals || []) {
    if (r.status !== 'EN COURS') continue;
    const endMs = Date.parse(`${r.endDate}T00:00:00Z`);
    if (!Number.isFinite(endMs)) continue;
    const daysRemaining = Math.ceil((endMs - todayMidnight) / 86400000);
    if (daysRemaining <= 1 && daysRemaining >= -7) {
      out.push({
        rentalId: r.id,
        rentalNumber: r.rentalNumber,
        machineryName: r.machineryName,
        clientName: r.clientName,
        endDate: r.endDate,
        message:
          daysRemaining === 1
            ? `Location se termine demain (${r.rentalNumber} · ${r.machineryName} — ${r.clientName})`
            : daysRemaining === 0
              ? `Location se termine aujourd'hui (${r.rentalNumber} · ${r.machineryName} — ${r.clientName})`
              : `Location en retard de retour depuis ${Math.abs(daysRemaining)} jour(s) (${r.rentalNumber} · ${r.machineryName})`,
      });
    }
  }
  return out;
}

type HistoryChangeBackupHook = (source: 'ADMIN_LOG' | 'TRACEABILITY', summary: string) => void;
let historyChangeBackupHook: HistoryChangeBackupHook | null = null;

export function registerHistoryChangeBackupHook(hook: HistoryChangeBackupHook): void {
  historyChangeBackupHook = hook;
}

export function addAdminLog(
  action: string,
  targetLabel: string,
  adminName = `${BRAND_INFO.founder} (Boss)`,
  ip?: string
): void {
  const store = activeDb();
  store.adminLogs.unshift({
    id: `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    adminName,
    action,
    targetLabel,
    ...(ip ? { ip } : {}),
    createdAt: new Date().toISOString(),
  });
  if (store.adminLogs.length > 250) {
    store.adminLogs = store.adminLogs.slice(0, 250);
  }
  const lowerAction = String(action || '').toLowerCase();
  const isBackupSelfLog =
    lowerAction.includes('sauvegarde') ||
    lowerAction.includes('backup') ||
    lowerAction.includes('restauration');
  if (!isBackupSelfLog && historyChangeBackupHook) {
    historyChangeBackupHook('ADMIN_LOG', `${action}: ${targetLabel}`.slice(0, 120));
  }
}

export function recordTraceability(
  entry: Omit<TraceabilityEntry, 'id' | 'traceNumber' | 'createdAt'>
): TraceabilityEntry {
  const store = activeDb();
  const item: TraceabilityEntry = {
    id: `trc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    traceNumber: generateNextMatricule('TRC', store),
    createdAt: new Date().toISOString(),
    ...entry,
  };
  store.traceabilityJournal.unshift(item);
  if (store.traceabilityJournal.length > 1000) {
    store.traceabilityJournal = store.traceabilityJournal.slice(0, 1000);
  }
  if (historyChangeBackupHook && entry.category !== 'INSCRIPTION' && entry.category !== 'ABONNEMENT') {
    historyChangeBackupHook('TRACEABILITY', `${entry.category}: ${entry.summary}`.slice(0, 120));
  }
  return item;
}

export function runInactivityCleanup(): { warnedCount: number; cleanedCount: number } {
  const now = Date.now();
  const DAY_MS = 86400000;
  const maxDays = Math.max(15, Number(db.siteSettings?.inactivityDays) || 60);
  const warnDays = Math.max(7, maxDays - 5);
  let warnedCount = 0;
  let cleanedCount = 0;
  let changed = false;

  for (const u of db.users) {
    if (u.role === 'ADMIN' || u.inactiveCleanedAt) continue;
    const lastMs = Date.parse(u.lastActiveAt || u.createdAt || '');
    if (!Number.isFinite(lastMs)) continue;
    const daysInactive = (now - lastMs) / DAY_MS;

    // Ne jamais supprimer automatiquement un prestataire/entreprise actif ou ayant une facture/devis actif
    const prov = u.providerId ? db.providers.find((p) => p.id === u.providerId) : undefined;
    const isActivePro = prov && prov.subscriptionStatus === 'ACTIF';
    const hasActiveQuote = db.quotes.some(
      (q) =>
        (q.clientId === u.id || (prov && q.providerId === prov.id)) &&
        (q.status === 'En attente' || q.status === 'Proposé' || q.status === 'Acceptée' || q.status === 'Négociation')
    );
    const hasInvoice = (db.invoices || []).some(
      (inv) => inv.clientId === u.id || (prov && inv.providerId === prov.id)
    );

    if (daysInactive >= maxDays && u.role === 'CLIENT' && !isActivePro && !hasActiveQuote && !hasInvoice) {
      const oldMatricule = u.matricule || u.id;
      recordTraceability({
        category: 'NETTOYAGE_60J',
        actorUserId: u.id,
        actorName: `Compte anonymisé (${oldMatricule})`,
        actorMatricule: oldMatricule,
        province: u.province,
        commune: u.commune,
        summary: `Nettoyage automatique 60 jours d'inactivité appliqué au compte ${oldMatricule} (journal de sécurité conservé).`,
      });
      u.name = `Compte Inactif (${oldMatricule})`;
      u.phone = `INACTIF-${oldMatricule}`;
      u.avenue = undefined;
      u.parcelNumber = undefined;
      u.avatarDataUrl = undefined;
      u.gpsLat = null;
      u.gpsLng = null;
      u.suspended = true;
      u.inactiveCleanedAt = new Date().toISOString();
      cleanedCount += 1;
      changed = true;
    } else if (daysInactive >= warnDays && !u.warned55At) {
      u.warned55At = new Date().toISOString();
      warnedCount += 1;
      changed = true;
    }
  }

  if (changed) {
    saveDatabase();
  }
  return { warnedCount, cleanedCount };
}

export function computePlatformStats(): PlatformStats {
  expireOutdatedSubscriptions();
  const rates = db.exchangeRates || DEFAULT_EXCHANGE_RATES;
  const totalClients = db.users.filter((u) => u.role === 'CLIENT' && !u.inactiveCleanedAt).length;
  const activeExperts = db.providers.filter(
    (p) => p.accountCategory === 'EXPERT' && p.subscriptionStatus === 'ACTIF'
  ).length;
  const activeSellers = db.providers.filter(
    (p) =>
      (p.accountCategory === 'VENDEUR' || p.accountCategory === 'FOURNISSEUR' || p.accountCategory === 'ENTREPRISE') &&
      p.subscriptionStatus === 'ACTIF'
  ).length;
  const activeCompanies = db.providers.filter(
    (p) => p.accountCategory === 'ENTREPRISE' && p.subscriptionStatus === 'ACTIF'
  ).length;
  const pendingAccounts = db.providers.filter((p) => p.subscriptionStatus === 'EN ATTENTE').length;
  const totalRequests = db.quotes.length + db.materialOrders.length;
  const activeSubscriptions = db.providers.filter((p) => p.subscriptionStatus === 'ACTIF').length;

  const validatedPayments = db.payments.filter((pay) => pay.status === 'Validé');
  const paidAds = db.billboardAds.filter((ad) => ad.status === 'ACTIVE' || ad.status === 'EXPIRÉE');

  const toCdfByRates = (item: { currency?: string; paidAmount?: number; amountCdf: number }) => {
    const cur = item.currency || 'CDF';
    if (cur === 'USD') {
      const amt = item.paidAmount ?? convertFromCdf(item.amountCdf, 'USD', rates);
      return Math.round(amt * rates.usdToCdf);
    }
    if (cur === 'EUR') {
      const amt = item.paidAmount ?? convertFromCdf(item.amountCdf, 'EUR', rates);
      return Math.round(amt * rates.eurToCdf);
    }
    return Math.round(item.paidAmount ?? item.amountCdf);
  };

  const totalSubscriptionRevenueCdf = validatedPayments.reduce((sum, pay) => sum + toCdfByRates(pay), 0);

  const resolvedPublicAds = resolveBillboardAds(db, true);
  const activeAdsCount = resolvedPublicAds.length;
  const totalAdRevenueCdf = paidAds.reduce((sum, ad) => sum + toCdfByRates(ad), 0);

  let totalRevenueCdfOnly = 0;
  let totalRevenueUsd = 0;
  let totalRevenueEur = 0;

  for (const item of [...validatedPayments, ...paidAds]) {
    const cur = item.currency || 'CDF';
    if (cur === 'USD') {
      totalRevenueUsd += item.paidAmount ?? convertFromCdf(item.amountCdf, 'USD', rates);
    } else if (cur === 'EUR') {
      totalRevenueEur += item.paidAmount ?? convertFromCdf(item.amountCdf, 'EUR', rates);
    } else {
      totalRevenueCdfOnly += item.paidAmount ?? item.amountCdf;
    }
  }

  const grandTotalConvertedCdf =
    totalRevenueCdfOnly +
    Math.round(totalRevenueUsd * rates.usdToCdf) +
    Math.round(totalRevenueEur * rates.eurToCdf);
  const totalRevenueCdf = grandTotalConvertedCdf;

  const validatedJobs = db.jobs.filter((j) => j.status === 'VALIDÉE').length;
  const pendingJobs = db.jobs.filter((j) => j.status === 'EN ATTENTE').length;
  const totalApplications = db.applications.length;
  const openReports = db.reports.filter((r) => r.status === 'Ouvert').length;
  const waitingDemandsCount = (db.waitingDemands || []).filter((d) => d.status === 'En attente').length;
  const openSosCount = (db.sosAlerts || []).filter((s) => s.status !== 'RÉSOLU').length;
  const totalInvoicesCount = (db.invoices || []).length;
  const todayIso = new Date().toISOString().slice(0, 10);
  const totalQuotesToday = db.quotes.filter((q) => (q.createdAt || '').startsWith(todayIso)).length;
  const totalInvoicesToday = (db.invoices || []).filter((inv) => (inv.createdAt || '').startsWith(todayIso)).length;
  const invoicesRevenueCdf = (db.invoices || []).reduce((sum, inv) => sum + (Number(inv.amountCdf) || 0), 0);
  const newTodayCount = db.users.filter((u) => u.role !== 'ADMIN' && (u.createdAt || '').startsWith(todayIso)).length;
  const activeCvsCount = db.users.filter((u) => Boolean(u.jobMatricule) && !u.inactiveCleanedAt).length;
  const assistantHelpedCount = db.assistantMetrics?.helpedCount || 0;
  const inactiveWarnedCount = db.users.filter((u) => Boolean(u.warned55At) && !u.inactiveCleanedAt).length;
  const dispoProvidersCount = db.providers.filter((p) => p.subscriptionStatus === 'ACTIF' && p.dispoNow).length;
  const voiceSearchCount = db.assistantMetrics?.voiceSearchCount || 0;
  const photoSearchCount = db.assistantMetrics?.photoSearchCount || 0;
  const totalCallsLogged = (db.callLogs || []).length;
  const partnersCount = (db.partners || []).filter((p) => p.active && (p.status || 'ACTIF') === 'ACTIF').length;
  const problemRequestsCount = (db.problemRequests || []).length;
  const openProblemRequestsCount = (db.problemRequests || []).filter((p) => p.status === 'NOUVEAU' || p.status === "ENVOYÉ À L'EXPERT").length;
  const nowMs = Date.now();
  const threeDaysMs = 3 * 86400000;
  const expiringSoonCount = db.providers.filter((p) => {
    if (p.subscriptionStatus !== 'ACTIF' || !p.subscriptionEndAt) return false;
    const end = Date.parse(p.subscriptionEndAt);
    return Number.isFinite(end) && end > nowMs && end - nowMs <= threeDaysMs;
  }).length;
  const incompleteDraftsCount = (db.registrationDrafts || []).length;
  const totalMembersCount = db.users.filter((u) => u.role !== 'ADMIN' && !u.inactiveCleanedAt).length;
  const materialOrdersCount = (db.materialOrders || []).length;
  const pendingMaterialOrdersCount = (db.materialOrders || []).filter(
    (o) => o.status !== 'LIVRÉE' && o.status !== 'ANNULÉE'
  ).length;
  const machineryTotalCount = (db.machineryFleet || []).length;
  const machineryRentedCount = (db.machineryFleet || []).filter((m) => m.status === 'LOUÉ').length;
  const contactMessagesCount = (db.contactMessages || []).length;
  const newContactMessagesCount = (db.contactMessages || []).filter((c) => c.status === 'NOUVEAU').length;
  const unreadAdminNotificationsCount = (db.adminNotifications || []).filter((n) => !n.read).length;

  return {
    totalClients,
    activeExperts,
    activeSellers,
    activeCompanies,
    pendingAccounts,
    totalRequests,
    activeSubscriptions,
    totalSubscriptionRevenueCdf,
    activeAdsCount,
    totalAdRevenueCdf,
    totalRevenueCdf,
    totalRevenueCdfOnly,
    totalRevenueUsd,
    totalRevenueEur,
    grandTotalConvertedCdf,
    validatedJobs,
    pendingJobs,
    totalApplications,
    openReports,
    waitingDemandsCount,
    openSosCount,
    totalInvoicesCount,
    totalQuotesToday,
    totalInvoicesToday,
    invoicesRevenueCdf,
    newTodayCount,
    activeCvsCount,
    assistantHelpedCount,
    inactiveWarnedCount,
    dispoProvidersCount,
    voiceSearchCount,
    photoSearchCount,
    totalCallsLogged,
    partnersCount,
    problemRequestsCount,
    openProblemRequestsCount,
    expiringSoonCount,
    incompleteDraftsCount,
    totalMembersCount,
    materialOrdersCount,
    pendingMaterialOrdersCount,
    machineryTotalCount,
    machineryRentedCount,
    contactMessagesCount,
    newContactMessagesCount,
    unreadAdminNotificationsCount,
  };
}

export function computeAdminDailySeries(days = 7): AdminDailySeriesPoint[] {
  const out: AdminDailySeriesPoint[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now.getTime() - i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
    const inscriptions = db.users.filter((u) => u.role !== 'ADMIN' && (u.createdAt || '').startsWith(iso)).length;
    const quotes = db.quotes.filter((q) => (q.createdAt || '').startsWith(iso)).length;
    out.push({ date: iso, label, inscriptions, quotes });
  }
  return out;
}

export function computeSecurityAlerts(): AdminSecurityAlerts {
  const newReports = db.reports.filter((r) => r.status === 'Ouvert');

  const countByUserId = new Map<
    string,
    { userId: string; name: string; matricule: string; phone: string; role: StoredUser['role']; count: number; suspended: boolean; lastReason: string }
  >();

  for (const r of db.reports) {
    let targetUser: StoredUser | undefined;
    if (r.reportedUserId) {
      targetUser = db.users.find((u) => u.id === r.reportedUserId);
    }
    if (!targetUser && r.providerId) {
      const prov = db.providers.find((p) => p.id === r.providerId);
      if (prov) targetUser = db.users.find((u) => u.id === prov.userId);
    }
    if (!targetUser || targetUser.role === 'ADMIN') continue;
    const prev = countByUserId.get(targetUser.id);
    if (prev) {
      prev.count += 1;
    } else {
      countByUserId.set(targetUser.id, {
        userId: targetUser.id,
        name: targetUser.name,
        matricule: targetUser.matricule || '-',
        phone: targetUser.phone,
        role: targetUser.role,
        count: 1,
        suspended: targetUser.suspended,
        lastReason: r.reason,
      });
    }
  }

  const repeatReportedAccounts = Array.from(countByUserId.values())
    .filter((item) => item.count >= 2)
    .sort((a, b) => b.count - a.count)
    .map((item) => ({
      userId: item.userId,
      name: item.name,
      matricule: item.matricule,
      phone: item.phone,
      role: item.role,
      reportCount: item.count,
      suspended: item.suspended,
      lastReason: item.lastReason,
    }));

  const suspectConversations = db.conversations.filter((c) => c.hasSuspectWords || c.reported);

  return {
    newReports,
    repeatReportedAccounts,
    suspectConversations,
  };
}

export function ensureAdminAccount(): StoredUser {
  const effectiveEmail = getEffectiveFounderEmail(db);
  const effectivePhone = getEffectiveFounderPhone(db);
  let blockedCleaned = false;
  if (Array.isArray(db.blockedPhones)) {
    const filtered = db.blockedPhones.filter((bp) => !isSamePhoneNumber(bp, effectivePhone));
    if (filtered.length !== db.blockedPhones.length) {
      db.blockedPhones = filtered;
      blockedCleaned = true;
    }
  }
  let admin = db.users.find(
    (u) =>
      u.id === BOSS_UID ||
      (u.role === 'ADMIN' && u.email.trim().toLowerCase() === effectiveEmail) ||
      isBossEmail(u.email)
  );
  if (!admin) {
    admin = db.users.find((u) => u.role === 'ADMIN');
    if (admin) {
      admin.role = 'ADMIN';
      admin.email = effectiveEmail;
      admin.phone = effectivePhone;
      admin.suspended = false;
      saveDatabase();
      return admin;
    }
    admin = {
      id: 'usr-admin-owner',
      role: 'ADMIN',
      name: BRAND_INFO.founder,
      email: effectiveEmail,
      phone: effectivePhone,
      province: 'Kinshasa',
      commune: 'Gombe',
      suspended: false,
      conditionsAccepted: true,
      conditionsAcceptedAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      passwordHash: db.adminCredentialHash || '',
    };
    db.users.unshift(admin);
    saveDatabase();
  } else {
    let dirty = blockedCleaned;
    if (admin.role !== 'ADMIN') {
      admin.role = 'ADMIN';
      dirty = true;
    }
    if (admin.email.trim().toLowerCase() !== effectiveEmail) {
      admin.email = effectiveEmail;
      dirty = true;
    }
    if (admin.suspended) {
      admin.suspended = false;
      dirty = true;
    }
    if (admin.phone !== effectivePhone) {
      admin.phone = effectivePhone;
      dirty = true;
    }
    if (dirty) saveDatabase();
  }
  return admin;
}

export function normalizeCountryRestrictions(
  raw: Record<string, unknown> | undefined | null
): Record<string, CountryRestrictionStatus> {
  const clean: Record<string, CountryRestrictionStatus> = {};
  if (!raw || typeof raw !== 'object') return clean;
  for (const [k, v] of Object.entries(raw)) {
    const code = String(k || '').trim().toUpperCase();
    if (!/^[A-Z]{2,3}$/.test(code)) continue;
    if (v === 'AUTHORIZED' || v === 'VIEW_ONLY' || v === 'BLOCKED_TOTAL') {
      if (v !== 'AUTHORIZED') {
        clean[code] = v;
      }
    }
  }
  return clean;
}
