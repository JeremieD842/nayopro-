import type React from 'react';
import type { AdminMemberDossierResponse, AdminOverviewResponse } from '../../lib/api.ts';
import type { BackupCategoryCounts, PlatformBackupRecord } from '../../lib/backupModel.ts';
import type { AdminAuthStatusReport } from '../../lib/firebase.ts';
import type { CountryRestrictionStatus } from '../../lib/firestoreSync.ts';
import type { AdminEmbeddedSitePage } from '../FounderAdminPanel.tsx';
import type {
  AccountCategory,
  AdDurationUnit,
  AdMediaItem,
  AdPlanDays,
  AdPosition,
  AdPresetSoundName,
  AdSoundType,
  AdZoneCategory,
  AppLanguage,
  AppSettingsConfig,
  BillboardAd,
  BlockedAttemptRecord,
  ExpertProfile,
  FounderDurationKey,
  PaiementRecu,
  ReclamationRecord,
  ReclamationVerdict,
  SubscriptionPayment,
  UserAccount,
  EspacePost,
  QuoteRequest,
  ConversationThread,
  ProblemRequest,
} from '../../types.ts';
import { tx } from '../../lib/i18n.tsx';

export interface AdminDashboardProps {
  onDataChanged: () => void;
  onLogout: () => void;
  onAppSettingsUpdated?: (cfg: AppSettingsConfig) => void;
  onEnterClientMode?: (options?: { tab?: 'home' | 'experts' | 'market'; openStandby?: boolean }) => Promise<void> | void;
  onOpenSitePage?: (page: AdminEmbeddedSitePage) => void;
  onOpenStandbyTv?: () => void;
}

export type AdminMenu =
  | 'dashboard'
  | 'founder'
  | 'pricing'
  | 'visitors'
  | 'members'
  | 'subscriptions'
  | 'quotes'
  | 'invoices'
  | 'orders-market'
  | 'machinery'
  | 'ads'
  | 'partenaires'
  | 'demandes-photo'
  | 'posters'
  | 'catalogue'
  | 'espace'
  | 'security'
  | 'assistant'
  | 'settings'
  | 'countries'
  | 'cms-public'
  | 'private-vault'
  | 'hierarchy-staff'
  | 'identity-checks'
  | 'backups'
  | 'boss-alerts'
  | 'bibliotheque-admin'
  | 'communaute-admin'
  | 'journal-r32';

export type MemberTab = 'TOUS' | 'CLIENTS' | 'EXPERTS' | 'VENDEURS' | 'FOURNISSEURS' | 'POSTULANTS' | 'ENTREPRISES';
export type MemberDateFilter = 'ALL' | 'TODAY' | 'YESTERDAY' | 'WEEK';
export type SubscriptionTab = 'ACTIFS' | 'EN_ATTENTE' | 'EXPIRING_3D' | 'EXPIRED' | 'BLOCKED';

export interface EditingAdState {
  id: string;
  title: string;
  nomSociete: string;
  description: string;
  lien: string;
  priceLabel: string;
  position: AdPosition;
  status: BillboardAd['status'];
  whatsappLink: string;
  startDate: string;
  endDate: string;
  targetScope: 'RDC' | 'PROVINCE' | 'COMMUNE';
  targetProvince: string;
  targetCommune: string;
  zone_secrete: AdZoneCategory;
  continent_secret?: string;
  province_secrete: string;
  allProvinces?: boolean;
  pays_secret: string;
  ville_secrete: string;
  durationDays: AdPlanDays;
  pinnedTop: boolean;
  existingImageUrl: string;
  keptImageUrls: string[];
  newPhotoItems: Array<{ id: string; file: File; previewUrl: string }>;
  existingVideoUrl: string;
  existingVideoName: string;
  removeVideo: boolean;
  existingMediaItems: AdMediaItem[];
  newPhotoFile: File | null;
  newPhotoPreviewUrl: string;
  newVideoFile: File | null;
  newVideoDurationSec: number;
  existingAudioUrl: string;
  existingSonType: AdSoundType;
  existingSonPretLabel: AdPresetSoundName | '';
  editSoundChoice: 'keep' | 'vide' | 'voix_boss' | 'musique' | 'son_pret';
  editAudioFile: File | null;
  editAudioDurationSec: number;
  editPresetSound: AdPresetSoundName;
  editRecordedVoiceFile: File | null;
  editRecordedVoiceDurationSec: number;
  aExpiration: boolean;
  dureeNombre: string;
  dureeUnite: AdDurationUnit;
  datePublication: string;
  dateExpiration: string;
}

export interface EditingMemberState {
  userId: string;
  providerId?: string;
  name: string;
  phone: string;
  email: string;
  accountCategory: AccountCategory;
  profession: string;
  departmentId: string;
  province: string;
  commune: string;
  quartier: string;
  avenue: string;
  parcelNumber: string;
  priceCdf: string;
  priceLabel: string;
  description: string;
  avatarDataUrl: string;
  verificationVideoDataUrl: string;
  verified: boolean;
  subscriptionStatus: string;
  suspended: boolean;
}

export interface EditingDeptState {
  id: string;
  name: string;
  description: string;
  services: string;
  priority: boolean;
  basePriceCdf: string;
  province: string;
  commune: string;
  photoDataUrl: string;
}

export interface EditingEspacePostState {
  id: string;
  type: EspacePost['type'];
  title: string;
  description: string;
  province: string;
  commune: string;
  priceCdf: string;
  photoDataUrl: string;
  videoUrl: string;
}

export interface TestAccountInfoState {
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
}

export interface VerifyRefResultState {
  exists: boolean;
  blocked: boolean;
  message: string;
  payment?: SubscriptionPayment;
  attempt?: BlockedAttemptRecord;
  matchedPaiementRecu?: PaiementRecu | null;
  providerName?: string;
  validatedAt?: string;
  amountCdf?: number;
  operator?: string;
  categoryLabel?: string;
}

export interface ReclamationResultState {
  query: string;
  leftAbonnements: SubscriptionPayment[];
  rightPaiementsRecus: PaiementRecu[];
  blockedAttempts: BlockedAttemptRecord[];
  matchedUser: UserAccount | null;
  matchedProvider: ExpertProfile | null;
  suggestedVerdict: ReclamationVerdict;
  exactSmsMatch: PaiementRecu | null;
  matchReasonsById?: Record<string, string[]>;
  verdictLabel?: string;
}

export interface BackupMetaState {
  backupDirName: string;
  scheduleLabel: string;
  retentionMax: number;
  storageEphemeralWarning?: string;
  currentCounts?: BackupCategoryCounts;
  backups: PlatformBackupRecord[];
}

export interface BossAlertsDataState {
  recoveryQuestion: string;
  recoveryAnswerConfigured: boolean;
  channels: {
    email: boolean;
    defaultChannel?: 'email';
    activeChannel?: 'email' | 'unconfigured';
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
        missingKeys?: string[];
        reason?: string;
        lastCheckedAt?: string;
      };
    };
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
}

export interface BossEmailSettingsState {
  source: 'database' | 'environment' | 'none';
  sourceLabel: string;
  hasKey: boolean;
  maskedKey: string;
  fromEmail: string;
  dbConfigured: boolean;
  envConfigured: boolean;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export interface PendingBackupImportState {
  fileName: string;
  rawPayload: Record<string, unknown>;
  summary: {
    users: number;
    providers: number;
    partners: number;
    billboardAds: number;
    materials: number;
    quotes: number;
    invoices: number;
    problemRequests: number;
  };
}

export type UserMetaEntry = ReturnType<typeof computeUserMeta>;

export function resolveMemberPhotoUrl(
  u: Pick<UserAccount, 'avatarDataUrl' | 'companyLogoDataUrl'> | null | undefined,
  provider?: Pick<ExpertProfile, 'avatarDataUrl' | 'companyLogoDataUrl' | 'photoUrl'> | null
): string | undefined {
  const candidates = [
    u?.avatarDataUrl,
    u?.companyLogoDataUrl,
    provider?.avatarDataUrl,
    provider?.companyLogoDataUrl,
    provider?.photoUrl,
  ];
  for (const c of candidates) {
    const clean = typeof c === 'string' ? c.trim() : '';
    if (clean) return clean;
  }
  return undefined;
}

export function computeUserMeta(u: UserAccount, data: AdminOverviewResponse | null, lang: AppLanguage) {
  const providers = data?.providers || [];
  const reports = data?.reports || [];
  const apps = data?.applications || [];
  const normMat = (u.matricule || '').trim().toUpperCase();
  const provider =
    (u.providerId ? providers.find((p) => p.id === u.providerId) : undefined) ||
    providers.find((p) => p.userId === u.id) ||
    (normMat ? providers.find((p) => p.matricule && p.matricule.trim().toUpperCase() === normMat) : undefined) ||
    null;
  const userApps = apps.filter((a) => a.candidateUserId === u.id || (u.jobMatricule && a.matricule === u.jobMatricule));
  const reportsAgainst = reports.filter(
    (r) =>
      r.reportedUserId === u.id ||
      (provider && r.providerId === provider.id) ||
      (u.matricule && r.reportedUserMatricule === u.matricule)
  );
  const hasOpenReport = reportsAgainst.some((r) => r.status === 'Ouvert');
  const isBlocked = Boolean(u.suspended || provider?.subscriptionStatus === 'SUSPENDU');
  const isPending =
    !isBlocked &&
    ((provider && provider.subscriptionStatus === 'EN ATTENTE') ||
      (Boolean(u.jobMatricule) && (u.jobStatus || 'EN ATTENTE') === 'EN ATTENTE'));

  const statusLabel: string = isBlocked
    ? tx(lang, 'BLOQUÉ', 'EKANGAMI', 'BLOCKED', 'IMEZUIWA')
    : hasOpenReport
      ? tx(lang, 'SIGNALÉ', 'EFUNDAMI', 'REPORTED', 'IMERIPOTIWA')
      : isPending
        ? tx(lang, 'EN ATTENTE', 'EZALI KOZELA', 'PENDING', 'INASUBIRI')
        : tx(lang, 'ACTIF', 'AZALI', 'ACTIVE', 'HAI');

  const categoryLabel =
    u.role === 'ADMIN'
      ? tx(lang, 'Administrateur NAYOPRO', 'Administrateur NAYOPRO', 'NAYOPRO Administrator', 'Msimamizi NAYOPRO')
      : provider?.accountCategory === 'ENTREPRISE'
        ? tx(lang, 'Entreprise', 'Entreprise', 'Company', 'Kampuni')
        : provider?.accountCategory === 'FOURNISSEUR'
          ? tx(lang, 'Fournisseur', 'Fournisseur', 'Supplier', 'Msambazaji')
          : provider?.accountCategory === 'VENDEUR'
            ? tx(lang, 'Vendeur Marché', 'Moteki Zando', 'Market Seller', 'Muuzaji Sokoni')
            : provider?.accountCategory === 'EXPERT'
              ? tx(lang, 'Expert / Prestataire', 'Expert / Mosali', 'Expert / Provider', 'Mtaalamu')
              : u.jobMatricule
                ? tx(lang, 'Postulant CV', 'Moluki Mosala', 'Job Applicant', 'Mwombaji Kazi')
                : tx(lang, 'Client', 'Client', 'Client', 'Mteja');

  const metier =
    provider?.profession ||
    (u.jobMatricule
      ? userApps[0]?.skills || tx(lang, 'Postulant Emploi', 'Moluki Mosala', 'Job Applicant', 'Mwombaji Kazi')
      : tx(lang, 'Client NAYOPRO', 'Client NAYOPRO', 'NAYOPRO Client', 'Mteja wa NAYOPRO'));
  const province = provider?.province || u.province || 'Kinshasa';
  const commune = provider?.commune || u.commune || 'Gombe';
  const quartier = provider?.quartier || u.quartier || '';
  const gpsLat = typeof provider?.gpsLat === 'number' ? provider.gpsLat : u.gpsLat ?? null;
  const gpsLng = typeof provider?.gpsLng === 'number' ? provider.gpsLng : u.gpsLng ?? null;
  const avatarUrl = resolveMemberPhotoUrl(u, provider);

  return {
    user: u,
    provider,
    avatarUrl,
    userApps,
    reportsAgainst,
    hasOpenReport,
    isBlocked,
    isPending,
    statusLabel,
    categoryLabel,
    metier,
    province,
    commune,
    quartier,
    gpsLat,
    gpsLng,
  };
}

export interface AdminCoreContext {
  lang: AppLanguage;
  data: AdminOverviewResponse | null;
  setData: React.Dispatch<React.SetStateAction<AdminOverviewResponse | null>>;
  menu: AdminMenu;
  setMenu: React.Dispatch<React.SetStateAction<AdminMenu>>;
  globalSearch: string;
  searchNeedle: string;
  matchesSearch: (items: Array<string | undefined | null>) => boolean;
  setActionNotice: React.Dispatch<React.SetStateAction<string | null>>;
  setActionError: React.Dispatch<React.SetStateAction<string | null>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  notifySuccess: (msg: string) => void;
  notifyError: (err: unknown, fallback?: string) => void;
  loadOverview: (silent?: boolean) => void;
  loadFirestoreAdminData: (forceAuth?: boolean) => Promise<void>;
  firebaseAdminConnected: boolean;
  setFirebaseAdminConnected: React.Dispatch<React.SetStateAction<boolean>>;
  adminStatusReport: AdminAuthStatusReport | null;
  setAdminStatusReport: React.Dispatch<React.SetStateAction<AdminAuthStatusReport | null>>;
  onDataChanged: () => void;
  onAppSettingsUpdated?: (cfg: AppSettingsConfig) => void;
  onEnterClientMode?: AdminDashboardProps['onEnterClientMode'];
  runLocked: <T>(key: string, fn: () => Promise<T> | T, options?: { minSpinnerMs?: number }) => Promise<T | undefined>;
  isLocked: (key: string) => boolean;
  dossierModal: AdminMemberDossierResponse | null;
  setDossierModal: React.Dispatch<React.SetStateAction<AdminMemberDossierResponse | null>>;
  countryStatuses: Record<string, CountryRestrictionStatus>;
  setCountryStatuses: React.Dispatch<React.SetStateAction<Record<string, CountryRestrictionStatus>>>;
  purgeDeletedUserLocally?: (user: { id: string; phone?: string; email?: string; providerId?: string }) => void;
}

export function formatDateTimeFr(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function getFounderDurations(lang: AppLanguage): Array<{ key: FounderDurationKey; label: string }> {
  return [
    { key: '5_DAYS', label: tx(lang, '5 jours', 'Mikolo 5', '5 days', 'Siku 5') },
    { key: '7_DAYS', label: tx(lang, '7 jours', 'Mikolo 7', '7 days', 'Siku 7') },
    { key: '2_WEEKS', label: tx(lang, '2 semaines', 'Baposo 2', '2 weeks', 'Wiki 2') },
    { key: '3_WEEKS', label: tx(lang, '3 semaines', 'Baposo 3', '3 weeks', 'Wiki 3') },
    { key: '4_WEEKS', label: tx(lang, '4 semaines', 'Baposo 4', '4 weeks', 'Wiki 4') },
    { key: '1_MONTH', label: tx(lang, '1 mois', 'Sanza 1', '1 month', 'Mwezi 1') },
    { key: '2_MONTHS', label: tx(lang, '2 mois', 'Basanza 2', '2 months', 'Miezi 2') },
    { key: '3_MONTHS', label: tx(lang, '3 mois', 'Basanza 3', '3 months', 'Miezi 3') },
    { key: '4_MONTHS', label: tx(lang, '4 mois', 'Basanza 4', '4 months', 'Miezi 4') },
    { key: '1_YEAR', label: tx(lang, '1 an', 'Mobu 1', '1 year', 'Mwaka 1') },
  ];
}

export function probeVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    let settled = false;
    const tempUrl = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    const finish = (dur: number) => {
      if (settled) return;
      settled = true;
      try {
        probe.pause();
        probe.removeAttribute('src');
        probe.load();
      } catch {}
      try {
        URL.revokeObjectURL(tempUrl);
      } catch {}
      resolve(dur > 0 ? dur : 15);
    };
    const timer = setTimeout(() => finish(15), 2500);
    probe.onloadedmetadata = () => {
      clearTimeout(timer);
      finish(Math.round(probe.duration || 15));
    };
    probe.onerror = () => {
      clearTimeout(timer);
      finish(15);
    };
    probe.src = tempUrl;
  });
}

export const ADMIN_I18N: Record<
  AppLanguage,
  {
    badge: string;
    title: string;
    subtitle: string;
    refresh: string;
    logout: string;
    searchPlaceholder: string;
    menus: Record<AdminMenu, string>;
    dateFilters: Record<MemberDateFilter, string>;
    subTabs: Record<SubscriptionTab, string>;
  }
> = {
  fr: {
    badge: 'COMPTE ADMINISTRATEUR NAYOPRO · CENTRE DE CONTRÔLE',
    title: 'Centre de Contrôle Administrateur NAYOPRO',
    subtitle: 'Membres · Abonnements · Photo Problème · Partenaires · Pubs Multi-Média · Sécurité · Paramètres',
    refresh: 'Actualiser',
    logout: 'Déconnexion',
    searchPlaceholder: 'Fouiller tout : Nom, WhatsApp, Matricule (NAYO-CL / EX / VD / FO / EN / CV / DEV / FAC / DEM), Quartier...',
    menus: {
      dashboard: '1. Tableau de Bord',
      founder: 'ADMIN FONDATEUR - NAYOPRO',
      pricing: 'PRIX + TAUX',
      members: '2. Membres & Drafts',
      subscriptions: '3. Abonnements',
      quotes: '4. Devis',
      invoices: '5. Factures & Paiements',
      'orders-market': '6. Commandes Matériaux',
      machinery: '7. Location Engins',
      ads: '8. Gestion Panneau Publicitaire',
      partenaires: '9. Gestion Partenaires',
      'demandes-photo': '10. Demandes Photo',
      posters: '11. Affiches HD',
      catalogue: '12. Gestion Départements & Services',
      espace: '13. Espace NAYO',
      security: '14. SOS + Sécurité',
      assistant: '15. ASSISTANT & SIGNALEMENTS',
      settings: '16. Paramètres Site',
      visitors: '17. Visites du Site',
      'cms-public': '18. CMS Public (Site)',
      'private-vault': '19. Coffre Privé Admin',
      countries: '20. Gestion des Pays',
      'hierarchy-staff': '21. Hiérarchie & Employés',
      'identity-checks': '22. VÉRIFICATION IDENTITÉ',
      'boss-alerts': 'ALERTES BOSS',
      backups: 'SAUVEGARDES',
      'bibliotheque-admin': '23. Bibliothèque (Validation)',
      'communaute-admin': '24. Communauté',
      'journal-r32': '25. Règle 32 & Journal Admin',
    },
    dateFilters: { TODAY: "AUJOURD'HUI", YESTERDAY: 'HIER', WEEK: 'CETTE SEMAINE', ALL: 'TOUT' },
    subTabs: {
      ACTIFS: 'ACTIFS',
      EN_ATTENTE: 'EN ATTENTE',
      EXPIRING_3D: 'EXPIRÉS DANS 3 JOURS',
      EXPIRED: 'EXPIRÉS',
      BLOCKED: 'BLOQUÉS',
    },
  },
  ln: {
    badge: 'COMPTE ADMINISTRATEUR NAYOPRO · ESIKA YA BOKONZI',
    title: 'Esika ya Bokonzi ya Administrateur NAYOPRO',
    subtitle: 'Bato · Abonnements · Photo ya Problème · Baninga · Ba Pubs · Sécurité · Paramètres',
    refresh: 'Bongisa lisusu',
    logout: 'Bima',
    searchPlaceholder: 'Luka nyonso : Kombo, WhatsApp, Matricule (NAYO-CL / EX / VD / FO / EN / CV / DEV / FAC / DEM)...',
    menus: {
      dashboard: '1. Tableau de Bord',
      founder: 'ADMIN FONDATEUR - NAYOPRO',
      pricing: 'PRIX + TAUX',
      members: '2. Bato Nyonso',
      subscriptions: '3. Abonnements',
      quotes: '4. Ba Devis',
      invoices: '5. Ba Factures',
      'orders-market': '6. Commandes Marché',
      machinery: '7. Location Engins',
      ads: '8. Panneau Pub',
      partenaires: '9. Bokambi Baninga',
      'demandes-photo': '10. Basɛngi Photo',
      posters: '11. Ba Affiches HD',
      catalogue: '12. Ba Départements & Misala',
      espace: '13. Espace NAYO',
      security: '14. SOS + Sécurité',
      assistant: '15. Assistant + Rapport',
      settings: '16. Paramètres',
      visitors: '17. Ba Visites ya Site',
      'cms-public': '18. CMS Public (Site)',
      'private-vault': '19. Coffre Privé Admin',
      countries: '20. Bokambi Bikolo',
      'hierarchy-staff': '21. Basali & Bokambi',
      'identity-checks': '22. Botali Identité',
      'boss-alerts': 'ALERTES BOSS',
      backups: 'SAUVEGARDES',
      'bibliotheque-admin': '23. Bibliothèque (Validation)',
      'communaute-admin': '24. Communauté (Lisanga)',
      'journal-r32': '25. Règle 32 & Journal',
    },
    dateFilters: { TODAY: 'LELO', YESTERDAY: 'LOBI', WEEK: 'POSO OYO', ALL: 'NYONSO' },
    subTabs: {
      ACTIFS: 'BA ACTIFS',
      EN_ATTENTE: 'BAKOZELA',
      EXPIRING_3D: 'EKOSILA NA MIKOLO 3',
      EXPIRED: 'ESILI',
      BLOCKED: 'BAKANGAMI',
    },
  },
  sw: {
    badge: 'AKAUNTI YA MSIMAMIZI NAYOPRO · KITUO CHA UDHIBITI',
    title: 'Kituo cha Udhibiti cha Msimamizi NAYOPRO',
    subtitle: 'Wanachama · Usajili · Picha za Matatizo · Washirika · Matangazo · Usalama · Mipangilio',
    refresh: 'Onyesha upya',
    logout: 'Toka',
    searchPlaceholder: 'Tafuta : Jina, WhatsApp, Matricule (NAYO-CL / EX / VD / FO / EN / CV / DEV / FAC / DEM)...',
    menus: {
      dashboard: '1. Dashibodi',
      founder: 'ADMIN FONDATEUR - NAYOPRO',
      pricing: 'BEI + VIWANGO',
      members: '2. Wanachama Wote',
      subscriptions: '3. Usajili (Abonnements)',
      quotes: '4. Devis',
      invoices: '5. Ankara & Malipo',
      'orders-market': '6. Maagizo ya Vifaa',
      machinery: '7. Kukodisha Mitambo',
      ads: '8. Matangazo',
      partenaires: '9. Usimamizi wa Washirika',
      'demandes-photo': '10. Maombi ya Picha',
      posters: '11. Mabango HD',
      catalogue: '12. Idara & Huduma',
      espace: '13. Espace NAYO',
      security: '14. SOS + Usalama',
      assistant: '15. Msaidizi + Ripoti',
      settings: '16. Mipangilio',
      visitors: '17. Wanaotembelea Tovuti',
      'cms-public': '18. CMS Public (Tovuti)',
      'private-vault': '19. Hifadhi ya Siri Admin',
      countries: '20. Usimamizi wa Nchi',
      'hierarchy-staff': '21. Wafanyakazi & Vyeo',
      'identity-checks': '22. UTHIBITISHO WA KITAMBULISHO',
      'boss-alerts': 'TAHADHARI BOSS',
      backups: 'NAKALA ZA AKIBA',
      'bibliotheque-admin': '23. Maktaba (Validation)',
      'communaute-admin': '24. Jumuiya (Communauté)',
      'journal-r32': '25. Kanuni 32 & Jarida',
    },
    dateFilters: { TODAY: 'LEO', YESTERDAY: 'JANA', WEEK: 'WIKI HII', ALL: 'ZOTE' },
    subTabs: {
      ACTIFS: 'WANAOFANYA KAZI',
      EN_ATTENTE: 'WANASUBIRI',
      EXPIRING_3D: 'ZINAKWISHA SIKU 3',
      EXPIRED: 'ZIMEKWISHA',
      BLOCKED: 'WAMEFUNGWA',
    },
  },
  en: {
    badge: 'NAYOPRO ADMIN ACCOUNT · CONTROL CENTER',
    title: 'NAYOPRO Founder Administration Center',
    subtitle: 'Members · Subscriptions · Problem Photos · Partners · Multi-Media Ads · Security · Settings',
    refresh: 'Refresh',
    logout: 'Sign Out',
    searchPlaceholder: 'Search all: Name, WhatsApp, Matricule (NAYO-CL / EX / VD / FO / EN / CV / DEV / FAC / DEM), Area...',
    menus: {
      dashboard: '1. Dashboard',
      founder: 'ADMIN FONDATEUR - NAYOPRO',
      pricing: 'PRICES + RATES',
      members: '2. All Members',
      subscriptions: '3. Subscriptions',
      quotes: '4. Quotes',
      invoices: '5. Invoices & Pay',
      'orders-market': '6. Material Orders',
      machinery: '7. Machinery Rental',
      ads: '8. Ad Billboard',
      partenaires: '9. Partner Management',
      'demandes-photo': '10. Photo Requests',
      posters: '11. HD Posters',
      catalogue: '12. Departments & Services',
      espace: '13. NAYO Space',
      security: '14. SOS + Security',
      assistant: '15. Assistant + Report',
      settings: '16. Site Settings',
      visitors: '17. Site Visits',
      'cms-public': '18. Public CMS (Live)',
      'private-vault': '19. Private Admin Vault',
      countries: '20. Country Management',
      'hierarchy-staff': '21. Hierarchy & Staff',
      'identity-checks': '22. IDENTITY VERIFICATION',
      'boss-alerts': 'BOSS ALERTS',
      backups: 'BACKUPS',
      'bibliotheque-admin': '23. Library (Validation)',
      'communaute-admin': '24. Community',
      'journal-r32': '25. Rule 32 & Audit Log',
    },
    dateFilters: { TODAY: 'TODAY', YESTERDAY: 'YESTERDAY', WEEK: 'THIS WEEK', ALL: 'ALL' },
    subTabs: {
      ACTIFS: 'ACTIVE',
      EN_ATTENTE: 'PENDING',
      EXPIRING_3D: 'EXPIRING IN 3 DAYS',
      EXPIRED: 'EXPIRED',
      BLOCKED: 'BLOCKED',
    },
  },
  pt: {
    badge: 'CONTA ADMINISTRADOR NAYOPRO · CENTRO DE CONTROLO',
    title: 'Centro de Controlo do Administrador NAYOPRO',
    subtitle: 'Membros · Subscrições · Fotos de Problemas · Parceiros · Anúncios · Segurança · Definições',
    refresh: 'Atualizar',
    logout: 'Sair',
    searchPlaceholder: 'Pesquisar tudo: Nome, WhatsApp, Matrícula (NAYO-CL / EX / VD / FO / EN / CV / DEV / FAC), Bairro...',
    menus: {
      dashboard: '1. Painel Geral',
      founder: 'ADMIN FUNDADOR - NAYOPRO',
      pricing: 'PREÇOS + TAXAS',
      members: '2. Membros & Rascunhos',
      subscriptions: '3. Subscrições',
      quotes: '4. Orçamentos',
      invoices: '5. Faturas & Pagamentos',
      'orders-market': '6. Encomendas Materiais',
      machinery: '7. Aluguer de Máquinas',
      ads: '8. Painel Publicitário',
      partenaires: '9. Gestão de Parceiros',
      'demandes-photo': '10. Pedidos por Foto',
      posters: '11. Cartazes HD',
      catalogue: '12. Departamentos & Serviços',
      espace: '13. Espaço NAYO',
      security: '14. SOS + Segurança',
      assistant: '15. Assistente + Relatório',
      settings: '16. Definições do Site',
      visitors: '17. Visitas ao Site',
      'cms-public': '18. CMS Público (Site)',
      'private-vault': '19. Cofre Privado Admin',
      countries: '20. Gestão de Países',
      'hierarchy-staff': '21. Hierarquia & Equipa',
      'identity-checks': '22. VERIFICAÇÃO IDENTIDADE',
      'boss-alerts': 'ALERTAS BOSS',
      backups: 'CÓPIAS DE SEGURANÇA',
      'bibliotheque-admin': '23. Biblioteca (Validação)',
      'communaute-admin': '24. Comunidade',
      'journal-r32': '25. Regra 32 & Registo',
    },
    dateFilters: { TODAY: 'HOJE', YESTERDAY: 'ONTEM', WEEK: 'ESTA SEMANA', ALL: 'TUDO' },
    subTabs: {
      ACTIFS: 'ATIVOS',
      EN_ATTENTE: 'PENDENTES',
      EXPIRING_3D: 'EXPIRAM EM 3 DIAS',
      EXPIRED: 'EXPIRADOS',
      BLOCKED: 'BLOQUEADOS',
    },
  },
  es: {
    badge: 'CUENTA ADMINISTRADOR NAYOPRO · CENTRO DE CONTROL',
    title: 'Centro de Control Administrador NAYOPRO',
    subtitle: 'Miembros · Suscripciones · Fotos de Problemas · Socios · Anuncios · Seguridad · Ajustes',
    refresh: 'Actualizar',
    logout: 'Cerrar sesión',
    searchPlaceholder: 'Buscar todo: Nombre, WhatsApp, Matrícula (NAYO-CL / EX / VD / FO / EN / CV / DEV / FAC), Barrio...',
    menus: {
      dashboard: '1. Panel Principal',
      founder: 'ADMIN FUNDADOR - NAYOPRO',
      pricing: 'PRECIOS + TASAS',
      members: '2. Miembros & Borradores',
      subscriptions: '3. Suscripciones',
      quotes: '4. Presupuestos',
      invoices: '5. Facturas & Pagos',
      'orders-market': '6. Pedidos de Materiales',
      machinery: '7. Alquiler Maquinaria',
      ads: '8. Panel Publicitario',
      partenaires: '9. Gestión de Socios',
      'demandes-photo': '10. Solicitudes Foto',
      posters: '11. Carteles HD',
      catalogue: '12. Departamentos & Servicios',
      espace: '13. Espacio NAYO',
      security: '14. SOS + Seguridad',
      assistant: '15. Asistente + Informe',
      settings: '16. Ajustes del Sitio',
      visitors: '17. Visitas del Sitio',
      'cms-public': '18. CMS Público (Sitio)',
      'private-vault': '19. Bóveda Privada Admin',
      countries: '20. Gestión de Países',
      'hierarchy-staff': '21. Jerarquía & Personal',
      'identity-checks': '22. VERIFICACIÓN IDENTIDAD',
      'boss-alerts': 'ALERTAS BOSS',
      backups: 'COPIAS DE SEGURIDAD',
      'bibliotheque-admin': '23. Biblioteca (Validación)',
      'communaute-admin': '24. Comunidad',
      'journal-r32': '25. Regla 32 y Registro',
    },
    dateFilters: { TODAY: 'HOY', YESTERDAY: 'AYER', WEEK: 'ESTA SEMANA', ALL: 'TODO' },
    subTabs: {
      ACTIFS: 'ACTIVOS',
      EN_ATTENTE: 'PENDIENTES',
      EXPIRING_3D: 'EXPIRAN EN 3 DÍAS',
      EXPIRED: 'EXPIRADOS',
      BLOCKED: 'BLOQUEADOS',
    },
  },
};

export function getDefaultNayoReportQuestion(l: AppLanguage): string {
  switch (l) {
    case 'ln':
      return "NAYO, nini ba clients basɛngi lelo oyo ezangi ?";
    case 'en':
      return 'NAYO, what did clients request today that is missing?';
    case 'sw':
      return 'NAYO, wateja wameomba nini leo ambacho hakipo?';
    case 'pt':
      return 'NAYO, o que os clientes pediram hoje que está em falta?';
    case 'es':
      return 'NAYO, ¿qué pidieron los clientes hoy que falta?';
    default:
      return "NAYO, qu'est-ce que les clients ont demandé aujourd'hui qui manque ?";
  }
}

export function readFileAsDataUrlWithNotice(
  file: File | null,
  maxBytes: number,
  cb: (url: string) => void,
  onTooLarge: (msg: string) => void
) {
  if (!file) return;
  if (file.size > maxBytes) {
    onTooLarge(`Fichier trop volumineux (max ${Math.round((maxBytes / 1_000_000) * 10) / 10} Mo).`);
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') cb(reader.result);
  };
  reader.readAsDataURL(file);
}

// Keep unused type imports from triggering lint warnings cleanly
export type { QuoteRequest, ConversationThread, ProblemRequest };
